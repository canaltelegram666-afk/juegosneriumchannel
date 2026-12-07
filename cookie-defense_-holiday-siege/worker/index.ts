import { neon } from '@neondatabase/serverless';
import {
  getBadgeTitle,
  INITIAL_DAILY_CHALLENGES,
  INITIAL_GLOBAL_LEADERBOARD,
  INITIAL_WEEKLY_LEADERBOARD,
} from '../src/data/gameData.ts';
import type { AvatarId, LeaderboardEntry, PlayerProfile } from '../src/types/game.ts';

type Env = {
  DATABASE_URL: string;
  FIREBASE_API_KEY: string;
  FIREBASE_PROJECT_ID: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
};

type UserRow = {
  id: number;
  uid: string;
  username: string;
  display_name: string;
  email: string | null;
  password_hash: string | null;
};

type ProfileRow = Record<string, unknown> & { user_id: number };
type AuthUser = { userId: number; uid: string; displayName: string };

const encoder = new TextEncoder();
const VALID_AVATARS = ['elf', 'santa', 'reindeer', 'snowman', 'gingerbread', 'penguin', 'tree', 'grinch'];

function sql(env: Env) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  return neon(env.DATABASE_URL);
}

async function query<T = Record<string, unknown>>(
  env: Env,
  statement: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await sql(env).query(statement, params)) as T[];
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

function todayKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function getStartOfUtcWeek(): Date {
  const now = new Date();
  const day = now.getUTCDay();
  const diffToMon = day === 0 ? 6 : day - 1;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diffToMon));
}

async function verifyFirebaseIdToken(idToken: string, env: Env): Promise<{ uid: string; email: string; displayName: string } | null> {
  if (!env.FIREBASE_API_KEY) throw new Error('FIREBASE_API_KEY is not configured');
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!response.ok) return null;
  const data = await response.json() as { users?: Array<{ localId?: string; email?: string; displayName?: string }> };
  const firebaseUser = data.users?.[0];
  if (!firebaseUser?.localId) return null;
  return {
    uid: firebaseUser.localId,
    email: firebaseUser.email || '',
    displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Guardián',
  };
}

function defaultProfileFields() {
  return {
    chocolateCoins: 350,
    xp: 220,
    totalPoints: 0,
    highestCampaignLevel: 1,
    levelStars: {} as Record<number, number>,
    claimedWorldChests: [] as string[],
    infiniteUnlocked: false,
    skillRanks: { speed: 0, damage: 0, economy: 0, magic: 0 },
    unlockedCookies: ['cookie_rainbow', 'cookie_giant'],
    equippedLegendaryId: 'cookie_rainbow',
    unlockedElfSkins: ['classic'],
    equippedElfSkin: 'classic',
    unlockedEnemyCosmetics: [] as string[],
    enabledEnemyCosmetics: [] as string[],
    unopenedGifts: 1,
    nextGiftThreshold: 500,
    doubleDamageCharges: 0,
    adventClaimedDays: [] as number[],
    dailyChallenges: INITIAL_DAILY_CHALLENGES.map((challenge) => ({ ...challenge })),
    dailyMysteryClaimed: false,
    lastDailyReset: todayKey(),
    dailyStreak: 1,
    lastStreakDate: todayKey(),
    streakClaimedToday: false,
    unlockedBadges: [] as string[],
    equippedBadgeId: '',
    dailyGrinchCompletedDate: '',
    counterattackWins: 0,
    totalMatchesPlayed: 0,
  };
}

function jsonValue<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try { return JSON.parse(value) as T; } catch { return fallback; }
  }
  return value as T;
}

async function ensureProfileRow(env: Env, userId: number): Promise<ProfileRow> {
  const existing = await query<ProfileRow>(env, 'SELECT * FROM game_profiles WHERE user_id = $1 LIMIT 1', [userId]);
  if (existing[0]) return existing[0];

  const defaults = defaultProfileFields();
  await query(env, `
    INSERT INTO game_profiles (
      user_id, skill_ranks, unlocked_cookies, unlocked_elf_skins,
      unlocked_enemy_cosmetics, enabled_enemy_cosmetics, advent_claimed_days,
      daily_challenges, last_daily_reset, last_streak_date
    ) VALUES (
      $1, $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb,
      $7::jsonb, $8::jsonb, $9, $10
    ) ON CONFLICT (user_id) DO NOTHING
  `, [
    userId,
    JSON.stringify(defaults.skillRanks),
    JSON.stringify(defaults.unlockedCookies),
    JSON.stringify(defaults.unlockedElfSkins),
    JSON.stringify(defaults.unlockedEnemyCosmetics),
    JSON.stringify(defaults.enabledEnemyCosmetics),
    JSON.stringify(defaults.adventClaimedDays),
    JSON.stringify(defaults.dailyChallenges),
    defaults.lastDailyReset,
    defaults.lastStreakDate,
  ]);
  const created = await query<ProfileRow>(env, 'SELECT * FROM game_profiles WHERE user_id = $1 LIMIT 1', [userId]);
  if (!created[0]) throw new Error('Could not create player profile');
  return created[0];
}

async function getOrCreateFirebaseUser(
  env: Env,
  uid: string,
  email: string,
  displayName: string,
  usernameOverride?: string,
): Promise<UserRow> {
  const baseName = (displayName || email.split('@')[0] || 'guardian').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18) || 'guardian';
  const proposedUsername = typeof usernameOverride === 'string' && /^[a-zA-Z0-9_-]{3,24}$/.test(usernameOverride.trim())
    ? usernameOverride.trim().toLowerCase()
    : `google_${uid}`;
  const collision = await query<{ id: number }>(env, 'SELECT id FROM users WHERE username = $1 AND uid <> $2 LIMIT 1', [proposedUsername, uid]);
  if (collision.length) throw new Error('USERNAME_ALREADY_TAKEN');
  const rows = await query<UserRow>(env, `
    INSERT INTO users (uid, username, display_name, email)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (uid) DO UPDATE SET
      email = EXCLUDED.email,
      display_name = CASE WHEN users.display_name IS NULL OR users.display_name = '' THEN EXCLUDED.display_name ELSE users.display_name END,
      username = CASE WHEN $5::boolean THEN EXCLUDED.username ELSE users.username END
    RETURNING id, uid, username, display_name, email, password_hash
  `, [uid, proposedUsername, displayName || baseName, email, Boolean(usernameOverride)]);
  const user = rows[0];
  if (!user) throw new Error('Could not sync Firebase user');
  await ensureProfileRow(env, user.id);
  return user;
}

async function getLeaderboards(env: Env, currentUserId?: number): Promise<{ global: LeaderboardEntry[]; weekly: LeaderboardEntry[] }> {
  const [globalRows, weeklyRows] = await Promise.all([
    query<Record<string, unknown>>(env, 'SELECT * FROM leaderboard_scores ORDER BY score DESC LIMIT 10'),
    query<Record<string, unknown>>(env, 'SELECT * FROM leaderboard_scores WHERE created_at >= $1 ORDER BY score DESC LIMIT 10', [getStartOfUtcWeek().toISOString()]),
  ]);

  const mapRow = (row: Record<string, unknown>): LeaderboardEntry => {
    const createdAt = new Date(String(row.created_at));
    return {
      id: `db_${row.id}`,
      playerName: String(row.player_name || 'Guardián'),
      avatarId: (String(row.avatar_id || 'elf') as AvatarId),
      badgeTitle: String(row.badge_title || ''),
      modeLabel: String(row.mode_label || ''),
      score: Number(row.score || 0),
      wave: Number(row.wave || 1),
      isPlayer: currentUserId !== undefined && Number(row.user_id) === currentUserId,
      dateLabel: createdAt.toLocaleDateString('es-ES', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    };
  };

  const mergeWithSeed = (live: LeaderboardEntry[], seed: LeaderboardEntry[]) =>
    [...live, ...seed].sort((a, b) => b.score - a.score).slice(0, 10);

  return {
    global: mergeWithSeed(globalRows.map(mapRow), INITIAL_GLOBAL_LEADERBOARD),
    weekly: mergeWithSeed(weeklyRows.map(mapRow), INITIAL_WEEKLY_LEADERBOARD),
  };
}

async function getFullPlayerProfile(env: Env, userId: number): Promise<PlayerProfile> {
  const userRows = await query<UserRow>(env, 'SELECT id, uid, username, display_name, email, password_hash FROM users WHERE id = $1 LIMIT 1', [userId]);
  const user = userRows[0];
  if (!user) throw new Error('Usuario no encontrado');
  const row = await ensureProfileRow(env, userId);
  const boards = await getLeaderboards(env, userId);
  const currentDay = todayKey();
  const isNewDay = row.last_daily_reset !== currentDay;

  let dailyStreak = Number(row.daily_streak || 1);
  let lastStreakDate = String(row.last_streak_date || currentDay);
  let streakClaimedToday = Boolean(row.streak_claimed_today);
  if (row.last_streak_date && row.last_streak_date !== currentDay) {
    if (row.last_streak_date === yesterdayKey()) dailyStreak = Math.max(1, Number(row.daily_streak || 1) + 1);
    else dailyStreak = 1;
    lastStreakDate = currentDay;
    streakClaimedToday = false;
  }

  return {
    playerName: user.display_name,
    avatarId: (String(row.avatar_id || 'elf') as AvatarId),
    chocolateCoins: Number(row.chocolate_coins),
    xp: Number(row.xp),
    totalPoints: Number(row.total_points),
    highestCampaignLevel: Number(row.highest_campaign_level),
    levelStars: jsonValue(row.level_stars, {}),
    claimedWorldChests: jsonValue(row.claimed_world_chests, []),
    infiniteUnlocked: Boolean(row.infinite_unlocked),
    skillRanks: jsonValue(row.skill_ranks, { speed: 0, damage: 0, economy: 0, magic: 0 }),
    unlockedCookies: jsonValue(row.unlocked_cookies, ['cookie_rainbow', 'cookie_giant']),
    equippedLegendaryId: String(row.equipped_legendary_id || 'cookie_rainbow'),
    unlockedElfSkins: jsonValue(row.unlocked_elf_skins, ['classic']),
    equippedElfSkin: String(row.equipped_elf_skin || 'classic') as PlayerProfile['equippedElfSkin'],
    unlockedEnemyCosmetics: jsonValue(row.unlocked_enemy_cosmetics, []),
    enabledEnemyCosmetics: jsonValue(row.enabled_enemy_cosmetics, []),
    unopenedGifts: Number(row.unopened_gifts),
    nextGiftThreshold: Number(row.next_gift_threshold),
    doubleDamageCharges: Number(row.double_damage_charges),
    adventClaimedDays: jsonValue(row.advent_claimed_days, []),
    dailyChallenges: isNewDay ? INITIAL_DAILY_CHALLENGES.map((challenge) => ({ ...challenge })) : jsonValue(row.daily_challenges, INITIAL_DAILY_CHALLENGES),
    dailyMysteryClaimed: isNewDay ? false : Boolean(row.daily_mystery_claimed),
    lastDailyReset: currentDay,
    dailyStreak,
    lastStreakDate,
    streakClaimedToday,
    unlockedBadges: jsonValue(row.unlocked_badges, []),
    equippedBadgeId: String(row.equipped_badge_id || ''),
    dailyGrinchCompletedDate: String(row.daily_grinch_completed_date || ''),
    globalLeaderboard: boards.global,
    weeklyLeaderboard: boards.weekly,
    counterattackWins: Number(row.counterattack_wins),
    totalMatchesPlayed: Number(row.total_matches_played),
  };
}

async function saveFullPlayerProfile(env: Env, userId: number, profile: PlayerProfile): Promise<void> {
  const cleanName = (profile.playerName || 'Guardián').trim().slice(0, 24) || 'Guardián';
  const cleanAvatar = profile.avatarId || 'elf';
  const cleanBadgeId = typeof profile.equippedBadgeId === 'string' ? profile.equippedBadgeId : '';
  const unlockedSet = Array.isArray(profile.unlockedBadges) ? profile.unlockedBadges : [];
  const activeBadgeTitle = unlockedSet.includes(cleanBadgeId) ? getBadgeTitle(cleanBadgeId) : '';

  await query(env, 'UPDATE users SET display_name = $2 WHERE id = $1', [userId, cleanName]);
  await query(env, 'UPDATE leaderboard_scores SET player_name = $2, avatar_id = $3, badge_title = $4 WHERE user_id = $1', [userId, cleanName, cleanAvatar, activeBadgeTitle]);
  await query(env, `
    UPDATE game_profiles SET
      avatar_id = $2,
      chocolate_coins = $3,
      xp = $4,
      total_points = $5,
      highest_campaign_level = $6,
      level_stars = $7::jsonb,
      claimed_world_chests = $8::jsonb,
      infinite_unlocked = $9,
      skill_ranks = $10::jsonb,
      unlocked_cookies = $11::jsonb,
      equipped_legendary_id = $12,
      unlocked_elf_skins = $13::jsonb,
      equipped_elf_skin = $14,
      unlocked_enemy_cosmetics = $15::jsonb,
      enabled_enemy_cosmetics = $16::jsonb,
      unopened_gifts = $17,
      next_gift_threshold = $18,
      double_damage_charges = $19,
      advent_claimed_days = $20::jsonb,
      daily_challenges = $21::jsonb,
      daily_mystery_claimed = $22,
      last_daily_reset = $23,
      daily_streak = $24,
      last_streak_date = $25,
      streak_claimed_today = $26,
      unlocked_badges = $27::jsonb,
      equipped_badge_id = $28,
      daily_grinch_completed_date = $29,
      counterattack_wins = $30,
      total_matches_played = $31,
      updated_at = NOW()
    WHERE user_id = $1
  `, [
    userId,
    cleanAvatar,
    profile.chocolateCoins,
    profile.xp,
    profile.totalPoints,
    profile.highestCampaignLevel,
    JSON.stringify(profile.levelStars || {}),
    JSON.stringify(profile.claimedWorldChests || []),
    profile.infiniteUnlocked,
    JSON.stringify(profile.skillRanks),
    JSON.stringify(profile.unlockedCookies),
    profile.equippedLegendaryId,
    JSON.stringify(profile.unlockedElfSkins),
    profile.equippedElfSkin,
    JSON.stringify(profile.unlockedEnemyCosmetics),
    JSON.stringify(profile.enabledEnemyCosmetics),
    profile.unopenedGifts,
    profile.nextGiftThreshold,
    profile.doubleDamageCharges,
    JSON.stringify(profile.adventClaimedDays),
    JSON.stringify(profile.dailyChallenges),
    profile.dailyMysteryClaimed,
    profile.lastDailyReset,
    Math.max(1, Math.floor(profile.dailyStreak || 1)),
    profile.lastStreakDate || todayKey(),
    Boolean(profile.streakClaimedToday),
    JSON.stringify(unlockedSet),
    unlockedSet.includes(cleanBadgeId) ? cleanBadgeId : '',
    profile.dailyGrinchCompletedDate || '',
    profile.counterattackWins,
    profile.totalMatchesPlayed,
  ]);
}

async function recordLeaderboardEntry(env: Env, userId: number, modeLabel: string, score: number, wave: number) {
  if (score > 0) {
    const [userRows, profileRows] = await Promise.all([
      query<UserRow>(env, 'SELECT id, uid, username, display_name, email, password_hash FROM users WHERE id = $1 LIMIT 1', [userId]),
      query<ProfileRow>(env, 'SELECT * FROM game_profiles WHERE user_id = $1 LIMIT 1', [userId]),
    ]);
    const user = userRows[0];
    const profile = profileRows[0];
    const unlocked = jsonValue<string[]>(profile?.unlocked_badges, []);
    const badgeId = String(profile?.equipped_badge_id || '');
    const badgeTitle = badgeId && unlocked.includes(badgeId) ? getBadgeTitle(badgeId) : '';
    await query(env, `
      INSERT INTO leaderboard_scores (user_id, player_name, avatar_id, badge_title, mode_label, score, wave)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [userId, user?.display_name || 'Guardián', profile?.avatar_id || 'elf', badgeTitle, modeLabel, score, wave]);
  }
  return getLeaderboards(env, userId);
}

async function authenticateRequest(request: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const firebaseUser = await verifyFirebaseIdToken(authHeader.slice(7).trim(), env);
  if (!firebaseUser) return null;
  const user = await getOrCreateFirebaseUser(env, firebaseUser.uid, firebaseUser.email, firebaseUser.displayName);
  return { userId: user.id, uid: user.uid, displayName: user.display_name };
}

function validProfile(profile: unknown): profile is PlayerProfile {
  if (!profile || typeof profile !== 'object') return false;
  const p = profile as PlayerProfile;
  return typeof p.playerName === 'string' && p.playerName.trim().length >= 2 && p.playerName.trim().length <= 24 &&
    VALID_AVATARS.includes(p.avatarId) && Number.isFinite(p.chocolateCoins) && p.chocolateCoins >= 0 &&
    Number.isFinite(p.xp) && p.xp >= 0 && Number.isFinite(p.totalPoints) && p.totalPoints >= 0 &&
    Number.isFinite(p.highestCampaignLevel) && p.highestCampaignLevel >= 1 && p.highestCampaignLevel <= 50 &&
    Array.isArray(p.unlockedCookies) && Array.isArray(p.unlockedElfSkins) && Array.isArray(p.adventClaimedDays) &&
    Array.isArray(p.dailyChallenges) && typeof p.skillRanks === 'object' && p.skillRanks !== null &&
    (p.levelStars === undefined || typeof p.levelStars === 'object') &&
    (p.claimedWorldChests === undefined || Array.isArray(p.claimedWorldChests)) &&
    (p.unlockedBadges === undefined || Array.isArray(p.unlockedBadges)) &&
    (p.dailyStreak === undefined || (Number.isFinite(p.dailyStreak) && p.dailyStreak >= 1));
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { allow: 'GET, POST, PUT, OPTIONS' } });
  if (path === '/health' && request.method === 'GET') {
    return json({ ok: true, service: 'NERIUM Cookie Defense', configured: Boolean(env.DATABASE_URL && env.FIREBASE_API_KEY) });
  }

  let body: Record<string, unknown> = {};
  if (request.method === 'POST' || request.method === 'PUT') {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > 1_100_000) return json({ error: 'La solicitud es demasiado grande.' }, 413);
    try { body = await request.json() as Record<string, unknown>; }
    catch { return json({ error: 'Solicitud JSON inválida.' }, 400); }
  }

  try {
    if (path === '/api/auth/username-available' && request.method === 'GET') {
      const username = (url.searchParams.get('username') || '').trim();
      if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) return json({ available: false, error: 'El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -).' }, 400);
      const rows = await query<{ id: number }>(env, 'SELECT id FROM users WHERE username = $1 LIMIT 1', [username.toLowerCase()]);
      return json({ available: rows.length === 0 });
    }

    if (path === '/api/auth/register' && request.method === 'POST') {
      return json({ error: 'Actualiza el juego para usar el registro seguro de Firebase.' }, 410);
    }

    if (path === '/api/auth/login' && request.method === 'POST') {
      return json({ error: 'Actualiza el juego para usar el inicio de sesión seguro de Firebase.' }, 410);
    }

    if (path === '/api/auth/firebase' && request.method === 'POST') {
      const authHeader = request.headers.get('authorization') || '';
      if (!authHeader.startsWith('Bearer ')) return json({ error: 'Falta el token de autenticación.' }, 401);
      const firebaseUser = await verifyFirebaseIdToken(authHeader.slice(7).trim(), env);
      if (!firebaseUser) return json({ error: 'No se pudo validar la sesión.' }, 401);
      const usernameOverride = typeof body.username === 'string' ? body.username : undefined;
      let dbUser: UserRow;
      try {
        dbUser = await getOrCreateFirebaseUser(env, firebaseUser.uid, firebaseUser.email, firebaseUser.displayName, usernameOverride);
      } catch (error) {
        if (error instanceof Error && error.message === 'USERNAME_ALREADY_TAKEN') return json({ error: 'Ese nombre de usuario ya está registrado.' }, 409);
        throw error;
      }
      const profile = await getFullPlayerProfile(env, dbUser.id);
      return json({ profile, username: dbUser.display_name });
    }

    if (path === '/api/profile' && request.method === 'GET') {
      const authUser = await authenticateRequest(request, env);
      if (!authUser) return json({ error: 'Debes iniciar sesión para continuar.' }, 401);
      const profile = await getFullPlayerProfile(env, authUser.userId);
      return json({ profile });
    }

    if (path === '/api/profile' && request.method === 'PUT') {
      const authUser = await authenticateRequest(request, env);
      if (!authUser) return json({ error: 'Debes iniciar sesión para continuar.' }, 401);
      const incoming = body.profile;
      if (!validProfile(incoming)) return json({ error: 'Datos de perfil inválidos.' }, 400);
      await saveFullPlayerProfile(env, authUser.userId, incoming);
      const updated = await getFullPlayerProfile(env, authUser.userId);
      return json({ profile: updated });
    }

    if (path === '/api/leaderboard' && request.method === 'GET') {
      return json(await getLeaderboards(env));
    }

    if (path === '/api/leaderboard' && request.method === 'POST') {
      const authUser = await authenticateRequest(request, env);
      if (!authUser) return json({ error: 'Debes iniciar sesión para continuar.' }, 401);
      const { modeLabel, score, wave } = body;
      if (typeof modeLabel !== 'string' || typeof score !== 'number' || typeof wave !== 'number' || score < 0 || wave < 1) {
        return json({ error: 'Datos de puntuación inválidos.' }, 400);
      }
      const boards = await recordLeaderboardEntry(env, authUser.userId, modeLabel.slice(0, 60), Math.floor(score), Math.floor(wave));
      return json(boards);
    }

    return json({ error: 'Ruta no encontrada.' }, 404);
  } catch (error) {
    // Do not log request bodies, passwords, bearer tokens or database connection strings.
    console.error(JSON.stringify({ service: 'cookie-defense', path, message: error instanceof Error ? error.message : 'unknown error' }));
    return json({ error: 'Error interno del servicio. Inténtalo de nuevo.' }, 500);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
      return handleApi(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
