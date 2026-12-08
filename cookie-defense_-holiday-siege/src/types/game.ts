export type GameMode =
  | 'campaign'
  | 'flash'
  | 'infinite'
  | 'chaos'
  | 'daily_grinch'
  | 'event_mice'
  | 'event_blizzard'
  | 'event_grinch'
  | 'event_epic';

export type TowerType = 'elf' | 'dog' | 'trap' | 'snowman' | 'bell' | 'led';

export type ElfSkinId = 'classic' | 'ninja' | 'mage' | 'mech';

export type EnemyCosmeticId = 'top_hat_mice' | 'sunglasses_grinch' | 'jetpack_goblin';

export type EnemyKind =
  | 'squirrel'
  | 'fox'
  | 'goblin'
  | 'robot'
  | 'mech_snowman'
  | 'choco_mouse'
  | 'gummy'
  | 'penguin'
  | 'polar_bear'
  | 'lightning_boss'
  | 'grinch_boss';

export type ActiveCookieId = 'gingerbread' | 'mint' | 'chocolate' | 'golden';

export type SkillBranchId = 'speed' | 'damage' | 'economy' | 'magic';

export interface TowerDefinition {
  id: TowerType;
  name: string;
  cost: number;
  range: number;
  damage: number;
  fireRate: number; // shots per second
  color: string;
  accent: string;
  role: string;
  description: string;
  synergyWith: TowerType;
  synergyName: string;
}

export interface SynergyCombo {
  id: 'howl_aim' | 'glacial_trap' | 'festive_dazzle';
  pair: [TowerType, TowerType];
  name: string;
  description: string;
  badgeColor: string;
}

export interface LegendaryCookie {
  id: string;
  name: string;
  subtitle: string;
  effectSummary: string;
  rarity: 'Rara' | 'Épica' | 'Legendaria';
  primaryColor: string;
  secondaryColor: string;
  icingColor: string;
  shape: 'star' | 'tree' | 'circle' | 'heart' | 'bell' | 'crown' | 'ghost' | 'rainbow';
  mechanicTag:
    | 'rainbow_random'
    | 'ghost_pierce'
    | 'giant_aura'
    | 'infinite_regen'
    | 'fire_burn'
    | 'star_crit'
    | 'candy_slow'
    | 'truffle_gold'
    | 'armor_range'
    | 'lightning_chain'
    | 'eternal_frost'
    | 'cocoa_power'
    | 'silver_stun'
    | 'turbo_haste'
    | 'jingle_aoe'
    | 'pinata_loot'
    | 'holly_poison'
    | 'coal_blast'
    | 'royal_all'
    | 'reindeer_beam';
}

export interface WorldConfig {
  id: number;
  name: string;
  subtitle: string;
  levelsRange: [number, number];
  enemies: EnemyKind[];
  boss: EnemyKind;
  groundColor: string;
  pathColor: string;
  pathBorder: string;
  accentColor: string;
  waypoints: Array<{ x: number; y: number }>; // normalized 0..1 coordinates
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  metric: 'trap_mice' | 'no_cookie_seconds' | 'forest_score' | 'kills_total' | 'counterattack_wins';
  completed: boolean;
}

export type AvatarId =
  | 'elf'
  | 'santa'
  | 'reindeer'
  | 'snowman'
  | 'gingerbread'
  | 'penguin'
  | 'tree'
  | 'grinch';

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  color: string;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  avatarId?: AvatarId;
  avatarDataUrl?: string;
  badgeTitle?: string;
  rankFrame?: string;
  modeLabel: string;
  score: number;
  wave: number;
  isPlayer?: boolean;
  dateLabel: string;
}

export interface GiftReward {
  type: 'coins' | 'cookie' | 'skin' | 'double_damage';
  title: string;
  detail: string;
  amount?: number;
  cookieId?: string;
  skinId?: ElfSkinId | EnemyCosmeticId;
}

export interface PlayerProfile {
  playerName: string;
  avatarId: AvatarId;
  avatarDataUrl?: string;
  chocolateCoins: number;
  xp: number;
  totalPoints: number;
  highestCampaignLevel: number; // 1..50
  levelStars: Record<number, number>; // level -> 1..3 stars
  claimedWorldChests: string[]; // e.g. 'w1_15', 'w1_25'
  infiniteUnlocked: boolean;
  skillRanks: Record<SkillBranchId, number>; // 0..3
  unlockedCookies: string[]; // Legendary cookie IDs
  equippedLegendaryId: string;
  unlockedElfSkins: ElfSkinId[];
  equippedElfSkin: ElfSkinId;
  unlockedEnemyCosmetics: EnemyCosmeticId[];
  enabledEnemyCosmetics: EnemyCosmeticId[];
  unopenedGifts: number;
  nextGiftThreshold: number;
  doubleDamageCharges: number;
  adventClaimedDays: number[]; // 1..25
  dailyChallenges: DailyChallenge[];
  dailyMysteryClaimed: boolean;
  lastDailyReset: string;
  dailyStreak: number;
  lastStreakDate: string;
  streakClaimedToday: boolean;
  unlockedBadges: string[];
  equippedBadgeId: string;
  unlockedRankFrames?: string[];
  equippedRankFrame?: string;
  dailyGrinchCompletedDate: string;
  globalLeaderboard: LeaderboardEntry[];
  weeklyLeaderboard: LeaderboardEntry[];
  counterattackWins: number;
  totalMatchesPlayed: number;
}

export interface MatchSummary {
  mode: GameMode;
  levelNumber?: number;
  victory: boolean;
  starsEarned?: number;
  livesRemaining?: number;
  score: number;
  waveReached: number;
  enemiesDefeated: number;
  coinsEarned: number;
  xpEarned: number;
  giftsEarned: number;
  durationSeconds: number;
}
