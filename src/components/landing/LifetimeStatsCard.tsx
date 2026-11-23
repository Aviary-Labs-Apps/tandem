import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  GripVertical,
  Pencil,
  Plus,
  User,
  UserMinus,
  X,
} from 'lucide-react';
import { easeApple } from '../../constants/ui';
import {
  CareerStatKey,
  MeProfile,
  parseOptionalDupr,
} from '../../utils/storage';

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

interface StatDisplayMeta {
  key: CareerStatKey;
  label: string;
  formatValue: (stats: LifetimeStats | null) => string;
  getValueClass: (stats: LifetimeStats | null) => string;
}

const ALL_CAREER_STATS: StatDisplayMeta[] = [
  {
    key: 'record',
    label: 'Record',
    formatValue: (s) => `${s?.wins ?? 0}-${s?.losses ?? 0}`,
    getValueClass: () => 'text-white',
  },
  {
    key: 'winPct',
    label: 'Win Rate',
    formatValue: (s) => `${s?.winPct ?? 0}%`,
    getValueClass: () => 'text-lime-400',
  },
  {
    key: 'pointDiff',
    label: 'Pt Diff',
    formatValue: (s) => {
      const diff = s?.pointDiff ?? 0;
      return diff > 0 ? `+${diff}` : `${diff}`;
    },
    getValueClass: (s) =>
      `font-mono ${(s?.pointDiff ?? 0) >= 0 ? 'text-zinc-100' : 'text-rose-400'}`,
  },
  {
    key: 'firstPlace',
    label: '1st Place',
    formatValue: (s) => `${s?.firstPlaceFinishes ?? 0}`,
    getValueClass: (s) =>
      (s?.firstPlaceFinishes ?? 0) > 0 ? 'text-lime-400' : 'text-white',
  },
  {
    key: 'podiums',
    label: 'Podiums',
    formatValue: (s) => `${s?.podiumFinishes ?? 0}`,
    getValueClass: (s) =>
      (s?.podiumFinishes ?? 0) > 0 ? 'text-lime-300' : 'text-white',
  },
  {
    key: 'sessions',
    label: 'Sessions',
    formatValue: (s) => `${s?.sessionsCount ?? 0}`,
    getValueClass: () => 'text-white',
  },
  {
    key: 'avgPointDiff',
    label: 'Avg Diff',
    formatValue: (s) => {
      const avg = s?.avgPointDiff ?? 0;
      return avg > 0 ? `+${avg.toFixed(1)}` : avg.toFixed(1);
    },
    getValueClass: (s) =>
      `font-mono ${(s?.avgPointDiff ?? 0) >= 0 ? 'text-zinc-100' : 'text-rose-400'}`,
  },
  {
    key: 'clutchWinPct',
    label: 'Clutch %',
    formatValue: (s) =>
      s?.clutchWinPct !== null && s?.clutchWinPct !== undefined
        ? `${s.clutchWinPct}%`
        : '—',
    getValueClass: (s) =>
      s?.clutchWinPct !== null && s?.clutchWinPct !== undefined
        ? 'text-lime-400'
        : 'text-zinc-500',
  },
  {
    key: 'currentStreak',
    label: 'Cur Streak',
    formatValue: (s) =>
      (s?.currentStreak ?? 0) > 0 ? `${s!.currentStreak}W` : '0',
    getValueClass: (s) =>
      (s?.currentStreak ?? 0) > 0 ? 'text-lime-400' : 'text-zinc-300',
  },
  {
    key: 'bestStreak',
    label: 'Best Streak',
    formatValue: (s) =>
      (s?.bestStreak ?? 0) > 0 ? `${s!.bestStreak}W` : '0',
    getValueClass: (s) =>
      (s?.bestStreak ?? 0) > 0 ? 'text-lime-300' : 'text-zinc-300',
  },
  {
    key: 'pointsFor',
    label: 'Pts Scored',
    formatValue: (s) => `${s?.pointsFor ?? 0}`,
    getValueClass: () => 'text-zinc-100 font-mono',
  },
];

const STAT_META_MAP: Record<CareerStatKey, StatDisplayMeta> = Object.fromEntries(
  ALL_CAREER_STATS.map((item) => [item.key, item])
) as Record<CareerStatKey, StatDisplayMeta>;

interface LifetimeStatsCardProps {
  meProfile: MeProfile | null;
  stats: LifetimeStats | null;
  highlightedStats: CareerStatKey[];
  onUpdateHighlightedStats: (next: CareerStatKey[]) => void;
  onOpenUnmarkModal: () => void;
  onUpdateMeProfile: (cleanName: string, validDupr?: number) => void;
}

export function LifetimeStatsCard({
  meProfile,
  stats,
  highlightedStats,
  onUpdateHighlightedStats,
  onOpenUnmarkModal,
  onUpdateMeProfile,
}: LifetimeStatsCardProps) {
  const sessionsCount = stats?.sessionsCount ?? 0;

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDupr, setEditDupr] = useState('');
  const [pendingReplaceKey, setPendingReplaceKey] =
    useState<CareerStatKey | null>(null);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!meProfile) {
      setIsEditing(false);
      setPendingReplaceKey(null);
    }
  }, [meProfile]);

  const handleToggleEditor = () => {
    if (!meProfile) return;
    if (isEditing) {
      setIsEditing(false);
      setPendingReplaceKey(null);
      setDraggedIdx(null);
      setDragOverIdx(null);
      return;
    }
    setEditName(meProfile.name);
    setEditDupr(meProfile.dupr !== undefined ? meProfile.dupr.toString() : '');
    setPendingReplaceKey(null);
    setIsEditing(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!meProfile) return;
    const cleanName = editName.trim();
    if (!cleanName) return;
    onUpdateMeProfile(cleanName, parseOptionalDupr(editDupr));
    setPendingReplaceKey(null);
    setIsEditing(false);
  };

  const handleRemoveHighlighted = (keyToRemove: CareerStatKey) => {
    onUpdateHighlightedStats(
      highlightedStats.filter((key) => key !== keyToRemove)
    );
    if (pendingReplaceKey) {
      setPendingReplaceKey(null);
    }
  };

  const handleMoveHighlighted = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= highlightedStats.length) return;
    const next = [...highlightedStats];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onUpdateHighlightedStats(next);
  };

  const handleDropReorder = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= highlightedStats.length ||
      toIndex >= highlightedStats.length
    ) {
      return;
    }
    const next = [...highlightedStats];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onUpdateHighlightedStats(next);
  };

  const handleSelectUnusedStat = (key: CareerStatKey) => {
    if (highlightedStats.includes(key)) return;
    if (highlightedStats.length < 3) {
      onUpdateHighlightedStats([...highlightedStats, key]);
      setPendingReplaceKey(null);
      return;
    }
    setPendingReplaceKey((prev) => (prev === key ? null : key));
  };

  const handleConfirmReplaceSlot = (slotIndex: number) => {
    if (!pendingReplaceKey) return;
    const next = [...highlightedStats];
    next[slotIndex] = pendingReplaceKey;
    onUpdateHighlightedStats(next);
    setPendingReplaceKey(null);
  };

  const unusedStats = ALL_CAREER_STATS.filter(
    (item) => !highlightedStats.includes(item.key)
  );

  const gridColsClass =
    highlightedStats.length === 1
      ? 'grid-cols-1'
      : highlightedStats.length === 2
      ? 'grid-cols-2'
      : 'grid-cols-3';

  return (
    <AnimatePresence>
      {meProfile && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="p-4 rounded-3xl bg-zinc-900/90 border border-lime-400/25 shadow-lg shadow-black/25 space-y-3"
        >
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lime-400 min-w-0">
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{`${meProfile.name}'s Stats`}</span>
              {meProfile.dupr !== undefined && (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-zinc-300 shrink-0">
                  {meProfile.dupr.toFixed(2)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-zinc-500 mr-0.5">
                {sessionsCount} session
                {sessionsCount === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={onOpenUnmarkModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                title="Unmark Me or remove player"
              >
                <UserMinus className="w-3 h-3 text-zinc-400" />
                <span>Unmark</span>
              </button>
              <button
                type="button"
                onClick={handleToggleEditor}
                aria-expanded={isEditing}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                  isEditing
                    ? 'bg-lime-400/15 text-lime-300 border-lime-400/35'
                    : 'bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border-white/10'
                }`}
                title="Edit Me profile and highlighted stats"
              >
                <Pencil className="w-3 h-3 text-lime-400" />
                <span>Edit</span>
                <ChevronDown
                  className={`w-3 h-3 text-zinc-400 transition-transform duration-200 ${
                    isEditing ? 'rotate-180 text-lime-400' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Highlighted Stats Grid (0 to 3 stats) */}
          {highlightedStats.length > 0 ? (
            <div className="space-y-1.5">
              {isEditing && highlightedStats.length > 1 && (
                <div className="flex items-center justify-center gap-1 text-[11px] text-zinc-400">
                  <GripVertical className="w-3 h-3 text-zinc-500" />
                  <span>Drag or use arrows to reorder highlighted stats</span>
                </div>
              )}

              <div className={`grid ${gridColsClass} gap-2 text-center`}>
                {highlightedStats.map((statKey, idx) => {
                  const meta = STAT_META_MAP[statKey];
                  if (!meta) return null;

                  const isAwaitingSlotPick = pendingReplaceKey !== null;
                  const isDragged = draggedIdx === idx;
                  const isDragTarget =
                    dragOverIdx === idx &&
                    draggedIdx !== null &&
                    draggedIdx !== idx;

                  return (
                    <div
                      key={statKey}
                      draggable={isEditing}
                      onDragStart={() => setDraggedIdx(idx)}
                      onDragOver={(e) => {
                        if (!isEditing) return;
                        e.preventDefault();
                        if (dragOverIdx !== idx) setDragOverIdx(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverIdx === idx) setDragOverIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedIdx !== null) {
                          handleDropReorder(draggedIdx, idx);
                        }
                        setDraggedIdx(null);
                        setDragOverIdx(null);
                      }}
                      onDragEnd={() => {
                        setDraggedIdx(null);
                        setDragOverIdx(null);
                      }}
                      onClick={() => {
                        if (isEditing && isAwaitingSlotPick) {
                          handleConfirmReplaceSlot(idx);
                        }
                      }}
                      className={`relative p-2.5 rounded-2xl bg-zinc-950/70 border transition ${
                        isEditing ? 'pt-5' : ''
                      } ${
                        isAwaitingSlotPick
                          ? 'border-lime-400/60 bg-lime-400/10 cursor-pointer ring-1 ring-lime-400/35'
                          : isDragTarget
                          ? 'border-lime-400 bg-lime-400/10'
                          : isDragged
                          ? 'opacity-50 border-white/20'
                          : 'border-white/5'
                      } ${isEditing && !isAwaitingSlotPick ? 'cursor-grab active:cursor-grabbing' : ''}`}
                    >
                      {isEditing && (
                        <>
                          {/* Reorder Arrows (top-left) */}
                          {highlightedStats.length > 1 && (
                            <div className="absolute top-1.5 left-1.5 flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveHighlighted(idx, -1);
                                }}
                                className="p-0.5 rounded text-zinc-400 hover:text-white disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                                title={`Move ${meta.label} left`}
                                aria-label={`Move ${meta.label} left`}
                              >
                                <ArrowLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === highlightedStats.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveHighlighted(idx, 1);
                                }}
                                className="p-0.5 rounded text-zinc-400 hover:text-white disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                                title={`Move ${meta.label} right`}
                                aria-label={`Move ${meta.label} right`}
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          {/* Remove Highlight Button (top-right) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveHighlighted(statKey);
                            }}
                            className="absolute top-1.5 right-1.5 p-0.5 rounded-full bg-white/5 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition cursor-pointer"
                            title={`Remove ${meta.label} from highlights`}
                            aria-label={`Remove ${meta.label} from highlights`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      )}

                      <div
                        className={`text-base sm:text-lg font-extrabold ${meta.getValueClass(
                          stats
                        )}`}
                      >
                        {meta.formatValue(stats)}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                        {meta.label}
                      </div>

                      {isEditing && isAwaitingSlotPick && (
                        <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-lime-300">
                          Replace
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            isEditing && (
              <div className="rounded-2xl border border-dashed border-white/15 bg-zinc-950/40 py-3 px-4 text-center text-xs text-zinc-400">
                No stats highlighted — choose up to 3 from the options below
              </div>
            )
          )}

          {/* Edit Drawer: Name/DUPR + Unused Stats Picker */}
          <AnimatePresence initial={false}>
            {isEditing && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: easeApple }}
                className="overflow-hidden"
              >
                <div className="pt-3 mt-1 border-t border-white/10 space-y-3.5">
                  {/* Name & DUPR Form */}
                  <form onSubmit={handleSubmit} className="p-0.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Your name"
                      className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                      autoFocus
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="2.0"
                      max="8.0"
                      value={editDupr}
                      onChange={(e) => setEditDupr(e.target.value)}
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
                      onClick={() => {
                        setPendingReplaceKey(null);
                        setIsEditing(false);
                      }}
                      className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                      title="Close editor"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  {/* Replacement Prompt when 3 stats are already highlighted */}
                  <AnimatePresence>
                    {pendingReplaceKey && STAT_META_MAP[pendingReplaceKey] && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="p-3 rounded-2xl bg-lime-400/10 border border-lime-400/35 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-zinc-200">
                            Replace which stat with{' '}
                            <strong className="text-lime-300 font-semibold">
                              {STAT_META_MAP[pendingReplaceKey].label}
                            </strong>
                            ?
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingReplaceKey(null)}
                            className="text-[11px] font-semibold text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {highlightedStats.map((activeKey, slotIdx) => {
                            const activeMeta = STAT_META_MAP[activeKey];
                            if (!activeMeta) return null;
                            return (
                              <button
                                key={activeKey}
                                type="button"
                                onClick={() => handleConfirmReplaceSlot(slotIdx)}
                                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-zinc-950 hover:bg-lime-400 text-zinc-200 hover:text-zinc-950 border border-white/15 hover:border-lime-400 transition cursor-pointer"
                              >
                                {activeMeta.label}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Unused Stats Tray */}
                  <div className="space-y-2 pt-1 border-t border-white/5">
                    <p className="text-[11px] text-zinc-400">
                      {highlightedStats.length < 3
                        ? 'Select a stat below to highlight it above (up to 3):'
                        : 'Select a stat below to highlight it instead of one of the three above:'}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {unusedStats.map((item) => {
                        const isPendingThis = pendingReplaceKey === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSelectUnusedStat(item.key)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs border transition cursor-pointer ${
                              isPendingThis
                                ? 'bg-lime-400/20 text-lime-200 border-lime-400/50 font-semibold'
                                : 'bg-zinc-950/80 hover:bg-white/[0.07] text-zinc-300 hover:text-white border-white/10'
                            }`}
                          >
                            <Plus className="w-3 h-3 text-lime-400 shrink-0" />
                            <span>{item.label}</span>
                            <span className="font-mono text-[11px] text-zinc-400">
                              {item.formatValue(stats)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}