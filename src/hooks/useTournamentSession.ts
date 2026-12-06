import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Match,
  MeProfile,
  Player,
  Round,
  SavedPlayer,
  ScoringFormat,
  SessionStatus,
  TournamentSession,
} from '../types';
import {
  auth,
  ensureAuthUid,
  subscribeToSession,
  syncSession,
  updateSessionTransaction,
} from '../firebase';
import {
  calculateLeaderboard,
  generateNextRound,
} from '../engine/matchmaker';
import { createId } from '../utils/id';
import {
  getEffectiveMatchStatus,
  getMatchScoringFormat,
  getScoringRuleSpec,
  trimUnplayedTrailingRounds,
  validateMatchScore,
} from '../utils/scoring';
import { findSavedPlayerByName } from '../utils/players';
import {
  createFixedTeamPlayers,
  findFixedTeamByPlayerId,
  removeFixedTeamPlayers,
  toggleFixedTeamActive,
  updateFixedTeamPlayers,
} from '../utils/teams';
import { PendingScoreOverride } from '../components/modals/ScoreOverrideModal';
import { PendingSessionRemoval } from '../components/modals/ConfirmationModals';

type SessionHistoryEntry =
  | { kind: 'roster'; players: Player[] }
  | {
      kind: 'status';
      status: SessionStatus;
      endedAt?: number;
      prevRounds?: Round[];
    }
  | {
      kind: 'match_score';
      roundIndex: number;
      matchId: string;
      prevMatch: Match;
    }
  | { kind: 'scoring'; prevScoring: ScoringFormat }
  | { kind: 'rounds'; prevRoundCount: number }
  | { kind: 'remove_entry'; players: Player[]; prevRounds: Round[] };

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function recomputeRoundsForScoring(
  rounds: Round[],
  prevScoring: ScoringFormat,
  nextScoring: ScoringFormat
): Round[] {
  return rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => {
      const currentScoring = getMatchScoringFormat(m, prevScoring);
      const currentStatus = getEffectiveMatchStatus(m, prevScoring).status;
      const { scoring: _ignoredScoring, ...matchWithoutLockedScoring } = m;

      // Keep already finalized matches untouched under their completed rule
      if (currentStatus === 'final') {
        return currentScoring === nextScoring
          ? { ...matchWithoutLockedScoring, completed: true }
          : { ...matchWithoutLockedScoring, scoring: currentScoring, completed: true };
      }

      const ruleValidation = validateMatchScore(m.scoreA, m.scoreB, nextScoring);
      const naturallyFinal = ruleValidation.status === 'final';
      const keepOverride =
        Boolean(m.scoreOverridden) &&
        !naturallyFinal &&
        m.scoreA !== null &&
        m.scoreB !== null &&
        m.scoreA !== m.scoreB;

      return {
        ...matchWithoutLockedScoring,
        scoreOverridden: keepOverride,
        completed: naturallyFinal || keepOverride,
      };
    }),
  }));
}

function replaceMatchInRounds(
  rounds: Round[],
  roundIndex: number,
  matchId: string,
  prevMatch: Match
): Round[] {
  return rounds.map((r, rIdx) => {
    const hasMatchInRound =
      rIdx === roundIndex || r.matches.some((m) => m.id === matchId);
    if (!hasMatchInRound) return r;
    return {
      ...r,
      matches: r.matches.map((m) => (m.id === matchId ? prevMatch : m)),
    };
  });
}

function mergeRestoredRoundsWithLiveScores(
  prevRounds: Round[],
  liveRounds: Round[]
): Round[] {
  const liveMatchMap = new Map<string, Match>();
  for (const r of liveRounds) {
    for (const m of r.matches) {
      liveMatchMap.set(m.id, m);
    }
  }
  return prevRounds.map((prevRound) => ({
    ...prevRound,
    matches: prevRound.matches.map((m) => liveMatchMap.get(m.id) ?? m),
  }));
}

interface UseTournamentSessionOptions {
  initialCode: string;
  savedPlayers: SavedPlayer[];
  setSavedPlayers: (
    next: SavedPlayer[] | ((prev: SavedPlayer[]) => SavedPlayer[])
  ) => void;
  updateMeProfile: (next: MeProfile | null) => void;
  resolveSessionMeId: (session: TournamentSession | null) => string | undefined;
  syncSessionMeStats: (
    session: TournamentSession | null,
    activeSessionMeId?: string
  ) => void;
  clearSessionMeTracking: (code: string) => void;
  onSessionNotFound: (errorMsg: string) => void;
  onSessionLoaded: () => void;
}

export function useTournamentSession({
  initialCode,
  savedPlayers,
  setSavedPlayers,
  updateMeProfile,
  resolveSessionMeId,
  syncSessionMeStats,
  clearSessionMeTracking,
  onSessionNotFound,
  onSessionLoaded,
}: UseTournamentSessionOptions) {
  const [authUid, setAuthUid] = useState<string | null>(
    () => auth.currentUser?.uid ?? null
  );
  const [activeCode, setActiveCode] = useState<string>(initialCode);
  const [session, setSession] = useState<TournamentSession | null>(null);
  const [loading, setLoading] = useState<boolean>(!!initialCode);
  const [error, setError] = useState<string>('');
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number>(0);
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryEntry[]>(
    []
  );
  const [roundValidationError, setRoundValidationError] = useState<
    string | null
  >(null);
  const [confirmIncompleteRound, setConfirmIncompleteRound] = useState(false);
  const [showEndSessionModal, setShowEndSessionModal] = useState(false);
  const [pendingScoreOverride, setPendingScoreOverride] =
    useState<PendingScoreOverride | null>(null);
  const [pendingSessionRemoval, setPendingSessionRemoval] =
    useState<PendingSessionRemoval | null>(null);

  const lastScoreEditRef = useRef<{
    matchId: string;
    team: 'A' | 'B';
    time: number;
  } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUid(user?.uid ?? null);
    });
    void ensureAuthUid()
      .then((uid) => setAuthUid(uid))
      .catch(() => {
        // Auth errors surface on write if Anonymous Auth is disabled in Firebase Console
      });
    return () => unsub();
  }, []);

  useEffect(() => {
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
  }, [selectedRoundIdx, session?.code]);

  useEffect(() => {
    setShowEndSessionModal(false);
  }, [session?.code]);

  const isHost = useMemo(() => {
    if (!session || !authUid) return false;
    return session.hostUid === authUid;
  }, [session, authUid]);

  const isSessionCompleted = session?.status === 'completed';

  const canEditScores =
    !isSessionCompleted && (isHost || Boolean(session?.settings.crowdScoring));

  const activeSessionMeId = useMemo(
    () => resolveSessionMeId(session),
    [resolveSessionMeId, session]
  );

  useEffect(() => {
    syncSessionMeStats(session, activeSessionMeId);
  }, [session, activeSessionMeId, syncSessionMeStats]);

  useEffect(() => {
    if (!activeCode) return;
    setLoading(true);
    setError('');

    const unsub = subscribeToSession(
      activeCode,
      (data) => {
        setLoading(false);
        if (!data) {
          setSession(null);
          onSessionNotFound(`Room "${activeCode}" was not found or has expired.`);
          return;
        }
        setSession(data);
        onSessionLoaded();
        setSelectedRoundIdx((prev) =>
          data.rounds.length > 0 ? Math.min(prev, data.rounds.length - 1) : 0
        );
      },
      (err) => {
        setLoading(false);
        setSession(null);
        onSessionNotFound(err.message);
      }
    );

    return () => unsub();
  }, [activeCode, onSessionNotFound, onSessionLoaded]);

  useEffect(() => {
    if (
      session &&
      session.rounds.length > 0 &&
      (session.settings.roundMode === 'endless' ||
        session.settings.mode === 'king_of_the_court')
    ) {
      setSelectedRoundIdx(session.rounds.length - 1);
    }
  }, [session?.rounds.length, session?.settings.roundMode, session?.settings.mode]);

  const leaderboard = useMemo(() => {
    if (!session) return [];
    return calculateLeaderboard(
      session.players,
      session.rounds,
      session.settings.partnerFormat,
      session.settings.unratedFallbackDupr
    );
  }, [session]);

  const playerLookup = useMemo(() => {
    const map: Record<string, Player> = {};
    session?.players.forEach((p) => (map[p.id] = p));
    return map;
  }, [session]);

  const pushSessionHistory = useCallback((entry: SessionHistoryEntry) => {
    setSessionHistory((prev) => [...prev.slice(-14), entry]);
  }, []);

  const openSessionByCode = useCallback((rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) return;
    const newUrl = `${window.location.pathname}?code=${cleaned}`;
    window.history.pushState({}, '', newUrl);
    setActiveCode(cleaned);
  }, []);

  const resetActiveSession = useCallback(() => {
    setActiveCode('');
    setSession(null);
    setSessionHistory([]);
    lastScoreEditRef.current = null;
    setError('');
    setShowEndSessionModal(false);
    setPendingScoreOverride(null);
    setPendingSessionRemoval(null);
  }, []);

  const applyUndoEntry = (
    live: TournamentSession,
    entry: SessionHistoryEntry
  ): TournamentSession => {
    switch (entry.kind) {
      case 'roster':
        return { ...live, players: entry.players };
      case 'status':
        return {
          ...live,
          status: entry.status,
          endedAt: entry.endedAt,
          rounds: entry.prevRounds
            ? mergeRestoredRoundsWithLiveScores(entry.prevRounds, live.rounds)
            : live.rounds,
        };
      case 'match_score':
        return {
          ...live,
          rounds: replaceMatchInRounds(
            live.rounds,
            entry.roundIndex,
            entry.matchId,
            entry.prevMatch
          ),
        };
      case 'scoring':
        return {
          ...live,
          settings: { ...live.settings, scoring: entry.prevScoring },
          rounds: recomputeRoundsForScoring(
            live.rounds,
            live.settings.scoring,
            entry.prevScoring
          ),
        };
      case 'rounds':
        return {
          ...live,
          rounds: live.rounds.slice(0, entry.prevRoundCount),
        };
      case 'remove_entry':
        return {
          ...live,
          players: entry.players,
          rounds: mergeRestoredRoundsWithLiveScores(
            entry.prevRounds,
            live.rounds
          ),
        };
    }
  };

  const handleUndoSessionAction = async () => {
    if (!session || !isHost || sessionHistory.length === 0) return;
    const entry = sessionHistory[sessionHistory.length - 1];
    setSessionHistory((prev) => prev.slice(0, -1));
    lastScoreEditRef.current = null;
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setShowEndSessionModal(false);
    setPendingScoreOverride(null);

    const optimisticSession = applyUndoEntry(session, entry);
    setSession(optimisticSession);
    setSelectedRoundIdx((curr) =>
      optimisticSession.rounds.length > 0
        ? Math.min(curr, optimisticSession.rounds.length - 1)
        : 0
    );

    if (entry.kind === 'roster') {
      await syncSession(optimisticSession, { playersOnly: true });
      return;
    }

    if (entry.kind === 'status') {
      if (!entry.prevRounds) {
        await syncSession(optimisticSession, { statusOnly: true });
        return;
      }
      await updateSessionTransaction(session.code, (live) => {
        const next = applyUndoEntry(live, entry);
        return next.endedAt === undefined
          ? {
              patch: {
                status: next.status ?? 'active',
                rounds: next.rounds,
              },
              clearFields: ['endedAt'],
            }
          : {
              patch: {
                status: next.status ?? 'active',
                endedAt: next.endedAt,
                rounds: next.rounds,
              },
            };
      });
      return;
    }

    await updateSessionTransaction(session.code, (live) => {
      const next = applyUndoEntry(live, entry);
      if (entry.kind === 'match_score' || entry.kind === 'rounds') {
        return { patch: { rounds: next.rounds } };
      }
      if (entry.kind === 'scoring') {
        return {
          patch: { settings: next.settings, rounds: next.rounds },
        };
      }
      if (entry.kind === 'remove_entry') {
        return {
          patch: { players: next.players, rounds: next.rounds },
        };
      }
      return null;
    });
  };

  const handleUpdateSessionScoring = async (nextScoring: ScoringFormat) => {
    if (
      !session ||
      !isHost ||
      isSessionCompleted ||
      nextScoring === session.settings.scoring
    ) {
      return;
    }
    pushSessionHistory({
      kind: 'scoring',
      prevScoring: session.settings.scoring,
    });

    const updatedRounds = recomputeRoundsForScoring(
      session.rounds,
      session.settings.scoring,
      nextScoring
    );

    const nextSession: TournamentSession = {
      ...session,
      settings: {
        ...session.settings,
        scoring: nextScoring,
      },
      rounds: updatedRounds,
    };

    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setSession(nextSession);
    await syncSession(nextSession);
  };

  const handleScoreChange = async (
    roundIndex: number,
    matchId: string,
    team: 'A' | 'B',
    value: string
  ) => {
    if (!session || !canEditScores) return;

    if (isHost) {
      const now = Date.now();
      const last = lastScoreEditRef.current;
      const targetMatch = session.rounds[roundIndex]?.matches.find(
        (m) => m.id === matchId
      );
      if (
        targetMatch &&
        (!last ||
          last.matchId !== matchId ||
          last.team !== team ||
          now - last.time > 2000)
      ) {
        pushSessionHistory({
          kind: 'match_score',
          roundIndex,
          matchId,
          prevMatch: cloneValue(targetMatch),
        });
      }
      lastScoreEditRef.current = { matchId, team, time: now };
    }

    const num =
      value === '' ? null : Math.max(0, Math.min(99, parseInt(value, 10) || 0));

    const updatedRounds = session.rounds.map((r, rIdx) => {
      if (rIdx !== roundIndex) return r;
      return {
        ...r,
        matches: r.matches.map((m) => {
          if (m.id !== matchId) return m;
          const nextA = team === 'A' ? num : m.scoreA;
          const nextB = team === 'B' ? num : m.scoreB;
          const effectiveScoring = getMatchScoringFormat(
            m,
            session.settings.scoring
          );
          const validation = validateMatchScore(nextA, nextB, effectiveScoring);
          return {
            ...m,
            scoreA: nextA,
            scoreB: nextB,
            scoreOverridden: false,
            completed: validation.status === 'final',
          };
        }),
      };
    });

    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    const nextSession = { ...session, rounds: updatedRounds };
    setSession(nextSession);
    await syncSession(nextSession, { scoresOnly: !isHost });
  };

  const handleConfirmScoreOverride = async () => {
    if (!session || !canEditScores || !pendingScoreOverride) return;
    const { roundIndex, matchId } = pendingScoreOverride;

    if (isHost) {
      const targetMatch = session.rounds[roundIndex]?.matches.find(
        (m) => m.id === matchId
      );
      if (targetMatch) {
        pushSessionHistory({
          kind: 'match_score',
          roundIndex,
          matchId,
          prevMatch: cloneValue(targetMatch),
        });
      }
    }

    const updatedRounds = session.rounds.map((r, rIdx) => {
      if (rIdx !== roundIndex) return r;
      return {
        ...r,
        matches: r.matches.map((m) => {
          if (m.id !== matchId) return m;
          if (m.scoreA === null || m.scoreB === null || m.scoreA === m.scoreB) {
            return m;
          }
          return {
            ...m,
            scoreOverridden: true,
            completed: true,
          };
        }),
      };
    });

    setPendingScoreOverride(null);
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    const nextSession = { ...session, rounds: updatedRounds };
    setSession(nextSession);
    await syncSession(nextSession, { scoresOnly: !isHost });
  };

  const handleClearScoreOverride = async (
    roundIndex: number,
    matchId: string
  ) => {
    if (!session || !canEditScores) return;

    if (isHost) {
      const targetMatch = session.rounds[roundIndex]?.matches.find(
        (m) => m.id === matchId
      );
      if (targetMatch) {
        pushSessionHistory({
          kind: 'match_score',
          roundIndex,
          matchId,
          prevMatch: cloneValue(targetMatch),
        });
      }
    }

    const updatedRounds = session.rounds.map((r, rIdx) => {
      if (rIdx !== roundIndex) return r;
      return {
        ...r,
        matches: r.matches.map((m) => {
          if (m.id !== matchId) return m;
          const effectiveScoring = getMatchScoringFormat(
            m,
            session.settings.scoring
          );
          const validation = validateMatchScore(
            m.scoreA,
            m.scoreB,
            effectiveScoring
          );
          return {
            ...m,
            scoreOverridden: false,
            completed: validation.status === 'final',
          };
        }),
      };
    });

    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    const nextSession = { ...session, rounds: updatedRounds };
    setSession(nextSession);
    await syncSession(nextSession, { scoresOnly: !isHost });
  };

  const handleGenerateNextRound = async (forceIncomplete = false) => {
    if (!session || !isHost || isSessionCompleted) return;

    const latestRound = session.rounds[session.rounds.length - 1];
    if (latestRound) {
      const invalidCourts: string[] = [];
      const incompleteCourts: string[] = [];
      let firstInvalidMatch: Match | undefined;

      latestRound.matches.forEach((m) => {
        const displayCourt =
          m.courtLabel ||
          session.settings.courtLabels?.[m.court - 1] ||
          String(m.court);
        const status = getEffectiveMatchStatus(m, session.settings.scoring).status;

        if (status === 'invalid') {
          invalidCourts.push(`Court ${displayCourt}`);
          if (!firstInvalidMatch) {
            firstInvalidMatch = m;
          }
        } else if (status !== 'final') {
          incompleteCourts.push(`Court ${displayCourt}`);
        }
      });

      if (invalidCourts.length > 0) {
        const ruleSpec = getScoringRuleSpec(
          firstInvalidMatch
            ? getMatchScoringFormat(firstInvalidMatch, session.settings.scoring)
            : session.settings.scoring
        );
        setConfirmIncompleteRound(false);
        setRoundValidationError(
          `Fix or override the score on ${invalidCourts.join(', ')} (${
            ruleSpec.shortLabel
          }) before generating Round ${session.rounds.length + 1}.`
        );
        return;
      }

      if (incompleteCourts.length > 0 && !forceIncomplete) {
        setRoundValidationError(null);
        setConfirmIncompleteRound(true);
        return;
      }
    }

    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    pushSessionHistory({
      kind: 'rounds',
      prevRoundCount: session.rounds.length,
    });
    const nextRound = generateNextRound(
      session.players,
      session.rounds,
      session.settings.courts,
      session.settings.mode,
      session.settings.partnerFormat || 'rotating',
      session.settings.courtLabels,
      session.settings.unratedFallbackDupr
    );
    const nextSession = {
      ...session,
      rounds: [...session.rounds, nextRound],
    };
    setSession(nextSession);
    setSelectedRoundIdx(nextSession.rounds.length - 1);
    await syncSession(nextSession);
  };

  const handleEndSession = async () => {
    if (!session || !isHost || isSessionCompleted) return;

    const trimmedRounds = trimUnplayedTrailingRounds(session.rounds);
    const didTrimRounds = trimmedRounds.length < session.rounds.length;

    pushSessionHistory({
      kind: 'status',
      status: session.status ?? 'active',
      endedAt: session.endedAt,
      prevRounds: didTrimRounds ? cloneValue(session.rounds) : undefined,
    });
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setShowEndSessionModal(false);

    const nextSession: TournamentSession = {
      ...session,
      status: 'completed',
      endedAt: Date.now(),
      rounds: trimmedRounds,
    };

    setSession(nextSession);
    setSelectedRoundIdx((curr) =>
      trimmedRounds.length > 0 ? Math.min(curr, trimmedRounds.length - 1) : 0
    );

    if (didTrimRounds) {
      await syncSession(nextSession);
    } else {
      await syncSession(nextSession, { statusOnly: true });
    }
  };

  const handleTogglePlayerActive = async (player: Player) => {
    if (!session || !isHost || isSessionCompleted) return;
    pushSessionHistory({
      kind: 'roster',
      players: cloneValue(session.players),
    });
    const isFixed =
      session.settings.partnerFormat === 'fixed' || Boolean(player.teamId);
    const fixedTeam = isFixed
      ? findFixedTeamByPlayerId(session.players, player.id)
      : undefined;

    const updatedPlayers = fixedTeam
      ? toggleFixedTeamActive(session.players, fixedTeam.teamId)
      : session.players.map((p) =>
          p.id === player.id ? { ...p, active: !p.active } : p
        );

    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession, { playersOnly: true });
  };

  const handleRequestRemoveSessionEntry = (player: Player) => {
    if (!session || !isHost || isSessionCompleted) return;
    const isFixed = session.settings.partnerFormat === 'fixed';
    const fixedTeam = isFixed
      ? findFixedTeamByPlayerId(session.players, player.id)
      : undefined;
    const targetMembers = fixedTeam ? [fixedTeam.p1, fixedTeam.p2] : [player];
    const playerIds = targetMembers.map((p) => p.id);
    const displayName = targetMembers.map((p) => p.name).join(' & ');

    const hasScoredMatches = session.rounds.some((r) =>
      r.matches.some(
        (m) =>
          (m.scoreA !== null || m.scoreB !== null) &&
          [...m.teamA, ...m.teamB].some((id) => playerIds.includes(id))
      )
    );

    setPendingSessionRemoval({
      playerIds,
      displayName,
      hasScoredMatches,
      isFixedTeam: Boolean(fixedTeam),
    });
  };

  const handleConfirmRemoveSessionEntry = async () => {
    if (!session || !isHost || isSessionCompleted || !pendingSessionRemoval) return;
    const { playerIds, isFixedTeam } = pendingSessionRemoval;

    pushSessionHistory({
      kind: 'remove_entry',
      players: cloneValue(session.players),
      prevRounds: cloneValue(session.rounds),
    });

    const fixedTeam =
      isFixedTeam && playerIds.length > 0
        ? findFixedTeamByPlayerId(session.players, playerIds[0])
        : undefined;

    const remainingPlayers = fixedTeam
      ? removeFixedTeamPlayers(session.players, fixedTeam.teamId)
      : session.players.filter((p) => !playerIds.includes(p.id));
    const updatedRounds = [...session.rounds];

    for (let i = 0; i < updatedRounds.length; i++) {
      const round = updatedRounds[i];
      const touchesRemoved =
        round.byes.some((id) => playerIds.includes(id)) ||
        round.matches.some((m) =>
          [...m.teamA, ...m.teamB].some((id) => playerIds.includes(id))
        );

      if (!touchesRemoved) continue;

      const hasAnyScoresInRound = round.matches.some(
        (m) => m.scoreA !== null || m.scoreB !== null
      );

      if (
        !hasAnyScoresInRound &&
        remainingPlayers.filter((p) => p.active).length >= 4
      ) {
        const regenerated = generateNextRound(
          remainingPlayers,
          updatedRounds.slice(0, i),
          session.settings.courts,
          session.settings.mode,
          session.settings.partnerFormat || 'rotating',
          session.settings.courtLabels,
          session.settings.unratedFallbackDupr
        );
        updatedRounds[i] = { ...regenerated, roundNumber: round.roundNumber };
      } else {
        updatedRounds[i] = {
          ...round,
          matches: round.matches.filter(
            (m) =>
              m.scoreA !== null ||
              m.scoreB !== null ||
              ![...m.teamA, ...m.teamB].some((id) => playerIds.includes(id))
          ),
          byes: round.byes.filter((id) => !playerIds.includes(id)),
        };
      }
    }

    if (activeSessionMeId && playerIds.includes(activeSessionMeId)) {
      clearSessionMeTracking(session.code);
    }

    const nextSession: TournamentSession = {
      ...session,
      players: remainingPlayers,
      rounds: updatedRounds,
    };

    setPendingSessionRemoval(null);
    setSession(nextSession);
    await syncSession(nextSession);
  };

  const handleAddLatePlayer = async (
    rawName: string,
    rawPartnerName: string,
    validDupr?: number
  ) => {
    if (!session || !isHost || isSessionCompleted || !rawName) return;

    if (session.settings.partnerFormat === 'fixed') {
      if (!rawPartnerName) return;
      pushSessionHistory({
        kind: 'roster',
        players: cloneValue(session.players),
      });
      const sp1 = findSavedPlayerByName(savedPlayers, rawName);
      const sp2 = findSavedPlayerByName(savedPlayers, rawPartnerName);

      const [p1, p2] = createFixedTeamPlayers({
        p1Name: rawName,
        p2Name: rawPartnerName,
        dupr: validDupr,
        p1SavedId: sp1?.id,
        p2SavedId: sp2?.id,
      });

      const nextSession = {
        ...session,
        players: [...session.players, p1, p2],
      };
      setSession(nextSession);
      await syncSession(nextSession, { playersOnly: true });
      return;
    }

    pushSessionHistory({
      kind: 'roster',
      players: cloneValue(session.players),
    });
    const sp = findSavedPlayerByName(savedPlayers, rawName);

    const newPlayer: Player = {
      id: createId('p'),
      name: rawName,
      dupr: validDupr,
      active: true,
      savedId: sp?.id,
    };
    const nextSession = {
      ...session,
      players: [...session.players, newPlayer],
    };
    setSession(nextSession);
    await syncSession(nextSession, { playersOnly: true });
  };

  const handleUpdateActiveRotating = async (
    playerId: string,
    cleanName: string,
    validDupr?: number
  ) => {
    if (!session || !isHost || isSessionCompleted) return;
    pushSessionHistory({
      kind: 'roster',
      players: cloneValue(session.players),
    });
    const target = session.players.find((p) => p.id === playerId);
    const updatedPlayers = session.players.map((p) => {
      if (p.id !== playerId) return p;
      const nextPlayer: Player = { ...p, name: cleanName };
      if (validDupr !== undefined) {
        nextPlayer.dupr = validDupr;
      } else {
        delete nextPlayer.dupr;
      }
      return nextPlayer;
    });

    if (target?.id === activeSessionMeId) {
      updateMeProfile({
        name: cleanName,
        dupr: validDupr,
        savedId: target?.savedId,
      });
    } else if (target?.savedId) {
      setSavedPlayers((prev) =>
        prev.map((sp) =>
          sp.id === target.savedId
            ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
            : sp
        )
      );
    }

    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession, { playersOnly: true });
  };

  const handleUpdateActiveFixedTeam = async (
    p1Id: string,
    p2Id: string,
    cleanP1: string,
    cleanP2: string,
    validDupr?: number
  ) => {
    if (!session || !isHost || isSessionCompleted) return;
    pushSessionHistory({
      kind: 'roster',
      players: cloneValue(session.players),
    });
    const p1Orig = session.players.find((p) => p.id === p1Id);
    const p2Orig = session.players.find((p) => p.id === p2Id);
    const fixedTeam =
      findFixedTeamByPlayerId(session.players, p1Id) ??
      findFixedTeamByPlayerId(session.players, p2Id);

    const updatedPlayers = fixedTeam
      ? updateFixedTeamPlayers(session.players, fixedTeam.teamId, {
          p1Name: fixedTeam.p1.id === p1Id ? cleanP1 : cleanP2,
          p2Name: fixedTeam.p2.id === p2Id ? cleanP2 : cleanP1,
          dupr: validDupr,
        })
      : session.players.map((p) => {
          if (p.id === p1Id || p.id === p2Id) {
            const nextPlayer: Player = {
              ...p,
              name: p.id === p1Id ? cleanP1 : cleanP2,
            };
            if (validDupr !== undefined) {
              nextPlayer.dupr = validDupr;
            } else {
              delete nextPlayer.dupr;
            }
            return nextPlayer;
          }
          return p;
        });

    const isP1Me = p1Orig?.id === activeSessionMeId;
    const isP2Me = p2Orig?.id === activeSessionMeId;

    if (isP1Me) {
      updateMeProfile({
        name: cleanP1,
        dupr: validDupr,
        savedId: p1Orig?.savedId,
      });
    } else if (isP2Me) {
      updateMeProfile({
        name: cleanP2,
        dupr: validDupr,
        savedId: p2Orig?.savedId,
      });
    }

    const p1NonMeSavedId = !isP1Me ? p1Orig?.savedId : undefined;
    const p2NonMeSavedId = !isP2Me ? p2Orig?.savedId : undefined;

    if (p1NonMeSavedId || p2NonMeSavedId) {
      setSavedPlayers((prev) =>
        prev.map((sp) => {
          if (sp.id === p1NonMeSavedId) {
            return {
              ...sp,
              name: cleanP1,
              dupr: validDupr,
              updatedAt: Date.now(),
            };
          }
          if (sp.id === p2NonMeSavedId) {
            return {
              ...sp,
              name: cleanP2,
              dupr: validDupr,
              updatedAt: Date.now(),
            };
          }
          return sp;
        })
      );
    }

    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession, { playersOnly: true });
  };

  return {
    activeCode,
    setActiveCode,
    session,
    setSession,
    loading,
    setLoading,
    error,
    setError,
    isHost,
    isSessionCompleted,
    canEditScores,
    activeSessionMeId,
    selectedRoundIdx,
    setSelectedRoundIdx,
    sessionHistory,
    roundValidationError,
    confirmIncompleteRound,
    setConfirmIncompleteRound,
    showEndSessionModal,
    setShowEndSessionModal,
    pendingScoreOverride,
    setPendingScoreOverride,
    pendingSessionRemoval,
    setPendingSessionRemoval,
    leaderboard,
    playerLookup,
    openSessionByCode,
    resetActiveSession,
    handleUndoSessionAction,
    handleUpdateSessionScoring,
    handleScoreChange,
    handleConfirmScoreOverride,
    handleClearScoreOverride,
    handleGenerateNextRound,
    handleEndSession,
    handleTogglePlayerActive,
    handleRequestRemoveSessionEntry,
    handleConfirmRemoveSessionEntry,
    handleAddLatePlayer,
    handleUpdateActiveRotating,
    handleUpdateActiveFixedTeam,
  };
}