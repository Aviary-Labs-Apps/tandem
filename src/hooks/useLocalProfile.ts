import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Player,
  SavedMatchTemplate,
  SavedPair,
  SavedPlayer,
  SessionSettings,
  TournamentSession,
} from '../types';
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
  getSavedTemplates,
  isSamePairNames,
  MeProfile,
  normalizeSavedRosterWithMe,
  persistHighlightedStats,
  persistMeProfile,
  persistSavedPairs,
  persistSavedPlayers,
  persistSavedTemplates,
  RecentSession,
  removeMySessionSummary,
  removeRecentSessionFromStorage,
  saveMySessionSummary,
  saveRecentSession,
  SessionPersonalSummary,
  TandemBackupPayload,
} from '../utils/storage';
import {
  cloneSettingsForTemplate,
  sanitizePlayersForTemplate,
} from '../utils/templates';
import type { PendingMeRemovalAction } from '../components/modals/ConfirmationModals';
import type { LifetimeStats } from '../components/landing/LifetimeStatsCard';

function sortSavedRoster(list: SavedPlayer[]): SavedPlayer[] {
  return [...list].sort((a, b) => {
    if (a.isMe && !b.isMe) return -1;
    if (!a.isMe && b.isMe) return 1;
    return b.updatedAt - a.updatedAt;
  });
}

export interface UseLocalProfileOptions {
  draftPlayers: Player[];
  setDraftPlayers: React.Dispatch<React.SetStateAction<Player[]>>;
  draftMePlayerId: string | null;
  setDraftMePlayerId: (id: string | null) => void;
}

export function useLocalProfile({
  draftPlayers,
  setDraftPlayers,
  draftMePlayerId,
  setDraftMePlayerId,
}: UseLocalProfileOptions) {
  const [recentSessions, setRecentSessions] =
    useState<RecentSession[]>(getRecentSessions);
  const [savedPlayers, setSavedPlayers] = useState<SavedPlayer[]>(() => {
    const normalized = normalizeSavedRosterWithMe(
      getSavedPlayers(),
      getSavedMeProfile()
    );
    if (normalized.changed) {
      persistSavedPlayers(normalized.savedPlayers);
      persistMeProfile(normalized.meProfile);
    }
    return normalized.savedPlayers;
  });
  const [savedPairs, setSavedPairs] = useState<SavedPair[]>(getSavedPairs);
  const [savedTemplates, setSavedTemplates] =
    useState<SavedMatchTemplate[]>(getSavedTemplates);
  const [mySummaries, setMySummaries] = useState<
    Record<string, SessionPersonalSummary>
  >(getMySessionSummaries);
  const [highlightedStats, setHighlightedStats] = useState<CareerStatKey[]>(
    getSavedHighlightedStats
  );
  const [sessionMeOverride, setSessionMeOverride] = useState<
    Record<string, string>
  >({});

  const [pendingMeRemoval, setPendingMeRemoval] =
    useState<PendingMeRemovalAction | null>(null);
  const [showUnmarkMeModal, setShowUnmarkMeModal] = useState(false);
  const [pendingSwitchMe, setPendingSwitchMe] = useState<SavedPlayer | null>(null);

  const canonicalMePlayer = useMemo(
    () => savedPlayers.find((sp) => sp.isMe) ?? null,
    [savedPlayers]
  );

  const resolvedMeProfile = useMemo<MeProfile | null>(() => {
    if (!canonicalMePlayer) return null;
    return {
      name: canonicalMePlayer.name,
      dupr: canonicalMePlayer.dupr,
      savedId: canonicalMePlayer.id,
    };
  }, [canonicalMePlayer]);

  const commitSavedPlayers = useCallback((nextRaw: SavedPlayer[]) => {
    const sorted = sortSavedRoster(nextRaw);
    const canonicalMe = sorted.find((sp) => sp.isMe) ?? null;
    setSavedPlayers(sorted);
    persistSavedPlayers(sorted);
    persistMeProfile(
      canonicalMe
        ? {
            name: canonicalMe.name,
            dupr: canonicalMe.dupr,
            savedId: canonicalMe.id,
          }
        : null
    );
  }, []);

  useEffect(() => {
    if (!canonicalMePlayer) {
      setShowUnmarkMeModal(false);
    }
  }, [canonicalMePlayer]);

  const updateMeProfile = useCallback(
    (next: MeProfile | null) => {
      if (!next) {
        commitSavedPlayers(savedPlayers.map((sp) => ({ ...sp, isMe: false })));
        return;
      }

      const cleanName = next.name.trim();
      if (!cleanName) return;

      const targetMatch = savedPlayers.find(
        (sp) =>
          sp.isMe ||
          (next.savedId && sp.id === next.savedId) ||
          sp.name.trim().toLowerCase() === cleanName.toLowerCase()
      );

      if (targetMatch) {
        commitSavedPlayers(
          savedPlayers.map((sp) =>
            sp.id === targetMatch.id
              ? {
                  ...sp,
                  name: cleanName,
                  dupr: next.dupr,
                  isMe: true,
                  updatedAt: Date.now(),
                }
              : { ...sp, isMe: false }
          )
        );
      } else {
        const created: SavedPlayer = {
          id:
            next.savedId ||
            `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          dupr: next.dupr,
          isMe: true,
          updatedAt: Date.now(),
        };
        commitSavedPlayers([
          created,
          ...savedPlayers.map((sp) => ({ ...sp, isMe: false })),
        ]);
      }
    },
    [savedPlayers, commitSavedPlayers]
  );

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

  const handleSaveMatchTemplate = useCallback(
    (params: {
      name: string;
      settings: SessionSettings;
      players?: Player[];
    }): SavedMatchTemplate | null => {
      const cleanName = params.name.trim();
      if (!cleanName) return null;

      const now = Date.now();
      const clonedSettings = cloneSettingsForTemplate(params.settings);
      const sanitizedPlayers =
        params.players && params.players.length > 0
          ? sanitizePlayersForTemplate(
              params.players,
              clonedSettings.partnerFormat
            )
          : undefined;

      const existingIdx = savedTemplates.findIndex(
        (tpl) => tpl.name.trim().toLowerCase() === cleanName.toLowerCase()
      );

      let savedEntry: SavedMatchTemplate;
      let nextTemplates: SavedMatchTemplate[];

      if (existingIdx !== -1) {
        const prev = savedTemplates[existingIdx];
        savedEntry = {
          ...prev,
          name: cleanName,
          title: cleanName,
          settings: clonedSettings,
          players:
            sanitizedPlayers && sanitizedPlayers.length > 0
              ? sanitizedPlayers
              : undefined,
          updatedAt: now,
        };
        nextTemplates = [
          savedEntry,
          ...savedTemplates.filter((_, idx) => idx !== existingIdx),
        ];
      } else {
        savedEntry = {
          id: `tpl_${now}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          title: cleanName,
          settings: clonedSettings,
          players:
            sanitizedPlayers && sanitizedPlayers.length > 0
              ? sanitizedPlayers
              : undefined,
          createdAt: now,
          updatedAt: now,
        };
        nextTemplates = [savedEntry, ...savedTemplates];
      }

      setSavedTemplates(nextTemplates);
      persistSavedTemplates(nextTemplates);
      return savedEntry;
    },
    [savedTemplates]
  );

  const handleDeleteMatchTemplate = useCallback(
    (templateId: string) => {
      const next = savedTemplates.filter((tpl) => tpl.id !== templateId);
      setSavedTemplates(next);
      persistSavedTemplates(next);
    },
    [savedTemplates]
  );

  const exportBackupJson = useCallback(() => {
    const payload = buildBackupPayload({
      meProfile: resolvedMeProfile,
      savedPlayers,
      savedPairs,
      savedTemplates,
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
    savedTemplates,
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
        savedTemplates,
        mySummaries,
        highlightedStats,
        recentSessions,
      });

      setSavedPlayers(nextState.savedPlayers);
      setSavedPairs(nextState.savedPairs);
      setSavedTemplates(nextState.savedTemplates);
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
      savedTemplates,
      mySummaries,
      highlightedStats,
      recentSessions,
      setDraftMePlayerId,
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
        const p1Saved = savedPlayers.find(
          (sp) => sp.name.trim().toLowerCase() === cleanP1.toLowerCase()
        );
        const p2Saved = savedPlayers.find(
          (sp) => sp.name.trim().toLowerCase() === cleanP2.toLowerCase()
        );
        const created: SavedPair = {
          id: `pair_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          p1Name: cleanP1,
          p2Name: cleanP2,
          p1SavedId: p1Saved?.id,
          p2SavedId: p2Saved?.id,
          dupr,
          updatedAt: Date.now(),
        };
        next = [created, ...savedPairs];
      }

      setSavedPairs(next);
      persistSavedPairs(next);
    },
    [savedPairs, savedPlayers]
  );

  const handleUpdateSavedPairRecord = useCallback(
    (
      pairId: string,
      cleanP1: string,
      cleanP2: string,
      validDupr: number | undefined
    ) => {
      if (!cleanP1 || !cleanP2) return;
      const p1Saved = savedPlayers.find(
        (sp) => sp.name.trim().toLowerCase() === cleanP1.toLowerCase()
      );
      const p2Saved = savedPlayers.find(
        (sp) => sp.name.trim().toLowerCase() === cleanP2.toLowerCase()
      );
      const next = savedPairs.map((pair) =>
        pair.id === pairId
          ? {
              ...pair,
              p1Name: cleanP1,
              p2Name: cleanP2,
              p1SavedId: p1Saved?.id,
              p2SavedId: p2Saved?.id,
              dupr: validDupr,
              updatedAt: Date.now(),
            }
          : pair
      );
      setSavedPairs(next);
      persistSavedPairs(next);
    },
    [savedPairs, savedPlayers]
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
      if (canonicalMePlayer) {
        const bySavedId = session.players.find(
          (p) => p.savedId === canonicalMePlayer.id
        );
        if (bySavedId) return bySavedId.id;

        const byName = session.players.find(
          (p) =>
            p.name.trim().toLowerCase() ===
            canonicalMePlayer.name.trim().toLowerCase()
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
    if (!canonicalMePlayer) return null;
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
  }, [mySummaries, canonicalMePlayer]);

  const handleUpdateMeProfile = useCallback(
    (cleanName: string, validDupr?: number) => {
      if (!canonicalMePlayer) return;

      const nextSaved = savedPlayers.map((sp) =>
        sp.id === canonicalMePlayer.id
          ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
          : sp
      );
      commitSavedPlayers(nextSaved);

      setDraftPlayers((prev) =>
        prev.map((dp) => {
          const isMatchedDraft =
            (draftMePlayerId && dp.id === draftMePlayerId) ||
            dp.savedId === canonicalMePlayer.id ||
            dp.name.trim().toLowerCase() ===
              canonicalMePlayer.name.trim().toLowerCase();
          return isMatchedDraft
            ? {
                ...dp,
                name: cleanName,
                dupr: validDupr,
                savedId: canonicalMePlayer.id,
              }
            : dp;
        })
      );
    },
    [
      canonicalMePlayer,
      savedPlayers,
      commitSavedPlayers,
      setDraftPlayers,
      draftMePlayerId,
    ]
  );

  const handleUpdateSavedPlayerRecord = useCallback(
    (savedId: string, cleanName: string, validDupr?: number) => {
      const next = savedPlayers.map((sp) =>
        sp.id === savedId
          ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
          : sp
      );
      commitSavedPlayers(next);

      setDraftPlayers((prev) =>
        prev.map((dp) =>
          dp.savedId === savedId ? { ...dp, name: cleanName, dupr: validDupr } : dp
        )
      );
    },
    [savedPlayers, commitSavedPlayers, setDraftPlayers]
  );

  const handleUnmarkMeToRoster = useCallback(() => {
    if (!canonicalMePlayer) return;

    commitSavedPlayers(
      savedPlayers.map((sp) =>
        sp.id === canonicalMePlayer.id
          ? { ...sp, isMe: false, updatedAt: Date.now() }
          : sp
      )
    );
    setDraftMePlayerId(null);
    purgeCareerStats();
    setShowUnmarkMeModal(false);
  }, [
    canonicalMePlayer,
    savedPlayers,
    commitSavedPlayers,
    setDraftMePlayerId,
    purgeCareerStats,
  ]);

  const handleRemoveMeCompletely = useCallback(() => {
    if (!canonicalMePlayer) return;

    commitSavedPlayers(
      savedPlayers.filter((sp) => sp.id !== canonicalMePlayer.id)
    );
    setDraftMePlayerId(null);
    purgeCareerStats();
    setShowUnmarkMeModal(false);
  }, [
    canonicalMePlayer,
    savedPlayers,
    commitSavedPlayers,
    setDraftMePlayerId,
    purgeCareerStats,
  ]);

  const executeConfirmedMeRemoval = useCallback(
    (action: PendingMeRemovalAction) => {
      if (action.kind === 'delete_saved') {
        commitSavedPlayers(savedPlayers.filter((sp) => sp.id !== action.savedId));

        if (draftMePlayerId) {
          const matchedDraft = draftPlayers.find(
            (dp) => dp.savedId === action.savedId
          );
          if (matchedDraft && draftMePlayerId === matchedDraft.id) {
            setDraftMePlayerId(null);
          }
        }
        purgeCareerStats();
      } else if (action.kind === 'clear_me_profile') {
        setDraftMePlayerId(null);
        commitSavedPlayers(savedPlayers.map((sp) => ({ ...sp, isMe: false })));
        purgeCareerStats();
      } else if (action.kind === 'delete_draft_player') {
        if (draftMePlayerId === action.player.id) setDraftMePlayerId(null);
        setDraftPlayers((prev) =>
          prev.filter((item) => item.id !== action.player.id)
        );

        commitSavedPlayers(
          savedPlayers.map((sp) =>
            sp.isMe || (action.linkedSavedId && sp.id === action.linkedSavedId)
              ? { ...sp, isMe: false }
              : sp
          )
        );
        purgeCareerStats();
      } else if (action.kind === 'unmark_saved_me') {
        commitSavedPlayers(
          savedPlayers.map((sp) =>
            sp.id === action.savedId ? { ...sp, isMe: false } : sp
          )
        );
        setDraftMePlayerId(null);
        purgeCareerStats();
      }

      setPendingMeRemoval(null);
    },
    [
      savedPlayers,
      commitSavedPlayers,
      draftMePlayerId,
      draftPlayers,
      setDraftMePlayerId,
      setDraftPlayers,
      purgeCareerStats,
    ]
  );

  const handleToggleManualSavePlayer = useCallback(
    (player: Player, options?: { isDraft?: boolean; makeMe?: boolean }) => {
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

        commitSavedPlayers(savedPlayers.filter((sp) => sp.id !== existing.id));

        if (options?.isDraft) {
          setDraftPlayers((prev) =>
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
          id:
            player.savedId ||
            `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: player.name.trim(),
          dupr: player.dupr,
          isMe: isThisPlayerMe,
          updatedAt: Date.now(),
        };
        next.push(savedEntry);
      }

      if (isThisPlayerMe) {
        setDraftMePlayerId(player.id);
      }

      commitSavedPlayers(next);

      if (options?.isDraft) {
        setDraftPlayers((prev) =>
          prev.map((dp) =>
            dp.id === player.id ? { ...dp, savedId: savedEntry.id } : dp
          )
        );
      }
    },
    [
      findSavedMatch,
      savedPlayers,
      commitSavedPlayers,
      setDraftPlayers,
      draftMePlayerId,
      setDraftMePlayerId,
    ]
  );

  const promoteSavedPlayerToMe = useCallback(
    (target: SavedPlayer, previousMeToRoster: boolean) => {
      const lowerTargetName = target.name.trim().toLowerCase();

      const nextSaved = savedPlayers
        .filter((sp) => {
          if (sp.id === target.id) return true;
          if (sp.isMe && !previousMeToRoster) return false;
          return true;
        })
        .map((sp) =>
          sp.id === target.id
            ? { ...sp, isMe: true, updatedAt: Date.now() }
            : { ...sp, isMe: false }
        );

      commitSavedPlayers(nextSaved);

      const matchingDraft = draftPlayers.find(
        (dp) =>
          dp.savedId === target.id ||
          dp.name.trim().toLowerCase() === lowerTargetName
      );
      setDraftMePlayerId(matchingDraft ? matchingDraft.id : null);

      purgeCareerStats();
    },
    [
      savedPlayers,
      commitSavedPlayers,
      draftPlayers,
      setDraftMePlayerId,
      purgeCareerStats,
    ]
  );

  const handleToggleSavedPlayerIsMe = useCallback(
    (savedId: string) => {
      const target = savedPlayers.find((sp) => sp.id === savedId);
      if (!target) return;

      if (target.isMe) {
        setPendingMeRemoval({
          kind: 'unmark_saved_me',
          savedId: target.id,
          playerName: target.name,
        });
        return;
      }

      if (canonicalMePlayer) {
        setPendingSwitchMe(target);
        return;
      }

      promoteSavedPlayerToMe(target, false);
    },
    [savedPlayers, canonicalMePlayer, promoteSavedPlayerToMe]
  );

  const handleConfirmSwitchMe = useCallback(
    (mode: 'swap' | 'replace_delete') => {
      if (!pendingSwitchMe) return;
      const target = pendingSwitchMe;
      setPendingSwitchMe(null);
      promoteSavedPlayerToMe(target, mode === 'swap');
    },
    [pendingSwitchMe, promoteSavedPlayerToMe]
  );

  const handleToggleDraftPlayerMe = useCallback(
    (p: Player) => {
      const linkedSaved = findSavedMatch(p);
      const isCurrentlyThisPlayerMe =
        draftMePlayerId === p.id ||
        Boolean(
          linkedSaved?.isMe && (!draftMePlayerId || draftMePlayerId === p.id)
        );

      if (isCurrentlyThisPlayerMe) {
        setPendingMeRemoval({
          kind: 'clear_me_profile',
          playerName: p.name,
        });
        return;
      }

      let canonicalId: string;
      let nextSaved: SavedPlayer[];

      if (linkedSaved) {
        canonicalId = linkedSaved.id;
        nextSaved = savedPlayers.map((sp) =>
          sp.id === linkedSaved.id
            ? {
                ...sp,
                name: p.name.trim(),
                dupr: p.dupr !== undefined ? p.dupr : sp.dupr,
                isMe: true,
                updatedAt: Date.now(),
              }
            : { ...sp, isMe: false }
        );
      } else {
        canonicalId =
          p.savedId ||
          `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const created: SavedPlayer = {
          id: canonicalId,
          name: p.name.trim(),
          dupr: p.dupr,
          isMe: true,
          updatedAt: Date.now(),
        };
        nextSaved = [
          created,
          ...savedPlayers.map((sp) => ({ ...sp, isMe: false })),
        ];
      }

      commitSavedPlayers(nextSaved);
      setDraftMePlayerId(p.id);

      setDraftPlayers((prev) =>
        prev.map((dp) =>
          dp.id === p.id ? { ...dp, savedId: canonicalId } : dp
        )
      );
    },
    [
      findSavedMatch,
      draftMePlayerId,
      savedPlayers,
      commitSavedPlayers,
      setDraftMePlayerId,
      setDraftPlayers,
    ]
  );

  const handleDeleteSavedPlayer = useCallback(
    (savedId: string) => {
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

      commitSavedPlayers(savedPlayers.filter((sp) => sp.id !== savedId));
    },
    [savedPlayers, commitSavedPlayers]
  );

  const handleClearMeProfile = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const labelName = canonicalMePlayer?.name || 'this player';
      setPendingMeRemoval({
        kind: 'clear_me_profile',
        playerName: labelName,
      });
    },
    [canonicalMePlayer]
  );

  const handleClaimSessionPlayerAsMe = useCallback(
    (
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

      if (existingSaved) {
        commitSavedPlayers(
          savedPlayers.map((sp) =>
            sp.id === existingSaved.id
              ? {
                  ...sp,
                  name: player.name.trim(),
                  dupr: player.dupr !== undefined ? player.dupr : sp.dupr,
                  isMe: true,
                  updatedAt: Date.now(),
                }
              : { ...sp, isMe: false }
          )
        );
      } else {
        const created: SavedPlayer = {
          id:
            player.savedId ||
            `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: player.name.trim(),
          dupr: player.dupr,
          isMe: true,
          updatedAt: Date.now(),
        };
        commitSavedPlayers([
          created,
          ...savedPlayers.map((sp) => ({ ...sp, isMe: false })),
        ]);
      }
    },
    [
      clearSessionMeTracking,
      findSavedMatch,
      savedPlayers,
      commitSavedPlayers,
    ]
  );

  return {
    recentSessions,
    savedPlayers,
    setSavedPlayers: commitSavedPlayers,
    savedPairs,
    savedTemplates,
    handleSaveMatchTemplate,
    handleDeleteMatchTemplate,
    canonicalMePlayer,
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

export type LocalProfileState = ReturnType<typeof useLocalProfile>;