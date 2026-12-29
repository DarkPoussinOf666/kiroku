import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Eye,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  MediaItem,
  MediaStatus,
  SeasonBreakdown,
  SeriesEpisodeInfo,
  SeriesGuideResponse,
  UnitLog,
  UnitType,
  WebAutoFillPreview,
  WorkStatus,
} from '../types/media';
import {
  getRecapSitesForMedia,
  MEDIA_STATUS_LABELS,
  MEDIA_TYPE_LABELS,
  WORK_STATUS_LABELS,
} from '../types/media';
import { CoverArt } from './CoverArt';

interface MediaDetailModalProps {
  item: MediaItem | null;
  logs: UnitLog[];
  initialTab?: 'progress' | 'ratings' | 'recap';
  onClose: () => void;
  onUpdated: (item: MediaItem) => void;
  onDeleted: (itemId: number) => void;
  onLogCreated: (log: UnitLog, updatedItem: MediaItem | null) => void;
  onLogDeleted: (logId: number) => void;
}

const STATUSES: MediaStatus[] = ['in_progress', 'planned', 'completed', 'paused', 'dropped'];
const WORK_STATUS_OPTIONS: WorkStatus[] = ['ongoing', 'ended', 'hiatus', 'cancelled', 'upcoming'];

export const MediaDetailModal: React.FC<MediaDetailModalProps> = ({
  item,
  logs,
  initialTab = 'progress',
  onClose,
  onUpdated,
  onDeleted,
  onLogCreated,
  onLogDeleted,
}) => {
  const { apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<'progress' | 'ratings' | 'recap'>(initialTab);

  // Editable item state
  const [status, setStatus] = useState<MediaStatus>('in_progress');
  const [workStatus, setWorkStatus] = useState<WorkStatus | ''>('');
  const [releaseDate, setReleaseDate] = useState('');
  const [releaseYear, setReleaseYear] = useState<number | null>(null);
  const [creator, setCreator] = useState('');
  const [genres, setGenres] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [seasonsBreakdown, setSeasonsBreakdown] = useState<SeasonBreakdown[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState<string>('');
  const [currentSeason, setCurrentSeason] = useState(1);
  const [totalSeasons, setTotalSeasons] = useState<string>('');
  const [currentEpisode, setCurrentEpisode] = useState(0);
  const [totalEpisodes, setTotalEpisodes] = useState<string>('');
  const [currentVolume, setCurrentVolume] = useState(1);
  const [totalVolumes, setTotalVolumes] = useState<string>('');
  const [currentChapter, setCurrentChapter] = useState(0);
  const [totalChapters, setTotalChapters] = useState<string>('');
  const [startedAt, setStartedAt] = useState('');
  const [completedAt, setCompletedAt] = useState('');
  const [lastActivityAt, setLastActivityAt] = useState('');
  const [overallRating, setOverallRating] = useState<number | null>(null);
  const [personalNotes, setPersonalNotes] = useState('');
  const [personalRecap, setPersonalRecap] = useState('');
  const [customRecapUrl, setCustomRecapUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [refreshingWeb, setRefreshingWeb] = useState(false);
  const [webRefreshBanner, setWebRefreshBanner] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Unit log form state
  const [logSeason, setLogSeason] = useState('1');
  const [logEpisode, setLogEpisode] = useState('1');
  const [logVolume, setLogVolume] = useState('1');
  const [logChapter, setLogChapter] = useState('1');
  const [logPage, setLogPage] = useState('');
  const [logTitle, setLogTitle] = useState('');
  const [logRating, setLogRating] = useState<number | null>(8);
  const [logDate, setLogDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  });
  const [logNote, setLogNote] = useState('');
  const [syncProgress, setSyncProgress] = useState(true);
  const [savingLog, setSavingLog] = useState(false);

  // TVMaze episode guide for series
  const [seriesGuide, setSeriesGuide] = useState<SeriesEpisodeInfo[]>([]);
  const [selectedGuideSeason, setSelectedGuideSeason] = useState(1);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<number, boolean>>({});
  const [loadingGuide, setLoadingGuide] = useState(false);

  useEffect(() => {
    if (!item) return;
    setActiveTab(initialTab);
    setStatus(item.status);
    setWorkStatus(item.workStatus || '');
    setReleaseDate(item.releaseDate || (item.releaseYear ? String(item.releaseYear) : ''));
    setReleaseYear(item.releaseYear ?? null);
    setCreator(item.creator || '');
    setGenres(item.genres || '');
    setCoverUrl(item.coverUrl || '');
    setSynopsis(item.synopsis || '');
    setSeasonsBreakdown(Array.isArray(item.seasonsBreakdown) ? item.seasonsBreakdown : []);
    setCurrentPage(item.currentPage || 0);
    setTotalPages(item.totalPages ? String(item.totalPages) : '');
    setCurrentSeason(item.currentSeason || 1);
    setTotalSeasons(item.totalSeasons ? String(item.totalSeasons) : '');
    setCurrentEpisode(item.currentEpisode || 0);
    setTotalEpisodes(item.totalEpisodes ? String(item.totalEpisodes) : '');
    setCurrentVolume(item.currentVolume || 1);
    setTotalVolumes(item.totalVolumes ? String(item.totalVolumes) : '');
    setCurrentChapter(item.currentChapter || 0);
    setTotalChapters(item.totalChapters ? String(item.totalChapters) : '');
    setStartedAt(item.startedAt || '');
    setCompletedAt(item.completedAt || '');
    setLastActivityAt(item.lastActivityAt || new Date().toISOString().slice(0, 10));
    setOverallRating(item.overallRating);
    setPersonalNotes(item.personalNotes || '');
    setPersonalRecap(item.personalRecap || '');
    setCustomRecapUrl(item.customRecapUrl || '');
    setConfirmDelete(false);
    setErrorMsg(null);
    setSavedToast(false);
    setWebRefreshBanner(null);

    // Pre-fill next episode / chapter to rate
    setLogSeason(String(item.currentSeason || 1));
    setLogEpisode(String((item.currentEpisode || 0) + 1));
    setLogVolume(String(item.currentVolume || 1));
    setLogChapter(
      item.mediaType === 'book'
        ? item.currentChapter > 0
          ? String(item.currentChapter + 1)
          : ''
        : String((item.currentChapter || 0) + 1)
    );
    setLogPage(item.currentPage ? String(item.currentPage) : '');
    setLogTitle('');
    setLogNote('');
    setSelectedGuideSeason(item.currentSeason || 1);
    setRevealedSpoilers({});
  }, [item, initialTab]);

  useEffect(() => {
    if (!item || item.mediaType !== 'series' || item.externalSource !== 'tvmaze' || !item.externalId) {
      setSeriesGuide([]);
      return;
    }

    let cancelled = false;
    setLoadingGuide(true);
    apiFetch<SeriesGuideResponse>(`/api/catalog/series/${item.externalId}`)
      .then((data) => {
        if (!cancelled) {
          setSeriesGuide(data.episodes || []);
        }
      })
      .catch(() => {
        if (!cancelled) setSeriesGuide([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingGuide(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item, apiFetch]);

  const itemLogs = useMemo(() => {
    if (!item) return [];
    return logs.filter((l) => l.mediaItemId === item.id);
  }, [logs, item]);

  const guideSeasons = useMemo(() => {
    const s = new Set<number>();
    for (const ep of seriesGuide) s.add(ep.season);
    return Array.from(s).sort((a, b) => a - b);
  }, [seriesGuide]);

  if (!item) return null;

  const handleSaveItem = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const cleanedSeasons =
        item.mediaType === 'series' && seasonsBreakdown.length > 0
          ? [...seasonsBreakdown]
              .filter((s) => s.seasonNumber > 0)
              .sort((a, b) => a.seasonNumber - b.seasonNumber)
          : null;
      const computedSeasonsCount = cleanedSeasons
        ? cleanedSeasons.length
        : totalSeasons
        ? Number(totalSeasons)
        : null;
      const computedEpisodesCount = cleanedSeasons
        ? cleanedSeasons.reduce((acc, s) => acc + Math.max(0, s.episodeCount || 0), 0)
        : totalEpisodes
        ? Number(totalEpisodes)
        : null;
      const derivedYear =
        /^\d{4}/.test(releaseDate.trim())
          ? Number(releaseDate.trim().slice(0, 4))
          : releaseYear;

      const res = await apiFetch<{ item: MediaItem }>(`/api/media/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          workStatus: workStatus || null,
          releaseDate: releaseDate.trim() || null,
          releaseYear: derivedYear,
          creator: creator.trim() || null,
          genres: genres.trim() || null,
          coverUrl: coverUrl.trim() || null,
          synopsis: synopsis.trim() || null,
          seasonsBreakdown: cleanedSeasons,
          currentPage,
          totalPages: totalPages ? Number(totalPages) : null,
          currentSeason,
          totalSeasons: computedSeasonsCount,
          currentEpisode,
          totalEpisodes: computedEpisodesCount,
          currentVolume,
          totalVolumes: totalVolumes ? Number(totalVolumes) : null,
          currentChapter,
          totalChapters: totalChapters ? Number(totalChapters) : null,
          startedAt: startedAt || null,
          completedAt: status === 'completed' ? completedAt || today : completedAt || null,
          lastActivityAt: lastActivityAt || today,
          overallRating,
          personalNotes: personalNotes.trim() || null,
          personalRecap: personalRecap.trim() || null,
          customRecapUrl: customRecapUrl.trim() || null,
        }),
      });
      onUpdated(res.item);
      setWebRefreshBanner(null);
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Impossible de sauvegarder.');
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshFromWeb = async () => {
    setRefreshingWeb(true);
    setErrorMsg(null);
    setWebRefreshBanner(null);
    try {
      const data = await apiFetch<{ preview: WebAutoFillPreview }>('/api/catalog/auto-enrich', {
        method: 'POST',
        body: JSON.stringify({
          query: item.title,
          url: item.externalSource === 'web_url' ? item.officialUrl || undefined : undefined,
          mediaType: item.mediaType,
        }),
      });
      const p = data.preview;
      if (p.workStatus) setWorkStatus(p.workStatus);
      if (p.releaseDate) setReleaseDate(p.releaseDate);
      if (p.releaseYear) setReleaseYear(p.releaseYear);
      if (p.creator) setCreator(p.creator);
      if (p.genres) setGenres(p.genres);
      if (p.synopsis) setSynopsis(p.synopsis);
      if (p.coverUrl && !coverUrl) setCoverUrl(p.coverUrl);
      if (p.totalPages) setTotalPages(String(p.totalPages));
      if (p.totalVolumes) setTotalVolumes(String(p.totalVolumes));
      if (p.totalChapters) setTotalChapters(String(p.totalChapters));
      if (p.seasonsBreakdown && p.seasonsBreakdown.length > 0) {
        setSeasonsBreakdown(p.seasonsBreakdown);
        setTotalSeasons(String(p.seasonsBreakdown.length));
        setTotalEpisodes(
          String(p.seasonsBreakdown.reduce((acc, s) => acc + s.episodeCount, 0))
        );
      } else {
        if (p.totalSeasons) setTotalSeasons(String(p.totalSeasons));
        if (p.totalEpisodes) setTotalEpisodes(String(p.totalEpisodes));
      }
      setActiveTab('progress');
      setWebRefreshBanner(
        p.warning ||
          'Informations actualisées depuis le Web — vérifiez ci-dessous puis cliquez sur « Enregistrer le suivi ».'
      );
    } catch (err: any) {
      setErrorMsg(err.message || "Impossible d'actualiser les informations depuis le Web.");
    } finally {
      setRefreshingWeb(false);
    }
  };

  const handleUpdateSeasonRow = (
    idx: number,
    patch: Partial<Pick<SeasonBreakdown, 'episodeCount' | 'airYear'>>
  ) => {
    setSeasonsBreakdown((prev) => {
      const next = prev.map((row, i) => (i === idx ? { ...row, ...patch } : row));
      setTotalSeasons(String(next.length));
      setTotalEpisodes(String(next.reduce((acc, s) => acc + Math.max(0, s.episodeCount || 0), 0)));
      return next;
    });
  };

  const handleAddSeasonRow = () => {
    setSeasonsBreakdown((prev) => {
      const nextNum = prev.length > 0 ? Math.max(...prev.map((s) => s.seasonNumber)) + 1 : 1;
      const next = [...prev, { seasonNumber: nextNum, episodeCount: 10, airYear: null }];
      setTotalSeasons(String(next.length));
      setTotalEpisodes(String(next.reduce((acc, s) => acc + Math.max(0, s.episodeCount || 0), 0)));
      return next;
    });
  };

  const handleRemoveSeasonRow = (idx: number) => {
    setSeasonsBreakdown((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setTotalSeasons(next.length > 0 ? String(next.length) : '');
      setTotalEpisodes(
        next.length > 0
          ? String(next.reduce((acc, s) => acc + Math.max(0, s.episodeCount || 0), 0))
          : ''
      );
      return next;
    });
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/media/${item.id}`, { method: 'DELETE' });
      onDeleted(item.id);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Erreur lors de la suppression.');
      setSaving(false);
    }
  };

  const handleAddUnitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLog(true);
    setErrorMsg(null);

    const unitType: UnitType =
      item.mediaType === 'series'
        ? 'episode'
        : item.mediaType === 'manga'
        ? 'chapter'
        : item.mediaType === 'movie'
        ? 'movie_watch'
        : logChapter
        ? 'chapter'
        : 'reading_session';

    try {
      const res = await apiFetch<{ log: UnitLog; item: MediaItem | null }>('/api/logs', {
        method: 'POST',
        body: JSON.stringify({
          mediaItemId: item.id,
          unitType,
          seasonNumber: item.mediaType === 'series' ? Number(logSeason) || 1 : null,
          episodeNumber: item.mediaType === 'series' ? Number(logEpisode) || 1 : null,
          volumeNumber: item.mediaType === 'manga' ? Number(logVolume) || 1 : null,
          chapterNumber:
            item.mediaType === 'manga' || (item.mediaType === 'book' && logChapter)
              ? Number(logChapter) || null
              : null,
          pageNumber: item.mediaType === 'book' && logPage ? Number(logPage) : null,
          unitTitle: logTitle.trim() || null,
          rating: logRating,
          trackedDate: logDate || new Date().toISOString().slice(0, 10),
          note: logNote.trim() || null,
          syncProgress,
        }),
      });

      onLogCreated(res.log, res.item);
      if (res.item) {
        setCurrentSeason(res.item.currentSeason);
        setCurrentEpisode(res.item.currentEpisode);
        setCurrentVolume(res.item.currentVolume);
        setCurrentChapter(res.item.currentChapter);
        setCurrentPage(res.item.currentPage);
        setStatus(res.item.status);
      }

      if (item.mediaType === 'series') {
        setLogEpisode(String((Number(logEpisode) || 0) + 1));
      } else if (item.mediaType === 'manga' || item.mediaType === 'book') {
        setLogChapter(String((Number(logChapter) || 0) + 1));
      }
      setLogTitle('');
      setLogNote('');
    } catch (err: any) {
      setErrorMsg(err.message || "Erreur lors de l'enregistrement de la note.");
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeleteLog = async (logId: number) => {
    try {
      await apiFetch(`/api/logs/${logId}`, { method: 'DELETE' });
      onLogDeleted(logId);
    } catch (err: any) {
      setErrorMsg(err.message || 'Impossible de supprimer cette entrée.');
    }
  };

  const recapLinks = getRecapSitesForMedia({
    mediaType: item.mediaType,
    title: item.title,
    creator: item.creator,
    officialUrl: item.officialUrl,
    customRecapUrl: customRecapUrl.trim() || item.customRecapUrl,
  });

  const headerMeta: string[] = [MEDIA_TYPE_LABELS[item.mediaType]];
  if (releaseDate || item.releaseYear) {
    headerMeta.push(String(releaseDate || item.releaseYear));
  }
  if (workStatus) {
    headerMeta.push(WORK_STATUS_LABELS[workStatus]);
  }
  if (creator || item.creator) headerMeta.push(creator || item.creator!);
  if (genres || item.genres) headerMeta.push(genres || item.genres!);

  const currentSeasonInfo = seasonsBreakdown.find((s) => s.seasonNumber === currentSeason) || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[93vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#F7F8F6] dark:bg-[#161D1A] border border-[#E4E8E3] dark:border-[#26302B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-[#CFD7D2] dark:bg-[#2F3B35] rounded-full mx-auto mt-3" />

        {/* Top Folio Summary */}
        <div className="px-6 pt-5 pb-4 border-b border-[#E4E8E3] dark:border-[#242E29] flex items-start gap-4">
          <CoverArt
            coverUrl={coverUrl || item.coverUrl}
            title={item.title}
            creator={creator || item.creator}
            mediaType={item.mediaType}
            className="w-20 h-28 sm:w-24 sm:h-36 rounded-2xl shrink-0 shadow-xs"
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#5B6660] dark:text-[#94A19A] truncate font-mono tabular-nums">
                {headerMeta.join(' · ')}
              </p>
              <button
                type="button"
                disabled={refreshingWeb}
                onClick={handleRefreshFromWeb}
                className="min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#2D5A47] dark:text-[#88C4A8] hover:bg-[#E8EFEA] dark:hover:bg-[#22302A] inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {refreshingWeb ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Actualiser via le Web</span>
              </button>
            </div>
            <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#18201C] dark:text-[#ECF0ED] leading-snug">
              {item.title}
            </h2>

            {/* Interactive Status Buttons */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {STATUSES.map((st) => {
                const active = status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#2D5A47] text-white'
                        : 'bg-white dark:bg-[#1E2723] border border-[#DCE3DE] dark:border-[#2A3630] text-[#4E5A53] dark:text-[#A8B6AF] hover:text-[#18201C] dark:hover:text-[#ECF0ED]'
                    }`}
                  >
                    {MEDIA_STATUS_LABELS[st]}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6660] dark:text-[#94A19A] hover:bg-[#EAEEEB] dark:hover:bg-[#202924] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Sub-Navigation */}
        <div className="px-6 pt-3 pb-2 border-b border-[#E4E8E3] dark:border-[#242E29] bg-[#F1F4F1] dark:bg-[#141A17]">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#E4EAE6] dark:bg-[#1C2420]">
            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                activeTab === 'progress'
                  ? 'bg-white dark:bg-[#28342E] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                  : 'text-[#5B6660] dark:text-[#94A19A]'
              }`}
            >
              Suivi & Dates
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ratings')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                activeTab === 'ratings'
                  ? 'bg-white dark:bg-[#28342E] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                  : 'text-[#5B6660] dark:text-[#94A19A]'
              }`}
            >
              {item.mediaType === 'series'
                ? `Épisodes notés (${itemLogs.length})`
                : item.mediaType === 'movie'
                ? `Visionnages (${itemLogs.length})`
                : `Chapitres notés (${itemLogs.length})`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recap')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                activeTab === 'recap'
                  ? 'bg-white dark:bg-[#28342E] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                  : 'text-[#5B6660] dark:text-[#94A19A]'
              }`}
            >
              Fiche Récap & Sites
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {errorMsg && (
            <div className="rounded-xl bg-[#FBEAEA] dark:bg-[#3A1F1F] border border-[#EBC6C6] dark:border-[#5C3030] px-4 py-3 text-xs text-[#8C2D2D] dark:text-[#F2A7A7]">
              {errorMsg}
            </div>
          )}

          {webRefreshBanner && (
            <div className="rounded-xl bg-[#EBF2EE] dark:bg-[#1D2B24] border border-[#CFE0D6] dark:border-[#2D4438] px-4 py-3 text-xs text-[#244738] dark:text-[#9BD1B7]">
              {webRefreshBanner}
            </div>
          )}

          {activeTab === 'progress' && (
            <form onSubmit={handleSaveItem} className="space-y-6">
              {/* Progress counters specific to mediaType */}
              {item.mediaType === 'book' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                    <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                      Page actuelle
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(0, p - 10))}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center text-xs font-mono"
                      >
                        -10
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={currentPage}
                        onChange={(e) => setCurrentPage(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[44px] text-center rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-base font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => p + 10)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#E8EFEA] dark:bg-[#24322C] text-[#2D5A47] dark:text-[#88C4A8] text-xs font-mono font-medium"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => p + 25)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#E8EFEA] dark:bg-[#24322C] text-[#2D5A47] dark:text-[#88C4A8] text-xs font-mono font-medium"
                      >
                        +25
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                        Pages totales
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={totalPages}
                        onChange={(e) => setTotalPages(e.target.value)}
                        placeholder="—"
                        className="mt-2 w-full min-h-[44px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                        Chapitre actuel
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={currentChapter}
                        onChange={(e) => setCurrentChapter(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-2 w-full min-h-[44px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {item.mediaType === 'series' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                      <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                        Saison actuelle {totalSeasons ? `(sur ${totalSeasons})` : ''}
                      </label>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCurrentSeason((s) => Math.max(1, s - 1))}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={currentSeason}
                          onChange={(e) => setCurrentSeason(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full min-h-[44px] text-center rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-base font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentSeason((s) => s + 1);
                            setCurrentEpisode(1);
                          }}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E8EFEA] dark:bg-[#24322C] text-[#2D5A47] dark:text-[#88C4A8] flex items-center justify-center"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                      <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                        Épisode vu dans la saison{' '}
                        {currentSeasonInfo && currentSeasonInfo.episodeCount > 0
                          ? `(sur ${currentSeasonInfo.episodeCount})`
                          : ''}
                      </label>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCurrentEpisode((ep) => Math.max(0, ep - 1))}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={currentEpisode}
                          onChange={(e) => setCurrentEpisode(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full min-h-[44px] text-center rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-base font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setCurrentEpisode((ep) => ep + 1)}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E8EFEA] dark:bg-[#24322C] text-[#2D5A47] dark:text-[#88C4A8] flex items-center justify-center"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Season-by-Season Episode Breakdown Editor */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-[#18201C] dark:text-[#ECF0ED]">
                          Épisodes par saison
                        </p>
                        <p className="text-[11px] text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                          {seasonsBreakdown.length > 0
                            ? `${seasonsBreakdown.length} saison${
                                seasonsBreakdown.length > 1 ? 's' : ''
                              } · ${totalEpisodes || 0} épisodes au total`
                            : 'Aucun découpage par saison renseigné'}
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
                            className="py-2 flex flex-wrap items-center justify-between gap-2"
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
                                className="w-20 min-h-[34px] px-2 rounded-lg bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-mono tabular-nums"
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
                                className="min-h-[34px] min-w-[34px] rounded-lg border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center"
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
                                className="w-16 min-h-[34px] text-center rounded-lg bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-mono tabular-nums"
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
                                className="min-h-[34px] min-w-[34px] rounded-lg bg-[#E9F0EC] dark:bg-[#22302A] text-[#2D5A47] dark:text-[#88C4A8] flex items-center justify-center"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveSeasonRow(idx)}
                                aria-label="Supprimer cette saison"
                                className="min-h-[34px] min-w-[34px] rounded-lg text-[#7A8780] hover:text-[#9E3B3B] dark:hover:text-[#E58A8A] flex items-center justify-center"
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

              {item.mediaType === 'manga' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                    <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                      Tome actuel {totalVolumes ? `(sur ${totalVolumes})` : ''}
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentVolume((v) => Math.max(1, v - 1))}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={currentVolume}
                        onChange={(e) => setCurrentVolume(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full min-h-[44px] text-center rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-base font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setCurrentVolume((v) => v + 1)}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E8EFEA] dark:bg-[#24322C] text-[#2D5A47] dark:text-[#88C4A8] flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                    <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                      Chapitre lu {totalChapters ? `(sur ${totalChapters})` : ''}
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentChapter((c) => Math.max(0, c - 1))}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={currentChapter}
                        onChange={(e) => setCurrentChapter(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[44px] text-center rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-base font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setCurrentChapter((c) => c + 1)}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E8EFEA] dark:bg-[#24322C] text-[#2D5A47] dark:text-[#88C4A8] flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Overall Rating 1..10 */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#5B6660] dark:text-[#94A19A]">
                    Note globale de l’œuvre
                  </label>
                  {overallRating != null && (
                    <button
                      type="button"
                      onClick={() => setOverallRating(null)}
                      className="text-xs text-[#6B7871] hover:underline"
                    >
                      Effacer la note
                    </button>
                  )}
                </div>
                <div className="mt-2.5 grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                    const selected = overallRating === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setOverallRating(n)}
                        className={`min-h-[42px] rounded-xl font-mono tabular-nums text-sm font-medium transition-colors ${
                          selected
                            ? 'bg-[#2D5A47] text-white'
                            : 'bg-[#F3F6F4] dark:bg-[#141A17] text-[#49554F] dark:text-[#A9B7B0] hover:bg-[#E5ECE7] dark:hover:bg-[#232E29]'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1">
                    Date de début
                  </label>
                  <input
                    type="date"
                    value={startedAt}
                    onChange={(e) => setStartedAt(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1">
                    Dernière activité
                  </label>
                  <input
                    type="date"
                    value={lastActivityAt}
                    onChange={(e) => setLastActivityAt(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1">
                    Date de fin
                  </label>
                  <input
                    type="date"
                    value={completedAt}
                    onChange={(e) => setCompletedAt(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Official Work Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1">
                    Statut de l’œuvre
                  </label>
                  <select
                    value={workStatus}
                    onChange={(e) => setWorkStatus(e.target.value as WorkStatus | '')}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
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
                  <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1">
                    Parution / sortie
                  </label>
                  <input
                    type="text"
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    placeholder="AAAA-MM-JJ ou AAAA"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1">
                    Auteur / Créateur
                  </label>
                  <input
                    type="text"
                    value={creator}
                    onChange={(e) => setCreator(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm"
                  />
                </div>
              </div>

              {/* Personal notes */}
              <div>
                <label className="block text-xs font-medium text-[#5B6660] dark:text-[#94A19A] mb-1.5">
                  Notes & impressions personnelles
                </label>
                <textarea
                  rows={3}
                  value={personalNotes}
                  onChange={(e) => setPersonalNotes(e.target.value)}
                  placeholder="Ce qui vous a marqué, passages favoris, ambiance générale…"
                  className="w-full p-3.5 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#D8E0DA] dark:border-[#2B3832] text-sm leading-relaxed"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E8E3] dark:border-[#242E29]">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#9E3B3B] dark:text-[#E58A8A] hover:bg-[#F9EBEB] dark:hover:bg-[#311C1C] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Retirer de ma bibliothèque</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={saving}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#A13D3D] text-white text-xs font-medium"
                    >
                      Confirmer la suppression
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2B3832] text-xs"
                    >
                      Annuler
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{savedToast ? 'Enregistré' : 'Enregistrer le suivi'}</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'ratings' && (
            <div className="space-y-6">
              {/* Add Episode / Chapter / Watch Rating Form */}
              <form
                onSubmit={handleAddUnitLog}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED]">
                    {item.mediaType === 'series'
                      ? 'Noter un épisode'
                      : item.mediaType === 'movie'
                      ? 'Noter un visionnage du film'
                      : 'Noter un chapitre ou une session'}
                  </h3>
                  <span className="text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                    Échelle 1–10
                  </span>
                </div>

                {item.mediaType === 'series' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Saison
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={logSeason}
                        onChange={(e) => setLogSeason(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Épisode
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={logEpisode}
                        onChange={(e) => setLogEpisode(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Titre de l’épisode (optionnel)
                      </label>
                      <input
                        type="text"
                        value={logTitle}
                        onChange={(e) => setLogTitle(e.target.value)}
                        placeholder="Ex. Le Dernier Jour"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-sm"
                      />
                    </div>
                  </div>
                )}

                {item.mediaType === 'manga' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Tome
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={logVolume}
                        onChange={(e) => setLogVolume(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Chapitre
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={logChapter}
                        onChange={(e) => setLogChapter(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Titre / Arc (optionnel)
                      </label>
                      <input
                        type="text"
                        value={logTitle}
                        onChange={(e) => setLogTitle(e.target.value)}
                        placeholder="Ex. L’Éclipse"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-sm"
                      />
                    </div>
                  </div>
                )}

                {item.mediaType === 'book' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Chapitre
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={logChapter}
                        onChange={(e) => setLogChapter(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Page atteinte
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={logPage}
                        onChange={(e) => setLogPage(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                        Intitulé du chapitre (optionnel)
                      </label>
                      <input
                        type="text"
                        value={logTitle}
                        onChange={(e) => setLogTitle(e.target.value)}
                        placeholder="Ex. Première partie"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-4">
                    <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] font-mono tabular-nums text-sm"
                    />
                  </div>

                  <div className="sm:col-span-8">
                    <label className="block text-xs text-[#5B6660] dark:text-[#94A19A] mb-1">
                      Note attribuée
                    </label>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setLogRating(logRating === n ? null : n)}
                          className={`min-h-[40px] rounded-lg font-mono tabular-nums text-xs font-medium transition-colors ${
                            logRating === n
                              ? 'bg-[#2D5A47] text-white'
                              : 'bg-[#F3F6F4] dark:bg-[#141A17] text-[#49554F] dark:text-[#A9B7B0]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    value={logNote}
                    onChange={(e) => setLogNote(e.target.value)}
                    placeholder="Ressenti rapide ou détail clé à retenir…"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[#5B6660] dark:text-[#94A19A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncProgress}
                      onChange={(e) => setSyncProgress(e.target.checked)}
                      className="rounded border-[#C5D0C9] text-[#2D5A47] focus:ring-[#2D5A47]"
                    />
                    <span>Mettre à jour automatiquement ma progression actuelle</span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingLog}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    {savingLog ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Ajouter cette note</span>
                  </button>
                </div>
              </form>

              {/* Quick Interactive TVMaze Episode Picker when available */}
              {item.mediaType === 'series' && guideSeasons.length > 0 && (
                <div className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#49554F] dark:text-[#B5C2BB]">
                      Sélection rapide depuis le guide officiel des épisodes
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {guideSeasons.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedGuideSeason(s)}
                          className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums ${
                            selectedGuideSeason === s
                              ? 'bg-[#2D5A47] text-white'
                              : 'bg-[#F1F4F1] dark:bg-[#141A17] text-[#5B6660] dark:text-[#94A19A]'
                          }`}
                        >
                          S{s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-[#EEF2EF] dark:divide-[#242E29]">
                    {seriesGuide
                      .filter((ep) => ep.season === selectedGuideSeason)
                      .map((ep) => {
                        const existing = itemLogs.find(
                          (l) => l.seasonNumber === ep.season && l.episodeNumber === ep.number
                        );
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => {
                              setLogSeason(String(ep.season));
                              setLogEpisode(String(ep.number));
                              setLogTitle(ep.name);
                            }}
                            className="w-full py-2.5 px-2 text-left flex items-center justify-between gap-3 hover:bg-[#F4F7F5] dark:hover:bg-[#212B26] rounded-lg transition-colors"
                          >
                            <span className="text-xs text-[#18201C] dark:text-[#ECF0ED] truncate">
                              <span className="font-mono tabular-nums text-[#5B6660] dark:text-[#94A19A] mr-2">
                                S{String(ep.season).padStart(2, '0')}E{String(ep.number).padStart(2, '0')}
                              </span>
                              {ep.name}
                            </span>
                            {existing?.rating != null ? (
                              <span className="text-xs font-mono tabular-nums text-[#2D5A47] dark:text-[#7BB89D] shrink-0">
                                Noté {existing.rating}/10
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#6B7871] shrink-0">Choisir</span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Logged Ratings History */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#5B6660] dark:text-[#94A19A]">
                  Historique de vos notes ({itemLogs.length})
                </h3>

                {itemLogs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#6B7871] dark:text-[#889890]">
                    Aucune entrée enregistrée pour cet ouvrage pour le moment.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4E8E3] dark:divide-[#242E29] rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B]">
                    {itemLogs.map((log) => {
                      const unitParts: string[] = [];
                      if (log.seasonNumber != null) unitParts.push(`Saison ${log.seasonNumber}`);
                      if (log.episodeNumber != null) unitParts.push(`Ép. ${log.episodeNumber}`);
                      if (log.volumeNumber != null) unitParts.push(`Tome ${log.volumeNumber}`);
                      if (log.chapterNumber != null) unitParts.push(`Chap. ${log.chapterNumber}`);
                      if (log.pageNumber != null) unitParts.push(`Page ${log.pageNumber}`);
                      if (unitParts.length === 0) unitParts.push('Visionnage');

                      return (
                        <div key={log.id} className="p-4 flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                              <span className="font-semibold text-[#18201C] dark:text-[#ECF0ED]">
                                {unitParts.join(' · ')}
                              </span>
                              {log.unitTitle && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-sans text-[#33403A] dark:text-[#C8D4CE]">
                                    {log.unitTitle}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{log.trackedDate}</span>
                            </div>
                            {log.note && (
                              <p className="mt-1.5 text-sm text-[#39453F] dark:text-[#C2CEC8] leading-relaxed">
                                {log.note}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {log.rating != null && (
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-sm font-semibold text-[#2D5A47] dark:text-[#7BB89D]">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                {log.rating}/10
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(log.id)}
                              aria-label="Supprimer cette note"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#7A8780] hover:text-[#9E3B3B] dark:hover:text-[#E58A8A]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'recap' && (
            <div className="space-y-6">
              {/* Personal Recap Memory Card */}
              <div className="p-5 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED]">
                      Mon aide-mémoire sans spoiler (« Où j’en étais »)
                    </h3>
                    <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                      Notez les personnages clés, enjeux en cours ou le dernier événement vu avant une pause.
                    </p>
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={personalRecap}
                  onChange={(e) => setPersonalRecap(e.target.value)}
                  placeholder="Ex. Fin de la saison 1 : Mark découvre la vérité lors du gala. Personnages à retenir : Helly, Irving, Cobel…"
                  className="w-full p-3.5 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-sm leading-relaxed"
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-8">
                    <input
                      type="url"
                      value={customRecapUrl}
                      onChange={(e) => setCustomRecapUrl(e.target.value)}
                      placeholder="Épingler un lien récap favori (article, wiki, vidéo YouTube)…"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#D8E0DA] dark:border-[#2C3933] text-xs"
                    />
                  </div>
                  <div className="sm:col-span-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSaveItem()}
                      disabled={saving}
                      className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savedToast ? 'Mémorisé' : 'Sauvegarder la fiche'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Official Synopsis */}
              {(synopsis || item.synopsis) && (
                <div className="p-5 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-2">
                  <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED]">
                    Synopsis officiel
                  </h3>
                  <p className="text-sm text-[#3E4A44] dark:text-[#BDCAC3] leading-relaxed whitespace-pre-line">
                    {synopsis || item.synopsis}
                  </p>
                </div>
              )}

              {/* Spoiler-Safe Episode Summaries for TVMaze Series */}
              {item.mediaType === 'series' && (loadingGuide || seriesGuide.length > 0) && (
                <div className="p-5 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED]">
                        Résumés d’épisodes officiels
                      </h3>
                      <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                        Les épisodes au-delà de S{currentSeason}E{currentEpisode} sont masqués par défaut contre les spoilers.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {guideSeasons.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedGuideSeason(s)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums ${
                            selectedGuideSeason === s
                              ? 'bg-[#2D5A47] text-white'
                              : 'bg-[#F1F4F1] dark:bg-[#141A17] text-[#5B6660] dark:text-[#94A19A]'
                          }`}
                        >
                          Saison {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {loadingGuide ? (
                    <div className="py-6 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#2D5A47]" />
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {seriesGuide
                        .filter((ep) => ep.season === selectedGuideSeason)
                        .map((ep) => {
                          const isAhead =
                            ep.season > currentSeason ||
                            (ep.season === currentSeason && ep.number > currentEpisode);
                          const showSummary = !isAhead || revealedSpoilers[ep.id];

                          return (
                            <div
                              key={ep.id}
                              className="p-3.5 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#E4E8E3] dark:border-[#242E29]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-medium text-[#18201C] dark:text-[#ECF0ED]">
                                  <span className="font-mono tabular-nums text-[#5B6660] dark:text-[#94A19A] mr-2">
                                    S{String(ep.season).padStart(2, '0')}E{String(ep.number).padStart(2, '0')}
                                  </span>
                                  {ep.name}
                                </p>
                                {ep.airdate && (
                                  <span className="text-[11px] font-mono tabular-nums text-[#6B7871]">
                                    {ep.airdate}
                                  </span>
                                )}
                              </div>
                              {ep.summary ? (
                                showSummary ? (
                                  <p className="mt-1.5 text-xs text-[#49554F] dark:text-[#B5C2BB] leading-relaxed">
                                    {ep.summary}
                                  </p>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedSpoilers((prev) => ({ ...prev, [ep.id]: true }))
                                    }
                                    className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#2D5A47] dark:text-[#7BB89D] hover:underline"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Afficher le résumé (au-delà de ma progression)</span>
                                  </button>
                                )
                              ) : (
                                <p className="mt-1 text-xs text-[#7A8780]">Aucun résumé disponible.</p>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {/* Curated External Recap & Reference Sites */}
              <div className="space-y-3">
                <div>
                  <h3 className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED]">
                    Sites de référence & fiches récap externes
                  </h3>
                  <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                    Accédez directement aux analyses, résumés détaillés et guides spécialisés pour « {item.title} ».
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {recapLinks.map((site) => (
                    <a
                      key={`${site.name}-${site.url}`}
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-4 rounded-2xl bg-white dark:bg-[#1B2420] border border-[#E4E8E3] dark:border-[#26302B] hover:border-[#2D5A47] dark:hover:border-[#68A68B] transition-colors flex items-start justify-between gap-3 group"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#18201C] dark:text-[#ECF0ED] group-hover:text-[#2D5A47] dark:group-hover:text-[#7BB89D] transition-colors">
                          {site.name}
                        </p>
                        <p className="mt-1 text-xs text-[#5B6660] dark:text-[#94A19A] leading-relaxed">
                          {site.description}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#6B7871] group-hover:text-[#2D5A47] dark:group-hover:text-[#7BB89D] shrink-0 mt-0.5" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
