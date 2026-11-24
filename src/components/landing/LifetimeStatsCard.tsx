import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UserCheck,
  UserMinus,
  ChevronDown,
  ChevronUp,
  Check,
  Share2,
  Pencil,
} from 'lucide-react';
import {
  LifetimeStatKey,
  LifetimeStats,
  ALL_LIFETIME_STAT_KEYS,
  LIFETIME_STAT_META,
} from '../../types';
import { easeApple } from '../../constants/ui';
import { ShareCardModal } from '../share/ShareCardModal';
import { useLocalProfileContext } from '../../context/LocalProfileContext';

interface LifetimeStatsCardProps {
  stats: LifetimeStats;
  highlightedStats: LifetimeStatKey[];
  onToggleStat: (key: LifetimeStatKey) => void;
  onUnmarkMe: () => void;
}

export function LifetimeStatsCard({
  stats,
  highlightedStats,
  onToggleStat,
  onUnmarkMe,
}: LifetimeStatsCardProps) {
  const { mePlayer, handleUpdateMeProfile } = useLocalProfileContext();
  const [isEditing, setIsEditing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [editName, setEditName] = useState(mePlayer?.name || '');
  const [editRating, setEditRating] = useState(
    mePlayer?.rating !== undefined ? String(mePlayer.rating) : ''
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setEditName(mePlayer?.name || '');
    setEditRating(
      mePlayer?.rating !== undefined ? String(mePlayer.rating) : ''
    );
  }, [mePlayer?.name, mePlayer?.rating]);

  if (!mePlayer) return null;

  const visibleKeys =
    highlightedStats.length > 0
      ? highlightedStats
      : (['record', 'winRate', 'pointDiff'] as LifetimeStatKey[]);

  const formatStatValue = (key: LifetimeStatKey): string => {
    switch (key) {
      case 'record':
        return `${stats.wins}-${stats.losses}`;
      case 'winRate':
        return stats.gamesPlayed > 0
          ? `${Math.round((stats.wins / stats.gamesPlayed) * 100)}%`
          : '0%';
      case 'pointDiff':
        return stats.pointDiff > 0
          ? `+${stats.pointDiff}`
          : `${stats.pointDiff}`;
      case 'gamesPlayed':
        return `${stats.gamesPlayed}`;
      case 'sessionsPlayed':
        return `${stats.sessionsPlayed}`;
      case 'pointsFor':
        return `${stats.pointsFor}`;
      case 'pointsAgainst':
        return `${stats.pointsAgainst}`;
      case 'avgPointsFor':
        return stats.gamesPlayed > 0
          ? (stats.pointsFor / stats.gamesPlayed).toFixed(1)
          : '0.0';
      case 'avgPointsAgainst':
        return stats.gamesPlayed > 0
          ? (stats.pointsAgainst / stats.gamesPlayed).toFixed(1)
          : '0.0';
      case 'currentStreak': {
        if (stats.currentStreak > 0) return `W${stats.currentStreak}`;
        if (stats.currentStreak < 0)
          return `L${Math.abs(stats.currentStreak)}`;
        return '-';
      }
      case 'bestWinStreak':
        return `${stats.bestWinStreak}`;
      default:
        return '-';
    }
  };

  const getValueColor = (key: LifetimeStatKey): string => {
    if (key === 'winRate') {
      const rate = stats.gamesPlayed > 0 ? stats.wins / stats.gamesPlayed : 0;
      return rate >= 0.5 ? 'text-lime-400' : 'text-zinc-200';
    }
    if (key === 'pointDiff') {
      if (stats.pointDiff > 0) return 'text-lime-400';
      if (stats.pointDiff < 0) return 'text-rose-400';
      return 'text-zinc-200';
    }
    if (key === 'currentStreak') {
      if (stats.currentStreak > 0) return 'text-lime-400';
      if (stats.currentStreak < 0) return 'text-rose-400';
      return 'text-zinc-200';
    }
    return 'text-zinc-100';
  };

  const handleSaveProfile = () => {
    const trimmedName = editName.trim();
    if (!trimmedName) return;
    const parsed = parseFloat(editRating);
    const validRating =
      !isNaN(parsed) && parsed >= 1.0 && parsed <= 8.0
        ? Math.round(parsed * 100) / 100
        : undefined;
    handleUpdateMeProfile(trimmedName, validRating);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleUnmarkFromDrawer = () => {
    setIsEditing(false);
    onUnmarkMe();
  };

  const profileDirty =
    editName.trim() !== mePlayer.name ||
    editRating !==
      (mePlayer.rating !== undefined ? String(mePlayer.rating) : '');

  return (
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
            {mePlayer.name}&apos;s Stats
          </span>
          {mePlayer.rating !== undefined && (
            <span className="text-[11px] font-mono bg-white/10 text-zinc-200 px-1.5 py-0.5 rounded shrink-0">
              {mePlayer.rating.toFixed(2)}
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
          const meta = LIFETIME_STAT_META[key];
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
                {meta.shortLabel}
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
                    min="1.0"
                    max="8.0"
                    value={editRating}
                    onChange={(e) => setEditRating(e.target.value)}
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
                    {highlightedStats.length}/6 selected
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {ALL_LIFETIME_STAT_KEYS.map((key) => {
                    const meta = LIFETIME_STAT_META[key];
                    const selected = highlightedStats.includes(key);
                    const disabled = !selected && highlightedStats.length >= 6;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={disabled}
                        onClick={() => onToggleStat(key)}
                        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border text-left transition-all cursor-pointer ${
                          selected
                            ? 'bg-lime-400/15 border-lime-400/50 text-lime-200'
                            : disabled
                              ? 'bg-zinc-950/40 border-white/5 text-zinc-600 cursor-not-allowed'
                              : 'bg-zinc-950/70 border-white/10 text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        <span className="truncate">{meta.label}</span>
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
                  Stop tracking career stats for {mePlayer.name}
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

      <ShareCardModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        variant="career"
        playerName={mePlayer.name}
        playerRating={mePlayer.rating}
        stats={stats}
        highlightedStats={visibleKeys}
      />
    </motion.div>
  );
}
