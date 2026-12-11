import React, { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import type {
  CumulativePlayerStat,
  CumulativeTeamStat,
  StandingRow,
  TournamentPlayerRow,
} from '../types';
import { formatShortDate, sanitizeShareFileName } from '../domain/presets';

export type SharePayload =
  | {
      kind: 'standings';
      title: string;
      subtitle: string;
      dateLabel?: string;
      rows: StandingRow[];
      teamPlayersMap?: Record<string, string[]>;
      textSummary: string;
      fileName: string;
    }
  | {
      kind: 'stats';
      mode: 'players' | 'teams';
      title: string;
      subtitle: string;
      dateLabel?: string;
      rows: Array<CumulativePlayerStat | CumulativeTeamStat>;
      textSummary: string;
      fileName: string;
    }
  | {
      kind: 'tournamentPlayers';
      title: string;
      subtitle: string;
      dateLabel?: string;
      rows: TournamentPlayerRow[];
      textSummary: string;
      fileName: string;
    }
  | {
      kind: 'matches';
      title: string;
      subtitle: string;
      dateLabel?: string;
      rows: Array<{
        id: string;
        matchNumber: number;
        roundNumber: number;
        homeName: string;
        awayName: string;
        homeScore: number;
        awayScore: number;
      }>;
      textSummary: string;
      fileName: string;
    };

interface ShareModalProps {
  payload: SharePayload | null;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ payload, onClose }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!payload) return null;

  const safeFileName =
    sanitizeShareFileName(payload.fileName) ||
    `Табло — ${formatShortDate(new Date().toISOString())}`;
  const cardDateLabel =
    payload.dateLabel ?? formatShortDate(new Date().toISOString());
  const cardKindLabel =
    payload.kind === 'standings'
      ? 'Табло · Турнірна таблиця'
      : payload.kind === 'matches'
        ? 'Табло · Зіграні матчі'
        : payload.kind === 'tournamentPlayers'
          ? 'Табло · Результати гравців'
          : payload.mode === 'players'
            ? 'Табло · Статистика гравців'
            : 'Табло · Статистика команд';

  const generateDataUrl = async (): Promise<string> => {
    if (!cardRef.current) throw new Error('Картка недоступна');
    return toPng(cardRef.current, {
      pixelRatio: 2,
      cacheBust: true,
      backgroundColor: '#0f172a',
    });
  };

  const handleDownloadPng = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const dataUrl = await generateDataUrl();
      const link = document.createElement('a');
      link.download = `${safeFileName}.png`;
      link.href = dataUrl;
      link.click();
      setStatusMsg(`Зображення «${safeFileName}.png» збережено.`);
    } catch {
      setStatusMsg('Не вдалося згенерувати зображення.');
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const dataUrl = await generateDataUrl();
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `${safeFileName}.png`, {
        type: 'image/png',
      });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: payload.title,
          text: payload.subtitle,
          files: [file],
        });
        setStatusMsg('Готово до відправки.');
      } else {
        // Fallback: direct PNG download
        const link = document.createElement('a');
        link.download = `${safeFileName}.png`;
        link.href = dataUrl;
        link.click();
        setStatusMsg(`Файл «${safeFileName}.png» завантажено.`);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setStatusMsg(null);
      } else {
        setStatusMsg('Помилка під час підготовки зображення.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(payload.textSummary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg('Не вдалося скопіювати текст.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3
            id="share-modal-title"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            Експорт картки для месенджерів
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно шерингу"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 bg-slate-100 dark:bg-slate-950 overflow-x-auto">
          {/* Clean Export Card (no UI buttons inside) */}
          <div
            ref={cardRef}
            className="min-w-[540px] rounded-2xl bg-slate-900 text-slate-100 p-7 border border-slate-800 shadow-lg"
          >
            <div className="flex items-end justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-blue-400">
                  {cardKindLabel}
                </p>
                <h4 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
                  {payload.title}
                </h4>
                <p className="mt-1 text-xs text-slate-400">{payload.subtitle}</p>
              </div>
              <div className="text-right text-xs text-slate-400 font-mono-nums shrink-0">
                {cardDateLabel}
              </div>
            </div>

            {payload.kind === 'standings' ? (
              <table className="w-full mt-4 text-left border-collapse">
                <thead>
                  <tr className="text-[11px] font-semibold text-slate-400 border-b border-slate-800">
                    <th className="py-2 pr-2 w-8">#</th>
                    <th className="py-2 pr-3">Команда</th>
                    <th className="py-2 px-2 text-center">І</th>
                    <th className="py-2 px-2 text-center">В</th>
                    <th className="py-2 px-2 text-center">Н</th>
                    <th className="py-2 px-2 text-center">П</th>
                    <th className="py-2 px-2 text-center">З-П</th>
                    <th className="py-2 px-2 text-center">Різн.</th>
                    <th className="py-2 pl-2 text-right">О</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-sm">
                  {payload.rows.map((row) => {
                    const regularPlayers =
                      payload.teamPlayersMap?.[row.teamId] ?? [];
                    return (
                      <tr key={row.teamId}>
                        <td className="py-2.5 pr-2 font-mono-nums font-bold text-slate-400">
                          {row.rank}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-white">
                            {row.teamName}
                          </div>
                          {regularPlayers.length > 0 && (
                            <div className="mt-0.5 text-[11px] font-normal leading-snug text-slate-400">
                              {regularPlayers.join(', ')}
                            </div>
                          )}
                        </td>
                      <td className="py-2.5 px-2 text-center font-mono-nums text-slate-300">
                        {row.played}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-nums text-emerald-400">
                        {row.wins}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-nums text-slate-300">
                        {row.draws}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-nums text-rose-400">
                        {row.losses}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-nums text-slate-300">
                        {row.goalsFor}-{row.goalsAgainst}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-nums text-slate-300">
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-nums font-bold text-blue-400 text-base">
                        {row.points}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : payload.kind === 'matches' ? (
              <div className="mt-4 divide-y divide-slate-800/80">
                {payload.rows.map((m) => {
                  const homeWon = m.homeScore > m.awayScore;
                  const awayWon = m.awayScore > m.homeScore;
                  return (
                    <div
                      key={m.id}
                      className="py-2.5 flex items-center gap-3 text-sm"
                    >
                      <span className="font-mono-nums text-xs text-slate-400 w-16 shrink-0">
                        #{m.matchNumber} · Т{m.roundNumber}
                      </span>
                      <span
                        className={`flex-1 text-right truncate ${
                          homeWon ? 'font-bold text-white' : 'text-slate-300'
                        }`}
                      >
                        {m.homeName}
                      </span>
                      <span className="font-mono-nums font-bold px-2.5 py-0.5 rounded-md bg-slate-800 text-white shrink-0">
                        {m.homeScore} : {m.awayScore}
                      </span>
                      <span
                        className={`flex-1 text-left truncate ${
                          awayWon ? 'font-bold text-white' : 'text-slate-300'
                        }`}
                      >
                        {m.awayName}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : payload.kind === 'tournamentPlayers' ? (
              <table className="w-full mt-4 text-left border-collapse">
                <thead>
                  <tr className="text-[11px] font-semibold text-slate-400 border-b border-slate-800">
                    <th className="py-2 pr-2 w-8">#</th>
                    <th className="py-2 pr-3">Гравець</th>
                    <th className="py-2 px-2">Команда</th>
                    <th className="py-2 px-2 text-center">І</th>
                    <th className="py-2 px-2 text-center">В/Н/П</th>
                    <th className="py-2 px-2 text-center">Різн.</th>
                    <th className="py-2 px-2 text-center">% Пер.</th>
                    <th className="py-2 px-2 text-center">О</th>
                    <th className="py-2 pl-2 text-right">Рейт.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-sm">
                  {payload.rows.map((row, idx) => (
                    <tr key={row.playerId}>
                      <td className="py-2 pr-2 font-mono-nums font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-white">
                        {row.playerName}
                      </td>
                      <td className="py-2 px-2 text-xs text-slate-300 max-w-[140px] truncate">
                        {row.teamsLabel}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                        {row.played}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                        {row.wins}/{row.draws}/{row.losses}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums text-emerald-400">
                        {row.winRate}%
                      </td>
                      <td className="py-2 px-2 text-center font-mono-nums font-bold text-white">
                        {row.points}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-nums font-bold text-blue-400">
                        {row.rating > 0 ? `+${row.rating}` : row.rating}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full mt-4 text-left border-collapse">
                <thead>
                  <tr className="text-[11px] font-semibold text-slate-400 border-b border-slate-800">
                    <th className="py-2 pr-2 w-8">#</th>
                    <th className="py-2 pr-3">
                      {payload.mode === 'players' ? 'Гравець' : 'Команда'}
                    </th>
                    {payload.mode === 'players' && (
                      <th className="py-2 px-2 text-center">Рейт.</th>
                    )}
                    <th className="py-2 px-2 text-center">Т</th>
                    <th className="py-2 px-2 text-center">І</th>
                    <th className="py-2 px-2 text-center">В/Н/П</th>
                    <th className="py-2 px-2 text-center">Різн.</th>
                    <th className="py-2 px-2 text-center">% Пер.</th>
                    <th className="py-2 pl-2 text-right">Очки</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-sm">
                  {payload.rows.map((row, idx) => {
                    const name = 'playerName' in row ? row.playerName : row.teamName;
                    return (
                      <tr key={'playerId' in row ? row.playerId : row.teamKey}>
                        <td className="py-2 pr-2 font-mono-nums font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 pr-3 font-semibold text-white">
                          {name}
                        </td>
                        {payload.mode === 'players' && 'rating' in row && (
                          <td className="py-2 px-2 text-center font-mono-nums font-bold text-blue-400">
                            {row.rating > 0 ? `+${row.rating}` : row.rating}
                          </td>
                        )}
                        <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                          {row.tournamentsCount}
                        </td>
                        <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                          {row.played}
                        </td>
                        <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                          {row.wins}/{row.draws}/{row.losses}
                        </td>
                        <td className="py-2 px-2 text-center font-mono-nums text-slate-300">
                          {row.diff > 0 ? `+${row.diff}` : row.diff}
                        </td>
                        <td className="py-2 px-2 text-center font-mono-nums text-emerald-400">
                          {row.winRate}%
                        </td>
                        <td className="py-2 pl-2 text-right font-mono-nums font-bold text-blue-400">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {statusMsg ?? `Назва файлу: «${safeFileName}.png»`}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Скопійовано</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Скопіювати текстом</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadPng}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>Завантажити PNG</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleNativeShare}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Share2 className="h-4 w-4" />
              <span>{busy ? 'Генерація...' : 'Поділитися'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
