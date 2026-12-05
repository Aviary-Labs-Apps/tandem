import { useEffect, useState } from 'react';
import { Check, Copy, Download, Share2 } from 'lucide-react';
import { m3ButtonPrimary, m3ButtonTonal } from '../ui/surfaces';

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
          <button
            type="button"
            disabled={disabled || !blob}
            onClick={handleNativeShare}
            className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50`}
          >
            <Share2 className="w-4 h-4" />
            <span>Share Image</span>
          </button>
          <button
            type="button"
            disabled={disabled || !previewUrl}
            onClick={handleDownload}
            className={`${m3ButtonTonal} p-3 border border-outline disabled:opacity-50`}
            title="Save PNG"
            aria-label="Save PNG"
          >
            <Download className="w-4 h-4" />
          </button>
        </>
      ) : (
        <>
          {canCopyImage && (
            <button
              type="button"
              disabled={disabled || !blob}
              onClick={handleCopyImage}
              className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50`}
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
            </button>
          )}
          <button
            type="button"
            disabled={disabled || !previewUrl}
            onClick={handleDownload}
            className={`${
              canCopyImage
                ? `${m3ButtonTonal} px-4 border border-outline`
                : `${m3ButtonPrimary} flex-1 px-4`
            } py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50`}
          >
            <Download className="w-4 h-4" />
            <span>Save PNG</span>
          </button>
        </>
      )}
    </div>
  );
}
