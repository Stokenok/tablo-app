import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Check, Copy, Share2, X } from 'lucide-react';
import type {
  CumulativeTeamStat,
  PermanentTeam,
  Player,
  SportPreset,
  StatsPeriodFilter,
  Tournament,
} from '../types';
import {
  calculateCumulativePlayerStats,
  calculateCumulativeTeamStats,
  calculateTeamDualRating,
  formatCumulativeStatsAsText,
} from '../domain/standings';
import { buildShareFileName, formatShortDate } from '../domain/presets';
import type { SharePayload } from './ShareModal';

interface StatsViewProps {
  tournaments: Tournament[];
  players: Player[];
  permanentTeams?: PermanentTeam[];
  presets: SportPreset[];
  onOpenShare: (payload: SharePayload) => void;
}

type PlayerSortKey = 'rating' | 'points' | 'winRate' | 'played' | 'diff';

const PERIOD_OPTIONS: Array<{ value: StatsPeriodFilter; label: string }> = [
  { value: 'all', label: 'За весь час' },
  { value: '7d', label: 'Останні 7 днів' },
  { value: '30d', label: 'Останні 30 днів' },
  { value: '90d', label: 'Останні 90 днів' },
  { value: 'year', label: 'За рік' },
];

const SORT_OPTIONS: Array<{ value: PlayerSortKey; label: string }> = [
  { value: 'rating', label: 'За рейтингом' },
  { value: 'points', label: 'За очками' },
  { value: 'winRate', label: 'За % перемог' },
  { value: 'played', label: 'За кількістю ігор' },
  { value: 'diff', label: 'За різницею' },
];

const FORM_LABEL: Record<'W' | 'D' | 'L', string> = {
  W: 'В',
  D: 'Н',
  L: 'П',
};

const FORM_CLASS: Record<'W' | 'D' | 'L', string> = {
  W: 'text-emerald-600 dark:text-emerald-400',
  D: 'text-slate-500 dark:text-slate-400',
  L: 'text-rose-600 dark:text-rose-400',
};

function formatRating(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

export const StatsView: React.FC<StatsViewProps> = ({
  tournaments,
  players,
  permanentTeams = [],
  presets,
  onOpenShare,
}) => {
  const [activeTab, setActiveTab] = useState<'players' | 'teams'>('players');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<StatsPeriodFilter>('all');
  const [playerSort, setPlayerSort] = useState<PlayerSortKey>('rating');
  const [copied, setCopied] = useState(false);
  const [selectedTeamStat, setSelectedTeamStat] =
    useState<CumulativeTeamStat | null>(null);

  const topScrollRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const isSyncingScrollRef = useRef(false);
  const [scrollMeta, setScrollMeta] = useState({
    hasOverflow: false,
    contentWidth: 0,
  });

  const availableSports = useMemo(() => {
    const names = new Set<string>();
    for (const p of presets) {
      if (p.name !== 'Свій варіант') names.add(p.name);
    }
    for (const t of tournaments) {
      names.add(t.sportName);
    }
    return Array.from(names);
  }, [presets, tournaments]);

  const playerStats = useMemo(() => {
    const base = calculateCumulativePlayerStats(
      tournaments,
      players,
      sportFilter,
      periodFilter
    );
    return [...base].sort((a, b) => {
      if (playerSort === 'points') {
        if (b.points !== a.points) return b.points - a.points;
      } else if (playerSort === 'winRate') {
        if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      } else if (playerSort === 'played') {
        if (b.played !== a.played) return b.played - a.played;
      } else if (playerSort === 'diff') {
        if (b.diff !== a.diff) return b.diff - a.diff;
      }
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.playerName.localeCompare(b.playerName, 'uk');
    });
  }, [tournaments, players, sportFilter, periodFilter, playerSort]);

  const teamStats = useMemo(
    () =>
      calculateCumulativeTeamStats(
        tournaments,
        sportFilter,
        periodFilter,
        new Date(),
        permanentTeams
      ),
    [tournaments, sportFilter, periodFilter, permanentTeams]
  );

  const sportLabel = sportFilter === 'all' ? 'Усі види спорту' : sportFilter;
  const periodLabel =
    PERIOD_OPTIONS.find((p) => p.value === periodFilter)?.label ?? 'За весь час';

  const currentRows = activeTab === 'players' ? playerStats : teamStats;

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;

    const measure = () => {
      const hasOverflow = el.scrollWidth > el.clientWidth + 2;
      setScrollMeta({
        hasOverflow,
        contentWidth: el.scrollWidth,
      });
    };

    measure();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeTab, currentRows.length, sportFilter, periodFilter, playerSort]);

  const handleTopScroll = () => {
    if (isSyncingScrollRef.current) return;
    if (!topScrollRef.current || !tableScrollRef.current) return;
    isSyncingScrollRef.current = true;
    tableScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  const handleTableScroll = () => {
    if (isSyncingScrollRef.current) return;
    if (!topScrollRef.current || !tableScrollRef.current) return;
    isSyncingScrollRef.current = true;
    topScrollRef.current.scrollLeft = tableScrollRef.current.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  const handleCopyText = async () => {
    const text = formatCumulativeStatsAsText(
      activeTab,
      currentRows,
      sportLabel,
      periodLabel
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareImage = () => {
    const todayStr = formatShortDate(new Date().toISOString());
    const kindName =
      activeTab === 'players'
        ? 'Рейтинг та статистика гравців'
        : 'Загальна статистика команд';
    onOpenShare({
      kind: 'stats',
      mode: activeTab,
      title: kindName,
      subtitle: `${sportLabel} · ${periodLabel}`,
      dateLabel: todayStr,
      rows: currentRows,
      textSummary: formatCumulativeStatsAsText(
        activeTab,
        currentRows,
        sportLabel,
        periodLabel
      ),
      fileName: buildShareFileName(
        kindName,
        todayStr,
        sportFilter === 'all' ? undefined : sportFilter
      ),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Загальна статистика
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Рейтинг і розширена статистика за всіма зіграними матчами з урахуванням точної участі гравців.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyText}
              disabled={currentRows.length === 0}
              className="flex-1 sm:flex-none min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Скопійовано</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Скопіювати текстом</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShareImage}
              disabled={currentRows.length === 0}
              className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
            >
              <Share2 className="h-4 w-4" />
              <span>Поділитися картинкою</span>
            </button>
          </div>
        </div>

        {/* Segmented Tabs & Filter Selects */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 lg:w-64">
            <button
              type="button"
              onClick={() => setActiveTab('players')}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'players'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Гравці
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('teams')}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'teams'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Команди
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Фільтр за видом спорту"
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="all">Усі види спорту</option>
              {availableSports.map((sport) => (
                <option key={sport} value={sport}>
                  {sport}
                </option>
              ))}
            </select>

            <select
              aria-label="Фільтр за періодом"
              value={periodFilter}
              onChange={(e) =>
                setPeriodFilter(e.target.value as StatsPeriodFilter)
              }
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {activeTab === 'players' && (
              <select
                aria-label="Сортування гравців"
                value={playerSort}
                onChange={(e) =>
                  setPlayerSort(e.target.value as PlayerSortKey)
                }
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {activeTab === 'players' && (
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Рейтинг будується навколо <span className="font-semibold text-slate-700 dark:text-slate-300">0</span>: перемога (+25), нічия (+5), поразка (−18), активність (+2 за гру), а також бонус або штраф за % перемог відносно 50% та середню різницю мʼячів/очок.
          </p>
        )}
      </section>

      {/* Stats Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {currentRows.length === 0 ? (
          <div className="p-10 text-center">
            <BarChart3 className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
              За обраними фільтрами ще немає зіграних матчів.
            </p>
          </div>
        ) : (
          <>
            {/* Synchronized top horizontal scrollbar when table overflows horizontally */}
            {scrollMeta.hasOverflow && (
              <div
                ref={topScrollRef}
                onScroll={handleTopScroll}
                aria-label="Горизонтальна прокрутка таблиці"
                className="overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60"
              >
                <div
                  style={{ width: `${scrollMeta.contentWidth}px`, height: '10px' }}
                />
              </div>
            )}

            {activeTab === 'players' ? (
              <div
                ref={tableScrollRef}
                onScroll={handleTableScroll}
                className="overflow-x-auto"
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950">
                      <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-950 py-3 pl-3 sm:pl-4 pr-2 w-8">
                        #
                      </th>
                      <th className="sticky left-8 z-20 bg-slate-50 dark:bg-slate-950 py-3 pr-3 border-r border-slate-200/80 dark:border-slate-800/80">
                        Гравець
                      </th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Рейтинг</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Т</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">І</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">В/Н/П</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">З-П (Сер.)</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Різн.</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">О (О/г)</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">% Пер.</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Макс. серія</th>
                      <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Форма</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                    {playerStats.map((row, idx) => (
                      <tr
                        key={row.playerId}
                        className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 py-3.5 pl-3 sm:pl-4 pr-2 w-8 font-mono-nums font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="sticky left-8 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 py-3.5 pr-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap border-r border-slate-100 dark:border-slate-800/80 max-w-[160px] sm:max-w-none truncate">
                          <span>{row.playerName}</span>
                          {!row.isActive && (
                            <span className="ml-2 text-[11px] font-normal text-slate-400">
                              (прихований)
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3.5 px-2 text-center font-mono-nums font-bold whitespace-nowrap ${
                            row.rating > 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : row.rating < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {formatRating(row.rating)}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.tournamentsCount}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.played}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums whitespace-nowrap">
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {row.wins}
                          </span>
                          <span className="text-slate-400">/</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {row.draws}
                          </span>
                          <span className="text-slate-400">/</span>
                          <span className="text-rose-600 dark:text-rose-400">
                            {row.losses}
                          </span>
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.goalsFor}-{row.goalsAgainst}{' '}
                          <span className="text-slate-400">
                            ({row.avgGoalsFor}-{row.avgGoalsAgainst})
                          </span>
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.diff > 0 ? `+${row.diff}` : row.diff}{' '}
                          <span className="text-slate-400">
                            ({row.avgDiff > 0 ? `+${row.avgDiff}` : row.avgDiff})
                          </span>
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.points}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            ({row.pointsPerGame})
                          </span>
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.winRate}%
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.bestStreak}
                        </td>
                        <td className="py-3.5 pl-2 pr-4 text-right font-mono-nums text-xs font-bold tracking-wider whitespace-nowrap">
                          {row.recentForm.length === 0 ? (
                            <span className="text-slate-400">–</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 justify-end">
                              {row.recentForm.map((res, rIdx) => (
                                <span key={rIdx} className={FORM_CLASS[res]}>
                                  {FORM_LABEL[res]}
                                </span>
                              ))}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div
                ref={tableScrollRef}
                onScroll={handleTableScroll}
                className="overflow-x-auto"
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950">
                      <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-950 py-3 pl-3 sm:pl-4 pr-2 w-8">
                        #
                      </th>
                      <th className="sticky left-8 z-20 bg-slate-50 dark:bg-slate-950 py-3 pr-3 border-r border-slate-200/80 dark:border-slate-800/80">
                        Команда
                      </th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Рейтинг</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Турнірів</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Ігор</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">В</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Н</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">П</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Різн.</th>
                      <th className="py-3 px-2 text-center whitespace-nowrap">Очки</th>
                      <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">% Пер.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                    {teamStats.map((row, idx) => (
                      <tr
                        key={row.teamKey}
                        className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 py-3.5 pl-3 sm:pl-4 pr-2 w-8 font-mono-nums font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="sticky left-8 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 py-3.5 pr-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap border-r border-slate-100 dark:border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => setSelectedTeamStat(row)}
                            className="text-left hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition-colors"
                          >
                            {row.teamName}
                          </button>
                        </td>
                        <td
                          className={`py-3.5 px-2 text-center font-mono-nums font-bold whitespace-nowrap ${
                            row.rating > 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : row.rating < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {formatRating(row.rating)}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.tournamentsCount}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.played}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-emerald-600 dark:text-emerald-400 font-medium">
                          {row.wins}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-500 dark:text-slate-400">
                          {row.draws}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-rose-600 dark:text-rose-400">
                          {row.losses}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.diff > 0 ? `+${row.diff}` : row.diff}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono-nums font-bold text-blue-600 dark:text-blue-400">
                          {row.points}
                        </td>
                        <td className="py-3.5 pl-2 pr-4 text-right font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.winRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      {/* Team Dual Rating Modal when clicking a team in Stats */}
      {selectedTeamStat && (() => {
        const permId = selectedTeamStat.teamKey.startsWith('perm:')
          ? selectedTeamStat.teamKey.slice(5)
          : undefined;
        // Find most recent team snapshot with members for current roster rating
        let latestMembers: Tournament['teams'][number]['members'] = [];
        const sortedTours = [...tournaments].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        for (const t of sortedTours) {
          const match = t.teams.find((tm) =>
            permId
              ? tm.permanentTeamId === permId
              : tm.name.trim().toLowerCase() ===
                selectedTeamStat.teamName.trim().toLowerCase()
          );
          if (match) {
            latestMembers = match.members;
            break;
          }
        }
        const dual = calculateTeamDualRating(
          {
            name: selectedTeamStat.teamName,
            permanentTeamId: permId,
            members: latestMembers,
          },
          tournaments,
          players
        );
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-rating-modal-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="team-rating-modal-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Команда «{selectedTeamStat.teamName}»
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedTeamStat(null)}
                  aria-label="Закрити деталі команди"
                  className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    За всіма турнірами
                  </div>
                  <div className="mt-1 font-display text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatRating(dual.teamHistoryRating)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono-nums text-slate-500">
                    {dual.teamPlayed} ігор · {dual.teamWins}/{dual.teamDraws}/{dual.teamLosses}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    За останнім складом
                  </div>
                  <div className="mt-1 font-display text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatRating(dual.rosterPlayersRating)}
                  </div>
                  <div className="mt-1 text-[11px] font-mono-nums text-slate-500">
                    {dual.ratedPlayersCount > 0
                      ? `Середній по ${dual.ratedPlayersCount}/${dual.totalRosterCount} гравц.`
                      : `Гравців у складі: ${dual.totalRosterCount}`}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedTeamStat(null)}
                  className="min-h-[42px] px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold"
                >
                  Закрити
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

