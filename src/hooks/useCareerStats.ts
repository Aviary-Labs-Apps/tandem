import { useCallback, useMemo, useRef, useState } from 'react';
import { CareerStatKey, SavedPlayer, TournamentSession } from '../types';
import { isSameName } from '../utils/players';
import {
  computeLifetimeMeStats,
  computeSessionPersonalSummary,
} from '../utils/careerStats';
import {
  clearAllMySessionSummaries,
  getMySessionSummaries,
  getSavedHighlightedStats,
  persistHighlightedStats,
  removeMySessionSummary,
  saveMySessionSummary,
  SessionPersonalSummary,
} from '../utils/storage';

function areSummariesEqual(
  prev: SessionPersonalSummary | undefined,
  next: SessionPersonalSummary
): boolean {
  if (!prev) return false;
  if (
    prev.code !== next.code ||
    prev.title !== next.title ||
    prev.playerId !== next.playerId ||
    prev.wins !== next.wins ||
    prev.losses !== next.losses ||
    prev.pointsFor !== next.pointsFor ||
    prev.pointsAgainst !== next.pointsAgainst ||
    prev.clutchWins !== next.clutchWins ||
    prev.clutchGames !== next.clutchGames ||
    prev.finalRank !== next.finalRank ||
    prev.sessionCreatedAt !== next.sessionCreatedAt
  ) {
    return false;
  }
  const prevRes = prev.matchResults ?? [];
  const nextRes = next.matchResults ?? [];
  if (prevRes.length !== nextRes.length) return false;
  for (let i = 0; i < prevRes.length; i++) {
    if (prevRes[i] !== nextRes[i]) return false;
  }
  return true;
}

/**
 * Tracks session summaries, highlighted career stats preferences, and session-level "Me" overrides.
 */
export function useCareerStats(canonicalMePlayer: SavedPlayer | null) {
  const [mySummaries, setMySummaries] = useState<
    Record<string, SessionPersonalSummary>
  >(getMySessionSummaries);
  const [highlightedStats, setHighlightedStats] = useState<CareerStatKey[]>(
    getSavedHighlightedStats
  );
  const [sessionMeOverride, setSessionMeOverride] = useState<
    Record<string, string>
  >({});

  const mySummariesRef = useRef(mySummaries);
  mySummariesRef.current = mySummaries;

  const updateHighlightedStats = useCallback((next: CareerStatKey[]) => {
    const sanitized = next.slice(0, 3);
    setHighlightedStats(sanitized);
    persistHighlightedStats(sanitized);
  }, []);

  const purgeCareerStats = useCallback(() => {
    clearAllMySessionSummaries();
    mySummariesRef.current = {};
    setMySummaries({});
    setSessionMeOverride({});
  }, []);

  const replaceCareerStatsState = useCallback(
    (
      nextMySummaries: Record<string, SessionPersonalSummary>,
      nextHighlightedStats: CareerStatKey[]
    ) => {
      mySummariesRef.current = nextMySummaries;
      setMySummaries(nextMySummaries);
      setHighlightedStats(nextHighlightedStats);
      setSessionMeOverride({});
    },
    []
  );

  const resolveSessionMeId = useCallback(
    (session: TournamentSession | null): string | undefined => {
      if (!session) return undefined;
      if (sessionMeOverride[session.code]) return sessionMeOverride[session.code];
      if (mySummaries[session.code]?.playerId) {
        const exists = session.players.some(
          (p) => p.id === mySummaries[session.code].playerId
        );
        if (exists) return mySummaries[session.code].playerId;
      }
      if (canonicalMePlayer) {
        const bySavedId = session.players.find(
          (p) => p.savedId === canonicalMePlayer.id
        );
        if (bySavedId) return bySavedId.id;

        const byName = session.players.find((p) =>
          isSameName(p.name, canonicalMePlayer.name)
        );
        if (byName) return byName.id;
      }
      return undefined;
    },
    [sessionMeOverride, mySummaries, canonicalMePlayer]
  );

  const syncSessionMeStats = useCallback(
    (session: TournamentSession | null, activeSessionMeId?: string) => {
      if (!session || !activeSessionMeId) return;
      const summary = computeSessionPersonalSummary(session, activeSessionMeId);
      if (!summary) return;
      if (areSummariesEqual(mySummariesRef.current[summary.code], summary)) {
        return;
      }
      saveMySessionSummary(summary);
      const updated = getMySessionSummaries();
      mySummariesRef.current = updated;
      setMySummaries(updated);
    },
    []
  );

  const clearSessionMeTracking = useCallback((code: string) => {
    setSessionMeOverride((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
    removeMySessionSummary(code);
    const updated = getMySessionSummaries();
    mySummariesRef.current = updated;
    setMySummaries(updated);
  }, []);

  const lifetimeMeStats = useMemo(
    () => computeLifetimeMeStats(mySummaries, canonicalMePlayer),
    [mySummaries, canonicalMePlayer]
  );

  return {
    mySummaries,
    highlightedStats,
    sessionMeOverride,
    setSessionMeOverride,
    lifetimeMeStats,
    updateHighlightedStats,
    purgeCareerStats,
    replaceCareerStatsState,
    resolveSessionMeId,
    syncSessionMeStats,
    clearSessionMeTracking,
  };
}

export type CareerStatsState = ReturnType<typeof useCareerStats>;
