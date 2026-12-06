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
  clearCoHostAccess,
  clearHostTransfer,
  createHostTransfer,
  ensureAuthUid,
  redeemHostInvite,
  setCoHostTokenHash,
  subscribeToSession,
  updateSessionTransaction,
} from '../firebase';
import {
  calculateLeaderboard,
  generateNextRound,
} from '../engine/matchmaker';
import { createId } from '../utils/id';
import {
  buildSessionShareUrl,
  generateSecretToken,
  hashSecretToken,
  isSessionHostUid,
} from '../utils/hostTokens';
import {
  clearCachedSessionHostTokens,
  getCachedSessionHostTokens,
  updateCachedSessionHostTokens,
} from '../utils/storage';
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

function applyMatchUpdateInRounds(
  rounds: Round[],
  roundIndex: number,
  matchId: string,
  updater: (match: Match) => Match
): Round[] {
  return rounds.map((r, rIdx) => {
    const hasMatchInRound =
      rIdx === roundIndex || r.matches.some((m) => m.id === matchId);
    if (!hasMatchInRound) return r;
    return {
      ...r,
      matches: r.matches.map((m) => (m.id === matchId ? updater(m) : m)),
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

function getSessionBaseUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export interface PendingHostInvite {
  kind: 'cohost' | 'transfer';
  token: string;
}

export interface HostAccessNotice {
  tone: 'success' | 'info' | 'warning';
  message: string;
}

interface UseTournamentSessionOptions {
  initialCode: string;
  initialPendingInvite?: PendingHostInvite | null;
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
  initialPendingInvite = null,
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
  const [pendingInvite, setPendingInvite] =
    useState<PendingHostInvite | null>(initialPendingInvite);
  const [hostAccessNotice, setHostAccessNotice] =
    useState<HostAccessNotice | null>(null);
  const [tokenCacheTick, setTokenCacheTick] = useState(0);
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
  const claimingInviteKeyRef = useRef<string | null>(null);
  const prevHostStateRef = useRef<{ code: string; isHost: boolean } | null>(
    null
  );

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

  const isHost = useMemo(
    () => isSessionHostUid(session, authUid),
    [session, authUid]
  );

  const isPrimaryHost = Boolean(
    session && authUid && session.hostUid === authUid
  );
  const isCoHost = Boolean(
    session &&
      authUid &&
      session.hostUid !== authUid &&
      session.coHostUids?.includes(authUid)
  );
  const coHostCount = session?.coHostUids?.length ?? 0;
  const hasPendingTransfer = Boolean(session?.hostTransfer?.tokenHash);

  const cachedCoHostShareUrl = useMemo(() => {
    void tokenCacheTick;
    if (!session?.coHostTokenHash) return null;
    const cached = getCachedSessionHostTokens(session.code);
    if (
      !cached?.coHostToken ||
      cached.coHostTokenHash !== session.coHostTokenHash
    ) {
      return null;
    }
    return buildSessionShareUrl({
      baseUrl: getSessionBaseUrl(),
      code: session.code,
      mode: 'cohost',
      token: cached.coHostToken,
    });
  }, [session?.code, session?.coHostTokenHash, tokenCacheTick]);

  const hasUnrecoverableCoHostLink = Boolean(
    session?.coHostTokenHash && !cachedCoHostShareUrl
  );

  const cachedTransferShareUrl = useMemo(() => {
    void tokenCacheTick;
    if (
      !session?.hostTransfer ||
      !authUid ||
      session.hostTransfer.fromUid !== authUid
    ) {
      return null;
    }
    const cached = getCachedSessionHostTokens(session.code);
    if (
      !cached?.transferToken ||
      cached.transferTokenHash !== session.hostTransfer.tokenHash
    ) {
      return null;
    }
    return buildSessionShareUrl({
      baseUrl: getSessionBaseUrl(),
      code: session.code,
      mode: 'transfer',
      token: cached.transferToken,
    });
  }, [authUid, session?.code, session?.hostTransfer, tokenCacheTick]);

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
          setPendingInvite(null);
          claimingInviteKeyRef.current = null;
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
    if (!session || !activeCode || session.code !== activeCode || !authUid || !pendingInvite) {
      return;
    }

    const claimKey = `${session.code}:${pendingInvite.kind}:${pendingInvite.token}`;
    if (claimingInviteKeyRef.current === claimKey) {
      return;
    }
    claimingInviteKeyRef.current = claimKey;

    const cleanUrl = `${window.location.pathname}?code=${session.code}`;
    window.history.replaceState({}, '', cleanUrl);

    let active = true;
    const { kind, token } = pendingInvite;

    void (async () => {
      try {
        const result = await redeemHostInvite(session.code, kind, token);
        if (!active) return;

        switch (result.status) {
          case 'claimed_cohost':
            if (result.session.coHostTokenHash) {
              updateCachedSessionHostTokens(session.code, {
                coHostToken: token,
                coHostTokenHash: result.session.coHostTokenHash,
              });
              setTokenCacheTick((t) => t + 1);
            }
            setSession(result.session);
            setHostAccessNotice({
              tone: 'success',
              message: 'Co-host access enabled. You have full host controls.',
            });
            break;

          case 'claimed_transfer':
            updateCachedSessionHostTokens(session.code, {
              transferToken: undefined,
              transferTokenHash: undefined,
            });
            setTokenCacheTick((t) => t + 1);
            setSession(result.session);
            setHostAccessNotice({
              tone: 'success',
              message: 'Host controls passed to you.',
            });
            break;

          case 'already_host':
            if (kind === 'cohost' && result.session.coHostTokenHash) {
              const expectedHash = await hashSecretToken(token);
              if (!active) return;
              if (expectedHash === result.session.coHostTokenHash) {
                updateCachedSessionHostTokens(session.code, {
                  coHostToken: token,
                  coHostTokenHash: result.session.coHostTokenHash,
                });
                setTokenCacheTick((t) => t + 1);
              }
            }
            setHostAccessNotice({
              tone: 'info',
              message: 'You already have host access for this session.',
            });
            break;

          case 'invalid_or_expired':
            setHostAccessNotice({
              tone: 'warning',
              message:
                'This host invite link is invalid, expired, or has already been used.',
            });
            break;

          case 'not_found':
            break;
        }
      } catch {
        if (!active) return;
        setHostAccessNotice({
          tone: 'warning',
          message: 'Could not claim host invite. Verify Firestore permissions and try again.',
        });
      } finally {
        if (active) {
          setPendingInvite(null);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [activeCode, authUid, pendingInvite, session]);

  useEffect(() => {
    const prev = prevHostStateRef.current;
    if (
      prev &&
      session &&
      prev.code === session.code &&
      prev.isHost &&
      !isHost
    ) {
      setSessionHistory([]);
      setShowEndSessionModal(false);
      setPendingSessionRemoval(null);
      setRoundValidationError(null);
      setConfirmIncompleteRound(false);
      if (!session.settings.crowdScoring) {
        setPendingScoreOverride(null);
      }
      clearCachedSessionHostTokens(session.code);
      setTokenCacheTick((t) => t + 1);
      setHostAccessNotice({
        tone: 'info',
        message: 'Host controls were passed to another device. You are now viewing live.',
      });
    }
    prevHostStateRef.current = session ? { code: session.code, isHost } : null;
  }, [session, isHost]);

  useEffect(() => {
    if (!hostAccessNotice || hostAccessNotice.tone === 'warning') return;
    const timer = window.setTimeout(() => {
      setHostAccessNotice((curr) =>
        curr === hostAccessNotice ? null : curr
      );
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [hostAccessNotice]);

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
    setPendingInvite(null);
    setHostAccessNotice(null);
    claimingInviteKeyRef.current = null;
    prevHostStateRef.current = null;
    setActiveCode(cleaned);
  }, []);

  const resetActiveSession = useCallback(() => {
    setActiveCode('');
    setPendingInvite(null);
    setHostAccessNotice(null);
    claimingInviteKeyRef.current = null;
    prevHostStateRef.current = null;
    setSession(null);
    setSessionHistory([]);
    lastScoreEditRef.current = null;
    setError('');
    setShowEndSessionModal(false);
    setPendingScoreOverride(null);
    setPendingSessionRemoval(null);
  }, []);

  const dismissHostAccessNotice = useCallback(() => {
    setHostAccessNotice(null);
  }, []);

  const ensureCoHostShareUrl = useCallback(async (): Promise<string | null> => {
    if (!session || !isHost) return null;
    if (cachedCoHostShareUrl) return cachedCoHostShareUrl;
    if (session.coHostTokenHash) return null;

    const rawToken = generateSecretToken();
    const tokenHash = await hashSecretToken(rawToken);
    const updated = await setCoHostTokenHash(session.code, tokenHash);
    updateCachedSessionHostTokens(session.code, {
      coHostToken: rawToken,
      coHostTokenHash: tokenHash,
    });
    setTokenCacheTick((t) => t + 1);
    if (updated) setSession(updated);
    return buildSessionShareUrl({
      baseUrl: getSessionBaseUrl(),
      code: session.code,
      mode: 'cohost',
      token: rawToken,
    });
  }, [cachedCoHostShareUrl, isHost, session]);

  const rotateCoHostLink = useCallback(async (): Promise<string | null> => {
    if (!session || !isHost) return null;
    const rawToken = generateSecretToken();
    const tokenHash = await hashSecretToken(rawToken);
    const updated = await clearCoHostAccess(session.code, {
      newTokenHash: tokenHash,
    });
    updateCachedSessionHostTokens(session.code, {
      coHostToken: rawToken,
      coHostTokenHash: tokenHash,
    });
    setTokenCacheTick((t) => t + 1);
    if (updated) setSession(updated);
    return buildSessionShareUrl({
      baseUrl: getSessionBaseUrl(),
      code: session.code,
      mode: 'cohost',
      token: rawToken,
    });
  }, [isHost, session]);

  const revokeAllCoHosts = useCallback(async (): Promise<void> => {
    if (!session || !isHost) return;
    const preserveUid = !isPrimaryHost && authUid ? authUid : undefined;
    const updated = await clearCoHostAccess(session.code, {
      clearMembers: true,
      preserveUid,
    });
    updateCachedSessionHostTokens(session.code, {
      coHostToken: undefined,
      coHostTokenHash: undefined,
    });
    setTokenCacheTick((t) => t + 1);
    if (updated) setSession(updated);
  }, [authUid, isHost, isPrimaryHost, session]);

  const createTransferShareUrl = useCallback(async (): Promise<string | null> => {
    if (!session || !isHost) return null;
    if (cachedTransferShareUrl) return cachedTransferShareUrl;

    const rawToken = generateSecretToken();
    const tokenHash = await hashSecretToken(rawToken);
    const updated = await createHostTransfer(session.code, tokenHash);
    updateCachedSessionHostTokens(session.code, {
      transferToken: rawToken,
      transferTokenHash: tokenHash,
    });
    setTokenCacheTick((t) => t + 1);
    if (updated) setSession(updated);
    return buildSessionShareUrl({
      baseUrl: getSessionBaseUrl(),
      code: session.code,
      mode: 'transfer',
      token: rawToken,
    });
  }, [cachedTransferShareUrl, isHost, session]);

  const cancelHostTransfer = useCallback(async (): Promise<void> => {
    if (!session || !isHost) return;
    const updated = await clearHostTransfer(session.code);
    updateCachedSessionHostTokens(session.code, {
      transferToken: undefined,
      transferTokenHash: undefined,
    });
    setTokenCacheTick((t) => t + 1);
    if (updated) setSession(updated);
  }, [isHost, session]);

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
          rounds: applyMatchUpdateInRounds(
            live.rounds,
            entry.roundIndex,
            entry.matchId,
            () => entry.prevMatch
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

    await updateSessionTransaction(session.code, (live) => {
      const next = applyUndoEntry(live, entry);
      if (entry.kind === 'roster') {
        return { patch: { players: next.players } };
      }
      if (entry.kind === 'status') {
        return next.endedAt === undefined
          ? {
              patch: {
                status: next.status ?? 'active',
                ...(entry.prevRounds ? { rounds: next.rounds } : {}),
              },
              clearFields: ['endedAt'],
            }
          : {
              patch: {
                status: next.status ?? 'active',
                endedAt: next.endedAt,
                ...(entry.prevRounds ? { rounds: next.rounds } : {}),
              },
            };
      }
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
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed' || live.settings.scoring === nextScoring) {
        return null;
      }
      return {
        patch: {
          settings: {
            ...live.settings,
            scoring: nextScoring,
          },
          rounds: recomputeRoundsForScoring(
            live.rounds,
            live.settings.scoring,
            nextScoring
          ),
        },
      };
    });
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

    const applyScorePatch = (
      rounds: Round[],
      fallbackScoring: ScoringFormat
    ): Round[] =>
      applyMatchUpdateInRounds(rounds, roundIndex, matchId, (m) => {
        const nextA = team === 'A' ? num : m.scoreA;
        const nextB = team === 'B' ? num : m.scoreB;
        const effectiveScoring = getMatchScoringFormat(m, fallbackScoring);
        const validation = validateMatchScore(nextA, nextB, effectiveScoring);
        return {
          ...m,
          scoreA: nextA,
          scoreB: nextB,
          scoreOverridden: false,
          completed: validation.status === 'final',
        };
      });

    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setSession({
      ...session,
      rounds: applyScorePatch(session.rounds, session.settings.scoring),
    });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return {
        patch: {
          rounds: applyScorePatch(live.rounds, live.settings.scoring),
        },
      };
    });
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

    const applyOverridePatch = (rounds: Round[]): Round[] =>
      applyMatchUpdateInRounds(rounds, roundIndex, matchId, (m) => {
        if (m.scoreA === null || m.scoreB === null || m.scoreA === m.scoreB) {
          return m;
        }
        return {
          ...m,
          scoreOverridden: true,
          completed: true,
        };
      });

    setPendingScoreOverride(null);
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setSession({ ...session, rounds: applyOverridePatch(session.rounds) });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return {
        patch: {
          rounds: applyOverridePatch(live.rounds),
        },
      };
    });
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

    const clearOverridePatch = (
      rounds: Round[],
      fallbackScoring: ScoringFormat
    ): Round[] =>
      applyMatchUpdateInRounds(rounds, roundIndex, matchId, (m) => {
        const effectiveScoring = getMatchScoringFormat(m, fallbackScoring);
        const validation = validateMatchScore(m.scoreA, m.scoreB, effectiveScoring);
        return {
          ...m,
          scoreOverridden: false,
          completed: validation.status === 'final',
        };
      });

    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setSession({
      ...session,
      rounds: clearOverridePatch(session.rounds, session.settings.scoring),
    });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return {
        patch: {
          rounds: clearOverridePatch(live.rounds, live.settings.scoring),
        },
      };
    });
  };

  const handleGenerateNextRound = async (forceIncomplete = false) => {
    if (!session || !isHost || isSessionCompleted) return;

    const baseRoundCount = session.rounds.length;
    const latestRound = session.rounds[baseRoundCount - 1];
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
          }) before generating Round ${baseRoundCount + 1}.`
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
      prevRoundCount: baseRoundCount,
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
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed' || live.rounds.length !== baseRoundCount) {
        return null;
      }
      const generatedRound = generateNextRound(
        live.players,
        live.rounds,
        live.settings.courts,
        live.settings.mode,
        live.settings.partnerFormat || 'rotating',
        live.settings.courtLabels,
        live.settings.unratedFallbackDupr
      );
      return {
        patch: {
          rounds: [...live.rounds, generatedRound],
        },
      };
    });
  };

  const handleEndSession = async () => {
    if (!session || !isHost || isSessionCompleted) return;

    const trimmedRounds = trimUnplayedTrailingRounds(session.rounds);
    const didTrimRounds = trimmedRounds.length < session.rounds.length;
    const endedAt = Date.now();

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
      endedAt,
      rounds: trimmedRounds,
    };

    setSession(nextSession);
    setSelectedRoundIdx((curr) =>
      trimmedRounds.length > 0 ? Math.min(curr, trimmedRounds.length - 1) : 0
    );

    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      const liveTrimmed = trimUnplayedTrailingRounds(live.rounds);
      const liveDidTrim = liveTrimmed.length < live.rounds.length;
      return {
        patch: {
          status: 'completed',
          endedAt,
          ...(liveDidTrim ? { rounds: liveTrimmed } : {}),
        },
      };
    });
  };

  const handleTogglePlayerActive = async (player: Player) => {
    if (!session || !isHost || isSessionCompleted) return;
    pushSessionHistory({
      kind: 'roster',
      players: cloneValue(session.players),
    });

    const togglePlayers = (players: Player[], partnerFormat?: string): Player[] => {
      const isFixed = partnerFormat === 'fixed' || Boolean(player.teamId);
      const fixedTeam = isFixed
        ? findFixedTeamByPlayerId(players, player.id)
        : undefined;

      return fixedTeam
        ? toggleFixedTeamActive(players, fixedTeam.teamId)
        : players.map((p) =>
            p.id === player.id ? { ...p, active: !p.active } : p
          );
    };

    setSession({
      ...session,
      players: togglePlayers(session.players, session.settings.partnerFormat),
    });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return {
        patch: {
          players: togglePlayers(live.players, live.settings.partnerFormat),
        },
      };
    });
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

    const computeRemovalPatch = (
      players: Player[],
      rounds: Round[],
      settings: TournamentSession['settings']
    ) => {
      const fixedTeam =
        isFixedTeam && playerIds.length > 0
          ? findFixedTeamByPlayerId(players, playerIds[0])
          : undefined;

      const remainingPlayers = fixedTeam
        ? removeFixedTeamPlayers(players, fixedTeam.teamId)
        : players.filter((p) => !playerIds.includes(p.id));
      const updatedRounds = [...rounds];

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
            settings.courts,
            settings.mode,
            settings.partnerFormat || 'rotating',
            settings.courtLabels,
            settings.unratedFallbackDupr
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

      return { players: remainingPlayers, rounds: updatedRounds };
    };

    if (activeSessionMeId && playerIds.includes(activeSessionMeId)) {
      clearSessionMeTracking(session.code);
    }

    const optimisticPatch = computeRemovalPatch(
      session.players,
      session.rounds,
      session.settings
    );
    setPendingSessionRemoval(null);
    setSession({
      ...session,
      ...optimisticPatch,
    });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return {
        patch: computeRemovalPatch(live.players, live.rounds, live.settings),
      };
    });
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

      const addedTeam = createFixedTeamPlayers({
        p1Name: rawName,
        p2Name: rawPartnerName,
        dupr: validDupr,
        p1SavedId: sp1?.id,
        p2SavedId: sp2?.id,
      });

      setSession({
        ...session,
        players: [...session.players, ...addedTeam],
      });
      await updateSessionTransaction(session.code, (live) => {
        if (live.status === 'completed') return null;
        return {
          patch: { players: [...live.players, ...addedTeam] },
        };
      });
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
    setSession({
      ...session,
      players: [...session.players, newPlayer],
    });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return {
        patch: { players: [...live.players, newPlayer] },
      };
    });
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
    const patchPlayers = (players: Player[]): Player[] =>
      players.map((p) => {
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

    setSession({ ...session, players: patchPlayers(session.players) });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return { patch: { players: patchPlayers(live.players) } };
    });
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

    const patchTeamPlayers = (players: Player[]): Player[] => {
      const fixedTeam =
        findFixedTeamByPlayerId(players, p1Id) ??
        findFixedTeamByPlayerId(players, p2Id);

      return fixedTeam
        ? updateFixedTeamPlayers(players, fixedTeam.teamId, {
            p1Name: fixedTeam.p1.id === p1Id ? cleanP1 : cleanP2,
            p2Name: fixedTeam.p2.id === p2Id ? cleanP2 : cleanP1,
            dupr: validDupr,
          })
        : players.map((p) => {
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
    };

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

    setSession({ ...session, players: patchTeamPlayers(session.players) });
    await updateSessionTransaction(session.code, (live) => {
      if (live.status === 'completed') return null;
      return { patch: { players: patchTeamPlayers(live.players) } };
    });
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
    isPrimaryHost,
    isCoHost,
    coHostCount,
    hasPendingTransfer,
    cachedCoHostShareUrl,
    cachedTransferShareUrl,
    hasUnrecoverableCoHostLink,
    hostAccessNotice,
    dismissHostAccessNotice,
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
    ensureCoHostShareUrl,
    rotateCoHostLink,
    revokeAllCoHosts,
    createTransferShareUrl,
    cancelHostTransfer,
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