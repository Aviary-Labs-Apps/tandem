import { SessionView } from './components/session/SessionView';
import { SetupView } from './components/setup/SetupView';
import { LandingView } from './components/landing/LandingView';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PartnerFormat,
  Player,
  SavedPlayer,
  ScoringFormat,
  SessionSettings,
  TournamentSession,
} from './types';
import {
  createSession,
  getSavedHostToken,
  saveHostToken,
  subscribeToSession,
  syncSession,
} from './firebase';
import {
  calculateLeaderboard,
  generateInitialRounds,
  generateNextRound,
} from './engine/matchmaker';

import {
  DEFAULT_SETTINGS,
  DEFAULT_TITLE,
} from './constants/ui';
import {
  getEffectiveMatchStatus,
  getScoringRuleSpec,
  validateMatchScore,
} from './utils/scoring';
import {
  clearAllMySessionSummaries,
  DraftSetupSnapshot,
  getMySessionSummaries,
  getRecentSessions,
  getSavedDraftSetup,
  getSavedMeProfile,
  getSavedPlayers,
  MeProfile,
  parseCourtLabels,
  persistDraftSetup,
  persistMeProfile,
  persistSavedPlayers,
  RecentSession,
  removeMySessionSummary,
  removeRecentSessionFromStorage,
  saveMySessionSummary,
  saveRecentSession,
  SessionPersonalSummary,
} from './utils/storage';

import { ShareSessionModal } from './components/modals/ShareSessionModal';
import {
  PendingScoreOverride,
  ScoreOverrideModal,
} from './components/modals/ScoreOverrideModal';
import {
  MeRemovalModal,
  PendingMeRemovalAction,
  PendingSessionRemoval,
  SessionRemovalModal,
  UnmarkMeModal,
} from './components/modals/ConfirmationModals';

export default function App() {
  // Routing state via URL query (?code=XXXXXX)
  const initialCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('code')?.toUpperCase() || '';
  }, []);

  const [view, setView] = useState<'landing' | 'setup' | 'session'>(
    initialCode ? 'session' : 'landing'
  );
  const [activeCode, setActiveCode] = useState<string>(initialCode);
  const [session, setSession] = useState<TournamentSession | null>(null);
  const [loading, setLoading] = useState<boolean>(!!initialCode);
  const [error, setError] = useState<string>('');
  const [recentSessions, setRecentSessions] = useState<RecentSession[]>(getRecentSessions);

  // Local Saved Players & Personal Lifetime Stats
  const [savedPlayers, setSavedPlayers] = useState<SavedPlayer[]>(getSavedPlayers);
  const [mySummaries, setMySummaries] = useState<Record<string, SessionPersonalSummary>>(
    getMySessionSummaries
  );
  // Maps session.code -> player.id in that session claimed as "Me"
  const [sessionMeOverride, setSessionMeOverride] = useState<Record<string, string>>({});
  // Tracks draft player IDs marked as "Me" before a SavedPlayer entry exists
  const [draftMePlayerId, setDraftMePlayerId] = useState<string | null>(null);
  // Persisted "Me" identity (survives even if user marked "Me" during setup and hit back without bookmarking)
  const [meProfile, setMeProfile] = useState<MeProfile | null>(() => {
    const stored = getSavedMeProfile();
    if (stored) return stored;
    const savedMe = getSavedPlayers().find((sp) => sp.isMe);
    return savedMe ? { name: savedMe.name, dupr: savedMe.dupr, savedId: savedMe.id } : null;
  });

  // Confirmation modal state when deleting/removing a player marked as "Me"
  const [pendingMeRemoval, setPendingMeRemoval] = useState<PendingMeRemovalAction | null>(
    null
  );

  // Confirmation modal state for manual score override
  const [pendingScoreOverride, setPendingScoreOverride] =
    useState<PendingScoreOverride | null>(null);

  // Modal state for unmarking "Me" directly from the Career Stats card on the home screen
  const [showUnmarkMeModal, setShowUnmarkMeModal] = useState(false);

  // In-progress setup snapshot (preserved only when exiting setup via back arrow)
  const [savedDraftSetup, setSavedDraftSetup] = useState<DraftSetupSnapshot | null>(
    getSavedDraftSetup
  );

  const [settings, setSettings] = useState<SessionSettings>({ ...DEFAULT_SETTINGS });
  // Setup & Late-Player Form State
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [courtNumbersInput, setCourtNumbersInput] = useState('');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);

  // Active Tournament UI state
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number>(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sessionHistory, setSessionHistory] = useState<TournamentSession[]>([]);
  const [roundValidationError, setRoundValidationError] = useState<string | null>(null);
  const [confirmIncompleteRound, setConfirmIncompleteRound] = useState(false);
  const lastScoreEditRef = useRef<{
    matchId: string;
    team: 'A' | 'B';
    time: number;
  } | null>(null);
  const [pendingSessionRemoval, setPendingSessionRemoval] =
    useState<PendingSessionRemoval | null>(null);

  // Clear round-generation warnings when switching rounds
  useEffect(() => {
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
  }, [selectedRoundIdx, session?.code]);

  const mySavedProfile = useMemo(
    () => savedPlayers.find((sp) => sp.isMe),
    [savedPlayers]
  );

  // Unified active "Me" identity (preferring SavedPlayer marked isMe, falling back to persisted meProfile)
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

  const handleUpdateMeProfile = (cleanName: string, validDupr?: number) => {
    if (!resolvedMeProfile) return;
    const updatedProfile: MeProfile = {
      ...resolvedMeProfile,
      name: cleanName,
      dupr: validDupr,
    };
    setMeProfile(updatedProfile);
    persistMeProfile(updatedProfile);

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

    setDraftPlayers((prev) =>
      prev.map((dp) => {
        const isMatchedDraft =
          (draftMePlayerId && dp.id === draftMePlayerId) ||
          (resolvedMeProfile.savedId && dp.savedId === resolvedMeProfile.savedId) ||
          dp.name.trim().toLowerCase() === resolvedMeProfile.name.trim().toLowerCase();
        return isMatchedDraft ? { ...dp, name: cleanName, dupr: validDupr } : dp;
      })
    );
  };

  const handleUpdateSavedPlayerRecord = (
    savedId: string,
    cleanName: string,
    validDupr?: number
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
      updateMeProfile({ name: cleanName, dupr: validDupr, savedId: targetSp.id });
    }

    setDraftPlayers((prev) =>
      prev.map((dp) =>
        dp.savedId === savedId ? { ...dp, name: cleanName, dupr: validDupr } : dp
      )
    );
  };

  const updateMeProfile = (next: MeProfile | null) => {
    setMeProfile(next);
    persistMeProfile(next);
  };

  const purgeCareerStats = () => {
    clearAllMySessionSummaries();
    setMySummaries({});
    setSessionMeOverride({});
  };

  // Option 1 from Career Stats Unmark modal: Unmark as "Me" and keep/move player to saved roster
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
        sp.id === existingMatch.id ? { ...sp, isMe: false, updatedAt: Date.now() } : sp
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

  // Option 2 from Career Stats Unmark modal: Unmark as "Me" and remove player completely
  const handleRemoveMeCompletely = () => {
    if (!resolvedMeProfile) return;
    const targetSavedId = resolvedMeProfile.savedId || mySavedProfile?.id;
    const lowerName = resolvedMeProfile.name.trim().toLowerCase();

    const matchedSaved = savedPlayers.find(
      (sp) =>
        (targetSavedId && sp.id === targetSavedId) ||
        sp.name.trim().toLowerCase() === lowerName
    );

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

  const executeConfirmedMeRemoval = (action: PendingMeRemovalAction) => {
    if (action.kind === 'delete_saved') {
      const next = savedPlayers.filter((sp) => sp.id !== action.savedId);
      setSavedPlayers(next);
      persistSavedPlayers(next);

      if (draftMePlayerId) {
        const matchedDraft = draftPlayers.find((dp) => dp.savedId === action.savedId);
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
      setDraftPlayers((prev) => prev.filter((item) => item.id !== action.player.id));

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

const resetSetupFormState = () => {
    setTitle(DEFAULT_TITLE);
    setCourtNumbersInput('');
    setDraftPlayers([]);
    setSettings({ ...DEFAULT_SETTINGS });
    setDraftMePlayerId(null);
  };

  // Start a brand-new round robin setup (discards any previous in-progress draft)
  const handleStartFreshSetup = () => {
    setError('');
    resetSetupFormState();
    setSavedDraftSetup(null);
    persistDraftSetup(null);
    setView('setup');
  };

  // Resume the previously paused round robin setup
  const handleResumeSavedDraft = () => {
    if (!savedDraftSetup) return;
    setError('');
    setTitle(savedDraftSetup.title);
    setCourtNumbersInput(savedDraftSetup.courtNumbersInput);
    setDraftPlayers(savedDraftSetup.draftPlayers);
    setSettings({ ...savedDraftSetup.settings });
    setDraftMePlayerId(savedDraftSetup.draftMePlayerId);
    setView('setup');
  };

  // Exit setup via back arrow: snapshot in-progress setup if user customized anything
  const handleExitSetupToLanding = () => {
    const hasCustomizations =
      draftPlayers.length > 0 ||
      title.trim() !== DEFAULT_TITLE ||
      courtNumbersInput.trim() !== '' ||
      settings.courts !== DEFAULT_SETTINGS.courts ||
      settings.partnerFormat !== DEFAULT_SETTINGS.partnerFormat ||
      settings.mode !== DEFAULT_SETTINGS.mode ||
      settings.scoring !== DEFAULT_SETTINGS.scoring ||
      settings.roundMode !== DEFAULT_SETTINGS.roundMode ||
      settings.targetRounds !== DEFAULT_SETTINGS.targetRounds ||
      settings.crowdScoring !== DEFAULT_SETTINGS.crowdScoring;

    if (hasCustomizations) {
      const snapshot: DraftSetupSnapshot = {
        title: title.trim() || DEFAULT_TITLE,
        courtNumbersInput,
        draftPlayers,
        settings: { ...settings },
        draftMePlayerId,
        updatedAt: Date.now(),
      };
      setSavedDraftSetup(snapshot);
      persistDraftSetup(snapshot);
    }

    resetSetupFormState();
    setError('');
    setView('landing');
  };

  // Find a matching SavedPlayer for any Player object
  const findSavedMatch = (player: Player): SavedPlayer | undefined => {
    return savedPlayers.find(
      (sp) =>
        (player.savedId && sp.id === player.savedId) ||
        sp.name.trim().toLowerCase() === player.name.trim().toLowerCase()
    );
  };

  // Explicitly toggle saving or removing a player in Saved Regulars
  const handleToggleManualSavePlayer = (
    player: Player,
    options?: { isDraft?: boolean; makeMe?: boolean }
  ) => {
    const existing = findSavedMatch(player);

    // If already saved and not explicitly setting as Me, toggle off (remove from Saved Regulars)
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

      if (options?.isDraft) {
        setDraftPlayers((prev) =>
          prev.map((dp) => (dp.id === player.id ? { ...dp, savedId: undefined } : dp))
        );
      }
      return;
    }

    // Save to Saved Regulars (or update if already present) without removing any other players
    const isThisPlayerMe = Boolean(options?.makeMe || draftMePlayerId === player.id);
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

    if (options?.isDraft) {
      setDraftPlayers((prev) =>
        prev.map((dp) => (dp.id === player.id ? { ...dp, savedId: savedEntry.id } : dp))
      );
    }
  };

  const handleToggleSavedPlayerIsMe = (savedId: string) => {
    const target = savedPlayers.find((sp) => sp.id === savedId);
    if (!target) return;
    const willBeMe = !target.isMe;

    if (!willBeMe && target.isMe) {
      setPendingMeRemoval({
        kind: 'unmark_saved_me',
        savedId: target.id,
        playerName: target.name,
      });
      return;
    }

    const next = savedPlayers.map((sp) => ({
      ...sp,
      isMe: sp.id === savedId ? willBeMe : false,
    }));
    next.sort((a, b) => {
      if (a.isMe && !b.isMe) return -1;
      if (!a.isMe && b.isMe) return 1;
      return b.updatedAt - a.updatedAt;
    });
    setSavedPlayers(next);
    persistSavedPlayers(next);

    const matchingDraft = draftPlayers.find(
      (dp) =>
        dp.savedId === target.id ||
        dp.name.trim().toLowerCase() === target.name.trim().toLowerCase()
    );
    setDraftMePlayerId(matchingDraft ? matchingDraft.id : null);
    updateMeProfile({ name: target.name, dupr: target.dupr, savedId: target.id });
  };

  // Toggle "Me" on a draft player in Setup:
  // Replaces any previous "Me" designation cleanly while keeping all draft players intact in the roster.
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

    // Assign "Me" to this player and clear `isMe` on any previously marked SavedPlayer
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

  const handleClearMeProfile = (e: React.MouseEvent) => {
    e.stopPropagation();
    const labelName = resolvedMeProfile?.name || 'this player';
    setPendingMeRemoval({
      kind: 'clear_me_profile',
      playerName: labelName,
    });
  };

  // Check if current browser is Host
  const isHost = useMemo(() => {
    if (!session) return false;
    const saved = getSavedHostToken(session.code);
    const urlHost = new URLSearchParams(window.location.search).get('host');
    if (urlHost && urlHost === session.hostToken) {
      saveHostToken(session.code, urlHost);
      return true;
    }
    return saved === session.hostToken;
  }, [session]);

  const canEditScores = isHost || Boolean(session?.settings.crowdScoring);

  // Identify which player ID in the active session represents "Me"
  const activeSessionMeId = useMemo(() => {
    if (!session) return undefined;
    if (sessionMeOverride[session.code]) return sessionMeOverride[session.code];
    if (mySummaries[session.code]?.playerId) {
      const exists = session.players.some((p) => p.id === mySummaries[session.code].playerId);
      if (exists) return mySummaries[session.code].playerId;
    }
    if (resolvedMeProfile) {
      if (resolvedMeProfile.savedId) {
        const bySavedId = session.players.find((p) => p.savedId === resolvedMeProfile.savedId);
        if (bySavedId) return bySavedId.id;
      }
      const byName = session.players.find(
        (p) => p.name.trim().toLowerCase() === resolvedMeProfile.name.trim().toLowerCase()
      );
      if (byName) return byName.id;
    }
    return undefined;
  }, [session, sessionMeOverride, mySummaries, resolvedMeProfile]);

  // Sync "Me" match stats into localStorage whenever active session scores update
  useEffect(() => {
    if (!session || !activeSessionMeId) return;
    let wins = 0;
    let losses = 0;
    let pointsFor = 0;
    let pointsAgainst = 0;

    for (const r of session.rounds) {
      for (const m of r.matches) {
        if (m.scoreA === null || m.scoreB === null || m.scoreA === m.scoreB) continue;
        const onA = m.teamA.includes(activeSessionMeId);
        const onB = m.teamB.includes(activeSessionMeId);
        if (!onA && !onB) continue;

        const myScore = onA ? m.scoreA : m.scoreB;
        const oppScore = onA ? m.scoreB : m.scoreA;
        pointsFor += myScore;
        pointsAgainst += oppScore;
        if (myScore > oppScore) wins++;
        else losses++;
      }
    }

    if (wins + losses > 0) {
      saveMySessionSummary({
        code: session.code,
        title: session.title,
        playerId: activeSessionMeId,
        wins,
        losses,
        pointsFor,
        pointsAgainst,
        updatedAt: Date.now(),
      });
      setMySummaries(getMySessionSummaries());
    }
  }, [session, activeSessionMeId]);

  // Claim or unclaim a player in an active session as "Me" (without auto-adding to Saved Regulars)
  const handleClaimSessionPlayerAsMe = (player: Player) => {
    if (!session) return;
    const isCurrentlyMe = activeSessionMeId === player.id;
    if (isCurrentlyMe) {
      setSessionMeOverride((prev) => {
        const next = { ...prev };
        delete next[session.code];
        return next;
      });
      removeMySessionSummary(session.code);
      setMySummaries(getMySessionSummaries());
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

const handleUpdateActiveRotating = async (
    playerId: string,
    cleanName: string,
    validDupr?: number
  ) => {
    if (!session || !isHost) return;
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
      updateMeProfile({ name: cleanName, dupr: validDupr, savedId: target?.savedId });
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
    if (!session || !isHost) return;
    const p1Orig = session.players.find((p) => p.id === p1Id);
    const p2Orig = session.players.find((p) => p.id === p2Id);

    const updatedPlayers = session.players.map((p) => {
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

  // Subscribe to live Firestore session
  useEffect(() => {
    if (!activeCode) return;
    setLoading(true);
    setError('');

    const unsub = subscribeToSession(
      activeCode,
      (data) => {
        setLoading(false);
        if (!data) {
          setError(`Room "${activeCode}" was not found or has expired.`);
          setSession(null);
          setView('landing');
          return;
        }
        setSession(data);
        setView('session');
        const hostMatch = getSavedHostToken(data.code) === data.hostToken;
        saveRecentSession({
          code: data.code,
          title: data.title,
          isHost: hostMatch,
          timestamp: Date.now(),
        });
        setRecentSessions(getRecentSessions());
        setSelectedRoundIdx((prev) =>
          data.rounds.length > 0 ? Math.min(prev, data.rounds.length - 1) : 0
        );
      },
      (err) => {
        setLoading(false);
        setError(err.message);
        setView('landing');
      }
    );

    return () => unsub();
  }, [activeCode]);

  // Keep selected round synced when new round is added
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

  const handleReturnHome = () => {
    window.history.pushState({}, '', window.location.pathname);
    setActiveCode('');
    setSession(null);
    setSessionHistory([]);
    lastScoreEditRef.current = null;
    setError('');
    setPendingScoreOverride(null);
    setView('landing');
  };

  const handlePartnerFormatChange = (nextFormat: PartnerFormat) => {
    setDraftPlayers([]);
    setDraftMePlayerId(null);
    setSettings((s) => ({
      ...s,
      partnerFormat: nextFormat,
      mode:
        nextFormat === 'fixed' &&
        (s.mode === 'balanced_dupr' || s.mode === 'tiered_dupr')
          ? 'social_mix'
          : s.mode,
    }));
  };

  // Create session & generate initial round(s)
  const handleStartRoundRobin = async () => {
    if (draftPlayers.length < 4) {
      setError(
        settings.partnerFormat === 'fixed'
          ? 'Add at least 2 fixed teams (4 players) to start.'
          : 'Add at least 4 players to start a doubles round robin.'
      );
      return;
    }
    setLoading(true);
    setError('');
    try {
      const labels = parseCourtLabels(courtNumbersInput, settings.courts);
      const finalSettings: SessionSettings = {
        ...settings,
        courtLabels: labels,
      };

      const initialRounds = generateInitialRounds(
        draftPlayers,
        finalSettings.courts,
        finalSettings.mode,
        finalSettings.roundMode,
        finalSettings.targetRounds,
        finalSettings.partnerFormat,
        labels
      );

      const created = await createSession({
        title: title.trim() || 'Tandem Round Robin',
        settings: finalSettings,
        players: draftPlayers,
        rounds: initialRounds,
      });

      // Clear any saved in-progress draft since the session is now live
      setSavedDraftSetup(null);
      persistDraftSetup(null);

      // Carry "Me" override into the live session if marked
      if (draftMePlayerId) {
        setSessionMeOverride((prev) => ({ ...prev, [created.code]: draftMePlayerId }));
      } else if (resolvedMeProfile) {
        const matched = created.players.find(
          (p) =>
            (resolvedMeProfile.savedId && p.savedId === resolvedMeProfile.savedId) ||
            p.name.trim().toLowerCase() === resolvedMeProfile.name.trim().toLowerCase()
        );
        if (matched) {
          setSessionMeOverride((prev) => ({ ...prev, [created.code]: matched.id }));
        }
      }

      resetSetupFormState();

      const newUrl = `${window.location.pathname}?code=${created.code}`;
      window.history.pushState({}, '', newUrl);
      setActiveCode(created.code);
      setSession(created);
      setSelectedRoundIdx(0);
      setView('session');
    } catch (err: any) {
      setError(err.message || 'Failed to start round robin. Check Firebase config.');
    } finally {
      setLoading(false);
    }
  };

  const pushSessionHistory = (snapshot: TournamentSession) => {
    const cloned: TournamentSession = JSON.parse(JSON.stringify(snapshot));
    setSessionHistory((prev) => [...prev.slice(-14), cloned]);
  };

  const handleUndoSessionAction = async () => {
    if (!isHost || sessionHistory.length === 0) return;
    const previous = sessionHistory[sessionHistory.length - 1];
    setSessionHistory((prev) => prev.slice(0, -1));
    lastScoreEditRef.current = null;
    setRoundValidationError(null);
    setConfirmIncompleteRound(false);
    setPendingScoreOverride(null);
    setSession(previous);
    setSelectedRoundIdx((curr) =>
      previous.rounds.length > 0 ? Math.min(curr, previous.rounds.length - 1) : 0
    );
    await syncSession(previous);
  };

  const handleRequestRemoveSessionEntry = (player: Player) => {
    if (!session || !isHost) return;
    const isFixed = session.settings.partnerFormat === 'fixed';
    const targetMembers =
      isFixed && player.teamId
        ? session.players.filter((p) => p.teamId === player.teamId)
        : [player];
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
      isFixedTeam: Boolean(isFixed && player.teamId),
    });
  };

  const handleConfirmRemoveSessionEntry = async () => {
    if (!session || !isHost || !pendingSessionRemoval) return;
    const { playerIds } = pendingSessionRemoval;

    pushSessionHistory(session);

    const remainingPlayers = session.players.filter((p) => !playerIds.includes(p.id));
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

      if (!hasAnyScoresInRound && remainingPlayers.filter((p) => p.active).length >= 4) {
        const regenerated = generateNextRound(
          remainingPlayers,
          updatedRounds.slice(0, i),
          session.settings.courts,
          session.settings.mode,
          session.settings.partnerFormat || 'rotating',
          session.settings.courtLabels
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
      setSessionMeOverride((prev) => {
        const next = { ...prev };
        delete next[session.code];
        return next;
      });
      removeMySessionSummary(session.code);
      setMySummaries(getMySessionSummaries());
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

  // Update scoring rule mid-session (Host only) and re-evaluate match completion flags
  const handleUpdateSessionScoring = async (nextScoring: ScoringFormat) => {
    if (!session || !isHost) return;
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

  // Update score in active session with rule enforcement (resets any stale override on score edit)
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
      if (!last || last.matchId !== matchId || last.team !== team || now - last.time > 2000) {
        pushSessionHistory(session);
      }
      lastScoreEditRef.current = { matchId: matchId, team, time: now };
    }

    const num = value === '' ? null : Math.max(0, Math.min(99, parseInt(value, 10) || 0));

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
    await syncSession(nextSession);
  };

  // Confirm manual override of score enforcement for a match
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
          if (m.scoreA === null || m.scoreB === null || m.scoreA === m.scoreB) return m;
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
    await syncSession(nextSession);
  };

  // Clear an active manual score override so normal rule enforcement resumes
  const handleClearScoreOverride = async (roundIndex: number, matchId: string) => {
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
    await syncSession(nextSession);
  };

  // Generate next round with scoring rule enforcement guardrails
  const handleGenerateNextRound = async (forceIncomplete = false) => {
    if (!session || !isHost) return;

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
          `Fix or override the score on ${invalidCourts.join(', ')} (${ruleSpec.shortLabel}) before generating Round ${session.rounds.length + 1}.`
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
      session.settings.courtLabels
    );
    const nextSession = {
      ...session,
      rounds: [...session.rounds, nextRound],
    };
    setSession(nextSession);
    setSelectedRoundIdx(nextSession.rounds.length - 1);
    await syncSession(nextSession);
  };

  // Toggle player (or fixed team) active/resting mid-session
  const handleTogglePlayerActive = async (player: Player) => {
    if (!session || !isHost) return;
    const nextState = !player.active;
    const updatedPlayers = session.players.map((p) => {
      if (player.teamId && p.teamId === player.teamId) {
        return { ...p, active: nextState };
      }
      return p.id === player.id ? { ...p, active: nextState } : p;
    });
    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession);
  };

const handleAddLatePlayer = async (
    rawName: string,
    rawPartnerName: string,
    validDupr?: number
  ) => {
    if (!session || !isHost || !rawName) return;

    if (session.settings.partnerFormat === 'fixed') {
      if (!rawPartnerName) return;
      const sp1 = savedPlayers.find(
        (s) => s.name.toLowerCase() === rawName.toLowerCase()
      );
      const sp2 = savedPlayers.find(
        (s) => s.name.toLowerCase() === rawPartnerName.toLowerCase()
      );

      const teamId = `team_${Date.now()}`;
      const p1: Player = {
        id: `p_${Date.now()}_a`,
        name: rawName,
        dupr: validDupr,
        active: true,
        teamId,
        savedId: sp1?.id,
      };
      const p2: Player = {
        id: `p_${Date.now()}_b`,
        name: rawPartnerName,
        dupr: validDupr,
        active: true,
        teamId,
        savedId: sp2?.id,
      };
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

  // Join existing session via code
  const openSessionByCode = (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) return;
    const newUrl = `${window.location.pathname}?code=${cleaned}`;
    window.history.pushState({}, '', newUrl);
    setActiveCode(cleaned);
    setView('session');
  };

  const leaderboard = useMemo(() => {
    if (!session) return [];
    return calculateLeaderboard(session.players, session.rounds);
  }, [session]);

  const playerLookup = useMemo(() => {
    const map: Record<string, Player> = {};
    session?.players.forEach((p) => (map[p.id] = p));
    return map;
  }, [session]);

  // Aggregate lifetime stats for "Me" across all stored sessions
  const lifetimeMeStats = useMemo(() => {
    if (!resolvedMeProfile) return null;
    const list = Object.values(mySummaries);
    if (list.length === 0) return null;
    const wins = list.reduce((acc, s) => acc + s.wins, 0);
    const losses = list.reduce((acc, s) => acc + s.losses, 0);
    const pointsFor = list.reduce((acc, s) => acc + s.pointsFor, 0);
    const pointsAgainst = list.reduce((acc, s) => acc + s.pointsAgainst, 0);
    const games = wins + losses;
    if (games === 0) return null;
    return {
      wins,
      losses,
      games,
      winPct: Math.round((wins / games) * 100),
      pointDiff: pointsFor - pointsAgainst,
      sessionsCount: list.length,
    };
  }, [mySummaries, resolvedMeProfile]);

  const shareUrl = session
    ? `${window.location.origin}${window.location.pathname}?code=${session.code}`
    : '';

  // ============================================================================
  // VIEW 1: ACTIVE TOURNAMENT DASHBOARD (COURTS / STANDINGS / PLAYERS)
  // ============================================================================
  if (view === 'session' && session) {
    const activeRuleSpec = getScoringRuleSpec(session.settings.scoring);

    return (
      <>
        <MeRemovalModal
          pendingRemoval={pendingMeRemoval}
          onClose={() => setPendingMeRemoval(null)}
          onConfirm={executeConfirmedMeRemoval}
        />

        <ScoreOverrideModal
          pendingOverride={pendingScoreOverride}
          ruleShortLabel={activeRuleSpec.shortLabel}
          onClose={() => setPendingScoreOverride(null)}
          onConfirm={handleConfirmScoreOverride}
        />

        <SessionRemovalModal
          pendingRemoval={pendingSessionRemoval}
          onClose={() => setPendingSessionRemoval(null)}
          onMarkResting={() => {
            if (!pendingSessionRemoval) return;
            const target = session.players.find((p) =>
              pendingSessionRemoval.playerIds.includes(p.id)
            );
            setPendingSessionRemoval(null);
            if (target && target.active) {
              handleTogglePlayerActive(target);
            }
          }}
          onConfirmRemove={handleConfirmRemoveSessionEntry}
        />

        <ShareSessionModal
          isOpen={showShareModal}
          sessionCode={session.code}
          shareUrl={shareUrl}
          onClose={() => setShowShareModal(false)}
        />

        <SessionView
          session={session}
          isHost={isHost}
          canEditScores={canEditScores}
          activeSessionMeId={activeSessionMeId}
          savedPlayers={savedPlayers}
          leaderboard={leaderboard}
          playerLookup={playerLookup}
          selectedRoundIdx={selectedRoundIdx}
          onSelectRoundIdx={setSelectedRoundIdx}
          canUndo={sessionHistory.length > 0}
          onUndo={handleUndoSessionAction}
          roundValidationError={roundValidationError}
          confirmIncompleteRound={confirmIncompleteRound}
          onSetConfirmIncompleteRound={setConfirmIncompleteRound}
          onReturnHome={handleReturnHome}
          onOpenShareModal={() => setShowShareModal(true)}
          onUpdateScoring={handleUpdateSessionScoring}
          onScoreChange={handleScoreChange}
          onRequestScoreOverride={setPendingScoreOverride}
          onClearScoreOverride={handleClearScoreOverride}
          onGenerateNextRound={handleGenerateNextRound}
          onAddLatePlayer={handleAddLatePlayer}
          onUpdateActiveRotating={handleUpdateActiveRotating}
          onUpdateActiveFixedTeam={handleUpdateActiveFixedTeam}
          onToggleManualSavePlayer={handleToggleManualSavePlayer}
          onClaimSessionPlayerAsMe={handleClaimSessionPlayerAsMe}
          onRequestRemoveSessionEntry={handleRequestRemoveSessionEntry}
          onTogglePlayerActive={handleTogglePlayerActive}
        />
      </>
    );
  }

  // ============================================================================
  // VIEW 2: CREATE ROUND ROBIN SETUP SCREEN
  // ============================================================================
  if (view === 'setup') {
    return (
      <>
        <MeRemovalModal
          pendingRemoval={pendingMeRemoval}
          onClose={() => setPendingMeRemoval(null)}
          onConfirm={executeConfirmedMeRemoval}
        />
        <SetupView
          title={title}
          courtNumbersInput={courtNumbersInput}
          draftPlayers={draftPlayers}
          settings={settings}
          savedPlayers={savedPlayers}
          meProfile={resolvedMeProfile}
          draftMePlayerId={draftMePlayerId}
          loading={loading}
          error={error}
          onTitleChange={setTitle}
          onCourtNumbersChange={setCourtNumbersInput}
          onSettingsChange={setSettings}
          onDraftPlayersChange={setDraftPlayers}
          onDraftMePlayerIdChange={setDraftMePlayerId}
          onPartnerFormatChange={handlePartnerFormatChange}
          onExitSetup={handleExitSetupToLanding}
          onStartRoundRobin={handleStartRoundRobin}
          onClearMeProfile={handleClearMeProfile}
          onUpdateSavedPlayer={handleUpdateSavedPlayerRecord}
          onToggleSavedPlayerIsMe={handleToggleSavedPlayerIsMe}
          onDeleteSavedPlayer={(savedId) => {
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
          }}
          onUpdateRotatingPlayer={(playerId, cleanName, validDupr) => {
            const target = draftPlayers.find((p) => p.id === playerId);
            setDraftPlayers((prev) =>
              prev.map((p) =>
                p.id === playerId ? { ...p, name: cleanName, dupr: validDupr } : p
              )
            );
            if (target && draftMePlayerId === target.id) {
              updateMeProfile({
                name: cleanName,
                dupr: validDupr,
                savedId: target.savedId,
              });
            }
            if (target?.savedId) {
              handleUpdateSavedPlayerRecord(target.savedId, cleanName, validDupr);
            }
          }}
          onUpdateFixedTeam={(teamId, cleanP1, cleanP2, validDupr) => {
            let memberIndex = 0;
            let p1SavedId: string | undefined;
            let p2SavedId: string | undefined;

            setDraftPlayers((prev) =>
              prev.map((p) => {
                if (p.teamId !== teamId) return p;
                const isFirst = memberIndex === 0;
                memberIndex++;
                if (isFirst) p1SavedId = p.savedId;
                else p2SavedId = p.savedId;
                return {
                  ...p,
                  name: isFirst ? cleanP1 : cleanP2,
                  dupr: validDupr,
                };
              })
            );

            if (p1SavedId) {
              handleUpdateSavedPlayerRecord(p1SavedId, cleanP1, validDupr);
            }
            if (p2SavedId) {
              handleUpdateSavedPlayerRecord(p2SavedId, cleanP2, validDupr);
            }
          }}
          onRemoveRotatingPlayer={(player, linkedSavedId, isMe) => {
            if (isMe) {
              setPendingMeRemoval({
                kind: 'delete_draft_player',
                player,
                linkedSavedId,
                playerName: player.name,
              });
              return;
            }
            setDraftPlayers((prev) => prev.filter((item) => item.id !== player.id));
          }}
          onToggleManualSavePlayer={(player) =>
            handleToggleManualSavePlayer(player, { isDraft: true })
          }
          onToggleDraftPlayerMe={handleToggleDraftPlayerMe}
        />
      </>
    );
  }

return (
    <>
      <MeRemovalModal
        pendingRemoval={pendingMeRemoval}
        onClose={() => setPendingMeRemoval(null)}
        onConfirm={executeConfirmedMeRemoval}
      />
      <UnmarkMeModal
        isOpen={showUnmarkMeModal}
        meProfile={resolvedMeProfile}
        onClose={() => setShowUnmarkMeModal(false)}
        onUnmarkToRoster={handleUnmarkMeToRoster}
        onRemoveCompletely={handleRemoveMeCompletely}
      />
      <LandingView
        error={error}
        meProfile={resolvedMeProfile}
        lifetimeMeStats={lifetimeMeStats}
        savedDraftSetup={savedDraftSetup}
        savedPlayers={savedPlayers}
        recentSessions={recentSessions}
        onResumeDraft={handleResumeSavedDraft}
        onDismissDraft={() => {
          setSavedDraftSetup(null);
          persistDraftSetup(null);
        }}
        onStartFreshSetup={handleStartFreshSetup}
        onJoinCode={openSessionByCode}
        onDeleteRecentSession={(code) => {
          const updated = removeRecentSessionFromStorage(code);
          setRecentSessions(updated);
        }}
        onOpenUnmarkMeModal={() => setShowUnmarkMeModal(true)}
        onUpdateMeProfile={handleUpdateMeProfile}
        onUpdateSavedPlayer={handleUpdateSavedPlayerRecord}
        onToggleSavedPlayerIsMe={handleToggleSavedPlayerIsMe}
        onDeleteSavedPlayer={(savedId) => {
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
        }}
      />
    </>
  );
}