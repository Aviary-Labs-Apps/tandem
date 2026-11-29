import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  MeProfile,
  Player,
  SavedPlayer,
  ScoringFormat,
  TournamentSession,
} from '../types';
import {
  auth,
  ensureAuthUid,
  subscribeToSession,
  syncSession,
} from '../firebase';
import {
  calculateLeaderboard,
  generateNextRound,
} from '../engine/matchmaker';
import {
  getEffectiveMatchStatus,
  getScoringRuleSpec,
  validateMatchScore,
} from '../utils/scoring';
import { persistSavedPlayers, RecentSession } from '../utils/storage';
import {
  createFixedTeamPlayers,
  findFixedTeamByPlayerId,
  removeFixedTeamPlayers,
  toggleFixedTeamActive,
  updateFixedTeamPlayers,
} from '../utils/teams';
import { PendingScoreOverride } from '../components/modals/ScoreOverrideModal';
import { PendingSessionRemoval } from '../components/modals/ConfirmationModals';

interface UseTournamentSessionOptions {
  initialCode: string;
  savedPlayers: SavedPlayer[];
  setSavedPlayers: (next: SavedPlayer[]) => void;
  updateMeProfile: (next: MeProfile | null) => void;
  recordRecentSession: (entry: RecentSession) => void;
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
  recordRecentSession,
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
  const [sessionHistory, setSessionHistory] = useState<TournamentSession[]>([]);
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
        const currentUid = auth.currentUser?.uid;
        const hostMatch = Boolean(currentUid && data.hostUid === currentUid);
        recordRecentSession({
          code: data.code,
          title: data.title,
          isHost: hostMatch,
          timestamp: Date.now(),
          settings: data.settings,
          players: data.players,
        });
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
  }, [activeCode, recordRecentSession, onSessionNotFound, onSessionLoaded]);

  useEffect(() => {
    if (!session || !authUid) return;
    recordRecentSession({
      code: session.code,
      title: session.title,
      isHost: session.hostUid === authUid,
      timestamp: Date.now(),
      settings: session.settings,
      players: session.players,
    });
  }, [session?.code, session?.title, session?.hostUid, authUid, recordRecentSession]);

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

  const pushSessionHistory = useCallback((snapshot: TournamentSession) => {
    const cloned: TournamentSession = JSON.parse(JSON.stringify(snapshot));
    setSessionHistory((prev) => [...prev.slice(-14), cloned]);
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

  const handleUndoSessionAction = async () => {
    if (!isHost || sessionHistory.length === 0) return;
    const previous = sessionHistory[sessionHistory.length - 1];
    setSessionHistory((prev) => prev.slice(0, -1));
    lastScoreEditRef.current = null;
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setShowEndSessionModal(false);
    setPendingScoreOverride(null);
    setSession(previous);
    setSelectedRoundIdx((curr) =>
      previous.rounds.length > 0
        ? Math.min(curr, previous.rounds.length - 1)
        : 0
    );
    await syncSession(previous);
  };

  const handleUpdateSessionScoring = async (nextScoring: ScoringFormat) => {
    if (!session || !isHost || isSessionCompleted) return;
    pushSessionHistory(session);

    const updatedRounds = session.rounds.map((r) => ({
      ...r,
      matches: r.matches.map((m) => {
        const ruleValidation = validateMatchScore(m.scoreA, m.scoreB, nextScoring);
        const naturallyFinal = ruleValidation.status === 'final';
        const keepOverride =
          Boolean(m.scoreOverridden) &&
          !naturallyFinal &&
          m.scoreA !== null &&
          m.scoreB !== null &&
          m.scoreA !== m.scoreB;

        return {
          ...m,
          scoreOverridden: keepOverride,
          completed: naturallyFinal || keepOverride,
        };
      }),
    }));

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
      if (
        !last ||
        last.matchId !== matchId ||
        last.team !== team ||
        now - last.time > 2000
      ) {
        pushSessionHistory(session);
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
          const validation = validateMatchScore(
            nextA,
            nextB,
            session.settings.scoring
          );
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
      pushSessionHistory(session);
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
      pushSessionHistory(session);
    }

    const updatedRounds = session.rounds.map((r, rIdx) => {
      if (rIdx !== roundIndex) return r;
      return {
        ...r,
        matches: r.matches.map((m) => {
          if (m.id !== matchId) return m;
          const validation = validateMatchScore(
            m.scoreA,
            m.scoreB,
            session.settings.scoring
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

      latestRound.matches.forEach((m) => {
        const displayCourt =
          m.courtLabel ||
          session.settings.courtLabels?.[m.court - 1] ||
          String(m.court);
        const status = getEffectiveMatchStatus(m, session.settings.scoring).status;

        if (status === 'invalid') {
          invalidCourts.push(`Court ${displayCourt}`);
        } else if (status !== 'final') {
          incompleteCourts.push(`Court ${displayCourt}`);
        }
      });

      if (invalidCourts.length > 0) {
        const ruleSpec = getScoringRuleSpec(session.settings.scoring);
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
    pushSessionHistory(session);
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

    pushSessionHistory(session);
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setShowEndSessionModal(false);

    const nextSession: TournamentSession = {
      ...session,
      status: 'completed',
      endedAt: Date.now(),
    };

    setSession(nextSession);
    await syncSession(nextSession);
  };

  const handleTogglePlayerActive = async (player: Player) => {
    if (!session || !isHost || isSessionCompleted) return;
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
    await syncSession(nextSession);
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

    pushSessionHistory(session);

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
      const sp1 = savedPlayers.find(
        (s) => s.name.toLowerCase() === rawName.toLowerCase()
      );
      const sp2 = savedPlayers.find(
        (s) => s.name.toLowerCase() === rawPartnerName.toLowerCase()
      );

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
      await syncSession(nextSession);
      return;
    }

    const sp = savedPlayers.find(
      (s) => s.name.toLowerCase() === rawName.toLowerCase()
    );

    const newPlayer: Player = {
      id: `p_${Date.now()}`,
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
    await syncSession(nextSession);
  };

  const handleUpdateActiveRotating = async (
    playerId: string,
    cleanName: string,
    validDupr?: number
  ) => {
    if (!session || !isHost || isSessionCompleted) return;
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
    }

    if (target?.savedId) {
      const nextSaved = savedPlayers.map((sp) =>
        sp.id === target.savedId
          ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
          : sp
      );
      setSavedPlayers(nextSaved);
      persistSavedPlayers(nextSaved);
    }

    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession);
  };

  const handleUpdateActiveFixedTeam = async (
    p1Id: string,
    p2Id: string,
    cleanP1: string,
    cleanP2: string,
    validDupr?: number
  ) => {
    if (!session || !isHost || isSessionCompleted) return;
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

    if (p1Orig?.savedId || p2Orig?.savedId) {
      const nextSaved = savedPlayers.map((sp) => {
        if (sp.id === p1Orig?.savedId) {
          return { ...sp, name: cleanP1, dupr: validDupr, updatedAt: Date.now() };
        }
        if (sp.id === p2Orig?.savedId) {
          return { ...sp, name: cleanP2, dupr: validDupr, updatedAt: Date.now() };
        }
        return sp;
      });
      setSavedPlayers(nextSaved);
      persistSavedPlayers(nextSaved);
    }

    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession);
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