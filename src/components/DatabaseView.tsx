import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  PermanentTeam,
  Player,
  SportPreset,
  TiebreakerRule,
  Tournament,
} from '../types';
import {
  calculateCumulativePlayerStats,
  calculateCumulativeTeamStats,
} from '../domain/standings';

interface DatabaseViewProps {
  activeProfileName: string;
  players: Player[];
  permanentTeams: PermanentTeam[];
  tournaments: Tournament[];
  presets: SportPreset[];
  onAddPlayer: (name: string, note: string) => void;
  onUpdatePlayer: (id: string, patch: Partial<Player>) => void;
  onRequestDeletePlayer: (player: Player) => void;
  onAddPermanentTeam: (name: string) => void;
  onUpdatePermanentTeam: (id: string, name: string) => void;
  onRequestDeletePermanentTeam: (team: PermanentTeam) => void;
  onSavePreset: (preset: Omit<SportPreset, 'id'> & { id?: string }) => void;
  onRequestDeletePreset: (preset: SportPreset) => void;
}

type DbSortField = 'name' | 'rating' | 'played' | 'wins' | 'winRate' | 'createdAt';

function formatRating(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

export const DatabaseView: React.FC<DatabaseViewProps> = ({
  activeProfileName,
  players,
  permanentTeams,
  tournaments,
  presets,
  onAddPlayer,
  onUpdatePlayer,
  onRequestDeletePlayer,
  onAddPermanentTeam,
  onUpdatePermanentTeam,
  onRequestDeletePermanentTeam,
  onSavePreset,
  onRequestDeletePreset,
}) => {
  const [subTab, setSubTab] = useState<'players' | 'teams' | 'sports'>('players');

  // Search & Sorting state
  const [playerQuery, setPlayerQuery] = useState('');
  const [playerSort, setPlayerSort] = useState<DbSortField>('rating');
  const [playerSortDir, setPlayerSortDir] = useState<'asc' | 'desc'>('desc');

  const [teamQuery, setTeamQuery] = useState('');
  const [teamSort, setTeamSort] = useState<DbSortField>('rating');
  const [teamSortDir, setTeamSortDir] = useState<'asc' | 'desc'>('desc');

  // Players CRUD state
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerNote, setNewPlayerNote] = useState('');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPlayerName, setEditPlayerName] = useState('');
  const [editPlayerNote, setEditPlayerNote] = useState('');

  // Permanent Teams CRUD state
  const [newTeamName, setNewTeamName] = useState('');
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editTeamName, setEditTeamName] = useState('');

  // Presets CRUD state
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [presetWin, setPresetWin] = useState(2);
  const [presetDraw, setPresetDraw] = useState(1);
  const [presetLoss, setPresetLoss] = useState(0);
  const [presetTie, setPresetTie] = useState<TiebreakerRule>('diff_first');
  const [showPresetForm, setShowPresetForm] = useState(false);

  const playerStatsById = useMemo(() => {
    const rows = calculateCumulativePlayerStats(tournaments, players);
    return new Map(rows.map((r) => [r.playerId, r]));
  }, [tournaments, players]);

  const teamStatsByKey = useMemo(() => {
    const rows = calculateCumulativeTeamStats(
      tournaments,
      'all',
      'all',
      new Date(),
      permanentTeams
    );
    return new Map(rows.map((r) => [r.teamKey, r]));
  }, [tournaments, permanentTeams]);

  const sortedPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    const list = q
      ? players.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.note ?? '').toLowerCase().includes(q)
        )
      : [...players];

    const dir = playerSortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const sa = playerStatsById.get(a.id);
      const sb = playerStatsById.get(b.id);
      if (playerSort === 'name') {
        return a.name.localeCompare(b.name, 'uk') * dir;
      }
      if (playerSort === 'createdAt') {
        return (
          (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) *
          dir
        );
      }
      const va =
        playerSort === 'rating'
          ? sa?.rating ?? 0
          : playerSort === 'played'
            ? sa?.played ?? 0
            : playerSort === 'wins'
              ? sa?.wins ?? 0
              : sa?.winRate ?? 0;
      const vb =
        playerSort === 'rating'
          ? sb?.rating ?? 0
          : playerSort === 'played'
            ? sb?.played ?? 0
            : playerSort === 'wins'
              ? sb?.wins ?? 0
              : sb?.winRate ?? 0;
      if (va !== vb) return (va - vb) * dir;
      return a.name.localeCompare(b.name, 'uk');
    });
  }, [players, playerQuery, playerSort, playerSortDir, playerStatsById]);

  const getTeamStatForPermanent = (team: PermanentTeam) =>
    teamStatsByKey.get(`perm:${team.id}`) ??
    teamStatsByKey.get(`name:${team.name.trim().toLowerCase()}`);

  const sortedTeams = useMemo(() => {
    const q = teamQuery.trim().toLowerCase();
    const list = q
      ? permanentTeams.filter((t) => t.name.toLowerCase().includes(q))
      : [...permanentTeams];

    const dir = teamSortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const sa = getTeamStatForPermanent(a);
      const sb = getTeamStatForPermanent(b);
      if (teamSort === 'name') {
        return a.name.localeCompare(b.name, 'uk') * dir;
      }
      if (teamSort === 'createdAt') {
        return (
          (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) *
          dir
        );
      }
      const va =
        teamSort === 'rating'
          ? sa?.rating ?? 0
          : teamSort === 'played'
            ? sa?.played ?? 0
            : teamSort === 'wins'
              ? sa?.wins ?? 0
              : sa?.winRate ?? 0;
      const vb =
        teamSort === 'rating'
          ? sb?.rating ?? 0
          : teamSort === 'played'
            ? sb?.played ?? 0
            : teamSort === 'wins'
              ? sb?.wins ?? 0
              : sb?.winRate ?? 0;
      if (va !== vb) return (va - vb) * dir;
      return a.name.localeCompare(b.name, 'uk');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permanentTeams, teamQuery, teamSort, teamSortDir, teamStatsByKey]);

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) return;
    onAddPlayer(newPlayerName.trim(), newPlayerNote.trim());
    setNewPlayerName('');
    setNewPlayerNote('');
  };

  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    onAddPermanentTeam(newTeamName.trim());
    setNewTeamName('');
  };

  const openNewPreset = () => {
    setEditingPresetId(null);
    setPresetName('');
    setPresetWin(2);
    setPresetDraw(1);
    setPresetLoss(0);
    setPresetTie('diff_first');
    setShowPresetForm(true);
  };

  const openEditPreset = (p: SportPreset) => {
    setEditingPresetId(p.id);
    setPresetName(p.name);
    setPresetWin(p.winPoints);
    setPresetDraw(p.drawPoints);
    setPresetLoss(p.lossPoints);
    setPresetTie(p.tiebreaker);
    setShowPresetForm(true);
  };

  const handleSubmitPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    onSavePreset({
      id: editingPresetId ?? undefined,
      name: presetName.trim(),
      winPoints: Number.isFinite(presetWin) ? presetWin : 0,
      drawPoints: Number.isFinite(presetDraw) ? presetDraw : 0,
      lossPoints: Number.isFinite(presetLoss) ? presetLoss : 0,
      tiebreaker: presetTie,
    });
    setShowPresetForm(false);
    setEditingPresetId(null);
  };

  const handleSelectSortField = (
    field: DbSortField,
    setField: (f: DbSortField) => void,
    setDir: (d: 'asc' | 'desc') => void
  ) => {
    setField(field);
    setDir(field === 'name' ? 'asc' : 'desc');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            База · {activeProfileName}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Гравці та постійні команди цього профілю, а також збережені схеми нарахування очок.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 max-w-lg">
          <button
            type="button"
            onClick={() => setSubTab('players')}
            className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'players'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Гравці ({players.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('teams')}
            className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'teams'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Команди ({permanentTeams.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sports')}
            className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'sports'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Схеми ({presets.length})
          </button>
        </div>
      </section>

      {/* PLAYERS TAB */}
      {subTab === 'players' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
          <form
            onSubmit={handleCreatePlayer}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              placeholder="Імʼя або нікнейм гравця"
              aria-label="Імʼя або нікнейм нового гравця"
              className="sm:col-span-5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={newPlayerNote}
              onChange={(e) => setNewPlayerNote(e.target.value)}
              placeholder="Примітка (позиція, контакт)"
              aria-label="Примітка про гравця"
              className="sm:col-span-5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Додати</span>
            </button>
          </form>

          {/* Search & Sort toolbar */}
          {players.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="relative flex-1 max-w-xs">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={playerQuery}
                  onChange={(e) => setPlayerQuery(e.target.value)}
                  placeholder="Пошук гравця..."
                  aria-label="Пошук гравця в базі"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Сортування гравців у базі"
                  value={playerSort}
                  onChange={(e) =>
                    handleSelectSortField(
                      e.target.value as DbSortField,
                      setPlayerSort,
                      setPlayerSortDir
                    )
                  }
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="rating">За рейтингом</option>
                  <option value="name">За алфавітом</option>
                  <option value="played">За кількістю матчів</option>
                  <option value="wins">За перемогами</option>
                  <option value="winRate">За % перемог</option>
                  <option value="createdAt">За датою додавання</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setPlayerSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
                  }
                  aria-label="Змінити напрямок сортування гравців"
                  title={
                    playerSortDir === 'asc' ? 'За зростанням' : 'За спаданням'
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                  <span>{playerSortDir === 'asc' ? 'А→Я / ↑' : 'Я→А / ↓'}</span>
                </button>
              </div>
            </div>
          )}

          {sortedPlayers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              {players.length === 0
                ? 'У цьому профілі ще немає гравців.'
                : 'За пошуковим запитом гравців не знайдено.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {sortedPlayers.map((player) => {
                const isEditing = editingPlayerId === player.id;
                const stat = playerStatsById.get(player.id);
                const ratingVal = stat?.rating ?? 0;

                return (
                  <div
                    key={player.id}
                    className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !player.isActive
                        ? 'bg-slate-50/70 dark:bg-slate-950/50 opacity-75'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editPlayerName}
                          onChange={(e) => setEditPlayerName(e.target.value)}
                          aria-label="Редагувати імʼя гравця"
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm"
                        />
                        <input
                          type="text"
                          value={editPlayerNote}
                          onChange={(e) => setEditPlayerNote(e.target.value)}
                          placeholder="Примітка"
                          aria-label="Редагувати примітку гравця"
                          className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm"
                        />
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {player.name}
                          </span>
                          <span
                            className={`text-xs font-mono-nums font-bold ${
                              ratingVal > 0
                                ? 'text-blue-600 dark:text-blue-400'
                                : ratingVal < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            Рейт: {formatRating(ratingVal)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                          Матчів: {stat?.played ?? 0} · Перемог: {stat?.wins ?? 0} (
                          {stat?.winRate ?? 0}%)
                          {!player.isActive ? ' · Прихований' : ''}
                          {player.note ? ` · ${player.note}` : ''}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (editPlayerName.trim()) {
                                onUpdatePlayer(player.id, {
                                  name: editPlayerName.trim(),
                                  note: editPlayerNote.trim(),
                                });
                              }
                              setEditingPlayerId(null);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                          >
                            Зберегти
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPlayerId(null)}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Скасувати
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePlayer(player.id, {
                                isActive: !player.isActive,
                              })
                            }
                            aria-label={
                              player.isActive
                                ? `Приховати гравця ${player.name}`
                                : `Активувати гравця ${player.name}`
                            }
                            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                          >
                            {player.isActive ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Приховати</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Показати</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlayerId(player.id);
                              setEditPlayerName(player.name);
                              setEditPlayerNote(player.note ?? '');
                            }}
                            aria-label={`Редагувати гравця ${player.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeletePlayer(player)}
                            aria-label={`Видалити гравця ${player.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* PERMANENT TEAMS TAB */}
      {subTab === 'teams' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
          <form onSubmit={handleCreateTeam} className="flex gap-2.5">
            <input
              type="text"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="Назва нової постійної команди"
              aria-label="Назва нової постійної команди"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Додати</span>
            </button>
          </form>

          {/* Search & Sort toolbar for Teams */}
          {permanentTeams.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="relative flex-1 max-w-xs">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={teamQuery}
                  onChange={(e) => setTeamQuery(e.target.value)}
                  placeholder="Пошук команди..."
                  aria-label="Пошук команди в базі"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Сортування команд у базі"
                  value={teamSort}
                  onChange={(e) =>
                    handleSelectSortField(
                      e.target.value as DbSortField,
                      setTeamSort,
                      setTeamSortDir
                    )
                  }
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="rating">За рейтингом</option>
                  <option value="name">За алфавітом</option>
                  <option value="played">За кількістю матчів</option>
                  <option value="wins">За перемогами</option>
                  <option value="winRate">За % перемог</option>
                  <option value="createdAt">За датою додавання</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setTeamSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
                  }
                  aria-label="Змінити напрямок сортування команд"
                  title={
                    teamSortDir === 'asc' ? 'За зростанням' : 'За спаданням'
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                  <span>{teamSortDir === 'asc' ? 'А→Я / ↑' : 'Я→А / ↓'}</span>
                </button>
              </div>
            </div>
          )}

          {sortedTeams.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              {permanentTeams.length === 0
                ? 'У цьому профілі немає постійних команд.'
                : 'За пошуковим запитом команд не знайдено.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {sortedTeams.map((team) => {
                const isEditing = editingTeamId === team.id;
                const stat = getTeamStatForPermanent(team);
                const ratingVal = stat?.rating ?? 0;

                return (
                  <div
                    key={team.id}
                    className="p-3.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-900"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={editTeamName}
                        onChange={(e) => setEditTeamName(e.target.value)}
                        aria-label="Редагувати назву команди"
                        className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm"
                      />
                    ) : (
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {team.name}
                          </span>
                          <span
                            className={`text-xs font-mono-nums font-bold ${
                              ratingVal > 0
                                ? 'text-blue-600 dark:text-blue-400'
                                : ratingVal < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            Рейт: {formatRating(ratingVal)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                          Матчів: {stat?.played ?? 0} · Перемог: {stat?.wins ?? 0} (
                          {stat?.winRate ?? 0}%) · Турнірів:{' '}
                          {stat?.tournamentsCount ?? 0}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (editTeamName.trim()) {
                                onUpdatePermanentTeam(
                                  team.id,
                                  editTeamName.trim()
                                );
                              }
                              setEditingTeamId(null);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                          >
                            Зберегти
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTeamId(null)}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Скасувати
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTeamId(team.id);
                              setEditTeamName(team.name);
                            }}
                            aria-label={`Редагувати команду ${team.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeletePermanentTeam(team)}
                            aria-label={`Видалити команду ${team.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SPORTS & SCORING SCHEMES TAB */}
      {subTab === 'sports' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Схеми нарахування очок і види спорту
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Базові схеми (Баскетбол 2/1/0, Футбол 3/1/0) та власні збережені варіанти.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewPreset}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Нова схема</span>
            </button>
          </div>

          {showPresetForm && (
            <form
              onSubmit={handleSubmitPreset}
              className="rounded-xl border border-blue-200 dark:border-blue-900 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-4"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {editingPresetId ? 'Редагувати схему' : 'Створити нову схему'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Назва схеми / спорту
                  </label>
                  <input
                    type="text"
                    required
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Наприклад: Баскетбол 3х3"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Перемога
                  </label>
                  <input
                    type="number"
                    value={presetWin}
                    onChange={(e) => setPresetWin(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Нічия
                  </label>
                  <input
                    type="number"
                    value={presetDraw}
                    onChange={(e) => setPresetDraw(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Поразка
                  </label>
                  <input
                    type="number"
                    value={presetLoss}
                    onChange={(e) => setPresetLoss(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Правило розподілу місць при рівності очок
                </label>
                <select
                  value={presetTie}
                  onChange={(e) =>
                    setPresetTie(e.target.value as TiebreakerRule)
                  }
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="diff_first">
                    Варіант А: Очки → Різниця → Особисті зустрічі → Забиті
                  </option>
                  <option value="h2h_first">
                    Варіант Б: Очки → Особисті зустрічі → Різниця → Забиті
                  </option>
                </select>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPresetForm(false)}
                  className="min-h-[40px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  Зберегти схему
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {preset.name}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                    Очки: {preset.winPoints} / {preset.drawPoints} /{' '}
                    {preset.lossPoints}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {preset.tiebreaker === 'diff_first'
                      ? 'Різниця → Особисті'
                      : 'Особисті → Різниця'}
                    {preset.isBuiltIn ? ' · Базова' : ' · Збережена'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditPreset(preset)}
                    aria-label={`Редагувати схему ${preset.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  {!preset.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => onRequestDeletePreset(preset)}
                      aria-label={`Видалити схему ${preset.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
