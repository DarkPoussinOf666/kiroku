import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { requireAuth } from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';
import {
  createMediaItemForUser,
  createUnitLogForUser,
  deleteMediaItemForUser,
  deleteUnitLogForUser,
  getOrCreateUser,
  listMediaItemsForUser,
  listUnitLogsForUser,
  updateMediaItemForUser,
} from './src/db/repository.ts';
import {
  computeSeasonsBreakdownFromEpisodes,
  fetchTvMazeSeriesGuide,
  searchOfficialCatalog,
} from './src/server/catalog.ts';
import { autoEnrichMedia } from './src/server/enrich.ts';
import type { CatalogSearchResult, MediaType } from './src/types/media.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Cover proxy for official HTTPS covers with browser + Workbox caching
  app.get('/api/cover-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl) {
      res.status(400).end();
      return;
    }

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).end();
        return;
      }
      // Prevent SSRF to private/local addresses
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.startsWith('127.') ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        host.endsWith('.internal')
      ) {
        res.status(403).end();
        return;
      }

      const upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': 'KirokuPersonalTracker/1.0',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(415).end();
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).end();
    }
  });

  // Sync authenticated user & return collection + logs snapshot
  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@private.local`;
      const name = req.user!.name || null;

      const profile = await getOrCreateUser(uid, email, name);
      const [items, logs] = await Promise.all([
        listMediaItemsForUser(uid),
        listUnitLogsForUser(uid),
      ]);

      res.json({ profile, items, logs });
    } catch (error: any) {
      console.error('Failed in /api/bootstrap:', error);
      res.status(500).json({ error: error.message || 'Erreur lors du chargement de vos données.' });
    }
  });

  // Search official covers & metadata
  app.get('/api/catalog/search', requireAuth, async (req: AuthRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const rawType = typeof req.query.type === 'string' ? req.query.type : 'book';
      const allowedTypes: MediaType[] = ['book', 'series', 'movie', 'manga'];
      const mediaType: MediaType = allowedTypes.includes(rawType as MediaType)
        ? (rawType as MediaType)
        : 'book';

      const results = await searchOfficialCatalog(q, mediaType);
      res.json({ results });
    } catch (error: any) {
      console.error('Catalog search error:', error);
      res.status(500).json({ error: 'La recherche catalogue est temporairement indisponible.' });
    }
  });

  // Fetch official season/episode breakdown for TVMaze series
  app.get('/api/catalog/series/:externalId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const guide = await fetchTvMazeSeriesGuide(req.params.externalId);
      if (!guide) {
        res.status(404).json({ error: 'Guide des épisodes indisponible pour cette série.' });
        return;
      }
      res.json(guide);
    } catch (error: any) {
      console.error('Series guide error:', error);
      res.status(500).json({ error: 'Impossible de récupérer les épisodes.' });
    }
  });

  // Auto-enrich metadata from hybrid official catalogs + Gemini Web Search & URL Context
  app.post('/api/catalog/auto-enrich', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { query, url, mediaType, seedCandidate } = req.body || {};
      const cleanQuery = typeof query === 'string' ? query.trim() : '';
      const cleanUrl = typeof url === 'string' ? url.trim() : '';
      const seed =
        seedCandidate && typeof seedCandidate === 'object'
          ? (seedCandidate as CatalogSearchResult)
          : null;

      if (!cleanQuery && !cleanUrl && !seed) {
        res.status(400).json({
          error: 'Veuillez saisir un titre ou coller un lien web à analyser.',
        });
        return;
      }

      if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
        res.status(400).json({
          error: 'Le lien fourni doit commencer par http:// ou https://.',
        });
        return;
      }

      const allowedTypes: MediaType[] = ['book', 'series', 'movie', 'manga'];
      const validType: MediaType | undefined = allowedTypes.includes(mediaType as MediaType)
        ? (mediaType as MediaType)
        : undefined;

      const preview = await autoEnrichMedia({
        query: cleanQuery || undefined,
        url: cleanUrl || undefined,
        mediaType: validType,
        seedCandidate: seed,
      });

      res.json({ preview });
    } catch (error: any) {
      console.error('Auto-enrich error:', error);
      res.status(500).json({
        error: error.message || "Impossible de récupérer automatiquement les informations sur le Web.",
      });
    }
  });

  // Create a media item
  app.post('/api/media', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@private.local`;
      await getOrCreateUser(uid, email, req.user!.name || null);

      const { title, mediaType } = req.body || {};
      if (!title || typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ error: 'Le titre est requis.' });
        return;
      }
      if (!['book', 'series', 'movie', 'manga'].includes(mediaType)) {
        res.status(400).json({ error: "Type d'ouvrage invalide." });
        return;
      }

      // If TVMaze series lacks season/episode totals or breakdown, enrich automatically
      const payload = { ...req.body };
      if (
        payload.mediaType === 'series' &&
        payload.externalSource === 'tvmaze' &&
        payload.externalId &&
        (!payload.totalSeasons || !payload.totalEpisodes || !payload.seasonsBreakdown)
      ) {
        try {
          const guide = await fetchTvMazeSeriesGuide(String(payload.externalId));
          if (guide) {
            payload.totalSeasons = payload.totalSeasons || guide.totalSeasons;
            payload.totalEpisodes = payload.totalEpisodes || guide.totalEpisodes;
            if (!payload.seasonsBreakdown && guide.episodes.length > 0) {
              payload.seasonsBreakdown = computeSeasonsBreakdownFromEpisodes(guide.episodes);
            }
          }
        } catch {
          // Non-blocking enrichment
        }
      }

      const item = await createMediaItemForUser(uid, payload);
      res.status(201).json({ item });
    } catch (error: any) {
      console.error('Failed to create media item:', error);
      res.status(500).json({ error: error.message || "Erreur lors de l'ajout." });
    }
  });

  // Update a media item
  app.patch('/api/media/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const itemId = Number(req.params.id);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      const updated = await updateMediaItemForUser(uid, itemId, req.body || {});
      if (!updated) {
        res.status(404).json({ error: 'Ouvrage introuvable.' });
        return;
      }
      res.json({ item: updated });
    } catch (error: any) {
      console.error('Failed to update media item:', error);
      res.status(500).json({ error: error.message || 'Erreur lors de la mise à jour.' });
    }
  });

  // Delete a media item
  app.delete('/api/media/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const itemId = Number(req.params.id);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      const deleted = await deleteMediaItemForUser(uid, itemId);
      if (!deleted) {
        res.status(404).json({ error: 'Ouvrage introuvable.' });
        return;
      }
      res.json({ ok: true });
    } catch (error: any) {
      console.error('Failed to delete media item:', error);
      res.status(500).json({ error: error.message || 'Erreur lors de la suppression.' });
    }
  });

  // Create a unit log (episode rating, chapter rating, reading session, movie watch)
  app.post('/api/logs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { mediaItemId, unitType, trackedDate } = req.body || {};

      if (!Number.isInteger(Number(mediaItemId))) {
        res.status(400).json({ error: 'Ouvrage cible invalide.' });
        return;
      }
      if (!['episode', 'chapter', 'reading_session', 'movie_watch'].includes(unitType)) {
        res.status(400).json({ error: "Type d'entrée invalide." });
        return;
      }

      const log = await createUnitLogForUser(uid, {
        ...req.body,
        mediaItemId: Number(mediaItemId),
        trackedDate: trackedDate || new Date().toISOString().slice(0, 10),
      });
      const updatedItems = await listMediaItemsForUser(uid);
      const updatedParent = updatedItems.find((i) => i.id === Number(mediaItemId)) || null;

      res.status(201).json({ log, item: updatedParent });
    } catch (error: any) {
      console.error('Failed to create unit log:', error);
      res.status(500).json({ error: error.message || "Erreur lors de l'enregistrement." });
    }
  });

  // Delete a unit log
  app.delete('/api/logs/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const logId = Number(req.params.id);
      if (!Number.isInteger(logId) || logId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      const deleted = await deleteUnitLogForUser(uid, logId);
      if (!deleted) {
        res.status(404).json({ error: 'Entrée introuvable.' });
        return;
      }
      res.json({ ok: true });
    } catch (error: any) {
      console.error('Failed to delete unit log:', error);
      res.status(500).json({ error: error.message || 'Erreur lors de la suppression.' });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          const patchedCode = result.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));');
          res
            .status(200)
            .set('Content-Type', 'application/javascript; charset=utf-8')
            .set('Cache-Control', 'no-cache')
            .send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
