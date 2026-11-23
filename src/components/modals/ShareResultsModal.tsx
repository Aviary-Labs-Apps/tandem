import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Download, Share2, Trophy, X } from 'lucide-react';
import { LeaderboardRow, Player, TournamentSession } from '../../types';
import { renderResultsCardBlob } from '../../utils/resultsCardCanvas';

interface ShareResultsModalProps {
  isOpen: boolean;
  session: TournamentSession;
  leaderboard: LeaderboardRow[];
  playerLookup: Record<string, Player>;
  activeSessionMeId?: string;
  onClose: () => void;
}

export function ShareResultsModal({
  isOpen,
  session,
  leaderboard,
  playerLookup,
  activeSessionMeId,
  onClose,
}: ShareResultsModalProps) {
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    setGenerating(true);
    setError(null);
    setCopied(false);

    renderResultsCardBlob(session, leaderboard, playerLookup, activeSessionMeId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageBlob(blob);
        setPreviewUrl(objectUrl);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to generate results card.'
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
  }, [isOpen, session, leaderboard, playerLookup, activeSessionMeId]);

  const fileName = `${session.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'tandem'}-results.png`;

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
        title: `${session.title} — Final Results`,
        files: [file],
      });
    } catch (err: unknown) {
      // Ignore user cancellation of the OS share sheet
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
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center shrink-0">
                  <Trophy className="w-4 h-4 text-lime-400" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Share Results Card
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Podium summary ready for group chat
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

            {/* Card Preview Surface */}
            <div className="rounded-2xl bg-zinc-950 border border-white/10 p-2.5 flex items-center justify-center min-h-[280px]">
              {generating ? (
                <div className="text-xs text-zinc-400 py-16">
                  Rendering podium card...
                </div>
              ) : error ? (
                <div className="text-xs text-rose-300 py-16 text-center px-4">
                  {error}
                </div>
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Round robin podium results card"
                  className="w-full max-h-[52vh] object-contain rounded-xl"
                />
              ) : null}
            </div>

            {/* Share / Copy / Save Actions */}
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