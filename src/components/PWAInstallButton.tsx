import React, { useState } from 'react';
import { Download, Smartphone, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  showWhenUnavailable?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showWhenUnavailable = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (showWhenUnavailable) {
      return (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>Застосунок уже встановлено і працює в окремому вікні</span>
        </div>
      );
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors whitespace-nowrap ${
          compact ? 'min-h-[38px] px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Встановити застосунок</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold transition-colors whitespace-nowrap ${
            compact
              ? 'min-h-[38px] px-3 text-xs'
              : 'min-h-[44px] px-4 py-2 text-sm'
          }`}
        >
          <Share className="h-4 w-4 shrink-0" />
          <span>Як встановити на iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-pwa-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Встановлення на iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Закрити інструкцію"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li>
                  Відкрийте застосунок у <strong>Safari</strong> та натисніть кнопку{' '}
                  <strong>Поділитися</strong>.
                </li>
                <li>
                  Прокрутіть меню вниз і виберіть{' '}
                  <strong>На початковий екран</strong>.
                </li>
                <li>Натисніть <strong>Додати</strong> — іконка зʼявиться серед програм.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold"
              >
                Зрозуміло
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (showWhenUnavailable) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
        Кнопка швидкого встановлення зʼявляється автоматично, коли сторінку відкрито напряму в Chrome на Android (не у вікні попереднього перегляду).
      </div>
    );
  }

  return null;
};
