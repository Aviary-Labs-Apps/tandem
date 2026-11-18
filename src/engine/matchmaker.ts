import {
  LeaderboardRow,
  Match,
  MatchmakingMode,
  PartnerFormat,
  Player,
  Round,
  RoundGenerationMode,
} from '../types';

function pairKey(id1: string, id2: string): string {
  return id1 < id2 ? `${id1}::${id2}` : `${id2}::${id1}`;
}

function getCourtMeta(courtIndex: number, courtLabels?: string[]) {
  const custom = courtLabels?.[courtIndex]?.trim();
  return {
    court: courtIndex + 1,
    courtLabel: custom || String(courtIndex + 1),
  };
}

interface FixedTeamUnit {
  teamId: string;
  players: [Player, Player];
  avgDupr: number;
}

function buildFixedTeams(activePlayers: Player[]): FixedTeamUnit[] {
  const byTeam = new Map<string, Player[]>();
  const ungrouped: Player[] = [];

  for (const p of activePlayers) {
    if (p.teamId) {
      const list = byTeam.get(p.teamId) || [];
      list.push(p);
      byTeam.set(p.teamId, list);
    } else {
      ungrouped.push(p);
    }
  }

  const teams: FixedTeamUnit[] = [];

  for (const [teamId, members] of byTeam.entries()) {
    if (members.length >= 2) {
      const p1 = members[0];
      const p2 = members[1];
      const d1 = p1.dupr ?? 3.5;
      const d2 = p2.dupr ?? 3.5;
      teams.push({
        teamId,
        players: [p1, p2],
        avgDupr: (d1 + d2) / 2,
      });
    } else if (members.length === 1) {
      ungrouped.push(members[0]);
    }
  }

  // Pair any ungrouped late players sequentially
  for (let i = 0; i + 1 < ungrouped.length; i += 2) {
    const p1 = ungrouped[i];
    const p2 = ungrouped[i + 1];
    teams.push({
      teamId: `auto_${p1.id}_${p2.id}`,
      players: [p1, p2],
      avgDupr: ((p1.dupr ?? 3.5) + (p2.dupr ?? 3.5)) / 2,
    });
  }

  return teams;
}

/**
 * Generates the initial round(s) when a session starts.
 */
export function generateInitialRounds(
  players: Player[],
  courts: number,
  mode: MatchmakingMode,
  roundMode: RoundGenerationMode,
  targetRounds: number,
  partnerFormat: PartnerFormat = 'rotating',
  courtLabels?: string[]
): Round[] {
  // King of the Court depends on match winners/losers, so it always generates round-by-round
  if (mode === 'king_of_the_court' || roundMode === 'endless') {
    return [generateNextRound(players, [], courts, mode, partnerFormat, courtLabels)];
  }

  const activeCount = players.filter((p) => p.active).length;
  const maxRounds =
    roundMode === 'all_combinations'
      ? partnerFormat === 'fixed'
        ? Math.min(20, Math.max(1, Math.floor(activeCount / 2) - 1))
        : Math.min(20, Math.max(1, activeCount - 1))
      : Math.max(1, Math.min(25, targetRounds));

  const generated: Round[] = [];
  for (let i = 0; i < maxRounds; i++) {
    generated.push(
      generateNextRound(players, generated, courts, mode, partnerFormat, courtLabels)
    );
  }
  return generated;
}

/**
 * Generates the next round for Rotating Partners, Fixed Partners, or King of the Court.
 */
export function generateNextRound(
  players: Player[],
  previousRounds: Round[],
  courts: number,
  mode: MatchmakingMode,
  partnerFormat: PartnerFormat = 'rotating',
  courtLabels?: string[]
): Round {
  const activePlayers = players.filter((p) => p.active);
  const roundNumber = previousRounds.length + 1;

  if (partnerFormat === 'fixed') {
    if (mode === 'king_of_the_court') {
      return generateFixedKotcRound(activePlayers, previousRounds, courts, roundNumber, courtLabels);
    }
    return generateFixedRoundRobinRound(activePlayers, previousRounds, courts, roundNumber, courtLabels);
  }

  if (mode === 'king_of_the_court') {
    return generateRotatingKotcRound(activePlayers, previousRounds, courts, roundNumber, courtLabels);
  }

  return generateRotatingRoundRobinRound(
    activePlayers,
    previousRounds,
    courts,
    mode,
    roundNumber,
    courtLabels
  );
}

// ============================================================================
// 1. ROTATING PARTNERS — STANDARD ROUND ROBIN
// ============================================================================
function generateRotatingRoundRobinRound(
  activePlayers: Player[],
  previousRounds: Round[],
  courts: number,
  mode: MatchmakingMode,
  roundNumber: number,
  courtLabels?: string[]
): Round {
  const maxPlayablePlayers = Math.min(
    activePlayers.length - (activePlayers.length % 4),
    courts * 4
  );

  if (maxPlayablePlayers < 4) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  const byeCounts: Record<string, number> = {};
  const gamesCounts: Record<string, number> = {};
  const partnerHistory: Record<string, number> = {};
  const opponentHistory: Record<string, number> = {};

  for (const p of activePlayers) {
    byeCounts[p.id] = 0;
    gamesCounts[p.id] = 0;
  }

  for (const r of previousRounds) {
    for (const id of r.byes) {
      if (byeCounts[id] !== undefined) byeCounts[id]++;
    }
    for (const m of r.matches) {
      const allFour = [...m.teamA, ...m.teamB];
      for (const id of allFour) {
        if (gamesCounts[id] !== undefined) gamesCounts[id]++;
      }
      const pA = pairKey(m.teamA[0], m.teamA[1]);
      const pB = pairKey(m.teamB[0], m.teamB[1]);
      partnerHistory[pA] = (partnerHistory[pA] || 0) + 1;
      partnerHistory[pB] = (partnerHistory[pB] || 0) + 1;

      for (const a of m.teamA) {
        for (const b of m.teamB) {
          const opp = pairKey(a, b);
          opponentHistory[opp] = (opponentHistory[opp] || 0) + 1;
        }
      }
    }
  }

  // Prioritize players who sat out most recently / have fewest games
  const sortedForSelection = [...activePlayers].sort((a, b) => {
    const byeDiff = (byeCounts[b.id] || 0) - (byeCounts[a.id] || 0);
    if (byeDiff !== 0) return byeDiff;
    const gameDiff = (gamesCounts[a.id] || 0) - (gamesCounts[b.id] || 0);
    if (gameDiff !== 0) return gameDiff;
    return Math.random() - 0.5;
  });

  const playing = sortedForSelection.slice(0, maxPlayablePlayers);
  const byes = sortedForSelection.slice(maxPlayablePlayers).map((p) => p.id);

  if (mode === 'tiered_dupr') {
    playing.sort((a, b) => (b.dupr ?? 3.5) - (a.dupr ?? 3.5));
  } else if (mode === 'balanced_dupr' && previousRounds.length === 0) {
    playing.sort((a, b) => (b.dupr ?? 3.5) - (a.dupr ?? 3.5));
  } else {
    for (let i = playing.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [playing[i], playing[j]] = [playing[j], playing[i]];
    }
  }

  const numCourts = maxPlayablePlayers / 4;
  const matches: Match[] = [];

  for (let c = 0; c < numCourts; c++) {
    let group: Player[];
    if (mode === 'balanced_dupr' && previousRounds.length === 0) {
      group = [
        playing[c],
        playing[numCourts * 2 - 1 - c],
        playing[numCourts * 2 + c],
        playing[numCourts * 4 - 1 - c],
      ];
    } else {
      group = playing.slice(c * 4, c * 4 + 4);
    }

    const [p0, p1, p2, p3] = group;
    const splits: Array<[[Player, Player], [Player, Player]]> = [
      [[p0, p1], [p2, p3]],
      [[p0, p2], [p1, p3]],
      [[p0, p3], [p1, p2]],
    ];

    let bestSplit = splits[0];
    let bestScore = Infinity;

    for (const [tA, tB] of splits) {
      const repeatPartners =
        (partnerHistory[pairKey(tA[0].id, tA[1].id)] || 0) +
        (partnerHistory[pairKey(tB[0].id, tB[1].id)] || 0);

      const repeatOpponents =
        (opponentHistory[pairKey(tA[0].id, tB[0].id)] || 0) +
        (opponentHistory[pairKey(tA[0].id, tB[1].id)] || 0) +
        (opponentHistory[pairKey(tA[1].id, tB[0].id)] || 0) +
        (opponentHistory[pairKey(tA[1].id, tB[1].id)] || 0);

      const duprA = (tA[0].dupr ?? 3.5) + (tA[1].dupr ?? 3.5);
      const duprB = (tB[0].dupr ?? 3.5) + (tB[1].dupr ?? 3.5);
      const duprGap = Math.abs(duprA - duprB);

      const penalty =
        repeatPartners * 100 +
        repeatOpponents * 12 +
        (mode === 'social_mix' ? duprGap * 1.5 : duprGap * 18) +
        Math.random() * 0.5;

      if (penalty < bestScore) {
        bestScore = penalty;
        bestSplit = [tA, tB];
      }
    }

    const meta = getCourtMeta(c, courtLabels);
    matches.push({
      id: `r${roundNumber}_c${c + 1}`,
      court: meta.court,
      courtLabel: meta.courtLabel,
      teamA: [bestSplit[0][0].id, bestSplit[0][1].id],
      teamB: [bestSplit[1][0].id, bestSplit[1][1].id],
      firstServe: Math.random() < 0.5 ? 'A' : 'B',
      scoreA: null,
      scoreB: null,
      completed: false,
    });
  }

  return {
    roundNumber,
    matches,
    byes,
  };
}

// ============================================================================
// 2. ROTATING PARTNERS — KING OF THE COURT (BUMP UP / BUMP DOWN + SPLIT)
// ============================================================================
function generateRotatingKotcRound(
  activePlayers: Player[],
  previousRounds: Round[],
  courts: number,
  roundNumber: number,
  courtLabels?: string[]
): Round {
  const maxPlayablePlayers = Math.min(
    activePlayers.length - (activePlayers.length % 4),
    courts * 4
  );

  if (maxPlayablePlayers < 4) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  const numCourts = maxPlayablePlayers / 4;
  const activeMap = new Map(activePlayers.map((p) => [p.id, p]));
  const lastRound = previousRounds[previousRounds.length - 1];

  // Round 1: Seed courts top-to-bottom (by DUPR if available, else shuffled)
  if (!lastRound || lastRound.matches.length === 0) {
    const hasDupr = activePlayers.some((p) => p.dupr !== undefined);
    const ordered = [...activePlayers].sort((a, b) => {
      if (hasDupr) return (b.dupr ?? 3.5) - (a.dupr ?? 3.5);
      return Math.random() - 0.5;
    });

    const playing = ordered.slice(0, maxPlayablePlayers);
    const byes = ordered.slice(maxPlayablePlayers).map((p) => p.id);
    const matches: Match[] = [];

    for (let c = 0; c < numCourts; c++) {
      const [p0, p1, p2, p3] = playing.slice(c * 4, c * 4 + 4);
      const meta = getCourtMeta(c, courtLabels);
      matches.push({
        id: `r${roundNumber}_c${c + 1}`,
        court: meta.court,
        courtLabel: meta.courtLabel,
        isChallengeCourt: c === 0,
        // Balance initial seeding on each court (1 & 4 vs 2 & 3)
        teamA: [p0.id, p3.id],
        teamB: [p1.id, p2.id],
        firstServe: Math.random() < 0.5 ? 'A' : 'B',
        scoreA: null,
        scoreB: null,
        completed: false,
      });
    }

    return { roundNumber, matches, byes };
  }

  // Subsequent Rounds: Bump Up / Bump Down + Partner Split
  const prevMatches = [...lastRound.matches].sort((a, b) => a.court - b.court);
  const courtSlots: string[][] = Array.from({ length: numCourts }, () => []);
  const prevPartnerPairs = new Set<string>();
  const assignedIds = new Set<string>();

  prevMatches.forEach((m, idx) => {
    prevPartnerPairs.add(pairKey(m.teamA[0], m.teamA[1]));
    prevPartnerPairs.add(pairKey(m.teamB[0], m.teamB[1]));

    const aWon = (m.scoreA ?? 0) >= (m.scoreB ?? 0);
    const winners = aWon ? [...m.teamA] : [...m.teamB];
    const losers = aWon ? [...m.teamB] : [...m.teamA];

    // Top court (idx 0 = Challenge Court): winners stay at 0
    const winTarget = Math.max(0, idx - 1);
    // Bottom court (idx numCourts - 1): losers stay at bottom
    const loseTarget = Math.min(numCourts - 1, idx + 1);

    for (const id of winners) {
      if (activeMap.has(id) && winTarget < numCourts) {
        courtSlots[winTarget].push(id);
        assignedIds.add(id);
      }
    }
    for (const id of losers) {
      if (activeMap.has(id) && loseTarget < numCourts) {
        courtSlots[loseTarget].push(id);
        assignedIds.add(id);
      }
    }
  });

  // Rotate any sitting-out / newly activated players into the bottom court
  const waitingPool = [
    ...lastRound.byes.filter((id) => activeMap.has(id) && !assignedIds.has(id)),
    ...activePlayers.map((p) => p.id).filter((id) => !assignedIds.has(id) && !lastRound.byes.includes(id)),
  ];

  // If there are waiting players, bump excess/bottom players out into the next bye queue
  const flatQueue: string[] = [];
  for (let c = 0; c < numCourts; c++) {
    flatQueue.push(...courtSlots[c]);
  }

  // Insert waiting players right before the bottom-most displaced players so everyone rotates fairly
  const totalSlots = numCourts * 4;
  let finalPlayingIds: string[];
  let nextByes: string[];

  if (waitingPool.length > 0 && flatQueue.length >= totalSlots) {
    const keepCount = Math.max(0, totalSlots - waitingPool.length);
    const kept = flatQueue.slice(0, keepCount);
    const rotatedOut = flatQueue.slice(keepCount);
    finalPlayingIds = [...kept, ...waitingPool].slice(0, totalSlots);
    nextByes = rotatedOut;
  } else {
    const combined = [...flatQueue, ...waitingPool];
    finalPlayingIds = combined.slice(0, totalSlots);
    nextByes = combined.slice(totalSlots);
  }

  const matches: Match[] = [];

  for (let c = 0; c < numCourts; c++) {
    const four = finalPlayingIds.slice(c * 4, c * 4 + 4);
    const [p0, p1, p2, p3] = four;

    // Candidate splits for the 4 players on this court
    const candidateSplits: Array<[[string, string], [string, string]]> = [
      [[p0, p2], [p1, p3]],
      [[p0, p3], [p1, p2]],
      [[p0, p1], [p2, p3]],
    ];

    // Pick a split that strictly avoids pairing previous partners together
    let chosenSplit = candidateSplits[0];
    for (const split of candidateSplits) {
      const hasPrevPartner =
        prevPartnerPairs.has(pairKey(split[0][0], split[0][1])) ||
        prevPartnerPairs.has(pairKey(split[1][0], split[1][1]));
      if (!hasPrevPartner) {
        chosenSplit = split;
        break;
      }
    }

    const meta = getCourtMeta(c, courtLabels);
    matches.push({
      id: `r${roundNumber}_c${c + 1}`,
      court: meta.court,
      courtLabel: meta.courtLabel,
      isChallengeCourt: c === 0,
      teamA: chosenSplit[0],
      teamB: chosenSplit[1],
      firstServe: Math.random() < 0.5 ? 'A' : 'B',
      scoreA: null,
      scoreB: null,
      completed: false,
    });
  }

  return {
    roundNumber,
    matches,
    byes: nextByes,
  };
}

// ============================================================================
// 3. FIXED PARTNERS — STANDARD ROUND ROBIN
// ============================================================================
function generateFixedRoundRobinRound(
  activePlayers: Player[],
  previousRounds: Round[],
  courts: number,
  roundNumber: number,
  courtLabels?: string[]
): Round {
  const teams = buildFixedTeams(activePlayers);
  const maxPlayableTeams = Math.min(teams.length - (teams.length % 2), courts * 2);

  if (maxPlayableTeams < 2) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  const byeCounts: Record<string, number> = {};
  const matchupHistory: Record<string, number> = {};

  for (const t of teams) {
    byeCounts[t.teamId] = 0;
  }

  const playerToTeam = new Map<string, string>();
  for (const t of teams) {
    playerToTeam.set(t.players[0].id, t.teamId);
    playerToTeam.set(t.players[1].id, t.teamId);
  }

  for (const r of previousRounds) {
    const byeTeamsThisRound = new Set<string>();
    for (const pid of r.byes) {
      const tid = playerToTeam.get(pid);
      if (tid) byeTeamsThisRound.add(tid);
    }
    for (const tid of byeTeamsThisRound) {
      if (byeCounts[tid] !== undefined) byeCounts[tid]++;
    }

    for (const m of r.matches) {
      const tA = playerToTeam.get(m.teamA[0]);
      const tB = playerToTeam.get(m.teamB[0]);
      if (tA && tB) {
        const key = pairKey(tA, tB);
        matchupHistory[key] = (matchupHistory[key] || 0) + 1;
      }
    }
  }

  // Prioritize teams with most byes first
  const sortedTeams = [...teams].sort((a, b) => {
    const byeDiff = (byeCounts[b.teamId] || 0) - (byeCounts[a.teamId] || 0);
    if (byeDiff !== 0) return byeDiff;
    return Math.random() - 0.5;
  });

  const playingTeams = sortedTeams.slice(0, maxPlayableTeams);
  const byeTeams = sortedTeams.slice(maxPlayableTeams);

  // Pair teams minimizing repeat matchups
  const unmatched = [...playingTeams];
  const pairedMatches: Array<[FixedTeamUnit, FixedTeamUnit]> = [];

  while (unmatched.length >= 2) {
    const tA = unmatched.shift()!;
    let bestIdx = 0;
    let bestScore = Infinity;

    for (let i = 0; i < unmatched.length; i++) {
      const tB = unmatched[i];
      const repeats = matchupHistory[pairKey(tA.teamId, tB.teamId)] || 0;
      const duprDiff = Math.abs(tA.avgDupr - tB.avgDupr);
      const score = repeats * 100 + duprDiff * 5 + Math.random() * 0.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [tB] = unmatched.splice(bestIdx, 1);
    pairedMatches.push([tA, tB]);
  }

  const matches: Match[] = pairedMatches.map(([tA, tB], idx) => {
    const meta = getCourtMeta(idx, courtLabels);
    return {
      id: `r${roundNumber}_c${idx + 1}`,
      court: meta.court,
      courtLabel: meta.courtLabel,
      teamA: [tA.players[0].id, tA.players[1].id],
      teamB: [tB.players[0].id, tB.players[1].id],
      firstServe: Math.random() < 0.5 ? 'A' : 'B',
      scoreA: null,
      scoreB: null,
      completed: false,
    };
  });

  const byes = byeTeams.flatMap((t) => [t.players[0].id, t.players[1].id]);

  return {
    roundNumber,
    matches,
    byes,
  };
}

// ============================================================================
// 4. FIXED PARTNERS — KING OF THE COURT (BUMP UP / BUMP DOWN, NO SPLIT)
// ============================================================================
function generateFixedKotcRound(
  activePlayers: Player[],
  previousRounds: Round[],
  courts: number,
  roundNumber: number,
  courtLabels?: string[]
): Round {
  const teams = buildFixedTeams(activePlayers);
  const maxPlayableTeams = Math.min(teams.length - (teams.length % 2), courts * 2);

  if (maxPlayableTeams < 2) {
    return {
      roundNumber,
      matches: [],
      byes: activePlayers.map((p) => p.id),
    };
  }

  const numCourts = maxPlayableTeams / 2;
  const teamMap = new Map(teams.map((t) => [t.teamId, t]));
  const playerToTeam = new Map<string, FixedTeamUnit>();
  for (const t of teams) {
    playerToTeam.set(t.players[0].id, t);
    playerToTeam.set(t.players[1].id, t);
  }

  const lastRound = previousRounds[previousRounds.length - 1];

  // Round 1: Seed teams from Challenge Court downward
  if (!lastRound || lastRound.matches.length === 0) {
    const hasDupr = activePlayers.some((p) => p.dupr !== undefined);
    const ordered = [...teams].sort((a, b) => {
      if (hasDupr) return b.avgDupr - a.avgDupr;
      return Math.random() - 0.5;
    });

    const playing = ordered.slice(0, maxPlayableTeams);
    const byes = ordered.slice(maxPlayableTeams).flatMap((t) => [t.players[0].id, t.players[1].id]);
    const matches: Match[] = [];

    for (let c = 0; c < numCourts; c++) {
      const tA = playing[c * 2];
      const tB = playing[c * 2 + 1];
      const meta = getCourtMeta(c, courtLabels);
      matches.push({
        id: `r${roundNumber}_c${c + 1}`,
        court: meta.court,
        courtLabel: meta.courtLabel,
        isChallengeCourt: c === 0,
        teamA: [tA.players[0].id, tA.players[1].id],
        teamB: [tB.players[0].id, tB.players[1].id],
        firstServe: Math.random() < 0.5 ? 'A' : 'B',
        scoreA: null,
        scoreB: null,
        completed: false,
      });
    }

    return { roundNumber, matches, byes };
  }

  // Subsequent Rounds: Winning pair bumps up, losing pair bumps down (partners stay intact)
  const prevMatches = [...lastRound.matches].sort((a, b) => a.court - b.court);
  const courtSlots: FixedTeamUnit[][] = Array.from({ length: numCourts }, () => []);
  const assignedTeamIds = new Set<string>();

  prevMatches.forEach((m, idx) => {
    const tA = playerToTeam.get(m.teamA[0]);
    const tB = playerToTeam.get(m.teamB[0]);
    if (!tA || !tB) return;

    const aWon = (m.scoreA ?? 0) >= (m.scoreB ?? 0);
    const winnerTeam = aWon ? tA : tB;
    const loserTeam = aWon ? tB : tA;

    const winTarget = Math.max(0, idx - 1);
    const loseTarget = Math.min(numCourts - 1, idx + 1);

    if (teamMap.has(winnerTeam.teamId) && winTarget < numCourts) {
      courtSlots[winTarget].push(winnerTeam);
      assignedTeamIds.add(winnerTeam.teamId);
    }
    if (teamMap.has(loserTeam.teamId) && loseTarget < numCourts) {
      courtSlots[loseTarget].push(loserTeam);
      assignedTeamIds.add(loserTeam.teamId);
    }
  });

  // Rotate waiting teams into bottom court
  const waitingTeams: FixedTeamUnit[] = [];
  for (const pid of lastRound.byes) {
    const t = playerToTeam.get(pid);
    if (t && !assignedTeamIds.has(t.teamId) && !waitingTeams.some((w) => w.teamId === t.teamId)) {
      waitingTeams.push(t);
    }
  }
  for (const t of teams) {
    if (!assignedTeamIds.has(t.teamId) && !waitingTeams.some((w) => w.teamId === t.teamId)) {
      waitingTeams.push(t);
    }
  }

  const flatQueue: FixedTeamUnit[] = [];
  for (let c = 0; c < numCourts; c++) {
    flatQueue.push(...courtSlots[c]);
  }

  const totalTeamSlots = numCourts * 2;
  let finalPlayingTeams: FixedTeamUnit[];
  let nextByeTeams: FixedTeamUnit[];

  if (waitingTeams.length > 0 && flatQueue.length >= totalTeamSlots) {
    const keepCount = Math.max(0, totalTeamSlots - waitingTeams.length);
    const kept = flatQueue.slice(0, keepCount);
    const rotatedOut = flatQueue.slice(keepCount);
    finalPlayingTeams = [...kept, ...waitingTeams].slice(0, totalTeamSlots);
    nextByeTeams = rotatedOut;
  } else {
    const combined = [...flatQueue, ...waitingTeams];
    finalPlayingTeams = combined.slice(0, totalTeamSlots);
    nextByeTeams = combined.slice(totalTeamSlots);
  }

  const matches: Match[] = [];
  for (let c = 0; c < numCourts; c++) {
    const tA = finalPlayingTeams[c * 2];
    const tB = finalPlayingTeams[c * 2 + 1];
    const meta = getCourtMeta(c, courtLabels);
    matches.push({
      id: `r${roundNumber}_c${c + 1}`,
      court: meta.court,
      courtLabel: meta.courtLabel,
      isChallengeCourt: c === 0,
      teamA: [tA.players[0].id, tA.players[1].id],
      teamB: [tB.players[0].id, tB.players[1].id],
      firstServe: Math.random() < 0.5 ? 'A' : 'B',
      scoreA: null,
      scoreB: null,
      completed: false,
    });
  }

  return {
    roundNumber,
    matches,
    byes: nextByeTeams.flatMap((t) => [t.players[0].id, t.players[1].id]),
  };
}

/**
 * Computes live standings and estimated DUPR performance deltas.
 */
export function calculateLeaderboard(
  players: Player[],
  rounds: Round[]
): LeaderboardRow[] {
  const statsMap: Record<string, LeaderboardRow> = {};
  const duprLookup: Record<string, number | undefined> = {};

  for (const p of players) {
    duprLookup[p.id] = p.dupr;
    statsMap[p.id] = {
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
    };
  }

  for (const r of rounds) {
    for (const m of r.matches) {
      if (m.scoreA === null || m.scoreB === null || m.scoreA === m.scoreB) {
        continue;
      }

      const aWon = m.scoreA > m.scoreB;
      const pointMargin = Math.abs(m.scoreA - m.scoreB);

      const dA1 = duprLookup[m.teamA[0]];
      const dA2 = duprLookup[m.teamA[1]];
      const dB1 = duprLookup[m.teamB[0]];
      const dB2 = duprLookup[m.teamB[1]];
      const allHaveDupr =
        dA1 !== undefined && dA2 !== undefined && dB1 !== undefined && dB2 !== undefined;

      let ratingShift = 0;
      if (allHaveDupr) {
        const avgA = (dA1 + dA2) / 2;
        const avgB = (dB1 + dB2) / 2;
        const expectedA = 1 / (1 + Math.pow(10, (avgB - avgA) * 2.2));
        const actualA = aWon ? 1 : 0;
        const marginMultiplier = 1 + Math.min(pointMargin, 11) / 22;
        ratingShift = (actualA - expectedA) * 0.08 * marginMultiplier;
      }

      for (const id of m.teamA) {
        const row = statsMap[id];
        if (!row) continue;
        row.gamesPlayed++;
        if (aWon) row.wins++;
        else row.losses++;
        row.pointsFor += m.scoreA;
        row.pointsAgainst += m.scoreB;
        if (row.duprDelta !== undefined) row.duprDelta += ratingShift;
      }

      for (const id of m.teamB) {
        const row = statsMap[id];
        if (!row) continue;
        row.gamesPlayed++;
        if (!aWon) row.wins++;
        else row.losses++;
        row.pointsFor += m.scoreB;
        row.pointsAgainst += m.scoreA;
        if (row.duprDelta !== undefined) row.duprDelta -= ratingShift;
      }
    }
  }

  return Object.values(statsMap)
    .map((row) => ({
      ...row,
      winPct: row.gamesPlayed > 0 ? row.wins / row.gamesPlayed : 0,
      pointDiff: row.pointsFor - row.pointsAgainst,
      duprDelta:
        row.duprDelta !== undefined ? Number(row.duprDelta.toFixed(2)) : undefined,
    }))
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.winPct !== a.winPct) return b.winPct - a.winPct;
      if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
      return b.pointsFor - a.pointsFor;
    });
}