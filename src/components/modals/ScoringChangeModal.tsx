import React from 'react';
import { ArrowRight, Trophy } from 'lucide-react';
import { ScoringFormat } from '../../types';
import { getScoringRuleSpec } from '../../utils/scoring';
import {
  m3ButtonPrimary,
  m3ButtonTonal,
  m3NestedSurface,
} from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

interface ScoringChangeModalProps {
  currentScoring: ScoringFormat;
  pendingScoring: ScoringFormat | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ScoringChangeModal({
  currentScoring,
  pendingScoring,
  onClose,
  onConfirm,
}: ScoringChangeModalProps) {
  const currentSpec = getScoringRuleSpec(currentScoring);
  const nextSpec = pendingScoring ? getScoringRuleSpec(pendingScoring) : null;

  return (
    <ModalShell isOpen={Boolean(pendingScoring)} onClose={onClose}>
      {nextSpec && (
        <>
          <ModalHeader
            eyebrow="Active Session Rule"
            title="Change Scoring Format?"
            icon={<Trophy className="w-5 h-5 text-lime-400" />}
            subtitle="Switch the scoring rule for in-progress and future games in this round robin."
          />

          <div className={`${m3NestedSurface} p-3.5 space-y-2.5 text-xs`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container-high border border-outline-variant text-zinc-300 font-semibold">
                {currentSpec.label}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-lime-400/12 border border-lime-400/35 text-lime-300 font-semibold">
                {nextSpec.label}
              </span>
            </div>
            <p className="text-zinc-400 leading-relaxed pt-2 border-t border-outline-variant">
              Previously completed games keep their recorded scores and results.
              Any in-progress or future matches will use{' '}
              <span className="text-zinc-200 font-semibold">
                {nextSpec.shortLabel}
              </span>
              .
            </p>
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
              Update Format
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}
