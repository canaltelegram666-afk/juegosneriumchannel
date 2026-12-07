import {
  createUserWithEmailAndPassword, deleteUser, signInWithEmailAndPassword,
  signInWithPopup, signOut, updateProfile,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { getBadgeTitle, INITIAL_DAILY_CHALLENGES, INITIAL_GLOBAL_LEADERBOARD, INITIAL_WEEKLY_LEADERBOARD } from '../data/gameData';
import type { AvatarId, LeaderboardEntry, PlayerProfile } from '../types/game';

// Public endpoint; Firebase JWT validation and PostgreSQL RLS protect private data.
const DATA_API = 'https://ep-patient-heart-bj3aco0r.apirest.c-3.eu-west-2.aws.neon.tech/cookie_defense/rest/v1';
let memoryToken: string | null = null;
let authMode: 'firebase' | null = null;

type DbUser = { id: number; uid: string; username: string; display_name: string; email: string | null };

function path(table: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  return `/${table}${query ? `?${query}` : ''}`;
}

async function api<T = any>(endpoint: string, options: { method?: 'GET' | 'POST' | 'PATCH'; token?: string | null; body?: unknown; prefer?: string } = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.prefer) headers.set('Prefer', options.prefer);
  const response = await fetch(`${DATA_API}${endpoint}`, {
    method: options.method || 'GET', headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const raw = await response.text();
  let result: any = null;
  if (raw) { try { result = JSON.parse(raw); } catch { result = raw; } }
  if (!response.ok) {
    if (result?.code === '23505' || response.status === 409) throw new Error('Ese nombre de usuario ya está registrado.');
    if ([401, 403].includes(response.status) || result?.code === '42501') {
      throw new Error('No se pudo validar el acceso a la base de datos. Comprueba la sesión e inténtalo de nuevo.');
    }
    throw new Error(result?.message || result?.details || `Error de base de datos (${response.status}).`);
  }
  return result as T;
}

function todayKey() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function yesterdayKey() {
  const d = new Date(Date.now() - 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function weekStart() {
  const d = new Date();
  const offset = d.getUTCDay() === 0 ? 6 : d.getUTCDay() - 1;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - offset));
}
function value<T>(v: unknown, fallback: T): T {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'string') { try { return JSON.parse(v) as T; } catch { return fallback; } }
  return v as T;
}

export function getAuthToken() { return memoryToken; }
export function clearMemorySession() {
  memoryToken = null; authMode = null; signOut(auth).catch(() => {});
}
async function freshToken() {
  if (authMode === 'firebase' && auth.currentUser) memoryToken = await auth.currentUser.getIdToken();
  return memoryToken;
}
async function usernameAvailable(username: string) {
  const rows = await api<Array<{ username: string }>>(path('public_usernames', {
    select: 'username', username: `eq.${username.trim().toLowerCase()}`, limit: '1',
  }));
  return rows.length === 0;
}
async function ownUser(uid: string, token: string): Promise<DbUser | null> {
  const rows = await api<DbUser[]>(path('users', {
    select: 'id,uid,username,display_name,email', uid: `eq.${uid}`, limit: '1',
  }), { token });
  return rows[0] || null;
}
async function ensureProfile(userId: number, token: string) {
  const rows = await api<Array<{ user_id: number }>>(path('game_profiles', {
    select: 'user_id', user_id: `eq.${userId}`, limit: '1',
  }), { token });
  if (rows.length) return;
  await api('/game_profiles?on_conflict=user_id', {
    method: 'POST', token, prefer: 'resolution=ignore-duplicates,return=representation',
    body: {
      user_id: userId,
      skill_ranks: { speed: 0, damage: 0, economy: 0, magic: 0 },
      unlocked_cookies: ['cookie_rainbow', 'cookie_giant'], unlocked_elf_skins: ['classic'],
      unlocked_enemy_cosmetics: [], enabled_enemy_cosmetics: [], advent_claimed_days: [],
      daily_challenges: INITIAL_DAILY_CHALLENGES.map((c) => ({ ...c })),
      last_daily_reset: todayKey(), last_streak_date: todayKey(),
    },
  });
}

async function leaderboards(userId?: number, token?: string): Promise<{ global: LeaderboardEntry[]; weekly: LeaderboardEntry[] }> {
  const select = 'id,user_id,player_name,avatar_id,badge_title,mode_label,score,wave,created_at';
  const [all, weekly] = await Promise.all([
    api<any[]>(path('public_leaderboard', { select, order: 'score.desc', limit: '10' }), { token }),
    api<any[]>(path('public_leaderboard', { select, created_at: `gte.${weekStart().toISOString()}`, order: 'score.desc', limit: '10' }), { token }),
  ]);
  const map = (r: any): LeaderboardEntry => {
    const stamp = String(r.created_at);
    const date = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(stamp) ? stamp : `${stamp}Z`);
    return {
      id: `db_${r.id}`, playerName: String(r.player_name || 'Guardián'),
      avatarId: String(r.avatar_id || 'elf') as AvatarId, badgeTitle: String(r.badge_title || ''),
      modeLabel: String(r.mode_label || ''), score: Number(r.score || 0), wave: Number(r.wave || 1),
      isPlayer: userId !== undefined && Number(r.user_id) === userId,
      dateLabel: date.toLocaleDateString('es-ES', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    };
  };
  const merge = (live: LeaderboardEntry[], seed: LeaderboardEntry[]) => [...live, ...seed].sort((a, b) => b.score - a.score).slice(0, 10);
  return { global: merge(all.map(map), INITIAL_GLOBAL_LEADERBOARD), weekly: merge(weekly.map(map), INITIAL_WEEKLY_LEADERBOARD) };
}

async function loadProfile(token: string, knownUser?: DbUser): Promise<PlayerProfile> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Debes iniciar sesión para continuar.');
  const user = knownUser || await ownUser(fbUser.uid, token);
  if (!user) throw new Error('No se encontró el usuario en Neon.');
  await ensureProfile(user.id, token);
  const [profiles, boards] = await Promise.all([
    api<any[]>(path('game_profiles', { select: '*', user_id: `eq.${user.id}`, limit: '1' }), { token }),
    leaderboards(user.id, token),
  ]);
  const row = profiles[0];
  if (!row) throw new Error('No se pudo crear el perfil del jugador.');
  const today = todayKey();
  const newDay = row.last_daily_reset !== today;
  let streak = Number(row.daily_streak || 1);
  let streakDate = String(row.last_streak_date || today);
  let claimed = Boolean(row.streak_claimed_today);
  if (row.last_streak_date && row.last_streak_date !== today) {
    streak = row.last_streak_date === yesterdayKey() ? Math.max(1, Number(row.daily_streak || 1) + 1) : 1;
    streakDate = today; claimed = false;
  }
  return {
    playerName: user.display_name, avatarId: String(row.avatar_id || 'elf') as AvatarId,
    chocolateCoins: Number(row.chocolate_coins), xp: Number(row.xp), totalPoints: Number(row.total_points),
    highestCampaignLevel: Number(row.highest_campaign_level), levelStars: value(row.level_stars, {}),
    claimedWorldChests: value(row.claimed_world_chests, []), infiniteUnlocked: Boolean(row.infinite_unlocked),
    skillRanks: value(row.skill_ranks, { speed: 0, damage: 0, economy: 0, magic: 0 }),
    unlockedCookies: value(row.unlocked_cookies, ['cookie_rainbow', 'cookie_giant']),
    equippedLegendaryId: String(row.equipped_legendary_id || 'cookie_rainbow'),
    unlockedElfSkins: value(row.unlocked_elf_skins, ['classic']),
    equippedElfSkin: String(row.equipped_elf_skin || 'classic') as PlayerProfile['equippedElfSkin'],
    unlockedEnemyCosmetics: value(row.unlocked_enemy_cosmetics, []),
    enabledEnemyCosmetics: value(row.enabled_enemy_cosmetics, []),
    unopenedGifts: Number(row.unopened_gifts), nextGiftThreshold: Number(row.next_gift_threshold),
    doubleDamageCharges: Number(row.double_damage_charges), adventClaimedDays: value(row.advent_claimed_days, []),
    dailyChallenges: newDay ? INITIAL_DAILY_CHALLENGES.map((c) => ({ ...c })) : value(row.daily_challenges, INITIAL_DAILY_CHALLENGES),
    dailyMysteryClaimed: newDay ? false : Boolean(row.daily_mystery_claimed), lastDailyReset: today,
    dailyStreak: streak, lastStreakDate: streakDate, streakClaimedToday: claimed,
    unlockedBadges: value(row.unlocked_badges, []), equippedBadgeId: String(row.equipped_badge_id || ''),
    dailyGrinchCompletedDate: String(row.daily_grinch_completed_date || ''),
    globalLeaderboard: boards.global, weeklyLeaderboard: boards.weekly,
    counterattackWins: Number(row.counterattack_wins), totalMatchesPlayed: Number(row.total_matches_played),
  };
}

async function syncFirebase(idToken: string, usernameOverride?: string) {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('No se encontró la sesión de Firebase.');
  memoryToken = idToken; authMode = 'firebase';
  const uid = fbUser.uid, email = fbUser.email || '';
  const username = usernameOverride?.trim().toLowerCase();
  if (username && !/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
    throw new Error('El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -).');
  }
  let user = await ownUser(uid, idToken);
  if (!user) {
    const created = await api<DbUser[]>('/users?select=id,uid,username,display_name,email', {
      method: 'POST', token: idToken, prefer: 'return=representation',
      body: { uid, username: username || `google_${uid}`, display_name: fbUser.displayName || email.split('@')[0] || 'Guardián', email },
    });
    if (!created[0]) throw new Error('No se pudo registrar el usuario en Neon.');
    user = created[0];
  } else {
    const patch: Record<string, unknown> = {};
    if (email && email !== user.email) patch.email = email;
    if (username && username !== user.username) {
      if (!(await usernameAvailable(username))) throw new Error('Ese nombre de usuario ya está registrado.');
      patch.username = username;
    }
    if (Object.keys(patch).length) {
      await api(path('users', { uid: `eq.${uid}` }), { method: 'PATCH', token: idToken, prefer: 'return=minimal', body: patch });
      user = { ...user, ...patch } as DbUser;
    }
  }
  await ensureProfile(user.id, idToken);
  return { profile: await loadProfile(idToken, user), username: user.display_name };
}

export async function registerWithPasswordApi(username: string, password: string): Promise<{ profile: PlayerProfile; username: string }> {
  const clean = username.trim().toLowerCase();
  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(clean)) throw new Error('El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -).');
  if (!(await usernameAvailable(clean))) throw new Error('Ese nombre de usuario ya está registrado.');
  let credential: Awaited<ReturnType<typeof createUserWithEmailAndPassword>> | null = null;
  try {
    credential = await createUserWithEmailAndPassword(auth, `${clean}@accounts.cookie-defense.invalid`, password);
    await updateProfile(credential.user, { displayName: clean });
    return await syncFirebase(await credential.user.getIdToken(true), clean);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (credential && error instanceof Error && error.message === 'Ese nombre de usuario ya está registrado.') await deleteUser(credential.user).catch(() => {});
    if (code === 'auth/email-already-in-use') throw new Error('Ese nombre de usuario ya está registrado.');
    if (code === 'auth/weak-password') throw new Error('La contraseña debe tener al menos 6 caracteres.');
    if (code === 'auth/operation-not-allowed') throw new Error('Activa Correo electrónico/contraseña en Firebase → Authentication → Sign-in method.');
    if (code === 'auth/invalid-email') throw new Error('No se pudo crear el usuario. Comprueba el nombre e inténtalo de nuevo.');
    throw error;
  }
}

export async function loginWithPasswordApi(username: string, password: string): Promise<{ profile: PlayerProfile; username: string }> {
  try {
    const credential = await signInWithEmailAndPassword(auth, `${username.trim().toLowerCase()}@accounts.cookie-defense.invalid`, password);
    return syncFirebase(await credential.user.getIdToken(true), username.trim());
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(code || '')) throw new Error('Usuario o contraseña incorrectos.');
    if (code === 'auth/too-many-requests') throw new Error('Demasiados intentos. Espera un momento e inténtalo de nuevo.');
    throw error;
  }
}

export async function loginWithGoogleApi(): Promise<{ profile: PlayerProfile; username: string }> {
  const credential = await signInWithPopup(auth, googleAuthProvider);
  return syncFirebase(await credential.user.getIdToken(true));
}
export async function syncFirebaseUserSession(idToken: string): Promise<{ profile: PlayerProfile; username: string }> {
  return syncFirebase(idToken);
}

function validProfile(p: unknown): p is PlayerProfile {
  if (!p || typeof p !== 'object') return false;
  const x = p as PlayerProfile;
  return typeof x.playerName === 'string' && x.playerName.trim().length >= 2 && x.playerName.trim().length <= 24 &&
    ['elf', 'santa', 'reindeer', 'snowman', 'gingerbread', 'penguin', 'tree', 'grinch'].includes(x.avatarId) &&
    Number.isFinite(x.chocolateCoins) && x.chocolateCoins >= 0 && Number.isFinite(x.xp) && x.xp >= 0 &&
    Number.isFinite(x.totalPoints) && x.totalPoints >= 0 && Number.isFinite(x.highestCampaignLevel) && x.highestCampaignLevel >= 1 && x.highestCampaignLevel <= 50 &&
    Array.isArray(x.unlockedCookies) && Array.isArray(x.unlockedElfSkins) && Array.isArray(x.adventClaimedDays) &&
    Array.isArray(x.dailyChallenges) && typeof x.skillRanks === 'object' && x.skillRanks !== null &&
    (x.levelStars === undefined || typeof x.levelStars === 'object') &&
    (x.claimedWorldChests === undefined || Array.isArray(x.claimedWorldChests)) &&
    (x.unlockedBadges === undefined || Array.isArray(x.unlockedBadges)) &&
    (x.dailyStreak === undefined || (Number.isFinite(x.dailyStreak) && x.dailyStreak >= 1));
}

export async function saveProfileToDb(profile: PlayerProfile): Promise<PlayerProfile | null> {
  const token = await freshToken(), fbUser = auth.currentUser;
  if (!token || !fbUser || !validProfile(profile)) return null;
  const user = await ownUser(fbUser.uid, token);
  if (!user) return null;
  const name = (profile.playerName || 'Guardián').trim().slice(0, 24) || 'Guardián';
  const avatar = profile.avatarId || 'elf';
  const badgeId = typeof profile.equippedBadgeId === 'string' ? profile.equippedBadgeId : '';
  const unlocked = Array.isArray(profile.unlockedBadges) ? profile.unlockedBadges : [];
  const badgeTitle = unlocked.includes(badgeId) ? getBadgeTitle(badgeId) : '';
  await api(path('users', { id: `eq.${user.id}` }), { method: 'PATCH', token, prefer: 'return=minimal', body: { display_name: name } });
  await api(path('leaderboard_scores', { user_id: `eq.${user.id}` }), {
    method: 'PATCH', token, prefer: 'return=minimal', body: { player_name: name, avatar_id: avatar, badge_title: badgeTitle },
  });
  await api(path('game_profiles', { user_id: `eq.${user.id}` }), {
    method: 'PATCH', token, prefer: 'return=minimal',
    body: {
      avatar_id: avatar, chocolate_coins: profile.chocolateCoins, xp: profile.xp, total_points: profile.totalPoints,
      highest_campaign_level: profile.highestCampaignLevel, level_stars: profile.levelStars || {},
      claimed_world_chests: profile.claimedWorldChests || [], infinite_unlocked: profile.infiniteUnlocked,
      skill_ranks: profile.skillRanks, unlocked_cookies: profile.unlockedCookies,
      equipped_legendary_id: profile.equippedLegendaryId, unlocked_elf_skins: profile.unlockedElfSkins,
      equipped_elf_skin: profile.equippedElfSkin, unlocked_enemy_cosmetics: profile.unlockedEnemyCosmetics,
      enabled_enemy_cosmetics: profile.enabledEnemyCosmetics, unopened_gifts: profile.unopenedGifts,
      next_gift_threshold: profile.nextGiftThreshold, double_damage_charges: profile.doubleDamageCharges,
      advent_claimed_days: profile.adventClaimedDays, daily_challenges: profile.dailyChallenges,
      daily_mystery_claimed: profile.dailyMysteryClaimed, last_daily_reset: profile.lastDailyReset,
      daily_streak: Math.max(1, Math.floor(profile.dailyStreak || 1)), last_streak_date: profile.lastStreakDate || todayKey(),
      streak_claimed_today: Boolean(profile.streakClaimedToday), unlocked_badges: unlocked,
      equipped_badge_id: unlocked.includes(badgeId) ? badgeId : '',
      daily_grinch_completed_date: profile.dailyGrinchCompletedDate || '',
      counterattack_wins: profile.counterattackWins, total_matches_played: profile.totalMatchesPlayed,
      updated_at: new Date().toISOString(),
    },
  });
  return loadProfile(token, { ...user, display_name: name });
}

export async function submitScoreToDb(modeLabel: string, score: number, wave: number): Promise<{ global: LeaderboardEntry[]; weekly: LeaderboardEntry[] } | null> {
  const token = await freshToken(), fbUser = auth.currentUser;
  if (!token || !fbUser) return null;
  const user = await ownUser(fbUser.uid, token);
  if (!user) return null;
  const rows = await api<any[]>(path('game_profiles', { select: '*', user_id: `eq.${user.id}`, limit: '1' }), { token });
  const profile = rows[0];
  if (score > 0) {
    const unlocked = value<string[]>(profile?.unlocked_badges, []);
    const badgeId = String(profile?.equipped_badge_id || '');
    await api('/leaderboard_scores', {
      method: 'POST', token, prefer: 'return=minimal',
      body: {
        user_id: user.id, player_name: user.display_name || 'Guardián', avatar_id: profile?.avatar_id || 'elf',
        badge_title: badgeId && unlocked.includes(badgeId) ? getBadgeTitle(badgeId) : '',
        mode_label: modeLabel.slice(0, 60), score: Math.floor(score), wave: Math.max(1, Math.floor(wave)),
      },
    });
  }
  return leaderboards(user.id, token);
}
