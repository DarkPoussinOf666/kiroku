import type {
  CatalogSearchResult,
  MediaType,
  SeasonBreakdown,
  SeriesEpisodeInfo,
  SeriesGuideResponse,
  WorkStatus,
} from '../types/media.ts';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const searchCache = new Map<string, CacheEntry<CatalogSearchResult[]>>();
const guideCache = new Map<string, CacheEntry<SeriesGuideResponse>>();

async function fetchJsonSafe<T = any>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 9000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }

    const rawText = await res.text();
    if (!rawText) return null;
    return JSON.parse(rawText) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function stripHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  const cleaned = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned || null;
}

function parseYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const match = String(dateStr).match(/\b(18|19|20)\d{2}\b/);
  return match ? Number(match[0]) : null;
}

function parseReleaseDate(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const isoMatch = String(dateStr).match(/\b(18|19|20)\d{2}-\d{2}-\d{2}\b/);
  if (isoMatch) return isoMatch[0];
  const ymMatch = String(dateStr).match(/\b(18|19|20)\d{2}-\d{2}\b/);
  if (ymMatch) return ymMatch[0];
  const yMatch = String(dateStr).match(/\b(18|19|20)\d{2}\b/);
  return yMatch ? yMatch[0] : null;
}

function mapExternalWorkStatus(raw: string | null | undefined): WorkStatus | null {
  if (!raw) return null;
  const norm = raw.trim().toLowerCase();
  if (['running', 'releasing', 'currently airing', 'publishing', 'ongoing'].includes(norm)) {
    return 'ongoing';
  }
  if (['ended', 'finished', 'finished airing', 'completed'].includes(norm)) {
    return 'ended';
  }
  if (['hiatus', 'on hiatus', 'to be determined', 'tbd'].includes(norm)) {
    return 'hiatus';
  }
  if (['cancelled', 'canceled', 'discontinued'].includes(norm)) {
    return 'cancelled';
  }
  if (['not_yet_released', 'not yet aired', 'in development', 'upcoming', 'announced'].includes(norm)) {
    return 'upcoming';
  }
  return null;
}

function formatAniListDate(d?: { year?: number; month?: number; day?: number } | null): string | null {
  if (!d?.year) return null;
  if (d.month && d.day) {
    return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
  }
  if (d.month) {
    return `${d.year}-${String(d.month).padStart(2, '0')}`;
  }
  return String(d.year);
}

async function searchBooks(query: string): Promise<CatalogSearchResult[]> {
  const results: CatalogSearchResult[] = [];
  const encoded = encodeURIComponent(query);

  const [googleData, openLibData] = await Promise.all([
    fetchJsonSafe<{ items?: any[] }>(
      `https://www.googleapis.com/books/v1/volumes?q=${encoded}&maxResults=8&printType=books`
    ),
    fetchJsonSafe<{ docs?: any[] }>(
      `https://openlibrary.org/search.json?q=${encoded}&limit=6`
    ),
  ]);

  if (googleData?.items) {
    for (const item of googleData.items) {
      const info = item.volumeInfo || {};
      if (!info.title) continue;

      let coverUrl: string | null = null;
      if (info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail) {
        const raw = (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail) as string;
        coverUrl = raw.replace(/^http:/i, 'https:').replace('&edge=curl', '').replace('zoom=1', 'zoom=2');
      } else if (item.id) {
        coverUrl = `https://books.google.com/books/content?id=${item.id}&printsec=frontcover&img=1&zoom=2&source=gbs_api`;
      }

      results.push({
        externalSource: 'google_books',
        externalId: String(item.id),
        mediaType: 'book',
        title: String(info.title),
        originalTitle: info.subtitle ? String(info.subtitle) : null,
        creator: Array.isArray(info.authors) ? info.authors.join(', ') : null,
        releaseYear: parseYear(info.publishedDate),
        releaseDate: parseReleaseDate(info.publishedDate),
        workStatus: 'ended',
        coverUrl,
        officialUrl: info.infoLink ? String(info.infoLink).replace(/^http:/i, 'https:') : null,
        synopsis: stripHtml(info.description),
        genres: Array.isArray(info.categories) ? info.categories.slice(0, 3).join(', ') : null,
        totalPages: typeof info.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : null,
      });
    }
  }

  if (openLibData?.docs && results.length < 8) {
    for (const doc of openLibData.docs) {
      if (!doc.title || !doc.cover_i) continue;
      const alreadyExists = results.some(
        (r) => r.title.toLowerCase() === String(doc.title).toLowerCase()
      );
      if (alreadyExists) continue;

      results.push({
        externalSource: 'openlibrary',
        externalId: String(doc.key || doc.cover_i),
        mediaType: 'book',
        title: String(doc.title),
        creator: Array.isArray(doc.author_name) ? doc.author_name.slice(0, 2).join(', ') : null,
        releaseYear: typeof doc.first_publish_year === 'number' ? doc.first_publish_year : null,
        releaseDate: typeof doc.first_publish_year === 'number' ? String(doc.first_publish_year) : null,
        workStatus: 'ended',
        coverUrl: `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`,
        officialUrl: doc.key ? `https://openlibrary.org${doc.key}` : null,
        synopsis: null,
        genres: Array.isArray(doc.subject) ? doc.subject.slice(0, 3).join(', ') : null,
        totalPages:
          typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
            ? doc.number_of_pages_median
            : null,
      });
    }
  }

  return results.slice(0, 10);
}

async function searchSeries(query: string): Promise<CatalogSearchResult[]> {
  const results: CatalogSearchResult[] = [];
  const encoded = encodeURIComponent(query);

  const [tvmazeData, jikanAnimeData] = await Promise.all([
    fetchJsonSafe<any[]>(`https://api.tvmaze.com/search/shows?q=${encoded}`),
    fetchJsonSafe<{ data?: any[] }>(
      `https://api.jikan.moe/v4/anime?q=${encoded}&limit=4&sfw=true`
    ),
  ]);

  if (Array.isArray(tvmazeData)) {
    for (const entry of tvmazeData.slice(0, 8)) {
      const show = entry.show;
      if (!show?.name) continue;
      const cover = show.image?.original || show.image?.medium || null;
      const network = show.network?.name || show.webChannel?.name || null;

      results.push({
        externalSource: 'tvmaze',
        externalId: String(show.id),
        mediaType: 'series',
        title: String(show.name),
        creator: network,
        releaseYear: parseYear(show.premiered),
        releaseDate: parseReleaseDate(show.premiered),
        workStatus: mapExternalWorkStatus(show.status),
        coverUrl: cover ? String(cover).replace(/^http:/i, 'https:') : null,
        officialUrl: show.officialSite || show.url || null,
        synopsis: stripHtml(show.summary),
        genres: Array.isArray(show.genres) && show.genres.length > 0 ? show.genres.slice(0, 3).join(', ') : null,
        runtimeMinutes: typeof show.averageRuntime === 'number' ? show.averageRuntime : null,
      });
    }
  }

  if (jikanAnimeData?.data && results.length < 10) {
    for (const anime of jikanAnimeData.data) {
      if (!anime?.title) continue;
      if (anime.type === 'Movie') continue;
      const title = anime.title_french || anime.title_english || anime.title;
      const exists = results.some((r) => r.title.toLowerCase() === String(title).toLowerCase());
      if (exists) continue;

      const epCount = typeof anime.episodes === 'number' ? anime.episodes : null;
      results.push({
        externalSource: 'myanimelist_anime',
        externalId: String(anime.mal_id),
        mediaType: 'series',
        title: String(title),
        originalTitle: anime.title_japanese || anime.title || null,
        creator: Array.isArray(anime.studios) && anime.studios[0]?.name ? anime.studios[0].name : null,
        releaseYear: anime.year || parseYear(anime.aired?.from),
        releaseDate: parseReleaseDate(anime.aired?.from),
        workStatus: mapExternalWorkStatus(anime.status),
        coverUrl: anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || null,
        officialUrl: anime.url || null,
        synopsis: stripHtml(anime.synopsis),
        genres: Array.isArray(anime.genres) ? anime.genres.slice(0, 3).map((g: any) => g.name).join(', ') : null,
        totalSeasons: 1,
        totalEpisodes: epCount,
        seasonsBreakdown: epCount
          ? [{ seasonNumber: 1, episodeCount: epCount, airYear: anime.year || parseYear(anime.aired?.from) }]
          : null,
      });
    }
  }

  return results.slice(0, 10);
}

async function searchMovies(query: string): Promise<CatalogSearchResult[]> {
  const results: CatalogSearchResult[] = [];
  const encoded = encodeURIComponent(query);

  const [frJson, usJson] = await Promise.all([
    fetchJsonSafe<{ results?: any[] }>(
      `https://itunes.apple.com/search?term=${encoded}&media=movie&entity=movie&country=FR&limit=8`
    ),
    fetchJsonSafe<{ results?: any[] }>(
      `https://itunes.apple.com/search?term=${encoded}&media=movie&entity=movie&country=US&limit=6`
    ),
  ]);

  const seenTrackIds = new Set<string>();
  const lists: any[][] = [];
  if (frJson?.results) lists.push(frJson.results);
  if (usJson?.results) lists.push(usJson.results);

  for (const list of lists) {
    for (const movie of list) {
      if (!movie?.trackName || !movie?.trackId) continue;
      const id = String(movie.trackId);
      if (seenTrackIds.has(id)) continue;
      seenTrackIds.add(id);

      const hiResPoster = movie.artworkUrl100
        ? String(movie.artworkUrl100).replace(/100x100bb/i, '600x900bb')
        : null;

      results.push({
        externalSource: 'itunes_movie',
        externalId: id,
        mediaType: 'movie',
        title: String(movie.trackName),
        creator: movie.artistName ? String(movie.artistName) : null,
        releaseYear: parseYear(movie.releaseDate),
        releaseDate: parseReleaseDate(movie.releaseDate),
        workStatus: 'ended',
        coverUrl: hiResPoster,
        officialUrl: movie.trackViewUrl || null,
        synopsis: stripHtml(movie.longDescription || movie.shortDescription),
        genres: movie.primaryGenreName ? String(movie.primaryGenreName) : null,
        runtimeMinutes:
          typeof movie.trackTimeMillis === 'number' && movie.trackTimeMillis > 0
            ? Math.round(movie.trackTimeMillis / 60000)
            : null,
      });
    }
  }

  return results.slice(0, 10);
}

async function searchMangas(query: string): Promise<CatalogSearchResult[]> {
  const results: CatalogSearchResult[] = [];
  const encoded = encodeURIComponent(query);

  const anilistQuery = `
    query ($search: String) {
      Page(page: 1, perPage: 8) {
        media(search: $search, type: MANGA, isAdult: false, sort: SEARCH_MATCH) {
          id
          title { romaji english native }
          coverImage { extraLarge large }
          status
          chapters
          volumes
          startDate { year month day }
          genres
          description(asHtml: false)
          siteUrl
          staff(perPage: 2) {
            edges {
              node { name { full } }
            }
          }
        }
      }
    }
  `;

  const [anilistJson, jikanJson] = await Promise.all([
    fetchJsonSafe<{ data?: { Page?: { media?: any[] } } }>('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: anilistQuery, variables: { search: query } }),
    }),
    fetchJsonSafe<{ data?: any[] }>(
      `https://api.jikan.moe/v4/manga?q=${encoded}&limit=6&sfw=true`
    ),
  ]);

  if (anilistJson?.data?.Page?.media) {
    for (const m of anilistJson.data.Page.media) {
      const displayTitle = m.title?.english || m.title?.romaji || m.title?.native;
      if (!displayTitle) continue;
      const staffNames = (m.staff?.edges || [])
        .map((e: any) => e?.node?.name?.full)
        .filter(Boolean)
        .join(', ');

      results.push({
        externalSource: 'anilist',
        externalId: String(m.id),
        mediaType: 'manga',
        title: String(displayTitle),
        originalTitle:
          m.title?.romaji && m.title.romaji !== displayTitle
            ? String(m.title.romaji)
            : m.title?.native || null,
        creator: staffNames || null,
        releaseYear: typeof m.startDate?.year === 'number' ? m.startDate.year : null,
        releaseDate: formatAniListDate(m.startDate),
        workStatus: mapExternalWorkStatus(m.status),
        coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || null,
        officialUrl: m.siteUrl || null,
        synopsis: stripHtml(m.description),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 3).join(', ') : null,
        totalChapters: typeof m.chapters === 'number' ? m.chapters : null,
        totalVolumes: typeof m.volumes === 'number' ? m.volumes : null,
      });
    }
  }

  if (jikanJson?.data && results.length < 10) {
    for (const m of jikanJson.data) {
      if (!m?.title) continue;
      const title = m.title_english || m.title;
      const exists = results.some((r) => r.title.toLowerCase() === String(title).toLowerCase());
      if (exists) continue;

      const authors = Array.isArray(m.authors)
        ? m.authors.slice(0, 2).map((a: any) => a.name).join(' · ')
        : null;

      results.push({
        externalSource: 'jikan',
        externalId: String(m.mal_id),
        mediaType: 'manga',
        title: String(title),
        originalTitle: m.title_japanese || null,
        creator: authors,
        releaseYear: parseYear(m.published?.from),
        releaseDate: parseReleaseDate(m.published?.from),
        workStatus: mapExternalWorkStatus(m.status),
        coverUrl: m.images?.jpg?.large_image_url || m.images?.jpg?.image_url || null,
        officialUrl: m.url || null,
        synopsis: stripHtml(m.synopsis),
        genres: Array.isArray(m.genres) ? m.genres.slice(0, 3).map((g: any) => g.name).join(', ') : null,
        totalChapters: typeof m.chapters === 'number' ? m.chapters : null,
        totalVolumes: typeof m.volumes === 'number' ? m.volumes : null,
      });
    }
  }

  return results.slice(0, 10);
}

export async function searchOfficialCatalog(
  query: string,
  mediaType: MediaType
): Promise<CatalogSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = `${mediaType}:${trimmed.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let results: CatalogSearchResult[] = [];
  switch (mediaType) {
    case 'book':
      results = await searchBooks(trimmed);
      break;
    case 'series':
      results = await searchSeries(trimmed);
      break;
    case 'movie':
      results = await searchMovies(trimmed);
      break;
    case 'manga':
      results = await searchMangas(trimmed);
      break;
  }

  if (results.length > 0) {
    searchCache.set(cacheKey, {
      value: results,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }

  return results;
}

export function computeSeasonsBreakdownFromEpisodes(episodes: SeriesEpisodeInfo[]): SeasonBreakdown[] {
  const map = new Map<number, { count: number; airYear: number | null }>();
  for (const ep of episodes) {
    if (ep.season <= 0) continue;
    const prev = map.get(ep.season) || { count: 0, airYear: null };
    prev.count += 1;
    if (!prev.airYear && ep.airdate) {
      prev.airYear = parseYear(ep.airdate);
    }
    map.set(ep.season, prev);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([seasonNumber, info]) => ({
      seasonNumber,
      episodeCount: info.count,
      airYear: info.airYear,
    }));
}

export async function fetchTvMazeSeriesGuide(externalId: string): Promise<SeriesGuideResponse | null> {
  if (!/^\d+$/.test(externalId)) return null;

  const cached = guideCache.get(externalId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const rawEpisodes = await fetchJsonSafe<any[]>(
    `https://api.tvmaze.com/shows/${externalId}/episodes`
  );
  if (!Array.isArray(rawEpisodes)) return null;

  const episodes: SeriesEpisodeInfo[] = [];
  const seasons = new Set<number>();

  for (const ep of rawEpisodes) {
    if (typeof ep.season !== 'number' || typeof ep.number !== 'number') continue;
    seasons.add(ep.season);
    episodes.push({
      id: Number(ep.id),
      season: ep.season,
      number: ep.number,
      name: String(ep.name || `Épisode ${ep.number}`),
      airdate: ep.airdate ? String(ep.airdate) : null,
      runtime: typeof ep.runtime === 'number' ? ep.runtime : null,
      summary: stripHtml(ep.summary),
    });
  }

  const guide: SeriesGuideResponse = {
    totalSeasons: seasons.size || 1,
    totalEpisodes: episodes.length,
    episodes,
  };

  guideCache.set(externalId, {
    value: guide,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return guide;
}
