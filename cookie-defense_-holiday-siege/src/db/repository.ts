import { desc, eq, gte } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from './index.ts';
import { gameProfiles, leaderboardScores, users } from './schema.ts';
import {
  getBadgeTitle,
  INITIAL_DAILY_CHALLENGES,
  INITIAL_GLOBAL_LEADERBOARD,
  INITIAL_WEEKLY_LEADERBOARD,
} from '../data/gameData.ts';
import type { AvatarId, LeaderboardEntry, PlayerProfile } from '../types/game.ts';

function todayKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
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
    unlockedElfSkins: ['classic' as const],
    equippedElfSkin: 'classic' as const,
    unlockedEnemyCosmetics: [],
    enabledEnemyCosmetics: [],
    unopenedGifts: 1,
    nextGiftThreshold: 500,
    doubleDamageCharges: 0,
    adventClaimedDays: [],
    dailyChallenges: INITIAL_DAILY_CHALLENGES.map((c) => ({ ...c })),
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

async function ensureProfileRow(userId: number) {
  const existing = await db
    .select()
    .from(gameProfiles)
    .where(eq(gameProfiles.userId, userId))
    .limit(1);

  if (existing.length > 0) return existing[0];

  const inserted = await db
    .insert(gameProfiles)
    .values({
      userId,
      ...defaultProfileFields(),
    })
    .onConflictDoNothing({ target: gameProfiles.userId })
    .returning();

  if (inserted.length > 0) return inserted[0];

  const fallback = await db
    .select()
    .from(gameProfiles)
    .where(eq(gameProfiles.userId, userId))
    .limit(1);
  return fallback[0];
}

export async function registerUserWithPassword(usernameInput: string, password: string) {
  try {
    const cleanDisplay = usernameInput.trim();
    const normalized = cleanDisplay.toLowerCase();
    const uid = `local:${normalized}`;
    const pwHash = hashPassword(password);

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, normalized))
      .limit(1);

    if (existing.length > 0) {
      return { conflict: true as const };
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        username: normalized,
        displayName: cleanDisplay,
        passwordHash: pwHash,
      })
      .returning();

    await ensureProfileRow(created.id);
    return { conflict: false as const, user: created };
  } catch (error) {
    console.error('Database error during registration:', error);
    throw new Error('No se pudo registrar la cuenta.', { cause: error });
  }
}

export async function authenticateWithPassword(usernameInput: string, password: string) {
  try {
    const normalized = usernameInput.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.username, normalized))
      .limit(1);

    if (rows.length === 0 || !rows[0].passwordHash) {
      return null;
    }

    const user = rows[0];
    if (!verifyPassword(password, user.passwordHash!)) {
      return null;
    }

    await ensureProfileRow(user.id);
    return user;
  } catch (error) {
    console.error('Database error during login:', error);
    throw new Error('No se pudo verificar las credenciales.', { cause: error });
  }
}

export async function getOrCreateFirebaseUser(uid: string, email: string, displayName: string) {
  try {
    const baseName = (displayName || email.split('@')[0] || 'guardian').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18) || 'guardian';
    const normalizedUsername = `g_${uid.slice(0, 12).toLowerCase()}`;
    const result = await db
      .insert(users)
      .values({
        uid,
        username: normalizedUsername,
        displayName: displayName || baseName,
        email,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || baseName,
        },
      })
      .returning();

    const user = result[0];
    await ensureProfileRow(user.id);
    return user;
  } catch (error) {
    console.error('Database error upserting Firebase user:', error);
    throw new Error('No se pudo sincronizar el usuario.', { cause: error });
  }
}

function getStartOfUtcWeek(): Date {
  const now = new Date();
  const day = now.getUTCDay(); // 0=Sun, 1=Mon...
  const diffToMon = day === 0 ? 6 : day - 1;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diffToMon, 0, 0, 0));
}

export async function getLeaderboards(currentUserId?: number): Promise<{
  global: LeaderboardEntry[];
  weekly: LeaderboardEntry[];
}> {
  try {
    const globalRows = await db
      .select()
      .from(leaderboardScores)
      .orderBy(desc(leaderboardScores.score))
      .limit(10);

    const startOfWeekUtc = getStartOfUtcWeek();
    const weeklyRows = await db
      .select()
      .from(leaderboardScores)
      .where(gte(leaderboardScores.createdAt, startOfWeekUtc))
      .orderBy(desc(leaderboardScores.score))
      .limit(10);

    const mapRow = (r: typeof globalRows[number]): LeaderboardEntry => ({
      id: `db_${r.id}`,
      playerName: r.playerName,
      avatarId: (r.avatarId as AvatarId) || 'elf',
      badgeTitle: r.badgeTitle || '',
      modeLabel: r.modeLabel,
      score: r.score,
      wave: r.wave,
      isPlayer: currentUserId !== undefined && r.userId === currentUserId,
      dateLabel: r.createdAt.toLocaleDateString('es-ES', { month: 'short', day: 'numeric' }),
    });

    const mappedGlobal = globalRows.map(mapRow);
    const mappedWeekly = weeklyRows.map(mapRow);

    const mergeWithSeed = (live: LeaderboardEntry[], seed: LeaderboardEntry[]) =>
      [...live, ...seed].sort((a, b) => b.score - a.score).slice(0, 10);

    return {
      global: mergeWithSeed(mappedGlobal, INITIAL_GLOBAL_LEADERBOARD),
      weekly: mergeWithSeed(mappedWeekly, INITIAL_WEEKLY_LEADERBOARD),
    };
  } catch (error) {
    console.error('Database error fetching leaderboards:', error);
    throw new Error('No se pudo cargar la clasificación.', { cause: error });
  }
}

export async function getFullPlayerProfile(userId: number): Promise<PlayerProfile> {
  try {
    const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (userRows.length === 0) {
      throw new Error('Usuario no encontrado');
    }
    const user = userRows[0];
    const row = await ensureProfileRow(userId);
    const boards = await getLeaderboards(userId);

    const currentDay = todayKey();
    const isNewDay = row.lastDailyReset !== currentDay;

    let dailyStreak = row.dailyStreak || 1;
    let lastStreakDate = row.lastStreakDate || currentDay;
    let streakClaimedToday = row.streakClaimedToday;
    if (row.lastStreakDate && row.lastStreakDate !== currentDay) {
      if (row.lastStreakDate === yesterdayKey()) {
        dailyStreak = Math.max(1, (row.dailyStreak || 1) + 1);
      } else {
        dailyStreak = 1;
      }
      lastStreakDate = currentDay;
      streakClaimedToday = false;
    }

    return {
      playerName: user.displayName,
      avatarId: (row.avatarId as AvatarId) || 'elf',
      chocolateCoins: row.chocolateCoins,
      xp: row.xp,
      totalPoints: row.totalPoints,
      highestCampaignLevel: row.highestCampaignLevel,
      levelStars: row.levelStars || {},
      claimedWorldChests: row.claimedWorldChests || [],
      infiniteUnlocked: row.infiniteUnlocked,
      skillRanks: row.skillRanks,
      unlockedCookies: row.unlockedCookies,
      equippedLegendaryId: row.equippedLegendaryId,
      unlockedElfSkins: row.unlockedElfSkins,
      equippedElfSkin: row.equippedElfSkin,
      unlockedEnemyCosmetics: row.unlockedEnemyCosmetics,
      enabledEnemyCosmetics: row.enabledEnemyCosmetics,
      unopenedGifts: row.unopenedGifts,
      nextGiftThreshold: row.nextGiftThreshold,
      doubleDamageCharges: row.doubleDamageCharges,
      adventClaimedDays: row.adventClaimedDays,
      dailyChallenges: isNewDay ? INITIAL_DAILY_CHALLENGES.map((c) => ({ ...c })) : row.dailyChallenges,
      dailyMysteryClaimed: isNewDay ? false : row.dailyMysteryClaimed,
      lastDailyReset: currentDay,
      dailyStreak,
      lastStreakDate,
      streakClaimedToday,
      unlockedBadges: row.unlockedBadges || [],
      equippedBadgeId: row.equippedBadgeId || '',
      dailyGrinchCompletedDate: row.dailyGrinchCompletedDate || '',
      globalLeaderboard: boards.global,
      weeklyLeaderboard: boards.weekly,
      counterattackWins: row.counterattackWins,
      totalMatchesPlayed: row.totalMatchesPlayed,
    };
  } catch (error) {
    console.error('Database error fetching player profile:', error);
    throw new Error('No se pudo cargar el perfil del jugador.', { cause: error });
  }
}

export async function saveFullPlayerProfile(userId: number, profile: PlayerProfile): Promise<void> {
  try {
    const cleanName = (profile.playerName || 'Guardián').trim().slice(0, 24) || 'Guardián';
    const cleanAvatar: AvatarId = profile.avatarId || 'elf';
    const cleanBadgeId = typeof profile.equippedBadgeId === 'string' ? profile.equippedBadgeId : '';
    const unlockedSet = Array.isArray(profile.unlockedBadges) ? profile.unlockedBadges : [];
    const activeBadgeTitle = unlockedSet.includes(cleanBadgeId) ? getBadgeTitle(cleanBadgeId) : '';

    await db
      .update(users)
      .set({ displayName: cleanName })
      .where(eq(users.id, userId));

    await db
      .update(leaderboardScores)
      .set({ playerName: cleanName, avatarId: cleanAvatar, badgeTitle: activeBadgeTitle })
      .where(eq(leaderboardScores.userId, userId));

    await db
      .update(gameProfiles)
      .set({
        avatarId: cleanAvatar,
        chocolateCoins: profile.chocolateCoins,
        xp: profile.xp,
        totalPoints: profile.totalPoints,
        highestCampaignLevel: profile.highestCampaignLevel,
        levelStars: profile.levelStars || {},
        claimedWorldChests: profile.claimedWorldChests || [],
        infiniteUnlocked: profile.infiniteUnlocked,
        skillRanks: profile.skillRanks,
        unlockedCookies: profile.unlockedCookies,
        equippedLegendaryId: profile.equippedLegendaryId,
        unlockedElfSkins: profile.unlockedElfSkins,
        equippedElfSkin: profile.equippedElfSkin,
        unlockedEnemyCosmetics: profile.unlockedEnemyCosmetics,
        enabledEnemyCosmetics: profile.enabledEnemyCosmetics,
        unopenedGifts: profile.unopenedGifts,
        nextGiftThreshold: profile.nextGiftThreshold,
        doubleDamageCharges: profile.doubleDamageCharges,
        adventClaimedDays: profile.adventClaimedDays,
        dailyChallenges: profile.dailyChallenges,
        dailyMysteryClaimed: profile.dailyMysteryClaimed,
        lastDailyReset: profile.lastDailyReset,
        dailyStreak: Math.max(1, Math.floor(profile.dailyStreak || 1)),
        lastStreakDate: profile.lastStreakDate || todayKey(),
        streakClaimedToday: Boolean(profile.streakClaimedToday),
        unlockedBadges: unlockedSet,
        equippedBadgeId: unlockedSet.includes(cleanBadgeId) ? cleanBadgeId : '',
        dailyGrinchCompletedDate: profile.dailyGrinchCompletedDate || '',
        counterattackWins: profile.counterattackWins,
        totalMatchesPlayed: profile.totalMatchesPlayed,
        updatedAt: new Date(),
      })
      .where(eq(gameProfiles.userId, userId));
  } catch (error) {
    console.error('Database error saving player profile:', error);
    throw new Error('No se pudo guardar el progreso en la base de datos.', { cause: error });
  }
}

export async function recordLeaderboardEntry(
  userId: number,
  modeLabel: string,
  score: number,
  wave: number
) {
  try {
    if (score > 0) {
      const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      const [profRow] = await db
        .select()
        .from(gameProfiles)
        .where(eq(gameProfiles.userId, userId))
        .limit(1);

      const badgeTitle =
        profRow?.equippedBadgeId && profRow?.unlockedBadges?.includes(profRow.equippedBadgeId)
          ? getBadgeTitle(profRow.equippedBadgeId)
          : '';

      await db.insert(leaderboardScores).values({
        userId,
        playerName: userRow?.displayName || 'Guardián',
        avatarId: (profRow?.avatarId as AvatarId) || 'elf',
        badgeTitle,
        modeLabel,
        score,
        wave,
      });
    }
    return await getLeaderboards(userId);
  } catch (error) {
    console.error('Database error recording leaderboard score:', error);
    throw new Error('No se pudo guardar la puntuación.', { cause: error });
  }
}
