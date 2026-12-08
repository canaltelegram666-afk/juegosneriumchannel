import { asc, desc, eq, gte, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from './index.ts';
import { gameProfiles, leaderboardScores, passwordRecoveryCodes, users } from './schema.ts';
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
    unlockedRankFrames: [] as string[],
    equippedRankFrame: '',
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
    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(normalized) || password.length < 8 || password.length > 128) return { conflict: true as const };
    const uid = `local:${normalized}`;
    const pwHash = hashPassword(password);
    const recoveryCode = crypto.randomBytes(24).toString('hex').toUpperCase();
    const recoveryHash = crypto.createHash('sha256').update(recoveryCode.toLowerCase()).digest('hex');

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

    await db.insert(passwordRecoveryCodes).values({ userId: created.id, codeHash: recoveryHash });
    await ensureProfileRow(created.id);
    return { conflict: false as const, user: created, recoveryCode };
  } catch (error) {
    console.error('Database error during registration:', error);
    throw new Error('No se pudo registrar la cuenta.', { cause: error });
  }
}

export async function authenticateWithPassword(identifierInput: string, password: string) {
  try {
    const normalized = identifierInput.trim().toLowerCase();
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
      .select({
        id: leaderboardScores.id,
        userId: leaderboardScores.userId,
        playerName: leaderboardScores.playerName,
        avatarId: leaderboardScores.avatarId,
        avatarDataUrl: users.avatarDataUrl,
        badgeTitle: leaderboardScores.badgeTitle,
        rankFrame: gameProfiles.equippedRankFrame,
        modeLabel: leaderboardScores.modeLabel,
        score: leaderboardScores.score,
        wave: leaderboardScores.wave,
        createdAt: leaderboardScores.createdAt,
      })
      .from(leaderboardScores)
      .innerJoin(users, eq(leaderboardScores.userId, users.id))
      .leftJoin(gameProfiles, eq(leaderboardScores.userId, gameProfiles.userId))
      .orderBy(desc(leaderboardScores.score))
      .limit(10);

    const startOfWeekUtc = getStartOfUtcWeek();
    const weeklyRows = await db
      .select({
        id: leaderboardScores.id,
        userId: leaderboardScores.userId,
        playerName: leaderboardScores.playerName,
        avatarId: leaderboardScores.avatarId,
        avatarDataUrl: users.avatarDataUrl,
        badgeTitle: leaderboardScores.badgeTitle,
        rankFrame: gameProfiles.equippedRankFrame,
        modeLabel: leaderboardScores.modeLabel,
        score: leaderboardScores.score,
        wave: leaderboardScores.wave,
        createdAt: leaderboardScores.createdAt,
      })
      .from(leaderboardScores)
      .innerJoin(users, eq(leaderboardScores.userId, users.id))
      .leftJoin(gameProfiles, eq(leaderboardScores.userId, gameProfiles.userId))
      .where(gte(leaderboardScores.createdAt, startOfWeekUtc))
      .orderBy(desc(leaderboardScores.score))
      .limit(10);

    const mapRow = (r: typeof globalRows[number]): LeaderboardEntry => ({
      id: `db_${r.id}`,
      playerName: r.playerName,
      avatarId: (r.avatarId as AvatarId) || 'elf',
      avatarDataUrl: r.avatarDataUrl || '',
      badgeTitle: r.badgeTitle || '',
      rankFrame: r.rankFrame || '',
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
      avatarDataUrl: user.avatarDataUrl || '',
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
      unlockedRankFrames: row.unlockedRankFrames || [],
      equippedRankFrame: row.equippedRankFrame || '',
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
      .set({ displayName: cleanName, avatarDataUrl: profile.avatarDataUrl || '' })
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
        unlockedRankFrames: Array.isArray(profile.unlockedRankFrames) ? profile.unlockedRankFrames : [],
        equippedRankFrame: ['gold','silver','bronze'].includes(profile.equippedRankFrame || '') && (profile.unlockedRankFrames || []).includes(profile.equippedRankFrame || '') ? profile.equippedRankFrame : '',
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

export async function getAccountSettings(userId: number) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const [profile] = await db.select().from(gameProfiles).where(eq(gameProfiles.userId, userId)).limit(1);
  if (!user || !profile) throw new Error('Usuario no encontrado.');
  return { username:user.username, displayName:user.displayName, avatarId:(profile.avatarId as AvatarId)||'elf', avatarDataUrl:user.avatarDataUrl||'', hasPassword:Boolean(user.passwordHash) };
}

export async function updateAccountSettings(userId: number, input: { displayName: string; avatarId: AvatarId; avatarDataUrl: string }) {
  const displayName=input.displayName.trim().slice(0,24);
  if(displayName.length<2||displayName.length>24)throw new Error('El nombre visible debe tener entre 2 y 24 caracteres.');
  const validAvatars: AvatarId[]=['elf','santa','reindeer','snowman','gingerbread','penguin','tree','grinch'];
  if(!validAvatars.includes(input.avatarId))throw new Error('Icono de perfil no válido.');
  const avatarDataUrl=input.avatarDataUrl||'';
  if(avatarDataUrl.length>200000||(avatarDataUrl&&!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatarDataUrl)))throw new Error('La imagen de perfil no es válida o supera el tamaño permitido.');
  await db.update(users).set({displayName,avatarDataUrl}).where(eq(users.id,userId));
  await db.update(gameProfiles).set({avatarId:input.avatarId,updatedAt:new Date()}).where(eq(gameProfiles.userId,userId));
  return getAccountSettings(userId);
}

export async function recoverUserPassword(usernameInput: string,recoveryCodeInput: string,newPassword: string) {
  const username=usernameInput.trim().toLowerCase();
  const recoveryCode=recoveryCodeInput.replace(/[\\s-]/g,'').toLowerCase();
  if(!/^[a-z0-9_-]{3,24}$/.test(username)||!/^[a-f0-9]{48}$/.test(recoveryCode)||newPassword.length<8||newPassword.length>128) return { ok:false as const };
  return db.transaction(async (tx) => {
    const [row]=await tx.select({id:users.id,codeHash:passwordRecoveryCodes.codeHash,failedAttempts:passwordRecoveryCodes.failedAttempts,lockedUntil:passwordRecoveryCodes.lockedUntil})
      .from(users).innerJoin(passwordRecoveryCodes,eq(passwordRecoveryCodes.userId,users.id)).where(eq(users.username,username)).limit(1).for('update');
    if(!row || (row.lockedUntil && row.lockedUntil.getTime()>Date.now())) return { ok:false as const };
    const supplied=crypto.createHash('sha256').update(recoveryCode).digest();
    const stored=Buffer.from(row.codeHash,'hex');
    const matches=stored.length===supplied.length&&crypto.timingSafeEqual(stored,supplied);
    if(!matches){
      const attempts=row.failedAttempts+1;
      await tx.update(passwordRecoveryCodes).set({failedAttempts:attempts,lockedUntil:attempts>=5?new Date(Date.now()+15*60*1000):row.lockedUntil,updatedAt:new Date()}).where(eq(passwordRecoveryCodes.userId,row.id));
      return { ok:false as const };
    }
    const nextRecoveryCode=crypto.randomBytes(24).toString('hex').toUpperCase();
    const nextHash=crypto.createHash('sha256').update(nextRecoveryCode.toLowerCase()).digest('hex');
    await tx.update(users).set({passwordHash:hashPassword(newPassword)}).where(eq(users.id,row.id));
    await tx.update(passwordRecoveryCodes).set({codeHash:nextHash,failedAttempts:0,lockedUntil:null,createdAt:new Date(),updatedAt:new Date()}).where(eq(passwordRecoveryCodes.userId,row.id));
    return { ok:true as const,recoveryCode:nextRecoveryCode };
  });
}

export async function changeAccountPassword(userId: number,currentPassword: string,newPassword: string) {
  if(newPassword.length<8||newPassword.length>128)throw new Error('La nueva contraseña debe tener entre 8 y 128 caracteres.');
  const [user]=await db.select().from(users).where(eq(users.id,userId)).limit(1);
  if(!user)throw new Error('Usuario no encontrado.');
  if(user.passwordHash&&!verifyPassword(currentPassword,user.passwordHash))throw new Error('La contraseña actual no es correcta.');
  await db.update(users).set({passwordHash:hashPassword(newPassword)}).where(eq(users.id,userId));
}

async function awardTopThreeRankFrames(): Promise<void> {
  const leaders = await db.select({
    userId: leaderboardScores.userId,
    bestScore: sql<number>`max(${leaderboardScores.score})`,
  }).from(leaderboardScores)
    .groupBy(leaderboardScores.userId)
    .orderBy(desc(sql`max(${leaderboardScores.score})`), asc(leaderboardScores.userId))
    .limit(3);
  const frames = ['gold', 'silver', 'bronze'];
  for (let index = 0; index < leaders.length; index += 1) {
    const userId = leaders[index].userId;
    const frame = frames[index];
    const [profile] = await db.select({ unlocked: gameProfiles.unlockedRankFrames, equipped: gameProfiles.equippedRankFrame })
      .from(gameProfiles).where(eq(gameProfiles.userId, userId)).limit(1);
    const unlocked = Array.isArray(profile?.unlocked) ? profile.unlocked : [];
    if (!unlocked.includes(frame)) {
      await db.update(gameProfiles)
        .set({ unlockedRankFrames: [...unlocked, frame], equippedRankFrame: profile?.equipped || frame, updatedAt: new Date() })
        .where(eq(gameProfiles.userId, userId));
    }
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
      await awardTopThreeRankFrames();
    }
    return await getLeaderboards(userId);
  } catch (error) {
    console.error('Database error recording leaderboard score:', error);
    throw new Error('No se pudo guardar la puntuación.', { cause: error });
  }
}
