import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookmarkPlus,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { Player, SessionSettings } from '../../types';
import { DEFAULT_TITLE, easeApple } from '../../constants/ui';
import {
  formatMatchmakingShortLabel,
  formatRoundModeShortLabel,
  formatScoringShortLabel,
  getTemplateRosterSummary,
} from '../../utils/templates';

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

  if (!settings) return null;

  const isFixed = settings.partnerFormat === 'fixed';
  const rosterSummary = getTemplateRosterSummary(players, isFixed);
  const cleanName = templateName.trim() || defaultName.trim() || DEFAULT_TITLE;

  const handleSave = (includeRoster: boolean) => {
    onConfirmSave({
      name: cleanName,
      settings,
      players: includeRoster && rosterSummary.hasRoster ? players : undefined,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2, ease: easeApple }}
            className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center shrink-0">
                  <BookmarkPlus className="w-4 h-4 text-lime-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Save Match Template
                  </h2>
                  <p className="text-xs text-zinc-400 truncate">
                    Reuse this setup anytime in New Round Robin
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Template Name Input */}
            <div>
              <label
                htmlFor="template-name-input"
                className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5"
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
                className="w-full px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm font-medium text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-lime-400"
              />
            </div>

            {/* Settings Snapshot Pills */}
            <div className="p-3 rounded-2xl bg-zinc-950/80 border border-white/10 flex flex-wrap gap-1.5">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {isFixed ? 'Fixed Partners' : 'Rotating Partners'}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {settings.courts} {settings.courts === 1 ? 'Court' : 'Courts'}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {formatMatchmakingShortLabel(settings.mode, isFixed)}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {formatScoringShortLabel(settings.scoring)}
              </span>
              {settings.mode !== 'king_of_the_court' && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                  {formatRoundModeShortLabel(
                    settings.roundMode,
                    settings.targetRounds
                  )}
                </span>
              )}
            </div>

            {/* Save Mode Options */}
            <div className="space-y-2.5">
              <motion.button
                whileTap={{ scale: 0.985 }}
                type="button"
                onClick={() => handleSave(false)}
                className={`w-full p-4 rounded-2xl text-left flex items-start gap-3 transition cursor-pointer group ${
                  rosterSummary.hasRoster
                    ? 'bg-zinc-950/90 hover:bg-zinc-800/90 border border-white/10 hover:border-lime-400/40'
                    : 'bg-lime-400/10 hover:bg-lime-400/15 border border-lime-400/35 hover:border-lime-400/60'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                    rosterSummary.hasRoster
                      ? 'bg-white/5 group-hover:bg-lime-400/15 border border-white/10 group-hover:border-lime-400/30'
                      : 'bg-lime-400/20 border border-lime-400/30'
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
              </motion.button>

              {rosterSummary.hasRoster && (
                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="button"
                  onClick={() => handleSave(true)}
                  className="w-full p-4 rounded-2xl bg-lime-400/10 hover:bg-lime-400/15 border border-lime-400/35 hover:border-lime-400/60 text-left flex items-start gap-3 transition cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-xl bg-lime-400/20 border border-lime-400/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4 text-lime-300" />
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white group-hover:text-lime-300 transition-colors">
                        Customization + Roster
                      </span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-lime-400/20 text-lime-300 shrink-0">
                        {rosterSummary.countLabel}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Save all match settings along with these players, DUPRs,
                      and partner pairings.
                    </p>
                    {rosterSummary.previewNames && (
                      <p className="text-[11px] text-zinc-500 truncate pt-0.5">
                        {rosterSummary.previewNames}
                      </p>
                    )}
                  </div>
                </motion.button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}