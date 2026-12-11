import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Pencil,
  Share2,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { Player, SportPreset, Tournament } from '../types';
import {
  calculateStandings,
  calculateTeamDualRating,
  formatPlayedMatchesAsText,
  formatStandingsAsText,
  formatTournamentPlayersAsText,
  getTournamentPlayerRows,
  getTournamentTeamsRegularPlayersMap,
} from '../domain/standings';
import { buildShareFileName, formatShortDate } from '../domain/presets';
import type { SharePayload } from './ShareModal';

interface ArchiveViewProps {
  tournaments: Tournament[];
  players: Player[];
  presets: SportPreset[];
  onOpenInManager: (tournamentId: string) => void;
  onRenameTournament?: (tournamentId: string, newTitle: string) => void;
  onRequestDeleteTournament: (tournament: Tournament) => void;
  onRequestMoveTournament?: (tournament: Tournament) => void;
  onOpenShare: (payload: SharePayload) => void;
}

function formatRating(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  tournaments,
  players,
  presets,
  onOpenInManager,
  onRenameTournament,
  onRequestDeleteTournament,
  onRequestMoveTournament,
  onOpenShare,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'active'>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [copiedTable, setCopiedTable] = useState(false);
  const [copiedMatches, setCopiedMatches] = useState(false);
  const [copiedPlayers, setCopiedPlayers] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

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

  const sortedTournaments = useMemo(() => {
    return [...tournaments]
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (sportFilter !== 'all' && t.sportName !== sportFilter) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [tournaments, statusFilter, sportFilter]);

  const selectedTournament = useMemo(
    () =>
      selectedId
        ? tournaments.find((t) => t.id === selectedId) ?? null
        : null,
    [tournaments, selectedId]
  );

  // Detail View
  if (selectedTournament) {
    const standings = calculateStandings(selectedTournament);
    const teamMap = new Map(selectedTournament.teams.map((t) => [t.id, t.name]));
    const dbNameById = new Map(players.map((p) => [p.id, p.name]));
    const allMatches = selectedTournament.rounds.flatMap((r) => r.matches);
    const playedMatches = allMatches.filter(
      (m) => m.homeScore !== null && m.awayScore !== null
    );
    const playerStatsInTournament = getTournamentPlayerRows(
      selectedTournament,
      players
    );
    const teamRegularPlayersMap = getTournamentTeamsRegularPlayersMap(
      selectedTournament,
      players
    );

    const uniquePlayerIds = new Set<string>();
    for (const tm of selectedTournament.teams) {
      for (const m of tm.members) {
        uniquePlayerIds.add(m.playerId);
      }
    }

    const tieLabel =
      selectedTournament.tiebreaker === 'diff_first'
        ? 'Очки → Різниця → Особисті → Забиті'
        : 'Очки → Особисті → Різниця → Забиті';

    const handleCopyStandings = async () => {
      try {
        await navigator.clipboard.writeText(
          formatStandingsAsText(selectedTournament, standings, players)
        );
        setCopiedTable(true);
        setTimeout(() => setCopiedTable(false), 2000);
      } catch {
        // ignore clipboard restrictions
      }
    };

    const handleShareStandings = () => {
      const dateLabel = formatShortDate(selectedTournament.createdAt);
      onOpenShare({
        kind: 'standings',
        title: `Турнірна таблиця · ${selectedTournament.title}`,
        subtitle: `${selectedTournament.sportName} · ${dateLabel}`,
        dateLabel,
        rows: standings,
        teamPlayersMap: teamRegularPlayersMap,
        textSummary: formatStandingsAsText(
          selectedTournament,
          standings,
          players
        ),
        fileName: buildShareFileName(
          'Турнірна таблиця',
          dateLabel,
          selectedTournament.title
        ),
      });
    };

    const handleCopyMatches = async () => {
      if (playedMatches.length === 0) return;
      try {
        await navigator.clipboard.writeText(
          formatPlayedMatchesAsText(selectedTournament, playedMatches)
        );
        setCopiedMatches(true);
        setTimeout(() => setCopiedMatches(false), 2000);
      } catch {
        // ignore clipboard restrictions
      }
    };

    const handleShareMatches = () => {
      if (playedMatches.length === 0) return;
      const dateLabel = formatShortDate(selectedTournament.createdAt);
      onOpenShare({
        kind: 'matches',
        title: `Зіграні матчі · ${selectedTournament.title}`,
        subtitle: `${selectedTournament.sportName} · ${dateLabel} · ${playedMatches.length} матч.`,
        dateLabel,
        rows: playedMatches.map((m) => ({
          id: m.id,
          matchNumber: m.matchNumber,
          roundNumber: m.roundNumber,
          homeName: teamMap.get(m.homeTeamId) ?? 'Команда 1',
          awayName: teamMap.get(m.awayTeamId) ?? 'Команда 2',
          homeScore: m.homeScore!,
          awayScore: m.awayScore!,
        })),
        textSummary: formatPlayedMatchesAsText(selectedTournament, playedMatches),
        fileName: buildShareFileName(
          'Зіграні матчі',
          dateLabel,
          selectedTournament.title
        ),
      });
    };

    const handleCopyPlayers = async () => {
      if (playerStatsInTournament.length === 0) return;
      try {
        await navigator.clipboard.writeText(
          formatTournamentPlayersAsText(
            selectedTournament,
            playerStatsInTournament
          )
        );
        setCopiedPlayers(true);
        setTimeout(() => setCopiedPlayers(false), 2000);
      } catch {
        // ignore clipboard restrictions
      }
    };

    const handleSharePlayers = () => {
      if (playerStatsInTournament.length === 0) return;
      const dateLabel = formatShortDate(selectedTournament.createdAt);
      onOpenShare({
        kind: 'tournamentPlayers',
        title: `Результати гравців · ${selectedTournament.title}`,
        subtitle: `${selectedTournament.sportName} · ${dateLabel} · ${playerStatsInTournament.length} гравц.`,
        dateLabel,
        rows: playerStatsInTournament,
        textSummary: formatTournamentPlayersAsText(
          selectedTournament,
          playerStatsInTournament
        ),
        fileName: buildShareFileName(
          'Результати гравців',
          dateLabel,
          selectedTournament.title
        ),
      });
    };

    return (
      <div className="space-y-6">
        {/* Top Back & Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>До списку турнірів</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onRequestMoveTournament && (
              <button
                type="button"
                onClick={() => onRequestMoveTournament(selectedTournament)}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowRightLeft className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Перенести</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenInManager(selectedTournament.id)}
              className="min-h-[42px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Відкрити в управлінні</span>
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteTournament(selectedTournament)}
              aria-label={`Видалити турнір ${selectedTournament.title}`}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-red-600 hover:border-red-300 dark:hover:border-red-900 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Overview Header */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{selectedTournament.sportName}</span>
            <span aria-hidden="true">·</span>
            <span>{formatShortDate(selectedTournament.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {selectedTournament.status === 'completed'
                ? 'Завершено'
                : 'Триває'}
            </span>
          </div>
          {editingTitle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = titleDraft.trim();
                if (clean && onRenameTournament) {
                  onRenameTournament(selectedTournament.id, clean);
                }
                setEditingTitle(false);
              }}
              className="flex items-center gap-2 max-w-lg"
            >
              <input
                type="text"
                autoFocus
                aria-label="Назва турніру в архіві"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setEditingTitle(false);
                    setTitleDraft(selectedTournament.title);
                  }
                }}
                className="flex-1 min-h-[42px] rounded-xl border border-blue-500 bg-white dark:bg-slate-950 px-3 font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                aria-label="Зберегти назву турніру"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingTitle(false);
                  setTitleDraft(selectedTournament.title);
                }}
                aria-label="Скасувати перейменування"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white truncate">
                {selectedTournament.title}
              </h1>
              {onRenameTournament && (
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(selectedTournament.title);
                    setEditingTitle(true);
                  }}
                  aria-label="Перейменувати турнір"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Очки: {selectedTournament.winPoints} / {selectedTournament.drawPoints} /{' '}
            {selectedTournament.lossPoints} · Рівність: {tieLabel}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Команд
              </div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {selectedTournament.teams.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Турів
              </div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {selectedTournament.rounds.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Зіграно матчів
              </div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {playedMatches.length}/{allMatches.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Гравців у заявці
              </div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {uniquePlayerIds.size}
              </div>
            </div>
          </div>
        </section>

        {/* Standings + All Matches Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Standings Table */}
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Підсумкова таблиця
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyStandings}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  {copiedTable ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Скопійовано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Текстом</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleShareStandings}
                  className="min-h-[36px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Картинкою</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-950/40">
                    <th className="py-2.5 pl-3 sm:pl-4 pr-1 sm:pr-2 w-6 sm:w-8">#</th>
                    <th className="py-2.5 pr-1.5 sm:pr-2">Команда</th>
                    <th className="py-2.5 px-1 sm:px-1.5 text-center">І</th>
                    <th className="py-2.5 px-1 sm:px-1.5 text-center">В</th>
                    <th className="py-2.5 px-1 sm:px-1.5 text-center">Н</th>
                    <th className="py-2.5 px-1 sm:px-1.5 text-center">П</th>
                    <th className="py-2.5 px-1 sm:px-1.5 text-center">З-П</th>
                    <th className="py-2.5 px-1 sm:px-1.5 text-center">Різн.</th>
                    <th className="py-2.5 pl-1 sm:pl-1.5 pr-3 sm:pr-4 text-right">О</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                  {standings.map((row) => {
                    const teamObj = selectedTournament.teams.find(
                      (tm) => tm.id === row.teamId
                    );
                    const dual = teamObj
                      ? calculateTeamDualRating(
                          teamObj,
                          tournaments,
                          players,
                          selectedTournament.profileId
                        )
                      : null;
                    return (
                      <tr
                        key={row.teamId}
                        className={
                          row.rank === 1 && row.played > 0
                            ? 'bg-blue-50/40 dark:bg-blue-950/20'
                            : ''
                        }
                      >
                        <td className="py-2.5 pl-3 sm:pl-4 pr-1 sm:pr-2 font-mono-nums font-bold text-slate-500 dark:text-slate-400">
                          {row.rank}
                        </td>
                        <td className="py-2.5 pr-1.5 sm:pr-2 min-w-[118px] sm:min-w-[180px] max-w-[270px]">
                          <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 leading-snug font-semibold text-slate-900 dark:text-slate-100">
                            <span className="text-[13px] sm:text-sm">{row.teamName}</span>
                            {dual && (
                              <span
                                title="Рейтинг команди (усі турніри) / Рейтинг за складом"
                                className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono-nums whitespace-nowrap"
                              >
                                ({formatRating(dual.teamHistoryRating)} /{' '}
                                {formatRating(dual.rosterPlayersRating)})
                              </span>
                            )}
                          </div>
                          {(teamRegularPlayersMap[row.teamId]?.length ?? 0) > 0 && (
                            <div className="mt-0.5 text-[11px] sm:text-xs font-normal leading-snug text-slate-600 dark:text-slate-300">
                              {teamRegularPlayersMap[row.teamId].join(', ')}
                            </div>
                          )}
                        </td>
                      <td className="py-2.5 px-1 sm:px-1.5 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                        {row.played}
                      </td>
                      <td className="py-2.5 px-1 sm:px-1.5 text-center font-mono-nums text-emerald-600 dark:text-emerald-400 font-medium">
                        {row.wins}
                      </td>
                      <td className="py-2.5 px-1 sm:px-1.5 text-center font-mono-nums text-slate-500 dark:text-slate-400">
                        {row.draws}
                      </td>
                      <td className="py-2.5 px-1 sm:px-1.5 text-center font-mono-nums text-rose-600 dark:text-rose-400">
                        {row.losses}
                      </td>
                      <td className="py-2.5 px-1 sm:px-1.5 text-center font-mono-nums text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.goalsFor}-{row.goalsAgainst}
                      </td>
                      <td className="py-2.5 px-1 sm:px-1.5 text-center font-mono-nums text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td className="py-2.5 pl-1 sm:pl-1.5 pr-3 sm:pr-4 text-right font-mono-nums font-bold text-blue-600 dark:text-blue-400 text-sm sm:text-base">
                        {row.points}
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* All Matches by Round */}
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Матчі турніру ({allMatches.length})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={playedMatches.length === 0}
                  onClick={handleCopyMatches}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  {copiedMatches ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Скопійовано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Текстом</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={playedMatches.length === 0}
                  onClick={handleShareMatches}
                  className="min-h-[36px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Картинкою</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {selectedTournament.rounds.map((round) => (
                <div key={round.roundNumber} className="p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    Тур {round.roundNumber}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                    {round.matches.map((m) => {
                      const homeName = teamMap.get(m.homeTeamId) ?? 'Команда 1';
                      const awayName = teamMap.get(m.awayTeamId) ?? 'Команда 2';
                      const played = m.homeScore !== null && m.awayScore !== null;
                      const homeWon = played && m.homeScore! > m.awayScore!;
                      const awayWon = played && m.awayScore! > m.homeScore!;
                      return (
                        <div
                          key={m.id}
                          className="px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm bg-white dark:bg-slate-900"
                        >
                          <span className="font-mono-nums text-[11px] text-slate-400 w-7 shrink-0">
                            #{m.matchNumber}
                          </span>
                          <span
                            className={`min-w-0 flex-1 text-right truncate ${
                              homeWon
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {homeName}
                          </span>
                          <span className="font-mono-nums font-bold px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shrink-0 whitespace-nowrap">
                            {played ? `${m.homeScore} : ${m.awayScore}` : '– : –'}
                          </span>
                          <span
                            className={`min-w-0 flex-1 text-left truncate ${
                              awayWon
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {awayName}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Team Rosters & Dual Ratings */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Склади команд у цьому турнірі
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {selectedTournament.teams.map((team) => {
              const standingRow = standings.find((r) => r.teamId === team.id);
              const dual = calculateTeamDualRating(
                team,
                tournaments,
                players,
                selectedTournament.profileId
              );
              return (
                <div
                  key={team.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {standingRow ? `${standingRow.rank}. ` : ''}
                        {team.name}
                      </div>
                      <div className="text-[11px] font-mono-nums text-slate-500 dark:text-slate-400">
                        У турнірі: {standingRow?.points ?? 0} очк. ·{' '}
                        {standingRow?.wins ?? 0}/{standingRow?.draws ?? 0}/
                        {standingRow?.losses ?? 0}
                      </div>
                    </div>
                    <div className="text-right text-[11px] font-mono-nums">
                      <div className="text-slate-600 dark:text-slate-300">
                        Рейт. команди:{' '}
                        <strong className="text-blue-600 dark:text-blue-400">
                          {formatRating(dual.teamHistoryRating)}
                        </strong>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        Склад:{' '}
                        <strong>{formatRating(dual.rosterPlayersRating)}</strong>
                      </div>
                    </div>
                  </div>

                  {team.members.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Гравці не були привʼязані до цієї команди.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-200/60 dark:divide-slate-800 border-t border-slate-200/80 dark:border-slate-800 pt-1">
                      {team.members.map((m) => {
                        const displayName =
                          dbNameById.get(m.playerId) ?? m.playerName;
                        const rangeLabel =
                          m.toMatchNumber === null
                            ? `з #${m.fromMatchNumber} до кінця`
                            : `#${m.fromMatchNumber} – #${m.toMatchNumber}`;
                        return (
                          <li
                            key={m.playerId}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {displayName}
                            </span>
                            <span className="font-mono-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {rangeLabel}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Per-Tournament Player Statistics */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Статистика гравців у цьому турнірі
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={playerStatsInTournament.length === 0}
                onClick={handleCopyPlayers}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {copiedPlayers ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Скопійовано</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Текстом</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={playerStatsInTournament.length === 0}
                onClick={handleSharePlayers}
                className="min-h-[36px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Картинкою</span>
              </button>
            </div>
          </div>

          {playerStatsInTournament.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Немає зіграних матчів із привʼязаними гравцями.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-950/40">
                    <th className="py-3 pl-4 pr-2 w-8">#</th>
                    <th className="py-3 pr-3">Гравець</th>
                    <th className="py-3 px-2">Команда</th>
                    <th className="py-3 px-2 text-center">Рейтинг</th>
                    <th className="py-3 px-2 text-center">І</th>
                    <th className="py-3 px-2 text-center">В/Н/П</th>
                    <th className="py-3 px-2 text-center">З-П</th>
                    <th className="py-3 px-2 text-center">Різн.</th>
                    <th className="py-3 px-2 text-center">О</th>
                    <th className="py-3 pl-2 pr-4 text-right">% Пер.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {playerStatsInTournament.map((row, idx) => (
                    <tr key={row.playerId}>
                      <td className="py-3 pl-4 pr-2 font-mono-nums font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.playerName}
                      </td>
                      <td className="py-3 px-2 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.teamsLabel}
                      </td>
                      <td
                        className={`py-3 px-2 text-center font-mono-nums font-bold ${
                          row.rating > 0
                            ? 'text-blue-600 dark:text-blue-400'
                            : row.rating < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatRating(row.rating)}
                      </td>
                      <td className="py-3 px-2 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                        {row.played}
                      </td>
                      <td className="py-3 px-2 text-center font-mono-nums whitespace-nowrap">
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
                      <td className="py-3 px-2 text-center font-mono-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.goalsFor}-{row.goalsAgainst}
                      </td>
                      <td className="py-3 px-2 text-center font-mono-nums text-xs text-slate-600 dark:text-slate-300">
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td className="py-3 px-2 text-center font-mono-nums font-semibold text-slate-900 dark:text-slate-100">
                        {row.points}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                        {row.winRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  // List View of All Tournaments
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Архів турнірів
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Усі зіграні та активні турніри. Натисніть на турнір, щоб переглянути таблицю, матчі, склади та статистику гравців.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 sm:w-80">
            {(
              [
                { id: 'all', label: 'Усі' },
                { id: 'completed', label: 'Завершені' },
                { id: 'active', label: 'Тривають' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Фільтр архіву за видом спорту"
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
        </div>
      </section>

      {sortedTournaments.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <Trophy className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
            За обраними фільтрами турнірів не знайдено.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedTournaments.map((t) => {
            const standings = calculateStandings(t);
            const leader = standings[0];
            const allMatches = t.rounds.flatMap((r) => r.matches);
            const playedCount = allMatches.filter(
              (m) => m.homeScore !== null && m.awayScore !== null
            ).length;
            const playersCount = new Set(
              t.teams.flatMap((tm) => tm.members.map((m) => m.playerId))
            ).size;

            return (
              <article
                key={t.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500/60 dark:hover:border-blue-500/60 transition-colors overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className="p-5 text-left flex-1 flex flex-col justify-between gap-4 group"
                >
                  <div className="space-y-1.5 w-full">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>
                          {t.sportName} · {formatShortDate(t.createdAt)}
                        </span>
                      </span>
                      <span
                        className={`font-semibold ${
                          t.status === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {t.status === 'completed' ? 'Завершено' : 'Триває'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                        {t.title}
                      </h2>
                      <ChevronRight className="h-5 w-5 text-slate-400 group-hover:text-blue-600 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>

                  <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="font-mono-nums">
                      {t.teams.length} ком. · {playedCount}/{allMatches.length}{' '}
                      матч. · {playersCount} гравц.
                    </div>
                    {leader && leader.played > 0 && (
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {t.status === 'completed' ? '1 місце:' : 'Лідер:'}{' '}
                        <span className="text-blue-600 dark:text-blue-400">
                          {leader.teamName} ({leader.points})
                        </span>
                      </div>
                    )}
                  </div>
                </button>
                {onRequestMoveTournament && (
                  <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => onRequestMoveTournament(t)}
                      className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      <span>Перенести в інший профіль</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
