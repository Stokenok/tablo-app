import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import type {
  Player,
  TeamMemberParticipation,
  Tournament,
  TournamentTeam,
} from '../types';

import { calculateTeamDualRating } from '../domain/standings';

interface RosterEditorModalProps {
  open: boolean;
  initialTeamId?: string | null;
  tournament: Tournament;
  allTournaments: Tournament[];
  playersDb: Player[];
  onClose: () => void;
  onUpdateTeams: (teams: TournamentTeam[]) => void;
  onQuickCreatePlayer: (name: string, saveToDb: boolean) => Player;
  onRenamePlayer: (playerId: string, newName: string) => void;
  onRequestRemoveTeam?: (team: TournamentTeam) => void;
  onOpenAddTeam?: () => void;
}

export const RosterEditorModal: React.FC<RosterEditorModalProps> = ({
  open,
  initialTeamId,
  tournament,
  allTournaments,
  playersDb,
  onClose,
  onUpdateTeams,
  onQuickCreatePlayer,
  onRenamePlayer,
  onRequestRemoveTeam,
  onOpenAddTeam,
}) => {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    initialTeamId || tournament.teams[0]?.id || ''
  );
  const [oneOffName, setOneOffName] = useState('');
  const [saveOneOffToDb, setSaveOneOffToDb] = useState(true);
  const [playerSearch, setPlayerSearch] = useState('');
  const [playerSort, setPlayerSort] = useState<'alpha_asc' | 'alpha_desc' | 'default'>('alpha_asc');
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingMemberName, setEditingMemberName] = useState('');
  const [pendingTransfer, setPendingTransfer] = useState<{
    player: Player;
    fromTeamId: string;
    fromTeamName: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    if (
      initialTeamId &&
      tournament.teams.some((t) => t.id === initialTeamId)
    ) {
      setSelectedTeamId(initialTeamId);
    } else {
      setSelectedTeamId((prev) =>
        tournament.teams.some((t) => t.id === prev)
          ? prev
          : tournament.teams[0]?.id ?? ''
      );
    }
    setEditingMemberId(null);
    setPendingTransfer(null);
    setPlayerSearch('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTeamId]);

  if (!open) return null;

  const activeTeam =
    tournament.teams.find((t) => t.id === selectedTeamId) ?? tournament.teams[0];

  const allMatches = tournament.rounds.flatMap((r) => r.matches);
  const maxMatchNumber =
    allMatches.length > 0
      ? allMatches[allMatches.length - 1].matchNumber
      : 1;

  const activeAssignedMap = new Map<
    string,
    { teamId: string; teamName: string; fromMatchNumber: number }
  >();
  const pastAssignedMap = new Map<string, string[]>();
  for (const t of tournament.teams) {
    for (const m of t.members) {
      if (m.toMatchNumber === null) {
        activeAssignedMap.set(m.playerId, {
          teamId: t.id,
          teamName: t.name,
          fromMatchNumber: m.fromMatchNumber,
        });
      } else {
        const list = pastAssignedMap.get(m.playerId) ?? [];
        if (!list.includes(t.name)) list.push(t.name);
        pastAssignedMap.set(m.playerId, list);
      }
    }
  }

  const activeDbPlayers = playersDb.filter((p) => p.isActive);
  const searchLower = playerSearch.trim().toLowerCase();
  const visibleDbPlayers = (() => {
    const filtered = searchLower
      ? activeDbPlayers.filter(
          (p) =>
            p.name.toLowerCase().includes(searchLower) ||
            (p.note ?? '').toLowerCase().includes(searchLower)
        )
      : [...activeDbPlayers];
    if (playerSort === 'alpha_asc') {
      return filtered.sort((a, b) =>
        a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
      );
    }
    if (playerSort === 'alpha_desc') {
      return filtered.sort((a, b) =>
        b.name.localeCompare(a.name, 'uk', { sensitivity: 'base' })
      );
    }
    return filtered;
  })();
  const dbNameById = new Map(playersDb.map((p) => [p.id, p.name]));

  const updateTeamMembers = (
    teamId: string,
    updater: (members: TeamMemberParticipation[]) => TeamMemberParticipation[]
  ) => {
    const nextTeams = tournament.teams.map((t) =>
      t.id === teamId ? { ...t, members: updater(t.members) } : t
    );
    onUpdateTeams(nextTeams);
  };

  const handleAddFromDb = (player: Player) => {
    if (!activeTeam) return;
    if (activeTeam.members.some((m) => m.playerId === player.id)) return;

    const existingAssignment = activeAssignedMap.get(player.id);
    if (existingAssignment && existingAssignment.teamId !== activeTeam.id) {
      setPendingTransfer({
        player,
        fromTeamId: existingAssignment.teamId,
        fromTeamName: existingAssignment.teamName,
      });
      return;
    }

    updateTeamMembers(activeTeam.id, (members) => [
      ...members,
      {
        playerId: player.id,
        playerName: player.name,
        fromMatchNumber: 1,
        toMatchNumber: null,
      },
    ]);
  };

  const handleConfirmTransfer = (keepPreviousMatches: boolean) => {
    if (!pendingTransfer || !activeTeam) return;
    const { player, fromTeamId } = pendingTransfer;

    const fromPlayedNumbers = allMatches
      .filter(
        (m) =>
          (m.homeTeamId === fromTeamId || m.awayTeamId === fromTeamId) &&
          m.homeScore !== null &&
          m.awayScore !== null
      )
      .map((m) => m.matchNumber);
    const lastPlayedForFromTeam =
      fromPlayedNumbers.length > 0 ? Math.max(...fromPlayedNumbers) : 0;

    const nextTeams = tournament.teams.map((t) => {
      if (t.id === fromTeamId) {
        if (!keepPreviousMatches || lastPlayedForFromTeam === 0) {
          return {
            ...t,
            members: t.members.filter((m) => m.playerId !== player.id),
          };
        }
        return {
          ...t,
          members: t.members
            .map((m) => {
              if (m.playerId !== player.id) return m;
              if (m.fromMatchNumber > lastPlayedForFromTeam) return null;
              return { ...m, toMatchNumber: lastPlayedForFromTeam };
            })
            .filter((m): m is TeamMemberParticipation => m !== null),
        };
      }
      if (t.id === activeTeam.id) {
        if (t.members.some((m) => m.playerId === player.id)) return t;
        const startFrom =
          keepPreviousMatches && lastPlayedForFromTeam > 0
            ? Math.min(maxMatchNumber + 1, lastPlayedForFromTeam + 1)
            : 1;
        return {
          ...t,
          members: [
            ...t.members,
            {
              playerId: player.id,
              playerName: player.name,
              fromMatchNumber: startFrom,
              toMatchNumber: null,
            },
          ],
        };
      }
      return t;
    });
    onUpdateTeams(nextTeams);
    setPendingTransfer(null);
  };

  const handleAddOneOff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam) return;
    const clean = oneOffName.trim();
    if (!clean) return;
    const created = onQuickCreatePlayer(clean, saveOneOffToDb);
    updateTeamMembers(activeTeam.id, (members) => [
      ...members,
      {
        playerId: created.id,
        playerName: created.name,
        fromMatchNumber: 1,
        toMatchNumber: null,
      },
    ]);
    setOneOffName('');
  };

  const handleRemoveMember = (playerId: string) => {
    if (!activeTeam) return;
    updateTeamMembers(activeTeam.id, (members) =>
      members.filter((m) => m.playerId !== playerId)
    );
  };

  const handleStartEditMember = (playerId: string, currentName: string) => {
    setEditingMemberId(playerId);
    setEditingMemberName(currentName);
  };

  const handleSaveMemberName = (playerId: string) => {
    const clean = editingMemberName.trim();
    if (clean) {
      onRenamePlayer(playerId, clean);
    }
    setEditingMemberId(null);
  };

  const handleChangeRange = (
    playerId: string,
    fromMatch: number,
    toMatch: number | null
  ) => {
    if (!activeTeam) return;
    const clampedFrom = Math.max(1, fromMatch);
    const clampedTo =
      toMatch !== null ? Math.max(clampedFrom, toMatch) : null;
    updateTeamMembers(activeTeam.id, (members) =>
      members.map((m) =>
        m.playerId === playerId
          ? {
              ...m,
              fromMatchNumber: clampedFrom,
              toMatchNumber: clampedTo,
            }
          : m
      )
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="roster-modal-title"
    >
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2
              id="roster-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Склади команд і участь
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Додавайте, редагуйте або видаляйте гравців і задавайте матчі їхньої участі.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити редактор складів"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Team selector tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tournament.teams.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTeamId(t.id);
                setEditingMemberId(null);
              }}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTeam?.id === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.name} ({t.members.length})
            </button>
          ))}
          {onOpenAddTeam && (
            <button
              type="button"
              onClick={onOpenAddTeam}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-dashed border-blue-400 dark:border-blue-600 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Команда</span>
            </button>
          )}
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          {activeTeam && (
            <>
              {/* Team Dual Rating Strip */}
              {(() => {
                const dual = calculateTeamDualRating(
                  activeTeam,
                  allTournaments,
                  playersDb,
                  tournament.profileId
                );
                const fmt = (v: number) => (v > 0 ? `+${v}` : `${v}`);
                const cls = (v: number) =>
                  v > 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : v < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-300';
                return (
                  <div
                    aria-label={`Рейтинг команди ${activeTeam.name}`}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  >
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Рейтинг команди (усі турніри)
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <span
                          className={`font-display text-2xl font-bold tabular-nums leading-none ${cls(
                            dual.teamHistoryRating
                          )}`}
                        >
                          {fmt(dual.teamHistoryRating)}
                        </span>
                        <span className="text-[11px] font-mono-nums text-slate-500 dark:text-slate-400">
                          {dual.teamPlayed > 0
                            ? `${dual.teamPlayed} ігор · ${dual.teamWins}/${dual.teamDraws}/${dual.teamLosses}`
                            : 'Ще без ігор'}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Рейтинг за поточним складом
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <span
                          className={`font-display text-2xl font-bold tabular-nums leading-none ${cls(
                            dual.rosterPlayersRating
                          )}`}
                        >
                          {fmt(dual.rosterPlayersRating)}
                        </span>
                        <span className="text-[11px] font-mono-nums text-slate-500 dark:text-slate-400">
                          {dual.ratedPlayersCount > 0
                            ? `Середній по ${dual.ratedPlayersCount}/${dual.totalRosterCount} гравц.`
                            : `У складі ${dual.totalRosterCount} гравц.`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Current team members */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Склад команди «{activeTeam.name}»
                  </h3>
                  {onRequestRemoveTeam && tournament.teams.length > 2 && (
                    <button
                      type="button"
                      onClick={() => onRequestRemoveTeam(activeTeam)}
                      aria-label={`Видалити команду ${activeTeam.name} з турніру`}
                      className="min-h-[34px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Зняти команду</span>
                    </button>
                  )}
                </div>
                {activeTeam.members.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                    Гравці не привʼязані. Додайте з бази або створіть разового гравця нижче.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {activeTeam.members.map((member) => {
                      const displayName =
                        dbNameById.get(member.playerId) ?? member.playerName;
                      const isEditing = editingMemberId === member.playerId;

                      return (
                        <div
                          key={member.playerId}
                          className="p-3.5 bg-white dark:bg-slate-900/80 flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            {isEditing ? (
                              <div className="flex-1 flex items-center gap-2">
                                <input
                                  type="text"
                                  aria-label={`Редагувати імʼя гравця ${displayName}`}
                                  value={editingMemberName}
                                  onChange={(e) =>
                                    setEditingMemberName(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveMemberName(member.playerId);
                                    } else if (e.key === 'Escape') {
                                      setEditingMemberId(null);
                                    }
                                  }}
                                  className="flex-1 min-h-[38px] rounded-lg border border-blue-500 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveMemberName(member.playerId)
                                  }
                                  aria-label={`Зберегти імʼя ${editingMemberName}`}
                                  className="min-h-[38px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Ок</span>
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                  {displayName}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStartEditMember(
                                        member.playerId,
                                        displayName
                                      )
                                    }
                                    aria-label={`Редагувати гравця ${displayName}`}
                                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveMember(member.playerId)
                                    }
                                    aria-label={`Видалити гравця ${displayName} зі складу`}
                                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                              <span>З матчу:</span>
                              <select
                                aria-label={`Початковий матч для ${displayName}`}
                                value={member.fromMatchNumber}
                                onChange={(e) =>
                                  handleChangeRange(
                                    member.playerId,
                                    Number(e.target.value),
                                    member.toMatchNumber
                                  )
                                }
                                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs font-mono-nums text-slate-900 dark:text-slate-100"
                              >
                                {Array.from(
                                  { length: maxMatchNumber },
                                  (_, i) => i + 1
                                ).map((num) => {
                                  const matchObj = allMatches.find(
                                    (m) => m.matchNumber === num
                                  );
                                  return (
                                    <option key={num} value={num}>
                                      #{num}
                                      {matchObj
                                        ? ` (Тур ${matchObj.roundNumber})`
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            </label>

                            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                              <span>До:</span>
                              <select
                                aria-label={`Кінцевий матч для ${displayName}`}
                                value={member.toMatchNumber ?? 'end'}
                                onChange={(e) =>
                                  handleChangeRange(
                                    member.playerId,
                                    member.fromMatchNumber,
                                    e.target.value === 'end'
                                      ? null
                                      : Number(e.target.value)
                                  )
                                }
                                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs font-mono-nums text-slate-900 dark:text-slate-100"
                              >
                                <option value="end">До кінця турніру</option>
                                {Array.from(
                                  { length: maxMatchNumber },
                                  (_, i) => i + 1
                                )
                                  .filter(
                                    (num) => num >= member.fromMatchNumber
                                  )
                                  .map((num) => {
                                    const matchObj = allMatches.find(
                                      (m) => m.matchNumber === num
                                    );
                                    return (
                                      <option key={num} value={num}>
                                        #{num}
                                        {matchObj
                                          ? ` (Тур ${matchObj.roundNumber})`
                                          : ''}
                                      </option>
                                    );
                                  })}
                              </select>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick create one-off player */}
              <form
                onSubmit={handleAddOneOff}
                className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
              >
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Швидко додати нового або разового гравця</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={oneOffName}
                    onChange={(e) => setOneOffName(e.target.value)}
                    placeholder="Імʼя або нікнейм гравця"
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Додати</span>
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveOneOffToDb}
                    onChange={(e) => setSaveOneOffToDb(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Зберегти профіль у загальну базу гравців</span>
                </label>
              </form>

              {/* Pick from DB */}
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Додати з бази гравців
                  </h3>
                  {activeDbPlayers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 sm:w-44">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={playerSearch}
                          onChange={(e) => setPlayerSearch(e.target.value)}
                          placeholder="Пошук гравця..."
                          aria-label="Пошук гравця для додавання в команду"
                          className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-2.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <select
                        aria-label="Сортування гравців для додавання"
                        value={playerSort}
                        onChange={(e) =>
                          setPlayerSort(
                            e.target.value as 'alpha_asc' | 'alpha_desc' | 'default'
                          )
                        }
                        className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="alpha_asc">За алфавітом (А → Я)</option>
                        <option value="alpha_desc">За алфавітом (Я → А)</option>
                        <option value="default">За порядком у базі</option>
                      </select>
                    </div>
                  )}
                </div>
                {activeDbPlayers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Немає активних гравців у базі.
                  </p>
                ) : visibleDbPlayers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    За запитом «{playerSearch}» гравців не знайдено.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {visibleDbPlayers.map((player) => {
                      const inCurrentTeam = activeTeam.members.some(
                        (m) => m.playerId === player.id
                      );
                      const assignedElsewhere = activeAssignedMap.get(player.id);
                      const pastTeams = pastAssignedMap.get(player.id);
                      return (
                        <button
                          key={player.id}
                          type="button"
                          disabled={inCurrentTeam}
                          onClick={() => handleAddFromDb(player)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                            inCurrentTeam
                              ? 'border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 opacity-60 cursor-default'
                              : 'border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {player.name}
                            </div>
                            {(player.note || assignedElsewhere || pastTeams) && (
                              <div
                                className={`text-[11px] truncate ${
                                  assignedElsewhere && !inCurrentTeam
                                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {inCurrentTeam
                                  ? 'У цій команді'
                                  : assignedElsewhere
                                    ? `Зараз у: ${assignedElsewhere.teamName}`
                                    : pastTeams && pastTeams.length > 0
                                      ? `Грав за: ${pastTeams.join(', ')}`
                                      : player.note}
                              </div>
                            )}
                          </div>
                          {!inCurrentTeam && (
                            <Plus className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold transition-colors"
          >
            Готово
          </button>
        </div>
      </div>

      {/* Confirmation overlay when player is already assigned to another team in this tournament */}
      {pendingTransfer && activeTeam && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="transfer-player-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <h3
              id="transfer-player-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Гравець уже в іншій команді
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Гравець <strong className="text-slate-900 dark:text-white">«{pendingTransfer.player.name}»</strong> наразі перебуває у складі команди <strong className="text-slate-900 dark:text-white">«{pendingTransfer.fromTeamName}»</strong>. Як перевести його до «{activeTeam.name}»?
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleConfirmTransfer(true)}
                className="w-full min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white transition-colors"
              >
                Зберегти ігри за «{pendingTransfer.fromTeamName}» + додати сюди
              </button>
              <button
                type="button"
                onClick={() => handleConfirmTransfer(false)}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Перемістити повністю (прибрати з «{pendingTransfer.fromTeamName}»)
              </button>
              <button
                type="button"
                onClick={() => setPendingTransfer(null)}
                className="w-full min-h-[40px] px-4 rounded-xl text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                Скасувати
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
