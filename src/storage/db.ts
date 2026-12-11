import type {
  AppData,
  PermanentTeam,
  Player,
  SportPreset,
  SportProfile,
  Tournament,
} from '../types';
import { BUILT_IN_PRESETS, DEFAULT_PROFILES } from '../domain/presets';
import { generateNextRound } from '../domain/scheduler';
import { syncTournamentTeamNames } from '../domain/standings';

const STORAGE_KEY = 'tablo_app_data_v1';
const IDB_NAME = 'tablo_offline_db';
const IDB_STORE = 'state';
const IDB_KEY = 'app_data';

export function makeUid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSeedData(): AppData {
  const now = new Date();
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();

  const profiles: SportProfile[] = DEFAULT_PROFILES.map((p) => ({
    ...p,
    createdAt: tenDaysAgo,
  }));

  const basketballPlayers: Player[] = [
    { id: 'pl-1', profileId: 'prof-basketball', name: 'Олександр Коваль', note: 'Розігруючий', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-2', profileId: 'prof-basketball', name: 'Максим Савченко', note: 'Снайпер', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-3', profileId: 'prof-basketball', name: 'Дмитро Бондар', note: 'Форвард', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-4', profileId: 'prof-basketball', name: 'Артем Ткаченко', note: 'Центровий', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-5', profileId: 'prof-basketball', name: 'Владислав Мельник', note: 'Універсал', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-6', profileId: 'prof-basketball', name: 'Ігор Литвин', note: 'Захист', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-7', profileId: 'prof-basketball', name: 'Назар Шевчук', note: 'Напад', isActive: true, createdAt: tenDaysAgo },
    { id: 'pl-8', profileId: 'prof-basketball', name: 'Богдан Кравчук', note: 'Центровий', isActive: true, createdAt: tenDaysAgo },
  ];

  const footballPlayers: Player[] = [
    { id: 'fpl-1', profileId: 'prof-football', name: 'Тарас Гнатюк', note: 'Нападник', isActive: true, createdAt: tenDaysAgo },
    { id: 'fpl-2', profileId: 'prof-football', name: 'Роман Павленко', note: 'Півзахист', isActive: true, createdAt: tenDaysAgo },
    { id: 'fpl-3', profileId: 'prof-football', name: 'Євген Демченко', note: 'Захисник', isActive: true, createdAt: tenDaysAgo },
    { id: 'fpl-4', profileId: 'prof-football', name: 'Денис Поліщук', note: 'Воротар', isActive: true, createdAt: tenDaysAgo },
    { id: 'fpl-5', profileId: 'prof-football', name: 'Юрій Марченко', note: 'Вінгер', isActive: true, createdAt: tenDaysAgo },
    { id: 'fpl-6', profileId: 'prof-football', name: 'Кирило Самойленко', note: 'Опорник', isActive: true, createdAt: tenDaysAgo },
  ];

  const basketballPermanentTeams: PermanentTeam[] = [
    { id: 'pt-1', profileId: 'prof-basketball', name: 'Сокіл', createdAt: tenDaysAgo },
    { id: 'pt-2', profileId: 'prof-basketball', name: 'Дніпро', createdAt: tenDaysAgo },
    { id: 'pt-3', profileId: 'prof-basketball', name: 'Леви', createdAt: tenDaysAgo },
    { id: 'pt-4', profileId: 'prof-basketball', name: 'Атлант', createdAt: tenDaysAgo },
  ];

  const footballPermanentTeams: PermanentTeam[] = [
    { id: 'fpt-1', profileId: 'prof-football', name: 'Карпати', createdAt: tenDaysAgo },
    { id: 'fpt-2', profileId: 'prof-football', name: 'Арсенал', createdAt: tenDaysAgo },
    { id: 'fpt-3', profileId: 'prof-football', name: 'Чайка', createdAt: tenDaysAgo },
  ];

  const bballTeams = [
    {
      id: 'tt-1',
      name: 'Сокіл',
      permanentTeamId: 'pt-1',
      members: [
        { playerId: 'pl-1', playerName: 'Олександр Коваль', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'pl-2', playerName: 'Максим Савченко', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
    {
      id: 'tt-2',
      name: 'Дніпро',
      permanentTeamId: 'pt-2',
      members: [
        { playerId: 'pl-3', playerName: 'Дмитро Бондар', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'pl-4', playerName: 'Артем Ткаченко', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
    {
      id: 'tt-3',
      name: 'Леви',
      permanentTeamId: 'pt-3',
      members: [
        { playerId: 'pl-5', playerName: 'Владислав Мельник', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'pl-6', playerName: 'Ігор Литвин', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
    {
      id: 'tt-4',
      name: 'Атлант',
      permanentTeamId: 'pt-4',
      members: [
        { playerId: 'pl-7', playerName: 'Назар Шевчук', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'pl-8', playerName: 'Богдан Кравчук', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
  ];

  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  let mCounter = 1;
  const round1 = generateNextRound(bballTeams, [], () => `seed-m-${mCounter++}`, rng);
  const sampleScores: Array<[number, number]> = [
    [21, 18],
    [16, 19],
    [22, 14],
  ];
  round1.matches.forEach((m, i) => {
    if (sampleScores[i]) {
      m.homeScore = sampleScores[i][0];
      m.awayScore = sampleScores[i][1];
    }
  });

  const activeTournament: Tournament = {
    id: 'tour-active-1',
    profileId: 'prof-basketball',
    title: 'Четвер • 28.11 • Баскетбол',
    createdAt: now.toISOString(),
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: bballTeams,
    rounds: [round1],
    status: 'active',
  };

  const fballTeams = [
    {
      id: 'ft-1',
      name: 'Карпати',
      permanentTeamId: 'fpt-1',
      members: [
        { playerId: 'fpl-1', playerName: 'Тарас Гнатюк', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'fpl-2', playerName: 'Роман Павленко', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
    {
      id: 'ft-2',
      name: 'Арсенал',
      permanentTeamId: 'fpt-2',
      members: [
        { playerId: 'fpl-3', playerName: 'Євген Демченко', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'fpl-4', playerName: 'Денис Поліщук', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
    {
      id: 'ft-3',
      name: 'Чайка',
      permanentTeamId: 'fpt-3',
      members: [
        { playerId: 'fpl-5', playerName: 'Юрій Марченко', fromMatchNumber: 1, toMatchNumber: null },
        { playerId: 'fpl-6', playerName: 'Кирило Самойленко', fromMatchNumber: 1, toMatchNumber: null },
      ],
    },
  ];

  const completedFootball: Tournament = {
    id: 'tour-hist-1',
    profileId: 'prof-football',
    title: 'Неділя • 24.11 • Футбол',
    createdAt: threeDaysAgo,
    sportPresetId: 'preset-football',
    sportName: 'Футбол',
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'h2h_first',
    teams: fballTeams,
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'fm-1', matchNumber: 1, roundNumber: 1, homeTeamId: 'ft-1', awayTeamId: 'ft-2', homeScore: 3, awayScore: 2 },
          { id: 'fm-2', matchNumber: 2, roundNumber: 1, homeTeamId: 'ft-2', awayTeamId: 'ft-3', homeScore: 1, awayScore: 1 },
          { id: 'fm-3', matchNumber: 3, roundNumber: 1, homeTeamId: 'ft-3', awayTeamId: 'ft-1', homeScore: 2, awayScore: 4 },
        ],
      },
    ],
    status: 'completed',
  };

  return {
    version: 2,
    profiles,
    activeProfileId: 'prof-basketball',
    presets: BUILT_IN_PRESETS,
    players: [...basketballPlayers, ...footballPlayers],
    permanentTeams: [...basketballPermanentTeams, ...footballPermanentTeams],
    tournaments: [activeTournament, completedFootball],
    activeTournamentId: activeTournament.id,
    settings: {
      theme: 'light',
      googleClientId: '',
      askProfileOnLaunch: true,
    },
  };
}

/**
 * Lossless migration from v1 (unprofiled global teams/players) to v2 (sport/activity profiles).
 * Preserves 100% of existing tournaments, matches, teams, and players while splitting Basketball / Football.
 */
export function migrateAppData(raw: unknown): AppData {
  const input = raw as Partial<AppData> & Record<string, unknown>;
  const nowIso = new Date().toISOString();

  // Ensure built-in presets are up to date (e.g. Basketball 2/1/0) without touching custom presets
  const rawPresets = Array.isArray(input.presets) ? (input.presets as SportPreset[]) : [];
  const customPresets = rawPresets.filter(
    (p) => !BUILT_IN_PRESETS.some((bp) => bp.id === p.id)
  );
  const presets: SportPreset[] = [
    ...BUILT_IN_PRESETS.map((bp) => ({ ...bp })),
    ...customPresets,
  ];

  // If already v2 with valid profiles, sanitize missing profileId references safely
  if (
    input.version === 2 &&
    Array.isArray(input.profiles) &&
    input.profiles.length > 0
  ) {
    const profiles = input.profiles as SportProfile[];
    const validProfileIds = new Set(profiles.map((p) => p.id));
    const fallbackProfileId =
      input.activeProfileId && validProfileIds.has(input.activeProfileId)
        ? input.activeProfileId
        : profiles[0].id;

    const players = (Array.isArray(input.players) ? input.players : []).map(
      (p) => ({
        ...p,
        profileId:
          p.profileId && validProfileIds.has(p.profileId)
            ? p.profileId
            : fallbackProfileId,
      })
    );
    const permanentTeams = (
      Array.isArray(input.permanentTeams) ? input.permanentTeams : []
    ).map((t) => ({
      ...t,
      profileId:
        t.profileId && validProfileIds.has(t.profileId)
          ? t.profileId
          : fallbackProfileId,
    }));
    const rawTournaments = (
      Array.isArray(input.tournaments) ? input.tournaments : []
    ).map((t) => ({
      ...t,
      profileId:
        t.profileId && validProfileIds.has(t.profileId)
          ? t.profileId
          : fallbackProfileId,
    }));
    const tournaments = syncTournamentTeamNames(rawTournaments, permanentTeams);

    return {
      version: 2,
      profiles,
      activeProfileId: fallbackProfileId,
      presets,
      players,
      permanentTeams,
      tournaments,
      activeTournamentId:
        typeof input.activeTournamentId === 'string'
          ? input.activeTournamentId
          : tournaments.find((t) => t.profileId === fallbackProfileId)?.id ?? null,
      settings: {
        theme: input.settings?.theme ?? 'light',
        googleClientId: input.settings?.googleClientId ?? '',
        askProfileOnLaunch:
          typeof input.settings?.askProfileOnLaunch === 'boolean'
            ? input.settings.askProfileOnLaunch
            : true,
      },
    };
  }

  // Migrate v1 -> v2
  const profiles: SportProfile[] = DEFAULT_PROFILES.map((p) => ({ ...p }));
  const findOrCreateProfileForTournament = (t: Partial<Tournament>): string => {
    const sportLower = (t.sportName ?? '').trim().toLowerCase();
    if (t.sportPresetId === 'preset-football' || sportLower.includes('футбол')) {
      return 'prof-football';
    }
    if (
      t.sportPresetId === 'preset-basketball' ||
      sportLower.includes('баскет')
    ) {
      return 'prof-basketball';
    }
    if (sportLower) {
      const existing = profiles.find(
        (pr) => pr.sportName.trim().toLowerCase() === sportLower
      );
      if (existing) return existing.id;
      const created: SportProfile = {
        id: `prof-${profiles.length + 1}`,
        name: t.sportName!.trim(),
        sportName: t.sportName!.trim(),
        defaultPresetId: t.sportPresetId || 'preset-custom',
        createdAt: nowIso,
      };
      profiles.push(created);
      return created.id;
    }
    return 'prof-basketball';
  };

  const rawTournaments = Array.isArray(input.tournaments)
    ? (input.tournaments as Array<Omit<Tournament, 'profileId'> & { profileId?: string }>)
    : [];
  const rawPlayers = Array.isArray(input.players)
    ? (input.players as Array<Omit<Player, 'profileId'> & { profileId?: string }>)
    : [];
  const rawTeams = Array.isArray(input.permanentTeams)
    ? (input.permanentTeams as Array<Omit<PermanentTeam, 'profileId'> & { profileId?: string }>)
    : [];

  const tournaments: Tournament[] = rawTournaments.map((t) => ({
    ...t,
    profileId: t.profileId || findOrCreateProfileForTournament(t),
    teams: t.teams.map((tm) => ({
      ...tm,
      members: tm.members.map((m) => ({ ...m })),
    })),
    rounds: t.rounds.map((r) => ({
      ...r,
      matches: r.matches.map((m) => ({ ...m })),
    })),
  }));

  const activeT = tournaments.find((t) => t.id === input.activeTournamentId) ?? tournaments[0];
  const defaultProfileId = activeT?.profileId ?? 'prof-basketball';

  // Determine which profiles each player & permanent team appeared in
  const playerProfilesUsage = new Map<string, string[]>();
  const teamProfilesUsage = new Map<string, string[]>();

  for (const t of tournaments) {
    for (const tm of t.teams) {
      if (tm.permanentTeamId) {
        const list = teamProfilesUsage.get(tm.permanentTeamId) ?? [];
        if (!list.includes(t.profileId)) list.push(t.profileId);
        teamProfilesUsage.set(tm.permanentTeamId, list);
      }
      for (const m of tm.members) {
        const list = playerProfilesUsage.get(m.playerId) ?? [];
        if (!list.includes(t.profileId)) list.push(t.profileId);
        playerProfilesUsage.set(m.playerId, list);
      }
    }
  }

  const migratedPlayers: Player[] = [];
  const playerRemap = new Map<string, string>(); // key: `${oldId}::${profileId}` -> newId

  for (const p of rawPlayers) {
    const usedIn = playerProfilesUsage.get(p.id);
    if (!usedIn || usedIn.length === 0) {
      migratedPlayers.push({
        ...p,
        profileId: p.profileId || defaultProfileId,
      });
    } else {
      usedIn.forEach((profId, idx) => {
        const newId = idx === 0 ? p.id : `${p.id}__${profId}`;
        playerRemap.set(`${p.id}::${profId}`, newId);
        migratedPlayers.push({
          ...p,
          id: newId,
          profileId: profId,
        });
      });
    }
  }

  const migratedTeams: PermanentTeam[] = [];
  const teamRemap = new Map<string, string>(); // key: `${oldId}::${profileId}` -> newId

  for (const tm of rawTeams) {
    const usedIn = teamProfilesUsage.get(tm.id);
    if (!usedIn || usedIn.length === 0) {
      migratedTeams.push({
        ...tm,
        profileId: tm.profileId || defaultProfileId,
      });
    } else {
      usedIn.forEach((profId, idx) => {
        const newId = idx === 0 ? tm.id : `${tm.id}__${profId}`;
        teamRemap.set(`${tm.id}::${profId}`, newId);
        migratedTeams.push({
          ...tm,
          id: newId,
          profileId: profId,
        });
      });
    }
  }

  // Apply remaps inside tournaments
  for (const t of tournaments) {
    for (const tm of t.teams) {
      if (tm.permanentTeamId) {
        tm.permanentTeamId =
          teamRemap.get(`${tm.permanentTeamId}::${t.profileId}`) ??
          tm.permanentTeamId;
      }
      for (const m of tm.members) {
        m.playerId =
          playerRemap.get(`${m.playerId}::${t.profileId}`) ?? m.playerId;
      }
    }
  }

  return {
    version: 2,
    profiles,
    activeProfileId: defaultProfileId,
    presets,
    players: migratedPlayers,
    permanentTeams: migratedTeams,
    tournaments,
    activeTournamentId: activeT?.id ?? null,
    settings: {
      theme: input.settings?.theme ?? 'light',
      googleClientId: input.settings?.googleClientId ?? '',
      askProfileOnLaunch: true,
    },
  };
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadLocalSync(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidAppData(parsed)) {
        const migrated = migrateAppData(parsed);
        if (parsed.version !== migrated.version) {
          saveLocalSync(migrated);
        }
        return migrated;
      }
    }
  } catch {
    // ignore corrupted localStorage
  }
  const seed = createSeedData();
  saveLocalSync(seed);
  return seed;
}

export function saveLocalSync(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadFromIndexedDB(): Promise<AppData | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        if (isValidAppData(req.result)) {
          resolve(migrateAppData(req.result));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveToIndexedDB(data: AppData): Promise<void> {
  saveLocalSync(data);
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(data, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function isValidAppData(obj: unknown): obj is AppData {
  if (!obj || typeof obj !== 'object') return false;
  const candidate = obj as Partial<AppData>;
  return (
    Array.isArray(candidate.presets) &&
    Array.isArray(candidate.players) &&
    Array.isArray(candidate.permanentTeams) &&
    Array.isArray(candidate.tournaments) &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null
  );
}
