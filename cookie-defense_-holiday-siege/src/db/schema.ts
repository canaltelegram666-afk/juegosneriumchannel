import { relations, sql } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { AvatarId, DailyChallenge, ElfSkinId, EnemyCosmeticId, SkillBranchId } from '../types/game.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull(),
  email: text('email'),
  passwordHash: text('password_hash'),
  avatarDataUrl: text('avatar_data_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  emailUnique: uniqueIndex('users_email_unique').on(sql`lower(${table.email})`).where(sql`${table.email} IS NOT NULL AND ${table.email} <> ''`),
}));

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export const gameProfiles = pgTable('game_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  avatarId: text('avatar_id').$type<AvatarId>().notNull().default('elf'),
  chocolateCoins: integer('chocolate_coins').notNull().default(350),
  xp: integer('xp').notNull().default(220),
  totalPoints: integer('total_points').notNull().default(0),
  highestCampaignLevel: integer('highest_campaign_level').notNull().default(1),
  levelStars: jsonb('level_stars').$type<Record<number, number>>().notNull().default({}),
  claimedWorldChests: jsonb('claimed_world_chests').$type<string[]>().notNull().default([]),
  infiniteUnlocked: boolean('infinite_unlocked').notNull().default(false),
  skillRanks: jsonb('skill_ranks').$type<Record<SkillBranchId, number>>().notNull(),
  unlockedCookies: jsonb('unlocked_cookies').$type<string[]>().notNull(),
  equippedLegendaryId: text('equipped_legendary_id').notNull().default('cookie_rainbow'),
  unlockedElfSkins: jsonb('unlocked_elf_skins').$type<ElfSkinId[]>().notNull(),
  equippedElfSkin: text('equipped_elf_skin').$type<ElfSkinId>().notNull().default('classic'),
  unlockedEnemyCosmetics: jsonb('unlocked_enemy_cosmetics').$type<EnemyCosmeticId[]>().notNull(),
  enabledEnemyCosmetics: jsonb('enabled_enemy_cosmetics').$type<EnemyCosmeticId[]>().notNull(),
  unopenedGifts: integer('unopened_gifts').notNull().default(1),
  nextGiftThreshold: integer('next_gift_threshold').notNull().default(500),
  doubleDamageCharges: integer('double_damage_charges').notNull().default(0),
  adventClaimedDays: jsonb('advent_claimed_days').$type<number[]>().notNull(),
  dailyChallenges: jsonb('daily_challenges').$type<DailyChallenge[]>().notNull(),
  dailyMysteryClaimed: boolean('daily_mystery_claimed').notNull().default(false),
  lastDailyReset: text('last_daily_reset').notNull(),
  dailyStreak: integer('daily_streak').notNull().default(1),
  lastStreakDate: text('last_streak_date').notNull().default(''),
  streakClaimedToday: boolean('streak_claimed_today').notNull().default(false),
  unlockedBadges: jsonb('unlocked_badges').$type<string[]>().notNull().default([]),
  equippedBadgeId: text('equipped_badge_id').notNull().default(''),
  unlockedRankFrames: jsonb('unlocked_rank_frames').$type<string[]>().notNull().default([]),
  equippedRankFrame: text('equipped_rank_frame').notNull().default(''),
  dailyGrinchCompletedDate: text('daily_grinch_completed_date').notNull().default(''),
  counterattackWins: integer('counterattack_wins').notNull().default(0),
  totalMatchesPlayed: integer('total_matches_played').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const leaderboardScores = pgTable('leaderboard_scores', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  playerName: text('player_name').notNull(),
  avatarId: text('avatar_id').$type<AvatarId>().notNull().default('elf'),
  avatarDataUrl: text('avatar_data_url').notNull().default(''),
  badgeTitle: text('badge_title').notNull().default(''),
  modeLabel: text('mode_label').notNull(),
  score: integer('score').notNull(),
  wave: integer('wave').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(gameProfiles, {
    fields: [users.id],
    references: [gameProfiles.userId],
  }),
  scores: many(leaderboardScores),
}));

export const gameProfilesRelations = relations(gameProfiles, ({ one }) => ({
  user: one(users, {
    fields: [gameProfiles.userId],
    references: [users.id],
  }),
}));

export const leaderboardScoresRelations = relations(leaderboardScores, ({ one }) => ({
  user: one(users, {
    fields: [leaderboardScores.userId],
    references: [users.id],
  }),
}));
