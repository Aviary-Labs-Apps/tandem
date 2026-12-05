import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { Player, SessionSettings } from '../../types';
import { DEFAULT_TITLE } from '../../constants/ui';
import {
  formatMatchmakingShortLabel,
  formatRoundModeShortLabel,
  formatScoringShortLabel,
  getTemplateRosterSummary,
} from '../../utils/templates';
import {
  m3CardInteractive,
  m3Input,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

interface SaveTemplateModalProps {
  isOpen: boolean;
  defaultName: string;
  settings: SessionSettings | null;
  players?: Player[];
  onClose: () => void;
  onConfirmSave: (params: {
    name: string;
    settings: SessionSettings;
    players?: Player[];
  }) => void;
}

export function SaveTemplateModal({
  isOpen,
  defaultName,
  settings,
  players = [],
  onClose,
  onConfirmSave,
}: SaveTemplateModalProps) {
  const [templateName, setTemplateName] = useState(
    defaultName.trim() || DEFAULT_TITLE
  );

  useEffect(() => {
    if (isOpen) {
      setTemplateName(defaultName.trim() || DEFAULT_TITLE);
    }
  }, [isOpen, defaultName]);

  const isFixed = settings?.partnerFormat === 'fixed';
  const rosterSummary = getTemplateRosterSummary(players, isFixed);
  const cleanName = templateName.trim() || defaultName.trim() || DEFAULT_TITLE;

  const handleSave = (includeRoster: boolean) => {
    if (!settings) return;
    onConfirmSave({
      name: cleanName,
      settings,
      players: includeRoster && rosterSummary.hasRoster ? players : undefined,
    });
    onClose();
  };

  return (
    <ModalShell
      isOpen={Boolean(isOpen && settings)}
      onClose={onClose}
      size="md"
    >
      {settings && (
        <>
          <ModalHeader
            title="Save Match Template"
            icon={<BookmarkPlus className="w-4 h-4 text-lime-400" />}
            onClose={onClose}
          />

          {/* Template Name Input */}
          <div>
            <label
              htmlFor="template-name-input"
              className={`block ${m3SectionLabel} mb-1.5`}
            >
              Template Name
            </label>
            <input
              id="template-name-input"
              type="text"
              maxLength={60}
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder={DEFAULT_TITLE}
              className={`${m3Input} w-full px-4 py-2.5 text-sm font-semibold`}
            />
          </div>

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

          {/* Save Mode Options */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => handleSave(false)}
              className={`w-full p-4 rounded-xl text-left flex items-start gap-3 transition-colors cursor-pointer group border ${
                rosterSummary.hasRoster
                  ? `${m3CardInteractive} bg-surface-container-low hover:bg-surface-container-highest border-outline hover:border-lime-400/45`
                  : 'bg-lime-400/12 hover:bg-lime-400/18 border-lime-400/35 hover:border-lime-400/60'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors border ${
                  rosterSummary.hasRoster
                    ? 'bg-surface-container-high group-hover:bg-lime-400/15 border-outline-variant group-hover:border-lime-400/35'
                    : 'bg-lime-400/20 border-lime-400/35'
                }`}
              >
                <SlidersHorizontal
                  className={`w-4 h-4 transition-colors ${
                    rosterSummary.hasRoster
                      ? 'text-zinc-300 group-hover:text-lime-400'
                      : 'text-lime-300'
                  }`}
                />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="text-sm font-bold text-white group-hover:text-lime-300 transition-colors">
                  {rosterSummary.hasRoster
                    ? 'Customization Settings Only'
                    : 'Save Match Template'}
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Save courts, partner format, matchmaking, and scoring rules
                  without a roster.
                </p>
              </div>
            </button>

            {rosterSummary.hasRoster && (
              <button
                type="button"
                onClick={() => handleSave(true)}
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
                    Save all match settings along with these players, DUPRs,
                    and partner pairings.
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