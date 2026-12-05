import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Trophy } from 'lucide-react';
import { CareerStatKey, MeProfile } from '../../types';
import { LifetimeStats } from '../../constants/careerStats';
import { transitionMaterialStandard } from '../../constants/ui';
import { useThemeContext } from '../../context/ThemeContext';
import {
  CareerShareMode,
  renderCareerStatsCardBlob,
} from '../../utils/careerStatsCardCanvas';
import { m3NestedSurface } from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';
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
  const { theme } = useThemeContext();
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
        mode,
        theme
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
  }, [isOpen, meProfile, stats, highlightedStats, theme]);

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
    <ModalShell isOpen={isOpen} onClose={onClose} size="md">
      <ModalHeader
        title="Share Career Stats"
        subtitle="Choose highlighted or full breakdown"
        icon={<Trophy className="w-4 h-4 text-accent-icon" />}
        onClose={onClose}
      />

      {/* Material 3 2-Segment Toggle */}
      <div
        role="group"
        aria-label="Card layout mode"
        className="grid grid-cols-2 rounded-xl border border-outline bg-surface-container-low overflow-hidden divide-x divide-outline"
      >
        <button
          type="button"
          disabled={!hasHighlighted}
          onClick={() => handleSelectMode('highlighted')}
          className={`py-2 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            !hasHighlighted
              ? 'text-ink-faint cursor-not-allowed'
              : isSelectedHighlighted
              ? 'bg-accent/15 text-accent-ink cursor-pointer'
              : 'text-ink-muted hover:bg-surface-container-highest hover:text-ink-secondary cursor-pointer'
          }`}
        >
          {isSelectedHighlighted && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span>Highlighted ({highlightedStats.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectMode('all')}
          className={`py-2 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            !isSelectedHighlighted
              ? 'bg-accent/15 text-accent-ink'
              : 'text-ink-muted hover:bg-surface-container-highest hover:text-ink-secondary'
          }`}
        >
          {!isSelectedHighlighted && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span>All Stats (11)</span>
        </button>
      </div>

      {/* Card Preview Surface */}
      <div className={`${m3NestedSurface} p-2.5 flex items-center justify-center min-h-[280px] overflow-hidden`}>
        <AnimatePresence mode="wait" initial={false}>
          {displayedPreview && displayedMode ? (
            <motion.img
              key={`${theme}-${displayedMode}`}
              src={displayedPreview.url}
              alt={`${meProfile.name} career stats card`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transitionMaterialStandard}
              className="w-full max-h-[50vh] object-contain rounded-lg"
            />
          ) : generating ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="text-xs text-ink-muted py-16"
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
              className="text-xs text-danger-ink py-16 text-center px-4"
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
        shareTitle={`${meProfile.name} - Tandem Career Stats`}
        disabled={!activePreview}
        resetKey={shareMode}
      />
    </ModalShell>
  );
}
