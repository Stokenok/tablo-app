import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Layers, X } from 'lucide-react';
import type { SportProfile, Tournament } from '../types';

interface MoveTournamentModalProps {
  open: boolean;
  tournament: Tournament | null;
  profiles: SportProfile[];
  onClose: () => void;
  onConfirmMove: (opts: {
    tournamentId: string;
    targetProfileId: string;
    updateSportName: boolean;
    switchToTargetProfile: boolean;
  }) => void;
}

export const MoveTournamentModal: React.FC<MoveTournamentModalProps> = ({
  open,
  tournament,
  profiles,
  onClose,
  onConfirmMove,
}) => {
  const otherProfiles = tournament
    ? profiles.filter((p) => p.id !== tournament.profileId)
    : [];
  const sourceProfile = tournament
    ? profiles.find((p) => p.id === tournament.profileId)
    : undefined;

  const [targetProfileId, setTargetProfileId] = useState<string>('');
  const [updateSportName, setUpdateSportName] = useState<boolean>(true);
  const [switchToTargetProfile, setSwitchToTargetProfile] =
    useState<boolean>(true);

  useEffect(() => {
    if (!open || !tournament) return;
    const candidates = profiles.filter((p) => p.id !== tournament.profileId);
    const first = candidates[0];
    setTargetProfileId(first?.id ?? '');
    setUpdateSportName(true);
    setSwitchToTargetProfile(true);
  }, [open, tournament, profiles]);

  if (!open || !tournament) return null;

  const selectedTarget = otherProfiles.find((p) => p.id === targetProfileId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTarget) return;
    onConfirmMove({
      tournamentId: tournament.id,
      targetProfileId: selectedTarget.id,
      updateSportName,
      switchToTargetProfile,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-tournament-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="move-tournament-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Перенести турнір в інший профіль
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {tournament.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити перенесення турніру"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {otherProfiles.length === 0 ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              Наразі у вас створено лише один профіль. Спочатку додайте інший профіль через перемикач профілів у шапці («+ Додати нову активність»).
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  З профілю «{sourceProfile?.name ?? 'Поточний'}» перенести в:
                </div>
                <div className="space-y-2 max-h-[240px] overflow-y-auto">
                  {otherProfiles.map((prof) => {
                    const selected = prof.id === targetProfileId;
                    return (
                      <label
                        key={prof.id}
                        className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name="targetProfile"
                          value={prof.id}
                          checked={selected}
                          onChange={() => setTargetProfileId(prof.id)}
                          className="h-4 w-4 text-blue-600"
                        />
                        <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {prof.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Вид спорту: {prof.sportName}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {selectedTarget && (
                <div className="space-y-2.5 pt-1">
                  {selectedTarget.sportName !== tournament.sportName && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={updateSportName}
                        onChange={(e) => setUpdateSportName(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span>
                        Оновити мітку виду спорту в турнірі на «{selectedTarget.sportName}»
                      </span>
                    </label>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={switchToTargetProfile}
                      onChange={(e) => setSwitchToTargetProfile(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>
                      Одразу перейти в профіль «{selectedTarget.name}»
                    </span>
                  </label>
                </div>
              )}

              <p className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Турнір, усі його матчі та привʼязані команди й гравці (якщо вони не грали в інших турнірах цього профілю) зникнуть зі старого профілю і зʼявляться в обраному.
              </p>
            </>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Скасувати
            </button>
            {otherProfiles.length > 0 && (
              <button
                type="submit"
                disabled={!selectedTarget}
                className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
              >
                <ArrowRightLeft className="h-4 w-4" />
                <span>Перенести турнір</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
