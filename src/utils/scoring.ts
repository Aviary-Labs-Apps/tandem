import { Match, ScoringFormat, TournamentSession } from '../types';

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