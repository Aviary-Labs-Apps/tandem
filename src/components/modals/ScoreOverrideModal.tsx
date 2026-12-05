import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  m3ButtonPrimary,
  m3ButtonTonal,
  m3NestedSurface,
} from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

export interface PendingScoreOverride {
  roundIndex: number;
  matchId: string;
  courtDisplay: string;
  teamANames: string;
  teamBNames: string;
  scoreA: number;
  scoreB: number;
  ruleShortLabel?: string;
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
          <ModalHeader
            eyebrow={`Court ${pendingOverride.courtDisplay} • Manual Override`}
            title={`Finalize ${pendingOverride.scoreA}-${pendingOverride.scoreB} Score?`}
            icon={<ShieldCheck className="w-5 h-5 text-lime-400" />}
            subtitle={
              <>
                This bypasses the{' '}
                <span className="text-zinc-200 font-semibold">{ruleShortLabel}</span> rule and
                counts this match as official in the leaderboard standings.
              </>
            }
          />

          <div className={`${m3NestedSurface} p-3.5 space-y-2 text-xs`}>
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
                className={`font-mono tabular-nums text-sm font-bold px-2 py-0.5 rounded-lg ${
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
                className={`font-mono tabular-nums text-sm font-bold px-2 py-0.5 rounded-lg ${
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
              className={`${m3ButtonTonal} flex-1 py-2.5 px-4 text-xs sm:text-sm`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`${m3ButtonPrimary} flex-1 py-2.5 px-4 text-xs sm:text-sm`}
            >
              Confirm Override
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}