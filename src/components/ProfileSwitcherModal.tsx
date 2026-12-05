import React, { useState } from 'react';
import { Check, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import type {
  PermanentTeam,
  Player,
  SportPreset,
  SportProfile,
  Tournament,
} from '../types';

interface ProfileSwitcherModalProps {
  open: boolean;
  isLaunchMode?: boolean;
  profiles: SportProfile[];
  activeProfileId: string;
  presets: SportPreset[];
  tournaments: Tournament[];
  players: Player[];
  permanentTeams: PermanentTeam[];
  askProfileOnLaunch: boolean;
  onToggleAskOnLaunch: (val: boolean) => void;
  onSelectProfile: (profileId: string) => void;
  onCreateProfile: (input: {
    name: string;
    sportName: string;
    defaultPresetId: string;
  }) => void;
  onRenameProfile: (profileId: string, name: string) => void;
  onDeleteProfile: (profile: SportProfile) => void;
  onClose: () => void;
}

export const ProfileSwitcherModal: React.FC<ProfileSwitcherModalProps> = ({
  open,
  isLaunchMode = false,
  profiles,
  activeProfileId,
  presets,
  tournaments,
  players,
  permanentTeams,
  askProfileOnLaunch,
  onToggleAskOnLaunch,
  onSelectProfile,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
  onClose,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPresetId, setNewPresetId] = useState(
    presets[0]?.id ?? 'preset-basketball'
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  if (!open) return null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const preset = presets.find((p) => p.id === newPresetId);
    const sportLabel =
      preset && preset.id !== 'preset-custom' ? preset.name : clean;
    onCreateProfile({
      name: clean,
      sportName: sportLabel,
      defaultPresetId: newPresetId,
    });
    setNewName('');
    setShowCreate(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="profile-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                {isLaunchMode
                  ? 'Оберіть профіль / активність'
                  : 'Профілі видів спорту'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Команди, гравці, турніри й рейтинги повністю ізольовані в межах кожного профілю.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вибір профілю"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          <div className="space-y-2.5">
            {profiles.map((profile) => {
              const isSelected = profile.id === activeProfileId;
              const tourCount = tournaments.filter(
                (t) => t.profileId === profile.id
              ).length;
              const teamCount = permanentTeams.filter(
                (t) => t.profileId === profile.id
              ).length;
              const playerCount = players.filter(
                (p) => p.profileId === profile.id
              ).length;
              const preset = presets.find((p) => p.id === profile.defaultPresetId);
              const isEditing = editingId === profile.id;

              return (
                <div
                  key={profile.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-500'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        aria-label="Редагувати назву профілю"
                        className="flex-1 min-h-[40px] rounded-lg border border-blue-500 bg-white dark:bg-slate-900 px-3 text-sm font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (editingName.trim()) {
                            onRenameProfile(profile.id, editingName.trim());
                          }
                          setEditingId(null);
                        }}
                        aria-label="Зберегти назву профілю"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-blue-600 text-white"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Скасувати"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProfile(profile.id);
                          onClose();
                        }}
                        className="flex-1 text-left min-w-0 py-0.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                            {profile.name}
                          </span>
                          {isSelected && (
                            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                              · Активний
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                          {tourCount} турн. · {teamCount} ком. · {playerCount} гравц.
                          {preset
                            ? ` · Схема ${preset.winPoints}/${preset.drawPoints}/${preset.lossPoints}`
                            : ''}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(profile.id);
                            setEditingName(profile.name);
                          }}
                          aria-label={`Перейменувати профіль ${profile.name}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {profiles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteProfile(profile)}
                            aria-label={`Видалити профіль ${profile.name}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!showCreate ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="w-full min-h-[44px] rounded-xl border border-dashed border-blue-400 dark:border-blue-600 text-xs sm:text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Додати нову активність (профіль)</span>
            </button>
          ) : (
            <form
              onSubmit={handleCreateSubmit}
              className="rounded-xl border border-blue-200 dark:border-blue-900 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3"
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Новий профіль (активність)
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Назва профілю
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Наприклад: Волейбол (вівторок) або Настільний теніс"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Схема нарахування очок за замовчуванням
                </label>
                <select
                  value={newPresetId}
                  onChange={(e) => setNewPresetId(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.winPoints}/{p.drawPoints}/{p.lossPoints})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  Створити профіль
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={askProfileOnLaunch}
              onChange={(e) => onToggleAskOnLaunch(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>Запитувати профіль при вході</span>
          </label>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold"
          >
            {isLaunchMode ? 'Продовжити' : 'Готово'}
          </button>
        </div>
      </div>
    </div>
  );
};
