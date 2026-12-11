import type {
  CumulativePlayerStat,
  CumulativeTeamStat,
  Match,
  PermanentTeam,
  Player,
  StandingRow,
  StatsPeriodFilter,
  Tournament,
  TournamentPlayerRow,
  TournamentTeam,
} from '../types';

interface BaseStat {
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

function getCompletedMatches(tournament: Tournament): Match[] {
  return tournament.rounds
    .flatMap((r) => r.matches)
    .filter((m) => m.homeScore !== null && m.awayScore !== null);
}

function computeMiniTable(
  teamIds: Set<string>,
  matches: Match[],
  winPoints: number,
  drawPoints: number,
  lossPoints: number
): Record<string, { points: number; diff: number; goalsFor: number }> {
  const mini: Record<string, { points: number; diff: number; goalsFor: number }> = {};
  for (const id of teamIds) {
    mini[id] = { points: 0, diff: 0, goalsFor: 0 };
  }

  for (const m of matches) {
    if (!teamIds.has(m.homeTeamId) || !teamIds.has(m.awayTeamId)) continue;
    const hs = m.homeScore!;
    const as = m.awayScore!;
    mini[m.homeTeamId].goalsFor += hs;
    mini[m.homeTeamId].diff += hs - as;
    mini[m.awayTeamId].goalsFor += as;
    mini[m.awayTeamId].diff += as - hs;

    if (hs > as) {
      mini[m.homeTeamId].points += winPoints;
      mini[m.awayTeamId].points += lossPoints;
    } else if (hs < as) {
      mini[m.awayTeamId].points += winPoints;
      mini[m.homeTeamId].points += lossPoints;
    } else {
      mini[m.homeTeamId].points += drawPoints;
      mini[m.awayTeamId].points += drawPoints;
    }
  }

  return mini;
}

export function calculateStandings(tournament: Tournament): StandingRow[] {
  const statsMap: Record<string, BaseStat> = {};
  for (const team of tournament.teams) {
    statsMap[team.id] = {
      teamId: team.id,
      teamName: team.name,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      diff: 0,
      points: 0,
    };
  }

  const completed = getCompletedMatches(tournament);
  for (const m of completed) {
    const home = statsMap[m.homeTeamId];
    const away = statsMap[m.awayTeamId];
    if (!home || !away) continue;

    const hs = m.homeScore!;
    const as = m.awayScore!;

    home.played += 1;
    away.played += 1;
    home.goalsFor += hs;
    home.goalsAgainst += as;
    away.goalsFor += as;
    away.goalsAgainst += hs;

    if (hs > as) {
      home.wins += 1;
      away.losses += 1;
      home.points += tournament.winPoints;
      away.points += tournament.lossPoints;
    } else if (hs < as) {
      away.wins += 1;
      home.losses += 1;
      away.points += tournament.winPoints;
      home.points += tournament.lossPoints;
    } else {
      home.draws += 1;
      away.draws += 1;
      home.points += tournament.drawPoints;
      away.points += tournament.drawPoints;
    }
  }

  const list = Object.values(statsMap).map((s) => ({
    ...s,
    diff: s.goalsFor - s.goalsAgainst,
  }));

  // Group teams for tie-breaking
  const sorted = sortWithTiebreaker(
    list,
    completed,
    tournament.tiebreaker,
    tournament.winPoints,
    tournament.drawPoints,
    tournament.lossPoints
  );

  return sorted.map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
}

function sortWithTiebreaker(
  rows: BaseStat[],
  completedMatches: Match[],
  tiebreaker: Tournament['tiebreaker'],
  winPoints: number,
  drawPoints: number,
  lossPoints: number
): BaseStat[] {
  // First bucket by primary sort keys before H2H:
  // - h2h_first: bucket by points
  // - diff_first: bucket by (points, diff)
  const sortedPrimary = [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (tiebreaker === 'diff_first' && b.diff !== a.diff) {
      return b.diff - a.diff;
    }
    return 0;
  });

  const result: BaseStat[] = [];
  let i = 0;
  while (i < sortedPrimary.length) {
    const start = i;
    const ref = sortedPrimary[start];
    while (
      i < sortedPrimary.length &&
      sortedPrimary[i].points === ref.points &&
      (tiebreaker === 'h2h_first' || sortedPrimary[i].diff === ref.diff)
    ) {
      i++;
    }

    const group = sortedPrimary.slice(start, i);
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }

    const groupIds = new Set(group.map((g) => g.teamId));
    const mini = computeMiniTable(
      groupIds,
      completedMatches,
      winPoints,
      drawPoints,
      lossPoints
    );

    group.sort((a, b) => {
      const ma = mini[a.teamId];
      const mb = mini[b.teamId];
      if (mb.points !== ma.points) return mb.points - ma.points;
      if (mb.diff !== ma.diff) return mb.diff - ma.diff;
      if (mb.goalsFor !== ma.goalsFor) return mb.goalsFor - ma.goalsFor;

      if (b.diff !== a.diff) return b.diff - a.diff;
      if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      return a.teamName.localeCompare(b.teamName, 'uk');
    });

    result.push(...group);
  }

  return result;
}

export function filterTournamentsForStats(
  tournaments: Tournament[],
  sportFilter: string,
  periodFilter: StatsPeriodFilter,
  now: Date = new Date()
): Tournament[] {
  const cutoffMs = (() => {
    const dayMs = 24 * 60 * 60 * 1000;
    switch (periodFilter) {
      case '7d':
        return now.getTime() - 7 * dayMs;
      case '30d':
        return now.getTime() - 30 * dayMs;
      case '90d':
        return now.getTime() - 90 * dayMs;
      case 'year':
        return now.getTime() - 365 * dayMs;
      default:
        return null;
    }
  })();

  return tournaments.filter((t) => {
    if (sportFilter !== 'all' && t.sportName !== sportFilter) return false;
    if (cutoffMs !== null) {
      const tTime = new Date(t.createdAt).getTime();
      if (!Number.isNaN(tTime) && tTime < cutoffMs) return false;
    }
    return true;
  });
}

export function calculatePlayerRating(params: {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  diff: number;
}): number {
  const { played, wins, draws, losses, diff } = params;
  if (played <= 0) return 0;
  const winRate = wins / played;
  const avgDiff = diff / played;
  const expFactor = Math.min(1, played / 5);

  const netResultScore = wins * 25 + draws * 5 - losses * 18;
  const winRateBonus = Math.round((winRate - 0.5) * 80 * expFactor);
  const diffBonus = Math.round(
    Math.max(-15, Math.min(15, avgDiff)) * 2 * expFactor
  );
  const activityBonus = played * 2;

  return Math.round(netResultScore + winRateBonus + diffBonus + activityBonus);
}

export function calculateCumulativePlayerStats(
  tournaments: Tournament[],
  playersDb: Player[],
  sportFilter: string = 'all',
  periodFilter: StatsPeriodFilter = 'all',
  now: Date = new Date()
): CumulativePlayerStat[] {
  const filtered = filterTournamentsForStats(tournaments, sportFilter, periodFilter, now);
  // Sort chronologically ascending so streaks and recentForm reflect real match timeline
  const chronological = [...filtered].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const playerMap = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      isActive: boolean;
      tournamentIds: Set<string>;
      played: number;
      wins: number;
      draws: number;
      losses: number;
      goalsFor: number;
      goalsAgainst: number;
      points: number;
      outcomes: Array<'W' | 'D' | 'L'>;
    }
  >();

  const dbById = new Map(playersDb.map((p) => [p.id, p]));

  const ensureEntry = (playerId: string, fallbackName: string) => {
    const existing = playerMap.get(playerId);
    if (existing) return existing;
    const dbPlayer = dbById.get(playerId);
    const entry = {
      playerId,
      playerName: dbPlayer?.name ?? fallbackName,
      isActive: dbPlayer ? dbPlayer.isActive : true,
      tournamentIds: new Set<string>(),
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      outcomes: [] as Array<'W' | 'D' | 'L'>,
    };
    playerMap.set(playerId, entry);
    return entry;
  };

  for (const t of chronological) {
    const teamById = new Map(t.teams.map((tm) => [tm.id, tm]));
    const completed = getCompletedMatches(t);

    for (const m of completed) {
      const hs = m.homeScore!;
      const as = m.awayScore!;
      const homeTeam = teamById.get(m.homeTeamId);
      const awayTeam = teamById.get(m.awayTeamId);

      if (homeTeam) {
        for (const member of homeTeam.members) {
          const inRange =
            m.matchNumber >= member.fromMatchNumber &&
            (member.toMatchNumber === null || m.matchNumber <= member.toMatchNumber);
          if (!inRange) continue;

          const stat = ensureEntry(member.playerId, member.playerName);
          stat.tournamentIds.add(t.id);
          stat.played += 1;
          stat.goalsFor += hs;
          stat.goalsAgainst += as;
          if (hs > as) {
            stat.wins += 1;
            stat.points += t.winPoints;
            stat.outcomes.push('W');
          } else if (hs < as) {
            stat.losses += 1;
            stat.points += t.lossPoints;
            stat.outcomes.push('L');
          } else {
            stat.draws += 1;
            stat.points += t.drawPoints;
            stat.outcomes.push('D');
          }
        }
      }

      if (awayTeam) {
        for (const member of awayTeam.members) {
          const inRange =
            m.matchNumber >= member.fromMatchNumber &&
            (member.toMatchNumber === null || m.matchNumber <= member.toMatchNumber);
          if (!inRange) continue;

          const stat = ensureEntry(member.playerId, member.playerName);
          stat.tournamentIds.add(t.id);
          stat.played += 1;
          stat.goalsFor += as;
          stat.goalsAgainst += hs;
          if (as > hs) {
            stat.wins += 1;
            stat.points += t.winPoints;
            stat.outcomes.push('W');
          } else if (as < hs) {
            stat.losses += 1;
            stat.points += t.lossPoints;
            stat.outcomes.push('L');
          } else {
            stat.draws += 1;
            stat.points += t.drawPoints;
            stat.outcomes.push('D');
          }
        }
      }
    }
  }

  return Array.from(playerMap.values())
    .map((s) => {
      const diff = s.goalsFor - s.goalsAgainst;
      let bestStreak = 0;
      let curStreak = 0;
      for (const out of s.outcomes) {
        if (out === 'W') {
          curStreak += 1;
          if (curStreak > bestStreak) bestStreak = curStreak;
        } else {
          curStreak = 0;
        }
      }
      const round1 = (val: number) => Math.round(val * 10) / 10;
      return {
        playerId: s.playerId,
        playerName: s.playerName,
        isActive: s.isActive,
        tournamentsCount: s.tournamentIds.size,
        played: s.played,
        wins: s.wins,
        draws: s.draws,
        losses: s.losses,
        goalsFor: s.goalsFor,
        goalsAgainst: s.goalsAgainst,
        diff,
        points: s.points,
        winRate: s.played > 0 ? Math.round((s.wins / s.played) * 100) : 0,
        rating: calculatePlayerRating({
          played: s.played,
          wins: s.wins,
          draws: s.draws,
          losses: s.losses,
          diff,
        }),
        avgGoalsFor: s.played > 0 ? round1(s.goalsFor / s.played) : 0,
        avgGoalsAgainst: s.played > 0 ? round1(s.goalsAgainst / s.played) : 0,
        avgDiff: s.played > 0 ? round1(diff / s.played) : 0,
        pointsPerGame: s.played > 0 ? round1(s.points / s.played) : 0,
        bestStreak,
        recentForm: s.outcomes.slice(-5),
      };
    })
    .sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      if (b.points !== a.points) return b.points - a.points;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.diff !== a.diff) return b.diff - a.diff;
      return a.playerName.localeCompare(b.playerName, 'uk');
    });
}

export function syncTournamentTeamNames(
  tournaments: Tournament[],
  permanentTeams: PermanentTeam[]
): Tournament[] {
  if (permanentTeams.length === 0) return tournaments;
  const teamNameById = new Map(
    permanentTeams.map((pt) => [pt.id, pt.name.trim()])
  );
  let changed = false;
  const next = tournaments.map((t) => {
    let tChanged = false;
    const nextTeams = t.teams.map((tm) => {
      if (!tm.permanentTeamId) return tm;
      const latestName = teamNameById.get(tm.permanentTeamId);
      if (latestName && latestName !== tm.name) {
        tChanged = true;
        return { ...tm, name: latestName };
      }
      return tm;
    });
    if (!tChanged) return t;
    changed = true;
    return { ...t, teams: nextTeams };
  });
  return changed ? next : tournaments;
}

export function calculateCumulativeTeamStats(
  tournaments: Tournament[],
  sportFilter: string = 'all',
  periodFilter: StatsPeriodFilter = 'all',
  now: Date = new Date(),
  permanentTeams: PermanentTeam[] = []
): CumulativeTeamStat[] {
  const filtered = filterTournamentsForStats(tournaments, sportFilter, periodFilter, now);
  const permNameById = new Map(
    permanentTeams.map((pt) => [pt.id, pt.name.trim()])
  );
  const teamMap = new Map<
    string,
    {
      teamKey: string;
      teamName: string;
      tournamentIds: Set<string>;
      played: number;
      wins: number;
      draws: number;
      losses: number;
      goalsFor: number;
      goalsAgainst: number;
      points: number;
    }
  >();

  for (const t of filtered) {
    const standings = calculateStandings(t);
    const teamById = new Map(t.teams.map((tm) => [tm.id, tm]));

    for (const row of standings) {
      if (row.played === 0) continue;
      const tTeam = teamById.get(row.teamId);
      const resolvedPermName = tTeam?.permanentTeamId
        ? permNameById.get(tTeam.permanentTeamId)
        : undefined;
      // Group by normalized team name (or permanentTeamId if matched)
      const normalizedName = (resolvedPermName || row.teamName).trim();
      const key = tTeam?.permanentTeamId
        ? `perm:${tTeam.permanentTeamId}`
        : `name:${normalizedName.toLowerCase()}`;

      let entry = teamMap.get(key);
      if (!entry) {
        entry = {
          teamKey: key,
          teamName: normalizedName,
          tournamentIds: new Set<string>(),
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          points: 0,
        };
        teamMap.set(key, entry);
      }

      entry.tournamentIds.add(t.id);
      entry.played += row.played;
      entry.wins += row.wins;
      entry.draws += row.draws;
      entry.losses += row.losses;
      entry.goalsFor += row.goalsFor;
      entry.goalsAgainst += row.goalsAgainst;
      entry.points += row.points;
    }
  }

  return Array.from(teamMap.values())
    .map((s) => {
      const diff = s.goalsFor - s.goalsAgainst;
      return {
        teamKey: s.teamKey,
        teamName: s.teamName,
        tournamentsCount: s.tournamentIds.size,
        played: s.played,
        wins: s.wins,
        draws: s.draws,
        losses: s.losses,
        goalsFor: s.goalsFor,
        goalsAgainst: s.goalsAgainst,
        diff,
        points: s.points,
        winRate: s.played > 0 ? Math.round((s.wins / s.played) * 100) : 0,
        rating: calculatePlayerRating({
          played: s.played,
          wins: s.wins,
          draws: s.draws,
          losses: s.losses,
          diff,
        }),
      };
    })
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.diff !== a.diff) return b.diff - a.diff;
      return a.teamName.localeCompare(b.teamName, 'uk');
    });
}

export interface TeamDualRating {
  teamHistoryRating: number;
  teamPlayed: number;
  teamWins: number;
  teamDraws: number;
  teamLosses: number;
  rosterPlayersRating: number;
  ratedPlayersCount: number;
  totalRosterCount: number;
}

export function calculateTeamDualRating(
  team: Pick<TournamentTeam, 'name' | 'permanentTeamId' | 'members'>,
  allTournaments: Tournament[],
  playersDb: Player[],
  profileId?: string
): TeamDualRating {
  const normalizedTargetName = team.name.trim().toLowerCase();
  const scopedTournaments = profileId
    ? allTournaments.filter((t) => t.profileId === profileId)
    : allTournaments;
  const scopedPlayers = profileId
    ? playersDb.filter((p) => p.profileId === profileId)
    : playersDb;

  let teamPlayed = 0;
  let teamWins = 0;
  let teamDraws = 0;
  let teamLosses = 0;
  let teamGoalsFor = 0;
  let teamGoalsAgainst = 0;

  for (const t of scopedTournaments) {
    const matchingTeamIds = new Set(
      t.teams
        .filter((tm) => {
          if (team.permanentTeamId && tm.permanentTeamId) {
            return tm.permanentTeamId === team.permanentTeamId;
          }
          return tm.name.trim().toLowerCase() === normalizedTargetName;
        })
        .map((tm) => tm.id)
    );
    if (matchingTeamIds.size === 0) continue;

    for (const m of getCompletedMatches(t)) {
      const hs = m.homeScore!;
      const as = m.awayScore!;
      if (matchingTeamIds.has(m.homeTeamId)) {
        teamPlayed += 1;
        teamGoalsFor += hs;
        teamGoalsAgainst += as;
        if (hs > as) teamWins += 1;
        else if (hs < as) teamLosses += 1;
        else teamDraws += 1;
      }
      if (matchingTeamIds.has(m.awayTeamId)) {
        teamPlayed += 1;
        teamGoalsFor += as;
        teamGoalsAgainst += hs;
        if (as > hs) teamWins += 1;
        else if (as < hs) teamLosses += 1;
        else teamDraws += 1;
      }
    }
  }

  const teamHistoryRating = calculatePlayerRating({
    played: teamPlayed,
    wins: teamWins,
    draws: teamDraws,
    losses: teamLosses,
    diff: teamGoalsFor - teamGoalsAgainst,
  });

  const playerStats = calculateCumulativePlayerStats(
    scopedTournaments,
    scopedPlayers
  );
  const statByPlayerId = new Map(playerStats.map((ps) => [ps.playerId, ps]));

  let ratingSum = 0;
  let ratedPlayersCount = 0;
  for (const member of team.members) {
    const pStat = statByPlayerId.get(member.playerId);
    if (pStat && pStat.played > 0) {
      ratingSum += pStat.rating;
      ratedPlayersCount += 1;
    }
  }

  const rosterPlayersRating =
    ratedPlayersCount > 0 ? Math.round(ratingSum / ratedPlayersCount) : 0;

  return {
    teamHistoryRating,
    teamPlayed,
    teamWins,
    teamDraws,
    teamLosses,
    rosterPlayersRating,
    ratedPlayersCount,
    totalRosterCount: team.members.length,
  };
}

export function getTournamentTeamRegularPlayers(
  tournament: Tournament,
  team: TournamentTeam,
  playersDb: Player[] = []
): string[] {
  if (!team.members || team.members.length === 0) return [];

  const dbNameById = new Map(playersDb.map((p) => [p.id, p.name]));
  const teamMatchNumbers = tournament.rounds
    .flatMap((r) => r.matches)
    .filter((m) => m.homeTeamId === team.id || m.awayTeamId === team.id)
    .map((m) => m.matchNumber);

  const totalTeamMatches = teamMatchNumbers.length;
  const seenPlayerIds = new Set<string>();
  const result: string[] = [];

  for (const member of team.members) {
    if (seenPlayerIds.has(member.playerId)) continue;
    seenPlayerIds.add(member.playerId);

    if (totalTeamMatches > 0) {
      const coveredMatches = teamMatchNumbers.filter(
        (num) =>
          num >= member.fromMatchNumber &&
          (member.toMatchNumber === null || num <= member.toMatchNumber)
      ).length;

      if (coveredMatches === 0) continue;
      // Exclude temporary players who only joined/played for 1 or 2 matches of this team
      if (coveredMatches <= 2 && coveredMatches < totalTeamMatches) {
        continue;
      }
    } else if (member.fromMatchNumber > 1 || member.toMatchNumber !== null) {
      continue;
    }

    const displayName = (dbNameById.get(member.playerId) ?? member.playerName).trim();
    if (displayName) {
      result.push(displayName);
    }
  }

  return result;
}

export function getTournamentTeamsRegularPlayersMap(
  tournament: Tournament,
  playersDb: Player[] = []
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const team of tournament.teams) {
    map[team.id] = getTournamentTeamRegularPlayers(tournament, team, playersDb);
  }
  return map;
}

export function formatStandingsAsText(
  tournament: Tournament,
  standings: StandingRow[],
  playersDb: Player[] = []
): string {
  const header = `🏆 ${tournament.title} (${tournament.sportName})`;
  const divider = '────────────────────────';
  const playersMap = getTournamentTeamsRegularPlayersMap(tournament, playersDb);
  const lines = standings.map((r) => {
    const diffStr = r.diff > 0 ? `+${r.diff}` : `${r.diff}`;
    const mainLine = `${r.rank}. ${r.teamName} — ${r.points} очк. (І:${r.played} В:${r.wins} Н:${r.draws} П:${r.losses} | ${r.goalsFor}:${r.goalsAgainst}, ${diffStr})`;
    const regularPlayers = playersMap[r.teamId] ?? [];
    if (regularPlayers.length > 0) {
      return `${mainLine}\n   ${regularPlayers.join(', ')}`;
    }
    return mainLine;
  });
  return [header, divider, ...lines].join('\n');
}

export function formatPlayedMatchesAsText(
  tournament: Tournament,
  playedMatches: Match[]
): string {
  const teamMap = new Map(tournament.teams.map((t) => [t.id, t.name]));
  const header = `📋 ${tournament.title} (${tournament.sportName}) — Зіграні матчі`;
  const divider = '────────────────────────';
  const lines = playedMatches.map((m) => {
    const h = teamMap.get(m.homeTeamId) ?? 'Команда 1';
    const a = teamMap.get(m.awayTeamId) ?? 'Команда 2';
    return `#${m.matchNumber} (Тур ${m.roundNumber}): ${h} ${m.homeScore} : ${m.awayScore} ${a}`;
  });
  return [header, divider, ...lines].join('\n');
}

export function formatCumulativeStatsAsText(
  mode: 'players' | 'teams',
  rows: Array<CumulativePlayerStat | CumulativeTeamStat>,
  sportLabel: string,
  periodLabel: string
): string {
  const title =
    mode === 'players'
      ? `📊 Рейтинг і статистика гравців • ${sportLabel} (${periodLabel})`
      : `📊 Статистика команд • ${sportLabel} (${periodLabel})`;
  const divider = '────────────────────────';
  const lines = rows.map((r, idx) => {
    const diffStr = r.diff > 0 ? `+${r.diff}` : `${r.diff}`;
    if ('playerName' in r) {
      const ratingStr = r.rating > 0 ? `+${r.rating}` : `${r.rating}`;
      return `${idx + 1}. ${r.playerName} — Рейт:${ratingStr} | ${r.points} очк. (${r.winRate}% пер., Т:${r.tournamentsCount}, І:${r.played}, В/Н/П:${r.wins}/${r.draws}/${r.losses}, ${diffStr})`;
    }
    const ratingStr = r.rating > 0 ? `+${r.rating}` : `${r.rating}`;
    return `${idx + 1}. ${r.teamName} — Рейт:${ratingStr} | ${r.points} очк. (${r.winRate}% пер., Т:${r.tournamentsCount}, І:${r.played}, В/Н/П:${r.wins}/${r.draws}/${r.losses}, ${diffStr})`;
  });
  return [title, divider, ...lines].join('\n');
}

export function getTournamentPlayerRows(
  tournament: Tournament,
  playersDb: Player[]
): TournamentPlayerRow[] {
  const scopedPlayers = playersDb.filter((p) => p.profileId === tournament.profileId);
  const stats = calculateCumulativePlayerStats([tournament], scopedPlayers);

  const playerTeamsMap = new Map<string, string[]>();
  const completed = getCompletedMatches(tournament);

  for (const tm of tournament.teams) {
    for (const m of tm.members) {
      const playedInTeam = completed.some(
        (match) =>
          (match.homeTeamId === tm.id || match.awayTeamId === tm.id) &&
          match.matchNumber >= m.fromMatchNumber &&
          (m.toMatchNumber === null || match.matchNumber <= m.toMatchNumber)
      );
      if (!playedInTeam) continue;
      const list = playerTeamsMap.get(m.playerId) ?? [];
      if (!list.includes(tm.name)) list.push(tm.name);
      playerTeamsMap.set(m.playerId, list);
    }
  }

  return stats
    .map((row) => ({
      ...row,
      teamsLabel: (playerTeamsMap.get(row.playerId) ?? []).join(', ') || '–',
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.diff !== a.diff) return b.diff - a.diff;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.playerName.localeCompare(b.playerName, 'uk');
    });
}

export function formatTournamentPlayersAsText(
  tournament: Tournament,
  rows: TournamentPlayerRow[]
): string {
  const title = `🏅 ${tournament.title} (${tournament.sportName}) — Результати гравців`;
  const divider = '────────────────────────';
  const lines = rows.map((r, idx) => {
    const diffStr = r.diff > 0 ? `+${r.diff}` : `${r.diff}`;
    const ratingStr = r.rating > 0 ? `+${r.rating}` : `${r.rating}`;
    return `${idx + 1}. ${r.playerName} (${r.teamsLabel}) — ${r.points} очк. | І:${r.played} В/Н/П:${r.wins}/${r.draws}/${r.losses} | ${diffStr} | %:${r.winRate}% | Рейт:${ratingStr}`;
  });
  return [title, divider, ...lines].join('\n');
}
