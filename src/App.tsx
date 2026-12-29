/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Calendar,
  Compass,
  Download,
  ExternalLink,
  Library,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthScreen } from './components/AuthScreen';
import { AddMediaModal } from './components/AddMediaModal';
import { MediaDetailModal } from './components/MediaDetailModal';
import { CoverArt } from './components/CoverArt';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WeeklyJournalChart } from './components/WeeklyJournalChart';
import { useTheme } from './hooks/useTheme';
import type { ThemePreference } from './hooks/useTheme';
import type { MediaItem, MediaStatus, MediaType, UnitLog } from './types/media';
import {
  getRecapSitesForMedia,
  MEDIA_STATUS_LABELS,
  MEDIA_TYPE_LABELS,
  MEDIA_TYPE_PLURAL_LABELS,
  WORK_STATUS_LABELS,
} from './types/media';
import sereneShelfImg from './assets/images/serene_library_shelf_1794598773346.jpg';

type ActiveSection = 'current' | 'library' | 'journal' | 'recaps' | 'profile';

function formatProgressText(item: MediaItem): string {
  switch (item.mediaType) {
    case 'book':
      if (item.totalPages && item.totalPages > 0) {
        return `Page ${item.currentPage} / ${item.totalPages}`;
      }
      return `Page ${item.currentPage}`;
    case 'series': {
      const seasonInfo = item.seasonsBreakdown?.find(
        (s) => s.seasonNumber === item.currentSeason
      );
      if (seasonInfo && seasonInfo.episodeCount > 0) {
        return `S${item.currentSeason} · Ép. ${item.currentEpisode} / ${seasonInfo.episodeCount}`;
      }
      if (item.totalSeasons && item.totalSeasons > 1) {
        return `S${item.currentSeason}/${item.totalSeasons} · Ép. ${item.currentEpisode}`;
      }
      return `Saison ${item.currentSeason} · Ép. ${item.currentEpisode}`;
    }
    case 'manga':
      return `Tome ${item.currentVolume} · Chap. ${item.currentChapter}${
        item.totalChapters ? ` / ${item.totalChapters}` : ''
      }`;
    case 'movie':
      return item.status === 'completed'
        ? `Vu${item.completedAt ? ` le ${item.completedAt}` : ''}`
        : item.runtimeMinutes
        ? `${item.runtimeMinutes} min`
        : MEDIA_STATUS_LABELS[item.status];
  }
}

function getProgressPercent(item: MediaItem): number | null {
  if (item.status === 'completed') return 100;
  if (item.mediaType === 'book' && item.totalPages && item.totalPages > 0) {
    return Math.min(100, Math.round((item.currentPage / item.totalPages) * 100));
  }
  if (item.mediaType === 'series') {
    const seasonInfo = item.seasonsBreakdown?.find(
      (s) => s.seasonNumber === item.currentSeason
    );
    if (seasonInfo && seasonInfo.episodeCount > 0) {
      return Math.min(100, Math.round((item.currentEpisode / seasonInfo.episodeCount) * 100));
    }
  }
  if (item.mediaType === 'manga' && item.totalChapters && item.totalChapters > 0) {
    return Math.min(100, Math.round((item.currentChapter / item.totalChapters) * 100));
  }
  return null;
}

const PersonalTrackerWorkspace: React.FC = () => {
  const { user, loading: authLoading, logOut, apiFetch } = useAuth();

  const { preference: themePreference, systemDark, darkMode, setPreference: setThemePreference, toggleQuick: toggleThemeQuick } = useTheme();

  const [activeSection, setActiveSection] = useState<ActiveSection>('current');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MediaType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MediaStatus>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'rating' | 'year'>('recent');
  const [searchQuery, setSearchQuery] = useState('');

  const [items, setItems] = useState<MediaItem[]>([]);
  const [logs, setLogs] = useState<UnitLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [offlineCacheNotice, setOfflineCacheNotice] = useState<string | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [detailInitialTab, setDetailInitialTab] = useState<'progress' | 'ratings' | 'recap'>('progress');
  const [advancingId, setAdvancingId] = useState<number | null>(null);

  const snapshotKey = user ? `kiroku:snapshot:${user.uid}` : null;

  useEffect(() => {
    if (!snapshotKey || dataLoading) return;
    if (offlineCacheNotice) return;
    if (items.length === 0 && logs.length === 0) return;
    try {
      window.localStorage.setItem(
        snapshotKey,
        JSON.stringify({ savedAt: new Date().toISOString(), items, logs })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [snapshotKey, items, logs, dataLoading, offlineCacheNotice]);

  const loadWorkspace = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    setDataError(null);
    setOfflineCacheNotice(null);
    try {
      const data = await apiFetch<{ items: MediaItem[]; logs: UnitLog[] }>('/api/bootstrap');
      const nextItems = data.items || [];
      const nextLogs = data.logs || [];
      setItems(nextItems);
      setLogs(nextLogs);
      try {
        window.localStorage.setItem(
          `kiroku:snapshot:${user.uid}`,
          JSON.stringify({ savedAt: new Date().toISOString(), items: nextItems, logs: nextLogs })
        );
      } catch {
        // Ignore storage quota errors
      }
    } catch (err: any) {
      let restored = false;
      try {
        const raw = window.localStorage.getItem(`kiroku:snapshot:${user.uid}`);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            savedAt?: string;
            items?: MediaItem[];
            logs?: UnitLog[];
          };
          if (Array.isArray(parsed.items) && Array.isArray(parsed.logs)) {
            setItems(parsed.items);
            setLogs(parsed.logs);
            setOfflineCacheNotice(
              `Mode hors-ligne ou serveur indisponible — affichage de votre dernière sauvegarde locale${
                parsed.savedAt ? ` (${parsed.savedAt.slice(0, 10)})` : ''
              }.`
            );
            restored = true;
          }
        }
      } catch {
        // Fall through to normal error banner
      }
      if (!restored) {
        setDataError(err.message || 'Impossible de charger votre espace personnel.');
      }
    } finally {
      setDataLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    if (user) {
      loadWorkspace();
    } else {
      setItems([]);
      setLogs([]);
      setOfflineCacheNotice(null);
    }
  }, [user, loadWorkspace]);

  const handleLogOut = async () => {
    if (snapshotKey) {
      try {
        window.localStorage.removeItem(snapshotKey);
      } catch {
        // Ignore storage errors
      }
    }
    await logOut();
  };

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || null,
    [items, selectedItemId]
  );

  const filteredByCategoryAndSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.mediaType !== categoryFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.creator || ''} ${item.genres || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, searchQuery]);

  const inProgressItems = useMemo(
    () => filteredByCategoryAndSearch.filter((i) => i.status === 'in_progress'),
    [filteredByCategoryAndSearch]
  );

  const libraryItems = useMemo(() => {
    const list = filteredByCategoryAndSearch.filter(
      (i) => statusFilter === 'all' || i.status === statusFilter
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'fr');
      if (sortBy === 'rating') return (b.overallRating || 0) - (a.overallRating || 0);
      if (sortBy === 'year') return (b.releaseYear || 0) - (a.releaseYear || 0);
      return (b.lastActivityAt || b.updatedAt || '').localeCompare(
        a.lastActivityAt || a.updatedAt || ''
      );
    });
  }, [filteredByCategoryAndSearch, statusFilter, sortBy]);

  const stats = useMemo(() => {
    const activeCount = items.filter((i) => i.status === 'in_progress').length;
    const completedCount = items.filter((i) => i.status === 'completed').length;
    const ratedItems = items.filter((i) => i.overallRating != null);
    const avgRating =
      ratedItems.length > 0
        ? (
            ratedItems.reduce((sum, i) => sum + (i.overallRating || 0), 0) / ratedItems.length
          ).toFixed(1)
        : '—';
    return {
      activeCount,
      completedCount,
      logsCount: logs.length,
      avgRating,
    };
  }, [items, logs]);

  const logsGroupedByDate = useMemo(() => {
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const filteredLogs = logs.filter((l) => {
      const parent = itemMap.get(l.mediaItemId);
      if (!parent) return false;
      if (categoryFilter !== 'all' && parent.mediaType !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${parent.title} ${l.unitTitle || ''} ${l.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const groups = new Map<string, { date: string; entries: { log: UnitLog; parent: MediaItem }[] }>();
    for (const log of filteredLogs) {
      const parent = itemMap.get(log.mediaItemId);
      if (!parent) continue;
      const existing = groups.get(log.trackedDate) || { date: log.trackedDate, entries: [] };
      existing.entries.push({ log, parent });
      groups.set(log.trackedDate, existing);
    }
    return Array.from(groups.values());
  }, [logs, items, categoryFilter, searchQuery]);

  const handleQuickAdvance = async (item: MediaItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setAdvancingId(item.id);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    try {
      if (item.mediaType === 'series') {
        const curSeason = item.currentSeason || 1;
        const curEp = item.currentEpisode || 0;
        const seasonInfo = item.seasonsBreakdown?.find((s) => s.seasonNumber === curSeason);
        const nextSeasonInfo = item.seasonsBreakdown?.find(
          (s) => s.seasonNumber === curSeason + 1
        );

        let targetSeason = curSeason;
        let targetEp = curEp + 1;

        if (seasonInfo && seasonInfo.episodeCount > 0 && targetEp > seasonInfo.episodeCount) {
          if (nextSeasonInfo) {
            targetSeason = curSeason + 1;
            targetEp = 1;
          }
        }

        const res = await apiFetch<{ log: UnitLog; item: MediaItem | null }>('/api/logs', {
          method: 'POST',
          body: JSON.stringify({
            mediaItemId: item.id,
            unitType: 'episode',
            seasonNumber: targetSeason,
            episodeNumber: targetEp,
            trackedDate: today,
            syncProgress: true,
          }),
        });
        setLogs((prev) => [res.log, ...prev]);

        let updatedItem = res.item;
        const targetSeasonInfo = item.seasonsBreakdown?.find(
          (s) => s.seasonNumber === targetSeason
        );
        const hasFollowingSeason = item.seasonsBreakdown?.some(
          (s) => s.seasonNumber > targetSeason
        );

        if (
          targetSeasonInfo &&
          targetSeasonInfo.episodeCount > 0 &&
          targetEp >= targetSeasonInfo.episodeCount &&
          !hasFollowingSeason &&
          item.workStatus === 'ended'
        ) {
          const completedRes = await apiFetch<{ item: MediaItem }>(`/api/media/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'completed', completedAt: today }),
          });
          updatedItem = completedRes.item;
        }

        if (updatedItem) {
          setItems((prev) => prev.map((it) => (it.id === item.id ? updatedItem! : it)));
        }
        return;
      }

      if (item.mediaType === 'manga') {
        const nextChap = (item.currentChapter || 0) + 1;
        const res = await apiFetch<{ log: UnitLog; item: MediaItem | null }>('/api/logs', {
          method: 'POST',
          body: JSON.stringify({
            mediaItemId: item.id,
            unitType: 'chapter',
            volumeNumber: item.currentVolume || 1,
            chapterNumber: nextChap,
            trackedDate: today,
            syncProgress: true,
          }),
        });
        setLogs((prev) => [res.log, ...prev]);
        let updatedItem = res.item;
        if (item.totalChapters && nextChap >= item.totalChapters) {
          const completedRes = await apiFetch<{ item: MediaItem }>(`/api/media/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'completed', completedAt: today }),
          });
          updatedItem = completedRes.item;
        }
        if (updatedItem) {
          setItems((prev) => prev.map((it) => (it.id === item.id ? updatedItem! : it)));
        }
        return;
      }

      const updates: Record<string, unknown> = { lastActivityAt: today };
      if (item.mediaType === 'book') {
        const nextPage = (item.currentPage || 0) + 15;
        if (item.totalPages && nextPage >= item.totalPages) {
          updates.currentPage = item.totalPages;
          updates.status = 'completed';
          updates.completedAt = today;
        } else {
          updates.currentPage = nextPage;
        }
      } else if (item.mediaType === 'movie') {
        updates.status = 'completed';
        updates.completedAt = today;
      }

      const res = await apiFetch<{ item: MediaItem }>(`/api/media/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setItems((prev) => prev.map((it) => (it.id === item.id ? res.item : it)));
    } catch (err: any) {
      setDataError(err.message || 'Impossible de mettre à jour la progression.');
    } finally {
      setAdvancingId(null);
    }
  };

  const openItemDetail = (item: MediaItem, tab: 'progress' | 'ratings' | 'recap' = 'progress') => {
    setSelectedItemId(item.id);
    setDetailInitialTab(tab);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      items,
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kiroku-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F8F6] dark:bg-[#111614] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-[#2D5A47] dark:text-[#7BB89D] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8F6] dark:bg-[#111614] text-[#18201C] dark:text-[#ECF0ED] pb-24 md:pb-12 transition-colors">
      {/* Desktop Top Bar Contract (3 zones separated by gap-8) & Mobile Compact Header */}
      <header className="sticky top-0 z-30 bg-[#F7F8F6]/90 dark:bg-[#111614]/90 backdrop-blur-md border-b border-[#E4E8E3] dark:border-[#222B27]">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('current')}
            className="font-serif text-xl font-semibold tracking-tight text-[#18201C] dark:text-[#ECF0ED] whitespace-nowrap shrink-0"
          >
            Kiroku
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ['current', 'En cours'],
                ['library', 'Bibliothèque'],
                ['journal', 'Journal'],
                ['recaps', 'Fiches Récap'],
                ['profile', 'Espace'],
              ] as [ActiveSection, string][]
            ).map(([key, label]) => {
              const active = activeSection === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveSection(key)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#2D5A47] dark:border-[#7BB89D] text-[#18201C] dark:text-[#ECF0ED]'
                      : 'border-transparent text-[#5B6660] dark:text-[#94A19A] hover:text-[#18201C] dark:hover:text-[#ECF0ED]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="min-h-[40px] md:min-h-[42px] px-3.5 md:px-4 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-xs md:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter un ouvrage</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-8">
        {/* Calm Workspace Toolbar (Category Segmented Filter + Search + Theme + PWA) */}
        {activeSection !== 'profile' && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E8EDE9] dark:bg-[#1B2420] overflow-x-auto">
              {(
                [
                  ['all', 'Tous'],
                  ['book', 'Livres'],
                  ['series', 'Séries'],
                  ['movie', 'Films'],
                  ['manga', 'Mangas'],
                ] as ['all' | MediaType, string][]
              ).map(([type, label]) => {
                const active = categoryFilter === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCategoryFilter(type)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-[#2A3731] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                        : 'text-[#5B6660] dark:text-[#94A19A] hover:text-[#18201C] dark:hover:text-[#ECF0ED]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-[#6B7871] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer par titre, auteur…"
                  className="w-full min-h-[42px] pl-9 pr-3.5 rounded-xl bg-white dark:bg-[#181F1C] border border-[#DCE3DE] dark:border-[#26302B] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#2D5A47]"
                />
              </div>

              <button
                type="button"
                onClick={toggleThemeQuick}
                aria-label={darkMode ? 'Activer le thème clair' : 'Activer le thème sombre'}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#181F1C] border border-[#DCE3DE] dark:border-[#26302B] text-[#49554F] dark:text-[#B5C2BB] hover:bg-[#EDF1EE] dark:hover:bg-[#222C27] transition-colors shrink-0"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <div className="hidden sm:block">
                <PWAInstallButton compact />
              </div>
            </div>
          </div>
        )}

        {offlineCacheNotice && (
          <div
            role="status"
            className="rounded-2xl bg-[#FBF3E4] dark:bg-[#2F2617] border border-[#E6D1AE] dark:border-[#574527] px-4 py-3 text-sm text-[#6B4E1B] dark:text-[#EAD09E] flex items-center justify-between gap-4"
          >
            <span>{offlineCacheNotice}</span>
            <button
              type="button"
              onClick={loadWorkspace}
              className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-black/20 text-xs font-medium whitespace-nowrap"
            >
              Synchroniser
            </button>
          </div>
        )}

        {dataError && (
          <div className="rounded-2xl bg-[#FBEAEA] dark:bg-[#361E1E] border border-[#EBC6C6] dark:border-[#582E2E] px-4 py-3 text-sm text-[#8C2D2D] dark:text-[#F2A7A7] flex items-center justify-between gap-4">
            <span>{dataError}</span>
            <button
              type="button"
              onClick={loadWorkspace}
              className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-black/20 text-xs font-medium whitespace-nowrap"
            >
              Réessayer
            </button>
          </div>
        )}

        {dataLoading && items.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#5B6660] dark:text-[#94A19A]">
            <Loader2 className="w-6 h-6 animate-spin text-[#2D5A47] dark:text-[#7BB89D]" />
            <p className="text-sm">Ouverture de votre bibliothèque personnelle…</p>
          </div>
        ) : (
          <>
            {/* SECTION 1: EN COURS */}
            {activeSection === 'current' && (
              <div className="space-y-8">
                {/* Quiet Personal Overview Row */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B]">
                    <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">En cours actuellement</p>
                    <p className="mt-1 font-mono tabular-nums text-2xl font-semibold">
                      {stats.activeCount}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B]">
                    <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">Ouvrages terminés</p>
                    <p className="mt-1 font-mono tabular-nums text-2xl font-semibold">
                      {stats.completedCount}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B]">
                    <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">Entrées de suivi</p>
                    <p className="mt-1 font-mono tabular-nums text-2xl font-semibold">
                      {stats.logsCount}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B]">
                    <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">Moyenne personnelle</p>
                    <p className="mt-1 font-mono tabular-nums text-2xl font-semibold">
                      {stats.avgRating === '—' ? '—' : `${stats.avgRating}/10`}
                    </p>
                  </div>
                </div>

                {items.length === 0 ? (
                  /* Serene First-Time Sanctuary Empty State */
                  <div className="rounded-3xl overflow-hidden bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
                      <p className="text-xs font-medium text-[#2D5A47] dark:text-[#7BB89D]">
                        Bienvenue dans votre espace personnel
                      </p>
                      <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-medium leading-snug">
                        Commencez votre bibliothèque au calme.
                      </h2>
                      <p className="mt-3 text-sm text-[#5B6660] dark:text-[#94A19A] leading-relaxed">
                        Ajoutez le livre sur votre table de chevet, la série que vous regardez le soir, un film marquant ou votre manga du moment. La couverture officielle et les informations clés sont récupérées automatiquement.
                      </p>
                      <div className="mt-6 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => setIsAddOpen(true)}
                          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Rechercher mon premier ouvrage</span>
                        </button>
                      </div>
                    </div>
                    <div className="lg:col-span-6 min-h-[240px]">
                      <img
                        src={sereneShelfImg}
                        alt="Étagère en bois clair avec livres, films et mangas rangés paisiblement"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                ) : inProgressItems.length === 0 ? (
                  <div className="p-10 rounded-3xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] text-center space-y-3">
                    <h2 className="font-serif text-xl font-medium">
                      Aucun ouvrage en cours dans cette sélection
                    </h2>
                    <p className="text-sm text-[#5B6660] dark:text-[#94A19A]">
                      Consultez votre bibliothèque complète ou ajoutez une nouvelle lecture ou série.
                    </p>
                    <div className="pt-2 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveSection('library')}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-medium"
                      >
                        Voir toute la bibliothèque
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddOpen(true)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] text-white text-xs font-medium"
                      >
                        Ajouter un ouvrage
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-baseline justify-between">
                      <h2 className="font-serif text-2xl font-medium">Reprendre tranquillement</h2>
                      <span className="text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                        {inProgressItems.length} en cours
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {inProgressItems.map((item) => {
                        const pct = getProgressPercent(item);
                        const metaParts: string[] = [MEDIA_TYPE_LABELS[item.mediaType]];
                        if (item.creator) metaParts.push(item.creator);
                        if (item.workStatus) metaParts.push(WORK_STATUS_LABELS[item.workStatus]);
                        if (item.lastActivityAt) metaParts.push(item.lastActivityAt);

                        const quickLabel =
                          item.mediaType === 'series'
                            ? '+1 ép.'
                            : item.mediaType === 'manga'
                            ? '+1 chap.'
                            : item.mediaType === 'book'
                            ? '+15 p.'
                            : 'Marquer vu';

                        return (
                          <div
                            key={item.id}
                            onClick={() => openItemDetail(item, 'progress')}
                            className="group cursor-pointer p-4 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] hover:border-[#B9C9C0] dark:hover:border-[#394A41] transition-colors flex gap-4"
                          >
                            <CoverArt
                              coverUrl={item.coverUrl}
                              title={item.title}
                              creator={item.creator}
                              mediaType={item.mediaType}
                              className="w-24 h-36 rounded-xl shrink-0"
                            />

                            <div className="min-w-0 flex-1 flex flex-col justify-between">
                              <div>
                                <p className="text-xs text-[#5B6660] dark:text-[#94A19A] truncate">
                                  {metaParts.join(' · ')}
                                </p>
                                <h3 className="mt-1 font-serif text-lg font-medium leading-snug line-clamp-2">
                                  {item.title}
                                </h3>
                                <p className="mt-2 font-mono tabular-nums text-xs font-medium text-[#2D5A47] dark:text-[#7BB89D]">
                                  {formatProgressText(item)}
                                </p>

                                {pct != null && (
                                  <div className="mt-2 h-1.5 w-full rounded-full bg-[#E8EDE9] dark:bg-[#242E29] overflow-hidden">
                                    <div
                                      className="h-full bg-[#2D5A47] dark:bg-[#68A68B] rounded-full transition-opacity"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                )}
                              </div>

                              <div className="mt-3 pt-2.5 border-t border-[#EEF2EF] dark:border-[#222B27] flex items-center justify-between gap-2">
                                <div className="flex items-center gap-3 text-xs text-[#5B6660] dark:text-[#94A19A]">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openItemDetail(item, 'ratings');
                                    }}
                                    className="hover:text-[#18201C] dark:hover:text-[#ECF0ED] whitespace-nowrap"
                                  >
                                    Noter
                                  </button>
                                  <span aria-hidden="true">·</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openItemDetail(item, 'recap');
                                    }}
                                    className="hover:text-[#18201C] dark:hover:text-[#ECF0ED] whitespace-nowrap"
                                  >
                                    Récap
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  disabled={advancingId === item.id}
                                  onClick={(e) => handleQuickAdvance(item, e)}
                                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[#E9F0EC] dark:bg-[#22302A] hover:bg-[#2D5A47] hover:text-white dark:hover:bg-[#3B755D] text-[#2D5A47] dark:text-[#88C4A8] text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0"
                                >
                                  {advancingId === item.id ? '…' : quickLabel}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SECTION 2: BIBLIOTHÈQUE COMPLÈTE (Official Cover Shelf) */}
            {activeSection === 'library' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', 'Tous les statuts'],
                        ['in_progress', 'En cours'],
                        ['planned', 'À découvrir'],
                        ['completed', 'Terminés'],
                        ['paused', 'En pause'],
                        ['dropped', 'Abandonnés'],
                      ] as ['all' | MediaStatus, string][]
                    ).map(([st, label]) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          statusFilter === st
                            ? 'bg-[#2D5A47] text-white'
                            : 'bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] text-[#5B6660] dark:text-[#94A19A]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-xs text-[#5B6660] dark:text-[#94A19A]">Trier :</label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] text-xs font-medium"
                    >
                      <option value="recent">Activité récente</option>
                      <option value="rating">Meilleure note</option>
                      <option value="title">Titre (A–Z)</option>
                      <option value="year">Année de sortie</option>
                    </select>
                  </div>
                </div>

                {libraryItems.length === 0 ? (
                  <div className="py-16 text-center rounded-3xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] space-y-3">
                    <p className="text-sm text-[#5B6660] dark:text-[#94A19A]">
                      Aucun ouvrage ne correspond à ces filtres.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAddOpen(true)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] text-white text-xs font-medium"
                    >
                      Ajouter un ouvrage
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
                    {libraryItems.map((item) => {
                      const subParts: string[] = [MEDIA_TYPE_LABELS[item.mediaType]];
                      if (item.releaseYear) subParts.push(String(item.releaseYear));
                      if (item.overallRating != null) subParts.push(`${item.overallRating}/10`);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openItemDetail(item, 'progress')}
                          className="group text-left flex flex-col focus:outline-none"
                        >
                          <CoverArt
                            coverUrl={item.coverUrl}
                            title={item.title}
                            creator={item.creator}
                            mediaType={item.mediaType}
                            className="w-full aspect-[2/3] rounded-2xl border border-[#E4E8E3] dark:border-[#26302B] shadow-xs"
                          />
                          <h3 className="mt-2.5 font-serif text-sm font-medium leading-snug text-[#18201C] dark:text-[#ECF0ED] line-clamp-2 group-hover:text-[#2D5A47] dark:group-hover:text-[#7BB89D] transition-colors">
                            {item.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums truncate">
                            {subParts.join(' · ')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7871] dark:text-[#84938B] truncate">
                            {formatProgressText(item)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 3: JOURNAL DATÉ DES ÉPISODES, CHAPITRES & FILMS */}
            {activeSection === 'journal' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl font-medium">Journal de suivi & notes</h2>
                    <p className="text-sm text-[#5B6660] dark:text-[#94A19A] mt-1">
                      Retrouvez votre rythme de la semaine et la chronologie de chaque épisode, chapitre ou film suivi.
                    </p>
                  </div>
                </div>

                <WeeklyJournalChart
                  logs={logs}
                  items={items}
                  categoryFilter={categoryFilter}
                  searchQuery={searchQuery}
                  darkMode={darkMode}
                />

                {logsGroupedByDate.length === 0 ? (
                  <div className="p-10 rounded-3xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] text-center space-y-3">
                    <p className="text-sm text-[#5B6660] dark:text-[#94A19A]">
                      Votre journal est encore vierge. Ouvrez n’importe quel livre, film, série ou manga pour noter un épisode ou un chapitre avec sa date.
                    </p>
                    {items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openItemDetail(items[0], 'ratings')}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] text-white text-xs font-medium"
                      >
                        Noter un épisode ou chapitre
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-8">
                    {logsGroupedByDate.map((group) => (
                      <div key={group.date} className="space-y-3">
                        <h3 className="text-xs font-mono tabular-nums font-semibold text-[#5B6660] dark:text-[#94A19A]">
                          {group.date}
                        </h3>
                        <div className="rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] divide-y divide-[#EEF2EF] dark:divide-[#232D28]">
                          {group.entries.map(({ log, parent }) => {
                            const detailParts: string[] = [MEDIA_TYPE_LABELS[parent.mediaType]];
                            if (log.seasonNumber != null) detailParts.push(`Saison ${log.seasonNumber}`);
                            if (log.episodeNumber != null) detailParts.push(`Épisode ${log.episodeNumber}`);
                            if (log.volumeNumber != null) detailParts.push(`Tome ${log.volumeNumber}`);
                            if (log.chapterNumber != null) detailParts.push(`Chapitre ${log.chapterNumber}`);
                            if (log.pageNumber != null) detailParts.push(`Page ${log.pageNumber}`);
                            if (log.unitType === 'movie_watch') detailParts.push('Film visionné');

                            return (
                              <div
                                key={log.id}
                                onClick={() => openItemDetail(parent, 'ratings')}
                                className="p-4 flex items-center gap-4 hover:bg-[#F5F8F6] dark:hover:bg-[#1E2723] cursor-pointer transition-colors"
                              >
                                <CoverArt
                                  coverUrl={parent.coverUrl}
                                  title={parent.title}
                                  creator={parent.creator}
                                  mediaType={parent.mediaType}
                                  className="w-12 h-16 rounded-lg shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="font-serif text-base font-medium text-[#18201C] dark:text-[#ECF0ED] truncate">
                                    {parent.title}
                                  </p>
                                  <p className="text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                                    {detailParts.join(' · ')}
                                    {log.unitTitle ? ` · ${log.unitTitle}` : ''}
                                  </p>
                                  {log.note && (
                                    <p className="mt-1 text-xs text-[#3F4B45] dark:text-[#BDCAC3] line-clamp-2">
                                      {log.note}
                                    </p>
                                  )}
                                </div>

                                {log.rating != null && (
                                  <div className="shrink-0 inline-flex items-center gap-1 font-mono tabular-nums text-sm font-semibold text-[#2D5A47] dark:text-[#7BB89D]">
                                    <Star className="w-4 h-4 fill-current" />
                                    <span>{log.rating}/10</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 4: FICHES RÉCAP & ORIENTATION VERS LES SITES SPÉCIALISÉS */}
            {activeSection === 'recaps' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-2xl font-medium">
                    Fiches Récap & Sites de référence
                  </h2>
                  <p className="text-sm text-[#5B6660] dark:text-[#94A19A] mt-1 max-w-2xl">
                    Reprenez une série après plusieurs mois ou retrouvez l’intrigue d’un tome sans effort : consultez vos aides-mémoires personnels, les synopsis officiels et les sites spécialisés pré-remplis pour chaque œuvre.
                  </p>
                </div>

                {filteredByCategoryAndSearch.length === 0 ? (
                  <div className="p-10 rounded-3xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] text-center">
                    <p className="text-sm text-[#5B6660] dark:text-[#94A19A]">
                      Ajoutez des ouvrages à votre bibliothèque pour accéder à leurs fiches récap et raccourcis vers Babelio, SensCritique, BetaSeries, Letterboxd ou Nautiljon.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {filteredByCategoryAndSearch.map((item) => {
                      const sites = getRecapSitesForMedia(item).slice(0, 4);
                      return (
                        <div
                          key={item.id}
                          className="p-5 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] flex flex-col justify-between gap-4"
                        >
                          <div className="flex items-start gap-4">
                            <CoverArt
                              coverUrl={item.coverUrl}
                              title={item.title}
                              creator={item.creator}
                              mediaType={item.mediaType}
                              className="w-20 h-28 rounded-xl shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
                                {MEDIA_TYPE_LABELS[item.mediaType]} · {formatProgressText(item)}
                              </p>
                              <h3 className="mt-1 font-serif text-lg font-medium text-[#18201C] dark:text-[#ECF0ED] truncate">
                                {item.title}
                              </h3>

                              {item.personalRecap ? (
                                <p className="mt-2 text-xs text-[#2E3B35] dark:text-[#C8D5CE] line-clamp-3 leading-relaxed">
                                  {item.personalRecap}
                                </p>
                              ) : item.synopsis ? (
                                <p className="mt-2 text-xs text-[#5B6660] dark:text-[#94A19A] line-clamp-3 leading-relaxed">
                                  {item.synopsis}
                                </p>
                              ) : (
                                <p className="mt-2 text-xs text-[#7A8780]">
                                  Aucun aide-mémoire personnel rédigé pour l’instant.
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-[#EEF2EF] dark:border-[#232D28] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                              {sites.map((s) => (
                                <a
                                  key={s.name}
                                  href={s.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#2D5A47] dark:text-[#7BB89D] hover:underline whitespace-nowrap"
                                >
                                  <span>{s.name}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => openItemDetail(item, 'recap')}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EEF2EF] dark:bg-[#232E29] text-xs font-medium text-[#18201C] dark:text-[#ECF0ED] hover:bg-[#E1E8E3] dark:hover:bg-[#2B3832] transition-colors whitespace-nowrap"
                            >
                              Ouvrir la fiche récap
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 5: ESPACE PERSONNEL (PWA, Thème, Sauvegarde, Compte) */}
            {activeSection === 'profile' && (
              <div className="max-w-2xl space-y-6">
                <div>
                  <h2 className="font-serif text-2xl font-medium">Mon espace personnel</h2>
                  <p className="text-sm text-[#5B6660] dark:text-[#94A19A] mt-1">
                    Vos données sont privées, rattachées uniquement à votre identifiant sécurisé et stockées sur votre base PostgreSQL personnelle.
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] space-y-5">
                  <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#EEF2EF] dark:border-[#242E29]">
                    <div>
                      <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">Compte connecté</p>
                      <p className="mt-0.5 text-sm font-semibold">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogOut}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F2F5F3] dark:hover:bg-[#222C27]"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Se déconnecter</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    {(['book', 'series', 'movie', 'manga'] as MediaType[]).map((t) => {
                      const count = items.filter((i) => i.mediaType === t).length;
                      return (
                        <div
                          key={t}
                          className="p-3.5 rounded-xl bg-[#F7F8F6] dark:bg-[#141A17] border border-[#E4E8E3] dark:border-[#242E29]"
                        >
                          <p className="font-mono tabular-nums text-lg font-semibold">{count}</p>
                          <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                            {MEDIA_TYPE_PLURAL_LABELS[t]}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-4 border-t border-[#EEF2EF] dark:border-[#242E29] flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">Apparence visuelle</p>
                      <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                        Suivez les préférences système ou figez le thème clair ou sombre.
                      </p>
                    </div>
                    <div
                      role="group"
                      aria-label="Préférence de thème"
                      className="flex items-center gap-1 p-1 rounded-xl bg-[#E8EDE9] dark:bg-[#131916]"
                    >
                      {(
                        [
                          ['system', `Système (${systemDark ? 'sombre' : 'clair'})`, Monitor],
                          ['light', 'Clair', Sun],
                          ['dark', 'Sombre', Moon],
                        ] as [ThemePreference, string, React.ElementType][]
                      ).map(([pref, label, Icon]) => {
                        const active = themePreference === pref;
                        return (
                          <button
                            key={pref}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setThemePreference(pref)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-white dark:bg-[#2A3731] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                                : 'text-[#5B6660] dark:text-[#94A19A] hover:text-[#18201C] dark:hover:text-[#ECF0ED]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#EEF2EF] dark:border-[#242E29] flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">Application mobile & ordinateur (PWA)</p>
                      <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                        Installez Kiroku en plein écran sur votre téléphone ou bureau.
                      </p>
                    </div>
                    <PWAInstallButton />
                  </div>

                  <div className="pt-4 border-t border-[#EEF2EF] dark:border-[#242E29] flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">Archive personnelle</p>
                      <p className="text-xs text-[#5B6660] dark:text-[#94A19A]">
                        Exportez l’intégralité de vos ouvrages, dates et notes au format JSON.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D8E0DA] dark:border-[#2C3933] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F2F5F3] dark:hover:bg-[#222C27]"
                    >
                      <Download className="w-4 h-4" />
                      <span>Exporter en JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Ergonomic Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navigation mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/92 dark:bg-[#161D1A]/92 backdrop-blur-md border-t border-[#E4E8E3] dark:border-[#242E29] grid grid-cols-5 items-center px-1"
      >
        {(
          [
            ['current', 'En cours', BookMarked],
            ['library', 'Collection', Library],
            ['journal', 'Journal', Calendar],
            ['recaps', 'Récap', Compass],
            ['profile', 'Espace', UserIcon],
          ] as [ActiveSection, string, React.ElementType][]
        ).map(([key, label, Icon]) => {
          const active = activeSection === key;
          return (
            <button
              key={key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveSection(key)}
              className={`min-h-[44px] flex flex-col items-center justify-center transition-colors ${
                active
                  ? 'text-[#2D5A47] dark:text-[#7BB89D]'
                  : 'text-[#6B7871] dark:text-[#8E9C95]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <AddMediaModal
        isOpen={isAddOpen}
        initialType={categoryFilter === 'all' ? 'book' : categoryFilter}
        onClose={() => setIsAddOpen(false)}
        onCreated={(created) => {
          setItems((prev) => [created, ...prev]);
        }}
      />

      <MediaDetailModal
        item={selectedItem}
        logs={logs}
        initialTab={detailInitialTab}
        onClose={() => setSelectedItemId(null)}
        onUpdated={(updated) => {
          setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
        }}
        onDeleted={(deletedId) => {
          setItems((prev) => prev.filter((it) => it.id !== deletedId));
          setLogs((prev) => prev.filter((l) => l.mediaItemId !== deletedId));
        }}
        onLogCreated={(newLog, updatedParent) => {
          setLogs((prev) => [newLog, ...prev]);
          if (updatedParent) {
            setItems((prev) => prev.map((it) => (it.id === updatedParent.id ? updatedParent : it)));
          }
        }}
        onLogDeleted={(logId) => {
          setLogs((prev) => prev.filter((l) => l.id !== logId));
        }}
      />

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <PersonalTrackerWorkspace />
    </AuthProvider>
  );
}
