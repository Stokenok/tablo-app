import type { Match, Round, TournamentTeam } from '../types';

function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface TeamStreakState {
  playStreak: Record<string, number>;
  waitStreak: Record<string, number>;
  homeCount: Record<string, number>;
  awayCount: Record<string, number>;
  pairHostBalance: Record<string, number>; // key `${a}|${b}` where a < b: positive means a hosted b more
}

function getPairKey(a: string, b: string): [string, string] {
  return a < b ? [`${a}|${b}`, a] : [`${b}|${a}`, b];
}

function computeInitialState(
  teamIds: string[],
  previousRounds: Round[]
): TeamStreakState {
  const playStreak: Record<string, number> = {};
  const waitStreak: Record<string, number> = {};
  const homeCount: Record<string, number> = {};
  const awayCount: Record<string, number> = {};
  const pairHostBalance: Record<string, number> = {};

  for (const id of teamIds) {
    playStreak[id] = 0;
    waitStreak[id] = 0;
    homeCount[id] = 0;
    awayCount[id] = 0;
  }

  const allMatches = previousRounds.flatMap((r) => r.matches);
  for (const m of allMatches) {
    for (const id of teamIds) {
      if (id === m.homeTeamId || id === m.awayTeamId) {
        playStreak[id] = (playStreak[id] ?? 0) + 1;
        waitStreak[id] = 0;
      } else {
        playStreak[id] = 0;
        waitStreak[id] = (waitStreak[id] ?? 0) + 1;
      }
    }
    homeCount[m.homeTeamId] = (homeCount[m.homeTeamId] ?? 0) + 1;
    awayCount[m.awayTeamId] = (awayCount[m.awayTeamId] ?? 0) + 1;

    const [key, firstId] = getPairKey(m.homeTeamId, m.awayTeamId);
    const delta = m.homeTeamId === firstId ? 1 : -1;
    pairHostBalance[key] = (pairHostBalance[key] ?? 0) + delta;
  }

  return { playStreak, waitStreak, homeCount, awayCount, pairHostBalance };
}

function buildAllPairs(teamIds: string[]): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < teamIds.length; i++) {
    for (let j = i + 1; j < teamIds.length; j++) {
      pairs.push([teamIds[i], teamIds[j]]);
    }
  }
  return pairs;
}

function solveConstrainedOrder(
  teamIds: string[],
  pairs: Array<[string, string]>,
  initialPlay: Record<string, number>,
  initialWait: Record<string, number>,
  maxPlay: number,
  maxWait: number,
  rng: () => number
): Array<[string, string]> | null {
  const total = pairs.length;
  const used = new Array<boolean>(total).fill(false);
  const chosen: Array<[string, string]> = [];

  let ops = 0;
  const MAX_OPS = 8000;

  const backtrack = (
    step: number,
    play: Record<string, number>,
    wait: Record<string, number>
  ): boolean => {
    if (++ops > MAX_OPS) return false;
    if (step === total) {
      if (teamIds.length === 4) {
        const mustPlay = teamIds.filter((id) => wait[id] >= 2);
        const mustWait = teamIds.filter((id) => play[id] >= 2);
        if (mustPlay.length > 2 || mustWait.length > 2) return false;
        if (
          mustPlay.length === 2 &&
          mustWait.length >= 2 &&
          mustPlay.some((id) => mustWait.includes(id))
        ) {
          return false;
        }
      }
      return true;
    }

    const candidateIndices = shuffleArray(
      pairs.map((_, idx) => idx).filter((idx) => !used[idx]),
      rng
    );

    candidateIndices.sort((idxA, idxB) => {
      const [a1, a2] = pairs[idxA];
      const [b1, b2] = pairs[idxB];
      const urgencyA =
        (wait[a1] >= maxWait ? 10 : wait[a1]) +
        (wait[a2] >= maxWait ? 10 : wait[a2]);
      const urgencyB =
        (wait[b1] >= maxWait ? 10 : wait[b1]) +
        (wait[b2] >= maxWait ? 10 : wait[b2]);
      return urgencyB - urgencyA;
    });

    for (const idx of candidateIndices) {
      const [t1, t2] = pairs[idx];
      let valid = true;
      const nextPlay: Record<string, number> = {};
      const nextWait: Record<string, number> = {};

      for (const id of teamIds) {
        if (id === t1 || id === t2) {
          nextPlay[id] = play[id] + 1;
          nextWait[id] = 0;
          if (nextPlay[id] > maxPlay) {
            valid = false;
            break;
          }
        } else {
          nextPlay[id] = 0;
          nextWait[id] = wait[id] + 1;
          if (nextWait[id] > maxWait) {
            valid = false;
            break;
          }
        }
      }

      if (!valid) continue;

      used[idx] = true;
      chosen.push(pairs[idx]);
      if (backtrack(step + 1, nextPlay, nextWait)) {
        return true;
      }
      chosen.pop();
      used[idx] = false;
    }

    return false;
  };

  if (backtrack(0, { ...initialPlay }, { ...initialWait })) {
    return chosen;
  }
  return null;
}

function assignOptimalRoundOrientations(
  teamIds: string[],
  orderedPairs: Array<[string, string]>,
  state: TeamStreakState,
  rng: () => number
): Array<{ homeTeamId: string; awayTeamId: string }> {
  const n = orderedPairs.length;

  // Greedy balance for large match counts (6+ teams -> 15+ pairs)
  if (n > 12) {
    const homeTmp: Record<string, number> = { ...state.homeCount };
    const awayTmp: Record<string, number> = { ...state.awayCount };
    const pairTmp: Record<string, number> = { ...state.pairHostBalance };

    return orderedPairs.map(([a, b]) => {
      const diffA = (homeTmp[a] ?? 0) - (awayTmp[a] ?? 0);
      const diffB = (homeTmp[b] ?? 0) - (awayTmp[b] ?? 0);
      const [key, firstId] = getPairKey(a, b);
      const pairVal = pairTmp[key] ?? 0;

      // Score if a hosts b vs b hosts a
      const aHostsPenalty =
        (diffA + 1) * (diffA + 1) +
        (diffB - 1) * (diffB - 1) +
        Math.pow(pairVal + (a === firstId ? 1 : -1), 2);
      const bHostsPenalty =
        (diffA - 1) * (diffA - 1) +
        (diffB + 1) * (diffB + 1) +
        Math.pow(pairVal + (b === firstId ? 1 : -1), 2);

      const flip =
        bHostsPenalty < aHostsPenalty ||
        (bHostsPenalty === aHostsPenalty && rng() < 0.5);
      const home = flip ? b : a;
      const away = flip ? a : b;
      homeTmp[home] = (homeTmp[home] ?? 0) + 1;
      awayTmp[away] = (awayTmp[away] ?? 0) + 1;
      pairTmp[key] = (pairTmp[key] ?? 0) + (home === firstId ? 1 : -1);
      return { homeTeamId: home, awayTeamId: away };
    });
  }

  const totalMasks = 1 << n;
  let bestScore = Infinity;
  let bestMasks: number[] = [];

  for (let mask = 0; mask < totalMasks; mask++) {
    const homeTmp: Record<string, number> = { ...state.homeCount };
    const awayTmp: Record<string, number> = { ...state.awayCount };
    const pairTmp: Record<string, number> = { ...state.pairHostBalance };

    for (let i = 0; i < n; i++) {
      const [a, b] = orderedPairs[i];
      const flip = (mask & (1 << i)) !== 0;
      const home = flip ? b : a;
      const away = flip ? a : b;
      homeTmp[home] = (homeTmp[home] ?? 0) + 1;
      awayTmp[away] = (awayTmp[away] ?? 0) + 1;
      const [key, firstId] = getPairKey(home, away);
      pairTmp[key] = (pairTmp[key] ?? 0) + (home === firstId ? 1 : -1);
    }

    let imbalancePenalty = 0;
    for (const id of teamIds) {
      const diff = (homeTmp[id] ?? 0) - (awayTmp[id] ?? 0);
      imbalancePenalty += diff * diff;
    }

    let pairPenalty = 0;
    for (const val of Object.values(pairTmp)) {
      pairPenalty += val * val;
    }

    const totalScore = imbalancePenalty * 100 + pairPenalty;
    if (totalScore < bestScore) {
      bestScore = totalScore;
      bestMasks = [mask];
    } else if (totalScore === bestScore) {
      bestMasks.push(mask);
    }
  }

  const chosenMask =
    bestMasks[Math.floor(rng() * bestMasks.length)] ?? 0;

  return orderedPairs.map(([a, b], i) => {
    const flip = (chosenMask & (1 << i)) !== 0;
    return flip
      ? { homeTeamId: b, awayTeamId: a }
      : { homeTeamId: a, awayTeamId: b };
  });
}

export function generateNextRound(
  teams: TournamentTeam[],
  previousRounds: Round[],
  makeId: () => string = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  rng: () => number = Math.random
): Round {
  const teamIds = teams.map((t) => t.id);
  const roundNumber = previousRounds.length + 1;
  const previousMatchesCount = previousRounds.reduce(
    (sum, r) => sum + r.matches.length,
    0
  );

  // Each subsequent round mirrors the previous round's match order, swapping Home and Away
  if (previousRounds.length > 0) {
    const prevRound = previousRounds[previousRounds.length - 1];
    const matches: Match[] = prevRound.matches.map((prevMatch, idx) => ({
      id: makeId(),
      matchNumber: previousMatchesCount + idx + 1,
      roundNumber,
      homeTeamId: prevMatch.awayTeamId,
      awayTeamId: prevMatch.homeTeamId,
      homeScore: null,
      awayScore: null,
    }));
    return {
      roundNumber,
      matches,
    };
  }

  const state = computeInitialState(teamIds, previousRounds);
  const rawPairs = buildAllPairs(teamIds);

  let orderedPairs: Array<[string, string]>;
  if (teamIds.length === 4) {
    orderedPairs =
      solveConstrainedOrder(
        teamIds,
        rawPairs,
        state.playStreak,
        state.waitStreak,
        2,
        2,
        rng
      ) ?? shuffleArray(rawPairs, rng);
  } else if (teamIds.length === 3) {
    orderedPairs =
      solveConstrainedOrder(
        teamIds,
        rawPairs,
        state.playStreak,
        state.waitStreak,
        2,
        1,
        rng
      ) ?? shuffleArray(rawPairs, rng);
  } else if (teamIds.length >= 5) {
    orderedPairs =
      solveConstrainedOrder(
        teamIds,
        rawPairs,
        state.playStreak,
        state.waitStreak,
        2,
        Math.max(2, teamIds.length - 1),
        rng
      ) ??
      solveConstrainedOrder(
        teamIds,
        rawPairs,
        state.playStreak,
        state.waitStreak,
        2,
        teamIds.length,
        rng
      ) ??
      shuffleArray(rawPairs, rng);
  } else {
    orderedPairs = rawPairs;
  }

  const oriented = assignOptimalRoundOrientations(
    teamIds,
    orderedPairs,
    state,
    rng
  );

  const matches: Match[] = oriented.map((pair, idx) => ({
    id: makeId(),
    matchNumber: previousMatchesCount + idx + 1,
    roundNumber,
    homeTeamId: pair.homeTeamId,
    awayTeamId: pair.awayTeamId,
    homeScore: null,
    awayScore: null,
  }));

  return {
    roundNumber,
    matches,
  };
}

export function verifyFourTeamScheduleConstraints(
  teamIds: string[],
  rounds: Round[]
): { ok: boolean; maxPlayStreak: number; maxWaitStreak: number; reason?: string } {
  const allMatches = rounds.flatMap((r) => r.matches);
  const play: Record<string, number> = {};
  const wait: Record<string, number> = {};
  let maxPlayStreak = 0;
  let maxWaitStreak = 0;

  for (const id of teamIds) {
    play[id] = 0;
    wait[id] = 0;
  }

  for (const m of allMatches) {
    for (const id of teamIds) {
      if (id === m.homeTeamId || id === m.awayTeamId) {
        play[id] += 1;
        wait[id] = 0;
        if (play[id] > maxPlayStreak) maxPlayStreak = play[id];
        if (play[id] > 2) {
          return {
            ok: false,
            maxPlayStreak,
            maxWaitStreak,
            reason: `Team ${id} played ${play[id]} consecutive matches at match #${m.matchNumber}`,
          };
        }
      } else {
        play[id] = 0;
        wait[id] += 1;
        if (wait[id] > maxWaitStreak) maxWaitStreak = wait[id];
        if (wait[id] > 2) {
          return {
            ok: false,
            maxPlayStreak,
            maxWaitStreak,
            reason: `Team ${id} waited ${wait[id]} consecutive matches at match #${m.matchNumber}`,
          };
        }
      }
    }
  }

  return { ok: true, maxPlayStreak, maxWaitStreak };
}

function remapTeamParticipationRanges(
  teams: TournamentTeam[],
  survivingOldMatchNumbers: number[]
): TournamentTeam[] {
  return teams.map((team) => ({
    ...team,
    members: team.members.map((member) => {
      const firstIdx = survivingOldMatchNumbers.findIndex(
        (oldNum) => oldNum >= member.fromMatchNumber
      );
      const nextFrom =
        firstIdx !== -1 ? firstIdx + 1 : survivingOldMatchNumbers.length + 1;

      let nextTo: number | null = null;
      if (member.toMatchNumber !== null) {
        let lastIdx = -1;
        for (let i = 0; i < survivingOldMatchNumbers.length; i++) {
          if (survivingOldMatchNumbers[i] <= member.toMatchNumber) {
            lastIdx = i;
          }
        }
        nextTo = lastIdx !== -1 ? lastIdx + 1 : 0;
      }

      return {
        ...member,
        fromMatchNumber: nextFrom,
        toMatchNumber: nextTo,
      };
    }),
  }));
}

function normalizeTournamentRoundsAndRanges(
  teams: TournamentTeam[],
  rounds: Round[]
): { teams: TournamentTeam[]; rounds: Round[] } {
  const nonEmptyRounds = rounds.filter((r) => r.matches.length > 0);
  const finalRoundsSource =
    nonEmptyRounds.length > 0 ? nonEmptyRounds : [{ roundNumber: 1, matches: [] }];

  const survivingOldNumbers: number[] = [];
  let matchCounter = 1;

  const normalizedRounds: Round[] = finalRoundsSource.map((round, rIdx) => {
    const roundNumber = rIdx + 1;
    const matches: Match[] = round.matches.map((m) => {
      survivingOldNumbers.push(m.matchNumber);
      return {
        ...m,
        roundNumber,
        matchNumber: matchCounter++,
      };
    });
    return {
      roundNumber,
      matches,
    };
  });

  const remappedTeams = remapTeamParticipationRanges(teams, survivingOldNumbers);
  return {
    teams: remappedTeams,
    rounds: normalizedRounds,
  };
}

export function removeMatchFromTournament<
  T extends { teams: TournamentTeam[]; rounds: Round[] },
>(tournament: T, matchId: string): T {
  const updatedRounds = tournament.rounds.map((r) => ({
    ...r,
    matches: r.matches.filter((m) => m.id !== matchId),
  }));

  const normalized = normalizeTournamentRoundsAndRanges(
    tournament.teams,
    updatedRounds
  );

  return {
    ...tournament,
    teams: normalized.teams,
    rounds: normalized.rounds,
  };
}

export function removeTeamFromTournament<
  T extends { teams: TournamentTeam[]; rounds: Round[] },
>(
  tournament: T,
  teamId: string,
  makeId?: () => string
): T {
  if (tournament.teams.length <= 2) {
    return tournament;
  }

  const remainingTeams = tournament.teams.filter((t) => t.id !== teamId);
  if (remainingTeams.length === tournament.teams.length) {
    return tournament;
  }

  const filteredRounds = tournament.rounds
    .map((r) => ({
      ...r,
      matches: r.matches.filter(
        (m) => m.homeTeamId !== teamId && m.awayTeamId !== teamId
      ),
    }))
    .filter((r) => r.matches.length > 0);

  if (filteredRounds.length === 0) {
    const freshRound = generateNextRound(remainingTeams, [], makeId);
    const remapped = remapTeamParticipationRanges(remainingTeams, []);
    return {
      ...tournament,
      teams: remapped,
      rounds: [freshRound],
    };
  }

  // Re-normalize surviving matches first (preserves all played scores & remaps participation ranges)
  const normalized = normalizeTournamentRoundsAndRanges(
    remainingTeams,
    filteredRounds
  );

  // If any trailing or unplayed rounds have zero played scores, regenerate them cleanly
  // so schedule order & Home/Away balance match the reduced team count.
  const rebuiltRounds: Round[] = [];
  for (let i = 0; i < normalized.rounds.length; i++) {
    const round = normalized.rounds[i];
    const hasPlayed = round.matches.some(
      (m) => m.homeScore !== null && m.awayScore !== null
    );
    if (hasPlayed) {
      rebuiltRounds.push(round);
    } else {
      rebuiltRounds.push(generateNextRound(remainingTeams, rebuiltRounds, makeId));
    }
  }

  return {
    ...tournament,
    teams: normalized.teams,
    rounds: rebuiltRounds,
  };
}

function defaultMakeMatchId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function remapRangesWithAnchors(
  teams: TournamentTeam[],
  anchors: Array<{ oldNum: number; newNum: number }>,
  totalNewMatches: number
): TournamentTeam[] {
  if (anchors.length === 0) {
    return teams.map((team) => ({
      ...team,
      members: team.members.map((m) => ({
        ...m,
        fromMatchNumber: 1,
        toMatchNumber: m.toMatchNumber !== null ? 0 : null,
      })),
    }));
  }

  return teams.map((team) => ({
    ...team,
    members: team.members.map((member) => {
      const firstAnchor = anchors.find((a) => a.oldNum >= member.fromMatchNumber);
      const nextFrom = firstAnchor
        ? firstAnchor.newNum
        : totalNewMatches + 1;

      let nextTo: number | null = null;
      if (member.toMatchNumber !== null) {
        let lastAnchor: { oldNum: number; newNum: number } | undefined;
        for (const a of anchors) {
          if (a.oldNum <= member.toMatchNumber) {
            lastAnchor = a;
          }
        }
        nextTo = lastAnchor ? lastAnchor.newNum : 0;
      }

      return {
        ...member,
        fromMatchNumber: nextFrom,
        toMatchNumber: nextTo,
      };
    }),
  }));
}

export function addTeamToTournament<
  T extends { teams: TournamentTeam[]; rounds: Round[] },
>(
  tournament: T,
  newTeam: TournamentTeam,
  makeId: () => string = defaultMakeMatchId,
  rng: () => number = Math.random
): T {
  const normalizedNewName = newTeam.name.trim().toLowerCase();
  if (!normalizedNewName) return tournament;
  if (
    tournament.teams.some(
      (t) =>
        t.id === newTeam.id ||
        t.name.trim().toLowerCase() === normalizedNewName
    )
  ) {
    return tournament;
  }

  const updatedTeams = [...tournament.teams, newTeam];
  const updatedTeamIds = updatedTeams.map((t) => t.id);

  if (tournament.rounds.length === 0) {
    return {
      ...tournament,
      teams: updatedTeams,
      rounds: [generateNextRound(updatedTeams, [], makeId, rng)],
    };
  }

  // Record old match numbers by ID and round start numbers before rebuilding
  const oldMatchNumberById = new Map<string, number>();
  const oldRoundFirstMatchNum = new Map<number, number>();
  for (let rIdx = 0; rIdx < tournament.rounds.length; rIdx++) {
    const r = tournament.rounds[rIdx];
    if (r.matches.length > 0) {
      oldRoundFirstMatchNum.set(rIdx, r.matches[0].matchNumber);
    }
    for (const m of r.matches) {
      oldMatchNumberById.set(m.id, m.matchNumber);
    }
  }

  const rebuiltRounds: Round[] = [];
  const anchors: Array<{ oldNum: number; newNum: number }> = [];
  let matchCounter = 1;

  for (let rIdx = 0; rIdx < tournament.rounds.length; rIdx++) {
    const oldRound = tournament.rounds[rIdx];
    const roundNumber = rIdx + 1;
    const playedMatches = oldRound.matches.filter(
      (m) => m.homeScore !== null && m.awayScore !== null
    );
    const unplayedMatches = oldRound.matches.filter(
      (m) => m.homeScore === null || m.awayScore === null
    );

    if (playedMatches.length === 0) {
      // Regenerate full round with the expanded team list (mirrors previous round if rIdx > 0)
      const generated = generateNextRound(updatedTeams, rebuiltRounds, makeId, rng);
      const firstOldNum = oldRoundFirstMatchNum.get(rIdx);
      const numberedMatches = generated.matches.map((m, idx) => {
        const newNum = matchCounter++;
        if (idx === 0 && firstOldNum !== undefined) {
          anchors.push({ oldNum: firstOldNum, newNum });
        }
        return {
          ...m,
          roundNumber,
          matchNumber: newNum,
        };
      });
      rebuiltRounds.push({ roundNumber, matches: numberedMatches });
      continue;
    }

    // Round has already-played matches: keep them intact, then append/interleave unplayed + missing new-team pairs
    const playedPairKeys = new Set<string>();
    for (const m of playedMatches) {
      const [key] = getPairKey(m.homeTeamId, m.awayTeamId);
      playedPairKeys.add(key);
    }

    const unplayedByPairKey = new Map<string, Match>();
    for (const m of unplayedMatches) {
      const [key] = getPairKey(m.homeTeamId, m.awayTeamId);
      if (!unplayedByPairKey.has(key)) {
        unplayedByPairKey.set(key, m);
      }
    }

    const remainingPairs = buildAllPairs(updatedTeamIds).filter(([a, b]) => {
      const [key] = getPairKey(a, b);
      return !playedPairKeys.has(key);
    });

    const partialRoundBeforeRemaining: Round = {
      roundNumber,
      matches: playedMatches,
    };
    const state = computeInitialState(updatedTeamIds, [
      ...rebuiltRounds,
      partialRoundBeforeRemaining,
    ]);

    const orderedRemaining =
      remainingPairs.length > 0
        ? solveConstrainedOrder(
            updatedTeamIds,
            remainingPairs,
            state.playStreak,
            state.waitStreak,
            2,
            Math.max(2, updatedTeamIds.length - 1),
            rng
          ) ?? remainingPairs
        : [];

    // Check previous rebuilt round for Home/Away mirroring of new pairs
    const prevRoundPairMap = new Map<string, { homeTeamId: string; awayTeamId: string }>();
    if (rebuiltRounds.length > 0) {
      for (const pm of rebuiltRounds[rebuiltRounds.length - 1].matches) {
        const [key] = getPairKey(pm.homeTeamId, pm.awayTeamId);
        prevRoundPairMap.set(key, {
          homeTeamId: pm.homeTeamId,
          awayTeamId: pm.awayTeamId,
        });
      }
    }

    const remainingMatches: Match[] = [];
    for (const [a, b] of orderedRemaining) {
      const [key, firstId] = getPairKey(a, b);
      const existingUnplayed = unplayedByPairKey.get(key);
      if (existingUnplayed) {
        remainingMatches.push(existingUnplayed);
        state.homeCount[existingUnplayed.homeTeamId] =
          (state.homeCount[existingUnplayed.homeTeamId] ?? 0) + 1;
        state.awayCount[existingUnplayed.awayTeamId] =
          (state.awayCount[existingUnplayed.awayTeamId] ?? 0) + 1;
        state.pairHostBalance[key] =
          (state.pairHostBalance[key] ?? 0) +
          (existingUnplayed.homeTeamId === firstId ? 1 : -1);
      } else {
        const prevMirror = prevRoundPairMap.get(key);
        let homeTeamId = a;
        let awayTeamId = b;
        if (prevMirror) {
          homeTeamId = prevMirror.awayTeamId;
          awayTeamId = prevMirror.homeTeamId;
        } else {
          const diffA = (state.homeCount[a] ?? 0) - (state.awayCount[a] ?? 0);
          const diffB = (state.homeCount[b] ?? 0) - (state.awayCount[b] ?? 0);
          if (diffB < diffA) {
            homeTeamId = b;
            awayTeamId = a;
          }
        }
        state.homeCount[homeTeamId] = (state.homeCount[homeTeamId] ?? 0) + 1;
        state.awayCount[awayTeamId] = (state.awayCount[awayTeamId] ?? 0) + 1;
        state.pairHostBalance[key] =
          (state.pairHostBalance[key] ?? 0) +
          (homeTeamId === firstId ? 1 : -1);

        remainingMatches.push({
          id: makeId(),
          matchNumber: 0,
          roundNumber,
          homeTeamId,
          awayTeamId,
          homeScore: null,
          awayScore: null,
        });
      }
    }

    const combinedMatches = [...playedMatches, ...remainingMatches].map((m) => {
      const newNum = matchCounter++;
      const oldNum = oldMatchNumberById.get(m.id);
      if (oldNum !== undefined) {
        anchors.push({ oldNum, newNum });
      }
      return {
        ...m,
        roundNumber,
        matchNumber: newNum,
      };
    });

    rebuiltRounds.push({ roundNumber, matches: combinedMatches });
  }

  anchors.sort((a, b) => a.newNum - b.newNum);
  const totalNewMatches = matchCounter - 1;
  const remappedTeams = remapRangesWithAnchors(
    updatedTeams,
    anchors,
    totalNewMatches
  );

  return {
    ...tournament,
    teams: remappedTeams,
    rounds: rebuiltRounds,
  };
}


