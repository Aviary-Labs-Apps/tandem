import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Trophy, X } from 'lucide-react';
import { CareerStatKey, MeProfile } from '../../types';
import { LifetimeStats } from '../../constants/careerStats';
import { easeApple, springSmooth } from '../../constants/ui';
import {
  CareerShareMode,
  renderCareerStatsCardBlob,
} from '../../utils/careerStatsCardCanvas';
import { ModalShell } from './ModalShell';
import { ShareImageActions } from './ShareImageActions';

interface ShareCareerStatsModalProps {
  isOpen: boolean;
  meProfile: MeProfile;
  stats: LifetimeStats | null;
  highlightedStats: CareerStatKey[];
  onClose: () => void;
}

interface RenderedCardPreview {
  blob: Blob;
  url: string;
}

export function ShareCareerStatsModal({
  isOpen,
  meProfile,
  stats,
  highlightedStats,
  onClose,
}: ShareCareerStatsModalProps) {
  const hasHighlighted = highlightedStats.length > 0;
  const [shareMode, setShareMode] = useState<CareerShareMode>(
    hasHighlighted ? 'highlighted' : 'all'
  );
  const [previews, setPreviews] = useState<
    Partial<Record<CareerShareMode, RenderedCardPreview>>
  >({});
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setShareMode(highlightedStats.length > 0 ? 'highlighted' : 'all');
    }
  }, [isOpen, highlightedStats.length]);

  useEffect(() => {
    if (!isOpen) {
      setPreviews({});
      return;
    }

    let cancelled = false;
    const createdUrls: string[] = [];

    const initialMode: CareerShareMode =
      highlightedStats.length > 0 ? 'highlighted' : 'all';
    const secondaryMode: CareerShareMode | null =
      highlightedStats.length > 0 ? 'all' : null;

    setPreviews({});
    setGenerating(true);
    setError(null);

    const generateForMode = async (mode: CareerShareMode) => {
      const blob = await renderCareerStatsCardBlob(
        meProfile,
        stats,
        highlightedStats,
        mode
      );
      if (cancelled) return;
      const url = URL.createObjectURL(blob);
      createdUrls.push(url);
      setPreviews((prev) => ({
        ...prev,
        [mode]: { blob, url },
      }));
    };

    (async () => {
      try {
        await generateForMode(initialMode);
        if (!cancelled) {
          setGenerating(false);
        }
        if (!cancelled && secondaryMode) {
          await generateForMode(secondaryMode);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to generate career stats card.'
        );
        setGenerating(false);
      }
    })();

    return () => {
      cancelled = true;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [isOpen, meProfile, stats, highlightedStats]);

  const activePreview = previews[shareMode] ?? null;
  const fallbackMode: CareerShareMode =
    shareMode === 'highlighted' ? 'all' : 'highlighted';
  const displayedMode: CareerShareMode | null = previews[shareMode]
    ? shareMode
    : previews[fallbackMode]
    ? fallbackMode
    : null;
  const displayedPreview = displayedMode
    ? previews[displayedMode] ?? null
    : null;

  const isSelectedHighlighted = shareMode === 'highlighted' && hasHighlighted;

  const slug =
    meProfile.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'player';
  const fileName = `${slug}-career-stats.png`;

  const handleSelectMode = (nextMode: CareerShareMode) => {
    if (nextMode === shareMode) return;
    setShareMode(nextMode);
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4 text-lime-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Share Career Stats
            </h2>
            <p className="text-xs text-zinc-400">
              Choose highlighted or full breakdown
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Highlighted vs All Stats Switcher */}
      <div className="bg-zinc-950 p-1 rounded-full border border-white/10">
        <div className="relative grid grid-cols-2">
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={{
              x: isSelectedHighlighted ? '0%' : '100%',
            }}
            transition={springSmooth}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-full bg-zinc-800 border border-white/10 shadow-sm"
          />

          <button
            type="button"
            disabled={!hasHighlighted}
            onClick={() => handleSelectMode('highlighted')}
            className={`relative z-10 py-1.5 text-xs font-semibold rounded-full transition-colors ${
              !hasHighlighted
                ? 'text-zinc-600 cursor-not-allowed'
                : isSelectedHighlighted
                ? 'text-white cursor-pointer'
                : 'text-zinc-400 hover:text-zinc-200 cursor-pointer'
            }`}
          >
            Highlighted ({highlightedStats.length})
          </button>

          <button
            type="button"
            onClick={() => handleSelectMode('all')}
            className={`relative z-10 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
              !isSelectedHighlighted
                ? 'text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All Stats (11)
          </button>
        </div>
      </div>

      {/* Card Preview Surface */}
      <div className="rounded-2xl bg-zinc-950 border border-white/10 p-2.5 flex items-center justify-center min-h-[280px] overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          {displayedPreview && displayedMode ? (
            <motion.img
              key={displayedMode}
              src={displayedPreview.url}
              alt={`${meProfile.name} career stats card`}
              initial={{ opacity: 0, scale: 0.97, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -6 }}
              transition={{ duration: 0.18, ease: easeApple }}
              className="w-full max-h-[50vh] object-contain rounded-xl"
            />
          ) : generating ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="text-xs text-zinc-400 py-16"
            >
              Rendering career card...
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="text-xs text-rose-300 py-16 text-center px-4"
            >
              {error}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Share / Copy / Download Actions */}
      <ShareImageActions
        blob={activePreview?.blob ?? null}
        previewUrl={activePreview?.url ?? null}
        fileName={fileName}
        shareTitle={`${meProfile.name} — Tandem Career Stats`}
        disabled={!activePreview}
        resetKey={shareMode}
      />
    </ModalShell>
  );
}
