import {
  ADVENT_REWARDS,
  ELF_SKINS,
  ENEMY_COSMETICS,
  getBadgeTitle,
  getDailyGrinchChallengeConfig,
  INITIAL_DAILY_CHALLENGES,
  INITIAL_GLOBAL_LEADERBOARD,
  INITIAL_WEEKLY_LEADERBOARD,
  LEGENDARY_COOKIES,
  SKILL_BRANCHES,
  STREAK_REWARDS,
  WORLD_CHEST_THRESHOLDS,
} from '../data/gameData';
import {
  ElfSkinId,
  EnemyCosmeticId,
  GiftReward,
  LeaderboardEntry,
  MatchSummary,
  PlayerProfile,
  SkillBranchId,
} from '../types/game';

const STORAGE_KEY = 'guardianes_del_polo_save_v1';

function todayKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function getDefaultProfile(): PlayerProfile {
  return {
    playerName: 'Guardián Navideño',
    avatarId: 'elf',
    chocolateCoins: 350,
    xp: 220,
    totalPoints: 0,
    highestCampaignLevel: 1,
    levelStars: {},
    claimedWorldChests: [],
    infiniteUnlocked: false,
    skillRanks: {
      speed: 0,
      damage: 0,
      economy: 0,
      magic: 0,
    },
    unlockedCookies: ['cookie_rainbow', 'cookie_giant'],
    equippedLegendaryId: 'cookie_rainbow',
    unlockedElfSkins: ['classic'],
    equippedElfSkin: 'classic',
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
    unlockedBadges: [],
    equippedBadgeId: '',
    dailyGrinchCompletedDate: '',
    globalLeaderboard: INITIAL_GLOBAL_LEADERBOARD,
    weeklyLeaderboard: INITIAL_WEEKLY_LEADERBOARD,
    counterattackWins: 0,
    totalMatchesPlayed: 0,
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = getDefaultProfile();
    const currentDay = todayKey();
    let dailyStreak = parsed.dailyStreak || 1;
    let lastStreakDate = parsed.lastStreakDate || currentDay;
    let streakClaimedToday = Boolean(parsed.streakClaimedToday);
    if (parsed.lastStreakDate && parsed.lastStreakDate !== currentDay) {
      dailyStreak = parsed.lastStreakDate === yesterdayKey() ? dailyStreak + 1 : 1;
      lastStreakDate = currentDay;
      streakClaimedToday = false;
    }

    const merged: PlayerProfile = {
      ...base,
      ...parsed,
      levelStars: parsed.levelStars || {},
      claimedWorldChests: Array.isArray(parsed.claimedWorldChests) ? parsed.claimedWorldChests : [],
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
      equippedBadgeId: parsed.equippedBadgeId || '',
      dailyGrinchCompletedDate: parsed.dailyGrinchCompletedDate || '',
      dailyStreak,
      lastStreakDate,
      streakClaimedToday,
      skillRanks: { ...base.skillRanks, ...(parsed.skillRanks || {}) },
      dailyChallenges:
        parsed.lastDailyReset === currentDay && Array.isArray(parsed.dailyChallenges)
          ? parsed.dailyChallenges
          : base.dailyChallenges,
      dailyMysteryClaimed: parsed.lastDailyReset === currentDay ? Boolean(parsed.dailyMysteryClaimed) : false,
      lastDailyReset: currentDay,
    };
    return merged;
  } catch {
    return getDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function upgradeSkillBranch(profile: PlayerProfile, branchId: SkillBranchId): PlayerProfile {
  const rank = profile.skillRanks[branchId];
  if (rank >= 3) return profile;
  const branch = SKILL_BRANCHES.find((b) => b.id === branchId);
  if (!branch) return profile;
  const cost = branch.costs[rank];
  if (profile.xp < cost) return profile;

  const updated: PlayerProfile = {
    ...profile,
    xp: profile.xp - cost,
    skillRanks: {
      ...profile.skillRanks,
      [branchId]: rank + 1,
    },
  };
  saveProfile(updated);
  return updated;
}

export function openSurpriseGift(profile: PlayerProfile): { profile: PlayerProfile; reward: GiftReward } | null {
  if (profile.unopenedGifts <= 0) return null;

  const roll = Math.random();
  let reward: GiftReward;
  let updated = { ...profile, unopenedGifts: profile.unopenedGifts - 1 };

  const lockedCookies = LEGENDARY_COOKIES.filter((c) => !updated.unlockedCookies.includes(c.id));
  const lockedSkins = ELF_SKINS.filter((s) => !updated.unlockedElfSkins.includes(s.id));

  if (roll < 0.25 && lockedCookies.length > 0) {
    const picked = lockedCookies[Math.floor(Math.random() * lockedCookies.length)];
    updated = {
      ...updated,
      unlockedCookies: [...updated.unlockedCookies, picked.id],
    };
    reward = {
      type: 'cookie',
      title: `¡Galleta Legendaria: ${picked.name}!`,
      detail: picked.effectSummary,
      cookieId: picked.id,
    };
  } else if (roll < 0.42 && lockedSkins.length > 0) {
    const picked = lockedSkins[Math.floor(Math.random() * lockedSkins.length)];
    updated = {
      ...updated,
      unlockedElfSkins: [...updated.unlockedElfSkins, picked.id],
    };
    reward = {
      type: 'skin',
      title: `¡Skin de Diciembre: ${picked.name}!`,
      detail: picked.summary,
      skinId: picked.id,
    };
  } else if (roll < 0.65) {
    updated = {
      ...updated,
      doubleDamageCharges: updated.doubleDamageCharges + 1,
    };
    reward = {
      type: 'double_damage',
      title: 'Potenciador: Daño Doble (1 partida)',
      detail: 'Tus torres comienzan la siguiente partida con daño duplicado.',
      amount: 1,
    };
  } else {
    const coins = 120 + Math.floor(Math.random() * 140);
    updated = {
      ...updated,
      chocolateCoins: updated.chocolateCoins + coins,
    };
    reward = {
      type: 'coins',
      title: `+${coins} Monedas de Chocolate`,
      detail: 'Oro dulce directo a tu reserva del taller.',
      amount: coins,
    };
  }

  saveProfile(updated);
  return { profile: updated, reward };
}

export function claimAdventDay(profile: PlayerProfile, day: number): { profile: PlayerProfile; message: string } | null {
  if (profile.adventClaimedDays.includes(day)) return null;
  const entry = ADVENT_REWARDS.find((r) => r.day === day);
  if (!entry) return null;

  let unlockedCookies = [...profile.unlockedCookies];
  let extraMsg = '';
  if (entry.bonusCookieIndex !== undefined) {
    const candidate = LEGENDARY_COOKIES[entry.bonusCookieIndex % LEGENDARY_COOKIES.length];
    if (candidate && !unlockedCookies.includes(candidate.id)) {
      unlockedCookies.push(candidate.id);
      extraMsg = ` + Galleta ${candidate.name}`;
    }
  }

  const updated: PlayerProfile = {
    ...profile,
    chocolateCoins: profile.chocolateCoins + entry.coins,
    unlockedCookies,
    adventClaimedDays: [...profile.adventClaimedDays, day],
  };
  saveProfile(updated);
  return { profile: updated, message: `Día ${day}: +${entry.coins} Monedas${extraMsg}` };
}

export function claimMysteryCookie(profile: PlayerProfile): { profile: PlayerProfile; cookieName: string } | null {
  if (profile.dailyMysteryClaimed) return null;
  const allDone = profile.dailyChallenges.every((c) => c.completed);
  if (!allDone) return null;

  const locked = LEGENDARY_COOKIES.filter((c) => !profile.unlockedCookies.includes(c.id));
  const pool = locked.length > 0 ? locked : LEGENDARY_COOKIES;
  const picked = pool[Math.floor(Math.random() * pool.length)];

  const updated: PlayerProfile = {
    ...profile,
    unlockedCookies: profile.unlockedCookies.includes(picked.id)
      ? profile.unlockedCookies
      : [...profile.unlockedCookies, picked.id],
    chocolateCoins: profile.chocolateCoins + (locked.length === 0 ? 300 : 100),
    dailyMysteryClaimed: true,
  };
  saveProfile(updated);
  return { profile: updated, cookieName: picked.name };
}

export function evaluateBadges(
  profile: PlayerProfile,
  summary?: MatchSummary
): PlayerProfile {
  const nextBadges = new Set(profile.unlockedBadges);
  if (profile.totalMatchesPlayed >= 1) nextBadges.add('first_blood');
  if (summary?.mode === 'campaign' && summary.victory && (summary.starsEarned ?? 0) >= 3) {
    nextBadges.add('untouchable');
  }
  const totalStars = Object.values(profile.levelStars || {}).reduce((acc, s) => acc + s, 0);
  if (totalStars >= 15) nextBadges.add('star_collector');
  if (profile.highestCampaignLevel >= 6) nextBadges.add('combo_master');
  if (profile.counterattackWins >= 3) nextBadges.add('ninja_raider');
  if (profile.unlockedCookies.length >= 6) nextBadges.add('cookie_baker');
  if (profile.dailyStreak >= 3) nextBadges.add('streak_hero');
  if (profile.dailyGrinchCompletedDate) nextBadges.add('daily_champion');

  const unlockedArr = Array.from(nextBadges);
  const equippedBadgeId =
    profile.equippedBadgeId && unlockedArr.includes(profile.equippedBadgeId)
      ? profile.equippedBadgeId
      : unlockedArr[0] || '';

  return {
    ...profile,
    unlockedBadges: unlockedArr,
    equippedBadgeId,
  };
}

export function claimDailyStreak(profile: PlayerProfile): { profile: PlayerProfile; message: string } | null {
  if (profile.streakClaimedToday) return null;
  const daySlot = ((Math.max(1, profile.dailyStreak) - 1) % 7) + 1;
  const reward = STREAK_REWARDS.find((r) => r.day === daySlot) || STREAK_REWARDS[0];

  let unlockedCookies = [...profile.unlockedCookies];
  let extraCookieMsg = '';
  if (reward.bonusCookie) {
    const locked = LEGENDARY_COOKIES.filter((c) => !unlockedCookies.includes(c.id));
    if (locked.length > 0) {
      const picked = locked[Math.floor(Math.random() * locked.length)];
      unlockedCookies.push(picked.id);
      extraCookieMsg = ` + ${picked.name}`;
    }
  }

  let updated: PlayerProfile = {
    ...profile,
    chocolateCoins: profile.chocolateCoins + reward.coins,
    xp: profile.xp + reward.xp,
    unlockedCookies,
    streakClaimedToday: true,
    lastStreakDate: todayKey(),
  };
  updated = evaluateBadges(updated);
  saveProfile(updated);
  return {
    profile: updated,
    message: `Racha Día ${profile.dailyStreak}: +${reward.coins} Monedas, +${reward.xp} XP${extraCookieMsg}`,
  };
}

export function claimWorldChest(
  profile: PlayerProfile,
  worldId: number,
  chestSuffix: string
): { profile: PlayerProfile; message: string } | null {
  const chestKey = `w${worldId}_${chestSuffix}`;
  if (profile.claimedWorldChests.includes(chestKey)) return null;
  const cfg = WORLD_CHEST_THRESHOLDS.find((c) => c.keySuffix === chestSuffix);
  if (!cfg) return null;

  const startLvl = (worldId - 1) * 10 + 1;
  const endLvl = worldId * 10;
  let worldStars = 0;
  for (let l = startLvl; l <= endLvl; l++) {
    worldStars += profile.levelStars[l] || 0;
  }
  if (worldStars < cfg.stars) return null;

  const updated: PlayerProfile = {
    ...profile,
    chocolateCoins: profile.chocolateCoins + cfg.coins,
    xp: profile.xp + cfg.xp,
    unopenedGifts: profile.unopenedGifts + cfg.gift,
    claimedWorldChests: [...profile.claimedWorldChests, chestKey],
  };
  saveProfile(updated);
  return {
    profile: updated,
    message: `Cofre de Mundo (${cfg.stars}★): ${cfg.label}`,
  };
}

export function recordMatchCompletion(
  profile: PlayerProfile,
  summary: MatchSummary,
  dailyDeltas: { trapMice: number; noCookieSec: number; forestScore: number }
): PlayerProfile {
  const newTotalPoints = profile.totalPoints + summary.score;
  let giftsEarned = 0;
  let threshold = profile.nextGiftThreshold;
  while (newTotalPoints >= threshold) {
    giftsEarned += 1;
    threshold += 500;
  }

  let highestCampaign = profile.highestCampaignLevel;
  let infiniteUnlocked = profile.infiniteUnlocked;
  const nextStars = { ...(profile.levelStars || {}) };

  if (summary.mode === 'campaign' && summary.victory && summary.levelNumber) {
    if (summary.levelNumber >= highestCampaign && highestCampaign < 50) {
      highestCampaign = Math.min(50, summary.levelNumber + 1);
    }
    if (summary.levelNumber >= 50) {
      infiniteUnlocked = true;
    }
    const earned = summary.starsEarned ?? 1;
    nextStars[summary.levelNumber] = Math.max(nextStars[summary.levelNumber] || 0, earned);
  }

  const dailyCfg = getDailyGrinchChallengeConfig();
  const dailyGrinchFirstWinToday =
    summary.mode === 'daily_grinch' &&
    summary.victory &&
    profile.dailyGrinchCompletedDate !== dailyCfg.utcDateKey;

  const bonusDailyCoins = dailyGrinchFirstWinToday ? 150 : 0;
  const bonusDailyXp = dailyGrinchFirstWinToday ? 100 : 0;

  const updatedChallenges = profile.dailyChallenges.map((ch) => {
    let add = 0;
    if (ch.metric === 'trap_mice') add = dailyDeltas.trapMice;
    if (ch.metric === 'no_cookie_seconds') add = dailyDeltas.noCookieSec;
    if (ch.metric === 'forest_score') add = dailyDeltas.forestScore;
    const progress = Math.min(ch.target, ch.progress + add);
    return {
      ...ch,
      progress,
      completed: progress >= ch.target,
    };
  });

  const modeLabels: Record<string, string> = {
    campaign: `Campaña Nv.${summary.levelNumber ?? 1}`,
    flash: 'Supervivencia Flash',
    infinite: 'Modo Infinito',
    chaos: 'Modo Caos Total',
    daily_grinch: `Desafío Grinch (${dailyCfg.displayDate})`,
    event_mice: 'Invasión de Ratones',
    event_blizzard: 'Tormenta de Nieve',
    event_grinch: 'El Grinch Ataca',
    event_epic: 'Navidad Épica',
  };

  const preEvaluated = evaluateBadges(
    {
      ...profile,
      highestCampaignLevel: highestCampaign,
      levelStars: nextStars,
      totalMatchesPlayed: profile.totalMatchesPlayed + 1,
      dailyGrinchCompletedDate: dailyGrinchFirstWinToday
        ? dailyCfg.utcDateKey
        : profile.dailyGrinchCompletedDate,
    },
    summary
  );

  const newEntry: LeaderboardEntry = {
    id: `p_${Date.now()}`,
    playerName: profile.playerName,
    avatarId: profile.avatarId,
    badgeTitle: getBadgeTitle(preEvaluated.equippedBadgeId),
    modeLabel: modeLabels[summary.mode] || 'Defensa',
    score: summary.score,
    wave: summary.waveReached,
    isPlayer: true,
    dateLabel: 'Hoy',
  };

  const sortTop = (list: LeaderboardEntry[]) =>
    [...list, newEntry].sort((a, b) => b.score - a.score).slice(0, 10);

  const updated: PlayerProfile = {
    ...preEvaluated,
    chocolateCoins: profile.chocolateCoins + summary.coinsEarned + bonusDailyCoins,
    xp: profile.xp + summary.xpEarned + bonusDailyXp,
    totalPoints: newTotalPoints,
    infiniteUnlocked,
    unopenedGifts: profile.unopenedGifts + giftsEarned,
    nextGiftThreshold: threshold,
    dailyChallenges: updatedChallenges,
    globalLeaderboard: summary.score > 0 ? sortTop(profile.globalLeaderboard) : profile.globalLeaderboard,
    weeklyLeaderboard: summary.score > 0 ? sortTop(profile.weeklyLeaderboard) : profile.weeklyLeaderboard,
  };

  saveProfile(updated);
  return updated;
}

export function buyElfSkin(profile: PlayerProfile, skinId: ElfSkinId): PlayerProfile {
  const skin = ELF_SKINS.find((s) => s.id === skinId);
  if (!skin) return profile;
  if (profile.unlockedElfSkins.includes(skinId)) {
    const updated = { ...profile, equippedElfSkin: skinId };
    saveProfile(updated);
    return updated;
  }
  if (profile.chocolateCoins < skin.costCoins) return profile;
  const updated: PlayerProfile = {
    ...profile,
    chocolateCoins: profile.chocolateCoins - skin.costCoins,
    unlockedElfSkins: [...profile.unlockedElfSkins, skinId],
    equippedElfSkin: skinId,
  };
  saveProfile(updated);
  return updated;
}

export function buyOrToggleEnemyCosmetic(profile: PlayerProfile, cosmeticId: EnemyCosmeticId): PlayerProfile {
  const item = ENEMY_COSMETICS.find((c) => c.id === cosmeticId);
  if (!item) return profile;

  if (profile.unlockedEnemyCosmetics.includes(cosmeticId)) {
    const enabled = profile.enabledEnemyCosmetics.includes(cosmeticId)
      ? profile.enabledEnemyCosmetics.filter((id) => id !== cosmeticId)
      : [...profile.enabledEnemyCosmetics, cosmeticId];
    const updated = { ...profile, enabledEnemyCosmetics: enabled };
    saveProfile(updated);
    return updated;
  }

  if (profile.chocolateCoins < item.costCoins) return profile;
  const updated: PlayerProfile = {
    ...profile,
    chocolateCoins: profile.chocolateCoins - item.costCoins,
    unlockedEnemyCosmetics: [...profile.unlockedEnemyCosmetics, cosmeticId],
    enabledEnemyCosmetics: [...profile.enabledEnemyCosmetics, cosmeticId],
  };
  saveProfile(updated);
  return updated;
}
