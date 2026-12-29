import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { mediaItems, unitLogs, users } from './schema.ts';
import type { SeasonBreakdownRow } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Impossible de synchroniser votre profil utilisateur.', { cause: error });
  }
}

export async function listMediaItemsForUser(uid: string) {
  try {
    return await db
      .select()
      .from(mediaItems)
      .where(eq(mediaItems.userUid, uid))
      .orderBy(desc(mediaItems.updatedAt), desc(mediaItems.id));
  } catch (error) {
    console.error('Database query failed in listMediaItemsForUser:', error);
    throw new Error('Impossible de charger votre bibliothèque.', { cause: error });
  }
}

export async function getMediaItemForUser(uid: string, itemId: number) {
  try {
    const rows = await db
      .select()
      .from(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userUid, uid)))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getMediaItemForUser:', error);
    throw new Error('Impossible de charger cet ouvrage.', { cause: error });
  }
}

export interface CreateMediaPayload {
  mediaType: string;
  status?: string;
  workStatus?: string | null;
  title: string;
  originalTitle?: string | null;
  creator?: string | null;
  releaseYear?: number | null;
  releaseDate?: string | null;
  coverUrl?: string | null;
  externalSource?: string | null;
  externalId?: string | null;
  officialUrl?: string | null;
  customRecapUrl?: string | null;
  synopsis?: string | null;
  genres?: string | null;
  seasonsBreakdown?: SeasonBreakdownRow[] | null;
  currentPage?: number;
  totalPages?: number | null;
  currentSeason?: number;
  totalSeasons?: number | null;
  currentEpisode?: number;
  totalEpisodes?: number | null;
  currentVolume?: number;
  totalVolumes?: number | null;
  currentChapter?: number;
  totalChapters?: number | null;
  runtimeMinutes?: number | null;
  startedAt?: string | null;
  completedAt?: string | null;
  lastActivityAt?: string | null;
  overallRating?: number | null;
  personalRecap?: string | null;
  personalNotes?: string | null;
}

export async function createMediaItemForUser(uid: string, payload: CreateMediaPayload) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const status = payload.status || 'in_progress';
    const result = await db
      .insert(mediaItems)
      .values({
        userUid: uid,
        mediaType: payload.mediaType,
        status,
        workStatus: payload.workStatus ?? null,
        title: payload.title.trim(),
        originalTitle: payload.originalTitle ?? null,
        creator: payload.creator ?? null,
        releaseYear: payload.releaseYear ?? null,
        releaseDate: payload.releaseDate ?? null,
        coverUrl: payload.coverUrl ?? null,
        externalSource: payload.externalSource ?? null,
        externalId: payload.externalId ?? null,
        officialUrl: payload.officialUrl ?? null,
        customRecapUrl: payload.customRecapUrl ?? null,
        synopsis: payload.synopsis ?? null,
        genres: payload.genres ?? null,
        seasonsBreakdown: payload.seasonsBreakdown ?? null,
        currentPage: payload.currentPage ?? 0,
        totalPages: payload.totalPages ?? null,
        currentSeason: payload.currentSeason ?? 1,
        totalSeasons: payload.totalSeasons ?? null,
        currentEpisode: payload.currentEpisode ?? 0,
        totalEpisodes: payload.totalEpisodes ?? null,
        currentVolume: payload.currentVolume ?? 1,
        totalVolumes: payload.totalVolumes ?? null,
        currentChapter: payload.currentChapter ?? 0,
        totalChapters: payload.totalChapters ?? null,
        runtimeMinutes: payload.runtimeMinutes ?? null,
        startedAt: payload.startedAt ?? (status === 'in_progress' || status === 'completed' ? today : null),
        completedAt: payload.completedAt ?? (status === 'completed' ? today : null),
        lastActivityAt: payload.lastActivityAt ?? today,
        overallRating: payload.overallRating ?? null,
        personalRecap: payload.personalRecap ?? null,
        personalNotes: payload.personalNotes ?? null,
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in createMediaItemForUser:', error);
    throw new Error("Impossible d'ajouter cet ouvrage à votre bibliothèque.", { cause: error });
  }
}

export async function updateMediaItemForUser(
  uid: string,
  itemId: number,
  updates: Partial<CreateMediaPayload>
) {
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    const allowedKeys: (keyof CreateMediaPayload)[] = [
      'mediaType',
      'status',
      'workStatus',
      'title',
      'originalTitle',
      'creator',
      'releaseYear',
      'releaseDate',
      'coverUrl',
      'externalSource',
      'externalId',
      'officialUrl',
      'customRecapUrl',
      'synopsis',
      'genres',
      'seasonsBreakdown',
      'currentPage',
      'totalPages',
      'currentSeason',
      'totalSeasons',
      'currentEpisode',
      'totalEpisodes',
      'currentVolume',
      'totalVolumes',
      'currentChapter',
      'totalChapters',
      'runtimeMinutes',
      'startedAt',
      'completedAt',
      'lastActivityAt',
      'overallRating',
      'personalRecap',
      'personalNotes',
    ];

    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        cleanUpdates[key] = updates[key];
      }
    }

    const result = await db
      .update(mediaItems)
      .set(cleanUpdates)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userUid, uid)))
      .returning();

    return result[0] || null;
  } catch (error) {
    console.error('Database query failed in updateMediaItemForUser:', error);
    throw new Error('Impossible de mettre à jour cet ouvrage.', { cause: error });
  }
}

export async function deleteMediaItemForUser(uid: string, itemId: number) {
  try {
    const result = await db
      .delete(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userUid, uid)))
      .returning({ id: mediaItems.id });

    return result.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteMediaItemForUser:', error);
    throw new Error('Impossible de supprimer cet ouvrage.', { cause: error });
  }
}

export async function listUnitLogsForUser(uid: string, mediaItemId?: number) {
  try {
    const condition = mediaItemId
      ? and(eq(unitLogs.userUid, uid), eq(unitLogs.mediaItemId, mediaItemId))
      : eq(unitLogs.userUid, uid);

    return await db
      .select()
      .from(unitLogs)
      .where(condition)
      .orderBy(desc(unitLogs.trackedDate), desc(unitLogs.id));
  } catch (error) {
    console.error('Database query failed in listUnitLogsForUser:', error);
    throw new Error("Impossible de charger l'historique des notes et progressions.", { cause: error });
  }
}

export interface CreateUnitLogPayload {
  mediaItemId: number;
  unitType: string;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  volumeNumber?: number | null;
  chapterNumber?: number | null;
  pageNumber?: number | null;
  unitTitle?: string | null;
  rating?: number | null;
  trackedDate: string;
  note?: string | null;
  syncProgress?: boolean;
}

export async function createUnitLogForUser(uid: string, payload: CreateUnitLogPayload) {
  try {
    // Verify ownership of media item first
    const existingItems = await db
      .select()
      .from(mediaItems)
      .where(and(eq(mediaItems.id, payload.mediaItemId), eq(mediaItems.userUid, uid)));

    const parent = existingItems[0];
    if (!parent) {
      throw new Error('Ouvrage introuvable.');
    }

    const inserted = await db
      .insert(unitLogs)
      .values({
        mediaItemId: payload.mediaItemId,
        userUid: uid,
        unitType: payload.unitType,
        seasonNumber: payload.seasonNumber ?? null,
        episodeNumber: payload.episodeNumber ?? null,
        volumeNumber: payload.volumeNumber ?? null,
        chapterNumber: payload.chapterNumber ?? null,
        pageNumber: payload.pageNumber ?? null,
        unitTitle: payload.unitTitle ?? null,
        rating: payload.rating ?? null,
        trackedDate: payload.trackedDate,
        note: payload.note ?? null,
      })
      .returning();

    if (payload.syncProgress !== false) {
      const itemUpdates: Record<string, unknown> = {
        lastActivityAt: payload.trackedDate,
        updatedAt: new Date(),
      };

      if (payload.unitType === 'episode') {
        const nextSeason = payload.seasonNumber ?? parent.currentSeason;
        const nextEpisode = payload.episodeNumber ?? parent.currentEpisode;
        if (
          nextSeason > parent.currentSeason ||
          (nextSeason === parent.currentSeason && nextEpisode > parent.currentEpisode)
        ) {
          itemUpdates.currentSeason = nextSeason;
          itemUpdates.currentEpisode = nextEpisode;
        }
      } else if (payload.unitType === 'chapter') {
        if (payload.volumeNumber != null && payload.volumeNumber > parent.currentVolume) {
          itemUpdates.currentVolume = payload.volumeNumber;
        }
        if (payload.chapterNumber != null && payload.chapterNumber > parent.currentChapter) {
          itemUpdates.currentChapter = payload.chapterNumber;
        }
        if (payload.pageNumber != null && payload.pageNumber > parent.currentPage) {
          itemUpdates.currentPage = payload.pageNumber;
        }
      } else if (payload.unitType === 'reading_session') {
        if (payload.pageNumber != null && payload.pageNumber > parent.currentPage) {
          itemUpdates.currentPage = payload.pageNumber;
        }
        if (payload.chapterNumber != null && payload.chapterNumber > parent.currentChapter) {
          itemUpdates.currentChapter = payload.chapterNumber;
        }
      } else if (payload.unitType === 'movie_watch') {
        itemUpdates.status = 'completed';
        itemUpdates.completedAt = payload.trackedDate;
        if (payload.rating != null && parent.overallRating == null) {
          itemUpdates.overallRating = payload.rating;
        }
      }

      if (parent.status === 'planned' && payload.unitType !== 'movie_watch') {
        itemUpdates.status = 'in_progress';
        itemUpdates.startedAt = parent.startedAt || payload.trackedDate;
      }

      await db
        .update(mediaItems)
        .set(itemUpdates)
        .where(and(eq(mediaItems.id, parent.id), eq(mediaItems.userUid, uid)));
    }

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in createUnitLogForUser:', error);
    throw new Error("Impossible d'enregistrer cette entrée de suivi.", { cause: error });
  }
}

export async function deleteUnitLogForUser(uid: string, logId: number) {
  try {
    const result = await db
      .delete(unitLogs)
      .where(and(eq(unitLogs.id, logId), eq(unitLogs.userUid, uid)))
      .returning({ id: unitLogs.id });

    return result.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteUnitLogForUser:', error);
    throw new Error('Impossible de supprimer cette entrée.', { cause: error });
  }
}
