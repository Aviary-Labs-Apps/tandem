import { useEffect, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { LeaderboardRow, Player, TournamentSession } from '../../types';
import { renderResultsCardBlob } from '../../utils/resultsCardCanvas';
import { ModalShell } from './ModalShell';
import { ShareImageActions } from './ShareImageActions';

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    setGenerating(true);
    setError(null);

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

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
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
      <ShareImageActions
        blob={imageBlob}
        previewUrl={previewUrl}
        fileName={fileName}
        shareTitle={`${session.title} — Final Results`}
        disabled={generating}
        resetKey={isOpen}
      />
    </ModalShell>
  );
}
