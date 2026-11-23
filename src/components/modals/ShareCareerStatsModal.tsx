import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Download, Share2, Trophy, X } from 'lucide-react';
import { LifetimeStats } from '../../constants/careerStats';
import { springSmooth } from '../../constants/ui';
import {
  CareerShareMode,
  renderCareerStatsCardBlob,
} from '../../utils/careerStatsCardCanvas';
import { CareerStatKey, MeProfile } from '../../utils/storage';

interface ShareCareerStatsModalProps {
  isOpen: boolean;
  meProfile: MeProfile;
  stats: LifetimeStats | null;
  highlightedStats: CareerStatKey[];
  onClose: () => void;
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
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setShareMode(highlightedStats.length > 0 ? 'highlighted' : 'all');
    }
  }, [isOpen, highlightedStats.length]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    setGenerating(true);
    setError(null);
    setCopied(false);

    renderCareerStatsCardBlob(meProfile, stats, highlightedStats, shareMode)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageBlob(blob);
        setPreviewUrl(objectUrl);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to generate career stats card.'
        );
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isOpen, meProfile, stats, highlightedStats, shareMode]);

  const slug =
    meProfile.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'player';
  const fileName = `${slug}-career-stats.png`;

  const canNativeShareFile = (() => {
    if (!imageBlob || typeof navigator === 'undefined' || !navigator.share) {
      return false;
    }
    try {
      const testFile = new File([imageBlob], fileName, { type: 'image/png' });
      return Boolean(navigator.canShare?.({ files: [testFile] }));
    } catch {
      return false;
    }
  })();

  const canCopyImage =
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined';

  const handleNativeShare = async () => {
    if (!imageBlob) return;
    try {
      const file = new File([imageBlob], fileName, { type: 'image/png' });
      await navigator.share({
        title: `${meProfile.name} — Tandem Career Stats`,
        files: [file],
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      handleDownload();
    }
  };

  const handleCopyImage = async () => {
    if (!imageBlob || !canCopyImage) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': imageBlob }),
      ]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      handleDownload();
    }
  };

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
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
            <div className="grid grid-cols-2 gap-1 bg-zinc-950 p-1 rounded-full border border-white/10">
              <button
                type="button"
                disabled={!hasHighlighted}
                onClick={() => setShareMode('highlighted')}
                className={`relative py-1.5 text-xs font-semibold rounded-full transition-colors z-10 ${
                  !hasHighlighted
                    ? 'text-zinc-600 cursor-not-allowed'
                    : shareMode === 'highlighted'
                    ? 'text-white cursor-pointer'
                    : 'text-zinc-400 hover:text-zinc-200 cursor-pointer'
                }`}
              >
                {shareMode === 'highlighted' && hasHighlighted && (
                  <motion.div
                    layoutId="careerShareModePill"
                    transition={springSmooth}
                    className="absolute inset-0 bg-zinc-800 rounded-full border border-white/10 -z-10"
                  />
                )}
                Highlighted ({highlightedStats.length})
              </button>

              <button
                type="button"
                onClick={() => setShareMode('all')}
                className={`relative py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer z-10 ${
                  shareMode === 'all'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {shareMode === 'all' && (
                  <motion.div
                    layoutId="careerShareModePill"
                    transition={springSmooth}
                    className="absolute inset-0 bg-zinc-800 rounded-full border border-white/10 -z-10"
                  />
                )}
                All Stats (11)
              </button>
            </div>

            {/* Card Preview Surface */}
            <div className="rounded-2xl bg-zinc-950 border border-white/10 p-2.5 flex items-center justify-center min-h-[280px]">
              {generating ? (
                <div className="text-xs text-zinc-400 py-16">
                  Rendering career card...
                </div>
              ) : error ? (
                <div className="text-xs text-rose-300 py-16 text-center px-4">
                  {error}
                </div>
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`${meProfile.name} career stats card`}
                  className="w-full max-h-[50vh] object-contain rounded-xl"
                />
              ) : null}
            </div>

            {/* Share / Copy / Download Actions */}
            <div className="flex items-center gap-2">
              {canNativeShareFile ? (
                <>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    disabled={generating || !imageBlob}
                    onClick={handleNativeShare}
                    className="flex-1 py-3 px-4 rounded-full bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-zinc-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-lime-400/10 transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share Image</span>
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    disabled={generating || !previewUrl}
                    onClick={handleDownload}
                    className="p-3 rounded-full bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 border border-white/10 transition cursor-pointer"
                    title="Save PNG"
                    aria-label="Save PNG"
                  >
                    <Download className="w-4 h-4" />
                  </motion.button>
                </>
              ) : (
                <>
                  {canCopyImage && (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={generating || !imageBlob}
                      onClick={handleCopyImage}
                      className="flex-1 py-3 px-4 rounded-full bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-zinc-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-lime-400/10 transition cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Copied Image</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copy Image</span>
                        </>
                      )}
                    </motion.button>
                  )}
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    disabled={generating || !previewUrl}
                    onClick={handleDownload}
                    className={`${
                      canCopyImage
                        ? 'px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-white/10'
                        : 'flex-1 px-4 bg-lime-400 hover:bg-lime-300 text-zinc-950 font-bold'
                    } py-3 rounded-full disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer`}
                  >
                    <Download className="w-4 h-4" />
                    <span>Save PNG</span>
                  </motion.button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}