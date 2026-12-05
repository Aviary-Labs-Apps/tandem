import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { LeaderboardRow, Player, TournamentSession } from '../../types';
import { useThemeContext } from '../../context/ThemeContext';
import { renderResultsCardBlob } from '../../utils/resultsCardCanvas';
import { m3NestedSurface } from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';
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
  const { theme } = useThemeContext();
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

    renderResultsCardBlob(
      session,
      leaderboard,
      playerLookup,
      activeSessionMeId,
      theme
    )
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
  }, [isOpen, session, leaderboard, playerLookup, activeSessionMeId, theme]);

  const fileName = `${session.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'tandem'}-results.png`;

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} size="md">
      <ModalHeader
        title="Share Results Card"
        icon={<Trophy className="w-4 h-4 text-accent-icon" />}
        onClose={onClose}
      />

      {/* Card Preview Surface */}
      <div className={`${m3NestedSurface} p-2.5 flex items-center justify-center min-h-[280px]`}>
        {generating ? (
          <div className="text-xs text-ink-muted py-16">
            Rendering podium card...
          </div>
        ) : error ? (
          <div className="text-xs text-danger-ink py-16 text-center px-4">
            {error}
          </div>
        ) : previewUrl ? (
          <img
            src={previewUrl}
            alt="Round robin podium results card"
            className="w-full max-h-[52vh] object-contain rounded-lg"
          />
        ) : null}
      </div>

      {/* Share / Copy / Save Actions */}
      <ShareImageActions
        blob={imageBlob}
        previewUrl={previewUrl}
        fileName={fileName}
        shareTitle={`${session.title} - Final Results`}
        disabled={generating}
        resetKey={isOpen}
      />
    </ModalShell>
  );
}
