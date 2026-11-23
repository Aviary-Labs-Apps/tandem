import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Flag, Trophy, X } from 'lucide-react';
import { TournamentSession } from '../../types';
import { getEffectiveMatchStatus, getScoringRuleSpec } from '../../utils/scoring';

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
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-3xl p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center shrink-0">
                  <Flag className="w-5 h-5 text-lime-400" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">
                    End Round Robin?
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Finalize standings and lock scores for all players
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

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-zinc-950/70 border border-white/10">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Rounds Played
                </p>
                <p className="text-xl font-bold text-white mt-0.5">
                  {session.rounds.length}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-zinc-950/70 border border-white/10">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Finalized Games
                </p>
                <p className="text-xl font-bold text-lime-400 mt-0.5">
                  {totalFinalGames}
                </p>
              </div>
            </div>

            {unfinishedInLatestRound > 0 && latestRound ? (
              <div className="p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  {unfinishedInLatestRound}{' '}
                  {unfinishedInLatestRound === 1 ? 'court' : 'courts'} in Round{' '}
                  {latestRound.roundNumber} still{' '}
                  {unfinishedInLatestRound === 1 ? 'has' : 'have'} an unfinished or
                  invalid score ({ruleSpec.shortLabel}). Unfinished games won’t count
                  toward final standings.
                </span>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-zinc-300 flex items-start gap-2.5">
                <Trophy className="w-4 h-4 text-lime-400 shrink-0 mt-0.5" />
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
                className="flex-1 py-3 px-4 rounded-full bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-zinc-200 transition cursor-pointer"
              >
                Keep Playing
              </button>
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onConfirm}
                className="flex-1 py-3 px-4 rounded-full bg-lime-400 hover:bg-lime-300 text-sm font-bold text-zinc-950 shadow-lg shadow-lime-400/10 transition cursor-pointer"
              >
                End Round Robin
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}