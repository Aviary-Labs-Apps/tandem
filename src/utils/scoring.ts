import { Match, Round, ScoringFormat, TournamentSession } from '../types';

export interface ScoringRuleSpec {
  target: number;
  winBy2: boolean;
  label: string;
  shortLabel: string;
}

export type MatchScoreValidation =
  | { status: 'unscored' }
  | { status: 'in_progress'; message: string }
  | { status: 'final'; overridden?: boolean }
  | { status: 'invalid'; message: string };

export function getScoringRuleSpec(scoring: ScoringFormat): ScoringRuleSpec {
  switch (scoring) {
    case '11_win2':
      return {
        target: 11,
        winBy2: true,
        label: 'Game to 11 • Win by 2',
        shortLabel: 'To 11 • Win by 2',
      };
    case '11_cap':
      return {
        target: 11,
        winBy2: false,
        label: 'Game to 11 • Hard Cap',
        shortLabel: 'To 11 • Hard Cap',
      };
    case '15_win2':
      return {
        target: 15,
        winBy2: true,
        label: 'Game to 15 • Win by 2',
        shortLabel: 'To 15 • Win by 2',
      };
    case '15_cap':
      return {
        target: 15,
        winBy2: false,
        label: 'Game to 15 • Hard Cap',
        shortLabel: 'To 15 • Hard Cap',
      };
    case '21_win2':
      return {
        target: 21,
        winBy2: true,
        label: 'Game to 21 • Win by 2',
        shortLabel: 'To 21 • Win by 2',
      };
    default:
      return {
        target: 11,
        winBy2: true,
        label: 'Game to 11 • Win by 2',
        shortLabel: 'To 11 • Win by 2',
      };
  }
}

export function validateMatchScore(
  scoreA: number | null,
  scoreB: number | null,
  scoring: ScoringFormat
): MatchScoreValidation {
  if (scoreA === null || scoreB === null) {
    return { status: 'unscored' };
  }

  const { target, winBy2 } = getScoringRuleSpec(scoring);
  const high = Math.max(scoreA, scoreB);
  const low = Math.min(scoreA, scoreB);
  const diff = high - low;

  if (!winBy2) {
    if (high > target) {
      return {
        status: 'invalid',
        message: `Hard cap is ${target}: maximum score is ${target}.`,
      };
    }
    if (high < target) {
      return {
        status: 'in_progress',
        message: `Playing to ${target} (hard cap)`,
      };
    }
    if (diff === 0) {
      return {
        status: 'invalid',
        message: `Hard cap is ${target}: game cannot end in a ${target}-${target} tie.`,
      };
    }
    return { status: 'final' };
  }

  if (high < target) {
    return {
      status: 'in_progress',
      message: `Playing to ${target} (win by 2)`,
    };
  }

  if (high === target) {
    if (diff >= 2) {
      return { status: 'final' };
    }
    return {
      status: 'invalid',
      message: `Must win by 2: play continues past ${target} (e.g. ${target + 1}-${target - 1}).`,
    };
  }

  if (diff < 2) {
    return {
      status: 'invalid',
      message: `Must win by 2 (e.g. ${high + 1}-${high - 1}).`,
    };
  }

  if (diff > 2) {
    return {
      status: 'invalid',
      message: `Game ends at ${target} unless tied at ${target - 1}-${target - 1} (win by 2).`,
    };
  }

  return { status: 'final' };
}

export function getMatchScoringFormat(
  match: Match,
  sessionScoring: ScoringFormat
): ScoringFormat {
  return match.scoring ?? sessionScoring;
}

export function getEffectiveMatchStatus(
  match: Match,
  scoring: ScoringFormat
): MatchScoreValidation {
  const effectiveScoring = getMatchScoringFormat(match, scoring);
  if (
    match.scoreOverridden &&
    match.scoreA !== null &&
    match.scoreB !== null &&
    match.scoreA !== match.scoreB
  ) {
    return { status: 'final', overridden: true };
  }
  return validateMatchScore(match.scoreA, match.scoreB, effectiveScoring);
}

/**
 * Returns true when matches are generated indefinitely round-by-round (endless or King of the Court).
 */
export function isEndlessSession(session: TournamentSession): boolean {
  return (
    session.settings.roundMode === 'endless' ||
    session.settings.mode === 'king_of_the_court'
  );
}

/**
 * Returns true when a session is explicitly completed or all scheduled fixed rounds are finalized.
 */
export function isSessionFinished(session: TournamentSession): boolean {
  if (session.status === 'completed') return true;
  if (isEndlessSession(session) || session.rounds.length === 0) {
    return false;
  }
  return session.rounds.every(
    (r) =>
      r.matches.length > 0 &&
      r.matches.every(
        (m) =>
          getEffectiveMatchStatus(m, session.settings.scoring).status ===
          'final'
      )
  );
}

/**
 * Returns true when a match has any recorded score, completion flag, or override.
 */
export function isMatchTouched(match: Match): boolean {
  return (
    match.scoreA !== null ||
    match.scoreB !== null ||
    Boolean(match.completed) ||
    Boolean(match.scoreOverridden)
  );
}

/**
 * Returns the index of the latest round with any scored, completed, or overridden match,
 * or `-1` when no matches have started yet.
 */
export function getLastTouchedRoundIndex(rounds: Round[]): number {
  for (let i = rounds.length - 1; i >= 0; i--) {
    if (rounds[i].matches.some(isMatchTouched)) {
      return i;
    }
  }
  return -1;
}

/**
 * Trims unplayed trailing rounds when ending a session early, always preserving at least
 * the first round so active court history never becomes empty.
 */
export function trimUnplayedTrailingRounds(rounds: Round[]): Round[] {
  if (rounds.length <= 1) return rounds;
  const lastTouchedIdx = getLastTouchedRoundIndex(rounds);
  const keepCount = Math.max(1, lastTouchedIdx + 1);
  return keepCount < rounds.length ? rounds.slice(0, keepCount) : rounds;
}

export interface SessionProgressSummary {
  activeRoundCount: number;
  totalFinalGames: number;
  unfinishedInActiveRounds: number;
  unfinishedRoundNumbers: number[];
  skippedTrailingRounds: number;
  skippedRoundStartNumber?: number;
  skippedRoundEndNumber?: number;
}

/**
 * Summarizes finalized games, unfinished courts in active rounds, and unplayed trailing rounds
 * so confirmation prompts and share cards reflect actual play when ending early.
 */
export function summarizeSessionProgress(
  session: TournamentSession
): SessionProgressSummary {
  const lastTouchedIdx = getLastTouchedRoundIndex(session.rounds);
  const activeRoundCount = lastTouchedIdx >= 0 ? lastTouchedIdx + 1 : 0;

  let totalFinalGames = 0;
  let unfinishedInActiveRounds = 0;
  const unfinishedRoundNumbers: number[] = [];

  session.rounds.forEach((round, idx) => {
    const isActiveRound = idx < activeRoundCount;
    let roundHasUnfinished = false;

    round.matches.forEach((match) => {
      const isFinal =
        getEffectiveMatchStatus(match, session.settings.scoring).status ===
        'final';
      if (isFinal) {
        totalFinalGames++;
      } else if (isActiveRound) {
        unfinishedInActiveRounds++;
        roundHasUnfinished = true;
      }
    });

    if (roundHasUnfinished) {
      unfinishedRoundNumbers.push(round.roundNumber);
    }
  });

  const skippedRounds = session.rounds.slice(activeRoundCount);

  return {
    activeRoundCount,
    totalFinalGames,
    unfinishedInActiveRounds,
    unfinishedRoundNumbers,
    skippedTrailingRounds: skippedRounds.length,
    skippedRoundStartNumber: skippedRounds[0]?.roundNumber,
    skippedRoundEndNumber: skippedRounds[skippedRounds.length - 1]?.roundNumber,
  };
}