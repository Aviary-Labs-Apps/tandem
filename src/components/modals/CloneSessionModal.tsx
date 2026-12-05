import { Copy, SlidersHorizontal, Users } from 'lucide-react';
import { RecentSession } from '../../utils/storage';
import {
  formatMatchmakingShortLabel,
  formatRoundModeShortLabel,
  formatScoringShortLabel,
  getTemplateRosterSummary,
} from '../../utils/templates';
import { m3CardInteractive, m3NestedSurface } from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

interface CloneSessionModalProps {
  sourceSession: RecentSession | null;
  onClose: () => void;
  onConfirmClone: (source: RecentSession, includeRoster: boolean) => void;
}

export function CloneSessionModal({
  sourceSession,
  onClose,
  onConfirmClone,
}: CloneSessionModalProps) {
  const settings = sourceSession?.settings;
  const players = sourceSession?.players ?? [];
  const isFixed = settings?.partnerFormat === 'fixed';
  const rosterSummary = getTemplateRosterSummary(players, isFixed);

  return (
    <ModalShell
      isOpen={Boolean(sourceSession && settings)}
      onClose={onClose}
      size="md"
    >
      {sourceSession && settings && (
        <>
          <ModalHeader
            title="Copy Session Setup"
            subtitle={sourceSession.title}
            icon={<Copy className="w-4 h-4 text-lime-400" />}
            onClose={onClose}
          />

          {/* Settings Snapshot Chips */}
          <div className={`${m3NestedSurface} p-3 flex flex-wrap gap-1.5`}>
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-high text-zinc-200 border border-outline-variant">
              {isFixed ? 'Fixed Partners' : 'Rotating Partners'}
            </span>
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-high text-zinc-200 border border-outline-variant">
              {settings.courts} {settings.courts === 1 ? 'Court' : 'Courts'}
            </span>
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-high text-zinc-200 border border-outline-variant">
              {formatMatchmakingShortLabel(settings.mode, isFixed)}
            </span>
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-high text-zinc-200 border border-outline-variant">
              {formatScoringShortLabel(settings.scoring)}
            </span>
            {settings.mode !== 'king_of_the_court' && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-high text-zinc-200 border border-outline-variant">
                {formatRoundModeShortLabel(
                  settings.roundMode,
                  settings.targetRounds
                )}
              </span>
            )}
          </div>

          {/* Clone Mode Options */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onConfirmClone(sourceSession, false)}
              className={`${m3CardInteractive} w-full p-4 rounded-xl bg-surface-container-low hover:bg-surface-container-highest border-outline hover:border-lime-400/45 text-left flex items-start gap-3 group`}
            >
              <div className="w-9 h-9 rounded-lg bg-surface-container-high group-hover:bg-lime-400/15 border border-outline-variant group-hover:border-lime-400/35 flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                <SlidersHorizontal className="w-4 h-4 text-zinc-300 group-hover:text-lime-400 transition-colors" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="text-sm font-bold text-white group-hover:text-lime-300 transition-colors">
                  Match Customization Only
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Copy courts, partner format, matchmaking, and scoring rules
                  with an empty roster.
                </p>
              </div>
            </button>

            {rosterSummary.hasRoster && (
              <button
                type="button"
                onClick={() => onConfirmClone(sourceSession, true)}
                className="w-full p-4 rounded-xl bg-lime-400/12 hover:bg-lime-400/18 border border-lime-400/35 hover:border-lime-400/60 text-left flex items-start gap-3 transition-colors cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-lg bg-lime-400/20 border border-lime-400/35 flex items-center justify-center shrink-0 mt-0.5">
                  <Users className="w-4 h-4 text-lime-300" />
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white group-hover:text-lime-300 transition-colors">
                      Customization + Roster
                    </span>
                    <span className="text-[11px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-md bg-lime-400/20 text-lime-300 shrink-0">
                      {rosterSummary.countLabel}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Copy all match settings plus your players, DUPRs, and
                    partner pairings.
                  </p>
                  {rosterSummary.previewNames && (
                    <p className="text-[11px] text-zinc-400 truncate pt-0.5">
                      {rosterSummary.previewNames}
                    </p>
                  )}
                </div>
              </button>
            )}
          </div>
        </>
      )}
    </ModalShell>
  );
}