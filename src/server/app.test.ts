import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from './app.ts';
import type { CreateMediaPayload, CreateUnitLogPayload } from '../db/repository.ts';

function makeInMemoryApp() {
  let nextMediaId = 1;
  let nextLogId = 1;
  const items: any[] = [];
  const logs: any[] = [];
  let listMediaCallCount = 0;

  const mockAuth = async (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (authHeader !== 'Bearer test-token') {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    req.user = { uid: 'user-1', email: 'test@example.com', name: 'Test User' };
    next();
  };

  const app = createApp({
    requireAuth: mockAuth,
    getOrCreateUser: async (uid, email, displayName) => ({
      id: 1,
      uid,
      email,
      displayName: displayName ?? null,
      createdAt: new Date(),
    }),
    listMediaItemsForUser: async (uid) => {
      listMediaCallCount += 1;
      return items.filter((i) => i.userUid === uid);
    },
    getMediaItemForUser: async (uid, itemId) =>
      items.find((i) => i.userUid === uid && i.id === itemId) ?? null,
    createMediaItemForUser: async (uid, payload: CreateMediaPayload) => {
      const now = new Date();
      const item = {
        id: nextMediaId++,
        userUid: uid,
        status: payload.status ?? 'in_progress',
        workStatus: payload.workStatus ?? null,
        title: payload.title,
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
        mediaType: payload.mediaType,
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
        overallRating: payload.overallRating ?? null,
        personalRecap: payload.personalRecap ?? null,
        personalNotes: payload.personalNotes ?? null,
        startedAt: payload.startedAt ?? null,
        completedAt: payload.completedAt ?? null,
        lastActivityAt: payload.lastActivityAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      items.push(item);
      return item;
    },
    updateMediaItemForUser: async (uid, itemId, updates) => {
      const idx = items.findIndex((i) => i.userUid === uid && i.id === itemId);
      if (idx === -1) return null;
      items[idx] = { ...items[idx], ...updates, updatedAt: new Date() };
      return items[idx];
    },
    deleteMediaItemForUser: async (uid, itemId) => {
      const idx = items.findIndex((i) => i.userUid === uid && i.id === itemId);
      if (idx === -1) return false;
      items.splice(idx, 1);
      return true;
    },
    listUnitLogsForUser: async (uid) => logs.filter((l) => l.userUid === uid),
    createUnitLogForUser: async (uid, payload: CreateUnitLogPayload) => {
      const parent = items.find((i) => i.userUid === uid && i.id === payload.mediaItemId);
      if (!parent) throw new Error('Ouvrage introuvable.');
      const log = {
        id: nextLogId++,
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
        createdAt: new Date(),
      };
      logs.push(log);

      if (payload.syncProgress !== false) {
        if (payload.unitType === 'episode') {
          const nextSeason = payload.seasonNumber ?? parent.currentSeason;
          const nextEpisode = payload.episodeNumber ?? parent.currentEpisode;
          if (
            nextSeason > parent.currentSeason ||
            (nextSeason === parent.currentSeason && nextEpisode > parent.currentEpisode)
          ) {
            parent.currentSeason = nextSeason;
            parent.currentEpisode = nextEpisode;
          }
        } else if (payload.unitType === 'chapter') {
          if (payload.volumeNumber != null && payload.volumeNumber > parent.currentVolume) {
            parent.currentVolume = payload.volumeNumber;
          }
          if (payload.chapterNumber != null && payload.chapterNumber > parent.currentChapter) {
            parent.currentChapter = payload.chapterNumber;
          }
          if (payload.pageNumber != null && payload.pageNumber > parent.currentPage) {
            parent.currentPage = payload.pageNumber;
          }
        }
      }
      return log;
    },
    deleteUnitLogForUser: async (uid, logId) => {
      const idx = logs.findIndex((l) => l.userUid === uid && l.id === logId);
      if (idx === -1) return false;
      logs.splice(idx, 1);
      return true;
    },
  });

  return { app, getListMediaCallCount: () => listMediaCallCount };
}

describe('Express API app', () => {
  let server: http.Server;
  let baseUrl = '';
  let getListMediaCallCount = () => 0;

  before(async () => {
    const built = makeInMemoryApp();
    getListMediaCallCount = built.getListMediaCallCount;
    server = http.createServer(built.app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  it('serves /api/health and rejects unauthenticated requests', async () => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });

    const unauth = await fetch(`${baseUrl}/api/bootstrap`);
    assert.equal(unauth.status, 401);
  });

  it('handles full media CRUD and validates bad inputs', async () => {
    const headers = {
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    };

    const badCreate = await fetch(`${baseUrl}/api/media`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Bad', mediaType: 'invalid' }),
    });
    assert.equal(badCreate.status, 400);

    const createdRes = await fetch(`${baseUrl}/api/media`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Dune', mediaType: 'book', currentPage: 20, currentChapter: 1 }),
    });
    assert.equal(createdRes.status, 201);
    const { item } = (await createdRes.json()) as { item: any };
    assert.equal(item.title, 'Dune');

    const badPatch = await fetch(`${baseUrl}/api/media/${item.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ overallRating: 99 }),
    });
    assert.equal(badPatch.status, 400);

    const missingPatch = await fetch(`${baseUrl}/api/media/999`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'paused' }),
    });
    assert.equal(missingPatch.status, 404);

    const goodPatch = await fetch(`${baseUrl}/api/media/${item.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ overallRating: 9 }),
    });
    assert.equal(goodPatch.status, 200);
    assert.equal(((await goodPatch.json()) as any).item.overallRating, 9);

    const listCallsBeforeLog = getListMediaCallCount();

    // Chapter log on book syncs BOTH chapter and page without reloading full library
    const logRes = await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mediaItemId: item.id,
        unitType: 'chapter',
        chapterNumber: 3,
        pageNumber: 85,
        rating: 9,
      }),
    });
    assert.equal(logRes.status, 201);
    const logJson = (await logRes.json()) as any;
    assert.equal(logJson.item.currentChapter, 3);
    assert.equal(logJson.item.currentPage, 85);
    assert.equal(getListMediaCallCount(), listCallsBeforeLog);

    // Retroactive chapter log does NOT regress progress
    const retroRes = await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mediaItemId: item.id,
        unitType: 'chapter',
        chapterNumber: 2,
        pageNumber: 40,
      }),
    });
    assert.equal(retroRes.status, 201);
    const retroJson = (await retroRes.json()) as any;
    assert.equal(retroJson.item.currentChapter, 3);
    assert.equal(retroJson.item.currentPage, 85);

    const delLog = await fetch(`${baseUrl}/api/logs/${logJson.log.id}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(delLog.status, 200);

    const bootstrap = await fetch(`${baseUrl}/api/bootstrap`, { headers });
    assert.equal(bootstrap.status, 200);
    const bootJson = (await bootstrap.json()) as any;
    assert.equal(bootJson.items.length, 1);

    const delMedia = await fetch(`${baseUrl}/api/media/${item.id}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(delMedia.status, 200);
  });

  it('guards /api/cover-proxy and returns JSON 404 for unknown API paths', async () => {
    const missing = await fetch(`${baseUrl}/api/cover-proxy`);
    assert.equal(missing.status, 400);

    const ssrf = await fetch(`${baseUrl}/api/cover-proxy?url=${encodeURIComponent('http://127.0.0.1/')}`);
    assert.equal(ssrf.status, 403);

    const unknown = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(unknown.status, 404);
    assert.equal(((await unknown.json()) as any).error, 'Endpoint introuvable.');
  });
});
