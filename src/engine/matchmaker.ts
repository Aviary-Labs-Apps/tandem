import {
  Match,
  MatchmakingMode,
  Player,
  PlayerStats,
  Round,
  RoundGenerationMode,
} from '../types';

const DEFAULT_DUPR = 3.5;

function getRating(player: Player): number {
  return player.dupr ?? DEFAULT_DUPR;
}

/**
 * Generates the next round dynamically using cumulative history from prior rounds.
 */
export function generateNextRound(
  players: Player[],
  rounds: Round[],
  courts: number,
  mode: MatchmakingMode
): Round {
  const activePlayers = players.filter((p) => p.active);
  const roundNumber = rounds.length + 1;

  if (activePlayers.length < 4) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  const maxCourts = Math.min(courts, Math.floor(activePlayers.length / 4));
  const spotsAvailable = maxCourts * 4;
  const byeCount = activePlayers.length - spotsAvailable;

  // 1. Track games played, byes, and consecutive byes
  const gamesPlayed: Record<string, number> = {};
  const byeCounts: Record<string, number> = {};
  const partnerCounts: Record<string, number> = {};
  const opponentCounts: Record<string, number> = {};

  activePlayers.forEach((p) => {
    gamesPlayed[p.id] = 0;
    byeCounts[p.id] = 0;
  });

  const pairKey = (a: string, b: string) => [a, b].sort().join(':');

  rounds.forEach((r) => {
    r.byes.forEach((id) => {
      if (byeCounts[id] !== undefined) byeCounts[id]++;
    });
    r.matches.forEach((m) => {
      const all = [...m.teamA, ...m.teamB];
      all.forEach((id) => {
        if (gamesPlayed[id] !== undefined) gamesPlayed[id]++;
      });
      const pA = pairKey(m.teamA[0], m.teamA[1]);
      const pB = pairKey(m.teamB[0], m.teamB[1]);
      partnerCounts[pA] = (partnerCounts[pA] || 0) + 1;
      partnerCounts[pB] = (partnerCounts[pB] || 0) + 1;

      m.teamA.forEach((a) => {
        m.teamB.forEach((b) => {
          const opp = pairKey(a, b);
          opponentCounts[opp] = (opponentCounts[opp] || 0) + 1;
        });
      });
    });
  });

  const lastRoundByes = new Set(rounds[rounds.length - 1]?.byes || []);

  // 2. Select who sits out (most games played, fewest byes, not on a bye last round)
  const sortedForByes = [...activePlayers].sort((a, b) => {
    const aWasBye = lastRoundByes.has(a.id) ? 1 : 0;
    const bWasBye = lastRoundByes.has(b.id) ? 1 : 0;
    if (aWasBye !== bWasBye) return aWasBye - bWasBye;

    if (byeCounts[a.id] !== byeCounts[b.id]) {
      return byeCounts[a.id] - byeCounts[b.id];
    }
    if (gamesPlayed[a.id] !== gamesPlayed[b.id]) {
      return gamesPlayed[b.id] - gamesPlayed[a.id];
    }
    return Math.random() - 0.5;
  });

  const byePlayers = sortedForByes.slice(0, byeCount);
  const byeIds = new Set(byePlayers.map((p) => p.id));
  const playingPool = activePlayers.filter((p) => !byeIds.has(p.id));

  // 3. Optimize court & team assignments via Monte Carlo / Greedy search
  let bestMatches: Match[] = [];
  let lowestPenalty = Infinity;

  const iterations = 250;

  for (let iter = 0; iter < iterations; iter++) {
    let pool = [...playingPool];

    if (mode === 'tiered_dupr') {
      pool.sort((a, b) => getRating(b) - getRating(a) + (Math.random() - 0.5) * 0.25);
    } else {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }

    let totalPenalty = 0;
    const candidateMatches: Match[] = [];

    for (let c = 0; c < maxCourts; c++) {
      const group = pool.slice(c * 4, c * 4 + 4);

      const splits: [[Player, Player], [Player, Player]][] = [
        [[group[0], group[1]], [group[2], group[3]]],
        [[group[0], group[2]], [group[1], group[3]]],
        [[group[0], group[3]], [group[1], group[2]]],
      ];

      let bestSplit = splits[0];
      let bestSplitScore = Infinity;

      for (const [teamA, teamB] of splits) {
        const repeatPartnerA = partnerCounts[pairKey(teamA[0].id, teamA[1].id)] || 0;
        const repeatPartnerB = partnerCounts[pairKey(teamB[0].id, teamB[1].id)] || 0;
        const repeatOpps =
          (opponentCounts[pairKey(teamA[0].id, teamB[0].id)] || 0) +
          (opponentCounts[pairKey(teamA[0].id, teamB[1].id)] || 0) +
          (opponentCounts[pairKey(teamA[1].id, teamB[0].id)] || 0) +
          (opponentCounts[pairKey(teamA[1].id, teamB[1].id)] || 0);

        let penalty = (repeatPartnerA + repeatPartnerB) * 100 + repeatOpps * 15;

        const avgA = (getRating(teamA[0]) + getRating(teamA[1])) / 2;
        const avgB = (getRating(teamB[0]) + getRating(teamB[1])) / 2;
        const teamDiff = Math.abs(avgA - avgB);

        if (mode === 'balanced_dupr') {
          penalty += teamDiff * 60;
        } else if (mode === 'tiered_dupr') {
          const allRatings = group.map(getRating);
          const courtSpread = Math.max(...allRatings) - Math.min(...allRatings);
          penalty += courtSpread * 45 + teamDiff * 50;
        }

        if (penalty < bestSplitScore) {
          bestSplitScore = penalty;
          bestSplit = [teamA, teamB];
        }
      }

      totalPenalty += bestSplitScore;
      candidateMatches.push({
        id: `r${roundNumber}-c${c + 1}`,
        court: c + 1,
        teamA: [bestSplit[0][0].id, bestSplit[0][1].id],
        teamB: [bestSplit[1][0].id, bestSplit[1][1].id],
        firstServe: Math.random() < 0.5 ? 'A' : 'B',
        scoreA: null,
        scoreB: null,
        completed: false,
      });
    }

    if (totalPenalty < lowestPenalty) {
      lowestPenalty = totalPenalty;
      bestMatches = candidateMatches;
    }
  }

  return {
    roundNumber,
    matches: bestMatches,
    byes: byePlayers.map((p) => p.id),
  };
}

/**
 * Generates initial rounds based on the chosen round generation mode:
 * - 'endless': generates Round 1 only
 * - 'fixed_count': pre-generates targetRounds upfront
 * - 'all_combinations': generates rounds until every unique teammate pair has played together
 */
export function generateInitialRounds(
  players: Player[],
  courts: number,
  mode: MatchmakingMode,
  roundMode: RoundGenerationMode,
  targetRounds: number
): Round[] {
  const activePlayers = players.filter((p) => p.active);
  if (activePlayers.length < 4) {
    return [generateNextRound(players, [], courts, mode)];
  }

  if (roundMode === 'endless') {
    return [generateNextRound(players, [], courts, mode)];
  }

  if (roundMode === 'fixed_count') {
    const count = Math.max(1, Math.min(25, targetRounds));
    const rounds: Round[] = [];
    for (let i = 0; i < count; i++) {
      rounds.push(generateNextRound(players, rounds, courts, mode));
    }
    return rounds;
  }

  // 'all_combinations': generate until every unique pair of players has partnered at least once
  const pairKey = (a: string, b: string) => [a, b].sort().join(':');
  const allRequiredPairs = new Set<string>();
  for (let i = 0; i < activePlayers.length; i++) {
    for (let j = i + 1; j < activePlayers.length; j++) {
      allRequiredPairs.add(pairKey(activePlayers[i].id, activePlayers[j].id));
    }
  }

  const seenPairs = new Set<string>();
  const rounds: Round[] = [];
  const safetyMaxRounds = 25;

  while (seenPairs.size < allRequiredPairs.size && rounds.length < safetyMaxRounds) {
    const nextRound = generateNextRound(players, rounds, courts, mode);
    rounds.push(nextRound);
    nextRound.matches.forEach((m) => {
      seenPairs.add(pairKey(m.teamA[0], m.teamA[1]));
      seenPairs.add(pairKey(m.teamB[0], m.teamB[1]));
    });
  }

  return rounds.length > 0 ? rounds : [generateNextRound(players, [], courts, mode)];
}

/**
 * Computes real-time standings sorted by Win %, Point Differential, and Points Scored.
 */
export function calculateLeaderboard(players: Player[], rounds: Round[]): PlayerStats[] {
  const statsMap: Record<string, PlayerStats> = {};
  const playerMap: Record<string, Player> = {};

  players.forEach((p) => {
    playerMap[p.id] = p;
    statsMap[p.id] = {
      playerId: p.id,
      name: p.name,
      dupr: p.dupr,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      winPct: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      duprDelta: p.dupr !== undefined ? 0 : undefined,
    };
  });

  rounds.forEach((round) => {
    round.matches.forEach((m) => {
      if (m.scoreA === null || m.scoreB === null) return;
      if (m.scoreA === 0 && m.scoreB === 0) return;

      const aWon = m.scoreA > m.scoreB;
      const bWon = m.scoreB > m.scoreA;

      const teamARating =
        ((playerMap[m.teamA[0]]?.dupr ?? DEFAULT_DUPR) +
          (playerMap[m.teamA[1]]?.dupr ?? DEFAULT_DUPR)) /
        2;
      const teamBRating =
        ((playerMap[m.teamB[0]]?.dupr ?? DEFAULT_DUPR) +
          (playerMap[m.teamB[1]]?.dupr ?? DEFAULT_DUPR)) /
        2;
      const ratingDiff = teamARating - teamBRating;
      const actualMarginA = m.scoreA - m.scoreB;
      const expectedMarginA = ratingDiff * 6;
      const perfSurpriseA = (actualMarginA - expectedMarginA) * 0.008;

      m.teamA.forEach((id) => {
        const s = statsMap[id];
        if (!s) return;
        s.gamesPlayed++;
        if (aWon) s.wins++;
        if (bWon) s.losses++;
        s.pointsFor += m.scoreA!;
        s.pointsAgainst += m.scoreB!;
        if (s.duprDelta !== undefined) s.duprDelta += perfSurpriseA;
      });

      m.teamB.forEach((id) => {
        const s = statsMap[id];
        if (!s) return;
        s.gamesPlayed++;
        if (bWon) s.wins++;
        if (aWon) s.losses++;
        s.pointsFor += m.scoreB!;
        s.pointsAgainst += m.scoreA!;
        if (s.duprDelta !== undefined) s.duprDelta -= perfSurpriseA;
      });
    });
  });

  return Object.values(statsMap)
    .map((s) => ({
      ...s,
      winPct: s.gamesPlayed > 0 ? s.wins / s.gamesPlayed : 0,
      pointDiff: s.pointsFor - s.pointsAgainst,
    }))
    .sort((a, b) => {
      if (b.winPct !== a.winPct) return b.winPct - a.winPct;
      if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
      if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
      return a.name.localeCompare(b.name);
    });
}