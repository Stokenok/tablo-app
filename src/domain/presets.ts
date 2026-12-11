import type { SportPreset, SportProfile } from '../types';

export const BUILT_IN_PRESETS: SportPreset[] = [
  {
    id: 'preset-basketball',
    name: 'Баскетбол',
    winPoints: 2,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    isBuiltIn: true,
  },
  {
    id: 'preset-football',
    name: 'Футбол',
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'h2h_first',
    isBuiltIn: true,
  },
  {
    id: 'preset-tennis',
    name: 'Теніс',
    winPoints: 1,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    isBuiltIn: true,
  },
  {
    id: 'preset-custom',
    name: 'Свій варіант',
    winPoints: 2,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    isBuiltIn: true,
  },
];

export const DEFAULT_PROFILES: SportProfile[] = [
  {
    id: 'prof-basketball',
    name: 'Баскетбол',
    sportName: 'Баскетбол',
    defaultPresetId: 'preset-basketball',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'prof-football',
    name: 'Футбол',
    sportName: 'Футбол',
    defaultPresetId: 'preset-football',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const UKRAINIAN_WEEKDAYS = [
  'Неділя',
  'Понеділок',
  'Вівторок',
  'Середа',
  'Четвер',
  'Пʼятниця',
  'Субота',
];

export function formatDefaultTournamentTitle(
  sportName: string,
  date: Date = new Date()
): string {
  const dayName = UKRAINIAN_WEEKDAYS[date.getDay()] ?? 'Четвер';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const cleanSport = sportName.trim() || 'Турнір';
  return `${dayName} • ${dd}.${mm} • ${cleanSport}`;
}

export function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
}

export function sanitizeShareFileName(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildShareFileName(
  kindLabel: string,
  dateLabel: string,
  detail?: string
): string {
  const cleanKind = kindLabel.trim();
  const cleanDate = dateLabel.trim();
  const cleanDetail = detail?.trim();
  const base = cleanDetail
    ? `${cleanKind} (${cleanDetail}) — ${cleanDate}`
    : `${cleanKind} — ${cleanDate}`;
  return sanitizeShareFileName(base);
}
