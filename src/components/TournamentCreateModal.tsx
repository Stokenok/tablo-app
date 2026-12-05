import React, { useEffect, useState } from 'react';
import { Copy, RotateCcw, X } from 'lucide-react';
import type {
  PermanentTeam,
  SportPreset,
  TeamMemberParticipation,
  TiebreakerRule,
  Tournament,
} from '../types';
import { formatDefaultTournamentTitle } from '../domain/presets';

export interface CreateTeamDraft {
  mode: 'permanent' | 'custom';
  permanentTeamId: string;
  customName: string;
  saveToPermanent: boolean;
  members: TeamMemberParticipation[];
}

export interface CreateTournamentInput {
  title: string;
  sportPresetId: string;
  sportName: string;
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  tiebreaker: TiebreakerRule;
  teams: CreateTeamDraft[];
  saveCustomPresetName?: string;
}

interface TournamentCreateModalProps {
  open: boolean;
  presets: SportPreset[];
  defaultPresetId?: string;
  defaultSportName?: string;
  permanentTeams: PermanentTeam[];
  lastTournament: Tournament | null;
  onClose: () => void;
  onCreate: (input: CreateTournamentInput) => void;
}

function makeDefaultTeamDraft(
  idx: number,
  permanentTeams: PermanentTeam[]
): CreateTeamDraft {
  const perm = permanentTeams[idx];
  if (perm) {
    return {
      mode: 'permanent',
      permanentTeamId: perm.id,
      customName: '',
      saveToPermanent: false,
      members: [],
    };
  }
  return {
    mode: 'custom',
    permanentTeamId: '',
    customName: `Команда ${idx + 1}`,
    saveToPermanent: false,
    members: [],
  };
}

export const TournamentCreateModal: React.FC<TournamentCreateModalProps> = ({
  open,
  presets,
  defaultPresetId,
  defaultSportName,
  permanentTeams,
  lastTournament,
  onClose,
  onCreate,
}) => {
  const initialPreset =
    presets.find((p) => p.id === defaultPresetId) ?? presets[0];

  const [presetId, setPresetId] = useState<string>(initialPreset?.id ?? '');
  const [sportName, setSportName] = useState<string>(
    defaultSportName ?? initialPreset?.name ?? 'Баскетбол'
  );
  const [title, setTitle] = useState<string>(
    formatDefaultTournamentTitle(
      defaultSportName ?? initialPreset?.name ?? 'Баскетбол'
    )
  );
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);

  const [teamCount, setTeamCount] = useState<2 | 3 | 4>(4);
  const [teamDrafts, setTeamDrafts] = useState<CreateTeamDraft[]>(() =>
    [0, 1, 2, 3].map((i) => makeDefaultTeamDraft(i, permanentTeams))
  );

  const [winPoints, setWinPoints] = useState<number>(
    initialPreset?.winPoints ?? 2
  );
  const [drawPoints, setDrawPoints] = useState<number>(
    initialPreset?.drawPoints ?? 1
  );
  const [lossPoints, setLossPoints] = useState<number>(
    initialPreset?.lossPoints ?? 0
  );
  const [tiebreaker, setTiebreaker] = useState<TiebreakerRule>(
    initialPreset?.tiebreaker ?? 'diff_first'
  );
  const [saveCustomScheme, setSaveCustomScheme] = useState(false);
  const [customSchemeName, setCustomSchemeName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initial =
      presets.find((p) => p.id === defaultPresetId) ?? presets[0];
    const sName =
      defaultSportName ??
      (initial && initial.id !== 'preset-custom' ? initial.name : 'Баскетбол');
    setPresetId(initial?.id ?? '');
    setSportName(sName);
    setTitle(formatDefaultTournamentTitle(sName));
    setTitleManuallyEdited(false);
    setTeamCount(4);
    setTeamDrafts(
      [0, 1, 2, 3].map((i) => makeDefaultTeamDraft(i, permanentTeams))
    );
    setWinPoints(initial?.winPoints ?? 2);
    setDrawPoints(initial?.drawPoints ?? 1);
    setLossPoints(initial?.lossPoints ?? 0);
    setTiebreaker(initial?.tiebreaker ?? 'diff_first');
    setSaveCustomScheme(false);
    setCustomSchemeName('');
    setErrorMsg(null);
  }, [open, presets, defaultPresetId, defaultSportName, permanentTeams]);

  if (!open) return null;

  const handlePresetChange = (newPresetId: string) => {
    setPresetId(newPresetId);
    const found = presets.find((p) => p.id === newPresetId);
    if (!found) return;
    setSportName(found.name);
    setWinPoints(found.winPoints);
    setDrawPoints(found.drawPoints);
    setLossPoints(found.lossPoints);
    setTiebreaker(found.tiebreaker);
    if (!titleManuallyEdited) {
      setTitle(formatDefaultTournamentTitle(found.name));
    }
  };

  const handleRepeatLast = () => {
    if (!lastTournament) return;
    setPresetId(lastTournament.sportPresetId);
    setSportName(lastTournament.sportName);
    setTitle(formatDefaultTournamentTitle(lastTournament.sportName));
    setTitleManuallyEdited(false);
    setWinPoints(lastTournament.winPoints);
    setDrawPoints(lastTournament.drawPoints);
    setLossPoints(lastTournament.lossPoints);
    setTiebreaker(lastTournament.tiebreaker);

    const count = Math.min(4, Math.max(2, lastTournament.teams.length)) as
      | 2
      | 3
      | 4;
    setTeamCount(count);

    const drafts: CreateTeamDraft[] = [0, 1, 2, 3].map((idx) => {
      const prevTeam = lastTournament.teams[idx];
      if (!prevTeam) return makeDefaultTeamDraft(idx, permanentTeams);
      const permExists =
        prevTeam.permanentTeamId &&
        permanentTeams.some((pt) => pt.id === prevTeam.permanentTeamId);
      const resetMembers = prevTeam.members.map((m) => ({
        ...m,
        fromMatchNumber: 1,
        toMatchNumber: null,
      }));
      if (permExists && prevTeam.permanentTeamId) {
        return {
          mode: 'permanent',
          permanentTeamId: prevTeam.permanentTeamId,
          customName: '',
          saveToPermanent: false,
          members: resetMembers,
        };
      }
      return {
        mode: 'custom',
        permanentTeamId: '',
        customName: prevTeam.name,
        saveToPermanent: false,
        members: resetMembers,
      };
    });
    setTeamDrafts(drafts);
    setErrorMsg(null);
  };

  const updateDraft = (index: number, patch: Partial<CreateTeamDraft>) => {
    setTeamDrafts((prev) =>
      prev.map((d, i) => (i === index ? { ...d, ...patch } : d))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Вкажіть назву турніру.');
      return;
    }

    const activeDrafts = teamDrafts.slice(0, teamCount);
    const resolvedNames: string[] = [];

    for (let i = 0; i < activeDrafts.length; i++) {
      const d = activeDrafts[i];
      let name = '';
      if (d.mode === 'permanent') {
        const found = permanentTeams.find((pt) => pt.id === d.permanentTeamId);
        name = found?.name.trim() ?? '';
      } else {
        name = d.customName.trim();
      }
      if (!name) {
        setErrorMsg(`Оберіть або введіть назву для команди №${i + 1}.`);
        return;
      }
      const normalized = name.toLowerCase();
      if (resolvedNames.includes(normalized)) {
        setErrorMsg(`Назва команди «${name}» повторюється. Зробіть назви унікальними.`);
        return;
      }
      resolvedNames.push(normalized);
    }

    const selectedPreset = presets.find((p) => p.id === presetId);
    const schemeChanged =
      !selectedPreset ||
      selectedPreset.id === 'preset-custom' ||
      selectedPreset.winPoints !== winPoints ||
      selectedPreset.drawPoints !== drawPoints ||
      selectedPreset.lossPoints !== lossPoints ||
      selectedPreset.tiebreaker !== tiebreaker;

    if (schemeChanged && saveCustomScheme && !customSchemeName.trim()) {
      setErrorMsg('Вкажіть назву для нової схеми нарахування очок.');
      return;
    }

    onCreate({
      title: cleanTitle,
      sportPresetId: presetId || 'preset-custom',
      sportName: sportName.trim() || 'Турнір',
      winPoints: Number.isFinite(winPoints) ? winPoints : 0,
      drawPoints: Number.isFinite(drawPoints) ? drawPoints : 0,
      lossPoints: Number.isFinite(lossPoints) ? lossPoints : 0,
      tiebreaker,
      teams: activeDrafts,
      saveCustomPresetName:
        schemeChanged && saveCustomScheme && customSchemeName.trim()
          ? customSchemeName.trim()
          : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-tournament-title"
    >
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h2
            id="create-tournament-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            Новий турнір
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити форму створення турніру"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col min-h-0 flex-1 overflow-hidden"
        >
          <div className="overflow-y-auto p-5 space-y-5 flex-1">
          {lastTournament && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3.5">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Швидкий старт на основі останнього: <strong className="text-slate-900 dark:text-white">{lastTournament.title}</strong>
              </div>
              <button
                type="button"
                onClick={handleRepeatLast}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Повторити минулий турнір</span>
              </button>
            </div>
          )}

          {/* Title & Preset */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="tournament-title"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Назва турніру
              </label>
              <div className="relative flex items-center">
                <input
                  id="tournament-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleManuallyEdited(true);
                  }}
                  placeholder="Введіть власну назву турніру"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-10 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {title.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitle('');
                      setTitleManuallyEdited(true);
                    }}
                    aria-label="Очистити назву турніру"
                    className="absolute right-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="tournament-preset"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Вид спорту (шаблон)
              </label>
              <select
                id="tournament-preset"
                value={presetId}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.winPoints}/{p.drawPoints}/{p.lossPoints})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Team count */}
          <div>
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Кількість команд
            </span>
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              {([2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setTeamCount(cnt)}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    teamCount === cnt
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cnt} команди
                </button>
              ))}
            </div>
          </div>

          {/* Teams Selection */}
          <div className="space-y-3">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Вибір команд
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {teamDrafts.slice(0, teamCount).map((draft, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Команда {idx + 1}
                    </span>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5">
                      <button
                        type="button"
                        disabled={permanentTeams.length === 0}
                        onClick={() =>
                          updateDraft(idx, {
                            mode: 'permanent',
                            permanentTeamId:
                              draft.permanentTeamId ||
                              permanentTeams[0]?.id ||
                              '',
                          })
                        }
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                          draft.mode === 'permanent'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Стала
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDraft(idx, { mode: 'custom' })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          draft.mode === 'custom'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Своя назва
                      </button>
                    </div>
                  </div>

                  {draft.mode === 'permanent' && permanentTeams.length > 0 ? (
                    <select
                      aria-label={`Обрати сталу команду ${idx + 1}`}
                      value={draft.permanentTeamId}
                      onChange={(e) =>
                        updateDraft(idx, { permanentTeamId: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Оберіть команду...</option>
                      {permanentTeams.map((pt) => (
                        <option key={pt.id} value={pt.id}>
                          {pt.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="text"
                        aria-label={`Назва команди ${idx + 1}`}
                        value={draft.customName}
                        onChange={(e) =>
                          updateDraft(idx, { customName: e.target.value })
                        }
                        placeholder={`Назва команди ${idx + 1}`}
                        className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm text-slate-900 dark:text-slate-100"
                      />
                      <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none min-h-[32px]">
                        <input
                          type="checkbox"
                          checked={draft.saveToPermanent}
                          onChange={(e) =>
                            updateDraft(idx, {
                              saveToPermanent: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>Зберегти в список постійних команд</span>
                      </label>
                    </div>
                  )}

                  {draft.members.length > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Copy className="h-3 w-3" />
                      <span>Скопійовано гравців: {draft.members.length}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Points System */}
          <div>
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Система нарахування очок
            </span>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="pts-win"
                  className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                >
                  Перемога
                </label>
                <input
                  id="pts-win"
                  type="number"
                  value={winPoints}
                  onChange={(e) => setWinPoints(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="pts-draw"
                  className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                >
                  Нічия
                </label>
                <input
                  id="pts-draw"
                  type="number"
                  value={drawPoints}
                  onChange={(e) => setDrawPoints(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="pts-loss"
                  className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                >
                  Поразка
                </label>
                <input
                  id="pts-loss"
                  type="number"
                  value={lossPoints}
                  onChange={(e) => setLossPoints(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Tiebreaker Rule */}
          <div>
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Правило розподілу місць при рівності очок
            </span>
            <div className="space-y-2">
              <label
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                  tiebreaker === 'diff_first'
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="radio"
                  name="tiebreaker"
                  checked={tiebreaker === 'diff_first'}
                  onChange={() => setTiebreaker('diff_first')}
                  className="mt-0.5 h-4 w-4 text-blue-600"
                />
                <div className="text-xs leading-relaxed">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    Варіант А: Різниця пріоритетніша
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Очки → Різниця забитих/пропущених → Особисті зустрічі → Забиті
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                  tiebreaker === 'h2h_first'
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="radio"
                  name="tiebreaker"
                  checked={tiebreaker === 'h2h_first'}
                  onChange={() => setTiebreaker('h2h_first')}
                  className="mt-0.5 h-4 w-4 text-blue-600"
                />
                <div className="text-xs leading-relaxed">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    Варіант Б: Особисті зустрічі пріоритетніші
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Очки → Особисті зустрічі → Різниця забитих/пропущених → Забиті
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Save custom scoring scheme */}
          {(() => {
            const selectedPreset = presets.find((p) => p.id === presetId);
            const schemeModified =
              !selectedPreset ||
              selectedPreset.id === 'preset-custom' ||
              selectedPreset.winPoints !== winPoints ||
              selectedPreset.drawPoints !== drawPoints ||
              selectedPreset.lossPoints !== lossPoints ||
              selectedPreset.tiebreaker !== tiebreaker;
            if (!schemeModified) return null;
            return (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveCustomScheme}
                    onChange={(e) => setSaveCustomScheme(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>Зберегти цю схему очок під власною назвою</span>
                </label>
                {saveCustomScheme && (
                  <input
                    type="text"
                    value={customSchemeName}
                    onChange={(e) => setCustomSchemeName(e.target.value)}
                    placeholder="Назва схеми (наприклад: Стрітбол 2/0/0)"
                    aria-label="Назва нової схеми очок"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            );
          })()}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Скасувати
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold text-white shadow-sm transition-colors"
            >
              Створити турнір і 1-й тур
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
