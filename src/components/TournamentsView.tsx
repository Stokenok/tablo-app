import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  History,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { Match, Player, Tournament } from '../types';
import {
  calculateStandings,
  calculateTeamDualRating,
  formatPlayedMatchesAsText,
  formatStandingsAsText,
  formatTournamentPlayersAsText,
  getTournamentPlayerRows,
  getTournamentTeamsRegularPlayersMap,
  type TeamDualRating,
} from '../domain/standings';
import { buildShareFileName, formatShortDate } from '../domain/presets';
import type { SharePayload } from './ShareModal';

interface TournamentsViewProps {
  tournaments: Tournament[];
  players: Player[];
  activeTournamentId: string | null;
  onSelectTournament: (id: string) => void;
  onOpenCreate: () => void;
  onRepeatLast: () => void;
  onOpenRoster: (teamId?: string) => void;
  onOpenAddTeam?: () => void;
  onRenameTournament?: (tournamentId: string, newTitle: string) => void;
  onAddRound: (tournamentId: string) => void;
  onRequestDeleteLastRound: (tournamentId: string) => void;
  onRequestDeleteMatch: (tournamentId: string, match: Match) => void;
  onUpdateMatchScore: (
    tournamentId: string,
    matchId: string,
    homeScore: number | null,
    awayScore: number | null
  ) => void;
  onToggleTournamentStatus: (tournamentId: string) => void;
  onRequestDeleteTournament: (tournament: Tournament) => void;
  onRequestMoveTournament?: (tournament: Tournament) => void;
  onOpenShare: (payload: SharePayload) => void;
  onOpenArchive?: () => void;
}

interface ScoreDraft {
  home: string;
  away: string;
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  tournaments,
  players,
  activeTournamentId,
  onSelectTournament,
  onOpenCreate,
  onRepeatLast,
  onOpenRoster,
  onOpenAddTeam,
  onRenameTournament,
  onAddRound,
  onRequestDeleteLastRound,
  onRequestDeleteMatch,
  onUpdateMatchScore,
  onToggleTournamentStatus,
  onRequestDeleteTournament,
  onRequestMoveTournament,
  onOpenShare,
  onOpenArchive,
}) => {
  const activeTournament = useMemo(
    () =>
      tournaments.find((t) => t.id === activeTournamentId) ??
      tournaments[0] ??
      null,
    [tournaments, activeTournamentId]
  );

  const [selectedRoundNum, setSelectedRoundNum] = useState<number>(1);
  const [mobileSection, setMobileSection] = useState<'all' | 'table'>('all');
  const [showHistory, setShowHistory] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedMatchesText, setCopiedMatchesText] = useState(false);
  const [copiedPlayersText, setCopiedPlayersText] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  // Match score lock/edit state
  const [editingMatchIds, setEditingMatchIds] = useState<Record<string, boolean>>({});
  const [draftScores, setDraftScores] = useState<Record<string, ScoreDraft>>({});

  useEffect(() => {
    if (!activeTournament) return;
    const latestRound =
      activeTournament.rounds[activeTournament.rounds.length - 1]?.roundNumber ??
      1;
    setSelectedRoundNum(latestRound);
    setEditingMatchIds({});
    setDraftScores({});
    setEditingTitle(false);
    setTitleDraft(activeTournament.title);
  }, [activeTournament?.id]);

  useEffect(() => {
    if (!activeTournament) return;
    const latestRound =
      activeTournament.rounds[activeTournament.rounds.length - 1]?.roundNumber ??
      1;
    setSelectedRoundNum(latestRound);
  }, [activeTournament?.rounds.length]);

  const standings = useMemo(
    () => (activeTournament ? calculateStandings(activeTournament) : []),
    [activeTournament]
  );

  const currentRound = useMemo(() => {
    if (!activeTournament) return null;
    return (
      activeTournament.rounds.find(
        (r) => r.roundNumber === selectedRoundNum
      ) ??
      activeTournament.rounds[activeTournament.rounds.length - 1] ??
      null
    );
  }, [activeTournament, selectedRoundNum]);

  const teamMap = useMemo(() => {
    if (!activeTournament) return new Map<string, string>();
    return new Map(activeTournament.teams.map((t) => [t.id, t.name]));
  }, [activeTournament]);

  const teamDualRatingsMap = useMemo(() => {
    const map = new Map<string, TeamDualRating>();
    if (!activeTournament) return map;
    for (const tm of activeTournament.teams) {
      map.set(
        tm.id,
        calculateTeamDualRating(
          tm,
          tournaments,
          players,
          activeTournament.profileId
        )
      );
    }
    return map;
  }, [activeTournament, tournaments, players]);

  const playedMatches = useMemo(() => {
    if (!activeTournament) return [];
    return activeTournament.rounds
      .flatMap((r) => r.matches)
      .filter((m) => m.homeScore !== null && m.awayScore !== null);
  }, [activeTournament]);

  const tournamentPlayerRows = useMemo(() => {
    if (!activeTournament) return [];
    return getTournamentPlayerRows(activeTournament, players);
  }, [activeTournament, players]);

  const teamRegularPlayersMap = useMemo(() => {
    if (!activeTournament) return {};
    return getTournamentTeamsRegularPlayersMap(activeTournament, players);
  }, [activeTournament, players]);

  const getDraft = (match: Match): ScoreDraft => {
    const existing = draftScores[match.id];
    if (existing) return existing;
    return {
      home: match.homeScore !== null ? String(match.homeScore) : '',
      away: match.awayScore !== null ? String(match.awayScore) : '',
    };
  };

  const adjustDraftScore = (
    match: Match,
    side: 'home' | 'away',
    delta: number
  ) => {
    const cur = getDraft(match);
    const curHome = cur.home === '' ? 0 : Math.max(0, parseInt(cur.home, 10) || 0);
    const curAway = cur.away === '' ? 0 : Math.max(0, parseInt(cur.away, 10) || 0);
    if (side === 'home') {
      const nextHome = Math.max(0, curHome + delta);
      setDraftScores((prev) => ({
        ...prev,
        [match.id]: {
          home: String(nextHome),
          away: cur.away === '' ? '0' : cur.away,
        },
      }));
    } else {
      const nextAway = Math.max(0, curAway + delta);
      setDraftScores((prev) => ({
        ...prev,
        [match.id]: {
          home: cur.home === '' ? '0' : cur.home,
          away: String(nextAway),
        },
      }));
    }
  };

  const handleDraftInput = (
    match: Match,
    side: 'home' | 'away',
    raw: string
  ) => {
    const cur = getDraft(match);
    const sanitized =
      raw.trim() === '' ? '' : String(Math.max(0, parseInt(raw, 10) || 0));
    setDraftScores((prev) => ({
      ...prev,
      [match.id]: {
        home: side === 'home' ? sanitized : cur.home,
        away: side === 'away' ? sanitized : cur.away,
      },
    }));
  };

  const handleCommitMatchScore = (match: Match) => {
    if (!activeTournament) return;
    const cur = getDraft(match);
    if (cur.home === '' && cur.away === '') return;
    const homeVal = cur.home === '' ? 0 : Math.max(0, parseInt(cur.home, 10) || 0);
    const awayVal = cur.away === '' ? 0 : Math.max(0, parseInt(cur.away, 10) || 0);

    onUpdateMatchScore(activeTournament.id, match.id, homeVal, awayVal);
    setEditingMatchIds((prev) => {
      const next = { ...prev };
      delete next[match.id];
      return next;
    });
    setDraftScores((prev) => {
      const next = { ...prev };
      delete next[match.id];
      return next;
    });
  };

  const handleStartEditMatch = (match: Match) => {
    setDraftScores((prev) => ({
      ...prev,
      [match.id]: {
        home: match.homeScore !== null ? String(match.homeScore) : '',
        away: match.awayScore !== null ? String(match.awayScore) : '',
      },
    }));
    setEditingMatchIds((prev) => ({ ...prev, [match.id]: true }));
  };

  const handleCancelEditMatch = (match: Match) => {
    setEditingMatchIds((prev) => {
      const next = { ...prev };
      delete next[match.id];
      return next;
    });
    setDraftScores((prev) => {
      const next = { ...prev };
      delete next[match.id];
      return next;
    });
  };

  const handleResetMatchScore = (match: Match) => {
    if (!activeTournament) return;
    onUpdateMatchScore(activeTournament.id, match.id, null, null);
    setEditingMatchIds((prev) => {
      const next = { ...prev };
      delete next[match.id];
      return next;
    });
    setDraftScores((prev) => {
      const next = { ...prev };
      delete next[match.id];
      return next;
    });
  };

  const handleCopyStandingsText = async () => {
    if (!activeTournament) return;
    const txt = formatStandingsAsText(activeTournament, standings, players);
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleOpenStandingsShare = () => {
    if (!activeTournament) return;
    const dateLabel = formatShortDate(activeTournament.createdAt);
    const tieLabel =
      activeTournament.tiebreaker === 'diff_first'
        ? 'Різниця → Особисті'
        : 'Особисті → Різниця';
    onOpenShare({
      kind: 'standings',
      title: `Турнірна таблиця · ${activeTournament.title}`,
      subtitle: `${activeTournament.sportName} · ${dateLabel} · ${tieLabel}`,
      dateLabel,
      rows: standings,
      teamPlayersMap: teamRegularPlayersMap,
      textSummary: formatStandingsAsText(activeTournament, standings, players),
      fileName: buildShareFileName(
        'Турнірна таблиця',
        dateLabel,
        activeTournament.title
      ),
    });
  };

  const handleCopyPlayedMatchesText = async () => {
    if (!activeTournament || playedMatches.length === 0) return;
    const txt = formatPlayedMatchesAsText(activeTournament, playedMatches);
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedMatchesText(true);
      setTimeout(() => setCopiedMatchesText(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleOpenPlayedMatchesShare = () => {
    if (!activeTournament || playedMatches.length === 0) return;
    const dateLabel = formatShortDate(activeTournament.createdAt);
    onOpenShare({
      kind: 'matches',
      title: `Зіграні матчі · ${activeTournament.title}`,
      subtitle: `${activeTournament.sportName} · ${dateLabel} · ${playedMatches.length} матч.`,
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
      textSummary: formatPlayedMatchesAsText(activeTournament, playedMatches),
      fileName: buildShareFileName(
        'Зіграні матчі',
        dateLabel,
        activeTournament.title
      ),
    });
  };

  const handleCopyPlayersText = async () => {
    if (!activeTournament || tournamentPlayerRows.length === 0) return;
    const txt = formatTournamentPlayersAsText(activeTournament, tournamentPlayerRows);
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedPlayersText(true);
      setTimeout(() => setCopiedPlayersText(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleOpenPlayersShare = () => {
    if (!activeTournament || tournamentPlayerRows.length === 0) return;
    const dateLabel = formatShortDate(activeTournament.createdAt);
    onOpenShare({
      kind: 'tournamentPlayers',
      title: `Результати гравців · ${activeTournament.title}`,
      subtitle: `${activeTournament.sportName} · ${dateLabel} · ${tournamentPlayerRows.length} гравц.`,
      dateLabel,
      rows: tournamentPlayerRows,
      textSummary: formatTournamentPlayersAsText(
        activeTournament,
        tournamentPlayerRows
      ),
      fileName: buildShareFileName(
        'Результати гравців',
        dateLabel,
        activeTournament.title
      ),
    });
  };

  if (!activeTournament) {
    return (
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center max-w-xl mx-auto mt-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
          <Trophy className="h-7 w-7" />
        </div>
        <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Немає активного турніру
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Створіть перший турнір за 10 секунд — оберіть вид спорту та команди, а розклад сформується автоматично.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenCreate}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors"
          >
            + Новий турнір
          </button>
        </div>
      </section>
    );
  }

  const totalMatches = activeTournament.rounds.reduce(
    (sum, r) => sum + r.matches.length,
    0
  );
  const completedMatches = activeTournament.rounds
    .flatMap((r) => r.matches)
    .filter((m) => m.homeScore !== null && m.awayScore !== null).length;

  return (
    <div className="space-y-6">
      {/* Tournament Header & Utility Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{activeTournament.sportName}</span>
              <span aria-hidden="true">·</span>
              <span>{formatShortDate(activeTournament.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeTournament.status === 'active'
                  ? 'Триває'
                  : 'Завершено'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">
                Зіграно {completedMatches}/{totalMatches}
              </span>
            </div>
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = titleDraft.trim();
                  if (clean && onRenameTournament) {
                    onRenameTournament(activeTournament.id, clean);
                  }
                  setEditingTitle(false);
                }}
                className="mt-1.5 flex items-center gap-2 max-w-lg"
              >
                <input
                  type="text"
                  autoFocus
                  aria-label="Назва активного турніру"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setEditingTitle(false);
                      setTitleDraft(activeTournament.title);
                    }
                  }}
                  placeholder="Введіть назву турніру"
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
                    setTitleDraft(activeTournament.title);
                  }}
                  aria-label="Скасувати перейменування турніру"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="mt-1 flex items-center gap-2 min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {activeTournament.title}
                </h1>
                {onRenameTournament && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(activeTournament.title);
                      setEditingTitle(true);
                    }}
                    aria-label="Перейменувати турнір"
                    title="Перейменувати турнір"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Очки: {activeTournament.winPoints} / {activeTournament.drawPoints} / {activeTournament.lossPoints} ·{' '}
              {activeTournament.tiebreaker === 'diff_first'
                ? 'Рівність: Очки → Різниця → Особисті → Забиті'
                : 'Рівність: Очки → Особисті → Різниця → Забиті'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenRoster()}
              className="min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Users className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Склади</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleTournamentStatus(activeTournament.id)}
              className="min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {activeTournament.status === 'active'
                  ? 'Завершити'
                  : 'Відновити'}
              </span>
            </button>
            {onRequestMoveTournament && (
              <button
                type="button"
                onClick={() => onRequestMoveTournament(activeTournament)}
                className="min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowRightLeft className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Перенести</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-expanded={showHistory}
              className={`min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                showHistory
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <History className="h-4 w-4 shrink-0" />
              <span>Історія ({tournaments.length})</span>
            </button>
          </div>
        </div>

        {/* Collapsible History Drawer */}
        {showHistory && (
          <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Усі турніри
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenArchive && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowHistory(false);
                      onOpenArchive();
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Повний архів
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRepeatLast}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Повторити останній</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCreate}
                  className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white whitespace-nowrap"
                >
                  + Новий турнір
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tournaments.map((t) => {
                const isSelected = t.id === activeTournament.id;
                return (
                  <div
                    key={t.id}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTournament(t.id);
                        setShowHistory(false);
                      }}
                      className="flex-1 text-left min-w-0 py-1"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {t.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t.sportName} · {t.teams.length} ком. ·{' '}
                        {t.status === 'active' ? 'Активний' : 'Завершений'}
                      </div>
                    </button>
                    {onRequestMoveTournament && (
                      <button
                        type="button"
                        onClick={() => onRequestMoveTournament(t)}
                        aria-label={`Перенести турнір ${t.title}`}
                        title="Перенести в інший профіль"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors shrink-0"
                      >
                        <ArrowRightLeft className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRequestDeleteTournament(t)}
                      aria-label={`Видалити турнір ${t.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Mobile 1-tap switcher between Matches+Table and Table Focus */}
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setMobileSection('all')}
          className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
            mobileSection === 'all'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Матчі туру
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('table')}
          className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
            mobileSection === 'table'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Турнірна таблиця
        </button>
      </div>

      {/* Main Split: Left/Top Matches | Right/Bottom Live Standings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Rounds & Matches Column */}
        <div
          className={`lg:col-span-7 space-y-4 ${
            mobileSection === 'table' ? 'hidden lg:block' : ''
          }`}
        >
          {/* Round Selector & Add/Remove Round Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {activeTournament.rounds.map((r) => (
                <button
                  key={r.roundNumber}
                  type="button"
                  onClick={() => setSelectedRoundNum(r.roundNumber)}
                  className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    currentRound?.roundNumber === r.roundNumber
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Тур {r.roundNumber}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeTournament.rounds.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRequestDeleteLastRound(activeTournament.id)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap"
                >
                  Видалити останній тур
                </button>
              )}
              <button
                type="button"
                onClick={() => onAddRound(activeTournament.id)}
                className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Додати тур</span>
              </button>
            </div>
          </div>

          {/* Match List */}
          {currentRound && (
            <div className="space-y-3">
              {currentRound.matches.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  У цьому турі немає матчів. Натисніть «Додати тур», щоб сформувати нові матчі.
                </div>
              ) : (
                currentRound.matches.map((match) => {
                const homeName =
                  teamMap.get(match.homeTeamId) ?? 'Команда 1';
                const awayName =
                  teamMap.get(match.awayTeamId) ?? 'Команда 2';
                const isPlayed =
                  match.homeScore !== null && match.awayScore !== null;
                const isEditing = !isPlayed || Boolean(editingMatchIds[match.id]);
                const homeWon =
                  isPlayed && match.homeScore! > match.awayScore!;
                const awayWon =
                  isPlayed && match.awayScore! > match.homeScore!;

                const draft = getDraft(match);
                const canCommit = draft.home !== '' || draft.away !== '';

                if (!isEditing && isPlayed) {
                  // Clean locked scoreboard card (no + / - buttons)
                  return (
                    <article
                      key={match.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
                        <span className="font-mono-nums font-semibold">
                          Матч #{match.matchNumber} · Тур {match.roundNumber}
                        </span>
                        <div className="flex items-center gap-1 -mr-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEditMatch(match)}
                            aria-label={`Редагувати рахунок матчу ${homeName} — ${awayName}`}
                            className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Редагувати</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestDeleteMatch(activeTournament.id, match)
                            }
                            aria-label={`Видалити матч #${match.matchNumber} ${homeName} — ${awayName}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 px-3.5 py-3">
                        <div className="min-w-0 text-left">
                          <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            Вдома
                          </div>
                          <div
                            className={`text-sm sm:text-base truncate ${
                              homeWon
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'font-semibold text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {homeName}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <span
                            className={`font-display text-2xl sm:text-3xl font-bold tabular-nums leading-none ${
                              homeWon
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-900 dark:text-slate-200'
                            }`}
                          >
                            {match.homeScore}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600 font-bold text-lg leading-none">
                            :
                          </span>
                          <span
                            className={`font-display text-2xl sm:text-3xl font-bold tabular-nums leading-none ${
                              awayWon
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-900 dark:text-slate-200'
                            }`}
                          >
                            {match.awayScore}
                          </span>
                        </div>

                        <div className="min-w-0 text-right">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            На виїзді
                          </div>
                          <div
                            className={`text-sm sm:text-base truncate ${
                              awayWon
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'font-semibold text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {awayName}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                }

                // Input / Editing Mode with + / - and explicit "Ввести" confirmation button
                return (
                  <article
                    key={match.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
                      <span className="font-mono-nums font-semibold">
                        Матч #{match.matchNumber} · Тур {match.roundNumber}
                      </span>
                      <div className="flex items-center gap-2">
                        {isPlayed && (
                          <button
                            type="button"
                            onClick={() => handleResetMatchScore(match)}
                            className="text-xs font-medium text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                          >
                            Скинути рахунок
                          </button>
                        )}
                        {isPlayed && (
                          <button
                            type="button"
                            onClick={() => handleCancelEditMatch(match)}
                            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                          >
                            Скасувати
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onRequestDeleteMatch(activeTournament.id, match)
                          }
                          aria-label={`Видалити матч #${match.matchNumber} ${homeName} — ${awayName}`}
                          className="min-h-[32px] min-w-[32px] -mr-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Score Row: One-handed friendly */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Home Team */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            Вдома
                          </div>
                          <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                            {homeName}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustDraftScore(match, 'home', -1)}
                            aria-label={`Зменшити рахунок ${homeName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95 transition-transform"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Рахунок ${homeName} (Вдома)`}
                            value={draft.home}
                            placeholder="–"
                            onChange={(e) =>
                              handleDraftInput(match, 'home', e.target.value)
                            }
                            className="no-spinner w-14 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => adjustDraftScore(match, 'home', 1)}
                            aria-label={`Збільшити рахунок ${homeName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white active:scale-95 transition-transform"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Away Team */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            На виїзді
                          </div>
                          <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                            {awayName}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustDraftScore(match, 'away', -1)}
                            aria-label={`Зменшити рахунок ${awayName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95 transition-transform"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Рахунок ${awayName} (На виїзді)`}
                            value={draft.away}
                            placeholder="–"
                            onChange={(e) =>
                              handleDraftInput(match, 'away', e.target.value)
                            }
                            className="no-spinner w-14 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => adjustDraftScore(match, 'away', 1)}
                            aria-label={`Збільшити рахунок ${awayName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white active:scale-95 transition-transform"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Explicit Confirm / Lock Button */}
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={!canCommit}
                        onClick={() => handleCommitMatchScore(match)}
                        aria-label={`Ввести рахунок матчу ${homeName} — ${awayName}`}
                        className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                      >
                        <Check className="h-4 w-4" />
                        <span>Ввести</span>
                      </button>
                    </div>
                  </article>
                );
              })
              )}
            </div>
          )}
        </div>

        {/* Live Standings & Played Matches List Column */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Турнірна таблиця
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Натисніть на команду · У дужках: рейтинг команди / складу
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyStandingsText}
                  aria-label="Скопіювати таблицю текстом"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {copiedText ? (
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
                  onClick={handleOpenStandingsShare}
                  aria-label="Поділитися картинкою таблиці"
                  className="min-h-[40px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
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
                    const dual = teamDualRatingsMap.get(row.teamId);
                    const regularPlayers = teamRegularPlayersMap[row.teamId] ?? [];
                    const fmtR = (val: number) => (val > 0 ? `+${val}` : `${val}`);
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
                        <td className="py-2 pr-1.5 sm:pr-2 min-w-[118px] sm:min-w-[180px] max-w-[260px]">
                          <button
                            type="button"
                            onClick={() => onOpenRoster(row.teamId)}
                            aria-label={`Редагувати гравців команди ${row.teamName}`}
                            className="min-h-[38px] w-full text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex flex-col items-start justify-center group"
                          >
                            <span className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 leading-snug">
                              <span className="text-[13px] sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:underline">
                                {row.teamName}
                              </span>
                              {dual && (
                                <span
                                  title="Рейтинг команди (усі турніри) / Рейтинг за поточним складом"
                                  className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono-nums whitespace-nowrap"
                                >
                                  ({fmtR(dual.teamHistoryRating)} / {fmtR(dual.rosterPlayersRating)})
                                </span>
                              )}
                            </span>
                            {regularPlayers.length > 0 && (
                              <span className="mt-0.5 text-[11px] sm:text-xs font-normal leading-snug text-slate-600 dark:text-slate-300">
                                {regularPlayers.join(', ')}
                              </span>
                            )}
                          </button>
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

            {onOpenAddTeam && (
              <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-950/30">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                  Команд у турнірі: {activeTournament.teams.length}
                </span>
                <button
                  type="button"
                  onClick={onOpenAddTeam}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Додати команду</span>
                </button>
              </div>
            )}
          </section>

          {/* Compact 1-line-per-match list of all played matches */}
          <section
            aria-label="Список зіграних матчів"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Зіграні матчі
                </h2>
                <span className="text-xs font-mono-nums font-semibold text-slate-500 dark:text-slate-400">
                  ({playedMatches.length})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={playedMatches.length === 0}
                  onClick={handleCopyPlayedMatchesText}
                  aria-label="Скопіювати зіграні матчі текстом"
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                >
                  {copiedMatchesText ? (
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
                  onClick={handleOpenPlayedMatchesShare}
                  aria-label="Поділитися картинкою зіграних матчів"
                  className="min-h-[36px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Картинкою</span>
                </button>
              </div>
            </div>

            {playedMatches.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Ще немає зіграних матчів.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {playedMatches.map((m) => {
                  const homeName = teamMap.get(m.homeTeamId) ?? 'Команда 1';
                  const awayName = teamMap.get(m.awayTeamId) ?? 'Команда 2';
                  const homeWon = m.homeScore! > m.awayScore!;
                  const awayWon = m.awayScore! > m.homeScore!;
                  return (
                    <li
                      key={m.id}
                      className="px-4 py-2.5 flex items-center gap-2 text-xs sm:text-sm"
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
                      <span className="font-mono-nums font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shrink-0 whitespace-nowrap">
                        {m.homeScore} : {m.awayScore}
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
                      <button
                        type="button"
                        onClick={() =>
                          onRequestDeleteMatch(activeTournament.id, m)
                        }
                        aria-label={`Видалити зіграний матч #${m.matchNumber} ${homeName} — ${awayName}`}
                        className="min-h-[30px] min-w-[30px] -mr-1.5 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Per-Tournament Player Leaderboard with Social Share */}
          <section
            aria-label="Результати гравців у турнірі"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Результати гравців
                </h2>
                <span className="text-xs font-mono-nums font-semibold text-slate-500 dark:text-slate-400">
                  ({tournamentPlayerRows.length})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={tournamentPlayerRows.length === 0}
                  onClick={handleCopyPlayersText}
                  aria-label="Скопіювати результати гравців текстом"
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                >
                  {copiedPlayersText ? (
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
                  disabled={tournamentPlayerRows.length === 0}
                  onClick={handleOpenPlayersShare}
                  aria-label="Поділитися картинкою результатів гравців"
                  className="min-h-[36px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Картинкою</span>
                </button>
              </div>
            </div>

            {tournamentPlayerRows.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Ще немає зіграних матчів із привʼязаними гравцями.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-950/40">
                      <th className="py-2 pl-4 pr-2 w-7">#</th>
                      <th className="py-2 pr-2">Гравець</th>
                      <th className="py-2 px-1.5">Команда</th>
                      <th className="py-2 px-1.5 text-center">І</th>
                      <th className="py-2 px-1.5 text-center">В/Н/П</th>
                      <th className="py-2 px-1.5 text-center">Різн.</th>
                      <th className="py-2 px-1.5 text-center">О</th>
                      <th className="py-2 pl-1.5 pr-4 text-right">Рейт.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                    {tournamentPlayerRows.map((row, idx) => (
                      <tr key={row.playerId}>
                        <td className="py-2 pl-4 pr-2 font-mono-nums font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 pr-2 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.playerName}
                        </td>
                        <td className="py-2 px-1.5 text-[11px] text-slate-500 dark:text-slate-400 max-w-[115px] truncate">
                          {row.teamsLabel}
                        </td>
                        <td className="py-2 px-1.5 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.played}
                        </td>
                        <td className="py-2 px-1.5 text-center font-mono-nums whitespace-nowrap">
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
                        <td className="py-2 px-1.5 text-center font-mono-nums text-slate-600 dark:text-slate-300">
                          {row.diff > 0 ? `+${row.diff}` : row.diff}
                        </td>
                        <td className="py-2 px-1.5 text-center font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.points}
                        </td>
                        <td
                          className={`py-2 pl-1.5 pr-4 text-right font-mono-nums font-bold ${
                            row.rating > 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : row.rating < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {row.rating > 0 ? `+${row.rating}` : row.rating}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
