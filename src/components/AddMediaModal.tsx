import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  CatalogSearchResult,
  CoverCandidate,
  MediaItem,
  MediaStatus,
  MediaType,
  SeasonBreakdown,
  WebAutoFillPreview,
  WebSourceLink,
  WorkStatus,
} from '../types/media';
import {
  MEDIA_STATUS_LABELS,
  MEDIA_TYPE_LABELS,
  WORK_STATUS_LABELS,
} from '../types/media';
import { CoverArt } from './CoverArt';

interface AddMediaModalProps {
  isOpen: boolean;
  initialType?: MediaType;
  onClose: () => void;
  onCreated: (item: MediaItem) => void;
}

const MEDIA_TYPES: MediaType[] = ['book', 'series', 'movie', 'manga'];
const STATUS_OPTIONS: MediaStatus[] = ['in_progress', 'planned', 'completed', 'paused'];
const WORK_STATUS_OPTIONS: WorkStatus[] = ['ongoing', 'ended', 'hiatus', 'cancelled', 'upcoming'];

function isLikelyWebUrl(value: string): boolean {
  return /^https?:\/\/\S+/i.test(value.trim());
}

export const AddMediaModal: React.FC<AddMediaModalProps> = ({
  isOpen,
  initialType = 'book',
  onClose,
  onCreated,
}) => {
  const { apiFetch } = useAuth();
  const [mediaType, setMediaType] = useState<MediaType>(initialType);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [previewMode, setPreviewMode] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [enrichingLabel, setEnrichingLabel] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<CatalogSearchResult | null>(null);

  // Web auto-fill preview extras
  const [coverCandidates, setCoverCandidates] = useState<CoverCandidate[]>([]);
  const [webSources, setWebSources] = useState<WebSourceLink[]>([]);
  const [externalSource, setExternalSource] = useState<string>('manual');
  const [externalId, setExternalId] = useState<string | null>(null);
  const [officialUrl, setOfficialUrl] = useState<string | null>(null);

  // Editable fields in preview/manual mode
  const [title, setTitle] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [creator, setCreator] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [workStatus, setWorkStatus] = useState<WorkStatus | ''>('');
  const [genres, setGenres] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [status, setStatus] = useState<MediaStatus>('in_progress');
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [totalPages, setTotalPages] = useState('');
  const [currentPage, setCurrentPage] = useState('0');
  const [currentSeason, setCurrentSeason] = useState('1');
  const [currentEpisode, setCurrentEpisode] = useState('0');
  const [seasonsBreakdown, setSeasonsBreakdown] = useState<SeasonBreakdown[]>([]);
  const [currentVolume, setCurrentVolume] = useState('1');
  const [totalVolumes, setTotalVolumes] = useState('');
  const [currentChapter, setCurrentChapter] = useState('0');
  const [totalChapters, setTotalChapters] = useState('');
  const [runtimeMinutes, setRuntimeMinutes] = useState('');
  const [synopsis, setSynopsis] = useState('');

  const [savingId, setSavingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [previewWarning, setPreviewWarning] = useState<string | null>(null);

  const isUrlInput = isLikelyWebUrl(query);

  const resetPreviewFields = () => {
    setSelectedCandidate(null);
    setPreviewWarning(null);
    setCoverCandidates([]);
    setWebSources([]);
    setExternalSource('manual');
    setExternalId(null);
    setOfficialUrl(null);
    setTitle('');
    setOriginalTitle('');
    setCreator('');
    setReleaseDate('');
    setReleaseYear('');
    setWorkStatus('');
    setGenres('');
    setCoverUrl('');
    setStatus('in_progress');
    setStartedAt(new Date().toISOString().slice(0, 10));
    setTotalPages('');
    setCurrentPage('0');
    setCurrentSeason('1');
    setCurrentEpisode('0');
    setSeasonsBreakdown([]);
    setCurrentVolume('1');
    setTotalVolumes('');
    setCurrentChapter('0');
    setTotalChapters('');
    setRuntimeMinutes('');
    setSynopsis('');
  };

  useEffect(() => {
    if (isOpen) {
      setMediaType(initialType);
      setQuery('');
      setResults([]);
      setSearchError(null);
      setSubmitError(null);
      setPreviewMode(false);
      setEnriching(false);
      setEnrichingLabel(null);
      resetPreviewFields();
    }
  }, [isOpen, initialType]);

  useEffect(() => {
    if (!isOpen || previewMode) return;
    const trimmed = query.trim();
    if (trimmed.length < 2 || isLikelyWebUrl(trimmed)) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const data = await apiFetch<{ results: CatalogSearchResult[] }>(
          `/api/catalog/search?q=${encodeURIComponent(trimmed)}&type=${mediaType}`,
          { signal: abortController.signal }
        );
        if (!cancelled) {
          setResults(data.results || []);
        }
      } catch (err: any) {
        if (!cancelled && err?.name !== 'AbortError') {
          setSearchError(err.message || 'Recherche indisponible.');
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 360);

    return () => {
      cancelled = true;
      abortController.abort();
      window.clearTimeout(timer);
    };
  }, [query, mediaType, isOpen, previewMode, apiFetch]);

  if (!isOpen) return null;

  const applyWebPreview = (preview: WebAutoFillPreview) => {
    setPreviewWarning(preview.warning || null);
    setMediaType(preview.mediaType);
    setTitle(preview.title || '');
    setOriginalTitle(preview.originalTitle || '');
    setCreator(preview.creator || '');
    setReleaseDate(preview.releaseDate || '');
    setReleaseYear(preview.releaseYear ? String(preview.releaseYear) : '');
    setWorkStatus(preview.workStatus || '');
    setGenres(preview.genres || '');
    setCoverUrl(preview.coverUrl || '');
    setCoverCandidates(preview.coverCandidates || []);
    setWebSources(preview.sources || []);
    setExternalSource(preview.externalSource || 'web_search');
    setExternalId(preview.externalId || null);
    setOfficialUrl(preview.officialUrl || null);
    setTotalPages(preview.totalPages ? String(preview.totalPages) : '');
    setTotalVolumes(preview.totalVolumes ? String(preview.totalVolumes) : '');
    setTotalChapters(preview.totalChapters ? String(preview.totalChapters) : '');
    setRuntimeMinutes(preview.runtimeMinutes ? String(preview.runtimeMinutes) : '');
    setSynopsis(preview.synopsis || '');

    if (preview.seasonsBreakdown && preview.seasonsBreakdown.length > 0) {
      setSeasonsBreakdown(preview.seasonsBreakdown);
    } else if (preview.mediaType === 'series' && preview.totalSeasons) {
      const count = Math.max(1, preview.totalSeasons);
      const avgEp =
        preview.totalEpisodes && count > 0 ? Math.max(1, Math.round(preview.totalEpisodes / count)) : 0;
      setSeasonsBreakdown(
        Array.from({ length: count }, (_, idx) => ({
          seasonNumber: idx + 1,
          episodeCount: avgEp,
          airYear: idx === 0 ? preview.releaseYear ?? null : null,
        }))
      );
    } else {
      setSeasonsBreakdown([]);
    }

    setPreviewMode(true);
  };

  const handleAutoEnrich = async (opts: {
    url?: string;
    query?: string;
    seedCandidate?: CatalogSearchResult;
  }) => {
    setSubmitError(null);
    setSearchError(null);
    setEnriching(true);
    setEnrichingLabel(
      opts.url
        ? 'Analyse de la page web et récupération de la fiche officielle…'
        : opts.seedCandidate
        ? `Enrichissement de « ${opts.seedCandidate.title} » via le Web…`
        : `Recherche complète sur le Web pour « ${opts.query} »…`
    );

    try {
      const data = await apiFetch<{ preview: WebAutoFillPreview }>('/api/catalog/auto-enrich', {
        method: 'POST',
        body: JSON.stringify({
          query: opts.query,
          url: opts.url,
          mediaType: opts.url ? undefined : opts.seedCandidate?.mediaType || mediaType,
          seedCandidate: opts.seedCandidate || null,
        }),
      });
      setSelectedCandidate(opts.seedCandidate || null);
      applyWebPreview(data.preview);
    } catch (err: any) {
      setSubmitError(
        err.message || "Impossible d'analyser automatiquement les informations sur le Web."
      );
    } finally {
      setEnriching(false);
      setEnrichingLabel(null);
    }
  };

  const handleQuickAdd = async (candidate: CatalogSearchResult) => {
    setSubmitError(null);
    setSavingId(candidate.externalId);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const response = await apiFetch<{ item: MediaItem }>('/api/media', {
        method: 'POST',
        body: JSON.stringify({
          mediaType: candidate.mediaType,
          status: 'in_progress',
          workStatus: candidate.workStatus ?? null,
          title: candidate.title,
          originalTitle: candidate.originalTitle ?? null,
          creator: candidate.creator ?? null,
          releaseYear: candidate.releaseYear ?? null,
          releaseDate: candidate.releaseDate ?? null,
          coverUrl: candidate.coverUrl ?? null,
          externalSource: candidate.externalSource,
          externalId: candidate.externalId,
          officialUrl: candidate.officialUrl ?? null,
          synopsis: candidate.synopsis ?? null,
          genres: candidate.genres ?? null,
          seasonsBreakdown: candidate.seasonsBreakdown ?? null,
          totalPages: candidate.totalPages ?? null,
          totalSeasons: candidate.totalSeasons ?? null,
          totalEpisodes: candidate.totalEpisodes ?? null,
          totalVolumes: candidate.totalVolumes ?? null,
          totalChapters: candidate.totalChapters ?? null,
          runtimeMinutes: candidate.runtimeMinutes ?? null,
          startedAt: today,
          lastActivityAt: today,
        }),
      });
      onCreated(response.item);
      onClose();
    } catch (err: any) {
      setSubmitError(err.message || "Impossible d'ajouter cet ouvrage.");
    } finally {
      setSavingId(null);
    }
  };

  const handleUpdateSeasonRow = (
    idx: number,
    patch: Partial<Pick<SeasonBreakdown, 'seasonNumber' | 'episodeCount' | 'airYear'>>
  ) => {
    setSeasonsBreakdown((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleAddSeasonRow = () => {
    setSeasonsBreakdown((prev) => {
      const nextNum =
        prev.length > 0 ? Math.max(...prev.map((s) => s.seasonNumber)) + 1 : 1;
      return [...prev, { seasonNumber: nextNum, episodeCount: 10, airYear: null }];
    });
  };

  const handleRemoveSeasonRow = (idx: number) => {
    setSeasonsBreakdown((prev) => prev.filter((_, i) => i !== idx));
  };

  const computedTotalSeasons =
    seasonsBreakdown.length > 0
      ? seasonsBreakdown.length
      : selectedCandidate?.totalSeasons ?? null;

  const computedTotalEpisodes =
    seasonsBreakdown.length > 0
      ? seasonsBreakdown.reduce((acc, s) => acc + Math.max(0, s.episodeCount || 0), 0)
      : selectedCandidate?.totalEpisodes ?? null;

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setSubmitError('Veuillez renseigner un titre.');
      return;
    }

    setSubmitError(null);
    setSavingId('custom');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const cleanedSeasons =
        mediaType === 'series' && seasonsBreakdown.length > 0
          ? [...seasonsBreakdown]
              .filter((s) => s.seasonNumber > 0)
              .sort((a, b) => a.seasonNumber - b.seasonNumber)
          : null;

      const parsedYear = releaseYear
        ? Number(releaseYear)
        : /^\d{4}/.test(releaseDate.trim())
        ? Number(releaseDate.trim().slice(0, 4))
        : null;

      const response = await apiFetch<{ item: MediaItem }>('/api/media', {
        method: 'POST',
        body: JSON.stringify({
          mediaType,
          status,
          workStatus: workStatus || null,
          title: title.trim(),
          originalTitle: originalTitle.trim() || null,
          creator: creator.trim() || null,
          releaseYear: parsedYear,
          releaseDate: releaseDate.trim() || null,
          coverUrl: coverUrl.trim() || null,
          externalSource: externalSource || selectedCandidate?.externalSource || 'manual',
          externalId: externalId || selectedCandidate?.externalId || null,
          officialUrl: officialUrl || selectedCandidate?.officialUrl || null,
          synopsis: synopsis.trim() || null,
          genres: genres.trim() || null,
          seasonsBreakdown: cleanedSeasons,
          currentPage: Number(currentPage) || 0,
          totalPages: totalPages ? Number(totalPages) : null,
          currentSeason: Number(currentSeason) || 1,
          totalSeasons: cleanedSeasons ? cleanedSeasons.length : computedTotalSeasons,
          currentEpisode: Number(currentEpisode) || 0,
          totalEpisodes: cleanedSeasons
            ? cleanedSeasons.reduce((acc, s) => acc + Math.max(0, s.episodeCount || 0), 0)
            : computedTotalEpisodes,
          currentVolume: Number(currentVolume) || 1,
          totalVolumes: totalVolumes ? Number(totalVolumes) : null,
          currentChapter: Number(currentChapter) || 0,
          totalChapters: totalChapters ? Number(totalChapters) : null,
          runtimeMinutes: runtimeMinutes ? Number(runtimeMinutes) : null,
          startedAt: startedAt || today,
          completedAt: status === 'completed' ? today : null,
          lastActivityAt: today,
        }),
      });
      onCreated(response.item);
      onClose();
    } catch (err: any) {
      setSubmitError(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSavingId(null);
    }
  };

  const placeholderByType: Record<MediaType, string> = {
    book: 'Titre, auteur ou collez un lien web (Babelio, Wikipédia, Fnac…)',
    series: 'Titre de série ou collez un lien web (AlloCiné, BetaSeries, IMDb…)',
    movie: 'Titre de film ou collez un lien web (Letterboxd, AlloCiné, IMDb…)',
    manga: 'Titre de manga ou collez un lien web (Nautiljon, MyAnimeList, AniList…)',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#F7F8F6] dark:bg-[#161D1A] border border-[#E4E8E3] dark:border-[#26302B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-[#CFD7D2] dark:bg-[#2F3B35] rounded-full mx-auto mt-3" />

        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-4 border-b border-[#E4E8E3] dark:border-[#242E29]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#18201C] dark:text-[#ECF0ED]">
              {previewMode ? 'Vérifier & ajuster la fiche' : 'Ajouter un ouvrage'}
            </h2>
            <p className="text-xs text-[#5B6660] dark:text-[#94A19A] mt-0.5">
              {previewMode
                ? 'Vérifiez les informations trouvées avant de les enregistrer'
                : 'Recherchez un titre, collez un lien web ou remplissez automatiquement via le Web'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6660] dark:text-[#94A19A] hover:bg-[#EAEeeB] dark:hover:bg-[#202924] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Segmented Controls & Mode Switch */}
        <div className="px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#E8EDE9] dark:bg-[#1E2723] w-full sm:w-auto">
            {MEDIA_TYPES.map((type) => {
              const active = mediaType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setMediaType(type);
                    setSelectedCandidate(null);
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-[#2A3731] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                      : 'text-[#5B6660] dark:text-[#94A19A] hover:text-[#18201C] dark:hover:text-[#ECF0ED]'
                  }`}
                >
                  {MEDIA_TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              if (previewMode) {
                setPreviewMode(false);
              } else {
                resetPreviewFields();
                setPreviewMode(true);
              }
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#2D5A47] dark:text-[#7BB89D] hover:bg-[#E8EDE9] dark:hover:bg-[#1E2723] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{previewMode ? 'Retour à la recherche' : 'Saisie manuelle'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {submitError && (
            <div className="rounded-xl bg-[#FBEAEA] dark:bg-[#3A1F1F] border border-[#EBC6C6] dark:border-[#5C3030] px-4 py-3 text-xs text-[#8C2D2D] dark:text-[#F2A7A7]">
              {submitError}
            </div>
          )}

          {previewMode && previewWarning && (
            <div className="rounded-xl bg-[#FBF3E4] dark:bg-[#2F2617] border border-[#E6D1AE] dark:border-[#574527] px-4 py-3 text-xs text-[#6B4E1B] dark:text-[#EAD09E]">
              {previewWarning}
            </div>
          )}

          {enriching && (
            <div className="rounded-2xl bg-[#EBF2EE] dark:bg-[#1D2B24] border border-[#CFE0D6] dark:border-[#2D4438] px-4 py-4 flex items-center gap-3">
              <Loader2 className="w-5 h-5 text-[#2D5A47] dark:text-[#7BB89D] animate-spin shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#18201C] dark:text-[#ECF0ED]">
                  {enrichingLabel || 'Collecte des informations officielles…'}
                </p>
                <p className="text-xs text-[#5B6660] dark:text-[#94A19A] mt-0.5">
                  Date de parution, créateur, statut de l’œuvre, saisons et couverture officielle
                </p>
              </div>
            </div>
          )}

          {!previewMode ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isUrlInput) {
                    handleAutoEnrich({ url: query.trim() });
                  } else if (query.trim().length >= 2) {
                    handleAutoEnrich({ query: query.trim() });
                  }
                }}
                className="relative"
              >
                {isUrlInput ? (
                  <Link2 className="w-4 h-4 text-[#2D5A47] dark:text-[#7BB89D] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                ) : (
                  <Search className="w-4 h-4 text-[#6B7871] dark:text-[#889890] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={placeholderByType[mediaType]}
                  autoFocus
                  className="w-full min-h-[48px] pl-11 pr-10 rounded-2xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm text-[#18201C] dark:text-[#ECF0ED] placeholder:text-[#7A8780] focus:outline-none focus:ring-2 focus:ring-[#2D5A47]"
                />
                {searching && (
                  <Loader2 className="w-4 h-4 text-[#2D5A47] dark:text-[#7BB89D] animate-spin absolute right-4 top-1/2 -translate-y-1/2" />
                )}
              </form>

              {searchError && (
                <p className="text-xs text-[#9E3B3B] dark:text-[#E58A8A]">{searchError}</p>
              )}

              {/* Direct URL Extraction Banner */}
              {isUrlInput ? (
                <div className="p-5 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#CFE0D6] dark:border-[#2D4438] space-y-3">
                  <div className="flex items-start gap-3">
                    <Globe className="w-5 h-5 text-[#2D5A47] dark:text-[#7BB89D] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED]">
                        Lien web détecté
                      </h3>
                      <p className="text-xs text-[#5B6660] dark:text-[#94A19A] mt-1 leading-relaxed">
                        Kiroku va lire cette page web et recouper les catalogues officiels pour remplir automatiquement la date de sortie, l’auteur, le statut officiel, le détail des saisons et la couverture.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={enriching}
                      onClick={() => handleAutoEnrich({ url: query.trim() })}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Analyser ce lien & remplir la fiche</span>
                    </button>
                  </div>
                </div>
              ) : query.trim().length < 2 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm text-[#5B6660] dark:text-[#94A19A]">
                    Tapez un titre (ex. <span className="font-medium text-[#18201C] dark:text-[#ECF0ED]">Severance</span>, <span className="font-medium text-[#18201C] dark:text-[#ECF0ED]">Le Problème à 3 corps</span>) ou collez directement un lien web.
                  </p>
                  <p className="text-xs text-[#7A8780]">
                    Les catalogues officiels et la recherche web complètent automatiquement date de sortie, auteur, statut et saisons.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Prominent Web Auto-Fill Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18201C] dark:text-[#ECF0ED]">
                        Remplissage automatique complet sur le Web
                      </p>
                      <p className="text-[11px] text-[#5B6660] dark:text-[#94A19A]">
                        Récupère parution, statut officiel, saisons/épisodes et synopsis en français
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={enriching}
                      onClick={() => handleAutoEnrich({ query: query.trim() })}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-compléter via le Web</span>
                    </button>
                  </div>

                  {results.length === 0 && !searching ? (
                    <div className="py-8 text-center space-y-3">
                      <p className="text-sm text-[#5B6660] dark:text-[#94A19A]">
                        Aucun résultat dans le catalogue rapide pour « {query} ».
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          disabled={enriching}
                          onClick={() => handleAutoEnrich({ query: query.trim() })}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Chercher et remplir via le Web</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetPreviewFields();
                            setTitle(query);
                            setPreviewMode(true);
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-medium text-[#49554F] dark:text-[#B5C2BB]"
                        >
                          Créer manuellement
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {results.map((cand) => {
                        const isSaving = savingId === cand.externalId;
                        const metaParts: string[] = [MEDIA_TYPE_LABELS[cand.mediaType]];
                        if (cand.releaseDate || cand.releaseYear) {
                          metaParts.push(String(cand.releaseDate || cand.releaseYear));
                        }
                        if (cand.workStatus) {
                          metaParts.push(WORK_STATUS_LABELS[cand.workStatus]);
                        }
                        if (cand.creator) metaParts.push(cand.creator);
                        if (cand.totalPages) metaParts.push(`${cand.totalPages} p.`);
                        if (cand.totalChapters) metaParts.push(`${cand.totalChapters} chap.`);
                        if (cand.totalEpisodes) metaParts.push(`${cand.totalEpisodes} ép.`);
                        if (cand.runtimeMinutes && cand.mediaType === 'movie') {
                          metaParts.push(`${cand.runtimeMinutes} min`);
                        }

                        return (
                          <div
                            key={`${cand.externalSource}-${cand.externalId}`}
                            className="group flex flex-wrap sm:flex-nowrap items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] hover:border-[#B8C8BF] dark:hover:border-[#394A41] transition-colors"
                          >
                            <CoverArt
                              coverUrl={cand.coverUrl}
                              title={cand.title}
                              creator={cand.creator}
                              mediaType={cand.mediaType}
                              className="w-14 h-20 rounded-xl shrink-0"
                            />

                            <div className="min-w-0 flex-1">
                              <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED] truncate">
                                {cand.title}
                              </h3>
                              <p className="mt-0.5 text-xs text-[#5B6660] dark:text-[#94A19A] truncate font-mono tabular-nums">
                                {metaParts.join(' · ')}
                              </p>
                              {cand.synopsis && (
                                <p className="mt-1 text-xs text-[#6B7871] dark:text-[#85948C] line-clamp-1">
                                  {cand.synopsis}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                              <button
                                type="button"
                                disabled={enriching || !!savingId}
                                onClick={() => handleAutoEnrich({ seedCandidate: cand })}
                                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-medium text-[#2D5A47] dark:text-[#88C4A8] hover:bg-[#F0F4F1] dark:hover:bg-[#232E29] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Enrichir</span>
                              </button>
                              <button
                                type="button"
                                disabled={!!savingId || enriching}
                                onClick={() => handleQuickAdd(cand)}
                                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                              >
                                {isSaving ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5" />
                                )}
                                <span>Ajouter</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleCustomSubmit} className="space-y-4">
              {/* Top Preview Identity + Cover Selector */}
              <div className="flex items-start gap-4">
                <CoverArt
                  coverUrl={coverUrl || null}
                  title={title || 'Aperçu'}
                  creator={creator || null}
                  mediaType={mediaType}
                  className="w-20 h-28 sm:w-24 sm:h-36 rounded-xl shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Titre de l’ouvrage
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex. Severance"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                        {mediaType === 'book'
                          ? 'Auteur'
                          : mediaType === 'movie'
                          ? 'Réalisateur'
                          : mediaType === 'manga'
                          ? 'Mangaka'
                          : 'Créateur / Chaîne'}
                      </label>
                      <input
                        type="text"
                        value={creator}
                        onChange={(e) => setCreator(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                        Titre original (optionnel)
                      </label>
                      <input
                        type="text"
                        value={originalTitle}
                        onChange={(e) => setOriginalTitle(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Selectable Cover Candidates when multiple official covers found */}
              {coverCandidates.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB]">
                    Couvertures officielles trouvées ({coverCandidates.length})
                  </label>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {coverCandidates.map((cand) => {
                      const active = coverUrl === cand.url;
                      return (
                        <button
                          key={cand.url}
                          type="button"
                          onClick={() => setCoverUrl(cand.url)}
                          title={cand.sourceLabel}
                          className={`relative rounded-xl overflow-hidden shrink-0 border-2 transition-all ${
                            active
                              ? 'border-[#2D5A47] dark:border-[#7BB89D] ring-2 ring-[#2D5A47]/25'
                              : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                        >
                          <CoverArt
                            coverUrl={cand.url}
                            title={title || cand.sourceLabel}
                            mediaType={mediaType}
                            className="w-12 h-18 rounded-lg"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Release Date, Year, Official Work Status & Genres */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                    Date de parution / sortie
                  </label>
                  <input
                    type="text"
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    placeholder="AAAA-MM-JJ ou AAAA"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                    Statut de l’œuvre
                  </label>
                  <select
                    value={workStatus}
                    onChange={(e) => setWorkStatus(e.target.value as WorkStatus | '')}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                  >
                    <option value="">Non précisé</option>
                    {WORK_STATUS_OPTIONS.map((ws) => (
                      <option key={ws} value={ws}>
                        {WORK_STATUS_LABELS[ws]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                    Genres
                  </label>
                  <input
                    type="text"
                    value={genres}
                    onChange={(e) => setGenres(e.target.value)}
                    placeholder="Drame, Science-fiction…"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                  />
                </div>
              </div>

              {/* Personal Status & Start Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                    Mon suivi personnel
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MediaStatus)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {MEDIA_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                    Date de début de suivi
                  </label>
                  <input
                    type="date"
                    value={startedAt}
                    onChange={(e) => setStartedAt(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Type-specific fields */}
              {mediaType === 'book' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Page actuelle
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={currentPage}
                      onChange={(e) => setCurrentPage(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Pages totales
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={totalPages}
                      onChange={(e) => setTotalPages(e.target.value)}
                      placeholder="Ex. 420"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              {mediaType === 'movie' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Durée (minutes)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={runtimeMinutes}
                      onChange={(e) => setRuntimeMinutes(e.target.value)}
                      placeholder="Ex. 151"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Année de sortie
                    </label>
                    <input
                      type="number"
                      value={releaseYear}
                      onChange={(e) => setReleaseYear(e.target.value)}
                      placeholder="2024"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              {mediaType === 'series' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                        Saison actuelle
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={currentSeason}
                        onChange={(e) => setCurrentSeason(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                        Épisode actuel
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={currentEpisode}
                        onChange={(e) => setCurrentEpisode(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Season-by-Season Episode Breakdown Editor */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-[#18201C] dark:text-[#ECF0ED]">
                          Découpage par saison
                        </p>
                        <p className="text-[11px] text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                          {seasonsBreakdown.length > 0
                            ? `${seasonsBreakdown.length} saison${
                                seasonsBreakdown.length > 1 ? 's' : ''
                              } · ${computedTotalEpisodes ?? 0} épisodes au total`
                            : 'Aucune saison détaillée pour l’instant'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddSeasonRow}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#E9F0EC] dark:bg-[#22302A] text-[#2D5A47] dark:text-[#88C4A8] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter une saison</span>
                      </button>
                    </div>

                    {seasonsBreakdown.length > 0 && (
                      <div className="divide-y divide-[#EEF2EF] dark:divide-[#242E29]">
                        {seasonsBreakdown.map((sb, idx) => (
                          <div
                            key={`${sb.seasonNumber}-${idx}`}
                            className="py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono tabular-nums font-medium text-[#18201C] dark:text-[#ECF0ED] w-16">
                                Saison {sb.seasonNumber}
                              </span>
                              <input
                                type="number"
                                placeholder="Année"
                                value={sb.airYear ?? ''}
                                onChange={(e) =>
                                  handleUpdateSeasonRow(idx, {
                                    airYear: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                className="w-20 min-h-[36px] px-2.5 rounded-lg bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-mono tabular-nums"
                              />
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSeasonRow(idx, {
                                    episodeCount: Math.max(0, (sb.episodeCount || 0) - 1),
                                  })
                                }
                                aria-label="Diminuer les épisodes"
                                className="min-h-[36px] min-w-[36px] rounded-lg border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                value={sb.episodeCount}
                                onChange={(e) =>
                                  handleUpdateSeasonRow(idx, {
                                    episodeCount: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 min-h-[36px] text-center rounded-lg bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-mono tabular-nums"
                              />
                              <span className="text-xs text-[#5B6660] dark:text-[#94A19A] mr-1">
                                ép.
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSeasonRow(idx, {
                                    episodeCount: (sb.episodeCount || 0) + 1,
                                  })
                                }
                                aria-label="Augmenter les épisodes"
                                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#E9F0EC] dark:bg-[#22302A] text-[#2D5A47] dark:text-[#88C4A8] flex items-center justify-center"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveSeasonRow(idx)}
                                aria-label="Supprimer cette saison"
                                className="min-h-[36px] min-w-[36px] rounded-lg text-[#7A8780] hover:text-[#9E3B3B] dark:hover:text-[#E58A8A] flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {mediaType === 'manga' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Tome actuel
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={currentVolume}
                      onChange={(e) => setCurrentVolume(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Tomes totaux
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={totalVolumes}
                      onChange={(e) => setTotalVolumes(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Chapitre actuel
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={currentChapter}
                      onChange={(e) => setCurrentChapter(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                      Chapitres totaux
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={totalChapters}
                      onChange={(e) => setTotalChapters(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                  URL de couverture officielle (optionnel)
                </label>
                <input
                  type="url"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#49554F] dark:text-[#B5C2BB] mb-1">
                  Synopsis / Résumé
                </label>
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Résumé de l’œuvre…"
                  className="w-full p-3.5 rounded-xl bg-white dark:bg-[#1D2622] border border-[#D8E0DA] dark:border-[#2B3832] text-sm leading-relaxed"
                />
              </div>

              {/* Discreet Web Sources Consulted */}
              {webSources.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <p className="text-[11px] font-medium text-[#5B6660] dark:text-[#94A19A]">
                    Sources Web consultées
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {webSources.slice(0, 5).map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#2D5A47] dark:text-[#7BB89D] hover:underline"
                      >
                        <span className="truncate max-w-[200px]">{src.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-medium text-[#49554F] dark:text-[#B5C2BB]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingId === 'custom'}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60"
                >
                  {savingId === 'custom' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>Enregistrer dans ma bibliothèque</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
