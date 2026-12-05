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
            icon={<Trophy className="w-5 h-5 text-accent-icon" />}
            subtitle="Switch the scoring rule for in-progress and future games in this round robin."
          />

          <div className={`${m3NestedSurface} p-3.5 space-y-2.5 text-xs`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container-high border border-outline-variant text-ink-tertiary font-semibold">
                {currentSpec.label}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-accent/12 border border-accent/35 text-accent-ink font-semibold">
                {nextSpec.label}
              </span>
            </div>
            <p className="text-ink-muted leading-relaxed pt-2 border-t border-outline-variant">
              Previously completed games keep their recorded scores and results.
              Any in-progress or future matches will use{' '}
              <span className="text-ink-secondary font-semibold">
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
