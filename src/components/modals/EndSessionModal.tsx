import { AlertTriangle, Flag, Trophy } from 'lucide-react';
import { TournamentSession } from '../../types';
import {
  getScoringRuleSpec,
  summarizeSessionProgress,
} from '../../utils/scoring';
import {
  m3ButtonPrimary,
  m3ButtonTonal,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

interface EndSessionModalProps {
  isOpen: boolean;
  session: TournamentSession;
  onClose: () => void;
  onConfirm: () => void;
}

export function EndSessionModal({
  isOpen,
  session,
  onClose,
  onConfirm,
}: EndSessionModalProps) {
  const ruleSpec = getScoringRuleSpec(session.settings.scoring);
  const summary = summarizeSessionProgress(session);

  const skippedRoundsLabel =
    summary.skippedTrailingRounds === 1
      ? `Round ${summary.skippedRoundStartNumber}`
      : `Rounds ${summary.skippedRoundStartNumber}–${summary.skippedRoundEndNumber}`;

  const unfinishedLocationLabel =
    summary.unfinishedRoundNumbers.length === 1
      ? `Round ${summary.unfinishedRoundNumbers[0]}`
      : `Rounds ${summary.unfinishedRoundNumbers.join(', ')}`;

  const playedRoundsLabel =
    summary.activeRoundCount === 1
      ? 'Round 1'
      : `Rounds 1–${summary.activeRoundCount}`;

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} size="md">
      <ModalHeader
        title="End Round Robin?"
        subtitle="Finalize standings and lock scores for all players"
        icon={<Flag className="w-4 h-4 text-accent-icon" />}
        onClose={onClose}
      />

      <div className="grid grid-cols-2 gap-2.5">
        <div className={`${m3NestedSurface} p-3`}>
          <p className={m3SectionLabel}>Rounds Played</p>
          <p className="text-xl font-bold tabular-nums text-ink-strong mt-0.5">
            {summary.activeRoundCount}
          </p>
        </div>
        <div className={`${m3NestedSurface} p-3`}>
          <p className={m3SectionLabel}>Finalized Games</p>
          <p className="text-xl font-bold tabular-nums text-accent-ink mt-0.5">
            {summary.totalFinalGames}
          </p>
        </div>
      </div>

      {summary.activeRoundCount === 0 ? (
        <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning-ink-soft flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
          <span>
            No completed or in-progress games have been recorded yet. Ending now
            will lock the session with an empty leaderboard.
          </span>
        </div>
      ) : summary.unfinishedInActiveRounds > 0 ? (
        <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning-ink-soft flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
          <span>
            {summary.unfinishedInActiveRounds}{' '}
            {summary.unfinishedInActiveRounds === 1 ? 'court' : 'courts'} in{' '}
            {unfinishedLocationLabel} still{' '}
            {summary.unfinishedInActiveRounds === 1 ? 'has' : 'have'} an unfinished
            or invalid score ({ruleSpec.shortLabel}). Unfinished games won&apos;t
            count toward final standings.
            {summary.skippedTrailingRounds > 0 &&
              ` Unplayed ${skippedRoundsLabel} won't be included.`}
          </span>
        </div>
      ) : (
        <div className={`${m3NestedSurface} p-3.5 text-xs text-ink-tertiary flex items-start gap-2.5`}>
          <Trophy className="w-4 h-4 text-accent-icon shrink-0 mt-0.5" />
          <span>
            {summary.skippedTrailingRounds > 0
              ? `All scores in ${playedRoundsLabel} are final. Unplayed ${skippedRoundsLabel} won't be included, and ending will lock final standings.`
              : `All scores in ${playedRoundsLabel} are final. Ending will lock the session and open the final leaderboard.`}
          </span>
        </div>
      )}

      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onClose}
          className={`${m3ButtonTonal} flex-1 py-3 px-4 text-sm`}
        >
          Keep Playing
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm`}
        >
          End Round Robin
        </button>
      </div>
    </ModalShell>
  );
}