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
} from 'lucide-react';
import {
  MatchmakingMode,
  Player,
  RoundGenerationMode,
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

function getRecentSessions(): RecentSession[] {
  try {
    const raw = localStorage.getItem('tandem_recent_sessions');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentSession(entry: RecentSession) {
  try {
    const existing = getRecentSessions().filter((item) => item.code !== entry.code);
    const updated = [entry, ...existing].slice(0, 4);
    localStorage.setItem('tandem_recent_sessions', JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

function removeRecentSessionFromStorage(code: string): RecentSession[] {
  try {
    const updated = getRecentSessions().filter((item) => item.code !== code);
    localStorage.setItem('tandem_recent_sessions', JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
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

  // Setup state (starts clean with empty player list)
  const [title, setTitle] = useState('Open Play Round Robin');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);
  const [newName, setNewName] = useState('');
  const [newDupr, setNewDupr] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showRules, setShowRules] = useState(false);

  const rosterListRef = useRef<HTMLDivElement | null>(null);
  const prevPlayerCountRef = useRef<number>(0);

  const [settings, setSettings] = useState<SessionSettings>({
    courts: 2,
    mode: 'balanced_dupr',
    scoring: '11_win2',
    roundMode: 'endless',
    targetRounds: 6,
    crowdScoring: false,
  });

  // Active Tournament UI state
  const [activeTab, setActiveTab] = useState<'courts' | 'standings' | 'players'>('courts');
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number>(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);

  // Auto-scroll player roster box to bottom whenever a player is added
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
    if (session && session.rounds.length > 0 && session.settings.roundMode === 'endless') {
      setSelectedRoundIdx(session.rounds.length - 1);
    }
  }, [session?.rounds.length, session?.settings.roundMode]);

  const handleReturnHome = () => {
    window.history.pushState({}, '', window.location.pathname);
    setActiveCode('');
    setSession(null);
    setError('');
    setView('landing');
  };

  const handleDeleteRecentSession = (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    const updated = removeRecentSessionFromStorage(code);
    setRecentSessions(updated);
  };

  // Add single player in setup
  const handleAddDraftPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const parsedDupr = parseFloat(newDupr);
    const validDupr =
      !isNaN(parsedDupr) && parsedDupr >= 2.0 && parsedDupr <= 8.0
        ? Number(parsedDupr.toFixed(2))
        : undefined;

    setDraftPlayers((prev) => [
      ...prev,
      {
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        dupr: validDupr,
        active: true,
      },
    ]);
    setNewName('');
    setNewDupr('');
  };

  // Parse bulk paste (e.g. "Alex 3.85" or "Jordan")
  const handleBulkImport = () => {
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: Player[] = lines.map((line, i) => {
      const match = line.match(/^(.*?)\s+([2-8](?:\.\d{1,3})?)$/);
      if (match) {
        return {
          id: `p_${Date.now()}_${i}`,
          name: match[1].trim(),
          dupr: Number(parseFloat(match[2]).toFixed(2)),
          active: true,
        };
      }
      return {
        id: `p_${Date.now()}_${i}`,
        name: line,
        active: true,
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
      setError('Add at least 4 players to start a doubles round robin.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const initialRounds = generateInitialRounds(
        draftPlayers,
        settings.courts,
        settings.mode,
        settings.roundMode,
        settings.targetRounds
      );
      const created = await createSession({
        title: title.trim() || 'Tandem Round Robin',
        settings,
        players: draftPlayers,
        rounds: initialRounds,
      });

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

  // Update score in active session
  const handleScoreChange = async (
    roundIndex: number,
    matchId: string,
    team: 'A' | 'B',
    value: string
  ) => {
    if (!session || !canEditScores) return;
    const num = value === '' ? null : Math.max(0, Math.min(99, parseInt(value, 10) || 0));

    const updatedRounds = session.rounds.map((r, rIdx) => {
      if (rIdx !== roundIndex) return r;
      return {
        ...r,
        matches: r.matches.map((m) => {
          if (m.id !== matchId) return m;
          const nextA = team === 'A' ? num : m.scoreA;
          const nextB = team === 'B' ? num : m.scoreB;
          return {
            ...m,
            scoreA: nextA,
            scoreB: nextB,
            completed: nextA !== null && nextB !== null && nextA !== nextB,
          };
        }),
      };
    });

    const nextSession = { ...session, rounds: updatedRounds };
    setSession(nextSession);
    await syncSession(nextSession);
  };

  // Generate next round
  const handleGenerateNextRound = async () => {
    if (!session || !isHost) return;
    const nextRound = generateNextRound(
      session.players,
      session.rounds,
      session.settings.courts,
      session.settings.mode
    );
    const nextSession = {
      ...session,
      rounds: [...session.rounds, nextRound],
    };
    setSession(nextSession);
    setSelectedRoundIdx(nextSession.rounds.length - 1);
    await syncSession(nextSession);
  };

  // Toggle player active/resting mid-session
  const handleTogglePlayerActive = async (playerId: string) => {
    if (!session || !isHost) return;
    const updatedPlayers = session.players.map((p) =>
      p.id === playerId ? { ...p, active: !p.active } : p
    );
    const nextSession = { ...session, players: updatedPlayers };
    setSession(nextSession);
    await syncSession(nextSession);
  };

  // Add late player mid-session
  const handleAddLatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !isHost || !newName.trim()) return;
    const parsedDupr = parseFloat(newDupr);
    const validDupr =
      !isNaN(parsedDupr) && parsedDupr >= 2.0 && parsedDupr <= 8.0
        ? Number(parsedDupr.toFixed(2))
        : undefined;

    const newPlayer: Player = {
      id: `p_${Date.now()}`,
      name: newName.trim(),
      dupr: validDupr,
      active: true,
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

    const tabs = [
      { id: 'courts' as const, label: `Courts (${session.rounds.length})` },
      { id: 'standings' as const, label: 'Leaderboard' },
      { id: 'players' as const, label: `Players (${session.players.length})` },
    ];

    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-28">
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
                <div className="flex items-center gap-2 text-xs text-zinc-400 mt-0.5">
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
                  <span>{session.players.filter((p) => p.active).length} active</span>
                </div>
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 text-white text-sm font-medium px-3.5 py-2 rounded-full border border-white/10 transition cursor-pointer"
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
                {/* Round Selector Chips */}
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

                {/* Staggered Elevated Court Cards */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {currentRound.matches.map((match, matchIdx) => {
                    const pA1 = playerLookup[match.teamA[0]];
                    const pA2 = playerLookup[match.teamA[1]];
                    const pB1 = playerLookup[match.teamB[0]];
                    const pB2 = playerLookup[match.teamB[1]];
                    const aWon =
                      match.scoreA !== null && match.scoreB !== null && match.scoreA > match.scoreB;
                    const bWon =
                      match.scoreA !== null && match.scoreB !== null && match.scoreB > match.scoreA;
                    const servingTeam = match.firstServe || 'A';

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
                        className="bg-zinc-900/90 rounded-3xl border border-white/10 shadow-lg shadow-black/20 overflow-hidden"
                      >
                        {/* Court Card Header */}
                        <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                          <span className="text-xs font-bold uppercase tracking-wider text-lime-400">
                            Court {match.court}
                          </span>
                          <AnimatePresence>
                            {match.completed && (
                              <motion.span
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.85 }}
                                className="text-[11px] font-medium bg-white/10 px-2.5 py-0.5 rounded-full text-zinc-300"
                              >
                                Final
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
                              {[pA1, pA2].map((p, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <span
                                    className={`font-medium text-sm transition-colors ${
                                      aWon ? 'text-white font-semibold' : 'text-zinc-200'
                                    }`}
                                  >
                                    {p?.name || 'Unknown'}
                                  </span>
                                  {p?.dupr && (
                                    <span className="text-[11px] font-mono bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.2 rounded-md">
                                      {p.dupr.toFixed(2)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>

                            <input
                              type="number"
                              inputMode="numeric"
                              disabled={!canEditScores}
                              placeholder="–"
                              value={match.scoreA ?? ''}
                              onChange={(e) =>
                                handleScoreChange(selectedRoundIdx, match.id, 'A', e.target.value)
                              }
                              className="w-14 h-12 text-center text-xl font-bold rounded-2xl border border-white/15 bg-zinc-900 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-lime-400 focus:border-transparent disabled:opacity-75 transition"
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
                              {[pB1, pB2].map((p, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <span
                                    className={`font-medium text-sm transition-colors ${
                                      bWon ? 'text-white font-semibold' : 'text-zinc-200'
                                    }`}
                                  >
                                    {p?.name || 'Unknown'}
                                  </span>
                                  {p?.dupr && (
                                    <span className="text-[11px] font-mono bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.2 rounded-md">
                                      {p.dupr.toFixed(2)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>

                            <input
                              type="number"
                              inputMode="numeric"
                              disabled={!canEditScores}
                              placeholder="–"
                              value={match.scoreB ?? ''}
                              onChange={(e) =>
                                handleScoreChange(selectedRoundIdx, match.id, 'B', e.target.value)
                              }
                              className="w-14 h-12 text-center text-xl font-bold rounded-2xl border border-white/15 bg-zinc-900 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-lime-400 focus:border-transparent disabled:opacity-75 transition"
                            />
                          </div>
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
                        className="px-3 py-1 bg-zinc-800 border border-white/10 rounded-full text-xs font-medium text-zinc-200"
                      >
                        {playerLookup[id]?.name}
                      </span>
                    ))}
                  </motion.div>
                )}

                {/* Host Next Round Pill CTA (Text Only) */}
                {isHost && selectedRoundIdx === session.rounds.length - 1 && (
                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleGenerateNextRound}
                    className="w-full py-3.5 px-6 bg-lime-400 hover:bg-lime-300 text-zinc-950 font-bold rounded-full shadow-lg shadow-lime-400/10 flex items-center justify-center transition cursor-pointer"
                  >
                    Generate Round {session.rounds.length + 1}
                  </motion.button>
                )}
              </motion.div>
            )}

            {/* TAB 2: LEADERBOARD WITH FLUID RANK REORDERING */}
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
                        <th className="py-3.5 px-3 text-center font-semibold">W-L</th>
                        <th className="py-3.5 px-3 text-center font-semibold">Win %</th>
                        <th className="py-3.5 px-4 text-right font-semibold">+/-</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-sm">
                      {leaderboard.map((row, idx) => (
                        <motion.tr
                          layout
                          transition={springSmooth}
                          key={row.playerId}
                          className="hover:bg-white/[0.03]"
                        >
                          <td className="py-3.5 px-4 font-bold text-zinc-500">
                            {idx === 0 && row.gamesPlayed > 0 ? '🥇' : idx + 1}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-zinc-100">{row.name}</div>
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
                          <td className="py-3.5 px-3 text-center font-medium text-zinc-300">
                            {row.wins}-{row.losses}
                          </td>
                          <td className="py-3.5 px-3 text-center font-bold text-white">
                            {Math.round(row.winPct * 100)}%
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
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {/* TAB 3: DYNAMIC ROSTER MANAGEMENT */}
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
                    className="bg-zinc-900/90 p-3.5 rounded-3xl border border-white/10 flex gap-2"
                  >
                    <input
                      type="text"
                      placeholder="Add late player..."
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="2"
                      max="8"
                      placeholder="DUPR"
                      value={newDupr}
                      onChange={(e) => setNewDupr(e.target.value)}
                      className="w-20 px-3 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    />
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="submit"
                      className="px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-2xl text-sm font-bold cursor-pointer transition"
                    >
                      Add
                    </motion.button>
                  </form>
                )}

                <div className="bg-zinc-900/90 rounded-3xl border border-white/10 divide-y divide-white/5 overflow-hidden">
                  <AnimatePresence initial={false}>
                    {session.players.map((p) => (
                      <motion.div
                        key={p.id}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22 }}
                        className="p-4 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`font-medium text-sm transition-colors ${
                              p.active ? 'text-zinc-100' : 'text-zinc-500 line-through'
                            }`}
                          >
                            {p.name}
                          </span>
                          {p.dupr && (
                            <span className="text-xs font-mono bg-white/5 border border-white/10 text-zinc-400 px-2 py-0.5 rounded-md">
                              {p.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>

                        {isHost ? (
                          <motion.button
                            whileTap={{ scale: 0.93 }}
                            onClick={() => handleTogglePlayerActive(p.id)}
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
                      </motion.div>
                    ))}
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
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: easeApple }}
        className="min-h-screen bg-zinc-950 text-zinc-100 py-6 px-4"
      >
        <div className="max-w-xl mx-auto space-y-5">
          {/* Top Navigation Header */}
          <div className="flex items-center gap-3">
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={handleReturnHome}
              className="p-2.5 rounded-full bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
              title="Back"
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

            {/* Smooth Animated Format & Rules Accordion */}
            <div className="border border-white/10 rounded-2xl overflow-hidden bg-zinc-950/60">
              <button
                type="button"
                onClick={() => setShowRules(!showRules)}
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
                    className="overflow-hidden"
                  >
                    <div className="p-4 space-y-4 border-t border-white/10 text-sm bg-zinc-900/50">
                      <div className="grid sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                            Matchmaking Mode
                          </label>
                          <select
                            value={settings.mode}
                            onChange={(e) =>
                              setSettings({ ...settings, mode: e.target.value as MatchmakingMode })
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                          >
                            <option value="balanced_dupr">DUPR Balanced Teams</option>
                            <option value="tiered_dupr">DUPR Grouped Courts</option>
                            <option value="social_mix">Pure Social Mix</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                            Scoring Format
                          </label>
                          <select
                            value={settings.scoring}
                            onChange={(e) =>
                              setSettings({ ...settings, scoring: e.target.value as ScoringFormat })
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                          >
                            <option value="11_win2">Game to 11 (Win by 2)</option>
                            <option value="11_cap">Game to 11 (Hard Cap)</option>
                            <option value="15_win2">Game to 15 (Win by 2)</option>
                            <option value="15_cap">Game to 15 (Hard Cap)</option>
                            <option value="21_win2">Game to 21 (Win by 2)</option>
                          </select>
                        </div>
                      </div>

                      {/* Round Generation Schedule Customization */}
                      <div className="grid sm:grid-cols-2 gap-3.5 items-end">
                        <div className={settings.roundMode === 'fixed_count' ? '' : 'sm:col-span-2'}>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                            Number of Rounds
                          </label>
                          <select
                            value={settings.roundMode}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                roundMode: e.target.value as RoundGenerationMode,
                              })
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                          >
                            <option value="endless">Round-by-Round (Endless)</option>
                            <option value="fixed_count">Fixed Number of Rounds</option>
                            <option value="all_combinations">All Partner Combinations</option>
                          </select>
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

                      <label className="flex items-center justify-between pt-1 cursor-pointer">
                        <div>
                          <div className="font-medium text-zinc-200">Allow Crowd Score Entry</div>
                          <div className="text-xs text-zinc-400">
                            Let anyone with the room code submit court scores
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

            {/* Player Roster Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Users className="w-3.5 h-3.5 text-lime-400" /> Players ({draftPlayers.length})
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
                    placeholder={`One player per line (optional DUPR after name):\nAlex 3.85\nJordan 4.10\nTaylor`}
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
                    Add Pasted Players
                  </motion.button>
                </div>
              ) : (
                <form onSubmit={handleAddDraftPlayer} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Player name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="flex-1 px-4 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="2.0"
                    max="8.0"
                    placeholder="DUPR"
                    value={newDupr}
                    onChange={(e) => setNewDupr(e.target.value)}
                    className="w-24 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    type="submit"
                    className="px-4 py-3 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-semibold text-sm inline-flex items-center gap-1 cursor-pointer transition"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </motion.button>
                </form>
              )}

              {/* Animated Auto-Scrolling Player Roster List */}
              {draftPlayers.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-white/10 bg-zinc-950/40">
                  <p className="text-sm text-zinc-400">
                    Add at least <span className="text-zinc-200 font-medium">4 players</span> to
                    generate your first round.
                  </p>
                </div>
              ) : (
                <div
                  ref={rosterListRef}
                  className="max-h-64 overflow-y-auto divide-y divide-white/5 border border-white/10 rounded-2xl bg-zinc-950/60"
                >
                  <AnimatePresence initial={false}>
                    {draftPlayers.map((p, idx) => (
                      <motion.div
                        key={p.id}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-mono text-zinc-500 w-5">{idx + 1}.</span>
                          <span className="font-medium text-zinc-100">{p.name}</span>
                          {p.dupr && (
                            <span className="text-xs font-mono bg-lime-400/10 border border-lime-400/25 text-lime-300 px-2 py-0.5 rounded-md">
                              {p.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPlayers((prev) => prev.filter((item) => item.id !== p.id))
                          }
                          className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </motion.div>
                    ))}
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
                  : draftPlayers.length < 4
                  ? `Add ${4 - draftPlayers.length} More Player${
                      4 - draftPlayers.length === 1 ? '' : 's'
                    }`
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
        className="max-w-md w-full mx-auto space-y-8 relative z-10"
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
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
            Tandem
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 max-w-sm mx-auto leading-relaxed">
            Smart DUPR-aware matchups, real-time court boards, and live standings—no accounts required.
          </p>
        </div>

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
        <div className="space-y-4">
          {/* Action 1: Create New Round Robin */}
          <motion.button
            whileHover={{ scale: 1.015, y: -2 }}
            whileTap={{ scale: 0.985 }}
            transition={springSmooth}
            onClick={() => {
              setError('');
              setView('setup');
            }}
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
                className="flex-1 px-4 py-3 rounded-2xl bg-zinc-950 border border-white/10 font-mono font-bold tracking-widest uppercase text-base text-white placeholder:text-zinc-600 placeholder:font-sans placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-lime-400"
              />
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="submit"
                disabled={joinInput.trim().length < 4}
                className="px-5 py-3 rounded-2xl bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-30 font-bold text-sm inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <span>Join</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </form>
          </motion.div>
        </div>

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
      </motion.div>
    </div>
  );
}