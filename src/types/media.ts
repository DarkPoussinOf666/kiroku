export type MediaType = 'book' | 'series' | 'movie' | 'manga';

export type MediaStatus = 'in_progress' | 'planned' | 'completed' | 'paused' | 'dropped';

export type WorkStatus = 'ongoing' | 'ended' | 'hiatus' | 'cancelled' | 'upcoming';

export type UnitType = 'episode' | 'chapter' | 'reading_session' | 'movie_watch';

export interface SeasonBreakdown {
  seasonNumber: number;
  episodeCount: number;
  airYear?: number | null;
}

export interface MediaItem {
  id: number;
  userUid: string;
  mediaType: MediaType;
  status: MediaStatus;
  workStatus: WorkStatus | null;
  title: string;
  originalTitle: string | null;
  creator: string | null;
  releaseYear: number | null;
  releaseDate: string | null;
  coverUrl: string | null;
  externalSource: string | null;
  externalId: string | null;
  officialUrl: string | null;
  customRecapUrl: string | null;
  synopsis: string | null;
  genres: string | null;
  seasonsBreakdown: SeasonBreakdown[] | null;
  currentPage: number;
  totalPages: number | null;
  currentSeason: number;
  totalSeasons: number | null;
  currentEpisode: number;
  totalEpisodes: number | null;
  currentVolume: number;
  totalVolumes: number | null;
  currentChapter: number;
  totalChapters: number | null;
  runtimeMinutes: number | null;
  startedAt: string | null;
  completedAt: string | null;
  lastActivityAt: string | null;
  overallRating: number | null;
  personalRecap: string | null;
  personalNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UnitLog {
  id: number;
  mediaItemId: number;
  userUid: string;
  unitType: UnitType;
  seasonNumber: number | null;
  episodeNumber: number | null;
  volumeNumber: number | null;
  chapterNumber: number | null;
  pageNumber: number | null;
  unitTitle: string | null;
  rating: number | null;
  trackedDate: string;
  note: string | null;
  createdAt: string;
}

export interface CatalogSearchResult {
  externalSource: string;
  externalId: string;
  mediaType: MediaType;
  title: string;
  originalTitle?: string | null;
  creator?: string | null;
  releaseYear?: number | null;
  releaseDate?: string | null;
  workStatus?: WorkStatus | null;
  coverUrl?: string | null;
  officialUrl?: string | null;
  synopsis?: string | null;
  genres?: string | null;
  seasonsBreakdown?: SeasonBreakdown[] | null;
  totalPages?: number | null;
  totalSeasons?: number | null;
  totalEpisodes?: number | null;
  totalVolumes?: number | null;
  totalChapters?: number | null;
  runtimeMinutes?: number | null;
}

export interface CoverCandidate {
  url: string;
  sourceLabel: string;
}

export interface WebSourceLink {
  title: string;
  url: string;
}

export interface WebAutoFillPreview {
  mediaType: MediaType;
  title: string;
  originalTitle: string | null;
  creator: string | null;
  releaseYear: number | null;
  releaseDate: string | null;
  workStatus: WorkStatus | null;
  coverUrl: string | null;
  coverCandidates: CoverCandidate[];
  externalSource: string;
  externalId: string | null;
  officialUrl: string | null;
  synopsis: string | null;
  genres: string | null;
  seasonsBreakdown: SeasonBreakdown[] | null;
  totalPages: number | null;
  totalSeasons: number | null;
  totalEpisodes: number | null;
  totalVolumes: number | null;
  totalChapters: number | null;
  runtimeMinutes: number | null;
  sources: WebSourceLink[];
  warning?: string | null;
}

export interface SeriesEpisodeInfo {
  id: number;
  season: number;
  number: number;
  name: string;
  airdate: string | null;
  runtime: number | null;
  summary: string | null;
}

export interface SeriesGuideResponse {
  totalSeasons: number;
  totalEpisodes: number;
  episodes: SeriesEpisodeInfo[];
}

export interface RecapSiteLink {
  name: string;
  description: string;
  url: string;
}

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  book: 'Livre',
  series: 'Série',
  movie: 'Film',
  manga: 'Manga',
};

export const MEDIA_TYPE_PLURAL_LABELS: Record<MediaType, string> = {
  book: 'Livres',
  series: 'Séries',
  movie: 'Films',
  manga: 'Mangas',
};

export const MEDIA_STATUS_LABELS: Record<MediaStatus, string> = {
  in_progress: 'En cours',
  planned: 'À découvrir',
  completed: 'Terminé',
  paused: 'En pause',
  dropped: 'Abandonné',
};

export const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  ongoing: 'En cours',
  ended: 'Terminée',
  hiatus: 'En pause',
  cancelled: 'Annulée',
  upcoming: 'À paraître',
};

export function getRecapSitesForMedia(item: Pick<MediaItem, 'mediaType' | 'title' | 'creator' | 'officialUrl' | 'customRecapUrl'>): RecapSiteLink[] {
  const q = encodeURIComponent(item.title);
  const qWithCreator = encodeURIComponent(item.creator ? `${item.title} ${item.creator}` : item.title);
  const links: RecapSiteLink[] = [];

  if (item.customRecapUrl && /^https?:\/\//i.test(item.customRecapUrl)) {
    links.push({
      name: 'Mon lien récap enregistré',
      description: 'Accès direct à la fiche ou au résumé que vous avez épinglé',
      url: item.customRecapUrl,
    });
  }

  if (item.officialUrl && /^https?:\/\//i.test(item.officialUrl)) {
    links.push({
      name: 'Fiche catalogue officielle',
      description: 'Page source de référence avec métadonnées complètes',
      url: item.officialUrl,
    });
  }

  switch (item.mediaType) {
    case 'book':
      links.push(
        {
          name: 'Babelio',
          description: 'Résumés, critiques détaillées, citations et avis de lecteurs francophones',
          url: `https://www.babelio.com/recherche.php?Recherche=${q}`,
        },
        {
          name: 'SensCritique',
          description: 'Fiche synthèse, notes et analyses approfondies de l’ouvrage',
          url: `https://www.senscritique.com/search?q=${q}`,
        },
        {
          name: 'BookNode',
          description: 'Descriptions par tome, thèmes et chronologie des sagas littéraires',
          url: `https://booknode.com/search?q=${q}`,
        },
        {
          name: 'Goodreads',
          description: 'Fiches internationales, éditions et discussions par chapitre',
          url: `https://www.goodreads.com/search?q=${q}`,
        },
        {
          name: 'Wikipédia (Synopsis)',
          description: 'Résumé complet de l’intrigue, personnages et contexte de publication',
          url: `https://fr.wikipedia.org/w/index.php?search=${qWithCreator}`,
        }
      );
      break;

    case 'series':
      links.push(
        {
          name: 'BetaSeries',
          description: 'Guide des saisons, résumés d’épisodes en français et suivi communautaire',
          url: `https://www.betaseries.com/recherche?q=${q}`,
        },
        {
          name: 'SensCritique',
          description: 'Fiche récap, saisons détaillées et critiques francophones',
          url: `https://www.senscritique.com/search?q=${q}`,
        },
        {
          name: 'AlloCiné Séries',
          description: 'Casting, guide saison par saison et synopsis des épisodes',
          url: `https://www.allocine.fr/rechercher/?q=${q}`,
        },
        {
          name: 'IMDb (Episode Guide)',
          description: 'Notes épisode par épisode et fiches techniques officielles',
          url: `https://www.imdb.com/find/?q=${q}&s=tt`,
        },
        {
          name: 'Wikipédia (Liste des épisodes)',
          description: 'Résumés complets des saisons et intrigues détaillées',
          url: `https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(`${item.title} série épisodes`)}`,
        }
      );
      break;

    case 'movie':
      links.push(
        {
          name: 'Letterboxd',
          description: 'Journal cinéphile, analyses, distribution et listes thématiques',
          url: `https://letterboxd.com/search/${q}/`,
        },
        {
          name: 'SensCritique',
          description: 'Synopsis, critiques argumentées et explications de fin',
          url: `https://www.senscritique.com/search?q=${q}`,
        },
        {
          name: 'AlloCiné',
          description: 'Fiche complète, secrets de tournage et presse francophone',
          url: `https://www.allocine.fr/rechercher/?q=${q}`,
        },
        {
          name: 'IMDb',
          description: 'Distribution complète, anecdotes et intrigue détaillée',
          url: `https://www.imdb.com/find/?q=${q}&s=tt`,
        },
        {
          name: 'Wikipédia (Résumé complet)',
          description: 'Synopsis détaillé acte par acte et analyse de l’œuvre',
          url: `https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(`${item.title} film`)}`,
        }
      );
      break;

    case 'manga':
      links.push(
        {
          name: 'Nautiljon',
          description: 'Référence francophone des mangas : tomes, parutions VF/VO et résumés',
          url: `https://www.nautiljon.com/recherche.php?q=${q}&type=manga`,
        },
        {
          name: 'Manga-News',
          description: 'Dossiers, résumés par volume et chroniques détaillées de chaque tome',
          url: `https://www.manga-news.com/index.php/recherche/?q=${q}`,
        },
        {
          name: 'MyAnimeList',
          description: 'Base officielle internationale : chapitres, personnages et arcs narratifs',
          url: `https://myanimelist.net/manga.php?q=${q}`,
        },
        {
          name: 'AniList',
          description: 'Fiches visuelles, relations manga/anime et suivi des chapitres',
          url: `https://anilist.co/search/manga?search=${q}`,
        },
        {
          name: 'Wikipédia / Wiki Arcs',
          description: 'Liste des tomes, chapitres et résumés des arcs narratifs',
          url: `https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(`Liste des chapitres de ${item.title}`)}`,
        }
      );
      break;
  }

  return links;
}

export function buildCoverDisplayUrl(coverUrl: string | null | undefined): string | null {
  if (!coverUrl) return null;
  if (coverUrl.startsWith('/')) return coverUrl;
  if (coverUrl.startsWith('data:')) return coverUrl;
  return `/api/cover-proxy?url=${encodeURIComponent(coverUrl)}`;
}
