import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTeamToTournament,
  generateNextRound,
  removeMatchFromTournament,
  removeTeamFromTournament,
  verifyFourTeamScheduleConstraints,
} from './scheduler';
import {
  calculateCumulativePlayerStats,
  calculateCumulativeTeamStats,
  calculatePlayerRating,
  calculateStandings,
  calculateTeamDualRating,
  formatPlayedMatchesAsText,
  getTournamentPlayerRows,
  getTournamentTeamRegularPlayers,
  syncTournamentTeamNames,
} from './standings';
import { buildShareFileName } from './presets';
import { mergeAppData, moveTournamentToProfile } from './merge';
import { migrateAppData } from '../storage/db';
import type { AppData, Player, Round, Tournament, TournamentTeam } from '../types';

function makeTeams(count: number): TournamentTeam[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `t-${idx + 1}`,
    name: `Команда ${idx + 1}`,
    members: [],
  }));
}

test('4-team scheduler enforces max 2 consecutive games & waits across 6 rounds and balances Home/Away', () => {
  const teams = makeTeams(4);
  const teamIds = teams.map((t) => t.id);

  for (let trial = 0; trial < 20; trial++) {
    let seed = trial + 1;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const rounds: Round[] = [];
    for (let r = 0; r < 6; r++) {
      rounds.push(generateNextRound(teams, rounds, () => `m-${r}-${Math.random()}`, rng));
    }

    assert.equal(rounds.length, 6);
    for (const round of rounds) {
      assert.equal(round.matches.length, 6);
    }

    const check = verifyFourTeamScheduleConstraints(teamIds, rounds);
    assert.equal(check.ok, true, check.reason);
    assert.ok(check.maxPlayStreak <= 2);
    assert.ok(check.maxWaitStreak <= 2);

    // Check that each subsequent round mirrors previous round with Home & Away swapped
    for (let r = 1; r < rounds.length; r++) {
      for (let i = 0; i < rounds[r].matches.length; i++) {
        assert.equal(
          rounds[r].matches[i].homeTeamId,
          rounds[r - 1].matches[i].awayTeamId
        );
        assert.equal(
          rounds[r].matches[i].awayTeamId,
          rounds[r - 1].matches[i].homeTeamId
        );
      }
    }

    // Check Home / Away balance for each team over 6 rounds (18 games per team -> 9 home, 9 away)
    const homeCounts: Record<string, number> = {};
    const awayCounts: Record<string, number> = {};
    for (const id of teamIds) {
      homeCounts[id] = 0;
      awayCounts[id] = 0;
    }
    for (const m of rounds.flatMap((r) => r.matches)) {
      homeCounts[m.homeTeamId] += 1;
      awayCounts[m.awayTeamId] += 1;
    }
    for (const id of teamIds) {
      assert.ok(
        Math.abs(homeCounts[id] - awayCounts[id]) <= 1,
        `Home/Away imbalance for ${id}: ${homeCounts[id]} vs ${awayCounts[id]}`
      );
    }
  }
});

test('3-team scheduler prevents >2 consecutive plays across round transitions and alternates Home/Away', () => {
  const teams = makeTeams(3);
  const rounds: Round[] = [];
  for (let r = 0; r < 4; r++) {
    rounds.push(generateNextRound(teams, rounds));
  }

  const allMatches = rounds.flatMap((r) => r.matches);
  assert.equal(allMatches.length, 12);

  for (let r = 1; r < rounds.length; r++) {
    for (let i = 0; i < rounds[r].matches.length; i++) {
      assert.equal(
        rounds[r].matches[i].homeTeamId,
        rounds[r - 1].matches[i].awayTeamId
      );
      assert.equal(
        rounds[r].matches[i].awayTeamId,
        rounds[r - 1].matches[i].homeTeamId
      );
    }
  }

  const play: Record<string, number> = { 't-1': 0, 't-2': 0, 't-3': 0 };
  const home: Record<string, number> = { 't-1': 0, 't-2': 0, 't-3': 0 };
  const away: Record<string, number> = { 't-1': 0, 't-2': 0, 't-3': 0 };

  for (const m of allMatches) {
    home[m.homeTeamId] += 1;
    away[m.awayTeamId] += 1;
    for (const id of ['t-1', 't-2', 't-3']) {
      if (id === m.homeTeamId || id === m.awayTeamId) {
        play[id] += 1;
        assert.ok(play[id] <= 2, `3-team play streak exceeded for ${id}`);
      } else {
        play[id] = 0;
      }
    }
  }

  for (const id of ['t-1', 't-2', 't-3']) {
    assert.ok(Math.abs(home[id] - away[id]) <= 1);
  }
});

test('Standings tiebreakers distinguish diff_first vs h2h_first accurately', () => {
  const baseTournament: Omit<Tournament, 'tiebreaker'> = {
    id: 'tour-1',
    profileId: 'prof-football',
    title: 'Тестовий турнір',
    createdAt: '2026-11-28T10:00:00.000Z',
    sportPresetId: 'preset-football',
    sportName: 'Футбол',
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    teams: [
      { id: 'A', name: 'Альфа', members: [] },
      { id: 'B', name: 'Бета', members: [] },
      { id: 'C', name: 'Гамма', members: [] },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 'A', awayTeamId: 'B', homeScore: 1, awayScore: 0 },
          { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 'B', awayTeamId: 'C', homeScore: 5, awayScore: 0 },
          { id: 'm3', matchNumber: 3, roundNumber: 1, homeTeamId: 'A', awayTeamId: 'C', homeScore: 1, awayScore: 1 },
          { id: 'm4', matchNumber: 4, roundNumber: 2, homeTeamId: 'B', awayTeamId: 'C', homeScore: 2, awayScore: 2 },
        ],
      },
    ],
    status: 'active',
  };

  const diffFirst = calculateStandings({ ...baseTournament, tiebreaker: 'diff_first' });
  assert.equal(diffFirst[0].teamId, 'B');
  assert.equal(diffFirst[1].teamId, 'A');

  const h2hFirst = calculateStandings({ ...baseTournament, tiebreaker: 'h2h_first' });
  assert.equal(h2hFirst[0].teamId, 'A');
  assert.equal(h2hFirst[1].teamId, 'B');
});

test('Player stats count ONLY matches within fromMatchNumber..toMatchNumber range and compute rating & extended stats', () => {
  const players: Player[] = [
    { id: 'p1', profileId: 'prof-basketball', name: 'Іван', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
    { id: 'p2', profileId: 'prof-basketball', name: 'Олег', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
  ];

  const tournament: Tournament = {
    id: 'tour-p',
    profileId: 'prof-basketball',
    title: 'Баскетбол Вечір',
    createdAt: '2026-11-28T12:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      {
        id: 't1',
        name: 'Схід',
        members: [
          { playerId: 'p1', playerName: 'Іван', fromMatchNumber: 1, toMatchNumber: 2 },
          { playerId: 'p2', playerName: 'Олег', fromMatchNumber: 3, toMatchNumber: null },
        ],
      },
      { id: 't2', name: 'Захід', members: [] },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't2', homeScore: 20, awayScore: 10 },
          { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 't2', awayTeamId: 't1', homeScore: 12, awayScore: 15 },
        ],
      },
      {
        roundNumber: 2,
        matches: [
          { id: 'm3', matchNumber: 3, roundNumber: 2, homeTeamId: 't1', awayTeamId: 't2', homeScore: 8, awayScore: 18 },
        ],
      },
    ],
    status: 'active',
  };

  const pStats = calculateCumulativePlayerStats([tournament], players);
  const ivan = pStats.find((p) => p.playerId === 'p1')!;
  const oleg = pStats.find((p) => p.playerId === 'p2')!;

  assert.equal(ivan.played, 2);
  assert.equal(ivan.wins, 2);
  assert.equal(ivan.losses, 0);
  assert.equal(ivan.points, 4);
  assert.equal(ivan.diff, 13);
  assert.equal(ivan.winRate, 100);
  assert.equal(ivan.bestStreak, 2);
  assert.deepEqual(ivan.recentForm, ['W', 'W']);
  assert.equal(ivan.avgGoalsFor, 17.5);
  assert.equal(ivan.avgGoalsAgainst, 11);
  assert.equal(ivan.avgDiff, 6.5);
  assert.equal(ivan.pointsPerGame, 2);
  assert.ok(ivan.rating > 0);
  assert.ok(ivan.rating > oleg.rating);
  assert.equal(
    calculatePlayerRating({ played: 0, wins: 0, draws: 0, losses: 0, diff: 0 }),
    0
  );

  assert.equal(oleg.played, 1);
  assert.equal(oleg.wins, 0);
  assert.equal(oleg.losses, 1);
  assert.equal(oleg.points, 0);
  assert.equal(oleg.diff, -10);
  assert.equal(oleg.winRate, 0);
  assert.equal(oleg.bestStreak, 0);
  assert.deepEqual(oleg.recentForm, ['L']);
  assert.ok(oleg.rating < 0);

  const teamStats = calculateCumulativeTeamStats([tournament]);
  assert.equal(teamStats[0].played, 3);
  assert.equal(teamStats[0].wins, 2);
  assert.equal(teamStats[0].losses, 1);
});

test('removeMatchFromTournament removes single match, renumbers matches, and updates standings', () => {
  const tournament: Tournament = {
    id: 'tour-del-m',
    profileId: 'prof-basketball',
    title: 'Турнір',
    createdAt: '2026-11-29T10:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      {
        id: 't1',
        name: 'А',
        members: [{ playerId: 'p1', playerName: 'P1', fromMatchNumber: 2, toMatchNumber: null }],
      },
      { id: 't2', name: 'Б', members: [] },
      { id: 't3', name: 'В', members: [] },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't2', homeScore: 20, awayScore: 10 },
          { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 't2', awayTeamId: 't3', homeScore: 15, awayScore: 12 },
          { id: 'm3', matchNumber: 3, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't3', homeScore: 18, awayScore: 14 },
        ],
      },
    ],
    status: 'active',
  };

  const afterDelete = removeMatchFromTournament(tournament, 'm1');
  assert.equal(afterDelete.rounds[0].matches.length, 2);
  assert.equal(afterDelete.rounds[0].matches[0].id, 'm2');
  assert.equal(afterDelete.rounds[0].matches[0].matchNumber, 1);
  assert.equal(afterDelete.rounds[0].matches[1].id, 'm3');
  assert.equal(afterDelete.rounds[0].matches[1].matchNumber, 2);
  // P1 joined at old match #2 (m2), which became #1
  assert.equal(afterDelete.teams[0].members[0].fromMatchNumber, 1);

  const standings = calculateStandings(afterDelete);
  const t1Row = standings.find((r) => r.teamId === 't1')!;
  assert.equal(t1Row.played, 1);
  assert.equal(t1Row.points, 2);
});

test('removeTeamFromTournament removes withdrawn team, purges its matches, and recalculates standings & schedule', () => {
  const teams = makeTeams(4);
  const round1 = generateNextRound(teams, [], (() => {
    let i = 1;
    return () => `m-${i++}`;
  })());
  // Score first two matches (one involves t-4, one doesn't)
  const scoredMatches = round1.matches.map((m) => {
    if (m.homeTeamId !== 't-4' && m.awayTeamId !== 't-4') {
      return { ...m, homeScore: 20, awayScore: 15 };
    }
    return { ...m, homeScore: 30, awayScore: 5 };
  });

  const tournament: Tournament = {
    id: 'tour-withdraw',
    profileId: 'prof-basketball',
    title: 'Зняття команди',
    createdAt: '2026-11-29T10:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams,
    rounds: [{ roundNumber: 1, matches: scoredMatches }],
    status: 'active',
  };

  const updated = removeTeamFromTournament(tournament, 't-4');
  assert.equal(updated.teams.length, 3);
  assert.equal(updated.teams.some((t) => t.id === 't-4'), false);
  assert.equal(updated.rounds[0].matches.length, 3);
  for (const m of updated.rounds[0].matches) {
    assert.notEqual(m.homeTeamId, 't-4');
    assert.notEqual(m.awayTeamId, 't-4');
  }

  const standings = calculateStandings(updated);
  assert.equal(standings.length, 3);
  // Each remaining team played 2 games against the other 2 remaining teams
  for (const row of standings) {
    assert.equal(row.played, 2);
  }
});

test('calculateTeamDualRating computes all-tournaments team rating and current roster players average rating', () => {
  const players: Player[] = [
    { id: 'p1', profileId: 'prof-basketball', name: 'Іван', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
    { id: 'p2', profileId: 'prof-basketball', name: 'Олег', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
    { id: 'p3', profileId: 'prof-basketball', name: 'Тарас', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
  ];

  const t1: Tournament = {
    id: 'tour-a',
    profileId: 'prof-basketball',
    title: 'Турнір 1',
    createdAt: '2026-11-27T10:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      {
        id: 'a-1',
        name: 'Леви',
        permanentTeamId: 'pt-1',
        members: [{ playerId: 'p1', playerName: 'Іван', fromMatchNumber: 1, toMatchNumber: null }],
      },
      {
        id: 'a-2',
        name: 'Сокіл',
        members: [{ playerId: 'p2', playerName: 'Олег', fromMatchNumber: 1, toMatchNumber: null }],
      },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'ma1', matchNumber: 1, roundNumber: 1, homeTeamId: 'a-1', awayTeamId: 'a-2', homeScore: 25, awayScore: 10 },
        ],
      },
    ],
    status: 'completed',
  };

  // Second tournament: Леви now has p1 (winner in t1) and p3 (no matches yet), plays and loses one match
  const currentTeam: TournamentTeam = {
    id: 'b-1',
    name: 'Леви',
    permanentTeamId: 'pt-1',
    members: [
      { playerId: 'p1', playerName: 'Іван', fromMatchNumber: 1, toMatchNumber: null },
      { playerId: 'p3', playerName: 'Тарас', fromMatchNumber: 1, toMatchNumber: null },
    ],
  };

  const t2: Tournament = {
    id: 'tour-b',
    profileId: 'prof-basketball',
    title: 'Турнір 2',
    createdAt: '2026-11-28T10:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      currentTeam,
      { id: 'b-2', name: 'Дніпро', members: [] },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'mb1', matchNumber: 1, roundNumber: 1, homeTeamId: 'b-1', awayTeamId: 'b-2', homeScore: 15, awayScore: 20 },
        ],
      },
    ],
    status: 'active',
  };

  const dual = calculateTeamDualRating(currentTeam, [t1, t2], players);
  assert.equal(dual.teamPlayed, 2);
  assert.equal(dual.teamWins, 1);
  assert.equal(dual.teamLosses, 1);
  assert.equal(dual.totalRosterCount, 2);
  assert.equal(dual.ratedPlayersCount, 2);
  assert.ok(dual.teamHistoryRating > 0);
  // p1 played 2 (1W, 1L, +10 diff), p3 played 1 (0W, 1L, -5 diff), so roster avg differs or matches player stats
  assert.equal(typeof dual.rosterPlayersRating, 'number');

  const txt = formatPlayedMatchesAsText(t1, t1.rounds[0].matches);
  assert.ok(txt.includes('Леви 25 : 10 Сокіл'));
});

test('addTeamToTournament rebuilds all rounds, preserves played scores, and balances Home/Away', () => {
  const teams = makeTeams(3);
  let idCounter = 1;
  const makeId = () => `m-gen-${idCounter++}`;
  const round1 = generateNextRound(teams, [], makeId);
  const round2 = generateNextRound(teams, [round1], makeId);

  // Score first two matches of round 1, leave match 3 unplayed; leave round 2 completely unplayed
  const scoredRound1: Round = {
    roundNumber: 1,
    matches: round1.matches.map((m, idx) =>
      idx < 2 ? { ...m, homeScore: 21, awayScore: 17 } : m
    ),
  };

  const tournament: Tournament = {
    id: 'tour-add-team',
    profileId: 'prof-basketball',
    title: 'Турнір з додаванням',
    createdAt: '2026-11-29T10:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      {
        ...teams[0],
        members: [{ playerId: 'p1', playerName: 'P1', fromMatchNumber: 4, toMatchNumber: null }],
      },
      teams[1],
      teams[2],
    ],
    rounds: [scoredRound1, round2],
    status: 'active',
  };

  const added = addTeamToTournament(
    tournament,
    { id: 't-4', name: 'Команда 4', members: [] },
    makeId
  );

  assert.equal(added.teams.length, 4);
  // 4 teams => 6 matches per round => 12 total matches across 2 rounds
  assert.equal(added.rounds.length, 2);
  assert.equal(added.rounds[0].matches.length, 6);
  assert.equal(added.rounds[1].matches.length, 6);

  // Played matches in Round 1 preserved with exact IDs & scores
  assert.equal(added.rounds[0].matches[0].id, scoredRound1.matches[0].id);
  assert.equal(added.rounds[0].matches[0].homeScore, 21);
  assert.equal(added.rounds[0].matches[0].awayScore, 17);
  assert.equal(added.rounds[0].matches[1].id, scoredRound1.matches[1].id);
  assert.equal(added.rounds[0].matches[1].homeScore, 21);

  // t-4 appears in 3 matches in Round 1 and 3 matches in Round 2
  const r1T4 = added.rounds[0].matches.filter(
    (m) => m.homeTeamId === 't-4' || m.awayTeamId === 't-4'
  );
  const r2T4 = added.rounds[1].matches.filter(
    (m) => m.homeTeamId === 't-4' || m.awayTeamId === 't-4'
  );
  assert.equal(r1T4.length, 3);
  assert.equal(r2T4.length, 3);

  // Sequential numbering 1..12
  const allMatches = added.rounds.flatMap((r) => r.matches);
  assert.deepEqual(
    allMatches.map((m) => m.matchNumber),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  );

  // Player who joined at start of Round 2 (old #4) remapped to start of Round 2 (new #7)
  assert.equal(added.teams[0].members[0].fromMatchNumber, 7);

  // Standings now show 4 teams
  const standings = calculateStandings(added);
  assert.equal(standings.length, 4);
  assert.equal(standings.find((r) => r.teamId === 't-4')?.played, 0);
});

test('getTournamentPlayerRows aggregates multi-team participation accurately', () => {
  const players: Player[] = [
    { id: 'p1', profileId: 'prof-basketball', name: 'Максим', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
    { id: 'p2', profileId: 'prof-basketball', name: 'Олег', isActive: true, createdAt: '2026-11-28T10:00:00.000Z' },
  ];

  const tournament: Tournament = {
    id: 'tour-multi',
    profileId: 'prof-basketball',
    title: 'Вечір 3х3',
    createdAt: '2026-12-01T18:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      {
        id: 'tm-1',
        name: 'Сокіл',
        members: [{ playerId: 'p1', playerName: 'Максим', fromMatchNumber: 1, toMatchNumber: 1 }],
      },
      {
        id: 'tm-2',
        name: 'Дніпро',
        members: [
          { playerId: 'p1', playerName: 'Максим', fromMatchNumber: 2, toMatchNumber: null },
          { playerId: 'p2', playerName: 'Олег', fromMatchNumber: 1, toMatchNumber: null },
        ],
      },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 'tm-1', awayTeamId: 'tm-2', homeScore: 21, awayScore: 15 },
          { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 'tm-2', awayTeamId: 'tm-1', homeScore: 18, awayScore: 12 },
        ],
      },
    ],
    status: 'completed',
  };

  const rows = getTournamentPlayerRows(tournament, players);
  const maxim = rows.find((r) => r.playerId === 'p1')!;
  assert.equal(maxim.played, 2);
  assert.equal(maxim.wins, 2);
  assert.equal(maxim.points, 4);
  assert.equal(maxim.diff, 12);
  assert.equal(maxim.teamsLabel, 'Сокіл, Дніпро');
});

test('migrateAppData converts v1 backups without losing played tournaments or matches and enforces Basketball 2/1/0', () => {
  const v1Raw = {
    version: 1,
    presets: [
      { id: 'preset-basketball', name: 'Баскетбол', winPoints: 2, drawPoints: 0, lossPoints: 0, tiebreaker: 'diff_first', isBuiltIn: true },
      { id: 'preset-football', name: 'Футбол', winPoints: 3, drawPoints: 1, lossPoints: 0, tiebreaker: 'h2h_first', isBuiltIn: true },
    ],
    players: [
      { id: 'p-shared', name: 'Універсал', isActive: true, createdAt: '2026-11-01T10:00:00.000Z' },
    ],
    permanentTeams: [
      { id: 'pt-b', name: 'Сокіл', createdAt: '2026-11-01T10:00:00.000Z' },
      { id: 'pt-f', name: 'Карпати', createdAt: '2026-11-01T10:00:00.000Z' },
    ],
    tournaments: [
      {
        id: 't-old-b',
        title: 'Мій перший баскетбол',
        createdAt: '2026-11-20T10:00:00.000Z',
        sportPresetId: 'preset-basketball',
        sportName: 'Баскетбол',
        winPoints: 2,
        drawPoints: 0,
        lossPoints: 0,
        tiebreaker: 'diff_first',
        teams: [
          { id: 'tb1', name: 'Сокіл', permanentTeamId: 'pt-b', members: [{ playerId: 'p-shared', playerName: 'Універсал', fromMatchNumber: 1, toMatchNumber: null }] },
          { id: 'tb2', name: 'Леви', members: [] },
        ],
        rounds: [
          { roundNumber: 1, matches: [{ id: 'mb1', matchNumber: 1, roundNumber: 1, homeTeamId: 'tb1', awayTeamId: 'tb2', homeScore: 24, awayScore: 19 }] },
        ],
        status: 'completed',
      },
      {
        id: 't-old-f',
        title: 'Футбол неділя',
        createdAt: '2026-11-21T10:00:00.000Z',
        sportPresetId: 'preset-football',
        sportName: 'Футбол',
        winPoints: 3,
        drawPoints: 1,
        lossPoints: 0,
        tiebreaker: 'h2h_first',
        teams: [
          { id: 'tf1', name: 'Карпати', permanentTeamId: 'pt-f', members: [{ playerId: 'p-shared', playerName: 'Універсал', fromMatchNumber: 1, toMatchNumber: null }] },
          { id: 'tf2', name: 'Чайка', members: [] },
        ],
        rounds: [
          { roundNumber: 1, matches: [{ id: 'mf1', matchNumber: 1, roundNumber: 1, homeTeamId: 'tf1', awayTeamId: 'tf2', homeScore: 3, awayScore: 1 }] },
        ],
        status: 'completed',
      },
    ],
    activeTournamentId: 't-old-b',
    settings: { theme: 'dark', googleClientId: '' },
  };

  const migrated = migrateAppData(v1Raw);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.tournaments.length, 2);
  assert.equal(migrated.tournaments[0].rounds[0].matches[0].homeScore, 24);
  assert.equal(migrated.tournaments[1].profileId, 'prof-football');
  assert.equal(migrated.tournaments[0].profileId, 'prof-basketball');

  // Shared v1 player split cleanly into separate per-sport profiles
  const bPlayers = migrated.players.filter((p) => p.profileId === 'prof-basketball');
  const fPlayers = migrated.players.filter((p) => p.profileId === 'prof-football');
  assert.equal(bPlayers.length, 1);
  assert.equal(fPlayers.length, 1);
  assert.notEqual(bPlayers[0].id, fPlayers[0].id);

  // Built-in basketball scheme upgraded to 2/1/0
  const bballPreset = migrated.presets.find((p) => p.id === 'preset-basketball')!;
  assert.equal(bballPreset.winPoints, 2);
  assert.equal(bballPreset.drawPoints, 1);
  assert.equal(bballPreset.lossPoints, 0);
});

test('mergeAppData combines partial match scores across two phones without overwriting local games', () => {
  const baseData: AppData = migrateAppData({
    version: 2,
    profiles: [
      { id: 'prof-basketball', name: 'Баскетбол', sportName: 'Баскетбол', defaultPresetId: 'preset-basketball', createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    activeProfileId: 'prof-basketball',
    presets: [],
    players: [
      { id: 'pl-1', profileId: 'prof-basketball', name: 'Олександр', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    permanentTeams: [
      { id: 'pt-1', profileId: 'prof-basketball', name: 'Сокіл', createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    tournaments: [
      {
        id: 'tour-shared',
        profileId: 'prof-basketball',
        title: 'Спільний турнір',
        createdAt: '2026-12-02T10:00:00.000Z',
        sportPresetId: 'preset-basketball',
        sportName: 'Баскетбол',
        winPoints: 2,
        drawPoints: 1,
        lossPoints: 0,
        tiebreaker: 'diff_first',
        teams: [
          { id: 't1', name: 'Сокіл', permanentTeamId: 'pt-1', members: [] },
          { id: 't2', name: 'Дніпро', members: [] },
        ],
        rounds: [
          {
            roundNumber: 1,
            matches: [
              { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't2', homeScore: 21, awayScore: 18 },
              { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 't2', awayTeamId: 't1', homeScore: null, awayScore: null },
            ],
          },
        ],
        status: 'active',
      },
    ],
    activeTournamentId: 'tour-shared',
    settings: { theme: 'light', googleClientId: '', askProfileOnLaunch: true },
  });

  // Phone B missed m1 (null), recorded m2 (19:16), plus tracked an extra tournament 'tour-extra'
  const incomingData: AppData = {
    ...baseData,
    players: [
      ...baseData.players,
      { id: 'pl-2-b', profileId: 'prof-basketball', name: 'Новачок', isActive: true, createdAt: '2026-12-02T11:00:00.000Z' },
    ],
    tournaments: [
      {
        ...baseData.tournaments[0],
        rounds: [
          {
            roundNumber: 1,
            matches: [
              { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't2', homeScore: null, awayScore: null },
              { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 't2', awayTeamId: 't1', homeScore: 19, awayScore: 16 },
            ],
          },
        ],
      },
      {
        ...baseData.tournaments[0],
        id: 'tour-extra',
        title: 'Додаткові 2 ігри',
        createdAt: '2026-12-03T10:00:00.000Z',
        rounds: [
          {
            roundNumber: 1,
            matches: [
              { id: 'me1', matchNumber: 1, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't2', homeScore: 20, awayScore: 14 },
              { id: 'me2', matchNumber: 2, roundNumber: 1, homeTeamId: 't2', awayTeamId: 't1', homeScore: 15, awayScore: 17 },
            ],
          },
        ],
      },
    ],
  };

  const { merged, summary } = mergeAppData(baseData, incomingData);
  assert.equal(summary.addedPlayers, 1);
  assert.equal(summary.addedTournaments, 1);
  assert.equal(summary.updatedTournaments, 1);
  assert.equal(summary.addedMatchScores, 3); // m2 + me1 + me2

  const mergedShared = merged.tournaments.find((t) => t.id === 'tour-shared')!;
  assert.equal(mergedShared.rounds[0].matches[0].homeScore, 21); // local score kept
  assert.equal(mergedShared.rounds[0].matches[1].homeScore, 19); // incoming missing score filled
  assert.equal(merged.tournaments.length, 2);
});

test('getTournamentTeamRegularPlayers excludes 1-2 match temporary players while keeping regular roster players', () => {
  const players: Player[] = [
    { id: 'p1', profileId: 'prof-basketball', name: 'Олександр Коваль', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'p2', profileId: 'prof-basketball', name: 'Максим Савченко', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'p-sub1', profileId: 'prof-basketball', name: 'Тимчасовий 1 матч', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'p-sub2', profileId: 'prof-basketball', name: 'Тимчасовий 2 матчі', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'p-join', profileId: 'prof-basketball', name: 'Доєднався на 3+ матчі', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
  ];

  // Team t1 plays 4 matches total in this 2-round 3-team tournament: #1, #2, #4, #5
  const tournament: Tournament = {
    id: 'tour-reg-players',
    profileId: 'prof-basketball',
    title: 'Тест складів',
    createdAt: '2026-12-02T10:00:00.000Z',
    sportPresetId: 'preset-basketball',
    sportName: 'Баскетбол',
    winPoints: 2,
    drawPoints: 1,
    lossPoints: 0,
    tiebreaker: 'diff_first',
    teams: [
      {
        id: 't1',
        name: 'Сокіл',
        members: [
          { playerId: 'p1', playerName: 'Старе Імʼя', fromMatchNumber: 1, toMatchNumber: null },
          { playerId: 'p-sub1', playerName: 'Тимчасовий 1 матч', fromMatchNumber: 2, toMatchNumber: 2 },
          { playerId: 'p-sub2', playerName: 'Тимчасовий 2 матчі', fromMatchNumber: 4, toMatchNumber: null },
          { playerId: 'p-join', playerName: 'Доєднався на 3+ матчі', fromMatchNumber: 2, toMatchNumber: null },
        ],
      },
      {
        id: 't2',
        name: 'Дніпро',
        members: [
          { playerId: 'p2', playerName: 'Максим Савченко', fromMatchNumber: 1, toMatchNumber: null },
        ],
      },
      { id: 't3', name: 'Леви', members: [] },
    ],
    rounds: [
      {
        roundNumber: 1,
        matches: [
          { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't2', homeScore: 20, awayScore: 15 },
          { id: 'm2', matchNumber: 2, roundNumber: 1, homeTeamId: 't1', awayTeamId: 't3', homeScore: 18, awayScore: 12 },
          { id: 'm3', matchNumber: 3, roundNumber: 1, homeTeamId: 't2', awayTeamId: 't3', homeScore: 19, awayScore: 17 },
        ],
      },
      {
        roundNumber: 2,
        matches: [
          { id: 'm4', matchNumber: 4, roundNumber: 2, homeTeamId: 't2', awayTeamId: 't1', homeScore: null, awayScore: null },
          { id: 'm5', matchNumber: 5, roundNumber: 2, homeTeamId: 't3', awayTeamId: 't1', homeScore: null, awayScore: null },
          { id: 'm6', matchNumber: 6, roundNumber: 2, homeTeamId: 't3', awayTeamId: 't2', homeScore: null, awayScore: null },
        ],
      },
    ],
    status: 'active',
  };

  const t1Regulars = getTournamentTeamRegularPlayers(tournament, tournament.teams[0], players);
  assert.deepEqual(t1Regulars, ['Олександр Коваль', 'Доєднався на 3+ матчі']);

  // Short 1-round 3-team tournament (2 matches per team total): regular player covering all 2 matches MUST appear
  const shortTournament: Tournament = {
    ...tournament,
    rounds: [tournament.rounds[0]],
  };
  const shortT2Regulars = getTournamentTeamRegularPlayers(shortTournament, shortTournament.teams[1], players);
  assert.deepEqual(shortT2Regulars, ['Максим Савченко']);
});

test('moveTournamentToProfile moves tournament out of source profile completely while preserving shared source roster', () => {
  const data: AppData = migrateAppData({
    version: 2,
    profiles: [
      { id: 'prof-football', name: 'Футбол', sportName: 'Футбол', defaultPresetId: 'preset-football', createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'prof-basketball', name: 'Баскетбол', sportName: 'Баскетбол', defaultPresetId: 'preset-basketball', createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    activeProfileId: 'prof-football',
    presets: [],
    players: [
      { id: 'p-only', profileId: 'prof-football', name: 'Лише Перенесений', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'p-shared', profileId: 'prof-football', name: 'Спільний У Старому', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'p-dup-src', profileId: 'prof-football', name: 'Олег', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'p-dup-tgt', profileId: 'prof-basketball', name: '  олег ', isActive: true, createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    permanentTeams: [
      { id: 'pt-only', profileId: 'prof-football', name: 'Баскет Зірки', createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'pt-shared', profileId: 'prof-football', name: 'ФК Залишок', createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'pt-dup-src', profileId: 'prof-football', name: 'Сокіл', createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'pt-dup-tgt', profileId: 'prof-basketball', name: 'Сокіл', createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    tournaments: [
      {
        id: 't-moved',
        profileId: 'prof-football',
        title: 'Зіграний баскетбол не там',
        createdAt: '2026-12-02T18:00:00.000Z',
        sportPresetId: 'preset-basketball',
        sportName: 'Футбол',
        winPoints: 2,
        drawPoints: 1,
        lossPoints: 0,
        tiebreaker: 'diff_first',
        teams: [
          {
            id: 'tm-1',
            name: 'Баскет Зірки',
            permanentTeamId: 'pt-only',
            members: [
              { playerId: 'p-only', playerName: 'Лише Перенесений', fromMatchNumber: 1, toMatchNumber: null },
              { playerId: 'p-shared', playerName: 'Спільний У Старому', fromMatchNumber: 1, toMatchNumber: null },
            ],
          },
          {
            id: 'tm-2',
            name: 'Сокіл',
            permanentTeamId: 'pt-dup-src',
            members: [
              { playerId: 'p-dup-src', playerName: 'Олег', fromMatchNumber: 1, toMatchNumber: null },
            ],
          },
        ],
        rounds: [
          {
            roundNumber: 1,
            matches: [
              { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 'tm-1', awayTeamId: 'tm-2', homeScore: 21, awayScore: 15 },
            ],
          },
        ],
        status: 'completed',
      },
      {
        id: 't-stay-football',
        profileId: 'prof-football',
        title: 'Справжній футбол',
        createdAt: '2026-12-03T18:00:00.000Z',
        sportPresetId: 'preset-football',
        sportName: 'Футбол',
        winPoints: 3,
        drawPoints: 1,
        lossPoints: 0,
        tiebreaker: 'h2h_first',
        teams: [
          {
            id: 'tf-1',
            name: 'ФК Залишок',
            permanentTeamId: 'pt-shared',
            members: [
              { playerId: 'p-shared', playerName: 'Спільний У Старому', fromMatchNumber: 1, toMatchNumber: null },
            ],
          },
          { id: 'tf-2', name: 'Гості', members: [] },
        ],
        rounds: [
          {
            roundNumber: 1,
            matches: [
              { id: 'mf1', matchNumber: 1, roundNumber: 1, homeTeamId: 'tf-1', awayTeamId: 'tf-2', homeScore: 3, awayScore: 1 },
            ],
          },
        ],
        status: 'completed',
      },
    ],
    activeTournamentId: 't-moved',
    settings: { theme: 'light', googleClientId: '', askProfileOnLaunch: true },
  });

  // 1) Move without switching profile first: source activeTournamentId must fall back to remaining football tournament
  let seq = 1;
  const stayed = moveTournamentToProfile(data, {
    tournamentId: 't-moved',
    targetProfileId: 'prof-basketball',
    updateSportName: true,
    switchToTargetProfile: false,
    makeId: (prefix) => `${prefix}-clone-${seq++}`,
  });

  assert.equal(stayed.activeProfileId, 'prof-football');
  assert.equal(stayed.activeTournamentId, 't-stay-football');

  const sourceTournaments = stayed.tournaments.filter((t) => t.profileId === 'prof-football');
  const targetTournaments = stayed.tournaments.filter((t) => t.profileId === 'prof-basketball');
  assert.deepEqual(sourceTournaments.map((t) => t.id), ['t-stay-football']);
  assert.deepEqual(targetTournaments.map((t) => t.id), ['t-moved']);

  const movedTour = targetTournaments[0];
  assert.equal(movedTour.sportName, 'Баскетбол');

  // Exclusive player 'p-only' and exclusive team 'pt-only' vanished from Football and entered Basketball
  const footballPlayerIds = stayed.players.filter((p) => p.profileId === 'prof-football').map((p) => p.id);
  const basketballPlayers = stayed.players.filter((p) => p.profileId === 'prof-basketball');
  assert.equal(footballPlayerIds.includes('p-only'), false);
  assert.equal(footballPlayerIds.includes('p-dup-src'), false);
  assert.equal(footballPlayerIds.includes('p-shared'), true);

  // 'Олег' deduplicated into existing Basketball player 'p-dup-tgt' instead of creating duplicate
  assert.equal(basketballPlayers.filter((p) => p.name.trim().toLowerCase() === 'олег').length, 1);
  assert.equal(basketballPlayers.some((p) => p.id === 'p-only'), true);
  // Shared player cloned for Basketball so Football's own player stays untouched
  const clonedShared = basketballPlayers.find((p) => p.name === 'Спільний У Старому');
  assert.ok(clonedShared);
  assert.notEqual(clonedShared.id, 'p-shared');

  // Permanent teams cleaned from source & deduplicated in target
  const footballTeamIds = stayed.permanentTeams.filter((pt) => pt.profileId === 'prof-football').map((pt) => pt.id);
  const basketballTeams = stayed.permanentTeams.filter((pt) => pt.profileId === 'prof-basketball');
  assert.deepEqual(footballTeamIds, ['pt-shared']);
  assert.equal(basketballTeams.filter((pt) => pt.name === 'Сокіл').length, 1);
  assert.equal(basketballTeams.some((pt) => pt.id === 'pt-only'), true);

  // Remapped member/team links inside moved tournament point to Basketball entities
  assert.equal(movedTour.teams[1].permanentTeamId, 'pt-dup-tgt');
  assert.equal(movedTour.teams[1].members[0].playerId, 'p-dup-tgt');
  assert.equal(movedTour.teams[0].members[1].playerId, clonedShared.id);

  // Cumulative stats in Football have ZERO trace of moved tournament or 'Лише Перенесений'
  const footballStats = calculateCumulativePlayerStats(sourceTournaments, stayed.players.filter((p) => p.profileId === 'prof-football'));
  assert.deepEqual(footballStats.map((s) => s.playerName), ['Спільний У Старому']);
  assert.equal(footballStats[0].played, 1);

  // 2) Move with switchToTargetProfile: true updates activeProfileId and activeTournamentId
  const switched = moveTournamentToProfile(data, {
    tournamentId: 't-moved',
    targetProfileId: 'prof-basketball',
    updateSportName: true,
    switchToTargetProfile: true,
  });
  assert.equal(switched.activeProfileId, 'prof-basketball');
  assert.equal(switched.activeTournamentId, 't-moved');
});

test('syncTournamentTeamNames and migrateAppData update stale tournament team names when permanent team was renamed', () => {
  const rawV2 = {
    version: 2,
    profiles: [
      { id: 'prof-basketball', name: 'Баскетбол', sportName: 'Баскетбол', defaultPresetId: 'preset-basketball', createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    activeProfileId: 'prof-basketball',
    presets: [],
    players: [],
    permanentTeams: [
      { id: 'pt-vlada', profileId: 'prof-basketball', name: 'Flash', createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'pt-other', profileId: 'prof-basketball', name: 'Сокіл', createdAt: '2026-12-01T10:00:00.000Z' },
    ],
    tournaments: [
      {
        id: 't-1',
        profileId: 'prof-basketball',
        title: 'Вечірній баскет',
        createdAt: '2026-12-05T18:00:00.000Z',
        sportPresetId: 'preset-basketball',
        sportName: 'Баскетбол',
        winPoints: 2,
        drawPoints: 1,
        lossPoints: 0,
        tiebreaker: 'diff_first',
        teams: [
          { id: 'tm-vlada', name: 'Команда Влади', permanentTeamId: 'pt-vlada', members: [] },
          { id: 'tm-other', name: 'Сокіл', permanentTeamId: 'pt-other', members: [] },
        ],
        rounds: [
          {
            roundNumber: 1,
            matches: [
              { id: 'm1', matchNumber: 1, roundNumber: 1, homeTeamId: 'tm-vlada', awayTeamId: 'tm-other', homeScore: 25, awayScore: 18 },
            ],
          },
        ],
        status: 'completed',
      },
    ],
    activeTournamentId: 't-1',
    settings: { theme: 'light', googleClientId: '', askProfileOnLaunch: true },
  };

  const migrated = migrateAppData(rawV2);
  assert.equal(migrated.tournaments[0].teams[0].name, 'Flash');

  const standings = calculateStandings(migrated.tournaments[0]);
  assert.equal(standings[0].teamName, 'Flash');

  const teamStats = calculateCumulativeTeamStats(
    migrated.tournaments,
    'all',
    'all',
    new Date(),
    migrated.permanentTeams
  );
  assert.equal(teamStats[0].teamName, 'Flash');

  const syncedDirect = syncTournamentTeamNames(
    rawV2.tournaments as Tournament[],
    rawV2.permanentTeams
  );
  assert.equal(syncedDirect[0].teams[0].name, 'Flash');
});

test('buildShareFileName formats descriptive image name and date safely', () => {
  assert.equal(
    buildShareFileName('Рейтинг та статистика гравців', '11.12.2026'),
    'Рейтинг та статистика гравців — 11.12.2026'
  );
  assert.equal(
    buildShareFileName('Турнірна таблиця', '05.12.2026', 'Четвер • 28.11 • Баскетбол'),
    'Турнірна таблиця (Четвер • 28.11 • Баскетбол) — 05.12.2026'
  );
  assert.equal(
    buildShareFileName('Статистика/гравців:тест', '11.12.2026'),
    'Статистика-гравців-тест — 11.12.2026'
  );
});





