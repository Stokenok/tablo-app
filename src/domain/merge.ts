import type {
  AppData,
  Match,
  PermanentTeam,
  Player,
  Round,
  SportPreset,
  SportProfile,
  Tournament,
  TournamentTeam,
} from '../types';
import { BUILT_IN_PRESETS } from './presets';

export interface MergeSummary {
  addedProfiles: number;
  addedPresets: number;
  addedPlayers: number;
  addedTeams: number;
  addedTournaments: number;
  updatedTournaments: number;
  addedMatchScores: number;
}

function norm(str: string): string {
  return str.trim().toLowerCase();
}

function mergeMatchLists(localMatches: Match[], incomingMatches: Match[]): {
  matches: Match[];
  addedScores: number;
} {
  let addedScores = 0;
  const byId = new Map<string, Match>(localMatches.map((m) => [m.id, { ...m }]));

  for (const inc of incomingMatches) {
    const existing = byId.get(inc.id);
    if (existing) {
      if (
        (existing.homeScore === null || existing.awayScore === null) &&
        inc.homeScore !== null &&
        inc.awayScore !== null
      ) {
        existing.homeScore = inc.homeScore;
        existing.awayScore = inc.awayScore;
        addedScores += 1;
      }
      continue;
    }

    // Also try matching by matchNumber + same round/teams in case IDs differ
    const bySignature = Array.from(byId.values()).find(
      (m) =>
        m.roundNumber === inc.roundNumber &&
        m.homeTeamId === inc.homeTeamId &&
        m.awayTeamId === inc.awayTeamId &&
        m.matchNumber === inc.matchNumber
    );
    if (bySignature) {
      if (
        (bySignature.homeScore === null || bySignature.awayScore === null) &&
        inc.homeScore !== null &&
        inc.awayScore !== null
      ) {
        bySignature.homeScore = inc.homeScore;
        bySignature.awayScore = inc.awayScore;
        addedScores += 1;
      }
    } else {
      byId.set(inc.id, { ...inc });
      if (inc.homeScore !== null && inc.awayScore !== null) {
        addedScores += 1;
      }
    }
  }

  const sorted = Array.from(byId.values()).sort(
    (a, b) => a.roundNumber - b.roundNumber || a.matchNumber - b.matchNumber
  );
  return { matches: sorted, addedScores };
}

function mergeTournaments(
  local: Tournament,
  incoming: Tournament,
  playerIdMap: Map<string, string>,
  permTeamIdMap: Map<string, string>
): { tournament: Tournament; addedScores: number; changed: boolean } {
  let changed = false;
  let addedScores = 0;

  // Remap incoming teams
  const mergedTeams: TournamentTeam[] = local.teams.map((t) => ({
    ...t,
    members: t.members.map((m) => ({ ...m })),
  }));
  const teamIdMap = new Map<string, string>();

  for (const incTeam of incoming.teams) {
    const mappedPermId = incTeam.permanentTeamId
      ? permTeamIdMap.get(incTeam.permanentTeamId) ?? incTeam.permanentTeamId
      : undefined;
    const matched = mergedTeams.find(
      (lt) =>
        lt.id === incTeam.id ||
        (mappedPermId && lt.permanentTeamId === mappedPermId) ||
        norm(lt.name) === norm(incTeam.name)
    );
    if (matched) {
      teamIdMap.set(incTeam.id, matched.id);
      for (const m of incTeam.members) {
        const mappedPid = playerIdMap.get(m.playerId) ?? m.playerId;
        if (!matched.members.some((lm) => lm.playerId === mappedPid)) {
          matched.members.push({ ...m, playerId: mappedPid });
          changed = true;
        }
      }
    } else {
      teamIdMap.set(incTeam.id, incTeam.id);
      mergedTeams.push({
        ...incTeam,
        permanentTeamId: mappedPermId,
        members: incTeam.members.map((m) => ({
          ...m,
          playerId: playerIdMap.get(m.playerId) ?? m.playerId,
        })),
      });
      changed = true;
    }
  }

  // Merge rounds
  const roundMap = new Map<number, Match[]>();
  for (const r of local.rounds) {
    roundMap.set(r.roundNumber, r.matches.map((m) => ({ ...m })));
  }

  for (const incRound of incoming.rounds) {
    const remappedIncomingMatches = incRound.matches.map((m) => ({
      ...m,
      homeTeamId: teamIdMap.get(m.homeTeamId) ?? m.homeTeamId,
      awayTeamId: teamIdMap.get(m.awayTeamId) ?? m.awayTeamId,
    }));

    const existingMatches = roundMap.get(incRound.roundNumber);
    if (!existingMatches) {
      roundMap.set(incRound.roundNumber, remappedIncomingMatches);
      addedScores += remappedIncomingMatches.filter(
        (m) => m.homeScore !== null && m.awayScore !== null
      ).length;
      changed = true;
    } else {
      const res = mergeMatchLists(existingMatches, remappedIncomingMatches);
      if (res.addedScores > 0 || res.matches.length !== existingMatches.length) {
        changed = true;
      }
      addedScores += res.addedScores;
      roundMap.set(incRound.roundNumber, res.matches);
    }
  }

  const mergedRounds: Round[] = Array.from(roundMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([roundNumber, matches]) => ({ roundNumber, matches }));

  // Renumber sequentially cleanly if new matches added
  let seq = 1;
  for (const r of mergedRounds) {
    for (const m of r.matches) {
      m.matchNumber = seq++;
    }
  }

  return {
    tournament: {
      ...local,
      teams: mergedTeams,
      rounds: mergedRounds,
      status:
        local.status === 'completed' || incoming.status === 'completed'
          ? 'completed'
          : 'active',
    },
    addedScores,
    changed: changed || addedScores > 0,
  };
}

export function mergeAppData(
  localData: AppData,
  incomingData: AppData
): { merged: AppData; summary: MergeSummary } {
  const summary: MergeSummary = {
    addedProfiles: 0,
    addedPresets: 0,
    addedPlayers: 0,
    addedTeams: 0,
    addedTournaments: 0,
    updatedTournaments: 0,
    addedMatchScores: 0,
  };

  // 1. Merge Presets
  const presets: SportPreset[] = localData.presets.map((p) => ({ ...p }));
  const presetIdMap = new Map<string, string>();
  for (const incP of incomingData.presets) {
    const found = presets.find(
      (lp) =>
        lp.id === incP.id ||
        (norm(lp.name) === norm(incP.name) &&
          lp.winPoints === incP.winPoints &&
          lp.drawPoints === incP.drawPoints &&
          lp.lossPoints === incP.lossPoints)
    );
    if (found) {
      presetIdMap.set(incP.id, found.id);
    } else if (!BUILT_IN_PRESETS.some((bp) => bp.id === incP.id)) {
      presets.push({ ...incP });
      presetIdMap.set(incP.id, incP.id);
      summary.addedPresets += 1;
    } else {
      presetIdMap.set(incP.id, incP.id);
    }
  }

  // 2. Merge Profiles
  const profiles: SportProfile[] = localData.profiles.map((p) => ({ ...p }));
  const profileIdMap = new Map<string, string>();
  for (const incProf of incomingData.profiles) {
    const found = profiles.find(
      (lp) =>
        lp.id === incProf.id ||
        (norm(lp.name) === norm(incProf.name) &&
          norm(lp.sportName) === norm(incProf.sportName))
    );
    if (found) {
      profileIdMap.set(incProf.id, found.id);
    } else {
      const mappedDefaultPreset =
        presetIdMap.get(incProf.defaultPresetId) ?? incProf.defaultPresetId;
      profiles.push({ ...incProf, defaultPresetId: mappedDefaultPreset });
      profileIdMap.set(incProf.id, incProf.id);
      summary.addedProfiles += 1;
    }
  }
  const resolveProfileId = (incProfileId?: string): string => {
    if (incProfileId && profileIdMap.has(incProfileId)) {
      return profileIdMap.get(incProfileId)!;
    }
    return profiles[0]?.id ?? 'prof-basketball';
  };

  // 3. Merge Players (scoped per profile, deduplicated by id OR same name within profile)
  const players: Player[] = localData.players.map((p) => ({ ...p }));
  const playerIdMap = new Map<string, string>();
  for (const incPl of incomingData.players) {
    const targetProfileId = resolveProfileId(incPl.profileId);
    const found = players.find(
      (lp) =>
        lp.profileId === targetProfileId &&
        (lp.id === incPl.id || norm(lp.name) === norm(incPl.name))
    );
    if (found) {
      playerIdMap.set(incPl.id, found.id);
    } else {
      const idConflict = players.some((lp) => lp.id === incPl.id);
      const newId = idConflict ? `${incPl.id}-${targetProfileId}` : incPl.id;
      players.push({
        ...incPl,
        id: newId,
        profileId: targetProfileId,
      });
      playerIdMap.set(incPl.id, newId);
      summary.addedPlayers += 1;
    }
  }

  // 4. Merge Permanent Teams (scoped per profile, deduplicated by id OR name within profile)
  const permanentTeams: PermanentTeam[] = localData.permanentTeams.map((t) => ({
    ...t,
  }));
  const permTeamIdMap = new Map<string, string>();
  for (const incTm of incomingData.permanentTeams) {
    const targetProfileId = resolveProfileId(incTm.profileId);
    const found = permanentTeams.find(
      (lt) =>
        lt.profileId === targetProfileId &&
        (lt.id === incTm.id || norm(lt.name) === norm(incTm.name))
    );
    if (found) {
      permTeamIdMap.set(incTm.id, found.id);
    } else {
      const idConflict = permanentTeams.some((lt) => lt.id === incTm.id);
      const newId = idConflict ? `${incTm.id}-${targetProfileId}` : incTm.id;
      permanentTeams.push({
        ...incTm,
        id: newId,
        profileId: targetProfileId,
      });
      permTeamIdMap.set(incTm.id, newId);
      summary.addedTeams += 1;
    }
  }

  // 5. Merge Tournaments (keep all local, add missing incoming, merge matching IDs)
  const tournaments: Tournament[] = localData.tournaments.map((t) => ({
    ...t,
    teams: t.teams.map((tm) => ({
      ...tm,
      members: tm.members.map((m) => ({ ...m })),
    })),
    rounds: t.rounds.map((r) => ({
      ...r,
      matches: r.matches.map((m) => ({ ...m })),
    })),
  }));

  for (const incT of incomingData.tournaments) {
    const targetProfileId = resolveProfileId(incT.profileId);
    const remappedPresetId =
      presetIdMap.get(incT.sportPresetId) ?? incT.sportPresetId;

    const existingIdx = tournaments.findIndex((lt) => lt.id === incT.id);
    if (existingIdx >= 0) {
      const res = mergeTournaments(
        tournaments[existingIdx],
        incT,
        playerIdMap,
        permTeamIdMap
      );
      tournaments[existingIdx] = res.tournament;
      if (res.changed) {
        summary.updatedTournaments += 1;
        summary.addedMatchScores += res.addedScores;
      }
    } else {
      const cloned: Tournament = {
        ...incT,
        profileId: targetProfileId,
        sportPresetId: remappedPresetId,
        teams: incT.teams.map((tm) => ({
          ...tm,
          permanentTeamId: tm.permanentTeamId
            ? permTeamIdMap.get(tm.permanentTeamId) ?? tm.permanentTeamId
            : undefined,
          members: tm.members.map((m) => ({
            ...m,
            playerId: playerIdMap.get(m.playerId) ?? m.playerId,
          })),
        })),
        rounds: incT.rounds.map((r) => ({
          ...r,
          matches: r.matches.map((m) => ({ ...m })),
        })),
      };
      tournaments.push(cloned);
      summary.addedTournaments += 1;
      summary.addedMatchScores += cloned.rounds
        .flatMap((r) => r.matches)
        .filter((m) => m.homeScore !== null && m.awayScore !== null).length;
    }
  }

  tournaments.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return {
    merged: {
      ...localData,
      version: 2,
      profiles,
      presets,
      players,
      permanentTeams,
      tournaments,
    },
    summary,
  };
}
