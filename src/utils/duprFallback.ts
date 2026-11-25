import { MatchmakingMode, PartnerFormat, Player } from '../types';
import { groupPlayersIntoFixedTeams } from './teams';

export const BASELINE_DUPR = 3.5;
export const MIN_DUPR = 2.0;
export const MAX_DUPR = 8.0;

export interface DuprRosterSummary {
  totalEntries: number;
  ratedCount: number;
  unratedCount: number;
  medianDupr: number;
  effectiveFallbackDupr: number;
  hasCustomOverride: boolean;
  hasUnrated: boolean;
  allUnrated: boolean;
  usesMedian: boolean;
}

export function isDuprMatchmakingMode(mode: MatchmakingMode): boolean {
  return mode === 'balanced_dupr' || mode === 'tiered_dupr';
}

export function isValidDuprRating(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_DUPR &&
    value <= MAX_DUPR
  );
}

/**
 * Computes the median DUPR from rated entries, falling back to the 3.50
 * baseline whenever fewer than 2 rated entries exist.
 */
export function computeMedianDupr(ratings: number[]): number {
  const valid = ratings.filter(isValidDuprRating);
  if (valid.length < 2) {
    return BASELINE_DUPR;
  }
  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  return Number(median.toFixed(2));
}

/**
 * Summarizes rated vs. unrated entries for a player list without mutating
 * any stored Player.dupr fields.
 */
export function summarizeDuprRoster(
  players: Player[],
  partnerFormat: PartnerFormat = 'rotating',
  customFallbackDupr?: number
): DuprRosterSummary {
  const ratedValues: number[] = [];
  let unratedCount = 0;

  if (partnerFormat === 'fixed') {
    const teams = groupPlayersIntoFixedTeams(players);
    const pairedIds = new Set<string>();

    for (const team of teams) {
      pairedIds.add(team.p1.id);
      pairedIds.add(team.p2.id);
      const d1 = isValidDuprRating(team.p1.dupr) ? team.p1.dupr : undefined;
      const d2 = isValidDuprRating(team.p2.dupr) ? team.p2.dupr : undefined;

      if (d1 !== undefined && d2 !== undefined) {
        ratedValues.push((d1 + d2) / 2);
      } else if (d1 !== undefined) {
        ratedValues.push(d1);
      } else if (d2 !== undefined) {
        ratedValues.push(d2);
      } else {
        unratedCount += 1;
      }
    }

    for (const p of players) {
      if (pairedIds.has(p.id)) continue;
      if (isValidDuprRating(p.dupr)) {
        ratedValues.push(p.dupr);
      } else {
        unratedCount += 1;
      }
    }
  } else {
    for (const p of players) {
      if (isValidDuprRating(p.dupr)) {
        ratedValues.push(p.dupr);
      } else {
        unratedCount += 1;
      }
    }
  }

  const ratedCount = ratedValues.length;
  const totalEntries = ratedCount + unratedCount;
  const medianDupr = computeMedianDupr(ratedValues);
  const hasCustomOverride = isValidDuprRating(customFallbackDupr);
  const effectiveFallbackDupr = hasCustomOverride
    ? Number(customFallbackDupr.toFixed(2))
    : medianDupr;

  return {
    totalEntries,
    ratedCount,
    unratedCount,
    medianDupr,
    effectiveFallbackDupr,
    hasCustomOverride,
    hasUnrated: unratedCount > 0,
    allUnrated: totalEntries > 0 && ratedCount === 0,
    usesMedian: ratedCount >= 2,
  };
}

/**
 * Builds a transient playerId -> effective DUPR map for matchmaking and Elo
 * delta calculations, keeping stored Player.dupr values untouched.
 */
export function buildEffectiveDuprMap(
  players: Player[],
  partnerFormat: PartnerFormat = 'rotating',
  customFallbackDupr?: number
): Map<string, number> {
  const summary = summarizeDuprRoster(players, partnerFormat, customFallbackDupr);
  const map = new Map<string, number>();

  if (partnerFormat === 'fixed') {
    const teams = groupPlayersIntoFixedTeams(players);
    const pairedIds = new Set<string>();

    for (const team of teams) {
      pairedIds.add(team.p1.id);
      pairedIds.add(team.p2.id);
      const d1 = isValidDuprRating(team.p1.dupr) ? team.p1.dupr : undefined;
      const d2 = isValidDuprRating(team.p2.dupr) ? team.p2.dupr : undefined;
      const teamFallback = d1 ?? d2 ?? summary.effectiveFallbackDupr;
      map.set(team.p1.id, d1 ?? teamFallback);
      map.set(team.p2.id, d2 ?? teamFallback);
    }

    for (const p of players) {
      if (!pairedIds.has(p.id)) {
        map.set(
          p.id,
          isValidDuprRating(p.dupr) ? p.dupr : summary.effectiveFallbackDupr
        );
      }
    }
    return map;
  }

  for (const p of players) {
    map.set(
      p.id,
      isValidDuprRating(p.dupr) ? p.dupr : summary.effectiveFallbackDupr
    );
  }

  return map;
}

/**
 * Falls back to 'social_mix' when a DUPR matchmaking mode is selected but no
 * players in the group have a rating.
 */
export function resolveEffectiveMatchmakingMode(
  mode: MatchmakingMode,
  players: Player[],
  partnerFormat: PartnerFormat = 'rotating'
): MatchmakingMode {
  if (!isDuprMatchmakingMode(mode)) return mode;
  const summary = summarizeDuprRoster(players, partnerFormat);
  if (summary.allUnrated) {
    return 'social_mix';
  }
  return mode;
}
