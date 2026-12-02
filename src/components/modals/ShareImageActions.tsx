import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Download, Share2 } from 'lucide-react';

interface ShareImageActionsProps {
  blob: Blob | null;
  previewUrl: string | null;
  fileName: string;
  shareTitle: string;
  disabled?: boolean;
  resetKey?: unknown;
}

/**
 * Shared footer actions (native Web Share API file share, clipboard PNG copy, and PNG download)
 * for image-generating share modals.
 */
export function ShareImageActions({
  blob,
  previewUrl,
  fileName,
  shareTitle,
  disabled = false,
  resetKey,
}: ShareImageActionsProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [previewUrl, resetKey]);

  const canNativeShareFile = (() => {
    if (!blob || typeof navigator === 'undefined' || !navigator.share) {
      return false;
    }
    try {
      const testFile = new File([blob], fileName, { type: 'image/png' });
      return Boolean(navigator.canShare?.({ files: [testFile] }));
    } catch {
      return false;
    }
  })();

  const canCopyImage =
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined';

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleNativeShare = async () => {
    if (!blob) return;
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      await navigator.share({
        title: shareTitle,
        files: [file],
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      handleDownload();
    }
  };

  const handleCopyImage = async () => {
    if (!blob || !canCopyImage) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      handleDownload();
    }
  };

  return (
    <div className="flex items-center gap-2">
      {canNativeShareFile ? (
        <>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            disabled={disabled || !blob}
            onClick={handleNativeShare}
            className="flex-1 py-3 px-4 rounded-full bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-zinc-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-lime-400/10 transition cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Image</span>
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            disabled={disabled || !previewUrl}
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
              disabled={disabled || !blob}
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
            disabled={disabled || !previewUrl}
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
  );
}
