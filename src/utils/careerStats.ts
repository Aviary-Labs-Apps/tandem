import { Player, SavedPlayer, TournamentSession } from '../types';
import { LifetimeStats } from '../constants/careerStats';
import { calculateLeaderboard } from '../engine/matchmaker';
import { buildPodiumSummary } from './resultsCardCanvas';
import { getEffectiveMatchStatus } from './scoring';
import { SessionPersonalSummary } from './storage';

/**
 * Computes the personal session summary (wins, losses, points, clutch rate, and optional final rank)
 * for `activeSessionMeId` within a session, or returns `null` when no decisive games were played.
 */
export function computeSessionPersonalSummary(
  session: TournamentSession,
  activeSessionMeId: string
): SessionPersonalSummary | null {
  let wins = 0;
  let losses = 0;
  let pointsFor = 0;
  let pointsAgainst = 0;
  let clutchWins = 0;
  let clutchGames = 0;
  const matchResults: boolean[] = [];

  const orderedRounds = [...session.rounds].sort(
    (a, b) => a.roundNumber - b.roundNumber
  );

  for (const r of orderedRounds) {
    for (const m of r.matches) {
      if (m.scoreA === null || m.scoreB === null || m.scoreA === m.scoreB) {
        continue;
      }
      const onA = m.teamA.includes(activeSessionMeId);
      const onB = m.teamB.includes(activeSessionMeId);
      if (!onA && !onB) continue;

      const myScore = onA ? m.scoreA : m.scoreB;
      const oppScore = onA ? m.scoreB : m.scoreA;
      const won = myScore > oppScore;

      pointsFor += myScore;
      pointsAgainst += oppScore;
      if (won) wins++;
      else losses++;
      matchResults.push(won);

      if (Math.abs(myScore - oppScore) === 2) {
        clutchGames++;
        if (won) clutchWins++;
      }
    }
  }

  if (wins + losses === 0) {
    return null;
  }

  const isEndlessSession =
    session.settings.roundMode === 'endless' ||
    session.settings.mode === 'king_of_the_court';
  const allScheduledMatchesFinal =
    !isEndlessSession &&
    session.rounds.length > 0 &&
    session.rounds.every(
      (r) =>
        r.matches.length > 0 &&
        r.matches.every(
          (m) =>
            getEffectiveMatchStatus(m, session.settings.scoring).status ===
            'final'
        )
    );
  const isSessionFinished =
    session.status === 'completed' || allScheduledMatchesFinal;

  let finalRank: number | undefined;
  if (isSessionFinished) {
    const leaderboard = calculateLeaderboard(
      session.players,
      session.rounds,
      session.settings.partnerFormat,
      session.settings.unratedFallbackDupr
    );
    const lookup: Record<string, Player> = {};
    session.players.forEach((p) => {
      lookup[p.id] = p;
    });
    const { requesterEntry } = buildPodiumSummary(
      session,
      leaderboard,
      lookup,
      activeSessionMeId
    );
    finalRank = requesterEntry?.rank;
  }

  return {
    code: session.code,
    title: session.title,
    playerId: activeSessionMeId,
    wins,
    losses,
    pointsFor,
    pointsAgainst,
    clutchWins,
    clutchGames,
    matchResults,
    finalRank,
    sessionCreatedAt: session.createdAt,
    updatedAt: Date.now(),
  };
}

/**
 * Aggregates lifetime stats across all tracked session summaries for the canonical "Me" player.
 */
export function computeLifetimeMeStats(
  mySummaries: Record<string, SessionPersonalSummary>,
  canonicalMePlayer: SavedPlayer | null
): LifetimeStats | null {
  if (!canonicalMePlayer) return null;
  const list = Object.values(mySummaries).sort(
    (a, b) =>
      (a.sessionCreatedAt ?? a.updatedAt) - (b.sessionCreatedAt ?? b.updatedAt)
  );
  if (list.length === 0) return null;

  const wins = list.reduce((acc, s) => acc + s.wins, 0);
  const losses = list.reduce((acc, s) => acc + s.losses, 0);
  const pointsFor = list.reduce((acc, s) => acc + s.pointsFor, 0);
  const pointsAgainst = list.reduce((acc, s) => acc + s.pointsAgainst, 0);
  const clutchWins = list.reduce((acc, s) => acc + (s.clutchWins ?? 0), 0);
  const clutchGames = list.reduce((acc, s) => acc + (s.clutchGames ?? 0), 0);
  const firstPlaceFinishes = list.reduce(
    (acc, s) => acc + (s.finalRank === 1 ? 1 : 0),
    0
  );
  const podiumFinishes = list.reduce(
    (acc, s) =>
      acc +
      (s.finalRank !== undefined && s.finalRank >= 1 && s.finalRank <= 3
        ? 1
        : 0),
    0
  );

  const games = wins + losses;
  if (games === 0) return null;

  let currentStreak = 0;
  let bestStreak = 0;
  for (const s of list) {
    const results =
      s.matchResults ??
      (s.wins > 0 && s.losses === 0
        ? Array<boolean>(s.wins).fill(true)
        : s.losses > 0 && s.wins === 0
        ? Array<boolean>(s.losses).fill(false)
        : []);

    for (const won of results) {
      if (won) {
        currentStreak++;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    }
  }

  const pointDiff = pointsFor - pointsAgainst;

  return {
    wins,
    losses,
    games,
    winPct: Math.round((wins / games) * 100),
    pointDiff,
    avgPointDiff: Number((pointDiff / games).toFixed(1)),
    pointsFor,
    sessionsCount: list.length,
    firstPlaceFinishes,
    podiumFinishes,
    clutchWins,
    clutchGames,
    clutchWinPct:
      clutchGames > 0 ? Math.round((clutchWins / clutchGames) * 100) : null,
    currentStreak,
    bestStreak,
  };
}
