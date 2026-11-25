import {
  Match,
  MatchmakingMode,
  PartnerFormat,
  Player,
  Round,
  RoundGenerationMode,
} from '../types';
import {
  BASELINE_DUPR,
  buildEffectiveDuprMap,
  resolveEffectiveMatchmakingMode,
} from '../utils/duprFallback';
import { groupPlayersIntoFixedTeams } from '../utils/teams';

export interface LeaderboardRow {
  playerId: string;
  name: string;
  dupr?: number;
  duprDelta?: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
}

interface TeamUnit {
  id: string;
  playerIds: [string, string];
  avgDupr: number;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function buildHistoryMaps(previousRounds: Round[]) {
  const gamesPlayed: Record<string, number> = {};
  const byeCount: Record<string, number> = {};
  const partnerCounts: Record<string, number> = {};
  const opponentCounts: Record<string, number> = {};

  for (const round of previousRounds) {
    for (const id of round.byes) {
      byeCount[id] = (byeCount[id] || 0) + 1;
    }

    for (const match of round.matches) {
      const [a1, a2] = match.teamA;
      const [b1, b2] = match.teamB;

      for (const id of [a1, a2, b1, b2]) {
        gamesPlayed[id] = (gamesPlayed[id] || 0) + 1;
      }

      const kA = pairKey(a1, a2);
      const kB = pairKey(b1, b2);
      partnerCounts[kA] = (partnerCounts[kA] || 0) + 1;
      partnerCounts[kB] = (partnerCounts[kB] || 0) + 1;

      for (const pA of [a1, a2]) {
        for (const pB of [b1, b2]) {
          const oppK = pairKey(pA, pB);
          opponentCounts[oppK] = (opponentCounts[oppK] || 0) + 1;
        }
      }
    }
  }

  return { gamesPlayed, byeCount, partnerCounts, opponentCounts };
}

function buildFixedTeams(
  activePlayers: Player[],
  effectiveDuprMap: Map<string, number>
): {
  teams: TeamUnit[];
  unpairedPlayerIds: string[];
} {
  const groupedTeams = groupPlayersIntoFixedTeams(activePlayers);
  const pairedIds = new Set<string>();

  const teams: TeamUnit[] = groupedTeams.map((team) => {
    pairedIds.add(team.p1.id);
    pairedIds.add(team.p2.id);
    const d1 = effectiveDuprMap.get(team.p1.id) ?? BASELINE_DUPR;
    const d2 = effectiveDuprMap.get(team.p2.id) ?? BASELINE_DUPR;
    return {
      id: team.teamId,
      playerIds: [team.p1.id, team.p2.id],
      avgDupr: (d1 + d2) / 2,
    };
  });

  const unpairedPlayerIds = activePlayers
    .filter((p) => !pairedIds.has(p.id))
    .map((p) => p.id);

  return { teams, unpairedPlayerIds };
}

function splitFourIntoBestTeams(
  four: Player[],
  mode: MatchmakingMode,
  partnerCounts: Record<string, number>,
  opponentCounts: Record<string, number>,
  effectiveDuprMap: Map<string, number>
): { teamA: [string, string]; teamB: [string, string] } {
  const splits: Array<[[Player, Player], [Player, Player]]> = [
    [
      [four[0], four[1]],
      [four[2], four[3]],
    ],
    [
      [four[0], four[2]],
      [four[1], four[3]],
    ],
    [
      [four[0], four[3]],
      [four[1], four[2]],
    ],
  ];

  let bestSplit = splits[0];
  let bestPenalty = Infinity;

  for (const [tA, tB] of splits) {
    const repeatPartners =
      (partnerCounts[pairKey(tA[0].id, tA[1].id)] || 0) +
      (partnerCounts[pairKey(tB[0].id, tB[1].id)] || 0);

    const repeatOpponents =
      (opponentCounts[pairKey(tA[0].id, tB[0].id)] || 0) +
      (opponentCounts[pairKey(tA[0].id, tB[1].id)] || 0) +
      (opponentCounts[pairKey(tA[1].id, tB[0].id)] || 0) +
      (opponentCounts[pairKey(tA[1].id, tB[1].id)] || 0);

    const duprA =
      (effectiveDuprMap.get(tA[0].id) ?? BASELINE_DUPR) +
      (effectiveDuprMap.get(tA[1].id) ?? BASELINE_DUPR);
    const duprB =
      (effectiveDuprMap.get(tB[0].id) ?? BASELINE_DUPR) +
      (effectiveDuprMap.get(tB[1].id) ?? BASELINE_DUPR);
    const skillGap = Math.abs(duprA - duprB);

    let penalty = repeatPartners * 100 + repeatOpponents * 18;
    if (mode === 'balanced_dupr' || mode === 'tiered_dupr') {
      penalty += skillGap * 35;
    } else {
      penalty += skillGap * 4;
    }

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestSplit = [tA, tB];
    }
  }

  return {
    teamA: [bestSplit[0][0].id, bestSplit[0][1].id],
    teamB: [bestSplit[1][0].id, bestSplit[1][1].id],
  };
}

function generateKingOfTheCourtRound(
  activePlayers: Player[],
  previousRounds: Round[],
  courts: number,
  partnerFormat: PartnerFormat,
  effectiveDuprMap: Map<string, number>,
  courtLabels?: string[]
): Round {
  const roundNumber = previousRounds.length + 1;
  const { gamesPlayed, byeCount, partnerCounts, opponentCounts } =
    buildHistoryMaps(previousRounds);
  const activeMap = new Map(activePlayers.map((p) => [p.id, p]));

  if (partnerFormat === 'fixed') {
    const { teams, unpairedPlayerIds } = buildFixedTeams(
      activePlayers,
      effectiveDuprMap
    );
    const usableCourts = Math.min(courts, Math.floor(teams.length / 2));

    if (usableCourts === 0) {
      return {
        roundNumber,
        matches: [],
        byes: activePlayers.map((p) => p.id),
      };
    }

    // Seed Round 1 by DUPR descending
    if (previousRounds.length === 0) {
      const seeded = [...teams].sort((a, b) => b.avgDupr - a.avgDupr);
      const playingTeams = seeded.slice(0, usableCourts * 2);
      const byeTeams = seeded.slice(usableCourts * 2);
      const matches: Match[] = [];

      for (let c = 0; c < usableCourts; c++) {
        const tA = playingTeams[c * 2];
        const tB = playingTeams[c * 2 + 1];
        matches.push({
          id: `r${roundNumber}_c${c + 1}_${Date.now()}_${c}`,
          court: c + 1,
          courtLabel: courtLabels?.[c] || String(c + 1),
          isChallengeCourt: c === 0,
          teamA: tA.playerIds,
          teamB: tB.playerIds,
          scoreA: null,
          scoreB: null,
          completed: false,
          firstServe: (roundNumber + c) % 2 === 0 ? 'A' : 'B',
        });
      }

      return {
        roundNumber,
        matches,
        byes: [...byeTeams.flatMap((t) => t.playerIds), ...unpairedPlayerIds],
      };
    }

    // Bump winners up, losers down from last round
    const lastRound = previousRounds[previousRounds.length - 1];
    const teamByPlayer = new Map<string, TeamUnit>();
    for (const t of teams) {
      teamByPlayer.set(t.playerIds[0], t);
      teamByPlayer.set(t.playerIds[1], t);
    }

    const courtBuckets: TeamUnit[][] = Array.from({ length: usableCourts }, () => []);
    const assignedTeamIds = new Set<string>();

    lastRound.matches.forEach((m, idx) => {
      const tA = teamByPlayer.get(m.teamA[0]);
      const tB = teamByPlayer.get(m.teamB[0]);
      if (!tA || !tB) return;

      const aWon = (m.scoreA ?? 0) >= (m.scoreB ?? 0);
      const winner = aWon ? tA : tB;
      const loser = aWon ? tB : tA;

      const upCourt = Math.max(0, idx - 1);
      const downCourt = Math.min(usableCourts - 1, idx + 1);

      if (!assignedTeamIds.has(winner.id)) {
        courtBuckets[upCourt].push(winner);
        assignedTeamIds.add(winner.id);
      }
      if (!assignedTeamIds.has(loser.id)) {
        courtBuckets[downCourt].push(loser);
        assignedTeamIds.add(loser.id);
      }
    });

    // Prioritize teams that sat out or played fewest games
    const remainingTeams = teams
      .filter((t) => !assignedTeamIds.has(t.id))
      .sort((a, b) => {
        const byeDiff = (byeCount[b.playerIds[0]] || 0) - (byeCount[a.playerIds[0]] || 0);
        if (byeDiff !== 0) return byeDiff;
        return (gamesPlayed[a.playerIds[0]] || 0) - (gamesPlayed[b.playerIds[0]] || 0);
      });

    const orderedTeams: TeamUnit[] = [];
    for (let c = 0; c < usableCourts; c++) {
      for (const t of courtBuckets[c]) {
        if (orderedTeams.length < usableCourts * 2) {
          orderedTeams.push(t);
        }
      }
    }
    for (const t of remainingTeams) {
      if (orderedTeams.length < usableCourts * 2) {
        orderedTeams.push(t);
      }
    }

    const usedFinal = new Set(orderedTeams.map((t) => t.id));
    const byeTeams = teams.filter((t) => !usedFinal.has(t.id));

    const matches: Match[] = [];
    for (let c = 0; c < usableCourts; c++) {
      const tA = orderedTeams[c * 2];
      const tB = orderedTeams[c * 2 + 1];
      if (!tA || !tB) continue;
      matches.push({
        id: `r${roundNumber}_c${c + 1}_${Date.now()}_${c}`,
        court: c + 1,
        courtLabel: courtLabels?.[c] || String(c + 1),
        isChallengeCourt: c === 0,
        teamA: tA.playerIds,
        teamB: tB.playerIds,
        scoreA: null,
        scoreB: null,
        completed: false,
        firstServe: (roundNumber + c) % 2 === 0 ? 'A' : 'B',
      });
    }

    return {
      roundNumber,
      matches,
      byes: [...byeTeams.flatMap((t) => t.playerIds), ...unpairedPlayerIds],
    };
  }

  // Rotating Partners King of the Court
  const usableCourts = Math.min(courts, Math.floor(activePlayers.length / 4));
  if (usableCourts === 0) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  if (previousRounds.length === 0) {
    const seeded = [...activePlayers].sort(
      (a, b) =>
        (effectiveDuprMap.get(b.id) ?? BASELINE_DUPR) -
        (effectiveDuprMap.get(a.id) ?? BASELINE_DUPR)
    );
    const playing = seeded.slice(0, usableCourts * 4);
    const byes = seeded.slice(usableCourts * 4).map((p) => p.id);
    const matches: Match[] = [];

    for (let c = 0; c < usableCourts; c++) {
      const quartet = playing.slice(c * 4, c * 4 + 4);
      const { teamA, teamB } = splitFourIntoBestTeams(
        quartet,
        'balanced_dupr',
        partnerCounts,
        opponentCounts,
        effectiveDuprMap
      );
      matches.push({
        id: `r${roundNumber}_c${c + 1}_${Date.now()}_${c}`,
        court: c + 1,
        courtLabel: courtLabels?.[c] || String(c + 1),
        isChallengeCourt: c === 0,
        teamA,
        teamB,
        scoreA: null,
        scoreB: null,
        completed: false,
        firstServe: (roundNumber + c) % 2 === 0 ? 'A' : 'B',
      });
    }

    return { roundNumber, matches, byes };
  }

  const lastRound = previousRounds[previousRounds.length - 1];
  const courtBuckets: Player[][] = Array.from({ length: usableCourts }, () => []);
  const assignedIds = new Set<string>();

  lastRound.matches.forEach((m, idx) => {
    const aWon = (m.scoreA ?? 0) >= (m.scoreB ?? 0);
    const winners = (aWon ? m.teamA : m.teamB)
      .map((id) => activeMap.get(id))
      .filter((p): p is Player => Boolean(p));
    const losers = (aWon ? m.teamB : m.teamA)
      .map((id) => activeMap.get(id))
      .filter((p): p is Player => Boolean(p));

    const upCourt = Math.max(0, idx - 1);
    const downCourt = Math.min(usableCourts - 1, idx + 1);

    for (const w of winners) {
      if (!assignedIds.has(w.id)) {
        courtBuckets[upCourt].push(w);
        assignedIds.add(w.id);
      }
    }
    for (const l of losers) {
      if (!assignedIds.has(l.id)) {
        courtBuckets[downCourt].push(l);
        assignedIds.add(l.id);
      }
    }
  });

  // Prioritize players who sat out previously
  const waitingPlayers = activePlayers
    .filter((p) => !assignedIds.has(p.id))
    .sort((a, b) => {
      const byeDiff = (byeCount[b.id] || 0) - (byeCount[a.id] || 0);
      if (byeDiff !== 0) return byeDiff;
      return (gamesPlayed[a.id] || 0) - (gamesPlayed[b.id] || 0);
    });

  // Ensure prior-round sit-outs rotate into the bottom court if needed
  const orderedPlayers: Player[] = [];
  const totalSlots = usableCourts * 4;
  const slotsReservedForWaiters = Math.min(waitingPlayers.length, totalSlots);
  const bumpSlots = totalSlots - slotsReservedForWaiters;

  for (let c = 0; c < usableCourts; c++) {
    for (const p of courtBuckets[c]) {
      if (orderedPlayers.length < bumpSlots) {
        orderedPlayers.push(p);
      }
    }
  }
  for (const p of waitingPlayers) {
    if (orderedPlayers.length < totalSlots) {
      orderedPlayers.push(p);
    }
  }
  // Fill any remaining slots if needed
  for (let c = 0; c < usableCourts; c++) {
    for (const p of courtBuckets[c]) {
      if (
        orderedPlayers.length < totalSlots &&
        !orderedPlayers.some((existing) => existing.id === p.id)
      ) {
        orderedPlayers.push(p);
      }
    }
  }

  const playingSet = new Set(orderedPlayers.map((p) => p.id));
  const byes = activePlayers.filter((p) => !playingSet.has(p.id)).map((p) => p.id);

  const matches: Match[] = [];
  for (let c = 0; c < usableCourts; c++) {
    const quartet = orderedPlayers.slice(c * 4, c * 4 + 4);
    if (quartet.length < 4) continue;
    const { teamA, teamB } = splitFourIntoBestTeams(
      quartet,
      'social_mix',
      partnerCounts,
      opponentCounts,
      effectiveDuprMap
    );
    matches.push({
      id: `r${roundNumber}_c${c + 1}_${Date.now()}_${c}`,
      court: c + 1,
      courtLabel: courtLabels?.[c] || String(c + 1),
      isChallengeCourt: c === 0,
      teamA,
      teamB,
      scoreA: null,
      scoreB: null,
      completed: false,
      firstServe: (roundNumber + c) % 2 === 0 ? 'A' : 'B',
    });
  }

  return { roundNumber, matches, byes };
}

export function generateNextRound(
  players: Player[],
  previousRounds: Round[],
  courts: number,
  mode: MatchmakingMode,
  partnerFormat: PartnerFormat = 'rotating',
  courtLabels?: string[],
  unratedFallbackDupr?: number
): Round {
  const activePlayers = players.filter((p) => p.active);
  const roundNumber = previousRounds.length + 1;
  const effectiveMode = resolveEffectiveMatchmakingMode(
    mode,
    activePlayers,
    partnerFormat
  );
  const effectiveDuprMap = buildEffectiveDuprMap(
    activePlayers,
    partnerFormat,
    unratedFallbackDupr
  );

  if (effectiveMode === 'king_of_the_court') {
    return generateKingOfTheCourtRound(
      activePlayers,
      previousRounds,
      courts,
      partnerFormat,
      effectiveDuprMap,
      courtLabels
    );
  }

  const { gamesPlayed, byeCount, partnerCounts, opponentCounts } =
    buildHistoryMaps(previousRounds);

  // FIXED PARTNERS ROUND GENERATION
  if (partnerFormat === 'fixed') {
    const { teams, unpairedPlayerIds } = buildFixedTeams(
      activePlayers,
      effectiveDuprMap
    );
    const usableCourts = Math.min(courts, Math.floor(teams.length / 2));

    if (usableCourts === 0) {
      return {
        roundNumber,
        matches: [],
        byes: activePlayers.map((p) => p.id),
      };
    }

    // Select teams with fewest games / most prior byes
    const sortedForPlay = shuffleArray(teams).sort((a, b) => {
      const aGames = gamesPlayed[a.playerIds[0]] || 0;
      const bGames = gamesPlayed[b.playerIds[0]] || 0;
      if (aGames !== bGames) return aGames - bGames;
      const aByes = byeCount[a.playerIds[0]] || 0;
      const bByes = byeCount[b.playerIds[0]] || 0;
      return bByes - aByes;
    });

    const playingTeams = sortedForPlay.slice(0, usableCourts * 2);
    const byeTeams = sortedForPlay.slice(usableCourts * 2);

    // Greedily pair teams with the fewest repeat matchups
    const remaining = [...playingTeams];
    const matches: Match[] = [];

    for (let c = 0; c < usableCourts && remaining.length >= 2; c++) {
      const teamA = remaining.shift()!;
      let bestOppIdx = 0;
      let lowestRepeat = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        const repeatCount =
          (opponentCounts[pairKey(teamA.playerIds[0], cand.playerIds[0])] || 0) +
          (opponentCounts[pairKey(teamA.playerIds[0], cand.playerIds[1])] || 0) +
          (opponentCounts[pairKey(teamA.playerIds[1], cand.playerIds[0])] || 0) +
          (opponentCounts[pairKey(teamA.playerIds[1], cand.playerIds[1])] || 0);

        if (repeatCount < lowestRepeat) {
          lowestRepeat = repeatCount;
          bestOppIdx = i;
        }
      }

      const [teamB] = remaining.splice(bestOppIdx, 1);
      matches.push({
        id: `r${roundNumber}_c${c + 1}_${Date.now()}_${c}`,
        court: c + 1,
        courtLabel: courtLabels?.[c] || String(c + 1),
        teamA: teamA.playerIds,
        teamB: teamB.playerIds,
        scoreA: null,
        scoreB: null,
        completed: false,
        firstServe: (roundNumber + c) % 2 === 0 ? 'A' : 'B',
      });
    }

    return {
      roundNumber,
      matches,
      byes: [...byeTeams.flatMap((t) => t.playerIds), ...unpairedPlayerIds],
    };
  }

  // ROTATING PARTNERS ROUND GENERATION
  const usableCourts = Math.min(courts, Math.floor(activePlayers.length / 4));
  if (usableCourts === 0) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  // Select players who have played the fewest games (and sat out the most)
  const prioritized = shuffleArray(activePlayers).sort((a, b) => {
    const aGames = gamesPlayed[a.id] || 0;
    const bGames = gamesPlayed[b.id] || 0;
    if (aGames !== bGames) return aGames - bGames;
    const aByes = byeCount[a.id] || 0;
    const bByes = byeCount[b.id] || 0;
    return bByes - aByes;
  });

  const playing = prioritized.slice(0, usableCourts * 4);
  const byes = prioritized.slice(usableCourts * 4).map((p) => p.id);

  let orderedForCourts: Player[] = [];

  if (effectiveMode === 'tiered_dupr') {
    orderedForCourts = [...playing].sort(
      (a, b) =>
        (effectiveDuprMap.get(b.id) ?? BASELINE_DUPR) -
        (effectiveDuprMap.get(a.id) ?? BASELINE_DUPR)
    );
  } else if (effectiveMode === 'balanced_dupr') {
    const bySkill = [...playing].sort(
      (a, b) =>
        (effectiveDuprMap.get(b.id) ?? BASELINE_DUPR) -
        (effectiveDuprMap.get(a.id) ?? BASELINE_DUPR)
    );
    const buckets: Player[][] = Array.from({ length: usableCourts }, () => []);
    bySkill.forEach((player, idx) => {
      const cycle = Math.floor(idx / usableCourts);
      const courtIdx =
        cycle % 2 === 0 ? idx % usableCourts : usableCourts - 1 - (idx % usableCourts);
      buckets[courtIdx].push(player);
    });
    orderedForCourts = buckets.flat();
  } else {
    // 'social_mix': greedily group quartets with minimal repeat pairings/opponents
    const pool = shuffleArray(playing);
    while (pool.length >= 4) {
      const quartet: Player[] = [pool.shift()!];
      while (quartet.length < 4 && pool.length > 0) {
        let bestIdx = 0;
        let bestScore = Infinity;
        for (let i = 0; i < pool.length; i++) {
          const cand = pool[i];
          let interactionPenalty = 0;
          for (const member of quartet) {
            const k = pairKey(member.id, cand.id);
            interactionPenalty +=
              (partnerCounts[k] || 0) * 10 + (opponentCounts[k] || 0) * 3;
          }
          if (interactionPenalty < bestScore) {
            bestScore = interactionPenalty;
            bestIdx = i;
          }
        }
        quartet.push(pool.splice(bestIdx, 1)[0]);
      }
      orderedForCourts.push(...quartet);
    }
  }

  const matches: Match[] = [];
  for (let c = 0; c < usableCourts; c++) {
    const quartet = orderedForCourts.slice(c * 4, c * 4 + 4);
    if (quartet.length < 4) continue;
    const { teamA, teamB } = splitFourIntoBestTeams(
      quartet,
      effectiveMode,
      partnerCounts,
      opponentCounts,
      effectiveDuprMap
    );
    matches.push({
      id: `r${roundNumber}_c${c + 1}_${Date.now()}_${c}`,
      court: c + 1,
      courtLabel: courtLabels?.[c] || String(c + 1),
      teamA,
      teamB,
      scoreA: null,
      scoreB: null,
      completed: false,
      firstServe: (roundNumber + c) % 2 === 0 ? 'A' : 'B',
    });
  }

  return { roundNumber, matches, byes };
}

export function generateInitialRounds(
  players: Player[],
  courts: number,
  mode: MatchmakingMode,
  roundMode: RoundGenerationMode,
  targetRounds: number,
  partnerFormat: PartnerFormat = 'rotating',
  courtLabels?: string[],
  unratedFallbackDupr?: number
): Round[] {
  const activePlayers = players.filter((p) => p.active);
  const activeCount = activePlayers.length;
  const effectiveMode = resolveEffectiveMatchmakingMode(
    mode,
    activePlayers,
    partnerFormat
  );

  let count = 1;
  if (effectiveMode === 'king_of_the_court' || roundMode === 'endless') {
    count = 1;
  } else if (roundMode === 'fixed_count') {
    count = Math.max(1, Math.min(25, targetRounds));
  } else if (roundMode === 'all_combinations') {
    const units = partnerFormat === 'fixed' ? Math.floor(activeCount / 2) : activeCount;
    count = Math.max(1, Math.min(20, units - 1));
  }

  const rounds: Round[] = [];
  for (let i = 0; i < count; i++) {
    rounds.push(
      generateNextRound(
        players,
        rounds,
        courts,
        effectiveMode,
        partnerFormat,
        courtLabels,
        unratedFallbackDupr
      )
    );
  }
  return rounds;
}

export function calculateLeaderboard(
  players: Player[],
  rounds: Round[],
  partnerFormat: PartnerFormat = 'rotating',
  unratedFallbackDupr?: number
): LeaderboardRow[] {
  const effectiveDuprMap = buildEffectiveDuprMap(
    players,
    partnerFormat,
    unratedFallbackDupr
  );

  const statsMap = new Map<string, LeaderboardRow>();
  for (const p of players) {
    statsMap.set(p.id, {
      playerId: p.id,
      name: p.name,
      dupr: p.dupr,
      duprDelta: p.dupr !== undefined ? 0 : undefined,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      winPct: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
    });
  }

  for (const round of rounds) {
    for (const match of round.matches) {
      if (match.scoreA === null || match.scoreB === null || match.scoreA === match.scoreB) {
        continue;
      }

      const aWon = match.scoreA > match.scoreB;
      const teamADupr =
        ((effectiveDuprMap.get(match.teamA[0]) ?? BASELINE_DUPR) +
          (effectiveDuprMap.get(match.teamA[1]) ?? BASELINE_DUPR)) /
        2;
      const teamBDupr =
        ((effectiveDuprMap.get(match.teamB[0]) ?? BASELINE_DUPR) +
          (effectiveDuprMap.get(match.teamB[1]) ?? BASELINE_DUPR)) /
        2;

      const expectedA = 1 / (1 + Math.pow(10, (teamBDupr - teamADupr) * 1.25));
      const actualA = aWon ? 1 : 0;
      const deltaA = (actualA - expectedA) * 0.08;

      for (const id of match.teamA) {
        const row = statsMap.get(id);
        if (!row) continue;
        row.gamesPlayed += 1;
        row.pointsFor += match.scoreA;
        row.pointsAgainst += match.scoreB;
        if (aWon) row.wins += 1;
        else row.losses += 1;
        if (row.duprDelta !== undefined) {
          row.duprDelta += deltaA;
        }
      }

      for (const id of match.teamB) {
        const row = statsMap.get(id);
        if (!row) continue;
        row.gamesPlayed += 1;
        row.pointsFor += match.scoreB;
        row.pointsAgainst += match.scoreA;
        if (!aWon) row.wins += 1;
        else row.losses += 1;
        if (row.duprDelta !== undefined) {
          row.duprDelta -= deltaA;
        }
      }
    }
  }

  const stats: LeaderboardRow[] = [];
  for (const row of statsMap.values()) {
    row.winPct = row.gamesPlayed > 0 ? row.wins / row.gamesPlayed : 0;
    row.pointDiff = row.pointsFor - row.pointsAgainst;
    if (row.duprDelta !== undefined) {
      row.duprDelta = Number(row.duprDelta.toFixed(2));
    }
    stats.push(row);
  }

  return stats.sort((a, b) => {
    if (Math.abs(b.winPct - a.winPct) > 0.0001) return b.winPct - a.winPct;
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    return b.wins - a.wins;
  });
}