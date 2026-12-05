export type TiebreakerRule = 'diff_first' | 'h2h_first';

export interface SportProfile {
  id: string;
  name: string;
  sportName: string;
  defaultPresetId: string;
  createdAt: string;
}

export interface SportPreset {
  id: string;
  name: string;
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  tiebreaker: TiebreakerRule;
  isBuiltIn?: boolean;
}

export interface Player {
  id: string;
  profileId: string;
  name: string;
  note?: string;
  isActive: boolean;
  createdAt: string;
}

export interface PermanentTeam {
  id: string;
  profileId: string;
  name: string;
  createdAt: string;
}

export interface TeamMemberParticipation {
  playerId: string;
  /** Snapshot display name in case a one-off player is not stored in main DB or renamed */
  playerName: string;
  /** 1-based global match number within the tournament from which the player participated */
  fromMatchNumber: number;
  /** 1-based global match number within the tournament up to which the player participated (null = until end) */
  toMatchNumber: number | null;
}

export interface TournamentTeam {
  id: string;
  name: string;
  permanentTeamId?: string;
  members: TeamMemberParticipation[];
}

export interface Match {
  id: string;
  /** 1-based global match order in the tournament */
  matchNumber: number;
  roundNumber: number;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
}

export interface Round {
  roundNumber: number;
  matches: Match[];
}

export interface Tournament {
  id: string;
  profileId: string;
  title: string;
  createdAt: string;
  sportPresetId: string;
  sportName: string;
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  tiebreaker: TiebreakerRule;
  teams: TournamentTeam[];
  rounds: Round[];
  status: 'active' | 'completed';
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface AppSettings {
  theme: ThemeMode;
  googleClientId: string;
  askProfileOnLaunch: boolean;
}

export interface AppData {
  version: number;
  profiles: SportProfile[];
  activeProfileId: string;
  presets: SportPreset[];
  players: Player[];
  permanentTeams: PermanentTeam[];
  tournaments: Tournament[];
  activeTournamentId: string | null;
  settings: AppSettings;
}

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
  points: number;
}

export interface CumulativePlayerStat {
  playerId: string;
  playerName: string;
  isActive: boolean;
  tournamentsCount: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
  points: number;
  winRate: number;
  rating: number;
  avgGoalsFor: number;
  avgGoalsAgainst: number;
  avgDiff: number;
  pointsPerGame: number;
  bestStreak: number;
  recentForm: Array<'W' | 'D' | 'L'>;
}

export interface TournamentPlayerRow extends CumulativePlayerStat {
  teamsLabel: string;
}

export interface CumulativeTeamStat {
  teamKey: string;
  teamName: string;
  tournamentsCount: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
  points: number;
  winRate: number;
  rating: number;
}

export type StatsPeriodFilter = 'all' | '7d' | '30d' | '90d' | 'year';
