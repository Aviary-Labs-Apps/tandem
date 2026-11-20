import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Users,
  Trophy,
  Share2,
  Plus,
  Play,
  SlidersHorizontal,
  Copy,
  Check,
  UserCheck,
  UserX,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Eye,
  ShieldCheck,
  Hash,
  Clock,
  ChevronDown,
  X,
  Crown,
  User,
  UserMinus,
  Bookmark,
  Pencil,
  RotateCcw,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { InstallPrompt } from './components/InstallPrompt';
import {
  Match,
  MatchmakingMode,
  PartnerFormat,
  Player,
  RoundGenerationMode,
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

interface RecentSession {
  code: string;
  title: string;
  isHost: boolean;
  timestamp: number;
}

interface SessionPersonalSummary {
  code: string;
  title: string;
  playerId: string;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  updatedAt: number;
}

interface DraftSetupSnapshot {
  title: string;
  courtNumbersInput: string;
  draftPlayers: Player[];
  settings: SessionSettings;
  draftMePlayerId: string | null;
  updatedAt: number;
}

interface MeProfile {
  name: string;
  dupr?: number;
  savedId?: string;
}

interface MatchmakingOptionMeta {
  value: MatchmakingMode;
  label: string;
  description: string;
  rotatingOnly?: boolean;
}

interface ScoringRuleSpec {
  target: number;
  winBy2: boolean;
  label: string;
  shortLabel: string;
}

type MatchScoreValidation =
  | { status: 'unscored' }
  | { status: 'in_progress'; message: string }
  | { status: 'final'; overridden?: boolean }
  | { status: 'invalid'; message: string };

interface PendingScoreOverride {
  roundIndex: number;
  matchId: string;
  courtDisplay: string;
  teamANames: string;
  teamBNames: string;
  scoreA: number;
  scoreB: number;
}

type PendingMeRemovalAction =
  | { kind: 'delete_saved'; savedId: string; playerName: string }
  | { kind: 'clear_me_profile'; playerName: string }
  | { kind: 'delete_draft_player'; player: Player; linkedSavedId?: string; playerName: string }
  | { kind: 'unmark_saved_me'; savedId: string; playerName: string };

interface PendingSessionRemoval {
  playerIds: string[];
  displayName: string;
  hasScoredMatches: boolean;
  isFixedTeam: boolean;
}

const MATCHMAKING_OPTIONS: MatchmakingOptionMeta[] = [
  {
    value: 'balanced_dupr',
    label: 'DUPR Balanced Teams',
    description:
      'Pairs higher and lower DUPR players together so every court has evenly matched total team ratings.',
    rotatingOnly: true,
  },
  {
    value: 'tiered_dupr',
    label: 'DUPR Grouped Courts',
    description:
      'Groups players of similar DUPR skill levels onto the same courts for competitive, peer-level matchups.',
    rotatingOnly: true,
  },
  {
    value: 'social_mix',
    label: 'Pure Social Mix',
    description:
      'Rotates partners and opponents broadly across all skill levels while minimizing repeat pairings and byes.',
  },
  {
    value: 'king_of_the_court',
    label: 'King of the Court (Bump Up/Down)',
    description:
      'Winners move up a court toward the Challenge Court while losers move down a court after every round.',
  },
];

const SAVED_PLAYERS_KEY = 'tandem_saved_players';
const MY_STATS_KEY = 'tandem_my_stats';
const RECENT_SESSIONS_KEY = 'tandem_recent_sessions';
const DRAFT_SETUP_KEY = 'tandem_draft_setup';
const ME_PROFILE_KEY = 'tandem_me_profile';

const DEFAULT_TITLE = 'Open Play Round Robin';

const DEFAULT_SETTINGS: SessionSettings = {
  courts: 2,
  partnerFormat: 'rotating',
  mode: 'balanced_dupr',
  scoring: '11_win2',
  roundMode: 'endless',
  targetRounds: 6,
  crowdScoring: false,
};

function getScoringRuleSpec(scoring: ScoringFormat): ScoringRuleSpec {
  switch (scoring) {
    case '11_win2':
      return {
        target: 11,
        winBy2: true,
        label: 'Game to 11 • Win by 2',
        shortLabel: 'To 11 • Win by 2',
      };
    case '11_cap':
      return {
        target: 11,
        winBy2: false,
        label: 'Game to 11 • Hard Cap',
        shortLabel: 'To 11 • Hard Cap',
      };
    case '15_win2':
      return {
        target: 15,
        winBy2: true,
        label: 'Game to 15 • Win by 2',
        shortLabel: 'To 15 • Win by 2',
      };
    case '15_cap':
      return {
        target: 15,
        winBy2: false,
        label: 'Game to 15 • Hard Cap',
        shortLabel: 'To 15 • Hard Cap',
      };
    case '21_win2':
      return {
        target: 21,
        winBy2: true,
        label: 'Game to 21 • Win by 2',
        shortLabel: 'To 21 • Win by 2',
      };
    default:
      return {
        target: 11,
        winBy2: true,
        label: 'Game to 11 • Win by 2',
        shortLabel: 'To 11 • Win by 2',
      };
  }
}

function validateMatchScore(
  scoreA: number | null,
  scoreB: number | null,
  scoring: ScoringFormat
): MatchScoreValidation {
  if (scoreA === null || scoreB === null) {
    return { status: 'unscored' };
  }

  const { target, winBy2 } = getScoringRuleSpec(scoring);
  const high = Math.max(scoreA, scoreB);
  const low = Math.min(scoreA, scoreB);
  const diff = high - low;

  if (!winBy2) {
    if (high > target) {
      return {
        status: 'invalid',
        message: `Hard cap is ${target} — maximum score is ${target}.`,
      };
    }
    if (high < target) {
      return {
        status: 'in_progress',
        message: `Playing to ${target} (hard cap)`,
      };
    }
    if (diff === 0) {
      return {
        status: 'invalid',
        message: `Hard cap is ${target} — game cannot end in a ${target}–${target} tie.`,
      };
    }
    return { status: 'final' };
  }

  if (high < target) {
    return {
      status: 'in_progress',
      message: `Playing to ${target} (win by 2)`,
    };
  }

  if (high === target) {
    if (diff >= 2) {
      return { status: 'final' };
    }
    return {
      status: 'invalid',
      message: `Must win by 2 — play continues past ${target} (e.g. ${target + 1}–${target - 1}).`,
    };
  }

  if (diff < 2) {
    return {
      status: 'invalid',
      message: `Must win by 2 (e.g. ${high + 1}–${high - 1}).`,
    };
  }

  if (diff > 2) {
    return {
      status: 'invalid',
      message: `Game ends at ${target} unless tied at ${target - 1}–${target - 1} (win by 2).`,
    };
  }

  return { status: 'final' };
}

function getEffectiveMatchStatus(
  match: Match,
  scoring: ScoringFormat
): MatchScoreValidation {
  if (
    match.scoreOverridden &&
    match.scoreA !== null &&
    match.scoreB !== null &&
    match.scoreA !== match.scoreB
  ) {
    return { status: 'final', overridden: true };
  }
  return validateMatchScore(match.scoreA, match.scoreB, scoring);
}

function getSavedMeProfile(): MeProfile | null {
  try {
    const raw = localStorage.getItem(ME_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistMeProfile(profile: MeProfile | null) {
  try {
    if (!profile) {
      localStorage.removeItem(ME_PROFILE_KEY);
    } else {
      localStorage.setItem(ME_PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage errors
  }
}

function getSavedDraftSetup(): DraftSetupSnapshot | null {
  try {
    const raw = localStorage.getItem(DRAFT_SETUP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistDraftSetup(snapshot: DraftSetupSnapshot | null) {
  try {
    if (!snapshot) {
      localStorage.removeItem(DRAFT_SETUP_KEY);
    } else {
      localStorage.setItem(DRAFT_SETUP_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage errors
  }
}

function getRecentSessions(): RecentSession[] {
  try {
    const raw = localStorage.getItem(RECENT_SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentSession(entry: RecentSession) {
  try {
    const existing = getRecentSessions().filter((item) => item.code !== entry.code);
    const updated = [entry, ...existing].slice(0, 4);
    localStorage.setItem(RECENT_SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

function removeRecentSessionFromStorage(code: string): RecentSession[] {
  try {
    const updated = getRecentSessions().filter((item) => item.code !== code);
    localStorage.setItem(RECENT_SESSIONS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

function getSavedPlayers(): SavedPlayer[] {
  try {
    const raw = localStorage.getItem(SAVED_PLAYERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistSavedPlayers(list: SavedPlayer[]) {
  try {
    localStorage.setItem(SAVED_PLAYERS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function getMySessionSummaries(): Record<string, SessionPersonalSummary> {
  try {
    const raw = localStorage.getItem(MY_STATS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistMySessionSummaries(next: Record<string, SessionPersonalSummary>) {
  try {
    localStorage.setItem(MY_STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

function saveMySessionSummary(summary: SessionPersonalSummary) {
  const current = getMySessionSummaries();
  current[summary.code] = summary;
  persistMySessionSummaries(current);
}

function clearAllMySessionSummaries() {
  try {
    localStorage.removeItem(MY_STATS_KEY);
  } catch {
    // Ignore storage errors
  }
}

function removeMySessionSummary(code: string) {
  const current = getMySessionSummaries();
  delete current[code];
  persistMySessionSummaries(current);
}

function parseCourtLabels(input: string, count: number): string[] {
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from({ length: count }, (_, idx) => parts[idx] || String(idx + 1));
}

function parseOptionalDupr(raw: string): number | undefined {
  const parsed = parseFloat(raw);
  if (!isNaN(parsed) && parsed >= 2.0 && parsed <= 8.0) {
    return Number(parsed.toFixed(2));
  }
  return undefined;
}

const springSmooth = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
};

const easeApple = [0.22, 1, 0.36, 1] as const;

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
  const [joinInput, setJoinInput] = useState<string>('');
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

  // Collapsible "Me" editor state inside the Career Stats card on the home screen (collapsed by default)
  const [isEditingMeInStats, setIsEditingMeInStats] = useState(false);
  const [editMeName, setEditMeName] = useState('');
  const [editMeDupr, setEditMeDupr] = useState('');

  // In-progress setup snapshot (preserved only when exiting setup via back arrow)
  const [savedDraftSetup, setSavedDraftSetup] = useState<DraftSetupSnapshot | null>(
    getSavedDraftSetup
  );

  // Setup state
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [courtNumbersInput, setCourtNumbersInput] = useState('');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);
  const [newName, setNewName] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newDupr, setNewDupr] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [showSavedPlayersSection, setShowSavedPlayersSection] = useState(false);
  const [showLandingRosterSection, setShowLandingRosterSection] = useState(false);

  // Custom Matchmaking Mode Dropdown & Hover Tooltip State
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [hoveredMode, setHoveredMode] = useState<MatchmakingMode | null>(null);
  const [showSelectedModeTip, setShowSelectedModeTip] = useState(false);
  const modeDropdownRef = useRef<HTMLDivElement | null>(null);

  // Inline Editing State — Saved Regulars
  const [editingSavedId, setEditingSavedId] = useState<string | null>(null);
  const [editSavedName, setEditSavedName] = useState('');
  const [editSavedDupr, setEditSavedDupr] = useState('');

  // Inline Editing State — Setup Draft Players / Teams
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editDraftName, setEditDraftName] = useState('');
  const [editDraftPartnerName, setEditDraftPartnerName] = useState('');
  const [editDraftDupr, setEditDraftDupr] = useState('');

  // Inline Editing State — Active Session Players / Teams
  const [editingActiveId, setEditingActiveId] = useState<string | null>(null);
  const [editActiveName, setEditActiveName] = useState('');
  const [editActivePartnerName, setEditActivePartnerName] = useState('');
  const [editActiveDupr, setEditActiveDupr] = useState('');

  const rosterListRef = useRef<HTMLDivElement | null>(null);
  const prevPlayerCountRef = useRef<number>(0);

  const [settings, setSettings] = useState<SessionSettings>({ ...DEFAULT_SETTINGS });

  // Active Tournament UI state
  const [activeTab, setActiveTab] = useState<'courts' | 'standings' | 'players'>('courts');
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number>(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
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

  // Close Matchmaking Mode dropdown on outside click or Escape
  useEffect(() => {
    if (!modeMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (modeDropdownRef.current && !modeDropdownRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
        setHoveredMode(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModeMenuOpen(false);
        setHoveredMode(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [modeMenuOpen]);

  // Close confirmation dialogs on Escape
  useEffect(() => {
    if (
      !pendingMeRemoval &&
      !pendingSessionRemoval &&
      !showUnmarkMeModal &&
      !pendingScoreOverride
    )
      return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingMeRemoval(null);
        setPendingSessionRemoval(null);
        setShowUnmarkMeModal(false);
        setPendingScoreOverride(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    pendingMeRemoval,
    pendingSessionRemoval,
    showUnmarkMeModal,
    pendingScoreOverride,
  ]);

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

  // Collapse inline "Me" editor & unmark modal automatically if "Me" profile is cleared
  useEffect(() => {
    if (!resolvedMeProfile) {
      setIsEditingMeInStats(false);
      setShowUnmarkMeModal(false);
    }
  }, [resolvedMeProfile]);

  const handleToggleMeStatsEditor = () => {
    if (!resolvedMeProfile) return;
    if (isEditingMeInStats) {
      setIsEditingMeInStats(false);
      return;
    }
    setEditMeName(resolvedMeProfile.name);
    setEditMeDupr(resolvedMeProfile.dupr !== undefined ? resolvedMeProfile.dupr.toString() : '');
    setIsEditingMeInStats(true);
  };

  const handleSaveMeFromStatsCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedMeProfile) return;
    const cleanName = editMeName.trim();
    if (!cleanName) return;
    const validDupr = parseOptionalDupr(editMeDupr);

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

    setIsEditingMeInStats(false);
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
    setIsEditingMeInStats(false);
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

    if (matchedSaved && editingSavedId === matchedSaved.id) {
      setEditingSavedId(null);
    }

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
    setIsEditingMeInStats(false);
    setShowUnmarkMeModal(false);
  };

  const executeConfirmedMeRemoval = (action: PendingMeRemovalAction) => {
    if (action.kind === 'delete_saved') {
      if (editingSavedId === action.savedId) setEditingSavedId(null);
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
      if (editingDraftId === action.player.id) setEditingDraftId(null);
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
    setShowBulkPaste(false);
    setBulkText('');
    setShowRules(false);
    setShowSavedPlayersSection(false);
    setModeMenuOpen(false);
    setHoveredMode(null);
    setShowSelectedModeTip(false);
    setEditingSavedId(null);
    setEditingDraftId(null);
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
    setNewName('');
    setNewPartnerName('');
    setNewDupr('');
    setShowBulkPaste(false);
    setBulkText('');
    setShowRules(false);
    setModeMenuOpen(false);
    setHoveredMode(null);
    setEditingSavedId(null);
    setEditingDraftId(null);
    setView('setup');
  };

  const handleDismissSavedDraft = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedDraftSetup(null);
    persistDraftSetup(null);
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

      if (editingSavedId === existing.id) setEditingSavedId(null);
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

  // Start editing a Saved Regular chip
  const handleStartEditSavedPlayer = (e: React.MouseEvent, sp: SavedPlayer) => {
    e.stopPropagation();
    setEditingSavedId(sp.id);
    setEditSavedName(sp.name);
    setEditSavedDupr(sp.dupr !== undefined ? sp.dupr.toString() : '');
  };

  // Commit edits to a Saved Regular chip
  const handleSaveEditedSavedPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSavedId) return;
    const cleanName = editSavedName.trim();
    if (!cleanName) return;
    const validDupr = parseOptionalDupr(editSavedDupr);

    const targetSp = savedPlayers.find((sp) => sp.id === editingSavedId);
    const next = savedPlayers.map((sp) =>
      sp.id === editingSavedId
        ? {
            ...sp,
            name: cleanName,
            dupr: validDupr,
            updatedAt: Date.now(),
          }
        : sp
    );
    setSavedPlayers(next);
    persistSavedPlayers(next);

    if (targetSp?.isMe) {
      updateMeProfile({ name: cleanName, dupr: validDupr, savedId: targetSp.id });
    }

    setDraftPlayers((prev) =>
      prev.map((dp) =>
        dp.savedId === editingSavedId
          ? {
              ...dp,
              name: cleanName,
              dupr: validDupr,
            }
          : dp
      )
    );

    setEditingSavedId(null);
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

  const handleDeleteSavedPlayer = (e: React.MouseEvent, savedId: string) => {
    e.stopPropagation();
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

    if (editingSavedId === savedId) setEditingSavedId(null);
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

  // Start editing a draft player (rotating) or draft team (fixed) in Setup
  const handleStartEditDraftRotating = (p: Player) => {
    setEditingDraftId(p.id);
    setEditDraftName(p.name);
    setEditDraftDupr(p.dupr !== undefined ? p.dupr.toString() : '');
  };

  const handleSaveEditDraftRotating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraftId) return;
    const cleanName = editDraftName.trim();
    if (!cleanName) return;
    const validDupr = parseOptionalDupr(editDraftDupr);

    const target = draftPlayers.find((p) => p.id === editingDraftId);
    setDraftPlayers((prev) =>
      prev.map((p) =>
        p.id === editingDraftId ? { ...p, name: cleanName, dupr: validDupr } : p
      )
    );

    if (target && draftMePlayerId === target.id) {
      updateMeProfile({ name: cleanName, dupr: validDupr, savedId: target.savedId });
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

    setEditingDraftId(null);
  };

  const handleStartEditDraftFixedTeam = (teamId: string, p1: Player, p2: Player) => {
    setEditingDraftId(teamId);
    setEditDraftName(p1.name);
    setEditDraftPartnerName(p2.name);
    setEditDraftDupr(p1.dupr !== undefined ? p1.dupr.toString() : '');
  };

  const handleSaveEditDraftFixedTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraftId) return;
    const cleanP1 = editDraftName.trim();
    const cleanP2 = editDraftPartnerName.trim();
    if (!cleanP1 || !cleanP2) return;
    const validDupr = parseOptionalDupr(editDraftDupr);

    let memberIndex = 0;
    let p1SavedId: string | undefined;
    let p2SavedId: string | undefined;

    setDraftPlayers((prev) =>
      prev.map((p) => {
        if (p.teamId !== editingDraftId) return p;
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

    if (p1SavedId || p2SavedId) {
      const nextSaved = savedPlayers.map((sp) => {
        if (sp.id === p1SavedId) {
          return { ...sp, name: cleanP1, dupr: validDupr, updatedAt: Date.now() };
        }
        if (sp.id === p2SavedId) {
          return { ...sp, name: cleanP2, dupr: validDupr, updatedAt: Date.now() };
        }
        return sp;
      });
      setSavedPlayers(nextSaved);
      persistSavedPlayers(nextSaved);
    }

    setEditingDraftId(null);
  };

  // Auto-scroll player roster box to bottom whenever a player/team is added
  useEffect(() => {
    if (draftPlayers.length > prevPlayerCountRef.current && rosterListRef.current) {
      const el = rosterListRef.current;
      requestAnimationFrame(() => {
        el.scrollTo({
          top: el.scrollHeight,
          behavior: 'smooth',
        });
      });
    }
    prevPlayerCountRef.current = draftPlayers.length;
  }, [draftPlayers.length]);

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

  const handleDeleteRecentSession = (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    const updated = removeRecentSessionFromStorage(code);
    setRecentSessions(updated);
  };

  // Switch between Rotating & Fixed partner modes cleanly
  const handlePartnerFormatChange = (nextFormat: PartnerFormat) => {
    setDraftPlayers([]);
    setEditingDraftId(null);
    setDraftMePlayerId(null);
    setNewName('');
    setNewPartnerName('');
    setNewDupr('');
    setModeMenuOpen(false);
    setHoveredMode(null);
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

  // Quick-add "Me" profile chip in Setup (works even if "Me" isn't in Saved Regulars)
  const handleQuickAddMeProfile = () => {
    if (!resolvedMeProfile) return;
    if (settings.partnerFormat === 'fixed') {
      if (!newName.trim()) {
        setNewName(resolvedMeProfile.name);
        if (resolvedMeProfile.dupr && !newDupr) {
          setNewDupr(resolvedMeProfile.dupr.toString());
        }
        return;
      }
      if (
        !newPartnerName.trim() &&
        newName.trim().toLowerCase() !== resolvedMeProfile.name.trim().toLowerCase()
      ) {
        const teamId = `team_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const firstSaved = savedPlayers.find(
          (item) => item.name.toLowerCase() === newName.trim().toLowerCase()
        );
        const teamDupr = parseOptionalDupr(newDupr) ?? resolvedMeProfile.dupr;
        const mePlayerId = `p_${Date.now()}_b_${Math.random().toString(36).slice(2, 5)}`;

        setDraftPlayers((prev) => [
          ...prev,
          {
            id: `p_${Date.now()}_a_${Math.random().toString(36).slice(2, 5)}`,
            name: newName.trim(),
            dupr: firstSaved?.dupr ?? teamDupr,
            active: true,
            teamId,
            savedId: firstSaved?.id,
          },
          {
            id: mePlayerId,
            name: resolvedMeProfile.name,
            dupr: resolvedMeProfile.dupr ?? teamDupr,
            active: true,
            teamId,
            savedId: resolvedMeProfile.savedId,
          },
        ]);
        setDraftMePlayerId(mePlayerId);
        setNewName('');
        setNewPartnerName('');
        setNewDupr('');
      }
      return;
    }

    const alreadyAdded = draftPlayers.some(
      (p) =>
        (resolvedMeProfile.savedId && p.savedId === resolvedMeProfile.savedId) ||
        p.name.trim().toLowerCase() === resolvedMeProfile.name.trim().toLowerCase()
    );
    if (alreadyAdded) return;

    const newId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setDraftPlayers((prev) => [
      ...prev,
      {
        id: newId,
        name: resolvedMeProfile.name,
        dupr: resolvedMeProfile.dupr,
        active: true,
        savedId: resolvedMeProfile.savedId,
      },
    ]);
    setDraftMePlayerId(newId);
  };

  // Quick-add a saved player chip in Setup
  const handleQuickAddSavedPlayer = (sp: SavedPlayer) => {
    if (editingSavedId === sp.id) return;
    if (settings.partnerFormat === 'fixed') {
      if (!newName.trim()) {
        setNewName(sp.name);
        if (sp.dupr && !newDupr) setNewDupr(sp.dupr.toString());
        return;
      }
      if (!newPartnerName.trim() && newName.trim().toLowerCase() !== sp.name.toLowerCase()) {
        const teamId = `team_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const firstSaved = savedPlayers.find(
          (item) => item.name.toLowerCase() === newName.trim().toLowerCase()
        );
        const teamDupr = parseOptionalDupr(newDupr) ?? sp.dupr;

        setDraftPlayers((prev) => [
          ...prev,
          {
            id: `p_${Date.now()}_a_${Math.random().toString(36).slice(2, 5)}`,
            name: newName.trim(),
            dupr: firstSaved?.dupr ?? teamDupr,
            active: true,
            teamId,
            savedId: firstSaved?.id,
          },
          {
            id: `p_${Date.now()}_b_${Math.random().toString(36).slice(2, 5)}`,
            name: sp.name,
            dupr: sp.dupr ?? teamDupr,
            active: true,
            teamId,
            savedId: sp.id,
          },
        ]);
        setNewName('');
        setNewPartnerName('');
        setNewDupr('');
        return;
      }
      return;
    }

    const alreadyAdded = draftPlayers.some(
      (p) => p.savedId === sp.id || p.name.toLowerCase() === sp.name.toLowerCase()
    );
    if (alreadyAdded) return;

    const newId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setDraftPlayers((prev) => [
      ...prev,
      {
        id: newId,
        name: sp.name,
        dupr: sp.dupr,
        active: true,
        savedId: sp.id,
      },
    ]);
    if (sp.isMe && !draftMePlayerId) {
      setDraftMePlayerId(newId);
    }
  };

  // Add single player OR fixed partner pair in setup (does NOT auto-save to Saved Regulars)
  const handleAddDraftPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const validDupr = parseOptionalDupr(newDupr);

    if (settings.partnerFormat === 'fixed') {
      const trimmedPartner = newPartnerName.trim();
      if (!trimmedPartner) return;
      const existingSp1 = savedPlayers.find(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase()
      );
      const existingSp2 = savedPlayers.find(
        (s) => s.name.toLowerCase() === trimmedPartner.toLowerCase()
      );

      const teamId = `team_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setDraftPlayers((prev) => [
        ...prev,
        {
          id: `p_${Date.now()}_a_${Math.random().toString(36).slice(2, 5)}`,
          name: trimmed,
          dupr: validDupr,
          active: true,
          teamId,
          savedId: existingSp1?.id,
        },
        {
          id: `p_${Date.now()}_b_${Math.random().toString(36).slice(2, 5)}`,
          name: trimmedPartner,
          dupr: validDupr,
          active: true,
          teamId,
          savedId: existingSp2?.id,
        },
      ]);
      setNewName('');
      setNewPartnerName('');
      setNewDupr('');
      return;
    }

    const existingSp = savedPlayers.find(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );

    const newId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setDraftPlayers((prev) => [
      ...prev,
      {
        id: newId,
        name: trimmed,
        dupr: validDupr,
        active: true,
        savedId: existingSp?.id,
      },
    ]);
    setNewName('');
    setNewDupr('');
  };

  // Parse bulk paste (does NOT auto-save to Saved Regulars)
  const handleBulkImport = () => {
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (settings.partnerFormat === 'fixed') {
      const parsedPairs: Player[] = [];

      lines.forEach((line, i) => {
        const duprMatch = line.match(/^(.*?)\s+([2-8](?:\.\d{1,3})?)$/);
        const rawNames = duprMatch ? duprMatch[1].trim() : line;
        const duprVal = duprMatch ? Number(parseFloat(duprMatch[2]).toFixed(2)) : undefined;
        const parts = rawNames
          .split(/\s*(?:&|\/|\+|,|\band\b)\s*/i)
          .map((s) => s.trim())
          .filter(Boolean);

        if (parts.length >= 2) {
          const sp1 = savedPlayers.find(
            (s) => s.name.toLowerCase() === parts[0].toLowerCase()
          );
          const sp2 = savedPlayers.find(
            (s) => s.name.toLowerCase() === parts[1].toLowerCase()
          );
          const teamId = `team_${Date.now()}_${i}`;
          parsedPairs.push(
            {
              id: `p_${Date.now()}_${i}_a`,
              name: parts[0],
              dupr: duprVal,
              active: true,
              teamId,
              savedId: sp1?.id,
            },
            {
              id: `p_${Date.now()}_${i}_b`,
              name: parts[1],
              dupr: duprVal,
              active: true,
              teamId,
              savedId: sp2?.id,
            }
          );
        }
      });

      if (parsedPairs.length > 0) {
        setDraftPlayers((prev) => [...prev, ...parsedPairs]);
        setBulkText('');
        setShowBulkPaste(false);
      }
      return;
    }

    const parsed: Player[] = lines.map((line, i) => {
      const match = line.match(/^(.*?)\s+([2-8](?:\.\d{1,3})?)$/);
      const nameVal = match ? match[1].trim() : line;
      const duprVal = match ? Number(parseFloat(match[2]).toFixed(2)) : undefined;
      const existingSp = savedPlayers.find(
        (s) => s.name.toLowerCase() === nameVal.toLowerCase()
      );
      return {
        id: `p_${Date.now()}_${i}`,
        name: nameVal,
        dupr: duprVal,
        active: true,
        savedId: existingSp?.id,
      };
    });

    if (parsed.length > 0) {
      setDraftPlayers((prev) => [...prev, ...parsed]);
      setBulkText('');
      setShowBulkPaste(false);
    }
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

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    openSessionByCode(joinInput);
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

  // Group draft players into fixed teams for Setup preview
  const draftFixedTeams = useMemo(() => {
    const teams: Array<{ teamId: string; p1: Player; p2: Player }> = [];
    for (let i = 0; i + 1 < draftPlayers.length; i += 2) {
      teams.push({
        teamId: draftPlayers[i].teamId || `t_${i}`,
        p1: draftPlayers[i],
        p2: draftPlayers[i + 1],
      });
    }
    return teams;
  }, [draftPlayers]);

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

  const renderMeRemovalModal = () => (
    <AnimatePresence>
      {pendingMeRemoval && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setPendingMeRemoval(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={springSmooth}
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Remove "{pendingMeRemoval.playerName}" as Me?
                </h2>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  This player is currently marked as{' '}
                  <span className="font-semibold text-lime-300">Me</span>. Removing them will
                  also remove your{' '}
                  <span className="font-semibold text-white">career stats section</span> from
                  the home screen.
                </p>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingMeRemoval(null)}
                className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                Keep Player
              </button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => executeConfirmedMeRemoval(pendingMeRemoval)}
                className="flex-1 py-2.5 px-4 bg-rose-500 hover:bg-rose-400 text-white rounded-full text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                Confirm & Remove
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const renderUnmarkMeModal = () => (
    <AnimatePresence>
      {showUnmarkMeModal && resolvedMeProfile && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setShowUnmarkMeModal(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={springSmooth}
            onClick={(e) => e.stopPropagation()}
            className="relative bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowUnmarkMeModal(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 pr-6">
              <h2 className="text-base font-bold text-white tracking-tight">
                Unmark &ldquo;{resolvedMeProfile.name}&rdquo; as Me?
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                This will clear the career stats card on your home screen. Choose whether to keep{' '}
                <span className="font-semibold text-zinc-200">{resolvedMeProfile.name}</span> on
                your saved roster or delete them completely.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={handleUnmarkMeToRoster}
                className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-white/10 bg-zinc-950/70 hover:border-lime-400/45 hover:bg-zinc-800/80 text-left transition cursor-pointer"
              >
                <div className="mt-0.5 p-2 rounded-xl bg-lime-400/15 border border-lime-400/25 text-lime-400 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">
                    Unmark &amp; Move to Roster
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                    Removes &ldquo;Me&rdquo; tracking and keeps {resolvedMeProfile.name} in your
                    saved roster.
                  </div>
                </div>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={handleRemoveMeCompletely}
                className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] hover:border-rose-500/50 hover:bg-rose-500/[0.14] text-left transition cursor-pointer"
              >
                <div className="mt-0.5 p-2 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-400 shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-rose-300">
                    Remove Player Entirely
                  </div>
                  <div className="mt-0.5 text-xs text-rose-300/75 leading-relaxed">
                    Unmarks &ldquo;Me&rdquo; and permanently removes {resolvedMeProfile.name}{' '}
                    from your saved roster.
                  </div>
                </div>
              </motion.button>
            </div>

            <button
              type="button"
              onClick={() => setShowUnmarkMeModal(false)}
              className="w-full py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const shareUrl = session
    ? `${window.location.origin}${window.location.pathname}?code=${session.code}`
    : '';

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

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
        {renderMeRemovalModal()}

        {/* Manual Score Override Confirmation Modal */}
        <AnimatePresence>
          {pendingScoreOverride && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setPendingScoreOverride(null)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 8 }}
                transition={springSmooth}
                onClick={(e) => e.stopPropagation()}
                className="bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-lime-400/15 border border-lime-400/30 text-lime-300 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-lime-400">
                      Court {pendingScoreOverride.courtDisplay} • Manual Override
                    </div>
                    <h2 className="text-base font-bold text-white tracking-tight">
                      Finalize {pendingScoreOverride.scoreA}–{pendingScoreOverride.scoreB} Score?
                    </h2>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      This bypasses the <span className="text-zinc-200 font-semibold">{activeRuleSpec.shortLabel}</span> rule and counts this match as official in the leaderboard standings.
                    </p>
                  </div>
                </div>

                {/* Matchup & Score Preview Box */}
                <div className="p-3.5 rounded-2xl bg-zinc-950/80 border border-white/10 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate ${
                        pendingScoreOverride.scoreA > pendingScoreOverride.scoreB
                          ? 'font-bold text-white'
                          : 'text-zinc-400'
                      }`}
                    >
                      {pendingScoreOverride.teamANames}
                    </span>
                    <span
                      className={`font-mono text-sm font-extrabold px-2 py-0.5 rounded-lg ${
                        pendingScoreOverride.scoreA > pendingScoreOverride.scoreB
                          ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                          : 'text-zinc-400'
                      }`}
                    >
                      {pendingScoreOverride.scoreA}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate ${
                        pendingScoreOverride.scoreB > pendingScoreOverride.scoreA
                          ? 'font-bold text-white'
                          : 'text-zinc-400'
                      }`}
                    >
                      {pendingScoreOverride.teamBNames}
                    </span>
                    <span
                      className={`font-mono text-sm font-extrabold px-2 py-0.5 rounded-lg ${
                        pendingScoreOverride.scoreB > pendingScoreOverride.scoreA
                          ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                          : 'text-zinc-400'
                      }`}
                    >
                      {pendingScoreOverride.scoreB}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingScoreOverride(null)}
                    className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={handleConfirmScoreOverride}
                    className="flex-1 py-2.5 px-4 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer"
                  >
                    Confirm Override
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mid-Session Player / Team Removal Safeguard Modal */}
        <AnimatePresence>
          {pendingSessionRemoval && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setPendingSessionRemoval(null)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 8 }}
                transition={springSmooth}
                onClick={(e) => e.stopPropagation()}
                className="bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-white tracking-tight">
                      Remove {pendingSessionRemoval.displayName}?
                    </h2>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {pendingSessionRemoval.hasScoredMatches ? (
                        <>
                          Completed match scores stay on record so opponents&apos; standings remain
                          accurate, while{' '}
                          <span className="font-semibold text-white">
                            {pendingSessionRemoval.displayName}
                          </span>{' '}
                          is removed from the leaderboard and future rounds.
                        </>
                      ) : (
                        <>
                          This will remove{' '}
                          <span className="font-semibold text-white">
                            {pendingSessionRemoval.displayName}
                          </span>{' '}
                          from the session and update any unplayed matchups.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingSessionRemoval(null)}
                    className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs font-semibold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  {pendingSessionRemoval.hasScoredMatches && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = session.players.find((p) =>
                          pendingSessionRemoval.playerIds.includes(p.id)
                        );
                        setPendingSessionRemoval(null);
                        if (target && target.active) {
                          handleTogglePlayerActive(target);
                        }
                      }}
                      className="flex-1 py-2.5 px-4 bg-white/10 hover:bg-white/15 text-zinc-100 rounded-full text-xs font-semibold transition cursor-pointer"
                    >
                      Mark Resting
                    </button>
                  )}
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={handleConfirmRemoveSessionEntry}
                    className="flex-1 py-2.5 px-4 bg-rose-500 hover:bg-rose-400 text-white rounded-full text-xs font-bold transition cursor-pointer"
                  >
                    Remove
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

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

        {/* SPRING-ANIMATED FROSTED SHARE SHEET MODAL */}
        <AnimatePresence>
          {showShareModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setShowShareModal(false)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 10 }}
                transition={springSmooth}
                onClick={(e) => e.stopPropagation()}
                className="bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-5 shadow-2xl"
              >
                <div className="text-center space-y-1">
                  <h2 className="text-lg font-bold text-white tracking-tight">
                    Share Live Round Robin
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Scan the QR code or enter the room code to follow courts and standings live.
                  </p>
                </div>

                <div className="flex justify-center p-5 bg-white rounded-2xl mx-auto w-fit shadow-inner">
                  <QRCodeSVG value={shareUrl} size={164} />
                </div>

                <div className="text-center">
                  <div className="text-[11px] uppercase tracking-widest text-zinc-500 font-semibold">
                    Room Code
                  </div>
                  <div className="text-3xl font-mono font-black tracking-[0.2em] text-lime-400 mt-1">
                    {session.code}
                  </div>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={copyShareLink}
                    className="flex-1 py-3 px-4 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Copied!' : 'Copy Link'}</span>
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setShowShareModal(false)}
                    className="py-3 px-5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-sm font-semibold transition cursor-pointer"
                  >
                    Done
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: CREATE ROUND ROBIN SETUP SCREEN
  // ============================================================================
  if (view === 'setup') {
    const isFixed = settings.partnerFormat === 'fixed';
    const isKotc = settings.mode === 'king_of_the_court';
    const neededPlayers = Math.max(0, 4 - draftPlayers.length);
    const neededTeams = Math.max(0, 2 - draftFixedTeams.length);

    const visibleMatchmakingOptions = MATCHMAKING_OPTIONS.filter(
      (opt) => !(isFixed && opt.rotatingOnly)
    ).map((opt) =>
      opt.value === 'social_mix' && isFixed
        ? {
            ...opt,
            label: 'Standard Round Robin',
            description:
              'Rotates fixed partner teams fairly across courts so everyone plays a balanced slate of opponents.',
          }
        : opt
    );

    const selectedModeMeta =
      visibleMatchmakingOptions.find((o) => o.value === settings.mode) ||
      visibleMatchmakingOptions[0];

    // Check whether the resolved "Me" profile is already added to draftPlayers
    const isMeAlreadyInDraft = resolvedMeProfile
      ? draftPlayers.some(
          (dp) =>
            (resolvedMeProfile.savedId && dp.savedId === resolvedMeProfile.savedId) ||
            dp.name.trim().toLowerCase() === resolvedMeProfile.name.trim().toLowerCase()
        )
      : false;

    const showStandaloneMeChip = Boolean(resolvedMeProfile && !isMeAlreadyInDraft);

    // Filter saved players that aren't already in draftPlayers (and exclude duplicate if shown via standalone Me chip)
    const availableSavedPlayers = savedPlayers.filter(
      (sp) =>
        !(
          showStandaloneMeChip &&
          resolvedMeProfile &&
          (sp.id === resolvedMeProfile.savedId ||
            sp.name.trim().toLowerCase() === resolvedMeProfile.name.trim().toLowerCase())
        ) &&
        !draftPlayers.some(
          (dp) => dp.savedId === sp.id || dp.name.toLowerCase() === sp.name.toLowerCase()
        )
    );

    const quickAddCount =
      availableSavedPlayers.length + (showStandaloneMeChip ? 1 : 0);

    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: easeApple }}
        className="min-h-screen bg-zinc-950 text-zinc-100 py-6 px-4"
      >
        {renderMeRemovalModal()}

        <div className="max-w-xl mx-auto space-y-5">
          {/* Top Navigation Header */}
          <div className="flex items-center gap-3">
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={handleExitSetupToLanding}
              className="p-2.5 rounded-full bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
              title="Save draft & return home"
            >
              <ArrowLeft className="w-5 h-5" />
            </motion.button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                New Round Robin
              </h1>
              <p className="text-xs text-zinc-400">
                Add players, set your courts, and launch instantly.
              </p>
            </div>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm font-medium"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Elevated Setup Card */}
          <div className="bg-zinc-900/90 rounded-3xl border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl shadow-black/30">
            {/* Session Title & Courts Stepper */}
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Session Name
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Courts
                </label>
                <div className="flex items-center border border-white/10 bg-zinc-950 rounded-2xl overflow-hidden h-[46px]">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, courts: Math.max(1, s.courts - 1) }))
                    }
                    className="px-4 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer transition"
                  >
                    −
                  </motion.button>
                  <div className="flex-1 text-center font-bold text-sm text-white">
                    {settings.courts}
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, courts: Math.min(16, s.courts + 1) }))
                    }
                    className="px-4 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer transition"
                  >
                    +
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Optional Custom Court Numbers */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Court Numbers <span className="text-zinc-500 font-normal">(Optional)</span>
                </label>
                {isKotc && (
                  <span className="text-[11px] text-amber-300 font-medium">
                    1st court = Challenge Court
                  </span>
                )}
              </div>
              <input
                type="text"
                placeholder={`e.g. ${Array.from({ length: settings.courts }, (_, i) => i + 4).join(', ')} (defaults to 1–${settings.courts})`}
                value={courtNumbersInput}
                onChange={(e) => setCourtNumbersInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-lime-400"
              />
            </div>

            {/* Partner Format Segmented Pill (Rotating vs Fixed Partners) */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Partner Format
              </label>
              <div className="grid grid-cols-2 gap-1 bg-zinc-950 p-1 rounded-2xl border border-white/10">
                <button
                  type="button"
                  onClick={() => handlePartnerFormatChange('rotating')}
                  className={`py-2 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer ${
                    !isFixed
                      ? 'bg-zinc-800 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Rotating Partners
                </button>
                <button
                  type="button"
                  onClick={() => handlePartnerFormatChange('fixed')}
                  className={`py-2 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer ${
                    isFixed
                      ? 'bg-zinc-800 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Fixed Partners
                </button>
              </div>
            </div>

            {/* Smooth Animated Format & Rules Accordion */}
            <div
              className={`border border-white/10 rounded-2xl bg-zinc-950/60 ${
                modeMenuOpen || showSelectedModeTip ? 'overflow-visible' : 'overflow-hidden'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setShowRules(!showRules);
                  if (showRules) {
                    setModeMenuOpen(false);
                    setHoveredMode(null);
                    setShowSelectedModeTip(false);
                  }
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium text-zinc-200 hover:bg-white/[0.03] cursor-pointer transition"
              >
                <span className="inline-flex items-center gap-2.5">
                  <SlidersHorizontal className="w-4 h-4 text-lime-400" />
                  <span>Format & Customization Options</span>
                </span>
                <motion.div
                  animate={{ rotate: showRules ? 180 : 0 }}
                  transition={{ duration: 0.22, ease: easeApple }}
                >
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                </motion.div>
              </button>

              <AnimatePresence initial={false}>
                {showRules && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: easeApple }}
                    className={
                      modeMenuOpen || showSelectedModeTip ? 'overflow-visible' : 'overflow-hidden'
                    }
                  >
                    <div className="p-4 space-y-4 border-t border-white/10 text-sm bg-zinc-900/50 rounded-b-2xl">
                      <div className="grid sm:grid-cols-2 gap-3.5">
                        {/* Custom Matchmaking Mode Selector with Option Hover Tooltips */}
                        <div ref={modeDropdownRef} className="relative">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-xs font-medium text-zinc-400">
                              Matchmaking Mode
                            </label>
                            <div
                              className="relative"
                              onMouseEnter={() => setShowSelectedModeTip(true)}
                              onMouseLeave={() => setShowSelectedModeTip(false)}
                            >
                              <button
                                type="button"
                                onClick={() => setShowSelectedModeTip((v) => !v)}
                                className="text-zinc-500 hover:text-lime-400 transition cursor-pointer p-0.5 rounded-full"
                                aria-label="About selected matchmaking mode"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                              <AnimatePresence>
                                {showSelectedModeTip && selectedModeMeta && !modeMenuOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 4, scale: 0.97 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                    transition={{ duration: 0.16, ease: easeApple }}
                                    className="pointer-events-none absolute right-0 bottom-full mb-2 w-60 p-2.5 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-white/15 shadow-xl shadow-black/50 text-xs text-zinc-200 leading-relaxed z-40"
                                  >
                                    <div className="font-semibold text-lime-300 mb-0.5">
                                      {selectedModeMeta.label}
                                    </div>
                                    <p className="text-zinc-300">{selectedModeMeta.description}</p>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-haspopup="listbox"
                            aria-expanded={modeMenuOpen}
                            onClick={() => {
                              setModeMenuOpen((prev) => !prev);
                              setHoveredMode(null);
                              setShowSelectedModeTip(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 pl-3.5 pr-3 py-2.5 rounded-xl border bg-zinc-950 text-left text-zinc-100 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-lime-400 ${
                              modeMenuOpen
                                ? 'border-lime-400/60 ring-2 ring-lime-400/20'
                                : 'border-white/10 hover:border-white/20'
                            }`}
                          >
                            <span className="truncate">{selectedModeMeta?.label}</span>
                            <ChevronDown
                              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                                modeMenuOpen ? 'rotate-180 text-lime-400' : ''
                              }`}
                            />
                          </button>

                          <AnimatePresence>
                            {modeMenuOpen && (
                              <motion.div
                                role="listbox"
                                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                                transition={{ duration: 0.18, ease: easeApple }}
                                className="absolute left-0 right-0 mt-1.5 z-40 rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/70 p-1.5 space-y-1"
                              >
                                {visibleMatchmakingOptions.map((option) => {
                                  const isSelected = settings.mode === option.value;
                                  const isHovered = hoveredMode === option.value;

                                  return (
                                    <div
                                      key={option.value}
                                      className="relative"
                                      onMouseEnter={() => setHoveredMode(option.value)}
                                      onMouseLeave={() =>
                                        setHoveredMode((curr) =>
                                          curr === option.value ? null : curr
                                        )
                                      }
                                    >
                                      <button
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onFocus={() => setHoveredMode(option.value)}
                                        onBlur={() =>
                                          setHoveredMode((curr) =>
                                            curr === option.value ? null : curr
                                          )
                                        }
                                        onClick={() => {
                                          setSettings({
                                            ...settings,
                                            mode: option.value,
                                          });
                                          setModeMenuOpen(false);
                                          setHoveredMode(null);
                                        }}
                                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition cursor-pointer ${
                                          isSelected
                                            ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                                            : 'text-zinc-200 hover:bg-white/[0.06] border border-transparent'
                                        }`}
                                      >
                                        <span className="truncate">{option.label}</span>
                                        {isSelected && (
                                          <Check className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                                        )}
                                      </button>

                                      {/* Floating Hover/Focus Tooltip */}
                                      <AnimatePresence>
                                        {isHovered && (
                                          <motion.div
                                            initial={{ opacity: 0, y: 4, scale: 0.97 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                            transition={{ duration: 0.15, ease: easeApple }}
                                            className="pointer-events-none absolute left-0 sm:left-full sm:ml-2.5 bottom-full sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 mb-1.5 sm:mb-0 w-full sm:w-64 p-3 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-lime-400/35 shadow-2xl shadow-black/60 z-50"
                                          >
                                            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-lime-300 mb-1">
                                              <Info className="w-3 h-3 shrink-0" />
                                              <span className="truncate">{option.label}</span>
                                            </div>
                                            <p className="text-xs text-zinc-200 leading-relaxed">
                                              {option.description}
                                            </p>
                                          </motion.div>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                            Scoring Format
                          </label>
                          <div className="relative">
                            <select
                              value={settings.scoring}
                              onChange={(e) =>
                                setSettings({ ...settings, scoring: e.target.value as ScoringFormat })
                              }
                              className="w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                            >
                              <option value="11_win2">Game to 11 (Win by 2)</option>
                              <option value="11_cap">Game to 11 (Hard Cap)</option>
                              <option value="15_win2">Game to 15 (Win by 2)</option>
                              <option value="15_cap">Game to 15 (Hard Cap)</option>
                              <option value="21_win2">Game to 21 (Win by 2)</option>
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                          </div>
                        </div>
                      </div>

                      {isKotc && (
                        <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/25 text-xs text-amber-200/90 leading-relaxed">
                          Winners move up a court (winners on the Challenge Court stay on top);
                          losers move down a court (losers on the bottom court stay).{' '}
                          {isFixed
                            ? 'Fixed partners stay paired together as they move courts.'
                            : 'Partners split after every match and pair with new partners on their new court.'}
                        </div>
                      )}

                      {!isKotc && (
                        <div className="grid sm:grid-cols-2 gap-3.5 items-end">
                          <div
                            className={settings.roundMode === 'fixed_count' ? '' : 'sm:col-span-2'}
                          >
                            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                              Number of Rounds
                            </label>
                            <div className="relative">
                              <select
                                value={settings.roundMode}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    roundMode: e.target.value as RoundGenerationMode,
                                  })
                                }
                                className="w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                              >
                                <option value="endless">Round-by-Round (Endless)</option>
                                <option value="fixed_count">Fixed Number of Rounds</option>
                                <option value="all_combinations">
                                  {isFixed
                                    ? 'Full Round Robin (Play Every Team)'
                                    : 'All Partner Combinations'}
                                </option>
                              </select>
                              <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                            </div>
                          </div>

                          {settings.roundMode === 'fixed_count' && (
                            <div>
                              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                                Total Rounds
                              </label>
                              <div className="flex items-center border border-white/10 bg-zinc-950 rounded-xl overflow-hidden h-[42px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      targetRounds: Math.max(1, s.targetRounds - 1),
                                    }))
                                  }
                                  className="px-3.5 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer"
                                >
                                  −
                                </button>
                                <div className="flex-1 text-center font-bold text-sm text-white">
                                  {settings.targetRounds}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettings((s) => ({
                                      ...s,
                                      targetRounds: Math.min(25, s.targetRounds + 1),
                                    }))
                                  }
                                  className="px-3.5 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <label className="flex items-center justify-between pt-1 cursor-pointer">
                        <div>
                          <div className="font-medium text-zinc-200">Allow Crowd Score Entry</div>
                          <div className="text-xs text-zinc-400">
                            Let anyone with the room code submit or override court scores
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.crowdScoring}
                          onChange={(e) =>
                            setSettings({ ...settings, crowdScoring: e.target.checked })
                          }
                          className="w-5 h-5 accent-lime-400 rounded cursor-pointer"
                        />
                      </label>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Expandable / Collapsible Saved Regulars & "Me" Grid */}
            {!showBulkPaste && quickAddCount > 0 && (
              <div className="border border-white/10 rounded-2xl overflow-hidden bg-zinc-950/60">
                <button
                  type="button"
                  onClick={() => setShowSavedPlayersSection(!showSavedPlayersSection)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium text-zinc-200 hover:bg-white/[0.03] cursor-pointer transition"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Bookmark className="w-4 h-4 text-lime-400" />
                    <span>
                      Saved Players{showStandaloneMeChip ? ' & Me' : ''} ({quickAddCount})
                    </span>
                  </span>
                  <motion.div
                    animate={{ rotate: showSavedPlayersSection ? 180 : 0 }}
                    transition={{ duration: 0.22, ease: easeApple }}
                  >
                    <ChevronDown className="w-4 h-4 text-zinc-400" />
                  </motion.div>
                </button>

                <AnimatePresence initial={false}>
                  {showSavedPlayersSection && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: easeApple }}
                      className="overflow-hidden"
                    >
                      <div className="p-3.5 space-y-3 border-t border-white/10 bg-zinc-900/50">
                        <div className="text-[11px] text-zinc-400">
                          {isFixed
                            ? 'Tap two players to pair them into a fixed team.'
                            : 'Tap any tile to add them to the roster.'}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {/* Distinct "Me" Quick-Add Tile */}
                          {showStandaloneMeChip && resolvedMeProfile && (
                            <div
                              onClick={handleQuickAddMeProfile}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleQuickAddMeProfile();
                                }
                              }}
                              className="p-2.5 rounded-2xl border border-lime-400/60 bg-lime-400/20 hover:bg-lime-400/30 text-lime-100 shadow-sm shadow-lime-400/10 flex flex-col justify-between gap-1.5 transition cursor-pointer min-w-0"
                              title="Quick-add yourself to the roster"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-lime-400 text-zinc-950">
                                  <User className="w-2.5 h-2.5" /> Me
                                </span>
                                <button
                                  type="button"
                                  onClick={handleClearMeProfile}
                                  className="p-0.5 rounded-full text-lime-200/70 hover:text-rose-300 hover:bg-black/25 transition cursor-pointer"
                                  title="Clear saved Me profile"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="flex items-center justify-between gap-1 min-w-0">
                                <span className="text-xs font-bold truncate">
                                  {resolvedMeProfile.name}
                                </span>
                                {resolvedMeProfile.dupr && (
                                  <span className="text-[10px] font-mono text-lime-300/90 shrink-0">
                                    {resolvedMeProfile.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Standard Saved Regulars Grid Tiles */}
                          {availableSavedPlayers.map((sp) => (
                            <div
                              key={sp.id}
                              onClick={() => handleQuickAddSavedPlayer(sp)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleQuickAddSavedPlayer(sp);
                                }
                              }}
                              className={`p-2.5 rounded-2xl border flex flex-col justify-between gap-1.5 transition cursor-pointer min-w-0 ${
                                editingSavedId === sp.id
                                  ? 'bg-zinc-800 border-lime-400 text-white'
                                  : 'bg-zinc-950 border-white/10 text-zinc-300 hover:border-white/25 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <Plus className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => handleStartEditSavedPlayer(e, sp)}
                                    className="p-1 rounded-full text-zinc-500 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                    title={`Edit ${sp.name}`}
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleDeleteSavedPlayer(e, sp.id)}
                                    className="p-1 rounded-full text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                                    title={`Remove ${sp.name} from saved players`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-1 min-w-0">
                                <span className="text-xs font-semibold truncate">{sp.name}</span>
                                {sp.dupr && (
                                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                    {sp.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Inline Editor Bar for Selected Saved Regular */}
                        {editingSavedId && (
                          <form
                            onSubmit={handleSaveEditedSavedPlayer}
                            className="p-2.5 rounded-2xl bg-zinc-950 border border-lime-400/40 flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={editSavedName}
                              onChange={(e) => setEditSavedName(e.target.value)}
                              placeholder="Saved name"
                              className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                              autoFocus
                            />
                            <input
                              type="number"
                              step="0.01"
                              min="2.0"
                              max="8.0"
                              value={editSavedDupr}
                              onChange={(e) => setEditSavedDupr(e.target.value)}
                              placeholder="DUPR"
                              className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                            />
                            <button
                              type="button"
                              onClick={() => handleToggleSavedPlayerIsMe(editingSavedId)}
                              className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                                savedPlayers.find((s) => s.id === editingSavedId)?.isMe
                                  ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                  : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                              }`}
                            >
                              Me
                            </button>
                            <button
                              type="submit"
                              className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSavedId(null)}
                              className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Player / Fixed Team Roster Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Users className="w-3.5 h-3.5 text-lime-400" />{' '}
                  {isFixed
                    ? `Fixed Teams (${draftFixedTeams.length})`
                    : `Players (${draftPlayers.length})`}
                </label>
                <button
                  type="button"
                  onClick={() => setShowBulkPaste(!showBulkPaste)}
                  className="text-xs font-semibold text-lime-400 hover:text-lime-300 cursor-pointer"
                >
                  {showBulkPaste ? 'Single Entry' : 'Paste List from Text'}
                </button>
              </div>

              {showBulkPaste ? (
                <div className="space-y-2.5">
                  <textarea
                    rows={5}
                    placeholder={
                      isFixed
                        ? `One team per line (optional DUPR at end):\nAlex & Jordan 3.85\nTaylor & Casey 4.10\nMorgan & Riley`
                        : `One player per line (optional DUPR after name):\nAlex 3.85\nJordan 4.10\nTaylor`
                    }
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    className="w-full p-3.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={handleBulkImport}
                    className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-full cursor-pointer transition"
                  >
                    {isFixed ? 'Add Pasted Teams' : 'Add Pasted Players'}
                  </motion.button>
                </div>
              ) : isFixed ? (
                <form onSubmit={handleAddDraftPlayer} className="space-y-2">
                  <div className="flex items-center gap-2 w-full">
                    <input
                      type="text"
                      placeholder="Player 1"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                    <input
                      type="text"
                      placeholder="Player 2"
                      value={newPartnerName}
                      onChange={(e) => setNewPartnerName(e.target.value)}
                      className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                  </div>
                  <div className="flex items-center gap-2 w-full">
                    <input
                      type="number"
                      step="0.01"
                      min="2.0"
                      max="8.0"
                      placeholder="Team DUPR (opt)"
                      value={newDupr}
                      onChange={(e) => setNewDupr(e.target.value)}
                      className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="submit"
                      className="shrink-0 px-4 py-3 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-semibold text-sm inline-flex items-center gap-1 cursor-pointer transition"
                    >
                      <Plus className="w-4 h-4" /> Add Team
                    </motion.button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAddDraftPlayer} className="flex items-center gap-2 w-full">
                  <input
                    type="text"
                    placeholder="Player name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="2.0"
                    max="8.0"
                    placeholder="DUPR"
                    value={newDupr}
                    onChange={(e) => setNewDupr(e.target.value)}
                    className="w-20 sm:w-24 shrink-0 px-3 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    type="submit"
                    className="shrink-0 px-3.5 py-3 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-semibold text-sm inline-flex items-center gap-1 cursor-pointer transition"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </motion.button>
                </form>
              )}

              {/* Animated Auto-Scrolling Roster List with Manual Bookmark & Inline Editing */}
              {draftPlayers.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-white/10 bg-zinc-950/40">
                  <p className="text-sm text-zinc-400">
                    {isFixed ? (
                      <>
                        Add at least <span className="text-zinc-200 font-medium">2 teams</span> to
                        generate your first round.
                      </>
                    ) : (
                      <>
                        Add at least <span className="text-zinc-200 font-medium">4 players</span> to
                        generate your first round.
                      </>
                    )}
                  </p>
                </div>
              ) : (
                <div
                  ref={rosterListRef}
                  className="max-h-64 overflow-y-auto divide-y divide-white/5 border border-white/10 rounded-2xl bg-zinc-950/60"
                >
                  <AnimatePresence initial={false}>
                    {isFixed
                      ? draftFixedTeams.map((team, idx) => {
                          const isEditingThisTeam = editingDraftId === team.teamId;

                          if (isEditingThisTeam) {
                            return (
                              <form
                                key={team.teamId}
                                onSubmit={handleSaveEditDraftFixedTeam}
                                className="p-3 bg-zinc-900 space-y-2"
                              >
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={editDraftName}
                                    onChange={(e) => setEditDraftName(e.target.value)}
                                    placeholder="Player 1"
                                    className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                    autoFocus
                                  />
                                  <input
                                    type="text"
                                    value={editDraftPartnerName}
                                    onChange={(e) => setEditDraftPartnerName(e.target.value)}
                                    placeholder="Player 2"
                                    className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                  />
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="2.0"
                                    max="8.0"
                                    value={editDraftDupr}
                                    onChange={(e) => setEditDraftDupr(e.target.value)}
                                    placeholder="Team DUPR (opt)"
                                    className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                  />
                                  <button
                                    type="submit"
                                    className="px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingDraftId(null)}
                                    className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            );
                          }

                          return (
                            <motion.div
                              key={team.teamId}
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.2 }}
                              className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden gap-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-xs font-mono text-zinc-500 w-5 shrink-0">
                                  {idx + 1}.
                                </span>
                                <span className="font-medium text-zinc-100 truncate">
                                  {team.p1.name} & {team.p2.name}
                                </span>
                                {team.p1.dupr && (
                                  <span className="text-xs font-mono bg-lime-400/10 border border-lime-400/25 text-lime-300 px-2 py-0.5 rounded-md shrink-0">
                                    {team.p1.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStartEditDraftFixedTeam(team.teamId, team.p1, team.p2)
                                  }
                                  className="text-zinc-500 hover:text-white p-1 cursor-pointer transition"
                                  title="Edit team"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingDraftId === team.teamId) setEditingDraftId(null);
                                    setDraftPlayers((prev) =>
                                      prev.filter((item) => item.teamId !== team.teamId)
                                    );
                                  }}
                                  className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </motion.div>
                          );
                        })
                      : draftPlayers.map((p, idx) => {
                          const linkedSaved = findSavedMatch(p);
                          const isSavedRegular = Boolean(linkedSaved);
                          const isMe =
                            draftMePlayerId === p.id ||
                            Boolean(
                              linkedSaved?.isMe && (!draftMePlayerId || draftMePlayerId === p.id)
                            );
                          const isEditingThisDraft = editingDraftId === p.id;

                          if (isEditingThisDraft) {
                            return (
                              <form
                                key={p.id}
                                onSubmit={handleSaveEditDraftRotating}
                                className="p-3 bg-zinc-900 flex items-center gap-2"
                              >
                                <input
                                  type="text"
                                  value={editDraftName}
                                  onChange={(e) => setEditDraftName(e.target.value)}
                                  placeholder="Player name"
                                  className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                  autoFocus
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  min="2.0"
                                  max="8.0"
                                  value={editDraftDupr}
                                  onChange={(e) => setEditDraftDupr(e.target.value)}
                                  placeholder="DUPR"
                                  className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                />
                                <button
                                  type="submit"
                                  className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingDraftId(null)}
                                  className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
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
                              transition={{ duration: 0.2 }}
                              className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden gap-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-xs font-mono text-zinc-500 w-5 shrink-0">
                                  {idx + 1}.
                                </span>
                                <span className="font-medium text-zinc-100 truncate">{p.name}</span>
                                {p.dupr && (
                                  <span className="text-xs font-mono bg-lime-400/10 border border-lime-400/25 text-lime-300 px-2 py-0.5 rounded-md shrink-0">
                                    {p.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!isMe && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleManualSavePlayer(p, { isDraft: true })
                                    }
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
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleToggleDraftPlayerMe(p)}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                                    isMe
                                      ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                      : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                                  }`}
                                  title="Mark as Me to track your lifetime stats"
                                >
                                  {isMe ? 'Me' : 'Mark Me'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleStartEditDraftRotating(p)}
                                  className="text-zinc-500 hover:text-white p-1 cursor-pointer transition"
                                  title="Edit player"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isMe) {
                                      setPendingMeRemoval({
                                        kind: 'delete_draft_player',
                                        player: p,
                                        linkedSavedId: linkedSaved?.id,
                                        playerName: p.name,
                                      });
                                      return;
                                    }
                                    if (editingDraftId === p.id) setEditingDraftId(null);
                                    setDraftPlayers((prev) =>
                                      prev.filter((item) => item.id !== p.id)
                                    );
                                  }}
                                  className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </motion.div>
                          );
                        })}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Primary Pill CTA */}
            <motion.button
              whileHover={{ scale: draftPlayers.length >= 4 ? 1.01 : 1 }}
              whileTap={{ scale: draftPlayers.length >= 4 ? 0.98 : 1 }}
              type="button"
              disabled={loading || draftPlayers.length < 4}
              onClick={handleStartRoundRobin}
              className="w-full py-4 px-6 bg-lime-400 hover:bg-lime-300 disabled:opacity-40 disabled:hover:bg-lime-400 text-zinc-950 font-bold rounded-full shadow-lg shadow-lime-400/10 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>
                {loading
                  ? 'Creating Courts...'
                  : isFixed && neededTeams > 0
                  ? `Add ${neededTeams} More Team${neededTeams === 1 ? '' : 's'}`
                  : !isFixed && neededPlayers > 0
                  ? `Add ${neededPlayers} More Player${neededPlayers === 1 ? '' : 's'}`
                  : 'Start Round Robin'}
              </span>
            </motion.button>
          </div>
        </div>
      </motion.div>
    );
  }

  // ============================================================================
  // VIEW 3: ELEGANT DARK-MODE LANDING HUB (CREATE OR JOIN)
  // ============================================================================
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-center px-4 py-12 relative overflow-hidden">
      {renderMeRemovalModal()}
      {renderUnmarkMeModal()}

      {/* Subtle Breathing Ambient Radial Glow */}
      <motion.div
        animate={{
          opacity: [0.65, 1, 0.65],
          scale: [1, 1.06, 1],
        }}
        transition={{
          duration: 7,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[540px] h-[340px] bg-lime-400/10 blur-[120px] rounded-full"
      />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: easeApple }}
        className="max-w-md w-full mx-auto space-y-7 relative z-10"
      >
        {/* Hero Brand Mark */}
        <div className="text-center space-y-3">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: 0.05, ease: easeApple }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-lime-300 text-xs font-semibold tracking-wide"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Zero-Signup Pickleball Manager</span>
          </motion.div>
          <h1 className="flex justify-center pt-1">
            <img
              src="/tandem-text-logo.svg"
              alt="Tandem"
              className="h-32 sm:h-36 w-auto select-none"
            />
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 max-w-sm mx-auto leading-relaxed">
            Smart DUPR-aware matchups, real-time court boards, and live standings—no accounts required.
          </p>
        </div>

        {/* Personal Lifetime Stats Card (Shown only while "Me" exists and has completed games) */}
        <AnimatePresence>
          {lifetimeMeStats && resolvedMeProfile && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="p-4 rounded-3xl bg-zinc-900/90 border border-lime-400/25 shadow-lg shadow-black/25 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lime-400 min-w-0">
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{`${resolvedMeProfile.name}'s Stats`}</span>
                  {resolvedMeProfile.dupr !== undefined && (
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-zinc-300 shrink-0">
                      {resolvedMeProfile.dupr.toFixed(2)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-zinc-500 mr-0.5">
                    {lifetimeMeStats.sessionsCount} session
                    {lifetimeMeStats.sessionsCount === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUnmarkMeModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                    title="Unmark Me or remove player"
                  >
                    <UserMinus className="w-3 h-3 text-zinc-400" />
                    <span>Unmark</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMeStatsEditor}
                    aria-expanded={isEditingMeInStats}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                    title="Edit Me profile"
                  >
                    <Pencil className="w-3 h-3 text-lime-400" />
                    <span>Edit</span>
                    <ChevronDown
                      className={`w-3 h-3 text-zinc-400 transition-transform duration-200 ${
                        isEditingMeInStats ? 'rotate-180 text-lime-400' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-zinc-950/70 border border-white/5">
                  <div className="text-base sm:text-lg font-extrabold text-white">
                    {lifetimeMeStats.wins}-{lifetimeMeStats.losses}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Record
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-zinc-950/70 border border-white/5">
                  <div className="text-base sm:text-lg font-extrabold text-lime-400">
                    {lifetimeMeStats.winPct}%
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Win Rate
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-zinc-950/70 border border-white/5">
                  <div
                    className={`text-base sm:text-lg font-extrabold font-mono ${
                      lifetimeMeStats.pointDiff >= 0 ? 'text-zinc-100' : 'text-rose-400'
                    }`}
                  >
                    {lifetimeMeStats.pointDiff > 0
                      ? `+${lifetimeMeStats.pointDiff}`
                      : lifetimeMeStats.pointDiff}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Pt Diff
                  </div>
                </div>
              </div>

              {/* Collapsible Inline Editor for "Me" (Collapsed by default) */}
              <AnimatePresence initial={false}>
                {isEditingMeInStats && (
                  <motion.form
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: easeApple }}
                    onSubmit={handleSaveMeFromStatsCard}
                    className="overflow-hidden"
                  >
                    <div className="p-1 pt-3 mt-2.5 border-t border-white/10 flex items-center gap-2">
                      <input
                        type="text"
                        value={editMeName}
                        onChange={(e) => setEditMeName(e.target.value)}
                        placeholder="Your name"
                        className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                        autoFocus
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="2.0"
                        max="8.0"
                        value={editMeDupr}
                        onChange={(e) => setEditMeDupr(e.target.value)}
                        placeholder="DUPR"
                        className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                      />
                      <button
                        type="submit"
                        className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer transition"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingMeInStats(false)}
                        className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm text-center font-medium"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Action Cards */}
        <div className="space-y-3.5">
          {/* Continue In-Progress Round Robin Setup (Shown only when user backed out of setup) */}
          <AnimatePresence>
            {savedDraftSetup && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, height: 0, scale: 0.96 }}
                transition={springSmooth}
                onClick={handleResumeSavedDraft}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleResumeSavedDraft();
                  }
                }}
                className="group w-full p-4 rounded-3xl bg-lime-400/10 hover:bg-lime-400/15 border border-lime-400/35 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-lime-400/20 border border-lime-400/30 text-lime-300 flex items-center justify-center shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-lime-300">
                      Continue Setup
                    </div>
                    <div className="text-sm font-semibold text-white truncate">
                      {savedDraftSetup.title}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {savedDraftSetup.settings.partnerFormat === 'fixed'
                        ? `${Math.floor(savedDraftSetup.draftPlayers.length / 2)} team${
                            Math.floor(savedDraftSetup.draftPlayers.length / 2) === 1 ? '' : 's'
                          }`
                        : `${savedDraftSetup.draftPlayers.length} player${
                            savedDraftSetup.draftPlayers.length === 1 ? '' : 's'
                          }`}{' '}
                      • {savedDraftSetup.settings.courts} court
                      {savedDraftSetup.settings.courts === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs font-bold text-lime-300 px-2.5 py-1 rounded-full bg-lime-400/15">
                    Resume
                  </span>
                  <button
                    type="button"
                    onClick={handleDismissSavedDraft}
                    className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                    title="Discard saved draft"
                    aria-label="Discard saved draft"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Action 1: Create New Round Robin (Always starts fresh) */}
          <motion.button
            whileHover={{ scale: 1.015, y: -2 }}
            whileTap={{ scale: 0.985 }}
            transition={springSmooth}
            onClick={handleStartFreshSetup}
            className="w-full group text-left p-5 rounded-3xl bg-zinc-900/90 hover:bg-zinc-900 border border-white/10 hover:border-lime-400/40 shadow-xl shadow-black/30 transition-colors flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-base font-bold text-white group-hover:text-lime-300 transition-colors">
                <span>Create a Round Robin</span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400">
                Set up players, courts, and optional DUPR ratings in seconds.
              </p>
            </div>
            <div className="w-11 h-11 rounded-full bg-lime-400 text-zinc-950 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </div>
          </motion.button>

          {/* Divider */}
          <div className="flex items-center gap-3 px-2">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
              or join live
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {/* Action 2: Join Existing Room Code */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1, ease: easeApple }}
            className="p-5 rounded-3xl bg-zinc-900/90 border border-white/10 shadow-xl shadow-black/30 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Hash className="w-4 h-4 text-lime-400" />
              <span>Enter a Room Code</span>
            </div>

            <form onSubmit={handleJoinCode} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                placeholder="e.g. K7P9M2"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                className="min-w-0 flex-1 px-4 py-3 rounded-2xl bg-zinc-950 border border-white/10 font-mono font-bold tracking-widest uppercase text-base text-white placeholder:text-zinc-600 placeholder:font-sans placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-lime-400"
              />
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="submit"
                disabled={joinInput.trim().length < 4}
                className="shrink-0 px-5 py-3 rounded-2xl bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-30 font-bold text-sm inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <span>Join</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </form>
          </motion.div>
        </div>

        {/* Expandable/Collapsible Saved Roster Section (Only visible when saved players exist) */}
        <AnimatePresence>
          {savedPlayers.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: easeApple }}
              className="rounded-3xl bg-zinc-900/80 border border-white/10 overflow-hidden shadow-lg shadow-black/20"
            >
              <button
                type="button"
                onClick={() => {
                  setShowLandingRosterSection((v) => !v);
                  if (showLandingRosterSection) setEditingSavedId(null);
                }}
                aria-expanded={showLandingRosterSection}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-semibold text-zinc-100 hover:bg-white/[0.03] transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-lime-400" />
                  <span>Saved Roster</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
                    {savedPlayers.length}
                  </span>
                </span>
                <motion.div
                  animate={{ rotate: showLandingRosterSection ? 180 : 0 }}
                  transition={{ duration: 0.2, ease: easeApple }}
                >
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                </motion.div>
              </button>

              <AnimatePresence initial={false}>
                {showLandingRosterSection && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.24, ease: easeApple }}
                    className="overflow-hidden"
                  >
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-white/5 space-y-2">
                      <div className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-zinc-950/70 overflow-hidden">
                        {savedPlayers.map((sp) => {
                          const isEditingThis = editingSavedId === sp.id;

                          if (isEditingThis) {
                            return (
                              <form
                                key={sp.id}
                                onSubmit={handleSaveEditedSavedPlayer}
                                className="p-2.5 bg-zinc-900 flex items-center gap-2"
                              >
                                <input
                                  type="text"
                                  value={editSavedName}
                                  onChange={(e) => setEditSavedName(e.target.value)}
                                  placeholder="Player name"
                                  className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                  autoFocus
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  min="2.0"
                                  max="8.0"
                                  value={editSavedDupr}
                                  onChange={(e) => setEditSavedDupr(e.target.value)}
                                  placeholder="DUPR"
                                  className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                                />
                                <button
                                  type="submit"
                                  className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSavedId(null)}
                                  className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                                  title="Cancel edit"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            );
                          }

                          return (
                            <div
                              key={sp.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-zinc-100 truncate">
                                  {sp.name}
                                </span>
                                {sp.dupr !== undefined && (
                                  <span className="font-mono text-[11px] bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.5 rounded-md shrink-0">
                                    {sp.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleSavedPlayerIsMe(sp.id)}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                    sp.isMe
                                      ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                      : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                                  }`}
                                  title={
                                    sp.isMe
                                      ? 'Marked as Me'
                                      : `Mark ${sp.name} as Me`
                                  }
                                >
                                  {sp.isMe ? 'Me' : 'Mark Me'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleStartEditSavedPlayer(e, sp)}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                  title={`Edit ${sp.name}`}
                                  aria-label={`Edit ${sp.name}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteSavedPlayer(e, sp.id)}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                                  title={`Delete ${sp.name}`}
                                  aria-label={`Delete ${sp.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Recent Sessions Quick-Resume (Disappears automatically when empty) */}
        <AnimatePresence>
          {recentSessions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: easeApple }}
              className="space-y-2.5 pt-2 overflow-hidden"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 px-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Recent Sessions</span>
              </div>
              <div className="grid gap-2">
                <AnimatePresence initial={false}>
                  {recentSessions.map((item) => (
                    <motion.div
                      key={item.code}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, height: 0 }}
                      transition={{ duration: 0.2, ease: easeApple }}
                      onClick={() => openSessionByCode(item.code)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openSessionByCode(item.code);
                        }
                      }}
                      className="group w-full px-4 py-3 rounded-2xl bg-zinc-900/60 hover:bg-zinc-900 border border-white/5 hover:border-white/15 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-zinc-200 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {item.isHost ? 'Host session' : 'Viewer session'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-full bg-white/5 text-lime-300 border border-white/10">
                          {item.code}
                        </span>
                        <motion.button
                          whileTap={{ scale: 0.88 }}
                          type="button"
                          onClick={(e) => handleDeleteRecentSession(e, item.code)}
                          className="p-1.5 rounded-full text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
                          title="Remove from recent sessions"
                          aria-label={`Remove ${item.title} from recent sessions`}
                        >
                          <X className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile PWA Install Prompt (Android native install / iOS Share -> Add to Home Screen) */}
        <InstallPrompt />
      </motion.div>
    </div>
  );
}