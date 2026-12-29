import type { CreateMediaPayload, CreateUnitLogPayload } from '../db/repository.ts';
import type { SeasonBreakdownRow } from '../db/schema.ts';

const MEDIA_TYPES = ['book', 'series', 'movie', 'manga'] as const;
const MEDIA_STATUSES = ['in_progress', 'planned', 'completed', 'paused', 'dropped'] as const;
const WORK_STATUSES = ['ongoing', 'ended', 'hiatus', 'cancelled', 'upcoming'] as const;
const UNIT_TYPES = ['episode', 'chapter', 'reading_session', 'movie_watch'] as const;

const DATE_FULL_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DATE_PARTIAL_REGEX = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function isSafeHttpUrl(val: string): boolean {
  if (!/^https?:\/\//i.test(val)) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeCoverUrl(val: string): boolean {
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  return isSafeHttpUrl(val);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateOptionalString(
  obj: Record<string, unknown>,
  key: string,
  maxLength: number,
  label: string
): ValidationResult<string | null | undefined> {
  const val = obj[key];
  if (val === undefined) return { ok: true, data: undefined };
  if (val === null || val === '') return { ok: true, data: null };
  if (typeof val !== 'string') {
    return { ok: false, error: `${label} doit être une chaîne de caractères.` };
  }
  const trimmed = val.trim();
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${label} dépasse la longueur maximale autorisée (${maxLength}).` };
  }
  return { ok: true, data: trimmed || null };
}

function validateOptionalInt(
  obj: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
  label: string
): ValidationResult<number | null | undefined> {
  const val = obj[key];
  if (val === undefined) return { ok: true, data: undefined };
  if (val === null || val === '') return { ok: true, data: null };
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isInteger(num) || num < min || num > max) {
    return { ok: false, error: `${label} doit être un entier entre ${min} et ${max}.` };
  }
  return { ok: true, data: num };
}

function validateOptionalDate(
  obj: Record<string, unknown>,
  key: string,
  allowPartial: boolean,
  label: string
): ValidationResult<string | null | undefined> {
  const res = validateOptionalString(obj, key, 10, label);
  if (!res.ok || res.data == null) return res;
  const regex = allowPartial ? DATE_PARTIAL_REGEX : DATE_FULL_REGEX;
  if (!regex.test(res.data)) {
    return {
      ok: false,
      error: allowPartial
        ? `${label} doit être au format AAAA, AAAA-MM ou AAAA-MM-JJ.`
        : `${label} doit être au format AAAA-MM-JJ.`,
    };
  }
  return res;
}

function validateSeasonsBreakdown(
  raw: unknown
): ValidationResult<SeasonBreakdownRow[] | null | undefined> {
  if (raw === undefined) return { ok: true, data: undefined };
  if (raw === null) return { ok: true, data: null };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Le découpage des saisons doit être une liste.' };
  }
  if (raw.length > 200) {
    return { ok: false, error: 'Nombre maximal de saisons dépassé (200).' };
  }

  const rows: SeasonBreakdownRow[] = [];
  for (const entry of raw) {
    if (!isPlainObject(entry)) {
      return { ok: false, error: 'Chaque saison doit être un objet valide.' };
    }
    const seasonNumber = Number(entry.seasonNumber);
    const episodeCount = Number(entry.episodeCount);
    if (!Number.isInteger(seasonNumber) || seasonNumber < 1 || seasonNumber > 500) {
      return { ok: false, error: 'Numéro de saison invalide.' };
    }
    if (!Number.isInteger(episodeCount) || episodeCount < 0 || episodeCount > 10000) {
      return { ok: false, error: "Nombre d'épisodes par saison invalide." };
    }
    let airYear: number | null = null;
    if (entry.airYear !== undefined && entry.airYear !== null && entry.airYear !== '') {
      const y = Number(entry.airYear);
      if (!Number.isInteger(y) || y < 1800 || y > 2200) {
        return { ok: false, error: 'Année de saison invalide.' };
      }
      airYear = y;
    }
    rows.push({ seasonNumber, episodeCount, airYear });
  }

  return { ok: true, data: rows };
}

function validateCommonMediaFields(
  obj: Record<string, unknown>
): ValidationResult<Partial<CreateMediaPayload>> {
  const out: Partial<CreateMediaPayload> = {};

  if (obj.mediaType !== undefined) {
    if (typeof obj.mediaType !== 'string' || !(MEDIA_TYPES as readonly string[]).includes(obj.mediaType)) {
      return { ok: false, error: "Type d'ouvrage invalide." };
    }
    out.mediaType = obj.mediaType;
  }

  if (obj.status !== undefined) {
    if (typeof obj.status !== 'string' || !(MEDIA_STATUSES as readonly string[]).includes(obj.status)) {
      return { ok: false, error: 'Statut personnel invalide.' };
    }
    out.status = obj.status;
  }

  if (obj.workStatus !== undefined) {
    if (obj.workStatus === null || obj.workStatus === '') {
      out.workStatus = null;
    } else if (
      typeof obj.workStatus !== 'string' ||
      !(WORK_STATUSES as readonly string[]).includes(obj.workStatus)
    ) {
      return { ok: false, error: "Statut de l'œuvre invalide." };
    } else {
      out.workStatus = obj.workStatus;
    }
  }

  const stringChecks: Array<[keyof CreateMediaPayload, number, string]> = [
    ['title', 300, 'Le titre'],
    ['originalTitle', 300, 'Le titre original'],
    ['creator', 300, 'Le créateur'],
    ['externalSource', 100, 'La source externe'],
    ['externalId', 200, "L'identifiant externe"],
    ['synopsis', 8000, 'Le synopsis'],
    ['genres', 300, 'Les genres'],
    ['personalRecap', 10000, "L'aide-mémoire personnel"],
    ['personalNotes', 10000, 'Les notes personnelles'],
  ];

  for (const [key, maxLen, label] of stringChecks) {
    const r = validateOptionalString(obj, key, maxLen, label);
    if (!r.ok) return r;
    if (r.data !== undefined) {
      (out as Record<string, unknown>)[key] = r.data;
    }
  }

  const officialUrl = validateOptionalString(obj, 'officialUrl', 2000, "L'URL officielle");
  if (!officialUrl.ok) return officialUrl;
  if (officialUrl.data !== undefined) {
    if (officialUrl.data !== null && !isSafeHttpUrl(officialUrl.data)) {
      return { ok: false, error: "L'URL officielle doit commencer par http:// ou https://." };
    }
    out.officialUrl = officialUrl.data;
  }

  const customRecapUrl = validateOptionalString(obj, 'customRecapUrl', 2000, 'Le lien récap');
  if (!customRecapUrl.ok) return customRecapUrl;
  if (customRecapUrl.data !== undefined) {
    if (customRecapUrl.data !== null && !isSafeHttpUrl(customRecapUrl.data)) {
      return { ok: false, error: 'Le lien récap doit commencer par http:// ou https://.' };
    }
    out.customRecapUrl = customRecapUrl.data;
  }

  const coverUrl = validateOptionalString(obj, 'coverUrl', 2000, "L'URL de couverture");
  if (!coverUrl.ok) return coverUrl;
  if (coverUrl.data !== undefined) {
    if (coverUrl.data !== null && !isSafeCoverUrl(coverUrl.data)) {
      return { ok: false, error: "L'URL de couverture est invalide." };
    }
    out.coverUrl = coverUrl.data;
  }

  const intChecks: Array<[keyof CreateMediaPayload, number, number, string]> = [
    ['releaseYear', 1800, 2200, "L'année de sortie"],
    ['currentPage', 0, 100000, 'La page actuelle'],
    ['totalPages', 1, 100000, 'Le nombre de pages'],
    ['currentSeason', 1, 500, 'La saison actuelle'],
    ['totalSeasons', 1, 500, 'Le nombre de saisons'],
    ['currentEpisode', 0, 50000, "L'épisode actuel"],
    ['totalEpisodes', 1, 50000, "Le nombre d'épisodes"],
    ['currentVolume', 1, 10000, 'Le tome actuel'],
    ['totalVolumes', 1, 10000, 'Le nombre de tomes'],
    ['currentChapter', 0, 100000, 'Le chapitre actuel'],
    ['totalChapters', 1, 100000, 'Le nombre de chapitres'],
    ['runtimeMinutes', 1, 5000, 'La durée'],
    ['overallRating', 1, 10, 'La note globale'],
  ];

  for (const [key, min, max, label] of intChecks) {
    const r = validateOptionalInt(obj, key, min, max, label);
    if (!r.ok) return r;
    if (r.data !== undefined) {
      (out as Record<string, unknown>)[key] = r.data;
    }
  }

  const releaseDate = validateOptionalDate(obj, 'releaseDate', true, 'La date de sortie');
  if (!releaseDate.ok) return releaseDate;
  if (releaseDate.data !== undefined) out.releaseDate = releaseDate.data;

  const startedAt = validateOptionalDate(obj, 'startedAt', false, 'La date de début');
  if (!startedAt.ok) return startedAt;
  if (startedAt.data !== undefined) out.startedAt = startedAt.data;

  const completedAt = validateOptionalDate(obj, 'completedAt', false, 'La date de fin');
  if (!completedAt.ok) return completedAt;
  if (completedAt.data !== undefined) out.completedAt = completedAt.data;

  const lastActivityAt = validateOptionalDate(obj, 'lastActivityAt', false, "La date d'activité");
  if (!lastActivityAt.ok) return lastActivityAt;
  if (lastActivityAt.data !== undefined) out.lastActivityAt = lastActivityAt.data;

  const seasons = validateSeasonsBreakdown(obj.seasonsBreakdown);
  if (!seasons.ok) return seasons;
  if (seasons.data !== undefined) out.seasonsBreakdown = seasons.data;

  return { ok: true, data: out };
}

export function validateCreateMediaBody(body: unknown): ValidationResult<CreateMediaPayload> {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Corps de requête invalide.' };
  }

  const common = validateCommonMediaFields(body);
  if (!common.ok) return common;

  if (!common.data.title || !common.data.title.trim()) {
    return { ok: false, error: 'Le titre est requis.' };
  }

  if (!common.data.mediaType) {
    return { ok: false, error: "Type d'ouvrage invalide." };
  }

  return {
    ok: true,
    data: {
      ...common.data,
      title: common.data.title.trim(),
      mediaType: common.data.mediaType,
    },
  };
}

export function validateUpdateMediaBody(body: unknown): ValidationResult<Partial<CreateMediaPayload>> {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Corps de requête invalide.' };
  }

  const common = validateCommonMediaFields(body);
  if (!common.ok) return common;

  if (common.data.title === null) {
    return { ok: false, error: 'Le titre ne peut pas être vide.' };
  }

  return common;
}

export function validateCreateUnitLogBody(body: unknown): ValidationResult<CreateUnitLogPayload> {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Corps de requête invalide.' };
  }

  const mediaItemId = Number(body.mediaItemId);
  if (!Number.isInteger(mediaItemId) || mediaItemId <= 0) {
    return { ok: false, error: 'Ouvrage cible invalide.' };
  }

  if (typeof body.unitType !== 'string' || !(UNIT_TYPES as readonly string[]).includes(body.unitType)) {
    return { ok: false, error: "Type d'entrée invalide." };
  }

  const seasonNumber = validateOptionalInt(body, 'seasonNumber', 1, 500, 'La saison');
  if (!seasonNumber.ok) return seasonNumber;
  const episodeNumber = validateOptionalInt(body, 'episodeNumber', 0, 50000, "L'épisode");
  if (!episodeNumber.ok) return episodeNumber;
  const volumeNumber = validateOptionalInt(body, 'volumeNumber', 1, 10000, 'Le tome');
  if (!volumeNumber.ok) return volumeNumber;
  const chapterNumber = validateOptionalInt(body, 'chapterNumber', 0, 100000, 'Le chapitre');
  if (!chapterNumber.ok) return chapterNumber;
  const pageNumber = validateOptionalInt(body, 'pageNumber', 0, 100000, 'La page');
  if (!pageNumber.ok) return pageNumber;
  const rating = validateOptionalInt(body, 'rating', 1, 10, 'La note');
  if (!rating.ok) return rating;

  const unitTitle = validateOptionalString(body, 'unitTitle', 300, "Le titre de l'entrée");
  if (!unitTitle.ok) return unitTitle;
  const note = validateOptionalString(body, 'note', 5000, 'La note textuelle');
  if (!note.ok) return note;

  const rawDate = validateOptionalDate(body, 'trackedDate', false, 'La date');
  if (!rawDate.ok) return rawDate;
  const trackedDate = rawDate.data ?? new Date().toISOString().slice(0, 10);

  if (body.syncProgress !== undefined && typeof body.syncProgress !== 'boolean') {
    return { ok: false, error: 'syncProgress doit être un booléen.' };
  }

  return {
    ok: true,
    data: {
      mediaItemId,
      unitType: body.unitType,
      seasonNumber: seasonNumber.data ?? null,
      episodeNumber: episodeNumber.data ?? null,
      volumeNumber: volumeNumber.data ?? null,
      chapterNumber: chapterNumber.data ?? null,
      pageNumber: pageNumber.data ?? null,
      unitTitle: unitTitle.data ?? null,
      rating: rating.data ?? null,
      trackedDate,
      note: note.data ?? null,
      syncProgress: body.syncProgress,
    },
  };
}
