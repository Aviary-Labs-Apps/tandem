import { AlertTriangle, Flag, Trophy } from 'lucide-react';
import { TournamentSession } from '../../types';
import { getEffectiveMatchStatus, getScoringRuleSpec } from '../../utils/scoring';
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

  let totalFinalGames = 0;
  session.rounds.forEach((round) => {
    round.matches.forEach((match) => {
      if (getEffectiveMatchStatus(match, session.settings.scoring).status === 'final') {
        totalFinalGames++;
      }
    });
  });

  const latestRound = session.rounds[session.rounds.length - 1];
  const unfinishedInLatestRound = latestRound
    ? latestRound.matches.filter(
        (m) => getEffectiveMatchStatus(m, session.settings.scoring).status !== 'final'
      ).length
    : 0;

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
            {session.rounds.length}
          </p>
        </div>
        <div className={`${m3NestedSurface} p-3`}>
          <p className={m3SectionLabel}>Finalized Games</p>
          <p className="text-xl font-bold tabular-nums text-accent-ink mt-0.5">
            {totalFinalGames}
          </p>
        </div>
      </div>

      {unfinishedInLatestRound > 0 && latestRound ? (
        <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning-ink-soft flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
          <span>
            {unfinishedInLatestRound}{' '}
            {unfinishedInLatestRound === 1 ? 'court' : 'courts'} in Round{' '}
            {latestRound.roundNumber} still{' '}
            {unfinishedInLatestRound === 1 ? 'has' : 'have'} an unfinished or
            invalid score ({ruleSpec.shortLabel}). Unfinished games won&apos;t count
            toward final standings.
          </span>
        </div>
      ) : (
        <div className={`${m3NestedSurface} p-3.5 text-xs text-ink-tertiary flex items-start gap-2.5`}>
          <Trophy className="w-4 h-4 text-accent-icon shrink-0 mt-0.5" />
          <span>
            All scores in Round {latestRound?.roundNumber ?? session.rounds.length}{' '}
            are final. Ending will lock the session and open the final
            leaderboard.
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