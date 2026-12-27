export type MinigameId = 'quiz' | 'food' | 'memory' | 'reflex';

export type MinigameMode = 'daily' | 'arcade';

export type DailyActionId = 'checkin' | 'gift' | 'feed' | 'train' | 'pet';

export type DragonAuraId = 'crimson' | 'solar' | 'abyss' | 'arcane';

export type LeagueId = 'bronze' | 'silver' | 'gold' | 'ruby' | 'obsidian' | 'legend';

export type LeaderboardFilter = 'global' | 'weekly' | 'streak' | 'duels';

export type AvatarIconId =
  | 'dragon'
  | 'phoenix'
  | 'knight'
  | 'mage'
  | 'wolf'
  | 'crown'
  | 'blade'
  | 'shield';

export type AvatarFrameId =
  | 'iron'
  | 'bronze'
  | 'solar'
  | 'crimson_duel'
  | 'obsidian_rune'
  | 'ancestral'
  | 'rank_gold'
  | 'rank_silver'
  | 'rank_bronze';

export type RankFrameId = 'gold' | 'silver' | 'bronze';

export interface AvatarIconDef {
  id: AvatarIconId;
  name: string;
  bgHex: string;
  accentHex: string;
}

export interface AvatarFrameDef {
  id: AvatarFrameId;
  name: string;
  requirementText: string;
  borderGradient: string;
  glowHex: string;
  checkUnlocked: (state: GameState) => boolean;
}

export interface LeagueInfo {
  id: LeagueId;
  name: string;
  minXp: number;
  multiplier: number;
  accentHex: string;
  unlocksAura?: DragonAuraId;
}

export interface DragonAura {
  id: DragonAuraId;
  name: string;
  description: string;
  primaryHex: string;
  secondaryHex: string;
  glowHex: string;
  requiredLeague: LeagueId;
}

export interface DuelSettlement {
  playerWon: boolean;
  playerDelta: number;
  rivalDelta: number;
  winnerXpAwarded: number;
  loserXpLost: number;
  playerPoints: number;
  playerWeeklyPoints: number;
  rivalPoints: number;
  rivalWeeklyPoints: number;
  playerDuelsPlayed: number;
  playerDuelsWon: number;
  playerDuelsPlayedToday: number;
  playerDuelsWonToday: number;
  weekStartUtc: string;
}

export interface DuelHistoryEntry {
  id: number;
  challengerUsername: string;
  challengerDisplayName: string;
  opponentUsername: string;
  opponentDisplayName: string;
  winnerUsername: string;
  winnerDisplayName: string;
  loserUsername: string;
  loserDisplayName: string;
  winnerXpAwarded: number;
  loserXpLost: number;
  createdAt: string;
}

export interface RivalPlayer {
  id: string;
  username: string;
  displayName: string;
  points: number;
  weeklyPoints: number;
  streak: number;
  duelsPaused?: boolean;
  duelsWon: number;
  bestCombo: number;
  aura: DragonAuraId;
  avatarIcon?: AvatarIconId;
  avatarFrame?: AvatarFrameId;
  avatarPhotoDataUrl?: string | null;
  isPlayer?: boolean;
  isRemote?: boolean;
}

export interface MinigameProgress {
  dailyLevel: number;
  dailyWindowUtcDay: string;
  arcadeBestScore: number;
  arcadeWins: number;
  fastestMs: number | null;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardXp: number;
  check: (state: GameState) => boolean;
}

export interface DailyMissionDef {
  id: string;
  title: string;
  target: number;
  rewardXp: number;
  rewardSpins: number;
  metric: 'minigames_won' | 'duels_won' | 'actions_done' | 'combo_reached';
}

export interface DailyMissionProgress {
  date: string;
  minigamesWonToday: number;
  duelsWonToday: number;
  duelsPlayedToday: number;
  actionsDoneToday: number;
  maxComboToday: number;
  claimedIds: string[];
}

export interface WheelSector {
  label: string;
  shortDesc: string;
  kind: 'xp' | 'jackpot' | 'penalty' | 'extra_spin' | 'multiplier' | 'extra_duel' | 'chest';
  value: number;
  color: string;
  textColor?: string;
}

export interface FloatingPopup {
  id: number;
  text: string;
  tone: 'xp' | 'crit' | 'penalty' | 'duel';
}

export interface GameState {
  accountCreated: boolean;
  tutorialCompleted: boolean;
  duelBalance?:number;
  playerName: string;
  username: string;
  passwordHash: string | null;
  avatarIcon: AvatarIconId;
  avatarPhotoDataUrl: string | null;
  avatarPhotoSizeKb: number | null;
  selectedFrame: AvatarFrameId;
  unlockedRankFrames: RankFrameId[];
  selectedTitle: string;
  points: number;
  weeklyPoints: number;
  weeklyWindowUtcStart: string;
  groupBonusTotal: number;
  streak: number;
  streakCycleDay: number;
  streakRewardClaimedDate: string | null;
  feeds: number;
  combo: number;
  bestCombo: number;
  fury: number;
  duelsPaused?: boolean;
  duelsWon: number;
  duelsPlayed: number;
  selectedAura: DragonAuraId;
  unlockedAchievements: string[];
  dailyActions: Record<DailyActionId, string | null>;
  lastWheelDate: string | null;
  slotVersion?: number;
  bonusDuelDate?: string;
  bonusDuels?: number;
  wheelExtraSpins: number;
  wheelNextMultiplier: number;
  dailyMissions: DailyMissionProgress;
  minigames: Record<MinigameId, MinigameProgress>;
  rivals: RivalPlayer[];
  soundOn: boolean;
  musicOn: boolean;
  lastActiveDate: string;
  neriumConnected: boolean;
  neriumUsername: string | null;
}
