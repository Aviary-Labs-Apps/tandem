import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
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
  Sparkles,
  Trash2,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import {
  MatchmakingMode,
  Player,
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
import { calculateLeaderboard, generateNextRound } from './engine/matchmaker';

export default function App() {
  // Routing state via URL query (?code=XXXXXX)
  const initialCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('code')?.toUpperCase() || '';
  }, []);

  const [activeCode, setActiveCode] = useState<string>(initialCode);
  const [joinInput, setJoinInput] = useState<string>('');
  const [session, setSession] = useState<TournamentSession | null>(null);
  const [loading, setLoading] = useState<boolean>(!!initialCode);
  const [error, setError] = useState<string>('');

  // Setup state (before creating session)
  const [title, setTitle] = useState('Tandem Open Play');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([
    { id: 'p1', name: 'Alex', dupr: 3.75, active: true },
    { id: 'p2', name: 'Jordan', dupr: 3.5, active: true },
    { id: 'p3', name: 'Taylor', dupr: 4.0, active: true },
    { id: 'p4', name: 'Sam', dupr: 3.6, active: true },
    { id: 'p5', name: 'Casey', active: true },
    { id: 'p6', name: 'Morgan', dupr: 3.85, active: true },
    { id: 'p7', name: 'Riley', dupr: 3.4, active: true },
    { id: 'p8', name: 'Quinn', dupr: 3.9, active: true },
  ]);
  const [newName, setNewName] = useState('');
  const [newDupr, setNewDupr] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showRules, setShowRules] = useState(false);

  const [settings, setSettings] = useState<SessionSettings>({
    courts: 2,
    mode: 'balanced_dupr',
    scoring: '11_win2',
    crowdScoring: false,
  });

  // Active Tournament UI state
  const [activeTab, setActiveTab] = useState<'courts' | 'standings' | 'players'>('courts');
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number>(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);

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
          return;
        }
        setSession(data);
        setSelectedRoundIdx((prev) =>
          data.rounds.length > 0 ? Math.min(prev, data.rounds.length - 1) : 0
        );
      },
      (err) => {
        setLoading(false);
        setError(err.message);
      }
    );

    return () => unsub();
  }, [activeCode]);

  // Keep selected round synced when new round is added
  useEffect(() => {
    if (session && session.rounds.length > 0) {
      setSelectedRoundIdx(session.rounds.length - 1);
    }
  }, [session?.rounds.length]);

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

  // Parse bulk paste (e.g. "Minh 3.45" or "Sarah")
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
      setDraftPlayers(parsed);
      setBulkText('');
      setShowBulkPaste(false);
    }
  };

  // Create session & generate Round 1
  const handleStartRoundRobin = async () => {
    if (draftPlayers.length < 4) {
      setError('Add at least 4 players to start a doubles round robin.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const round1 = generateNextRound(draftPlayers, [], settings.courts, settings.mode);
      const created = await createSession({
        title: title.trim() || 'Tandem Round Robin',
        settings,
        players: draftPlayers,
        rounds: [round1],
      });

      const newUrl = `${window.location.pathname}?code=${created.code}`;
      window.history.pushState({}, '', newUrl);
      setActiveCode(created.code);
      setSession(created);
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
    setSession(nextSession); // Optimistic UI update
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
  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinInput.trim().toUpperCase();
    if (!cleaned) return;
    const newUrl = `${window.location.pathname}?code=${cleaned}`;
    window.history.pushState({}, '', newUrl);
    setActiveCode(cleaned);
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
  // VIEW 1: ACTIVE TOURNAMENT DASHBOARD (COURTS / STANDINGS / ROSTER)
  // ============================================================================
  if (activeCode && session) {
    const currentRound = session.rounds[selectedRoundIdx];

    return (
      <div className="min-h-screen bg-stone-50 text-slate-900 pb-24">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-slate-900 text-base sm:text-lg truncate max-w-[190px] sm:max-w-xs">
                  {session.title}
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-lime-100 text-lime-900 border border-lime-300">
                  {session.code}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                {isHost ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" /> Host Mode
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Eye className="w-3.5 h-3.5" /> Live Spectator View
                  </span>
                )}
                <span>•</span>
                <span>{session.players.filter((p) => p.active).length} Active Players</span>
              </div>
            </div>

            <button
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium px-3.5 py-2 rounded-xl transition cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-lime-400" />
              <span>Share</span>
            </button>
          </div>

          {/* 3-Tab Navigation */}
          <div className="max-w-3xl mx-auto grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl mt-3">
            <button
              onClick={() => setActiveTab('courts')}
              className={`py-1.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'courts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Courts ({session.rounds.length})
            </button>
            <button
              onClick={() => setActiveTab('standings')}
              className={`py-1.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'standings'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Leaderboard
            </button>
            <button
              onClick={() => setActiveTab('players')}
              className={`py-1.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'players'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Players ({session.players.length})
            </button>
          </div>
        </header>

        <main className="max-w-3xl mx-auto px-4 pt-4">
          {/* TAB 1: COURTS & MATCHUPS */}
          {activeTab === 'courts' && currentRound && (
            <div className="space-y-4">
              {/* Round Selector Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {session.rounds.map((r, idx) => (
                  <button
                    key={r.roundNumber}
                    onClick={() => setSelectedRoundIdx(idx)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      selectedRoundIdx === idx
                        ? 'bg-slate-900 text-lime-400'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    Round {r.roundNumber}
                  </button>
                ))}
              </div>

              {/* Court Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                {currentRound.matches.map((match) => {
                  const pA1 = playerLookup[match.teamA[0]];
                  const pA2 = playerLookup[match.teamA[1]];
                  const pB1 = playerLookup[match.teamB[0]];
                  const pB2 = playerLookup[match.teamB[1]];
                  const aWon =
                    match.scoreA !== null && match.scoreB !== null && match.scoreA > match.scoreB;
                  const bWon =
                    match.scoreA !== null && match.scoreB !== null && match.scoreB > match.scoreA;

                  return (
                    <div
                      key={match.id}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                    >
                      {/* Court Header */}
                      <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-lime-400">
                          Court {match.court}
                        </span>
                        {match.completed && (
                          <span className="text-[11px] font-medium bg-white/10 px-2 py-0.5 rounded-full text-slate-200">
                            Final
                          </span>
                        )}
                      </div>

                      <div className="p-4 space-y-3">
                        {/* Team A Row */}
                        <div
                          className={`flex items-center justify-between p-2.5 rounded-xl border ${
                            aWon
                              ? 'bg-lime-50/70 border-lime-300'
                              : 'bg-slate-50 border-slate-100'
                          }`}
                        >
                          <div className="space-y-1">
                            {[pA1, pA2].map((p, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <span className="font-semibold text-sm text-slate-900">
                                  {p?.name || 'Unknown'}
                                </span>
                                {p?.dupr && (
                                  <span className="text-[11px] font-mono bg-white border border-slate-200 text-slate-600 px-1.5 rounded">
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
                            placeholder="-"
                            value={match.scoreA ?? ''}
                            onChange={(e) =>
                              handleScoreChange(selectedRoundIdx, match.id, 'A', e.target.value)
                            }
                            className="w-14 h-12 text-center text-xl font-bold rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-lime-500 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </div>

                        {/* Team B Row */}
                        <div
                          className={`flex items-center justify-between p-2.5 rounded-xl border ${
                            bWon
                              ? 'bg-lime-50/70 border-lime-300'
                              : 'bg-slate-50 border-slate-100'
                          }`}
                        >
                          <div className="space-y-1">
                            {[pB1, pB2].map((p, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <span className="font-semibold text-sm text-slate-900">
                                  {p?.name || 'Unknown'}
                                </span>
                                {p?.dupr && (
                                  <span className="text-[11px] font-mono bg-white border border-slate-200 text-slate-600 px-1.5 rounded">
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
                            placeholder="-"
                            value={match.scoreB ?? ''}
                            onChange={(e) =>
                              handleScoreChange(selectedRoundIdx, match.id, 'B', e.target.value)
                            }
                            className="w-14 h-12 text-center text-xl font-bold rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-lime-500 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Sitting Out / Byes Bar */}
              {currentRound.byes.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-800 mr-1">
                    Sitting Out / On Deck:
                  </span>
                  {currentRound.byes.map((id) => (
                    <span
                      key={id}
                      className="px-2.5 py-1 bg-white border border-amber-200 rounded-lg text-xs font-semibold text-amber-950"
                    >
                      {playerLookup[id]?.name}
                    </span>
                  ))}
                </div>
              )}

              {/* Host Sticky Next Round CTA */}
              {isHost && selectedRoundIdx === session.rounds.length - 1 && (
                <button
                  onClick={handleGenerateNextRound}
                  className="w-full py-3.5 px-5 bg-lime-400 hover:bg-lime-300 text-slate-950 font-bold rounded-2xl shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>Generate Round {session.rounds.length + 1}</span>
                </button>
              )}
            </div>
          )}

          {/* TAB 2: LEADERBOARD */}
          {activeTab === 'standings' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-slate-200 text-xs uppercase tracking-wider">
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-3">Player</th>
                      <th className="py-3 px-3 text-center">W-L</th>
                      <th className="py-3 px-3 text-center">Win %</th>
                      <th className="py-3 px-3 text-right">+/-</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {leaderboard.map((row, idx) => (
                      <tr key={row.playerId} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-400">
                          {idx === 0 && row.gamesPlayed > 0 ? '🥇' : idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{row.name}</div>
                          {row.dupr && (
                            <div className="text-[11px] text-slate-500 font-mono">
                              DUPR {row.dupr.toFixed(2)}
                              {row.duprDelta !== undefined && row.gamesPlayed > 0 && (
                                <span
                                  className={`ml-1.5 font-semibold ${
                                    row.duprDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  ({row.duprDelta >= 0 ? '+' : ''}
                                  {row.duprDelta.toFixed(2)})
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-medium">
                          {row.wins}-{row.losses}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-900">
                          {Math.round(row.winPct * 100)}%
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold ${
                            row.pointDiff > 0
                              ? 'text-emerald-600'
                              : row.pointDiff < 0
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: DYNAMIC ROSTER MANAGEMENT */}
          {activeTab === 'players' && (
            <div className="space-y-4">
              {isHost && (
                <form
                  onSubmit={handleAddLatePlayer}
                  className="bg-white p-4 rounded-2xl border border-slate-200 flex gap-2"
                >
                  <input
                    type="text"
                    placeholder="Late arrival name..."
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-lime-500"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="2"
                    max="8"
                    placeholder="DUPR"
                    value={newDupr}
                    onChange={(e) => setNewDupr(e.target.value)}
                    className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-lime-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {session.players.map((p) => (
                  <div key={p.id} className="p-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`font-semibold text-sm ${
                          p.active ? 'text-slate-900' : 'text-slate-400 line-through'
                        }`}
                      >
                        {p.name}
                      </span>
                      {p.dupr && (
                        <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                          {p.dupr.toFixed(2)}
                        </span>
                      )}
                    </div>

                    {isHost ? (
                      <button
                        onClick={() => handleTogglePlayerActive(p.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          p.active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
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
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {p.active ? 'Playing' : 'Resting'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* SHARE MODAL */}
        {showShareModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-5 shadow-xl">
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Share Live Round Robin</h2>
                <p className="text-xs text-slate-500">
                  Players can scan or enter the code to follow courts & standings live.
                </p>
              </div>

              <div className="flex justify-center p-4 bg-stone-50 rounded-2xl border border-slate-200">
                <QRCodeSVG value={shareUrl} size={160} />
              </div>

              <div className="text-center">
                <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Room Code
                </div>
                <div className="text-3xl font-mono font-black tracking-widest text-slate-900 mt-0.5">
                  {session.code}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={copyShareLink}
                  className="flex-1 py-2.5 px-4 bg-slate-900 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-800 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-lime-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Link Copied!' : 'Copy Viewer Link'}</span>
                </button>
                <button
                  onClick={() => setShowShareModal(false)}
                  className="py-2.5 px-4 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: ZERO-SIGNUP SETUP & JOIN SCREEN
  // ============================================================================
  return (
    <div className="min-h-screen bg-stone-50 text-slate-900 py-8 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-lime-200/80 text-lime-950 text-xs font-bold mb-2">
              <Trophy className="w-3.5 h-3.5" /> Zero-Signup Round Robin
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Tandem
            </h1>
          </div>

          {/* Join Existing Session Box */}
          <form onSubmit={handleJoinCode} className="flex items-center gap-1.5">
            <input
              type="text"
              maxLength={6}
              placeholder="CODE"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
              className="w-24 px-3 py-2 text-center font-mono font-bold uppercase text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-lime-500"
            />
            <button
              type="submit"
              className="p-2.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 cursor-pointer"
              title="Join Room"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
            {error}
          </div>
        )}

        {/* Main Setup Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          {/* Session Name & Courts Count */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Session Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-lime-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Courts
              </label>
              <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, courts: Math.max(1, s.courts - 1) }))
                  }
                  className="px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
                >
                  -
                </button>
                <div className="flex-1 text-center font-bold text-sm">{settings.courts}</div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, courts: Math.min(16, s.courts + 1) }))
                  }
                  className="px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Expandable Format & Rules Drawer */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRules(!showRules)}
              className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-slate-500" />
                Format & Customization Options
              </span>
              <span className="text-xs text-slate-500">{showRules ? 'Hide' : 'Customize'}</span>
            </button>

            {showRules && (
              <div className="p-4 space-y-4 bg-white border-t border-slate-200 text-sm">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Matchmaking Style
                    </label>
                    <select
                      value={settings.mode}
                      onChange={(e) =>
                        setSettings({ ...settings, mode: e.target.value as MatchmakingMode })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="balanced_dupr">DUPR Balanced Teams</option>
                      <option value="tiered_dupr">DUPR Grouped Courts</option>
                      <option value="social_mix">Pure Social Mix</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Scoring Format
                    </label>
                    <select
                      value={settings.scoring}
                      onChange={(e) =>
                        setSettings({ ...settings, scoring: e.target.value as ScoringFormat })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="11_win2">Game to 11 (Win by 2)</option>
                      <option value="11_cap">Game to 11 (Hard Cap)</option>
                      <option value="15_win2">Game to 15 (Win by 2)</option>
                      <option value="15_cap">Game to 15 (Hard Cap)</option>
                      <option value="21_win2">Game to 21 (Win by 2)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800">Allow Crowd Score Entry</div>
                    <div className="text-xs text-slate-500">
                      Anyone with the room code can enter court scores
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.crowdScoring}
                    onChange={(e) =>
                      setSettings({ ...settings, crowdScoring: e.target.checked })
                    }
                    className="w-5 h-5 accent-lime-500 rounded"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Player Roster Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Users className="w-3.5 h-3.5" /> Players ({draftPlayers.length})
              </label>
              <button
                type="button"
                onClick={() => setShowBulkPaste(!showBulkPaste)}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                {showBulkPaste ? 'Single Entry' : 'Paste List from Text'}
              </button>
            </div>

            {showBulkPaste ? (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  placeholder={`One player per line (optional DUPR after name):\nAlex 3.85\nJordan 4.10\nTaylor`}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-lime-500"
                />
                <button
                  type="button"
                  onClick={handleBulkImport}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Replace Roster with Pasted List
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddDraftPlayer} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Player name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-lime-500"
                />
                <input
                  type="number"
                  step="0.01"
                  min="2.0"
                  max="8.0"
                  placeholder="DUPR (opt)"
                  value={newDupr}
                  onChange={(e) => setNewDupr(e.target.value)}
                  className="w-28 px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-lime-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold text-sm inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add
                </button>
              </form>
            )}

            {/* Player Pills List */}
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
              {draftPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className="px-3.5 py-2.5 flex items-center justify-between text-sm bg-white"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-slate-400 w-5">{idx + 1}.</span>
                    <span className="font-semibold text-slate-900">{p.name}</span>
                    {p.dupr && (
                      <span className="text-xs font-mono bg-lime-50 border border-lime-200 text-lime-900 px-1.5 py-0.5 rounded">
                        {p.dupr.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftPlayers((prev) => prev.filter((item) => item.id !== p.id))
                    }
                    className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Primary Start Button */}
          <button
            type="button"
            disabled={loading || draftPlayers.length < 4}
            onClick={handleStartRoundRobin}
            className="w-full py-3.5 px-5 bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-slate-950 font-extrabold rounded-2xl shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{loading ? 'Creating Courts...' : 'Start Round Robin'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}