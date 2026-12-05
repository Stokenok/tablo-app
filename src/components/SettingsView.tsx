import React, { useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  GitMerge,
  Layers,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Share2,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { AppData, ThemeMode } from '../types';
import { formatDateTime } from '../domain/presets';
import { isValidAppData, migrateAppData } from '../storage/db';
import {
  clearMemoryAccessToken,
  downloadDriveBackup,
  getMemoryAccessToken,
  listDriveBackups,
  requestDriveAccessToken,
  uploadDriveBackup,
  type DriveBackupFile,
} from '../services/googleDrive';

interface SettingsViewProps {
  appData: AppData;
  activeProfileName: string;
  profilesCount: number;
  onOpenProfiles: () => void;
  onToggleAskOnLaunch: (val: boolean) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onSaveClientId: (clientId: string) => void;
  onRequestRestoreData: (newData: AppData, sourceLabel: string) => void;
  onRequestMergeData: (incomingData: AppData, sourceLabel: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  appData,
  activeProfileName,
  profilesCount,
  onOpenProfiles,
  onToggleAskOnLaunch,
  onChangeTheme,
  onSaveClientId,
  onRequestRestoreData,
  onRequestMergeData,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mergeFileInputRef = useRef<HTMLInputElement>(null);
  const [clientIdDraft, setClientIdDraft] = useState(
    appData.settings.googleClientId
  );
  const [driveConnected, setDriveConnected] = useState<boolean>(
    () => Boolean(getMemoryAccessToken())
  );
  const [driveBackups, setDriveBackups] = useState<DriveBackupFile[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [urlCopied, setUrlCopied] = useState(false);

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyOriginUrl = async () => {
    if (!originUrl) return;
    try {
      await navigator.clipboard.writeText(originUrl);
      setUrlCopied(true);
      setTimeout(() => setUrlCopied(false), 2000);
    } catch {
      setStatusMessage({
        type: 'err',
        text: 'Не вдалося скопіювати адресу автоматично.',
      });
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(appData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `tablo-backup-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: 'ok',
      text: 'Резервну копію JSON завантажено на пристрій.',
    });
  };

  const handleShareDatabaseFile = async () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `tablo-sync-${dateStr}.json`;
    const jsonText = JSON.stringify(appData, null, 2);
    const file = new File([jsonText], fileName, {
      type: 'application/json',
    });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: 'База Табло для обʼєднання',
          text: 'Відкрийте в Табло: Налаштування → Обʼєднати з іншою базою',
          files: [file],
        });
        setStatusMessage({
          type: 'ok',
          text: 'Файл бази підготовлено для надсилання у месенджер.',
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    handleExportJson();
    setStatusMessage({
      type: 'ok',
      text: 'Файл бази завантажено. Надішліть його в Telegram або Viber партнеру по турніру.',
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isValidAppData(parsed)) {
        setStatusMessage({
          type: 'err',
          text: 'Файл не відповідає формату резервної копії Табло.',
        });
        return;
      }
      onRequestRestoreData(migrateAppData(parsed), `JSON-файлу «${file.name}»`);
    } catch {
      setStatusMessage({
        type: 'err',
        text: 'Не вдалося прочитати JSON-файл.',
      });
    }
  };

  const handleMergeJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isValidAppData(parsed)) {
        setStatusMessage({
          type: 'err',
          text: 'Файл не відповідає формату бази Табло.',
        });
        return;
      }
      onRequestMergeData(migrateAppData(parsed), `файлу «${file.name}»`);
    } catch {
      setStatusMessage({
        type: 'err',
        text: 'Не вдалося прочитати JSON-файл для обʼєднання.',
      });
    }
  };

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveClientId(clientIdDraft.trim());
    setStatusMessage({
      type: 'ok',
      text: 'Client ID збережено локально.',
    });
  };

  const handleConnectDrive = async () => {
    setDriveBusy(true);
    setStatusMessage(null);
    try {
      const trimmed = clientIdDraft.trim();
      onSaveClientId(trimmed);
      const token = await requestDriveAccessToken(trimmed);
      setDriveConnected(true);
      const files = await listDriveBackups(token);
      setDriveBackups(files);
      setStatusMessage({
        type: 'ok',
        text: 'Підключено до Google Диску.',
      });
    } catch (err) {
      setDriveConnected(false);
      setStatusMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Помилка підключення до Google Диску.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDisconnectDrive = () => {
    clearMemoryAccessToken();
    setDriveConnected(false);
    setDriveBackups([]);
    setStatusMessage({
      type: 'ok',
      text: 'Сесію Google Диску завершено.',
    });
  };

  const handleRefreshDriveList = async () => {
    const token = getMemoryAccessToken();
    if (!token) {
      await handleConnectDrive();
      return;
    }
    setDriveBusy(true);
    setStatusMessage(null);
    try {
      const files = await listDriveBackups(token);
      setDriveBackups(files);
    } catch (err) {
      setDriveConnected(false);
      setStatusMessage({
        type: 'err',
        text:
          err instanceof Error ? err.message : 'Не вдалося оновити список.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUploadBackup = async () => {
    let token = getMemoryAccessToken();
    setDriveBusy(true);
    setStatusMessage(null);
    try {
      if (!token) {
        token = await requestDriveAccessToken(clientIdDraft.trim());
        setDriveConnected(true);
      }
      const updatedFiles = await uploadDriveBackup(token, appData);
      setDriveBackups(updatedFiles);
      setStatusMessage({
        type: 'ok',
        text: 'Резервну копію збережено на Google Диск (зберігається до 10 останніх копій).',
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text:
          err instanceof Error ? err.message : 'Не вдалося зберегти копію.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreFromDrive = async (file: DriveBackupFile) => {
    const token = getMemoryAccessToken();
    if (!token) {
      setStatusMessage({
        type: 'err',
        text: 'Спочатку авторизуйтесь у Google Диску.',
      });
      return;
    }
    setDriveBusy(true);
    setStatusMessage(null);
    try {
      const loaded = await downloadDriveBackup(token, file.id);
      onRequestRestoreData(
        migrateAppData(loaded),
        `Google Диску (${file.name} від ${formatDateTime(file.createdTime)})`
      );
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Не вдалося завантажити резервну копію.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Налаштування та Бекап
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Тема оформлення, локальний експорт даних та синхронізація резервних копій у Google Диск.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            statusMessage.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Profiles & Theme Row */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <span>Профілі активностей ({profilesCount})</span>
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Кожен профіль має власні команди, гравців та турніри. Зараз активний:{' '}
              <strong className="text-slate-900 dark:text-white">
                {activeProfileName}
              </strong>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenProfiles}
            className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white whitespace-nowrap transition-colors"
          >
            Керувати профілями
          </button>
        </div>

        <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={appData.settings.askProfileOnLaunch}
            onChange={(e) => onToggleAskOnLaunch(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Запитувати вибір профілю при запуску застосунку</span>
        </label>
      </section>

      {/* Theme Section */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Оформлення
        </h2>
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 max-w-md">
          {(
            [
              { id: 'light', label: 'Світла', Icon: Sun },
              { id: 'dark', label: 'Темна', Icon: Moon },
              { id: 'system', label: 'Системна', Icon: Monitor },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTheme(id)}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                appData.settings.theme === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Cross-phone Smart Merge */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GitMerge className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <span>Обʼєднання баз між телефонами</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Найпростіший спосіб мати спільну базу без серверів: якщо ви записали 4 гри, а інший учасник — 2 гри без вас, він надсилає свій файл у Telegram/Viber, а ви натискаєте <strong>«Обʼєднати з базою»</strong>. Ваші ігри залишаться, а відсутні ігри та рахунки додадуться.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleShareDatabaseFile()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Share2 className="h-4 w-4" />
            <span>Поділитися базою</span>
          </button>

          <input
            ref={mergeFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleMergeJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => mergeFileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/60 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <GitMerge className="h-4 w-4" />
            <span>Обʼєднати з іншою базою</span>
          </button>
        </div>
      </section>

      {/* Install on Phone (PWA & APK Guide) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <span>Встановлення та оновлення на телефоні (PWA / APK)</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Застосунок працює офлайн та встановлюється як окрема програма на телефон.
          </p>
        </div>

        <PWAInstallButton showWhenUnavailable />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              1. Швидко на Android / iPhone
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Відкрийте сайт у <strong>Chrome</strong> на Android, натисніть меню <strong>⋮ → «Встановити додаток»</strong>. Chrome встановить окремий офлайн-застосунок (WebAPK).
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              2. Генерація .apk через PWABuilder
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Опублікуйте застосунок на відкритий хостинг (Cloud Run, Vercel, Netlify) і вставте URL у{' '}
              <a
                href="https://www.pwabuilder.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
              >
                <span>pwabuilder.com</span>
                <ExternalLink className="h-3 w-3" />
              </a>{' '}
              → <strong>Package for Stores → Android</strong>.
            </p>
            {originUrl && !originUrl.includes('ais-dev-') && !originUrl.includes('localhost') && (
              <div className="flex items-center gap-2 pt-0.5">
                <code className="flex-1 truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono-nums text-slate-700 dark:text-slate-300">
                  {originUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyOriginUrl()}
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0"
                >
                  {urlCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Скопійовано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Копіювати</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
            Як оновити APK без втрати зіграних турнірів
          </div>
          <ul className="text-xs text-amber-900/90 dark:text-amber-200/90 space-y-1 list-disc list-inside leading-relaxed">
            <li>
              <strong>Якщо адреса (URL) та сама:</strong> просто розгорніть нову версію на тому ж домені — APK з PWABuilder підтягне оновлення автоматично при наступному відкритті, а старі турніри перенесуться без втрат.
            </li>
            <li>
              <strong>Перед встановленням нового APK або зміною адреси:</strong> натисніть нижче <strong>«Експортувати JSON»</strong> і збережіть файл. Якщо новий APK встановиться начисто, натисніть <strong>«Замінити з JSON»</strong> або <strong>«Обʼєднати з іншою базою»</strong>.
            </li>
          </ul>
        </div>
      </section>

      {/* Local JSON Backup */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Локальний бекап (JSON)
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Працює повністю без інтернету. Усі турніри, гравці, команди та налаштування в одному файлі.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Експортувати JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>Замінити з JSON</span>
          </button>
        </div>
      </section>

      {/* Google Drive Integration (GIS OAuth 2.0 + drive.file) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cloud className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <span>Резервне копіювання у Google Диск</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Використовує доступ лише до файлів цього застосунку (scope <code className="font-mono-nums text-xs">drive.file</code>) та зберігає до 10 останніх резервних копій у папці <span className="font-semibold">Tablo_Tournament_Backups</span>.
          </p>
        </div>

        <form onSubmit={handleSaveClientId} className="space-y-2.5">
          <label
            htmlFor="google-client-id"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
          >
            Google Cloud OAuth Client ID (вебзастосунок)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="google-client-id"
              type="text"
              value={clientIdDraft}
              onChange={(e) => setClientIdDraft(e.target.value)}
              placeholder="1234567890-xxxxx.apps.googleusercontent.com"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-nums text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Зберегти ID
            </button>
          </div>
          {originUrl && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Додайте <code className="font-mono-nums">{originUrl}</code> у дозволені JavaScript-джерела (Authorized JavaScript origins) у Google Cloud Console.
            </p>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!driveConnected ? (
            <button
              type="button"
              disabled={driveBusy}
              onClick={handleConnectDrive}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>Увійти через Google</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleUploadBackup}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <CloudUpload className="h-4 w-4" />
                <span>{driveBusy ? 'Синхронізація...' : 'Зберегти бекап зараз'}</span>
              </button>
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleRefreshDriveList}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Оновити список</span>
              </button>
              <button
                type="button"
                onClick={handleDisconnectDrive}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-red-600 inline-flex items-center gap-1.5"
              >
                <LogOut className="h-4 w-4" />
                <span>Вийти</span>
              </button>
            </>
          )}
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-medium ${
              statusMessage.type === 'ok'
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {driveConnected && (
          <div className="pt-2 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Останні резервні копії на Google Диску (макс. 10)
            </h3>
            {driveBackups.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                У папці ще немає резервних копій. Натисніть «Зберегти бекап зараз».
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {driveBackups.map((file) => (
                  <div
                    key={file.id}
                    className="p-3.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                        {formatDateTime(file.createdTime)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={() => handleRestoreFromDrive(file)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Відновити</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
