import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CatalogSearchResult,
  CoverCandidate,
  MediaType,
  SeasonBreakdown,
  WebAutoFillPreview,
  WebSourceLink,
  WorkStatus,
} from '../types/media.ts';
import {
  computeSeasonsBreakdownFromEpisodes,
  fetchTvMazeSeriesGuide,
  searchOfficialCatalog,
} from './catalog.ts';

interface PreviewCacheEntry {
  expiresAt: number;
  value: WebAutoFillPreview;
}

const PREVIEW_CACHE_TTL_MS = 5 * 60 * 1000;
const previewCache = new Map<string, PreviewCacheEntry>();

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function cleanPageTitle(rawTitle: string): string {
  return rawTitle
    .split(/\s*[|—–]\s*|\s+-\s+/)[0]
    .replace(/\s*\(\d{4}\)\s*$/, '')
    .trim();
}

interface ExtractedUrlMetadata {
  imageUrl: string | null;
  pageTitle: string | null;
  description: string | null;
  mediaTypeHint: MediaType | null;
  title: string | null;
  creator: string | null;
  releaseDate: string | null;
  genres: string | null;
  totalPages: number | null;
  totalSeasons: number | null;
  totalEpisodes: number | null;
  runtimeMinutes: number | null;
}

function parseIsoDurationMinutes(iso: unknown): number | null {
  if (typeof iso !== 'string') return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const mins = match[2] ? Number(match[2]) : 0;
  const total = hours * 60 + mins;
  return total > 0 ? total : null;
}

function extractPersonNames(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val.trim() || null;
  if (Array.isArray(val)) {
    const names = val
      .map((item) => (typeof item === 'string' ? item : item?.name))
      .filter((n): n is string => typeof n === 'string' && n.trim().length > 0);
    return names.length > 0 ? names.slice(0, 3).join(', ') : null;
  }
  if (typeof val === 'object' && typeof (val as any).name === 'string') {
    return (val as any).name.trim() || null;
  }
  return null;
}

function parseJsonLdBlocks(html: string): Partial<ExtractedUrlMetadata> {
  const result: Partial<ExtractedUrlMetadata> = {};
  const scriptRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const json = JSON.parse(match[1].trim());
      const nodes = Array.isArray(json)
        ? json
        : Array.isArray(json?.['@graph'])
        ? json['@graph']
        : [json];

      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const typeStr = String(node['@type'] || '').toLowerCase();

        if (typeStr.includes('tvseries') || typeStr.includes('tvseason')) {
          result.mediaTypeHint = result.mediaTypeHint || 'series';
        } else if (typeStr.includes('movie') || typeStr.includes('film')) {
          result.mediaTypeHint = result.mediaTypeHint || 'movie';
        } else if (typeStr.includes('book')) {
          result.mediaTypeHint = result.mediaTypeHint || 'book';
        }

        if (!result.title && typeof node.name === 'string') {
          result.title = decodeHtmlEntities(node.name);
        }
        if (!result.description && typeof node.description === 'string') {
          result.description = decodeHtmlEntities(node.description);
        }
        if (!result.creator) {
          result.creator =
            extractPersonNames(node.author) ||
            extractPersonNames(node.director) ||
            extractPersonNames(node.creator);
        }
        if (!result.releaseDate && typeof node.datePublished === 'string') {
          const m = node.datePublished.match(/\b(18|19|20)\d{2}(?:-\d{2}(?:-\d{2})?)?\b/);
          if (m) result.releaseDate = m[0];
        }
        if (!result.genres && node.genre) {
          if (Array.isArray(node.genre)) {
            result.genres = node.genre.slice(0, 3).join(', ');
          } else if (typeof node.genre === 'string') {
            result.genres = node.genre;
          }
        }
        if (!result.totalPages && typeof node.numberOfPages === 'number' && node.numberOfPages > 0) {
          result.totalPages = node.numberOfPages;
        }
        if (
          !result.totalSeasons &&
          typeof node.numberOfSeasons === 'number' &&
          node.numberOfSeasons > 0
        ) {
          result.totalSeasons = node.numberOfSeasons;
        }
        if (
          !result.totalEpisodes &&
          typeof node.numberOfEpisodes === 'number' &&
          node.numberOfEpisodes > 0
        ) {
          result.totalEpisodes = node.numberOfEpisodes;
        }
        if (!result.runtimeMinutes && node.duration) {
          result.runtimeMinutes = parseIsoDurationMinutes(node.duration);
        }
        if (!result.imageUrl && node.image) {
          const img =
            typeof node.image === 'string'
              ? node.image
              : Array.isArray(node.image)
              ? typeof node.image[0] === 'string'
                ? node.image[0]
                : node.image[0]?.url
              : node.image?.url;
          if (typeof img === 'string' && isSafeExternalUrl(img)) {
            result.imageUrl = img;
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return result;
}

async function extractWebMetadataFromUrl(targetUrl: string): Promise<ExtractedUrlMetadata> {
  const empty: ExtractedUrlMetadata = {
    imageUrl: null,
    pageTitle: null,
    description: null,
    mediaTypeHint: null,
    title: null,
    creator: null,
    releaseDate: null,
    genres: null,
    totalPages: null,
    totalSeasons: null,
    totalEpisodes: null,
    runtimeMinutes: null,
  };

  if (!isSafeExternalUrl(targetUrl)) {
    return empty;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; KirokuPersonalTracker/1.0; +https://example.local)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return empty;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      await res.body?.cancel().catch(() => {});
      return empty;
    }

    const html = (await res.text()).slice(0, 180000);
    const jsonLd = parseJsonLdBlocks(html);

    const ogImgMatch =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);

    const ogTitleMatch =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
      html.match(/<title[^>]*>([^<]+)<\/title>/i);

    const ogDescMatch =
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

    const ogTypeMatch = html.match(
      /<meta[^>]+property=["']og:type["'][^>]+content=["']([^"']+)["']/i
    );

    let resolvedImage: string | null = jsonLd.imageUrl || null;
    if (!resolvedImage && ogImgMatch?.[1]) {
      const raw = decodeHtmlEntities(ogImgMatch[1]);
      try {
        const abs = new URL(raw, targetUrl).toString();
        if (isSafeExternalUrl(abs)) {
          resolvedImage = abs;
        }
      } catch {
        resolvedImage = null;
      }
    }

    const pageTitle = ogTitleMatch?.[1] ? decodeHtmlEntities(ogTitleMatch[1]) : null;
    const ogType = ogTypeMatch?.[1]?.toLowerCase() || '';
    let mediaTypeHint: MediaType | null = jsonLd.mediaTypeHint || null;
    if (!mediaTypeHint) {
      if (ogType.includes('video.tv_show') || /betaseries|tvmaze|\/series\//i.test(targetUrl)) {
        mediaTypeHint = 'series';
      } else if (ogType.includes('video.movie') || /letterboxd|\/film\//i.test(targetUrl)) {
        mediaTypeHint = 'movie';
      } else if (ogType.includes('book') || /babelio|goodreads|openlibrary/i.test(targetUrl)) {
        mediaTypeHint = 'book';
      } else if (/nautiljon|manga-news|anilist\.co\/manga|myanimelist\.net\/manga/i.test(targetUrl)) {
        mediaTypeHint = 'manga';
      }
    }

    return {
      imageUrl: resolvedImage,
      pageTitle,
      description: jsonLd.description || (ogDescMatch?.[1] ? decodeHtmlEntities(ogDescMatch[1]) : null),
      mediaTypeHint,
      title: jsonLd.title || (pageTitle ? cleanPageTitle(pageTitle) : null),
      creator: jsonLd.creator || null,
      releaseDate: jsonLd.releaseDate || null,
      genres: jsonLd.genres || null,
      totalPages: jsonLd.totalPages ?? null,
      totalSeasons: jsonLd.totalSeasons ?? null,
      totalEpisodes: jsonLd.totalEpisodes ?? null,
      runtimeMinutes: jsonLd.runtimeMinutes ?? null,
    };
  } catch {
    return empty;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWikipediaSummary(title: string): Promise<{
  synopsis: string | null;
  imageUrl: string | null;
  pageUrl: string | null;
} | null> {
  if (!title.trim()) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const searchUrl = `https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      title
    )}&srlimit=1&format=json`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'KirokuPersonalTracker/1.0' },
      signal: controller.signal,
    });
    if (!searchRes.ok) {
      await searchRes.body?.cancel().catch(() => {});
      return null;
    }
    const searchJson = JSON.parse(await searchRes.text()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const matchedTitle = searchJson?.query?.search?.[0]?.title;
    if (!matchedTitle) return null;

    const sumRes = await fetch(
      `https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(matchedTitle)}`,
      {
        headers: { 'User-Agent': 'KirokuPersonalTracker/1.0' },
        signal: controller.signal,
      }
    );
    if (!sumRes.ok) {
      await sumRes.body?.cancel().catch(() => {});
      return null;
    }
    const sumJson = JSON.parse(await sumRes.text()) as {
      extract?: string;
      thumbnail?: { source?: string };
      originalimage?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
    };

    return {
      synopsis: sumJson.extract?.trim() || null,
      imageUrl: sumJson.originalimage?.source || sumJson.thumbnail?.source || null,
      pageUrl: sumJson.content_urls?.desktop?.page || null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface GeminiEnrichResult {
  mediaType?: MediaType;
  title?: string;
  originalTitle?: string | null;
  creator?: string | null;
  releaseDate?: string | null;
  releaseYear?: number | null;
  workStatus?: WorkStatus | null;
  synopsis?: string | null;
  genres?: string | null;
  totalPages?: number | null;
  totalVolumes?: number | null;
  totalChapters?: number | null;
  runtimeMinutes?: number | null;
  seasonsBreakdown?: SeasonBreakdown[] | null;
  sources: WebSourceLink[];
  quotaExhausted?: boolean;
}

function normalizeWorkStatus(raw: unknown): WorkStatus | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toLowerCase();
  if (val === 'ongoing' || val === 'ended' || val === 'hiatus' || val === 'cancelled' || val === 'upcoming') {
    return val;
  }
  return null;
}

function parseJsonSafe(rawText: string): any | null {
  const trimmed = rawText.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function isQuotaOrRateError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  const status = (err as any)?.status;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota') ||
    msg.toLowerCase().includes('rate limit')
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runGeminiWebExtraction(params: {
  query?: string;
  url?: string;
  mediaTypeHint?: MediaType;
  seedCandidate?: CatalogSearchResult | null;
  urlMeta?: ExtractedUrlMetadata | null;
}): Promise<GeminiEnrichResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { sources: [] };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const hintDetails: string[] = [];
  if (params.urlMeta?.pageTitle) hintDetails.push(`Titre de la page : "${params.urlMeta.pageTitle}"`);
  if (params.urlMeta?.creator) hintDetails.push(`Créateur détecté : "${params.urlMeta.creator}"`);
  if (params.urlMeta?.releaseDate) hintDetails.push(`Date détectée : "${params.urlMeta.releaseDate}"`);
  if (params.urlMeta?.description) {
    hintDetails.push(`Description extraite : "${params.urlMeta.description.slice(0, 400)}"`);
  }

  const targetDescription = params.url
    ? `URL fournie par l'utilisateur : ${params.url}${hintDetails.length > 0 ? `\nIndices extraits de la page :\n- ${hintDetails.join('\n- ')}` : ''}`
    : params.seedCandidate
    ? `Œuvre sélectionnée : "${params.seedCandidate.title}" (${params.seedCandidate.mediaType}, ${params.seedCandidate.releaseYear || 'année inconnue'}, créateur : ${params.seedCandidate.creator || 'inconnu'})`
    : `Recherche utilisateur : "${params.query || ''}"`;

  const resolvedHint = params.mediaTypeHint || params.urlMeta?.mediaTypeHint;
  const hintText = resolvedHint
    ? `Catégorie pressentie : ${resolvedHint} (tu peux la corriger si l'URL ou l'œuvre correspond clairement à une autre catégorie parmi book, series, movie, manga).`
    : `Détermine automatiquement la catégorie exacte parmi : book, series, movie, manga.`;

  const prompt = `Tu es un documentaliste culturel précis. Recherche sur le Web (et consulte l'URL si fournie) les informations officielles et à jour pour l'œuvre suivante :
${targetDescription}
${hintText}

Exigences strictes :
1. Réponds en français (titre français officiel connu si disponible, synopsis clair en français en 3 à 4 phrases sans spoilers majeurs, genres en français).
2. "releaseDate" : date de première parution ou première diffusion exacte au format YYYY-MM-DD (ou YYYY-MM / YYYY si seul le mois ou l'année est connu).
3. "workStatus" : statut officiel actuel de l'œuvre dans le monde réel, exclusivement parmi : "ongoing", "ended", "hiatus", "cancelled", "upcoming".
4. Pour une série (ou anime) : remplis "seasonsBreakdown" avec le numéro de chaque saison sortie ou officiellement diffusée (1, 2, 3...) et son nombre exact d'épisodes ("episodeCount") ainsi que l'année ("airYear").
5. Pour un manga : renseigne "totalVolumes" et "totalChapters" connus à ce jour si disponibles.
6. Pour un livre : renseigne "totalPages" si connu.
7. Pour un film : renseigne "runtimeMinutes" (durée en minutes).
8. Ne devine pas de données incertaines : laisse null si introuvable.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      mediaType: {
        type: Type.STRING,
        description: "Catégorie exacte : 'book', 'series', 'movie', ou 'manga'.",
      },
      title: {
        type: Type.STRING,
        description: 'Titre officiel en français (ou titre usuel principal).',
      },
      originalTitle: {
        type: Type.STRING,
        nullable: true,
        description: 'Titre original si différent.',
      },
      creator: {
        type: Type.STRING,
        nullable: true,
        description: 'Auteur, réalisateur, mangaka ou créateur/diffuseur principal.',
      },
      releaseDate: {
        type: Type.STRING,
        nullable: true,
        description: 'Date exacte de sortie ou première diffusion (YYYY-MM-DD, YYYY-MM ou YYYY).',
      },
      releaseYear: {
        type: Type.INTEGER,
        nullable: true,
        description: 'Année de sortie.',
      },
      workStatus: {
        type: Type.STRING,
        nullable: true,
        description: "Statut officiel : 'ongoing', 'ended', 'hiatus', 'cancelled' ou 'upcoming'.",
      },
      genres: {
        type: Type.STRING,
        nullable: true,
        description: '2 à 3 genres séparés par des virgules en français.',
      },
      synopsis: {
        type: Type.STRING,
        nullable: true,
        description: 'Synopsis clair en français (3 à 4 phrases maximum, sans spoiler).',
      },
      totalPages: { type: Type.INTEGER, nullable: true },
      totalVolumes: { type: Type.INTEGER, nullable: true },
      totalChapters: { type: Type.INTEGER, nullable: true },
      runtimeMinutes: { type: Type.INTEGER, nullable: true },
      seasonsBreakdown: {
        type: Type.ARRAY,
        nullable: true,
        items: {
          type: Type.OBJECT,
          properties: {
            seasonNumber: { type: Type.INTEGER },
            episodeCount: { type: Type.INTEGER },
            airYear: { type: Type.INTEGER, nullable: true },
          },
          required: ['seasonNumber', 'episodeCount'],
        },
      },
    },
    required: ['mediaType', 'title'],
  };

  const searchTools: any[] = params.url
    ? [{ urlContext: {} }, { googleSearch: {} }]
    : [{ googleSearch: {} }];

  const attempts: Array<{
    model: string;
    tools?: any[];
    thinkingLevel?: ThinkingLevel;
  }> = [
    { model: 'gemini-4-hydrogen', tools: searchTools, thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', tools: searchTools },
    { model: 'gemini-3.1-flash-lite' },
  ];

  let response: any = null;
  let sawQuotaExhausted = false;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const config: any = {
        responseMimeType: 'application/json',
        responseSchema,
      };
      if (attempt.tools) config.tools = attempt.tools;
      if (attempt.thinkingLevel) {
        config.thinkingConfig = { thinkingLevel: attempt.thinkingLevel };
      }

      response = await ai.models.generateContent({
        model: attempt.model,
        contents: prompt,
        config,
      });
      break;
    } catch (err) {
      if (isQuotaOrRateError(err)) {
        sawQuotaExhausted = true;
        console.warn(`Gemini quota/rate-limit on ${attempt.model}${attempt.tools ? ' (with web tools)' : ''}.`);
        if (i < attempts.length - 1) {
          await delay(700);
        }
        continue;
      }
      // For non-quota errors (e.g. tool unsupported on fallback model), continue to next attempt
      console.warn(`Gemini attempt failed on ${attempt.model}:`, (err as any)?.message || err);
    }
  }

  if (!response) {
    return { sources: [], quotaExhausted: sawQuotaExhausted };
  }

  const parsed = parseJsonSafe(response.text || '');

  const sources: WebSourceLink[] = [];
  const seenUrls = new Set<string>();
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  for (const ch of chunks as any[]) {
    const uri = ch?.web?.uri;
    const title = ch?.web?.title;
    if (uri && typeof uri === 'string' && !seenUrls.has(uri)) {
      seenUrls.add(uri);
      try {
        sources.push({
          title: title ? String(title) : new URL(uri).hostname,
          url: uri,
        });
      } catch {
        // Ignore malformed URIs
      }
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { sources, quotaExhausted: sawQuotaExhausted };
  }

  const rawType = String(parsed.mediaType || '').toLowerCase();
  const validType: MediaType | undefined =
    rawType === 'book' || rawType === 'series' || rawType === 'movie' || rawType === 'manga'
      ? (rawType as MediaType)
      : undefined;

  let seasonsBreakdown: SeasonBreakdown[] | null = null;
  if (Array.isArray(parsed.seasonsBreakdown) && parsed.seasonsBreakdown.length > 0) {
    const cleanedSeasons = parsed.seasonsBreakdown
      .filter(
        (s: any) =>
          Number.isInteger(s?.seasonNumber) &&
          s.seasonNumber > 0 &&
          Number.isInteger(s?.episodeCount) &&
          s.episodeCount >= 0
      )
      .map((s: any) => ({
        seasonNumber: Number(s.seasonNumber),
        episodeCount: Number(s.episodeCount),
        airYear: typeof s.airYear === 'number' ? s.airYear : null,
      }))
      .sort((a: SeasonBreakdown, b: SeasonBreakdown) => a.seasonNumber - b.seasonNumber);

    if (cleanedSeasons.length > 0) {
      seasonsBreakdown = cleanedSeasons;
    }
  }

  const parsedYear =
    typeof parsed.releaseYear === 'number'
      ? parsed.releaseYear
      : typeof parsed.releaseDate === 'string' && /^\d{4}/.test(parsed.releaseDate)
      ? Number(parsed.releaseDate.slice(0, 4))
      : null;

  return {
    mediaType: validType,
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : undefined,
    originalTitle: typeof parsed.originalTitle === 'string' ? parsed.originalTitle.trim() || null : null,
    creator: typeof parsed.creator === 'string' ? parsed.creator.trim() || null : null,
    releaseDate: typeof parsed.releaseDate === 'string' ? parsed.releaseDate.trim() || null : null,
    releaseYear: parsedYear,
    workStatus: normalizeWorkStatus(parsed.workStatus),
    synopsis: typeof parsed.synopsis === 'string' ? parsed.synopsis.trim() || null : null,
    genres: typeof parsed.genres === 'string' ? parsed.genres.trim() || null : null,
    totalPages: typeof parsed.totalPages === 'number' && parsed.totalPages > 0 ? parsed.totalPages : null,
    totalVolumes: typeof parsed.totalVolumes === 'number' && parsed.totalVolumes > 0 ? parsed.totalVolumes : null,
    totalChapters: typeof parsed.totalChapters === 'number' && parsed.totalChapters > 0 ? parsed.totalChapters : null,
    runtimeMinutes: typeof parsed.runtimeMinutes === 'number' && parsed.runtimeMinutes > 0 ? parsed.runtimeMinutes : null,
    seasonsBreakdown,
    sources,
    quotaExhausted: false,
  };
}

export async function autoEnrichMedia(input: {
  query?: string;
  url?: string;
  mediaType?: MediaType;
  seedCandidate?: CatalogSearchResult | null;
}): Promise<WebAutoFillPreview> {
  const cleanUrl = input.url?.trim() || undefined;
  const cleanQuery = input.query?.trim() || undefined;
  const seed = input.seedCandidate || null;

  const cacheKey = JSON.stringify({
    q: cleanQuery?.toLowerCase() || '',
    u: cleanUrl || '',
    t: seed?.mediaType || input.mediaType || '',
    s: seed?.externalId || '',
  });
  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // Step 1: Extract structured OpenGraph + Schema.org JSON-LD from URL if provided
  const urlMeta = await extractWebMetadataFromUrl(cleanUrl || '');

  // Step 2: Run Gemini Web extraction with retry + lightweight fallback model
  const webData = await runGeminiWebExtraction({
    query: cleanQuery,
    url: cleanUrl,
    mediaTypeHint: seed?.mediaType || input.mediaType || urlMeta.mediaTypeHint || undefined,
    seedCandidate: seed,
    urlMeta,
  });

  const resolvedType: MediaType =
    webData.mediaType || seed?.mediaType || urlMeta.mediaTypeHint || input.mediaType || 'book';

  const searchTitle =
    webData.title ||
    seed?.title ||
    urlMeta.title ||
    (urlMeta.pageTitle ? cleanPageTitle(urlMeta.pageTitle) : '') ||
    cleanQuery ||
    'Nouvel ouvrage';

  // Step 3: Query official catalogs + Wikipedia FR in parallel for high-res covers, IDs & fallback French summary
  const [catalogPrimary, catalogOrig, wikiData] = await Promise.all([
    searchTitle ? searchOfficialCatalog(searchTitle, resolvedType).catch(() => []) : Promise.resolve([]),
    webData.originalTitle && webData.originalTitle !== searchTitle
      ? searchOfficialCatalog(webData.originalTitle, resolvedType).catch(() => [])
      : Promise.resolve([]),
    !webData.synopsis ? fetchWikipediaSummary(searchTitle) : Promise.resolve(null),
  ]);

  const catalogMatches = catalogPrimary.length > 0 ? catalogPrimary : catalogOrig;
  const bestCatalog = seed || catalogMatches[0] || null;

  // Step 4: If TVMaze series matched, fetch TVMaze episodes for authoritative season breakdown
  let tvMazeSeasons: SeasonBreakdown[] | null = null;
  if (resolvedType === 'series' && bestCatalog?.externalSource === 'tvmaze' && bestCatalog.externalId) {
    const guide = await fetchTvMazeSeriesGuide(bestCatalog.externalId);
    if (guide && guide.episodes.length > 0) {
      tvMazeSeasons = computeSeasonsBreakdownFromEpisodes(guide.episodes);
    }
  }

  // Merge cover candidates (official catalogs first, then URL OG/JSON-LD, then Wikipedia)
  const coverCandidates: CoverCandidate[] = [];
  const seenCoverUrls = new Set<string>();

  const pushCover = (url: string | null | undefined, sourceLabel: string) => {
    if (!url || seenCoverUrls.has(url)) return;
    seenCoverUrls.add(url);
    coverCandidates.push({ url, sourceLabel });
  };

  if (seed?.coverUrl) {
    pushCover(seed.coverUrl, `Catalogue (${seed.externalSource})`);
  }
  for (const match of catalogMatches.slice(0, 5)) {
    if (match.coverUrl) {
      pushCover(match.coverUrl, `${match.title} · ${match.externalSource}`);
    }
  }
  if (urlMeta.imageUrl) {
    pushCover(urlMeta.imageUrl, 'Image du lien fourni');
  }
  if (wikiData?.imageUrl) {
    pushCover(wikiData.imageUrl, 'Wikipédia');
  }

  let finalSeasons =
    webData.seasonsBreakdown || tvMazeSeasons || bestCatalog?.seasonsBreakdown || null;
  if (webData.seasonsBreakdown && tvMazeSeasons) {
    finalSeasons =
      webData.seasonsBreakdown.length >= tvMazeSeasons.length
        ? webData.seasonsBreakdown
        : tvMazeSeasons;
  }
  if (!finalSeasons && resolvedType === 'series' && urlMeta.totalSeasons && urlMeta.totalSeasons > 0) {
    const avgEp =
      urlMeta.totalEpisodes && urlMeta.totalSeasons > 0
        ? Math.max(1, Math.round(urlMeta.totalEpisodes / urlMeta.totalSeasons))
        : 0;
    finalSeasons = Array.from({ length: urlMeta.totalSeasons }, (_, idx) => ({
      seasonNumber: idx + 1,
      episodeCount: avgEp,
      airYear: null,
    }));
  }

  const totalSeasons = finalSeasons
    ? finalSeasons.length
    : bestCatalog?.totalSeasons ?? urlMeta.totalSeasons ?? (resolvedType === 'series' ? 1 : null);
  const totalEpisodes = finalSeasons
    ? finalSeasons.reduce((acc, s) => acc + s.episodeCount, 0)
    : bestCatalog?.totalEpisodes ?? urlMeta.totalEpisodes ?? null;

  const sources: WebSourceLink[] = [...webData.sources];
  if (cleanUrl && !sources.some((s) => s.url === cleanUrl)) {
    try {
      sources.unshift({
        title: urlMeta.pageTitle || new URL(cleanUrl).hostname,
        url: cleanUrl,
      });
    } catch {
      // ignore invalid URL
    }
  }
  if (wikiData?.pageUrl && !sources.some((s) => s.url === wikiData.pageUrl)) {
    sources.push({
      title: `Wikipédia · ${searchTitle}`,
      url: wikiData.pageUrl,
    });
  }

  const resolvedReleaseDate =
    webData.releaseDate ?? bestCatalog?.releaseDate ?? urlMeta.releaseDate ?? null;
  const resolvedYear =
    webData.releaseYear ??
    bestCatalog?.releaseYear ??
    (resolvedReleaseDate && /^\d{4}/.test(resolvedReleaseDate)
      ? Number(resolvedReleaseDate.slice(0, 4))
      : null);

  const warning = webData.quotaExhausted
    ? "Quota Gemini temporairement atteint : la fiche a été pré-remplie automatiquement via les catalogues officiels, Wikipédia et les métadonnées de la page. Vous pouvez vérifier/compléter ou vérifier votre clé API dans Settings > Secrets."
    : null;

  const preview: WebAutoFillPreview = {
    mediaType: resolvedType,
    title: webData.title || bestCatalog?.title || searchTitle,
    originalTitle: webData.originalTitle ?? bestCatalog?.originalTitle ?? null,
    creator: webData.creator ?? bestCatalog?.creator ?? urlMeta.creator ?? null,
    releaseYear: resolvedYear,
    releaseDate: resolvedReleaseDate,
    workStatus: webData.workStatus ?? bestCatalog?.workStatus ?? null,
    coverUrl: coverCandidates[0]?.url ?? null,
    coverCandidates,
    externalSource: bestCatalog?.externalSource || (cleanUrl ? 'web_url' : 'web_search'),
    externalId: bestCatalog?.externalId ?? null,
    officialUrl: cleanUrl || bestCatalog?.officialUrl || sources[0]?.url || null,
    synopsis:
      webData.synopsis ??
      wikiData?.synopsis ??
      bestCatalog?.synopsis ??
      urlMeta.description ??
      null,
    genres: webData.genres ?? bestCatalog?.genres ?? urlMeta.genres ?? null,
    seasonsBreakdown: finalSeasons,
    totalPages: webData.totalPages ?? bestCatalog?.totalPages ?? urlMeta.totalPages ?? null,
    totalSeasons,
    totalEpisodes,
    totalVolumes: webData.totalVolumes ?? bestCatalog?.totalVolumes ?? null,
    totalChapters: webData.totalChapters ?? bestCatalog?.totalChapters ?? null,
    runtimeMinutes:
      webData.runtimeMinutes ?? bestCatalog?.runtimeMinutes ?? urlMeta.runtimeMinutes ?? null,
    sources,
    warning,
  };

  if (!webData.quotaExhausted) {
    previewCache.set(cacheKey, {
      value: preview,
      expiresAt: Date.now() + PREVIEW_CACHE_TTL_MS,
    });
  }

  return preview;
}
