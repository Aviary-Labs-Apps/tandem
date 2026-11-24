import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Share2,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { easeApple } from '../../constants/ui';
import { useLocalProfileContext } from '../../context/LocalProfileContext';
import { CareerStatKey, DEFAULT_HIGHLIGHTED_STATS } from '../../utils/storage';
import { ShareCareerStatsModal } from '../modals/ShareCareerStatsModal';

export interface LifetimeStats {
  wins: number;
  losses: number;
  games: number;
  winPct: number;
  pointDiff: number;
  avgPointDiff: number;
  pointsFor: number;
  sessionsCount: number;
  firstPlaceFinishes: number;
  podiumFinishes: number;
  clutchWins: number;
  clutchGames: number;
  clutchWinPct: number | null;
  currentStreak: number;
  bestStreak: number;
}

const CAREER_STAT_OPTIONS: {
  key: CareerStatKey;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'record', label: 'Win-Loss Record', shortLabel: 'Record' },
  { key: 'winPct', label: 'Win Rate %', shortLabel: 'Win Rate' },
  { key: 'pointDiff', label: 'Point Diff (+/-)', shortLabel: 'Pt Diff' },
  { key: 'firstPlace', label: '1st Place Finishes', shortLabel: '1st Place' },
  { key: 'podiums', label: 'Podiums (Top 3)', shortLabel: 'Podiums' },
  { key: 'sessions', label: 'Sessions Played', shortLabel: 'Sessions' },
  { key: 'avgPointDiff', label: 'Avg Pt Diff / Game', shortLabel: 'Avg Diff' },
  { key: 'clutchWinPct', label: 'Clutch Win % (by 2)', shortLabel: 'Clutch %' },
  { key: 'currentStreak', label: 'Current Streak', shortLabel: 'Streak' },
  { key: 'bestStreak', label: 'Best Win Streak', shortLabel: 'Best Streak' },
  { key: 'pointsFor', label: 'Total Points Scored', shortLabel: 'Total Pts' },
];

export function LifetimeStatsCard() {
  const {
    canonicalMePlayer,
    lifetimeMeStats,
    highlightedStats,
    updateHighlightedStats,
    handleUpdateMeProfile,
    setShowUnmarkMeModal,
  } = useLocalProfileContext();

  const [isEditing, setIsEditing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [editName, setEditName] = useState(canonicalMePlayer?.name ?? '');
  const [editDupr, setEditDupr] = useState(
    canonicalMePlayer?.dupr !== undefined ? String(canonicalMePlayer.dupr) : ''
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setEditName(canonicalMePlayer?.name ?? '');
    setEditDupr(
      canonicalMePlayer?.dupr !== undefined
        ? String(canonicalMePlayer.dupr)
        : ''
    );
  }, [canonicalMePlayer?.name, canonicalMePlayer?.dupr]);

  if (!canonicalMePlayer || !lifetimeMeStats) return null;

  const visibleKeys: CareerStatKey[] =
    highlightedStats.length > 0 ? highlightedStats : DEFAULT_HIGHLIGHTED_STATS;

  const handleToggleStat = (key: CareerStatKey) => {
    if (visibleKeys.includes(key)) {
      if (visibleKeys.length <= 1) return;
      updateHighlightedStats(visibleKeys.filter((k) => k !== key));
      return;
    }
    if (visibleKeys.length >= 3) return;
    updateHighlightedStats([...visibleKeys, key]);
  };

  const formatStatValue = (key: CareerStatKey): string => {
    switch (key) {
      case 'record':
        return `${lifetimeMeStats.wins}-${lifetimeMeStats.losses}`;
      case 'winPct':
        return `${lifetimeMeStats.winPct}%`;
      case 'pointDiff':
        return lifetimeMeStats.pointDiff > 0
          ? `+${lifetimeMeStats.pointDiff}`
          : `${lifetimeMeStats.pointDiff}`;
      case 'firstPlace':
        return `${lifetimeMeStats.firstPlaceFinishes}`;
      case 'podiums':
        return `${lifetimeMeStats.podiumFinishes}`;
      case 'sessions':
        return `${lifetimeMeStats.sessionsCount}`;
      case 'avgPointDiff':
        return lifetimeMeStats.avgPointDiff > 0
          ? `+${lifetimeMeStats.avgPointDiff.toFixed(1)}`
          : lifetimeMeStats.avgPointDiff.toFixed(1);
      case 'clutchWinPct':
        return lifetimeMeStats.clutchWinPct !== null
          ? `${lifetimeMeStats.clutchWinPct}%`
          : '—';
      case 'currentStreak':
        return lifetimeMeStats.currentStreak > 0
          ? `W${lifetimeMeStats.currentStreak}`
          : '0';
      case 'bestStreak':
        return `${lifetimeMeStats.bestStreak}`;
      case 'pointsFor':
        return `${lifetimeMeStats.pointsFor}`;
    }
  };

  const getValueColor = (key: CareerStatKey): string => {
    if (key === 'winPct') {
      return lifetimeMeStats.winPct >= 50 ? 'text-lime-400' : 'text-zinc-200';
    }
    if (key === 'pointDiff') {
      if (lifetimeMeStats.pointDiff > 0) return 'text-lime-400';
      if (lifetimeMeStats.pointDiff < 0) return 'text-rose-400';
      return 'text-zinc-200';
    }
    if (key === 'avgPointDiff') {
      if (lifetimeMeStats.avgPointDiff > 0) return 'text-lime-400';
      if (lifetimeMeStats.avgPointDiff < 0) return 'text-rose-400';
      return 'text-zinc-200';
    }
    if (key === 'currentStreak' && lifetimeMeStats.currentStreak > 0) {
      return 'text-lime-400';
    }
    return 'text-zinc-100';
  };

  const handleSaveProfile = () => {
    const cleanName = editName.trim();
    if (!cleanName) return;
    const parsed = parseFloat(editDupr);
    const validDupr =
      !isNaN(parsed) && parsed >= 2.0 && parsed <= 8.0
        ? Number(parsed.toFixed(2))
        : undefined;
    handleUpdateMeProfile(cleanName, validDupr);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleUnmarkFromDrawer = () => {
    setIsEditing(false);
    setShowUnmarkMeModal(true);
  };

  const profileDirty =
    editName.trim() !== canonicalMePlayer.name ||
    editDupr !==
      (canonicalMePlayer.dupr !== undefined
        ? String(canonicalMePlayer.dupr)
        : '');

  return (
    <>
      <ShareCareerStatsModal
        isOpen={showShareModal}
        playerName={canonicalMePlayer.name}
        playerDupr={canonicalMePlayer.dupr}
        stats={lifetimeMeStats}
        highlightedStats={visibleKeys}
        onClose={() => setShowShareModal(false)}
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: easeApple }}
        className="bg-zinc-900/90 backdrop-blur-xl rounded-3xl p-4 sm:p-5 border border-lime-400/25 shadow-xl space-y-3.5"
      >
        {/* Header: Single-Row Name/DUPR + Share & Edit Pills */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <UserCheck className="w-4 h-4 text-lime-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-lime-300 truncate">
              {canonicalMePlayer.name}&apos;s Stats
            </span>
            {canonicalMePlayer.dupr !== undefined && (
              <span className="text-[11px] font-mono bg-white/10 text-zinc-200 px-1.5 py-0.5 rounded shrink-0">
                {canonicalMePlayer.dupr.toFixed(2)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-lime-400/15 text-lime-300 hover:bg-lime-400/25 border border-lime-400/30 transition-colors cursor-pointer"
              title="Share career stats card"
            >
              <Share2 className="w-3 h-3" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              aria-expanded={isEditing}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                isEditing
                  ? 'bg-lime-400 text-zinc-950 border-lime-400'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-white/10'
              }`}
            >
              <Pencil className="w-3 h-3" />
              <span>{isEditing ? 'Done' : 'Edit'}</span>
              {isEditing ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {/* Highlighted Stats Grid */}
        <div
          className={`grid gap-2.5 ${
            visibleKeys.length === 1
              ? 'grid-cols-1'
              : visibleKeys.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          }`}
        >
          {visibleKeys.map((key) => {
            const meta = CAREER_STAT_OPTIONS.find((opt) => opt.key === key);
            return (
              <div
                key={key}
                className="bg-zinc-950/75 rounded-2xl px-3 py-2.5 border border-white/5 flex flex-col items-center justify-center text-center"
              >
                <span
                  className={`text-lg sm:text-xl font-bold font-mono tracking-tight ${getValueColor(
                    key
                  )}`}
                >
                  {formatStatValue(key)}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mt-0.5">
                  {meta?.shortLabel ?? key}
                </span>
              </div>
            );
          })}
        </div>

        {/* Expandable Edit Drawer: Profile Details + Stat Selection + Unmark */}
        <AnimatePresence>
          {isEditing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: easeApple }}
              className="overflow-hidden"
            >
              <div className="pt-3 border-t border-white/10 space-y-3.5">
                {/* Inline Profile Name & DUPR Editor */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Your Profile
                    </span>
                    {savedNotice && (
                      <span className="text-[11px] font-semibold text-lime-400 flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        Saved
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Your name"
                      className="flex-1 min-w-0 bg-zinc-950 text-zinc-100 placeholder-zinc-500 px-3 py-2 rounded-xl border border-white/10 focus:outline-none focus:ring-2 focus:ring-lime-400/50 text-xs font-medium"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="2.0"
                      max="8.0"
                      value={editDupr}
                      onChange={(e) => setEditDupr(e.target.value)}
                      placeholder="DUPR"
                      className="w-20 bg-zinc-950 text-zinc-100 placeholder-zinc-500 px-2.5 py-2 rounded-xl border border-white/10 focus:outline-none focus:ring-2 focus:ring-lime-400/50 text-xs font-mono text-center"
                    />
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      disabled={!editName.trim() || !profileDirty}
                      className="px-3 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold text-xs transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Highlighted Metrics Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Highlighted Metrics
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {visibleKeys.length}/3 selected
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {CAREER_STAT_OPTIONS.map((opt) => {
                      const selected = visibleKeys.includes(opt.key);
                      const disabled =
                        (!selected && visibleKeys.length >= 3) ||
                        (selected && visibleKeys.length <= 1);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleToggleStat(opt.key)}
                          className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border text-left transition-all cursor-pointer ${
                            selected
                              ? 'bg-lime-400/15 border-lime-400/50 text-lime-200'
                              : disabled
                                ? 'bg-zinc-950/40 border-white/5 text-zinc-600 cursor-not-allowed'
                                : 'bg-zinc-950/70 border-white/10 text-zinc-300 hover:border-white/20'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Unmark "Me" Action */}
                <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-400">
                    Stop tracking career stats for {canonicalMePlayer.name}
                  </span>
                  <button
                    type="button"
                    onClick={handleUnmarkFromDrawer}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 transition-colors cursor-pointer shrink-0"
                    title="Unmark Me and reset career stats"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    <span>Unmark &ldquo;Me&rdquo;</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  );
}
