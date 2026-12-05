import React from 'react';
import { motion } from 'motion/react';
import { Info, Share2, Trophy } from 'lucide-react';
import { transitionMaterialStandard } from '../../constants/ui';
import { useTournamentSessionContext } from '../../context/TournamentSessionContext';
import { m3ButtonOutlined, m3ButtonPrimary, m3Card } from '../ui/surfaces';

interface StandingsTabProps {
  isFinished: boolean;
  hasCompletedGames: boolean;
  onOpenShareResults: () => void;
}

export function StandingsTab({
  isFinished,
  hasCompletedGames,
  onOpenShareResults,
}: StandingsTabProps) {
  const { leaderboard, activeSessionMeId } = useTournamentSessionContext();

  return (
    <motion.div
      key="standings"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={transitionMaterialStandard}
      className="space-y-3.5"
    >
      {(isFinished || hasCompletedGames) && (
        <div
          className={`${m3Card} px-4 py-3.5 flex items-center justify-between gap-3 ${
            isFinished ? 'border-lime-400/35' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isFinished
                  ? 'bg-lime-400/12 border-lime-400/30 text-lime-400'
                  : 'bg-surface-container-high border-outline-variant text-zinc-300'
              }`}
            >
              <Trophy className="w-4 h-4" />
            </div>
            <div className="text-sm font-bold text-white truncate">
              {isFinished ? 'Final Standings' : 'Live Standings'}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenShareResults}
            className={`${
              isFinished
                ? `${m3ButtonPrimary} px-4 py-2 text-xs`
                : `${m3ButtonOutlined} px-4 py-2 text-xs rounded-full`
            } shrink-0 inline-flex items-center gap-1.5`}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Results</span>
          </button>
        </div>
      )}

      <div className={`${m3Card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-zinc-400 text-[11px] uppercase tracking-wider bg-surface-container-low">
                <th className="py-3.5 px-4 font-semibold">#</th>
                <th className="py-3.5 px-3 font-semibold">Player</th>
                <th className="py-3.5 px-2.5 text-center font-semibold">W-L</th>
                <th className="py-3.5 px-2.5 text-center font-semibold">Win %</th>
                <th className="py-3.5 px-2.5 text-center font-semibold">PF</th>
                <th className="py-3.5 px-4 text-right font-semibold">+/-</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {leaderboard.map((row, idx) => {
                const isMe = row.playerId === activeSessionMeId;
                return (
                  <motion.tr
                    layout
                    transition={transitionMaterialStandard}
                    key={row.playerId}
                    className={
                      isMe ? 'bg-lime-400/[0.08]' : 'hover:bg-surface-container-high'
                    }
                  >
                    <td
                      className={`py-3.5 px-4 font-bold tabular-nums ${
                        idx === 0 && row.gamesPlayed > 0
                          ? 'text-lime-400'
                          : 'text-zinc-500'
                      }`}
                    >
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-zinc-100">{row.name}</span>
                        {isMe && (
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.5 rounded-md">
                            You
                          </span>
                        )}
                      </div>
                      {row.dupr && (
                        <div className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                          DUPR {row.dupr.toFixed(2)}
                          {row.duprDelta !== undefined && row.gamesPlayed > 0 && (
                            <span
                              className={`ml-1.5 font-semibold ${
                                row.duprDelta >= 0 ? 'text-lime-400' : 'text-rose-400'
                              }`}
                            >
                              ({row.duprDelta >= 0 ? '+' : ''}
                              {row.duprDelta.toFixed(2)})
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-2.5 text-center font-semibold tabular-nums text-zinc-300">
                      {row.wins}-{row.losses}
                    </td>
                    <td className="py-3.5 px-2.5 text-center font-bold tabular-nums text-white">
                      {Math.round(row.winPct * 100)}%
                    </td>
                    <td className="py-3.5 px-2.5 text-center font-mono tabular-nums text-xs text-zinc-400">
                      {row.pointsFor}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono tabular-nums font-bold ${
                        row.pointDiff > 0
                          ? 'text-lime-400'
                          : row.pointDiff < 0
                          ? 'text-rose-400'
                          : 'text-zinc-500'
                      }`}
                    >
                      {row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 border-t border-outline-variant bg-surface-container-low flex items-center gap-1.5 text-[11px] text-zinc-400">
          <Info className="w-3.5 h-3.5 text-lime-400 shrink-0" />
          <span>
            Ranked by <strong className="text-zinc-300 font-semibold">Win %</strong> •
            Tiebreakers:{' '}
            <strong className="text-zinc-300 font-semibold">1. Point Diff (+/-)</strong>,{' '}
            <strong className="text-zinc-300 font-semibold">2. Points Scored (PF)</strong>
          </span>
        </div>
      </div>
    </motion.div>
  );
}