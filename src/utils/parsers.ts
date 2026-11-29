import { CareerStatKey, SessionSettings } from '../types';

export const DEFAULT_HIGHLIGHTED_STATS: CareerStatKey[] = [
  'record',
  'winPct',
  'pointDiff',
];

const VALID_CAREER_STAT_KEYS = new Set<CareerStatKey>([
  'record',
  'winPct',
  'pointDiff',
  'firstPlace',
  'podiums',
  'sessions',
  'avgPointDiff',
  'clutchWinPct',
  'currentStreak',
  'bestStreak',
  'pointsFor',
]);

/**
 * Parses comma-separated custom court labels, falling back to 1-based numbering
 * for any missing slots up to `count`.
 */
export function parseCourtLabels(input: string, count: number): string[] {
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from({ length: count }, (_, idx) => parts[idx] || String(idx + 1));
}

/**
 * Parses a raw DUPR string input into a validated rating clamped to [2.0, 8.0],
 * rounded to 2 decimal places, or `undefined` when empty/invalid.
 */
export function parseOptionalDupr(raw: string): number | undefined {
  const parsed = parseFloat(raw);
  if (!isNaN(parsed) && parsed >= 2.0 && parsed <= 8.0) {
    return Number(parsed.toFixed(2));
  }
  return undefined;
}

/**
 * Validates and rounds a numeric DUPR value from untrusted JSON data.
 */
export function sanitizeOptionalDuprNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && !isNaN(raw) && raw >= 2.0 && raw <= 8.0) {
    return Number(raw.toFixed(2));
  }
  return undefined;
}

/**
 * Filters and deduplicates a raw list of career stat keys to at most 3 valid keys.
 */
export function sanitizeHighlightedStatsList(raw: unknown): CareerStatKey[] {
  if (!Array.isArray(raw)) return [...DEFAULT_HIGHLIGHTED_STATS];
  const deduped: CareerStatKey[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      VALID_CAREER_STAT_KEYS.has(item as CareerStatKey) &&
      !deduped.includes(item as CareerStatKey)
    ) {
      deduped.push(item as CareerStatKey);
    }
    if (deduped.length >= 3) break;
  }
  return deduped;
}

/**
 * Normalizes an unknown settings object (e.g., from a backup file) into a safe SessionSettings record.
 */
export function sanitizeSessionSettingsRecord(
  raw: unknown
): SessionSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const courts =
    typeof s.courts === 'number' && s.courts >= 1 && s.courts <= 16
      ? Math.round(s.courts)
      : 2;
  const partnerFormat = s.partnerFormat === 'fixed' ? 'fixed' : 'rotating';
  const validModes = new Set([
    'balanced_dupr',
    'tiered_dupr',
    'social_mix',
    'king_of_the_court',
  ]);
  const mode =
    typeof s.mode === 'string' && validModes.has(s.mode)
      ? (s.mode as SessionSettings['mode'])
      : 'social_mix';
  const validScoring = new Set([
    '11_win2',
    '11_cap',
    '15_win2',
    '15_cap',
    '21_win2',
  ]);
  const scoring =
    typeof s.scoring === 'string' && validScoring.has(s.scoring)
      ? (s.scoring as SessionSettings['scoring'])
      : '11_win2';
  const validRoundModes = new Set([
    'endless',
    'fixed_count',
    'all_combinations',
  ]);
  const roundMode =
    typeof s.roundMode === 'string' && validRoundModes.has(s.roundMode)
      ? (s.roundMode as SessionSettings['roundMode'])
      : 'endless';
  const targetRounds =
    typeof s.targetRounds === 'number' &&
    s.targetRounds >= 1 &&
    s.targetRounds <= 50
      ? Math.round(s.targetRounds)
      : 6;

  return {
    courts,
    courtLabels: Array.isArray(s.courtLabels)
      ? s.courtLabels.filter((lbl): lbl is string => typeof lbl === 'string')
      : undefined,
    partnerFormat,
    mode,
    scoring,
    roundMode,
    targetRounds,
    crowdScoring: Boolean(s.crowdScoring),
    unratedFallbackDupr: sanitizeOptionalDuprNumber(s.unratedFallbackDupr),
  };
}
