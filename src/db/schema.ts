import { relations } from 'drizzle-orm';
import { index, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export interface SeasonBreakdownRow {
  seasonNumber: number;
  episodeCount: number;
  airYear?: number | null;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mediaItems = pgTable(
  'media_items',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    mediaType: text('media_type').notNull(), // 'book' | 'series' | 'movie' | 'manga'
    status: text('status').notNull().default('in_progress'), // 'in_progress' | 'planned' | 'completed' | 'paused' | 'dropped'
    workStatus: text('work_status'), // 'ongoing' | 'ended' | 'hiatus' | 'cancelled' | 'upcoming'
    title: text('title').notNull(),
    originalTitle: text('original_title'),
    creator: text('creator'),
    releaseYear: integer('release_year'),
    releaseDate: text('release_date'), // YYYY-MM-DD or YYYY-MM
    coverUrl: text('cover_url'),
    externalSource: text('external_source'),
    externalId: text('external_id'),
    officialUrl: text('official_url'),
    customRecapUrl: text('custom_recap_url'),
    synopsis: text('synopsis'),
    genres: text('genres'),
    seasonsBreakdown: jsonb('seasons_breakdown').$type<SeasonBreakdownRow[] | null>(),

    // Progress fields
    currentPage: integer('current_page').default(0).notNull(),
    totalPages: integer('total_pages'),
    currentSeason: integer('current_season').default(1).notNull(),
    totalSeasons: integer('total_seasons'),
    currentEpisode: integer('current_episode').default(0).notNull(),
    totalEpisodes: integer('total_episodes'),
    currentVolume: integer('current_volume').default(1).notNull(),
    totalVolumes: integer('total_volumes'),
    currentChapter: integer('current_chapter').default(0).notNull(),
    totalChapters: integer('total_chapters'),
    runtimeMinutes: integer('runtime_minutes'),

    // Tracking dates (YYYY-MM-DD)
    startedAt: text('started_at'),
    completedAt: text('completed_at'),
    lastActivityAt: text('last_activity_at'),

    // Ratings & Personal Recap
    overallRating: integer('overall_rating'), // 1..10
    personalRecap: text('personal_recap'),
    personalNotes: text('personal_notes'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('media_items_user_uid_idx').on(table.userUid)]
);

export const unitLogs = pgTable(
  'unit_logs',
  {
    id: serial('id').primaryKey(),
    mediaItemId: integer('media_item_id')
      .references(() => mediaItems.id, { onDelete: 'cascade' })
      .notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    unitType: text('unit_type').notNull(), // 'episode' | 'chapter' | 'reading_session' | 'movie_watch'
    seasonNumber: integer('season_number'),
    episodeNumber: integer('episode_number'),
    volumeNumber: integer('volume_number'),
    chapterNumber: integer('chapter_number'),
    pageNumber: integer('page_number'),
    unitTitle: text('unit_title'),
    rating: integer('rating'), // 1..10
    trackedDate: text('tracked_date').notNull(), // YYYY-MM-DD
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('unit_logs_user_media_idx').on(table.userUid, table.mediaItemId),
    index('unit_logs_user_date_idx').on(table.userUid, table.trackedDate),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  mediaItems: many(mediaItems),
  unitLogs: many(unitLogs),
}));

export const mediaItemsRelations = relations(mediaItems, ({ one, many }) => ({
  owner: one(users, {
    fields: [mediaItems.userUid],
    references: [users.uid],
  }),
  unitLogs: many(unitLogs),
}));

export const unitLogsRelations = relations(unitLogs, ({ one }) => ({
  mediaItem: one(mediaItems, {
    fields: [unitLogs.mediaItemId],
    references: [mediaItems.id],
  }),
  owner: one(users, {
    fields: [unitLogs.userUid],
    references: [users.uid],
  }),
}));
