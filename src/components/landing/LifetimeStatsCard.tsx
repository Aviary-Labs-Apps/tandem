import { Suspense, lazy, useEffect, useState } from 'react';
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
import {
  ALL_CAREER_STATS,
  EMPTY_LIFETIME_STATS,
  LifetimeStats,
  STAT_META_MAP,
} from '../../constants/careerStats';
import { transitionMaterialStandard } from '../../constants/ui';
import { useCareerStatsContext } from '../../context/CareerStatsContext';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { DEFAULT_HIGHLIGHTED_STATS } from '../../utils/parsers';
import { useDeferredMount } from '../../hooks/useDeferredMount';
import {
  m3Card,
  m3FilterChip,
  m3Input,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';

const ShareCareerStatsModal = lazy(() =>
  import('../modals/ShareCareerStatsModal').then((m) => ({
    default: m.ShareCareerStatsModal,
  })),
);

export type { LifetimeStats };

export function LifetimeStatsCard() {
  const { canonicalMePlayer, resolvedMeProfile } = useSavedRosterContext();
  const { lifetimeMeStats, highlightedStats, updateHighlightedStats } =
    useCareerStatsContext();
  const { handleUpdateMeProfile, setShowUnmarkMeModal } =
    useMeIdentityContext();

  const [isEditing, setIsEditing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const mountShareModal = useDeferredMount(showShareModal);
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
      {mountShareModal && (
        <Suspense fallback={null}>
          <ShareCareerStatsModal
            isOpen={showShareModal}
            meProfile={resolvedMeProfile}
            stats={lifetimeMeStats}
            highlightedStats={visibleKeys}
            onClose={() => setShowShareModal(false)}
          />
        </Suspense>
      )}

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={transitionMaterialStandard}
        className={`${m3Card} p-4 sm:p-5 border-accent/30 space-y-3.5`}
      >
        {/* Header: Single-Row Name/DUPR + Share & Edit Chips */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <UserCheck className="w-4 h-4 text-accent-icon shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-accent-ink truncate">
              {canonicalMePlayer.name}&apos;s Stats
            </span>
            {canonicalMePlayer.dupr !== undefined && (
              <span className="text-[11px] font-mono tabular-nums bg-surface-container-high border border-outline-variant text-ink-secondary px-1.5 py-0.5 rounded-md shrink-0">
                {canonicalMePlayer.dupr.toFixed(2)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className={`${m3FilterChip} flex items-center gap-1 px-2.5 py-1 bg-accent/12 text-accent-ink hover:bg-accent/20 border-accent/30`}
              title="Share career stats card"
            >
              <Share2 className="w-3 h-3" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              aria-expanded={isEditing}
              className={`${m3FilterChip} flex items-center gap-1 px-2.5 py-1 ${
                isEditing
                  ? 'bg-lime-400 text-zinc-950 border-lime-400'
                  : 'bg-surface-container-high hover:bg-surface-container-highest text-ink-secondary border-outline'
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
            const meta = STAT_META_MAP[key];
            return (
              <div
                key={key}
                className={`${m3NestedSurface} px-3 py-2.5 flex flex-col items-center justify-center text-center`}
              >
                <span
                  className={`text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight ${meta.getValueClass(
                    activeStats
                  )}`}
                >
                  {meta.formatValue(activeStats)}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mt-0.5">
                  {meta.shortLabel}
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
              transition={transitionMaterialStandard}
              className="overflow-hidden"
            >
              <div className="pt-3 border-t border-outline-variant space-y-3.5">
                {/* Inline Profile Name & DUPR Editor */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={m3SectionLabel}>Your Profile</span>
                    {savedNotice && (
                      <span className="text-[11px] font-semibold text-accent-icon flex items-center gap-1">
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
                      className={`${m3Input} flex-1 min-w-0 px-3 py-2 text-xs font-semibold`}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="2.0"
                      max="8.0"
                      value={editDupr}
                      onChange={(e) => setEditDupr(e.target.value)}
                      placeholder="DUPR"
                      className={`${m3Input} w-20 px-2.5 py-2 text-xs font-mono tabular-nums text-center`}
                    />
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      disabled={!editName.trim() || !profileDirty}
                      className="px-3 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:bg-surface-container-highest disabled:text-ink-subtle text-zinc-950 font-bold text-xs transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Featured Slot Order & Quick Remove (1-3 Slots) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={m3SectionLabel}>Featured Order</span>
                    <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                      {visibleKeys.length}/3 slots
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {visibleKeys.map((key, index) => {
                      const meta = STAT_META_MAP[key];
                      const canRemove = visibleKeys.length > 1;
                      return (
                        <div
                          key={key}
                          className="bg-surface-container-low border border-accent/35 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1.5"
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[10px] font-mono tabular-nums text-accent-icon shrink-0">
                              {index + 1}.
                            </span>
                            <span className="text-xs font-semibold text-ink truncate">
                              {meta.shortLabel}
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleMoveFeaturedStat(index, -1)}
                              className="p-1 rounded-lg text-ink-muted hover:text-ink-strong hover:bg-surface-container-highest disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                              aria-label={`Move ${meta.shortLabel} left`}
                              title="Move left"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={index === visibleKeys.length - 1}
                              onClick={() => handleMoveFeaturedStat(index, 1)}
                              className="p-1 rounded-lg text-ink-muted hover:text-ink-strong hover:bg-surface-container-highest disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                              aria-label={`Move ${meta.shortLabel} right`}
                              title="Move right"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={!canRemove}
                              onClick={() => handleRemoveFeaturedStat(key)}
                              className="p-1 rounded-lg text-ink-muted hover:text-danger-ink hover:bg-surface-container-highest disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                              aria-label={`Remove ${meta.shortLabel} from featured stats`}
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
                    <span className={m3SectionLabel}>All Metrics</span>
                    <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                      {visibleKeys.length}/3 selected
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {ALL_CAREER_STATS.map((opt) => {
                      const selected = visibleKeys.includes(opt.key);
                      const disabled =
                        (!selected && visibleKeys.length >= 3) ||
                        (selected && visibleKeys.length <= 1);
                      return (
                        <div
                          key={opt.key}
                          className={`flex items-center justify-between gap-1 rounded-xl border text-xs font-semibold transition-colors ${
                            selected
                              ? 'bg-accent/12 border-accent/45 text-accent-ink'
                              : disabled
                                ? 'bg-surface-container-low border-outline-variant text-ink-faint'
                                : 'bg-surface-container-low border-outline-variant text-ink-tertiary hover:border-outline hover:bg-surface-container-high'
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
                            <span className="truncate">{opt.pickerLabel}</span>
                            {!selected && (
                              <span className="text-[10px] font-mono text-ink-subtle shrink-0">
                                +
                              </span>
                            )}
                          </button>

                          {selected && (
                            <button
                              type="button"
                              disabled={visibleKeys.length <= 1}
                              onClick={() => handleRemoveFeaturedStat(opt.key)}
                              className="pr-2 py-1.5 text-accent-ink hover:text-danger-ink disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
                              aria-label={`Remove ${opt.pickerLabel}`}
                              title={
                                visibleKeys.length > 1
                                  ? `Remove ${opt.pickerLabel}`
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
                <div className="pt-2.5 border-t border-outline-variant flex items-center justify-between gap-2">
                  <span className="text-[11px] text-ink-muted">
                    Stop tracking career stats for {canonicalMePlayer.name}
                  </span>
                  <button
                    type="button"
                    onClick={handleUnmarkFromDrawer}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-danger/12 hover:bg-danger/20 text-danger-ink border border-danger/30 transition-colors cursor-pointer shrink-0"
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
