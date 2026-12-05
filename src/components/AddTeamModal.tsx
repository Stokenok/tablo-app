import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { PermanentTeam, Tournament } from '../types';

export interface AddTeamInput {
  mode: 'permanent' | 'custom';
  permanentTeamId: string;
  customName: string;
  saveToPermanent: boolean;
}

interface AddTeamModalProps {
  open: boolean;
  tournament: Tournament;
  permanentTeams: PermanentTeam[];
  onClose: () => void;
  onAddTeam: (input: AddTeamInput) => void;
}

export const AddTeamModal: React.FC<AddTeamModalProps> = ({
  open,
  tournament,
  permanentTeams,
  onClose,
  onAddTeam,
}) => {
  const existingNamesLower = new Set(
    tournament.teams.map((t) => t.name.trim().toLowerCase())
  );
  const existingPermIds = new Set(
    tournament.teams.map((t) => t.permanentTeamId).filter(Boolean) as string[]
  );

  const availablePermanent = permanentTeams.filter(
    (pt) =>
      !existingPermIds.has(pt.id) &&
      !existingNamesLower.has(pt.name.trim().toLowerCase())
  );

  const [mode, setMode] = useState<'permanent' | 'custom'>(
    availablePermanent.length > 0 ? 'permanent' : 'custom'
  );
  const [permanentTeamId, setPermanentTeamId] = useState<string>(
    availablePermanent[0]?.id ?? ''
  );
  const [customName, setCustomName] = useState('');
  const [saveToPermanent, setSaveToPermanent] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const hasAvail = availablePermanent.length > 0;
    setMode(hasAvail ? 'permanent' : 'custom');
    setPermanentTeamId(availablePermanent[0]?.id ?? '');
    setCustomName('');
    setSaveToPermanent(true);
    setErrorMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tournament.id]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let resolvedName = '';
    if (mode === 'permanent') {
      const found = availablePermanent.find((pt) => pt.id === permanentTeamId);
      resolvedName = found?.name.trim() ?? '';
    } else {
      resolvedName = customName.trim();
    }

    if (!resolvedName) {
      setErrorMsg('Оберіть або введіть назву нової команди.');
      return;
    }

    if (existingNamesLower.has(resolvedName.toLowerCase())) {
      setErrorMsg(`Команда «${resolvedName}» вже бере участь у цьому турнірі.`);
      return;
    }

    onAddTeam({
      mode,
      permanentTeamId,
      customName: resolvedName,
      saveToPermanent: mode === 'custom' ? saveToPermanent : false,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-team-modal-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="add-team-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              Додати команду в турнір
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Додасть ігри нової команди в кожен тур. Рахунок зіграних матчів збережеться.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити додавання команди"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              disabled={availablePermanent.length === 0}
              onClick={() => {
                setMode('permanent');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors disabled:opacity-40 ${
                mode === 'permanent'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Зі списку сталих
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('custom');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                mode === 'custom'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Нова команда
            </button>
          </div>

          {mode === 'permanent' && availablePermanent.length > 0 ? (
            <div>
              <label
                htmlFor="add-team-permanent-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Оберіть постійну команду
              </label>
              <select
                id="add-team-permanent-select"
                value={permanentTeamId}
                onChange={(e) => {
                  setPermanentTeamId(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {availablePermanent.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="add-team-custom-name"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Назва нової команди
                </label>
                <input
                  id="add-team-custom-name"
                  type="text"
                  autoFocus
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Наприклад: Орли"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none min-h-[36px]">
                <input
                  type="checkbox"
                  checked={saveToPermanent}
                  onChange={(e) => setSaveToPermanent(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Зберегти в список постійних команд</span>
              </label>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Скасувати
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold text-white inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>Додати в турнір</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
