import express from 'express';
import { requireAuth as defaultRequireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  createMediaItemForUser as defaultCreateMediaItemForUser,
  createUnitLogForUser as defaultCreateUnitLogForUser,
  deleteMediaItemForUser as defaultDeleteMediaItemForUser,
  deleteUnitLogForUser as defaultDeleteUnitLogForUser,
  getMediaItemForUser as defaultGetMediaItemForUser,
  getOrCreateUser as defaultGetOrCreateUser,
  listMediaItemsForUser as defaultListMediaItemsForUser,
  listUnitLogsForUser as defaultListUnitLogsForUser,
  updateMediaItemForUser as defaultUpdateMediaItemForUser,
} from '../db/repository.ts';
import {
  computeSeasonsBreakdownFromEpisodes,
  fetchTvMazeSeriesGuide as defaultFetchTvMazeSeriesGuide,
  searchOfficialCatalog as defaultSearchOfficialCatalog,
} from './catalog.ts';
import { autoEnrichMedia as defaultAutoEnrichMedia } from './enrich.ts';
import { isSafeExternalUrl, safeFetchWithRedirectGuard, SecurityError } from './security.ts';
import {
  validateCreateMediaBody,
  validateCreateUnitLogBody,
  validateUpdateMediaBody,
} from './validation.ts';
import type { CatalogSearchResult, MediaType } from '../types/media.ts';

export interface AppDependencies {
  requireAuth?: typeof defaultRequireAuth;
  getOrCreateUser?: typeof defaultGetOrCreateUser;
  listMediaItemsForUser?: typeof defaultListMediaItemsForUser;
  getMediaItemForUser?: typeof defaultGetMediaItemForUser;
  createMediaItemForUser?: typeof defaultCreateMediaItemForUser;
  updateMediaItemForUser?: typeof defaultUpdateMediaItemForUser;
  deleteMediaItemForUser?: typeof defaultDeleteMediaItemForUser;
  listUnitLogsForUser?: typeof defaultListUnitLogsForUser;
  createUnitLogForUser?: typeof defaultCreateUnitLogForUser;
  deleteUnitLogForUser?: typeof defaultDeleteUnitLogForUser;
  searchOfficialCatalog?: typeof defaultSearchOfficialCatalog;
  fetchTvMazeSeriesGuide?: typeof defaultFetchTvMazeSeriesGuide;
  autoEnrichMedia?: typeof defaultAutoEnrichMedia;
  fetchCover?: typeof safeFetchWithRedirectGuard;
}

export function createApp(deps: AppDependencies = {}) {
  const requireAuth = deps.requireAuth ?? defaultRequireAuth;
  const getOrCreateUser = deps.getOrCreateUser ?? defaultGetOrCreateUser;
  const listMediaItemsForUser = deps.listMediaItemsForUser ?? defaultListMediaItemsForUser;
  const getMediaItemForUser = deps.getMediaItemForUser ?? defaultGetMediaItemForUser;
  const createMediaItemForUser = deps.createMediaItemForUser ?? defaultCreateMediaItemForUser;
  const updateMediaItemForUser = deps.updateMediaItemForUser ?? defaultUpdateMediaItemForUser;
  const deleteMediaItemForUser = deps.deleteMediaItemForUser ?? defaultDeleteMediaItemForUser;
  const listUnitLogsForUser = deps.listUnitLogsForUser ?? defaultListUnitLogsForUser;
  const createUnitLogForUser = deps.createUnitLogForUser ?? defaultCreateUnitLogForUser;
  const deleteUnitLogForUser = deps.deleteUnitLogForUser ?? defaultDeleteUnitLogForUser;
  const searchOfficialCatalog = deps.searchOfficialCatalog ?? defaultSearchOfficialCatalog;
  const fetchTvMazeSeriesGuide = deps.fetchTvMazeSeriesGuide ?? defaultFetchTvMazeSeriesGuide;
  const autoEnrichMedia = deps.autoEnrichMedia ?? defaultAutoEnrichMedia;
  const fetchCover = deps.fetchCover ?? safeFetchWithRedirectGuard;

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Cover proxy for official HTTPS covers with SSRF, redirect, and payload-size guards
  app.get('/api/cover-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Paramètre url manquant.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'URL invalide.' });
      return;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      res.status(400).json({ error: 'Protocole URL non autorisé.' });
      return;
    }

    if (!isSafeExternalUrl(parsed.toString())) {
      res.status(403).json({ error: 'Hôte externe interdit.' });
      return;
    }

    try {
      const { response: upstream, buffer } = await fetchCover(
        parsed.toString(),
        {
          headers: {
            'User-Agent': 'KirokuPersonalTracker/1.0',
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          },
        },
        {
          maxRedirects: 3,
          maxBytes: 8 * 1024 * 1024,
          timeoutMs: 8000,
        }
      );

      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/') || contentType.includes('svg')) {
        res.status(415).end();
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.send(buffer);
    } catch (err) {
      if (err instanceof SecurityError) {
        if (err.code === 'SSRF_BLOCKED') {
          res.status(403).json({ error: err.message });
          return;
        }
        if (err.code === 'PAYLOAD_TOO_LARGE') {
          res.status(413).json({ error: err.message });
          return;
        }
        res.status(400).json({ error: err.message });
        return;
      }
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

      if (cleanUrl && !isSafeExternalUrl(cleanUrl)) {
        res.status(403).json({
          error: "L'URL fournie pointe vers une adresse non autorisée.",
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
        error:
          error.message || "Impossible de récupérer automatiquement les informations sur le Web.",
      });
    }
  });

  // Create a media item
  app.post('/api/media', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@private.local`;

      const parsed = validateCreateMediaBody(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      await getOrCreateUser(uid, email, req.user!.name || null);

      // If TVMaze series lacks season/episode totals or breakdown, enrich automatically
      const payload = { ...parsed.data };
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

      const parsed = validateUpdateMediaBody(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const updated = await updateMediaItemForUser(uid, itemId, parsed.data);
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
      const parsed = validateCreateUnitLogBody(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const log = await createUnitLogForUser(uid, parsed.data);
      const updatedParent = await getMediaItemForUser(uid, parsed.data.mediaItemId);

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

  // Ensure unknown API routes always return JSON 404 rather than SPA index.html
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint introuvable.' });
  });

  return app;
}
