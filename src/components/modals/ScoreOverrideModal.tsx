import React from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { ModalShell } from './ModalShell';

export interface PendingScoreOverride {
  roundIndex: number;
  matchId: string;
  courtDisplay: string;
  teamANames: string;
  teamBNames: string;
  scoreA: number;
  scoreB: number;
}

interface ScoreOverrideModalProps {
  pendingOverride: PendingScoreOverride | null;
  ruleShortLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ScoreOverrideModal({
  pendingOverride,
  ruleShortLabel,
  onClose,
  onConfirm,
}: ScoreOverrideModalProps) {
  return (
    <ModalShell isOpen={Boolean(pendingOverride)} onClose={onClose}>
      {pendingOverride && (
        <>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-lime-400/15 border border-lime-400/30 text-lime-300 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-lime-400">
                Court {pendingOverride.courtDisplay} • Manual Override
              </div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Finalize {pendingOverride.scoreA}–{pendingOverride.scoreB} Score?
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                This bypasses the{' '}
                <span className="text-zinc-200 font-semibold">{ruleShortLabel}</span> rule and
                counts this match as official in the leaderboard standings.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-zinc-950/80 border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate ${
                  pendingOverride.scoreA > pendingOverride.scoreB
                    ? 'font-bold text-white'
                    : 'text-zinc-400'
                }`}
              >
                {pendingOverride.teamANames}
              </span>
              <span
                className={`font-mono text-sm font-extrabold px-2 py-0.5 rounded-lg ${
                  pendingOverride.scoreA > pendingOverride.scoreB
                    ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                    : 'text-zinc-400'
                }`}
              >
                {pendingOverride.scoreA}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate ${
                  pendingOverride.scoreB > pendingOverride.scoreA
                    ? 'font-bold text-white'
                    : 'text-zinc-400'
                }`}
              >
                {pendingOverride.teamBNames}
              </span>
              <span
                className={`font-mono text-sm font-extrabold px-2 py-0.5 rounded-lg ${
                  pendingOverride.scoreB > pendingOverride.scoreA
                    ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                    : 'text-zinc-400'
                }`}
              >
                {pendingOverride.scoreB}
              </span>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={onConfirm}
              className="flex-1 py-2.5 px-4 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              Confirm Override
            </motion.button>
          </div>
        </>
      )}
    </ModalShell>
  );
}