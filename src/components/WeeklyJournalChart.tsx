import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { MediaItem, MediaType, UnitLog } from '../types/media';

interface WeeklyJournalChartProps {
  logs: UnitLog[];
  items: MediaItem[];
  categoryFilter: 'all' | MediaType;
  searchQuery: string;
  darkMode: boolean;
}

type ChartMetric = 'total' | 'episodes' | 'chapters' | 'other';

interface DayBucket {
  date: string; // YYYY-MM-DD
  shortLabel: string; // e.g. "lun. 9"
  fullLabel: string; // e.g. "vendredi 13 nov."
  episodes: number;
  chapters: number;
  readingSessions: number;
  movies: number;
  total: number;
}

function formatLocalYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const WeeklyJournalChart: React.FC<WeeklyJournalChartProps> = ({
  logs,
  items,
  categoryFilter,
  searchQuery,
  darkMode,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(680);
  const [metric, setMetric] = useState<ChartMetric>('total');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextWidth = el.getBoundingClientRect().width;
      if (nextWidth > 0) {
        setWidth(Math.round(nextWidth));
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const weeklyData = useMemo<DayBucket[]>(() => {
    const itemMap = new Map(items.map((item) => [item.id, item]));
    const q = searchQuery.trim().toLowerCase();

    const shortFormatter = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'short',
      day: 'numeric',
    });
    const fullFormatter = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });

    const buckets: DayBucket[] = [];
    const bucketByDate = new Map<string, DayBucket>();
    const now = new Date();

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const ymd = formatLocalYMD(d);
      const bucket: DayBucket = {
        date: ymd,
        shortLabel: offset === 0 ? 'Auj.' : shortFormatter.format(d).replace('.', ''),
        fullLabel: fullFormatter.format(d),
        episodes: 0,
        chapters: 0,
        readingSessions: 0,
        movies: 0,
        total: 0,
      };
      buckets.push(bucket);
      bucketByDate.set(ymd, bucket);
    }

    for (const log of logs) {
      const target = bucketByDate.get(log.trackedDate);
      if (!target) continue;

      const parent = itemMap.get(log.mediaItemId);
      if (!parent) continue;
      if (categoryFilter !== 'all' && parent.mediaType !== categoryFilter) continue;
      if (q) {
        const hay = `${parent.title} ${log.unitTitle || ''} ${log.note || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      if (log.unitType === 'episode') {
        target.episodes += 1;
      } else if (log.unitType === 'chapter') {
        target.chapters += 1;
      } else if (log.unitType === 'reading_session') {
        target.readingSessions += 1;
      } else if (log.unitType === 'movie_watch') {
        target.movies += 1;
      } else if (log.chapterNumber != null) {
        target.chapters += 1;
      }

      target.total =
        target.episodes + target.chapters + target.readingSessions + target.movies;
    }

    return buckets;
  }, [logs, items, categoryFilter, searchQuery]);

  const weekSummary = useMemo(() => {
    const totalEpisodes = d3.sum(weeklyData, (d) => d.episodes);
    const totalChapters = d3.sum(weeklyData, (d) => d.chapters);
    const totalReadingSessions = d3.sum(weeklyData, (d) => d.readingSessions);
    const totalMovies = d3.sum(weeklyData, (d) => d.movies);
    const grandTotal = totalEpisodes + totalChapters + totalReadingSessions + totalMovies;
    return {
      totalEpisodes,
      totalChapters,
      totalReadingSessions,
      totalMovies,
      grandTotal,
    };
  }, [weeklyData]);

  const height = 228;
  const margin = { top: 18, right: 20, bottom: 34, left: 34 };

  const getValue = (d: DayBucket): number => {
    if (metric === 'episodes') return d.episodes;
    if (metric === 'chapters') return d.chapters;
    if (metric === 'other') return d.readingSessions + d.movies;
    return d.total;
  };

  const { xScale, yScale, yTicks, linePath, areaPath } = useMemo(() => {
    const x = d3
      .scalePoint<string>()
      .domain(weeklyData.map((d) => d.date))
      .range([margin.left, Math.max(margin.left + 80, width - margin.right)])
      .padding(0.18);

    const rawMax = d3.max(weeklyData, getValue) ?? 0;
    const domainMax = Math.max(4, Math.ceil(rawMax * 1.15));

    const y = d3
      .scaleLinear()
      .domain([0, domainMax])
      .range([height - margin.bottom, margin.top]);

    const rawTicks = y.ticks(Math.min(5, domainMax)).filter((t) => Number.isInteger(t));
    const ticks = rawTicks.length > 0 ? rawTicks : [0, domainMax];

    const lineGen = d3
      .line<DayBucket>()
      .x((d) => x(d.date) ?? margin.left)
      .y((d) => y(getValue(d)))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<DayBucket>()
      .x((d) => x(d.date) ?? margin.left)
      .y0(height - margin.bottom)
      .y1((d) => y(getValue(d)))
      .curve(d3.curveMonotoneX);

    return {
      xScale: x,
      yScale: y,
      yTicks: ticks,
      linePath: lineGen(weeklyData) || '',
      areaPath: areaGen(weeklyData) || '',
    };
  }, [weeklyData, width, metric]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const svgRect = e.currentTarget.getBoundingClientRect();
    const pointerX = e.clientX - svgRect.left;
    const closestIdx = d3.leastIndex(weeklyData, (d) =>
      Math.abs((xScale(d.date) ?? 0) - pointerX)
    );
    if (closestIdx !== undefined && closestIdx >= 0) {
      setActiveIndex(closestIdx);
    }
  };

  const inspectedBucket =
    activeIndex !== null && weeklyData[activeIndex]
      ? weeklyData[activeIndex]
      : weeklyData[weeklyData.length - 1];

  const strokeColor = darkMode ? '#7BB89D' : '#2D5A47';
  const gridColor = darkMode ? '#242F2A' : '#EAEEEC';
  const axisTextColor = darkMode ? '#8FA098' : '#65726B';
  const pointFill = darkMode ? '#181F1C' : '#FFFFFF';

  const inspectedOther = inspectedBucket
    ? inspectedBucket.readingSessions + inspectedBucket.movies
    : 0;

  return (
    <section
      aria-label="Rythme quotidien sur les 7 derniers jours"
      className="rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] p-5 sm:p-6 space-y-5"
    >
      {/* Top Header & Metric Segmented Selector */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#EEF2EF] dark:border-[#232D28]">
        <div>
          <h3 className="font-serif text-lg font-medium text-[#18201C] dark:text-[#ECF0ED]">
            Rythme des 7 derniers jours
          </h3>
          <p className="mt-1 text-xs text-[#5B6660] dark:text-[#94A19A] font-mono tabular-nums">
            <span>{weekSummary.grandTotal} au total cette semaine</span>
            <span aria-hidden="true"> · </span>
            <span>{weekSummary.totalEpisodes} ép.</span>
            <span aria-hidden="true"> · </span>
            <span>{weekSummary.totalChapters} chap.</span>
            <span aria-hidden="true"> · </span>
            <span>{weekSummary.totalReadingSessions} lect.</span>
            <span aria-hidden="true"> · </span>
            <span>
              {weekSummary.totalMovies} {weekSummary.totalMovies > 1 ? 'films' : 'film'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EEF2EF] dark:bg-[#131916] self-start overflow-x-auto max-w-full">
          {(
            [
              ['total', 'Total'],
              ['episodes', 'Épisodes'],
              ['chapters', 'Chapitres'],
              ['other', 'Lectures & Films'],
            ] as [ChartMetric, string][]
          ).map(([key, label]) => {
            const active = metric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#26332D] text-[#18201C] dark:text-[#ECF0ED] shadow-xs'
                    : 'text-[#5B6660] dark:text-[#94A19A] hover:text-[#18201C] dark:hover:text-[#ECF0ED]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Day Readout Bar */}
      {inspectedBucket && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#5B6660] dark:text-[#94A19A] capitalize">
            {activeIndex !== null
              ? inspectedBucket.fullLabel
              : `Aujourd’hui (${inspectedBucket.fullLabel})`}
          </span>
          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[#18201C] dark:text-[#ECF0ED]">
            <span className="font-semibold text-[#2D5A47] dark:text-[#7BB89D]">
              {getValue(inspectedBucket)}{' '}
              {metric === 'episodes'
                ? inspectedBucket.episodes > 1
                  ? 'épisodes'
                  : 'épisode'
                : metric === 'chapters'
                ? inspectedBucket.chapters > 1
                  ? 'chapitres'
                  : 'chapitre'
                : metric === 'other'
                ? inspectedOther > 1
                  ? 'lectures / films'
                  : 'lecture / film'
                : inspectedBucket.total > 1
                ? 'entrées'
                : 'entrée'}
            </span>
            {metric === 'total' && (
              <>
                <span aria-hidden="true" className="text-[#8B9891]">
                  ·
                </span>
                <span className="text-[#5B6660] dark:text-[#94A19A]">
                  {inspectedBucket.episodes} ép. / {inspectedBucket.chapters} chap. /{' '}
                  {inspectedBucket.readingSessions} lect. / {inspectedBucket.movies}{' '}
                  {inspectedBucket.movies > 1 ? 'films' : 'film'}
                </span>
              </>
            )}
            {metric === 'other' && (
              <>
                <span aria-hidden="true" className="text-[#8B9891]">
                  ·
                </span>
                <span className="text-[#5B6660] dark:text-[#94A19A]">
                  {inspectedBucket.readingSessions} lect. / {inspectedBucket.movies}{' '}
                  {inspectedBucket.movies > 1 ? 'films' : 'film'}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Responsive D3 Line Chart */}
      <div ref={containerRef} className="w-full">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full overflow-visible select-none touch-pan-y"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setActiveIndex(null)}
        >
          <defs>
            <linearGradient id="kirokuWeeklyArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={darkMode ? 0.26 : 0.18} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
            </linearGradient>
          </defs>

          {/* Horizontal Y Gridlines & Integer Labels */}
          {yTicks.map((tick) => {
            const yPos = yScale(tick);
            return (
              <g key={tick}>
                <line
                  x1={margin.left}
                  x2={width - margin.right}
                  y1={yPos}
                  y2={yPos}
                  stroke={gridColor}
                  strokeWidth={1}
                />
                <text
                  x={margin.left - 10}
                  y={yPos}
                  dy="0.32em"
                  textAnchor="end"
                  fill={axisTextColor}
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Soft Area Under Curve */}
          <path d={areaPath} fill="url(#kirokuWeeklyArea)" />

          {/* Active Hover Crosshair */}
          {activeIndex !== null && weeklyData[activeIndex] && (
            <line
              x1={xScale(weeklyData[activeIndex].date) ?? 0}
              x2={xScale(weeklyData[activeIndex].date) ?? 0}
              y1={margin.top}
              y2={height - margin.bottom}
              stroke={strokeColor}
              strokeOpacity={0.35}
              strokeDasharray="3 3"
              strokeWidth={1.25}
            />
          )}

          {/* Smooth D3 Line */}
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* X-Axis Labels & Data Points */}
          {weeklyData.map((d, idx) => {
            const cx = xScale(d.date) ?? 0;
            const cy = yScale(getValue(d));
            const isHovered = activeIndex === idx;

            return (
              <g
                key={d.date}
                className="cursor-pointer"
                onClick={() => setActiveIndex(idx)}
              >
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill={isHovered ? strokeColor : axisTextColor}
                  fontSize={11}
                  fontWeight={isHovered || idx === weeklyData.length - 1 ? 600 : 400}
                  fontFamily="var(--font-mono)"
                >
                  {d.shortLabel}
                </text>

                {isHovered && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={8}
                    fill={strokeColor}
                    fillOpacity={0.16}
                  />
                )}

                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5 : 3.75}
                  fill={isHovered ? strokeColor : pointFill}
                  stroke={strokeColor}
                  strokeWidth={2.25}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};
