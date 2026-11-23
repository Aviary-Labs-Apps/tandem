import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Player, SavedPair, SavedPlayer, TournamentSession } from '../types';
import { calculateLeaderboard } from '../engine/matchmaker';
import { buildPodiumSummary } from '../utils/resultsCardCanvas';
import { getEffectiveMatchStatus } from '../utils/scoring';
import {
  applyBackupImport,
  buildBackupPayload,
  CareerStatKey,
  clearAllMySessionSummaries,
  getMySessionSummaries,
  getRecentSessions,
  getSavedHighlightedStats,
  getSavedMeProfile,
  getSavedPairs,
  getSavedPlayers,
  isSamePairNames,
  MeProfile,
  persistHighlightedStats,
  persistMeProfile,
  persistSavedPairs,
  persistSavedPlayers,
  RecentSession,
  removeMySessionSummary,
  removeRecentSessionFromStorage,
  saveMySessionSummary,
  saveRecentSession,
  SessionPersonalSummary,
  TandemBackupPayload,
} from '../utils/storage';
import { PendingMeRemovalAction } from '../components/modals/ConfirmationModals';
import { LifetimeStats } from '../components/landing/LifetimeStatsCard';

export function useLocalProfile() {
  const [recentSessions, setRecentSessions] =
    useState<RecentSession[]>(getRecentSessions);
  const [savedPlayers, setSavedPlayers] = useState<SavedPlayer[]>(getSavedPlayers);
  const [savedPairs, setSavedPairs] = useState<SavedPair[]>(getSavedPairs);
  const [mySummaries, setMySummaries] = useState<
    Record<string, SessionPersonalSummary>
  >(getMySessionSummaries);
  const [highlightedStats, setHighlightedStats] = useState<CareerStatKey[]>(
    getSavedHighlightedStats
  );
  const [sessionMeOverride, setSessionMeOverride] = useState<
    Record<string, string>
  >({});
  const [draftMePlayerId, setDraftMePlayerId] = useState<string | null>(null);
  const [meProfile, setMeProfile] = useState<MeProfile | null>(() => {
    const stored = getSavedMeProfile();
    if (stored) return stored;
    const savedMe = getSavedPlayers().find((sp) => sp.isMe);
    return savedMe
      ? { name: savedMe.name, dupr: savedMe.dupr, savedId: savedMe.id }
      : null;
  });

  const [pendingMeRemoval, setPendingMeRemoval] =
    useState<PendingMeRemovalAction | null>(null);
  const [showUnmarkMeModal, setShowUnmarkMeModal] = useState(false);
  const [pendingSwitchMe, setPendingSwitchMe] = useState<SavedPlayer | null>(null);

  const mySavedProfile = useMemo(
    () => savedPlayers.find((sp) => sp.isMe),
    [savedPlayers]
  );

  const resolvedMeProfile = useMemo<MeProfile | null>(() => {
    if (mySavedProfile) {
      return {
        name: mySavedProfile.name,
        dupr: mySavedProfile.dupr,
        savedId: mySavedProfile.id,
      };
    }
    return meProfile;
  }, [mySavedProfile, meProfile]);

  useEffect(() => {
    if (!resolvedMeProfile) {
      setShowUnmarkMeModal(false);
    }
  }, [resolvedMeProfile]);

  const updateMeProfile = useCallback((next: MeProfile | null) => {
    setMeProfile(next);
    persistMeProfile(next);
  }, []);

  const updateHighlightedStats = useCallback((next: CareerStatKey[]) => {
    const sanitized = next.slice(0, 3);
    setHighlightedStats(sanitized);
    persistHighlightedStats(sanitized);
  }, []);

  const purgeCareerStats = useCallback(() => {
    clearAllMySessionSummaries();
    setMySummaries({});
    setSessionMeOverride({});
  }, []);

  const exportBackupJson = useCallback(() => {
    const payload = buildBackupPayload({
      meProfile: resolvedMeProfile,
      savedPlayers,
      savedPairs,
      mySummaries,
      highlightedStats,
      recentSessions,
    });
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tandem-backup-${dateSlug}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [
    resolvedMeProfile,
    savedPlayers,
    savedPairs,
    mySummaries,
    highlightedStats,
    recentSessions,
  ]);

  const importBackupPayload = useCallback(
    (payload: TandemBackupPayload, mode: 'replace' | 'merge') => {
      const nextState = applyBackupImport(payload, mode, {
        meProfile: resolvedMeProfile,
        savedPlayers,
        savedPairs,
        mySummaries,
        highlightedStats,
        recentSessions,
      });

      setMeProfile(nextState.meProfile);
      setSavedPlayers(nextState.savedPlayers);
      setSavedPairs(nextState.savedPairs);
      setMySummaries(nextState.mySummaries);
      setHighlightedStats(nextState.highlightedStats);
      setRecentSessions(nextState.recentSessions);
      setSessionMeOverride({});
      setDraftMePlayerId(null);
    },
    [
      resolvedMeProfile,
      savedPlayers,
      savedPairs,
      mySummaries,
      highlightedStats,
      recentSessions,
    ]
  );

  const handleToggleSaveFixedPair = useCallback(
    (p1Name: string, p2Name: string, dupr?: number) => {
      const cleanP1 = p1Name.trim();
      const cleanP2 = p2Name.trim();
      if (!cleanP1 || !cleanP2) return;

      const existing = savedPairs.find((pair) =>
        isSamePairNames(pair.p1Name, pair.p2Name, cleanP1, cleanP2)
      );

      let next: SavedPair[];
      if (existing) {
        next = savedPairs.filter((pair) => pair.id !== existing.id);
      } else {
        const created: SavedPair = {
          id: `pair_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          p1Name: cleanP1,
          p2Name: cleanP2,
          dupr,
          updatedAt: Date.now(),
        };
        next = [created, ...savedPairs];
      }

      setSavedPairs(next);
      persistSavedPairs(next);
    },
    [savedPairs]
  );

  const handleUpdateSavedPairRecord = useCallback(
    (
      pairId: string,
      cleanP1: string,
      cleanP2: string,
      validDupr: number | undefined
    ) => {
      if (!cleanP1 || !cleanP2) return;
      const next = savedPairs.map((pair) =>
        pair.id === pairId
          ? {
              ...pair,
              p1Name: cleanP1,
              p2Name: cleanP2,
              dupr: validDupr,
              updatedAt: Date.now(),
            }
          : pair
      );
      setSavedPairs(next);
      persistSavedPairs(next);
    },
    [savedPairs]
  );

  const handleDeleteSavedPair = useCallback(
    (pairId: string) => {
      const next = savedPairs.filter((pair) => pair.id !== pairId);
      setSavedPairs(next);
      persistSavedPairs(next);
    },
    [savedPairs]
  );

  const recordRecentSession = useCallback((entry: RecentSession) => {
    saveRecentSession(entry);
    setRecentSessions(getRecentSessions());
  }, []);

  const deleteRecentSession = useCallback((code: string) => {
    const updated = removeRecentSessionFromStorage(code);
    setRecentSessions(updated);
  }, []);

  const findSavedMatch = useCallback(
    (player: Player): SavedPlayer | undefined => {
      return savedPlayers.find(
        (sp) =>
          (player.savedId && sp.id === player.savedId) ||
          sp.name.trim().toLowerCase() === player.name.trim().toLowerCase()
      );
    },
    [savedPlayers]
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
      if (resolvedMeProfile) {
        if (resolvedMeProfile.savedId) {
          const bySavedId = session.players.find(
            (p) => p.savedId === resolvedMeProfile.savedId
          );
          if (bySavedId) return bySavedId.id;
        }
        const byName = session.players.find(
          (p) =>
            p.name.trim().toLowerCase() ===
            resolvedMeProfile.name.trim().toLowerCase()
        );
        if (byName) return byName.id;
      }
      return undefined;
    },
    [sessionMeOverride, mySummaries, resolvedMeProfile]
  );

  const syncSessionMeStats = useCallback(
    (session: TournamentSession | null, activeSessionMeId?: string) => {
      if (!session || !activeSessionMeId) return;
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

      if (wins + losses > 0) {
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
            session.rounds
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

        saveMySessionSummary({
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
        });
        setMySummaries(getMySessionSummaries());
      }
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
    setMySummaries(getMySessionSummaries());
  }, []);

  const lifetimeMeStats = useMemo<LifetimeStats | null>(() => {
    if (!resolvedMeProfile) return null;
    const list = Object.values(mySummaries).sort(
      (a, b) =>
        (a.sessionCreatedAt ?? a.updatedAt) -
        (b.sessionCreatedAt ?? b.updatedAt)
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
  }, [mySummaries, resolvedMeProfile]);

  const handleUpdateMeProfile = (
    cleanName: string,
    validDupr: number | undefined,
    onUpdateDraftPlayers: (updater: (prev: Player[]) => Player[]) => void
  ) => {
    if (!resolvedMeProfile) return;
    const updatedProfile: MeProfile = {
      ...resolvedMeProfile,
      name: cleanName,
      dupr: validDupr,
    };
    updateMeProfile(updatedProfile);

    if (resolvedMeProfile.savedId || mySavedProfile) {
      const targetSavedId = resolvedMeProfile.savedId || mySavedProfile?.id;
      const nextSaved = savedPlayers.map((sp) =>
        sp.id === targetSavedId
          ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
          : sp
      );
      setSavedPlayers(nextSaved);
      persistSavedPlayers(nextSaved);
    }

    onUpdateDraftPlayers((prev) =>
      prev.map((dp) => {
        const isMatchedDraft =
          (draftMePlayerId && dp.id === draftMePlayerId) ||
          (resolvedMeProfile.savedId &&
            dp.savedId === resolvedMeProfile.savedId) ||
          dp.name.trim().toLowerCase() ===
            resolvedMeProfile.name.trim().toLowerCase();
        return isMatchedDraft ? { ...dp, name: cleanName, dupr: validDupr } : dp;
      })
    );
  };

  const handleUpdateSavedPlayerRecord = (
    savedId: string,
    cleanName: string,
    validDupr: number | undefined,
    onUpdateDraftPlayers: (updater: (prev: Player[]) => Player[]) => void
  ) => {
    const targetSp = savedPlayers.find((sp) => sp.id === savedId);
    const next = savedPlayers.map((sp) =>
      sp.id === savedId
        ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
        : sp
    );
    setSavedPlayers(next);
    persistSavedPlayers(next);

    if (targetSp?.isMe) {
      updateMeProfile({
        name: cleanName,
        dupr: validDupr,
        savedId: targetSp.id,
      });
    }

    onUpdateDraftPlayers((prev) =>
      prev.map((dp) =>
        dp.savedId === savedId ? { ...dp, name: cleanName, dupr: validDupr } : dp
      )
    );
  };

  const handleUnmarkMeToRoster = () => {
    if (!resolvedMeProfile) return;
    const targetSavedId = resolvedMeProfile.savedId || mySavedProfile?.id;
    const lowerName = resolvedMeProfile.name.trim().toLowerCase();

    const existingMatch = savedPlayers.find(
      (sp) =>
        (targetSavedId && sp.id === targetSavedId) ||
        sp.name.trim().toLowerCase() === lowerName
    );

    let nextSaved: SavedPlayer[];
    if (existingMatch) {
      nextSaved = savedPlayers.map((sp) =>
        sp.id === existingMatch.id
          ? { ...sp, isMe: false, updatedAt: Date.now() }
          : sp
      );
    } else {
      const newEntry: SavedPlayer = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: resolvedMeProfile.name.trim(),
        dupr: resolvedMeProfile.dupr,
        isMe: false,
        updatedAt: Date.now(),
      };
      nextSaved = [...savedPlayers, newEntry];
    }

    nextSaved.sort((a, b) => {
      if (a.isMe && !b.isMe) return -1;
      if (!a.isMe && b.isMe) return 1;
      return b.updatedAt - a.updatedAt;
    });

    setSavedPlayers(nextSaved);
    persistSavedPlayers(nextSaved);
    setDraftMePlayerId(null);
    updateMeProfile(null);
    purgeCareerStats();
    setShowUnmarkMeModal(false);
  };

  const handleRemoveMeCompletely = () => {
    if (!resolvedMeProfile) return;
    const targetSavedId = resolvedMeProfile.savedId || mySavedProfile?.id;
    const lowerName = resolvedMeProfile.name.trim().toLowerCase();

    const nextSaved = savedPlayers.filter(
      (sp) =>
        !(
          (targetSavedId && sp.id === targetSavedId) ||
          sp.name.trim().toLowerCase() === lowerName
        )
    );

    setSavedPlayers(nextSaved);
    persistSavedPlayers(nextSaved);
    setDraftMePlayerId(null);
    updateMeProfile(null);
    purgeCareerStats();
    setShowUnmarkMeModal(false);
  };

  const executeConfirmedMeRemoval = (
    action: PendingMeRemovalAction,
    draftPlayers: Player[],
    onUpdateDraftPlayers: (updater: (prev: Player[]) => Player[]) => void
  ) => {
    if (action.kind === 'delete_saved') {
      const next = savedPlayers.filter((sp) => sp.id !== action.savedId);
      setSavedPlayers(next);
      persistSavedPlayers(next);

      if (draftMePlayerId) {
        const matchedDraft = draftPlayers.find(
          (dp) => dp.savedId === action.savedId
        );
        if (matchedDraft && draftMePlayerId === matchedDraft.id) {
          setDraftMePlayerId(null);
        }
      }
      updateMeProfile(null);
      purgeCareerStats();
    } else if (action.kind === 'clear_me_profile') {
      updateMeProfile(null);
      setDraftMePlayerId(null);
      if (mySavedProfile) {
        const next = savedPlayers.map((sp) => ({ ...sp, isMe: false }));
        setSavedPlayers(next);
        persistSavedPlayers(next);
      }
      purgeCareerStats();
    } else if (action.kind === 'delete_draft_player') {
      if (draftMePlayerId === action.player.id) setDraftMePlayerId(null);
      onUpdateDraftPlayers((prev) =>
        prev.filter((item) => item.id !== action.player.id)
      );

      if (action.linkedSavedId) {
        const nextSaved = savedPlayers.map((sp) =>
          sp.id === action.linkedSavedId ? { ...sp, isMe: false } : sp
        );
        setSavedPlayers(nextSaved);
        persistSavedPlayers(nextSaved);
      }
      updateMeProfile(null);
      purgeCareerStats();
    } else if (action.kind === 'unmark_saved_me') {
      const next = savedPlayers.map((sp) =>
        sp.id === action.savedId ? { ...sp, isMe: false } : sp
      );
      setSavedPlayers(next);
      persistSavedPlayers(next);
      setDraftMePlayerId(null);
      updateMeProfile(null);
      purgeCareerStats();
    }

    setPendingMeRemoval(null);
  };

  const handleToggleManualSavePlayer = (
    player: Player,
    options?: { isDraft?: boolean; makeMe?: boolean },
    onUpdateDraftPlayers?: (updater: (prev: Player[]) => Player[]) => void
  ) => {
    const existing = findSavedMatch(player);

    if (existing && !options?.makeMe) {
      if (existing.isMe) {
        setPendingMeRemoval({
          kind: 'delete_saved',
          savedId: existing.id,
          playerName: existing.name,
        });
        return;
      }

      const next = savedPlayers.filter((sp) => sp.id !== existing.id);
      setSavedPlayers(next);
      persistSavedPlayers(next);

      if (options?.isDraft && onUpdateDraftPlayers) {
        onUpdateDraftPlayers((prev) =>
          prev.map((dp) =>
            dp.id === player.id ? { ...dp, savedId: undefined } : dp
          )
        );
      }
      return;
    }

    const isThisPlayerMe = Boolean(
      options?.makeMe || draftMePlayerId === player.id
    );
    let next = isThisPlayerMe
      ? savedPlayers.map((sp) => ({ ...sp, isMe: false }))
      : [...savedPlayers];

    let savedEntry: SavedPlayer;
    if (existing) {
      savedEntry = {
        ...existing,
        name: player.name.trim(),
        dupr: player.dupr !== undefined ? player.dupr : existing.dupr,
        isMe: isThisPlayerMe ? true : existing.isMe,
        updatedAt: Date.now(),
      };
      next = next.map((sp) => (sp.id === existing.id ? savedEntry : sp));
    } else {
      savedEntry = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: player.name.trim(),
        dupr: player.dupr,
        isMe: isThisPlayerMe,
        updatedAt: Date.now(),
      };
      next.push(savedEntry);
    }

    if (isThisPlayerMe) {
      setDraftMePlayerId(player.id);
      updateMeProfile({
        name: savedEntry.name,
        dupr: savedEntry.dupr,
        savedId: savedEntry.id,
      });
    }

    next.sort((a, b) => {
      if (a.isMe && !b.isMe) return -1;
      if (!a.isMe && b.isMe) return 1;
      return b.updatedAt - a.updatedAt;
    });

    setSavedPlayers(next);
    persistSavedPlayers(next);

    if (options?.isDraft && onUpdateDraftPlayers) {
      onUpdateDraftPlayers((prev) =>
        prev.map((dp) =>
          dp.id === player.id ? { ...dp, savedId: savedEntry.id } : dp
        )
      );
    }
  };

  const promoteSavedPlayerToMe = useCallback(
    (
      target: SavedPlayer,
      draftPlayers: Player[],
      previousMeToRoster: boolean
    ) => {
      const lowerTargetName = target.name.trim().toLowerCase();

      let nextSaved = savedPlayers
        .filter(
          (sp) =>
            sp.id !== target.id &&
            sp.name.trim().toLowerCase() !== lowerTargetName
        )
        .map((sp) => ({ ...sp, isMe: false }));

      if (previousMeToRoster && resolvedMeProfile) {
        const prevLower = resolvedMeProfile.name.trim().toLowerCase();
        const alreadyInRoster = nextSaved.some(
          (sp) => sp.name.trim().toLowerCase() === prevLower
        );
        if (!alreadyInRoster && prevLower !== lowerTargetName) {
          nextSaved.unshift({
            id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: resolvedMeProfile.name.trim(),
            dupr: resolvedMeProfile.dupr,
            isMe: false,
            updatedAt: Date.now(),
          });
        }
      }

      setSavedPlayers(nextSaved);
      persistSavedPlayers(nextSaved);

      const matchingDraft = draftPlayers.find(
        (dp) =>
          dp.savedId === target.id ||
          dp.name.trim().toLowerCase() === lowerTargetName
      );
      setDraftMePlayerId(matchingDraft ? matchingDraft.id : null);

      purgeCareerStats();
      updateMeProfile({
        name: target.name.trim(),
        dupr: target.dupr,
      });
    },
    [savedPlayers, resolvedMeProfile, purgeCareerStats, updateMeProfile]
  );

  const handleToggleSavedPlayerIsMe = (
    savedId: string,
    draftPlayers: Player[]
  ) => {
    const target = savedPlayers.find((sp) => sp.id === savedId);
    if (!target) return;

    if (resolvedMeProfile) {
      const isSamePerson =
        resolvedMeProfile.name.trim().toLowerCase() ===
        target.name.trim().toLowerCase();
      if (isSamePerson) {
        const cleaned = savedPlayers.filter((sp) => sp.id !== target.id);
        setSavedPlayers(cleaned);
        persistSavedPlayers(cleaned);
        return;
      }
      setPendingSwitchMe(target);
      return;
    }

    promoteSavedPlayerToMe(target, draftPlayers, false);
  };

  const handleConfirmSwitchMe = (
    mode: 'swap' | 'replace_delete',
    draftPlayers: Player[]
  ) => {
    if (!pendingSwitchMe) return;
    const target = pendingSwitchMe;
    setPendingSwitchMe(null);
    promoteSavedPlayerToMe(target, draftPlayers, mode === 'swap');
  };

  const handleToggleDraftPlayerMe = (p: Player) => {
    const linkedSaved = findSavedMatch(p);
    const isCurrentlyThisPlayerMe =
      draftMePlayerId === p.id ||
      Boolean(linkedSaved?.isMe && (!draftMePlayerId || draftMePlayerId === p.id));

    if (isCurrentlyThisPlayerMe) {
      setPendingMeRemoval({
        kind: 'clear_me_profile',
        playerName: p.name,
      });
      return;
    }

    setDraftMePlayerId(p.id);
    updateMeProfile({
      name: p.name.trim(),
      dupr: p.dupr,
      savedId: linkedSaved?.id,
    });

    if (savedPlayers.some((sp) => sp.isMe) || linkedSaved) {
      const next = savedPlayers.map((sp) => ({
        ...sp,
        isMe: linkedSaved ? sp.id === linkedSaved.id : false,
      }));
      setSavedPlayers(next);
      persistSavedPlayers(next);
    }
  };

  const handleDeleteSavedPlayer = (savedId: string) => {
    const target = savedPlayers.find((sp) => sp.id === savedId);
    if (!target) return;

    if (target.isMe) {
      setPendingMeRemoval({
        kind: 'delete_saved',
        savedId: target.id,
        playerName: target.name,
      });
      return;
    }

    const next = savedPlayers.filter((sp) => sp.id !== savedId);
    setSavedPlayers(next);
    persistSavedPlayers(next);
  };

  const handleClearMeProfile = (e: React.MouseEvent) => {
    e.stopPropagation();
    const labelName = resolvedMeProfile?.name || 'this player';
    setPendingMeRemoval({
      kind: 'clear_me_profile',
      playerName: labelName,
    });
  };

  const handleClaimSessionPlayerAsMe = (
    session: TournamentSession,
    player: Player,
    activeSessionMeId?: string
  ) => {
    const isCurrentlyMe = activeSessionMeId === player.id;
    if (isCurrentlyMe) {
      clearSessionMeTracking(session.code);
      return;
    }

    setSessionMeOverride((prev) => ({ ...prev, [session.code]: player.id }));
    const existingSaved = findSavedMatch(player);
    updateMeProfile({
      name: player.name.trim(),
      dupr: player.dupr,
      savedId: existingSaved?.id,
    });

    if (existingSaved) {
      const next = savedPlayers.map((sp) => ({
        ...sp,
        isMe: sp.id === existingSaved.id,
      }));
      setSavedPlayers(next);
      persistSavedPlayers(next);
    }
  };

  return {
    recentSessions,
    savedPlayers,
    setSavedPlayers,
    savedPairs,
    draftMePlayerId,
    setDraftMePlayerId,
    resolvedMeProfile,
    lifetimeMeStats,
    highlightedStats,
    updateHighlightedStats,
    exportBackupJson,
    importBackupPayload,
    handleToggleSaveFixedPair,
    handleUpdateSavedPairRecord,
    handleDeleteSavedPair,
    pendingMeRemoval,
    setPendingMeRemoval,
    showUnmarkMeModal,
    setShowUnmarkMeModal,
    setSessionMeOverride,
    updateMeProfile,
    recordRecentSession,
    deleteRecentSession,
    resolveSessionMeId,
    syncSessionMeStats,
    clearSessionMeTracking,
    handleUpdateMeProfile,
    handleUpdateSavedPlayerRecord,
    handleUnmarkMeToRoster,
    handleRemoveMeCompletely,
    executeConfirmedMeRemoval,
    handleToggleManualSavePlayer,
    handleToggleSavedPlayerIsMe,
    handleToggleDraftPlayerMe,
    handleDeleteSavedPlayer,
    handleClearMeProfile,
    handleClaimSessionPlayerAsMe,
    pendingSwitchMe,
    handleConfirmSwitchMe,
    setPendingSwitchMe,
  };
}