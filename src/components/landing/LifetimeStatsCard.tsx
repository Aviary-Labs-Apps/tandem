import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pencil,
  Share2,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { CareerStatKey } from '../../types';
import { LifetimeStats } from '../../constants/careerStats';
import { easeApple } from '../../constants/ui';
import { useCareerStatsContext } from '../../context/CareerStatsContext';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { DEFAULT_HIGHLIGHTED_STATS } from '../../utils/parsers';
import { ShareCareerStatsModal } from '../modals/ShareCareerStatsModal';

export type { LifetimeStats };

const EMPTY_LIFETIME_STATS: LifetimeStats = {
  wins: 0,
  losses: 0,
  games: 0,
  winPct: 0,
  pointDiff: 0,
  avgPointDiff: 0,
  pointsFor: 0,
  sessionsCount: 0,
  firstPlaceFinishes: 0,
  podiumFinishes: 0,
  clutchWins: 0,
  clutchGames: 0,
  clutchWinPct: null,
  currentStreak: 0,
  bestStreak: 0,
};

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
  const { canonicalMePlayer, resolvedMeProfile } = useSavedRosterContext();
  const { lifetimeMeStats, highlightedStats, updateHighlightedStats } =
    useCareerStatsContext();
  const { handleUpdateMeProfile, setShowUnmarkMeModal } =
    useMeIdentityContext();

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

  if (!canonicalMePlayer || !resolvedMeProfile) return null;

  const activeStats = lifetimeMeStats ?? EMPTY_LIFETIME_STATS;

  const visibleKeys: CareerStatKey[] =
    highlightedStats.length > 0 ? highlightedStats : DEFAULT_HIGHLIGHTED_STATS;

  const handleRemoveFeaturedStat = (key: CareerStatKey) => {
    if (visibleKeys.length <= 1) return;
    updateHighlightedStats(visibleKeys.filter((k) => k !== key));
  };

  const handleToggleStat = (key: CareerStatKey) => {
    if (visibleKeys.includes(key)) {
      handleRemoveFeaturedStat(key);
      return;
    }
    if (visibleKeys.length >= 3) return;
    updateHighlightedStats([...visibleKeys, key]);
  };

  const handleMoveFeaturedStat = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= visibleKeys.length) return;
    const next = [...visibleKeys];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    updateHighlightedStats(next);
  };

  const formatStatValue = (key: CareerStatKey): string => {
    switch (key) {
      case 'record':
        return `${activeStats.wins}-${activeStats.losses}`;
      case 'winPct':
        return `${activeStats.winPct}%`;
      case 'pointDiff':
        return activeStats.pointDiff > 0
          ? `+${activeStats.pointDiff}`
          : `${activeStats.pointDiff}`;
      case 'firstPlace':
        return `${activeStats.firstPlaceFinishes}`;
      case 'podiums':
        return `${activeStats.podiumFinishes}`;
      case 'sessions':
        return `${activeStats.sessionsCount}`;
      case 'avgPointDiff':
        return activeStats.avgPointDiff > 0
          ? `+${activeStats.avgPointDiff.toFixed(1)}`
          : activeStats.avgPointDiff.toFixed(1);
      case 'clutchWinPct':
        return activeStats.clutchWinPct !== null
          ? `${activeStats.clutchWinPct}%`
          : '—';
      case 'currentStreak':
        return activeStats.currentStreak > 0
          ? `W${activeStats.currentStreak}`
          : '0';
      case 'bestStreak':
        return `${activeStats.bestStreak}`;
      case 'pointsFor':
        return `${activeStats.pointsFor}`;
    }
  };

  const getValueColor = (key: CareerStatKey): string => {
    if (key === 'winPct') {
      return activeStats.games > 0 && activeStats.winPct >= 50
        ? 'text-lime-400'
        : 'text-zinc-200';
    }
    if (key === 'pointDiff') {
      if (activeStats.pointDiff > 0) return 'text-lime-400';
      if (activeStats.pointDiff < 0) return 'text-rose-400';
      return 'text-zinc-200';
    }
    if (key === 'avgPointDiff') {
      if (activeStats.avgPointDiff > 0) return 'text-lime-400';
      if (activeStats.avgPointDiff < 0) return 'text-rose-400';
      return 'text-zinc-200';
    }
    if (key === 'currentStreak' && activeStats.currentStreak > 0) {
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
        meProfile={resolvedMeProfile}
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

        {/* Expandable Edit Drawer: Profile Details + Featured Order/Remove + Stat Selection + Unmark */}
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

                {/* Featured Slot Order & Quick Remove (1-3 Slots) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Featured Order
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {visibleKeys.length}/3 slots
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {visibleKeys.map((key, index) => {
                      const meta = CAREER_STAT_OPTIONS.find(
                        (opt) => opt.key === key
                      );
                      const canRemove = visibleKeys.length > 1;
                      return (
                        <div
                          key={key}
                          className="bg-zinc-950/90 border border-lime-400/35 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1.5"
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[10px] font-mono text-lime-400 shrink-0">
                              {index + 1}.
                            </span>
                            <span className="text-xs font-semibold text-zinc-100 truncate">
                              {meta?.shortLabel ?? key}
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleMoveFeaturedStat(index, -1)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                              aria-label={`Move ${meta?.shortLabel ?? key} left`}
                              title="Move left"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={index === visibleKeys.length - 1}
                              onClick={() => handleMoveFeaturedStat(index, 1)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                              aria-label={`Move ${meta?.shortLabel ?? key} right`}
                              title="Move right"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={!canRemove}
                              onClick={() => handleRemoveFeaturedStat(key)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                              aria-label={`Remove ${meta?.shortLabel ?? key} from featured stats`}
                              title={
                                canRemove
                                  ? 'Remove from featured stats'
                                  : 'Keep at least 1 featured stat'
                              }
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Highlighted Metrics Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      All Metrics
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
                        <div
                          key={opt.key}
                          className={`flex items-center justify-between gap-1 rounded-xl border text-xs font-medium transition-all ${
                            selected
                              ? 'bg-lime-400/15 border-lime-400/50 text-lime-200'
                              : disabled
                                ? 'bg-zinc-950/40 border-white/5 text-zinc-600'
                                : 'bg-zinc-950/70 border-white/10 text-zinc-300 hover:border-white/20'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => handleToggleStat(opt.key)}
                            className={`flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-left ${
                              disabled
                                ? 'cursor-not-allowed'
                                : 'cursor-pointer'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            {!selected && (
                              <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                +
                              </span>
                            )}
                          </button>

                          {selected && (
                            <button
                              type="button"
                              disabled={visibleKeys.length <= 1}
                              onClick={() => handleRemoveFeaturedStat(opt.key)}
                              className="pr-2 py-1.5 text-lime-300 hover:text-rose-400 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
                              aria-label={`Remove ${opt.label}`}
                              title={
                                visibleKeys.length > 1
                                  ? `Remove ${opt.label}`
                                  : 'Keep at least 1 featured stat'
                              }
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
