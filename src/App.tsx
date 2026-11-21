import { SetupView } from './components/setup/SetupView';
import { LandingView } from './components/landing/LandingView';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Trophy,
  Share2,
  UserCheck,
  UserX,
  ArrowLeft,
  Trash2,
  Eye,
  ShieldCheck,
  ChevronDown,
  X,
  Crown,
  User,
  Bookmark,
  Pencil,
  RotateCcw,
  Info,
  AlertTriangle,
} from 'lucide-react';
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
  easeApple,
  springSmooth,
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
  parseOptionalDupr,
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

  // Inline Editing State — Active Session Players / Teams
  const [editingActiveId, setEditingActiveId] = useState<string | null>(null);
  const [editActiveName, setEditActiveName] = useState('');
  const [editActivePartnerName, setEditActivePartnerName] = useState('');
  const [editActiveDupr, setEditActiveDupr] = useState('');

  const [settings, setSettings] = useState<SessionSettings>({ ...DEFAULT_SETTINGS });
  // Setup & Late-Player Form State
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [courtNumbersInput, setCourtNumbersInput] = useState('');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);
  const [newName, setNewName] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newDupr, setNewDupr] = useState('');

  // Active Tournament UI state
  const [activeTab, setActiveTab] = useState<'courts' | 'standings' | 'players'>('courts');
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
    setNewName('');
    setNewPartnerName('');
    setNewDupr('');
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

  // Start & Save editing an active session player (Rotating)
  const handleStartEditActiveRotating = (p: Player) => {
    setEditingActiveId(p.id);
    setEditActiveName(p.name);
    setEditActiveDupr(p.dupr !== undefined ? p.dupr.toString() : '');
  };

  const handleSaveEditActiveRotating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !isHost || !editingActiveId) return;
    const cleanName = editActiveName.trim();
    if (!cleanName) return;
    const validDupr = parseOptionalDupr(editActiveDupr);

    const target = session.players.find((p) => p.id === editingActiveId);
    const updatedPlayers = session.players.map((p) => {
      if (p.id !== editingActiveId) return p;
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
    setEditingActiveId(null);
    setSession(nextSession);
    await syncSession(nextSession);
  };

  // Start & Save editing an active session team (Fixed Partners)
  const handleStartEditActiveFixedTeam = (teamKey: string, p1: Player, p2: Player) => {
    setEditingActiveId(teamKey);
    setEditActiveName(p1.name);
    setEditActivePartnerName(p2.name);
    setEditActiveDupr(p1.dupr !== undefined ? p1.dupr.toString() : '');
  };

  const handleSaveEditActiveFixedTeam = async (
    e: React.FormEvent,
    p1Id: string,
    p2Id: string
  ) => {
    e.preventDefault();
    if (!session || !isHost || !editingActiveId) return;
    const cleanP1 = editActiveName.trim();
    const cleanP2 = editActivePartnerName.trim();
    if (!cleanP1 || !cleanP2) return;
    const validDupr = parseOptionalDupr(editActiveDupr);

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
    setEditingActiveId(null);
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
    setEditingActiveId(null);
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
    setEditingActiveId(null);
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

  // Add late player or late fixed team mid-session (does NOT auto-save to Saved Regulars)
  const handleAddLatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !isHost || !newName.trim()) return;
    const validDupr = parseOptionalDupr(newDupr);

    if (session.settings.partnerFormat === 'fixed') {
      if (!newPartnerName.trim()) return;
      const sp1 = savedPlayers.find(
        (s) => s.name.toLowerCase() === newName.trim().toLowerCase()
      );
      const sp2 = savedPlayers.find(
        (s) => s.name.toLowerCase() === newPartnerName.trim().toLowerCase()
      );

      const teamId = `team_${Date.now()}`;
      const p1: Player = {
        id: `p_${Date.now()}_a`,
        name: newName.trim(),
        dupr: validDupr,
        active: true,
        teamId,
        savedId: sp1?.id,
      };
      const p2: Player = {
        id: `p_${Date.now()}_b`,
        name: newPartnerName.trim(),
        dupr: validDupr,
        active: true,
        teamId,
        savedId: sp2?.id,
      };
      const nextSession = {
        ...session,
        players: [...session.players, p1, p2],
      };
      setNewName('');
      setNewPartnerName('');
      setNewDupr('');
      setSession(nextSession);
      await syncSession(nextSession);
      return;
    }

    const sp = savedPlayers.find(
      (s) => s.name.toLowerCase() === newName.trim().toLowerCase()
    );

    const newPlayer: Player = {
      id: `p_${Date.now()}`,
      name: newName.trim(),
      dupr: validDupr,
      active: true,
      savedId: sp?.id,
    };
    const nextSession = {
      ...session,
      players: [...session.players, newPlayer],
    };
    setNewName('');
    setNewDupr('');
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
    const currentRound = session.rounds[selectedRoundIdx];
    const isFixedSession = session.settings.partnerFormat === 'fixed';
    const isKotcSession = session.settings.mode === 'king_of_the_court';
    const activeRuleSpec = getScoringRuleSpec(session.settings.scoring);

    const finalizedCourtsCount = currentRound
      ? currentRound.matches.filter(
          (m) => getEffectiveMatchStatus(m, session.settings.scoring).status === 'final'
        ).length
      : 0;

    const tabs = [
      { id: 'courts' as const, label: `Courts (${session.rounds.length})` },
      { id: 'standings' as const, label: 'Leaderboard' },
      {
        id: 'players' as const,
        label: isFixedSession
          ? `Teams (${Math.floor(session.players.length / 2)})`
          : `Players (${session.players.length})`,
      },
    ];

    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-28">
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

        {/* Frosted Apple/Material Sticky App Bar */}
        <header className="sticky top-0 z-20 bg-zinc-950/80 backdrop-blur-xl border-b border-white/10 px-4 pt-3.5 pb-3">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={handleReturnHome}
                className="p-2 -ml-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="Back to Tandem Home"
              >
                <ArrowLeft className="w-5 h-5" />
              </motion.button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-semibold text-white text-base sm:text-lg tracking-tight truncate">
                    {session.title}
                  </h1>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-lime-400/15 text-lime-300 border border-lime-400/30">
                    {session.code}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5">
                  {isHost ? (
                    <span className="inline-flex items-center gap-1 text-lime-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" /> Host
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Eye className="w-3.5 h-3.5" /> Live Viewer
                    </span>
                  )}
                  <span className="text-zinc-600">•</span>
                  <span>
                    {isFixedSession
                      ? `${Math.floor(session.players.filter((p) => p.active).length / 2)} active teams`
                      : `${session.players.filter((p) => p.active).length} active`}
                  </span>
                  {isKotcSession && (
                    <>
                      <span className="text-zinc-600">•</span>
                      <span className="text-amber-300 font-medium">King of the Court</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 text-white text-sm font-medium px-3.5 py-2 rounded-full border border-white/10 transition cursor-pointer shrink-0"
            >
              <Share2 className="w-4 h-4 text-lime-400" />
              <span>Share</span>
            </motion.button>
          </div>

          {/* Spring-Animated Segmented Pill Navigation */}
          <div className="max-w-3xl mx-auto grid grid-cols-3 gap-1 bg-zinc-900/90 p-1 rounded-full border border-white/10 mt-3.5 relative">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-1.5 text-xs sm:text-sm font-semibold rounded-full transition-colors cursor-pointer z-10 ${
                    isSelected ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="activeTabPill"
                      transition={springSmooth}
                      className="absolute inset-0 bg-zinc-800 rounded-full shadow-sm border border-white/10 -z-10"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        <main className="max-w-3xl mx-auto px-4 pt-5">
          <AnimatePresence mode="wait">
            {/* TAB 1: COURTS & MATCHUPS */}
            {activeTab === 'courts' && currentRound && (
              <motion.div
                key={`courts-${selectedRoundIdx}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: easeApple }}
                className="space-y-4"
              >
                {/* Round Selector Chips + Host Undo */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {session.rounds.map((r, idx) => {
                      const active = selectedRoundIdx === idx;
                      return (
                        <motion.button
                          key={r.roundNumber}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setSelectedRoundIdx(idx)}
                          className={`relative px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-lime-400 text-zinc-950 shadow-sm'
                              : 'bg-zinc-900 text-zinc-400 border border-white/10 hover:text-white hover:border-white/20'
                          }`}
                        >
                          Round {r.roundNumber}
                        </motion.button>
                      );
                    })}
                  </div>

                  {isHost && sessionHistory.length > 0 && (
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="button"
                      onClick={handleUndoSessionAction}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-white/15 transition cursor-pointer"
                      title="Undo last score, round, or roster change"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-lime-400" />
                      <span>Undo</span>
                    </motion.button>
                  )}
                </div>

                {/* Active Scoring Rule Bar & Round Completion Counter */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-zinc-900/70 border border-white/10 text-xs">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                    {isHost ? (
                      <div className="relative inline-flex items-center">
                        <select
                          aria-label="Active scoring format"
                          value={session.settings.scoring}
                          onChange={(e) =>
                            handleUpdateSessionScoring(e.target.value as ScoringFormat)
                          }
                          className="appearance-none bg-transparent pr-5 font-semibold text-zinc-100 hover:text-lime-300 focus:outline-none cursor-pointer"
                        >
                          <option value="11_win2" className="bg-zinc-900 text-white">
                            Game to 11 • Win by 2
                          </option>
                          <option value="11_cap" className="bg-zinc-900 text-white">
                            Game to 11 • Hard Cap
                          </option>
                          <option value="15_win2" className="bg-zinc-900 text-white">
                            Game to 15 • Win by 2
                          </option>
                          <option value="15_cap" className="bg-zinc-900 text-white">
                            Game to 15 • Hard Cap
                          </option>
                          <option value="21_win2" className="bg-zinc-900 text-white">
                            Game to 21 • Win by 2
                          </option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-0 w-3.5 h-3.5 text-zinc-400" />
                      </div>
                    ) : (
                      <span className="font-semibold text-zinc-200">
                        {activeRuleSpec.label}
                      </span>
                    )}
                  </div>

                  <span
                    className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      finalizedCourtsCount === currentRound.matches.length &&
                      currentRound.matches.length > 0
                        ? 'bg-lime-400/15 text-lime-300 border-lime-400/30'
                        : 'bg-white/5 text-zinc-400 border-white/10'
                    }`}
                  >
                    {finalizedCourtsCount}/{currentRound.matches.length} Final
                  </span>
                </div>

                {/* Staggered Elevated Court Cards */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {currentRound.matches.map((match, matchIdx) => {
                    const pA1 = playerLookup[match.teamA[0]];
                    const pA2 = playerLookup[match.teamA[1]];
                    const pB1 = playerLookup[match.teamB[0]];
                    const pB2 = playerLookup[match.teamB[1]];

                    const scoreValidation = getEffectiveMatchStatus(
                      match,
                      session.settings.scoring
                    );
                    const isMatchFinal = scoreValidation.status === 'final';
                    const isMatchOverridden =
                      scoreValidation.status === 'final' &&
                      Boolean(scoreValidation.overridden);
                    const isMatchInvalid = scoreValidation.status === 'invalid';
                    const isMatchInProgress = scoreValidation.status === 'in_progress';

                    const canTriggerOverride =
                      canEditScores &&
                      !isMatchFinal &&
                      match.scoreA !== null &&
                      match.scoreB !== null &&
                      match.scoreA !== match.scoreB;

                    const aWon =
                      isMatchFinal &&
                      match.scoreA !== null &&
                      match.scoreB !== null &&
                      match.scoreA > match.scoreB;
                    const bWon =
                      isMatchFinal &&
                      match.scoreA !== null &&
                      match.scoreB !== null &&
                      match.scoreB > match.scoreA;

                    const servingTeam = match.firstServe || 'A';
                    const displayCourt =
                      match.courtLabel ||
                      session.settings.courtLabels?.[match.court - 1] ||
                      String(match.court);
                    const isChallenge =
                      match.isChallengeCourt ?? (isKotcSession && matchIdx === 0);

                    const teamANames = `${pA1?.name || 'Unknown'} & ${pA2?.name || 'Unknown'}`;
                    const teamBNames = `${pB1?.name || 'Unknown'} & ${pB2?.name || 'Unknown'}`;

                    return (
                      <motion.div
                        key={match.id}
                        initial={{ opacity: 0, y: 14, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          duration: 0.3,
                          delay: matchIdx * 0.05,
                          ease: easeApple,
                        }}
                        className={`bg-zinc-900/90 rounded-3xl border shadow-lg shadow-black/20 overflow-hidden transition-colors ${
                          isMatchInvalid
                            ? 'border-amber-400/45'
                            : isChallenge
                            ? 'border-amber-400/35'
                            : 'border-white/10'
                        }`}
                      >
                        {/* Court Card Header */}
                        <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between gap-2 bg-white/[0.02]">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-lime-400">
                              Court {displayCourt}
                            </span>
                            {isChallenge && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30">
                                <Crown className="w-3 h-3" /> Challenge Court
                              </span>
                            )}
                          </div>

                          <AnimatePresence mode="wait">
                            {isMatchFinal && (
                              <motion.span
                                key={isMatchOverridden ? 'final-override' : 'final'}
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.85 }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold bg-lime-400/15 border border-lime-400/30 px-2.5 py-0.5 rounded-full text-lime-300"
                              >
                                {isMatchOverridden && <ShieldCheck className="w-3 h-3" />}
                                <span>{isMatchOverridden ? 'Final • Override' : 'Final'}</span>
                              </motion.span>
                            )}
                            {isMatchInvalid && (
                              <motion.span
                                key="invalid"
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.85 }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-400/15 border border-amber-400/35 px-2.5 py-0.5 rounded-full text-amber-300"
                              >
                                <AlertTriangle className="w-3 h-3" /> Check Score
                              </motion.span>
                            )}
                            {isMatchInProgress && (
                              <motion.span
                                key="progress"
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.85 }}
                                className="text-[11px] font-medium bg-white/5 border border-white/10 px-2.5 py-0.5 rounded-full text-zinc-400"
                              >
                                In Progress
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="p-3.5 space-y-2.5">
                          {/* Team A Surface */}
                          <div
                            className={`flex items-center justify-between p-3 rounded-2xl border transition-colors duration-300 ${
                              aWon
                                ? 'bg-lime-400/10 border-lime-400/40'
                                : 'bg-zinc-950/60 border-white/5'
                            }`}
                          >
                            <div className="space-y-1">
                              {servingTeam === 'A' && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-300 bg-lime-400/10 border border-lime-400/25 px-2 py-0.5 rounded-full mb-0.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                                  1st Serve
                                </span>
                              )}
                              {[pA1, pA2].map((p, idx) => {
                                const isMe = p && p.id === activeSessionMeId;
                                return (
                                  <div key={idx} className="flex items-center gap-1.5">
                                    <span
                                      className={`font-medium text-sm transition-colors ${
                                        aWon ? 'text-white font-semibold' : 'text-zinc-200'
                                      }`}
                                    >
                                      {p?.name || 'Unknown'}
                                    </span>
                                    {isMe && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.2 rounded-full">
                                        You
                                      </span>
                                    )}
                                    {p?.dupr && (
                                      <span className="text-[11px] font-mono bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.2 rounded-md">
                                        {p.dupr.toFixed(2)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={activeRuleSpec.winBy2 ? 99 : activeRuleSpec.target}
                              disabled={!canEditScores}
                              placeholder="–"
                              value={match.scoreA ?? ''}
                              onChange={(e) =>
                                handleScoreChange(selectedRoundIdx, match.id, 'A', e.target.value)
                              }
                              className={`w-14 h-12 text-center text-xl font-bold rounded-2xl border bg-zinc-900 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:border-transparent disabled:opacity-75 transition ${
                                isMatchInvalid
                                  ? 'border-amber-400/50 focus:ring-amber-400'
                                  : 'border-white/15 focus:ring-lime-400'
                              }`}
                            />
                          </div>

                          {/* Team B Surface */}
                          <div
                            className={`flex items-center justify-between p-3 rounded-2xl border transition-colors duration-300 ${
                              bWon
                                ? 'bg-lime-400/10 border-lime-400/40'
                                : 'bg-zinc-950/60 border-white/5'
                            }`}
                          >
                            <div className="space-y-1">
                              {servingTeam === 'B' && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-300 bg-lime-400/10 border border-lime-400/25 px-2 py-0.5 rounded-full mb-0.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                                  1st Serve
                                </span>
                              )}
                              {[pB1, pB2].map((p, idx) => {
                                const isMe = p && p.id === activeSessionMeId;
                                return (
                                  <div key={idx} className="flex items-center gap-1.5">
                                    <span
                                      className={`font-medium text-sm transition-colors ${
                                        bWon ? 'text-white font-semibold' : 'text-zinc-200'
                                      }`}
                                    >
                                      {p?.name || 'Unknown'}
                                    </span>
                                    {isMe && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.2 rounded-full">
                                        You
                                      </span>
                                    )}
                                    {p?.dupr && (
                                      <span className="text-[11px] font-mono bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.2 rounded-md">
                                        {p.dupr.toFixed(2)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={activeRuleSpec.winBy2 ? 99 : activeRuleSpec.target}
                              disabled={!canEditScores}
                              placeholder="–"
                              value={match.scoreB ?? ''}
                              onChange={(e) =>
                                handleScoreChange(selectedRoundIdx, match.id, 'B', e.target.value)
                              }
                              className={`w-14 h-12 text-center text-xl font-bold rounded-2xl border bg-zinc-900 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:border-transparent disabled:opacity-75 transition ${
                                isMatchInvalid
                                  ? 'border-amber-400/50 focus:ring-amber-400'
                                  : 'border-white/15 focus:ring-lime-400'
                              }`}
                            />
                          </div>

                          {/* Rule Validation & Manual Override Controls */}
                          <AnimatePresence initial={false}>
                            {isMatchOverridden && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="px-3 py-2 rounded-xl bg-lime-400/10 border border-lime-400/30 text-[11px] text-lime-200 flex items-center justify-between gap-2"
                              >
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5 text-lime-300 shrink-0" />
                                  <span>Rule overridden • Score counts as final</span>
                                </span>
                                {canEditScores && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleClearScoreOverride(selectedRoundIdx, match.id)
                                    }
                                    className="shrink-0 text-[11px] font-semibold text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                              </motion.div>
                            )}

                            {scoreValidation.status === 'invalid' && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-[11px] font-medium text-amber-200 space-y-2"
                              >
                                <div className="flex items-start gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                                  <span>{scoreValidation.message}</span>
                                </div>
                                {canTriggerOverride &&
                                  match.scoreA !== null &&
                                  match.scoreB !== null && (
                                    <div className="flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPendingScoreOverride({
                                            roundIndex: selectedRoundIdx,
                                            matchId: match.id,
                                            courtDisplay: displayCourt,
                                            teamANames,
                                            teamBNames,
                                            scoreA: match.scoreA!,
                                            scoreB: match.scoreB!,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 font-semibold transition cursor-pointer"
                                      >
                                        <ShieldCheck className="w-3 h-3" />
                                        <span>Override & Finalize</span>
                                      </button>
                                    </div>
                                  )}
                              </motion.div>
                            )}

                            {scoreValidation.status === 'in_progress' && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] text-zinc-400 flex items-center justify-between gap-2"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                                  <span>{scoreValidation.message}</span>
                                </span>
                                {canTriggerOverride &&
                                  match.scoreA !== null &&
                                  match.scoreB !== null && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingScoreOverride({
                                          roundIndex: selectedRoundIdx,
                                          matchId: match.id,
                                          courtDisplay: displayCourt,
                                          teamANames,
                                          teamBNames,
                                          scoreA: match.scoreA!,
                                          scoreB: match.scoreB!,
                                        })
                                      }
                                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 hover:bg-lime-400/15 border border-white/10 hover:border-lime-400/35 text-zinc-300 hover:text-lime-300 font-semibold transition cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>Override</span>
                                    </button>
                                  )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Sitting Out / On Deck Card */}
                {currentRound.byes.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: 0.12 }}
                    className="bg-zinc-900/70 border border-white/10 rounded-2xl p-3.5 flex flex-wrap items-center gap-2"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mr-1">
                      On Deck / Sitting Out:
                    </span>
                    {currentRound.byes.map((id) => (
                      <span
                        key={id}
                        className={`px-3 py-1 rounded-full text-xs font-medium border ${
                          id === activeSessionMeId
                            ? 'bg-lime-400/15 border-lime-400/35 text-lime-300'
                            : 'bg-zinc-800 border-white/10 text-zinc-200'
                        }`}
                      >
                        {playerLookup[id]?.name}
                        {id === activeSessionMeId ? ' (You)' : ''}
                      </span>
                    ))}
                  </motion.div>
                )}

                {/* Host Next Round Enforcement Alerts & Pill CTA */}
                {isHost && selectedRoundIdx === session.rounds.length - 1 && (
                  <div className="space-y-2.5">
                    <AnimatePresence>
                      {roundValidationError && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          className="p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/35 text-amber-200 text-xs font-medium flex items-start gap-2.5"
                        >
                          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                          <span>{roundValidationError}</span>
                        </motion.div>
                      )}

                      {confirmIncompleteRound && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          className="p-4 rounded-2xl bg-zinc-900 border border-amber-400/35 space-y-3"
                        >
                          <div className="flex items-start gap-2.5 text-xs text-zinc-200">
                            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                            <span>
                              Not all courts in Round {session.rounds.length} have reached a final
                              score ({activeRuleSpec.shortLabel}). Generate Round{' '}
                              {session.rounds.length + 1} anyway?
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmIncompleteRound(false)}
                              className="flex-1 py-2 px-3 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 transition cursor-pointer"
                            >
                              Keep Scoring
                            </button>
                            <button
                              type="button"
                              onClick={() => handleGenerateNextRound(true)}
                              className="flex-1 py-2 px-3 rounded-full bg-amber-400 hover:bg-amber-300 text-xs font-bold text-zinc-950 transition cursor-pointer"
                            >
                              Generate Anyway
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleGenerateNextRound(false)}
                      className="w-full py-3.5 px-6 bg-lime-400 hover:bg-lime-300 text-zinc-950 font-bold rounded-full shadow-lg shadow-lime-400/10 flex items-center justify-center transition cursor-pointer"
                    >
                      Generate Round {session.rounds.length + 1}
                    </motion.button>
                  </div>
                )}
              </motion.div>
            )}

            {/* TAB 2: LEADERBOARD WITH FLUID RANK REORDERING & TIEBREAKER CLARITY */}
            {activeTab === 'standings' && (
              <motion.div
                key="standings"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: easeApple }}
                className="bg-zinc-900/90 rounded-3xl border border-white/10 overflow-hidden shadow-lg shadow-black/20"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-zinc-400 text-[11px] uppercase tracking-wider bg-white/[0.02]">
                        <th className="py-3.5 px-4 font-semibold">#</th>
                        <th className="py-3.5 px-3 font-semibold">Player</th>
                        <th className="py-3.5 px-2.5 text-center font-semibold">W-L</th>
                        <th className="py-3.5 px-2.5 text-center font-semibold">Win %</th>
                        <th className="py-3.5 px-2.5 text-center font-semibold">PF</th>
                        <th className="py-3.5 px-4 text-right font-semibold">+/-</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-sm">
                      {leaderboard.map((row, idx) => {
                        const isMe = row.playerId === activeSessionMeId;
                        return (
                          <motion.tr
                            layout
                            transition={springSmooth}
                            key={row.playerId}
                            className={isMe ? 'bg-lime-400/[0.06]' : 'hover:bg-white/[0.03]'}
                          >
                            <td className="py-3.5 px-4 font-bold text-zinc-500">
                              {idx === 0 && row.gamesPlayed > 0 ? '🥇' : idx + 1}
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-zinc-100">{row.name}</span>
                                {isMe && (
                                  <span className="text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.2 rounded-full">
                                    You
                                  </span>
                                )}
                              </div>
                              {row.dupr && (
                                <div className="text-[11px] text-zinc-400 font-mono mt-0.5">
                                  DUPR {row.dupr.toFixed(2)}
                                  {row.duprDelta !== undefined && row.gamesPlayed > 0 && (
                                    <span
                                      className={`ml-1.5 font-semibold ${
                                        row.duprDelta >= 0 ? 'text-lime-400' : 'text-rose-400'
                                      }`}
                                    >
                                      ({row.duprDelta >= 0 ? '+' : ''}
                                      {row.duprDelta.toFixed(2)})
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-2.5 text-center font-medium text-zinc-300">
                              {row.wins}-{row.losses}
                            </td>
                            <td className="py-3.5 px-2.5 text-center font-bold text-white">
                              {Math.round(row.winPct * 100)}%
                            </td>
                            <td className="py-3.5 px-2.5 text-center font-mono text-xs text-zinc-400">
                              {row.pointsFor}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono font-bold ${
                                row.pointDiff > 0
                                  ? 'text-lime-400'
                                  : row.pointDiff < 0
                                  ? 'text-rose-400'
                                  : 'text-zinc-500'
                              }`}
                            >
                              {row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff}
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-2.5 border-t border-white/5 bg-white/[0.015] flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Info className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                  <span>
                    Ranked by <strong className="text-zinc-300 font-semibold">Win %</strong> •
                    Tiebreakers:{' '}
                    <strong className="text-zinc-300 font-semibold">1. Point Diff (+/-)</strong>,{' '}
                    <strong className="text-zinc-300 font-semibold">2. Points Scored (PF)</strong>
                  </span>
                </div>
              </motion.div>
            )}

            {/* TAB 3: DYNAMIC ROSTER MANAGEMENT + MANUAL BOOKMARK + INLINE EDITING + CLAIM "ME" */}
            {activeTab === 'players' && (
              <motion.div
                key="players"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: easeApple }}
                className="space-y-4"
              >
                {isHost && (
                  <form
                    onSubmit={handleAddLatePlayer}
                    className="bg-zinc-900/90 p-3.5 rounded-3xl border border-white/10 flex flex-wrap sm:flex-nowrap gap-2"
                  >
                    <input
                      type="text"
                      placeholder={isFixedSession ? 'Player 1...' : 'Add late player...'}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="min-w-0 flex-1 px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                    {isFixedSession && (
                      <input
                        type="text"
                        placeholder="Player 2..."
                        value={newPartnerName}
                        onChange={(e) => setNewPartnerName(e.target.value)}
                        className="min-w-0 flex-1 px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                      />
                    )}
                    <input
                      type="number"
                      step="0.01"
                      min="2"
                      max="8"
                      placeholder="DUPR"
                      value={newDupr}
                      onChange={(e) => setNewDupr(e.target.value)}
                      className="w-20 shrink-0 px-3 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="submit"
                      className="shrink-0 px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-2xl text-sm font-bold cursor-pointer transition"
                    >
                      Add
                    </motion.button>
                  </form>
                )}

                <div className="bg-zinc-900/90 rounded-3xl border border-white/10 divide-y divide-white/5 overflow-hidden">
                  <AnimatePresence initial={false}>
                    {isFixedSession
                      ? Array.from({ length: Math.floor(session.players.length / 2) }).map(
                          (_, idx) => {
                            const p1 = session.players[idx * 2];
                            const p2 = session.players[idx * 2 + 1];
                            if (!p1 || !p2) return null;
                            const teamKey = p1.teamId || `${p1.id}_${p2.id}`;
                            const isEditingThisTeam = editingActiveId === teamKey;

                            if (isEditingThisTeam && isHost) {
                              return (
                                <form
                                  key={teamKey}
                                  onSubmit={(e) =>
                                    handleSaveEditActiveFixedTeam(e, p1.id, p2.id)
                                  }
                                  className="p-3.5 bg-zinc-950/80 space-y-2"
                                >
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={editActiveName}
                                      onChange={(e) => setEditActiveName(e.target.value)}
                                      placeholder="Player 1"
                                      className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                      autoFocus
                                    />
                                    <input
                                      type="text"
                                      value={editActivePartnerName}
                                      onChange={(e) => setEditActivePartnerName(e.target.value)}
                                      placeholder="Player 2"
                                      className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="2"
                                      max="8"
                                      value={editActiveDupr}
                                      onChange={(e) => setEditActiveDupr(e.target.value)}
                                      placeholder="Team DUPR (opt)"
                                      className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                    />
                                    <button
                                      type="submit"
                                      className="px-3.5 py-2 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingActiveId(null)}
                                      className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </form>
                              );
                            }

                            return (
                              <motion.div
                                key={teamKey}
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.22 }}
                                className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                              >
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <span
                                    className={`font-medium text-sm truncate transition-colors ${
                                      p1.active ? 'text-zinc-100' : 'text-zinc-500 line-through'
                                    }`}
                                  >
                                    {p1.name} & {p2.name}
                                  </span>
                                  {p1.dupr && (
                                    <span className="text-xs font-mono bg-white/5 border border-white/10 text-zinc-400 px-2 py-0.5 rounded-md shrink-0">
                                      {p1.dupr.toFixed(2)}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {[p1, p2].map((member) => {
                                    const isMemberMe = activeSessionMeId === member.id;
                                    return (
                                      <button
                                        key={member.id}
                                        type="button"
                                        onClick={() => handleClaimSessionPlayerAsMe(member)}
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                                          isMemberMe
                                            ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                            : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                                        }`}
                                        title={`Track ${member.name} as Me`}
                                      >
                                        {isMemberMe ? 'Me ✓' : member.name.split(' ')[0]}
                                      </button>
                                    );
                                  })}

                                  {isHost && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleStartEditActiveFixedTeam(teamKey, p1, p2)
                                        }
                                        className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                        title="Edit team names or DUPR"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRequestRemoveSessionEntry(p1)}
                                        className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                                        title="Remove team from session"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}

                                  {isHost ? (
                                    <motion.button
                                      whileTap={{ scale: 0.93 }}
                                      onClick={() => handleTogglePlayerActive(p1)}
                                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                                        p1.active
                                          ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                                          : 'bg-zinc-800 text-zinc-400 border border-white/10'
                                      }`}
                                    >
                                      {p1.active ? (
                                        <>
                                          <UserCheck className="w-3.5 h-3.5" /> Active
                                        </>
                                      ) : (
                                        <>
                                          <UserX className="w-3.5 h-3.5" /> Resting
                                        </>
                                      )}
                                    </motion.button>
                                  ) : (
                                    <span className="text-xs text-zinc-400">
                                      {p1.active ? 'Playing' : 'Resting'}
                                    </span>
                                  )}
                                </div>
                              </motion.div>
                            );
                          }
                        )
                      : session.players.map((p) => {
                          const isPlayerMe = activeSessionMeId === p.id;
                          const isEditingThisPlayer = editingActiveId === p.id;
                          const isSavedRegular = Boolean(findSavedMatch(p));

                          if (isEditingThisPlayer && isHost) {
                            return (
                              <form
                                key={p.id}
                                onSubmit={handleSaveEditActiveRotating}
                                className="p-3.5 bg-zinc-950/80 flex items-center gap-2"
                              >
                                <input
                                  type="text"
                                  value={editActiveName}
                                  onChange={(e) => setEditActiveName(e.target.value)}
                                  placeholder="Player name"
                                  className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                  autoFocus
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  min="2"
                                  max="8"
                                  value={editActiveDupr}
                                  onChange={(e) => setEditActiveDupr(e.target.value)}
                                  placeholder="DUPR"
                                  className="w-20 shrink-0 px-2.5 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                />
                                <button
                                  type="submit"
                                  className="shrink-0 px-3.5 py-2 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingActiveId(null)}
                                  className="shrink-0 p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            );
                          }

                          return (
                            <motion.div
                              key={p.id}
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.22 }}
                              className="p-4 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`font-medium text-sm truncate transition-colors ${
                                    p.active ? 'text-zinc-100' : 'text-zinc-500 line-through'
                                  }`}
                                >
                                  {p.name}
                                </span>
                                {p.dupr && (
                                  <span className="text-xs font-mono bg-white/5 border border-white/10 text-zinc-400 px-2 py-0.5 rounded-md shrink-0">
                                    {p.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleManualSavePlayer(p)}
                                  className={`p-1.5 rounded-full transition cursor-pointer ${
                                    isSavedRegular
                                      ? 'text-lime-400 bg-lime-400/15'
                                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/10'
                                  }`}
                                  title={
                                    isSavedRegular
                                      ? 'Saved in Regulars (click to unsave)'
                                      : 'Save to Regulars'
                                  }
                                >
                                  <Bookmark
                                    className={`w-3.5 h-3.5 ${
                                      isSavedRegular ? 'fill-current' : ''
                                    }`}
                                  />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleClaimSessionPlayerAsMe(p)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                                    isPlayerMe
                                      ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                      : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                                  }`}
                                  title="Track this player's stats as Me"
                                >
                                  <User className="w-3 h-3" />
                                  <span>{isPlayerMe ? 'Me' : 'Mark Me'}</span>
                                </button>

                                {isHost && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditActiveRotating(p)}
                                      className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                      title="Edit player name or DUPR"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRequestRemoveSessionEntry(p)}
                                      className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                                      title="Remove player from session"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}

                                {isHost ? (
                                  <motion.button
                                    whileTap={{ scale: 0.93 }}
                                    onClick={() => handleTogglePlayerActive(p)}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                                      p.active
                                        ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                                        : 'bg-zinc-800 text-zinc-400 border border-white/10'
                                    }`}
                                  >
                                    {p.active ? (
                                      <>
                                        <UserCheck className="w-3.5 h-3.5" /> Active
                                      </>
                                    ) : (
                                      <>
                                        <UserX className="w-3.5 h-3.5" /> Resting
                                      </>
                                    )}
                                  </motion.button>
                                ) : (
                                  <span className="text-xs text-zinc-400">
                                    {p.active ? 'Playing' : 'Resting'}
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <ShareSessionModal
          isOpen={showShareModal}
          sessionCode={session.code}
          shareUrl={shareUrl}
          onClose={() => setShowShareModal(false)}
        />
      </div>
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