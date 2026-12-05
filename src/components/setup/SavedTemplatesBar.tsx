import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, Check, ChevronDown, Users, X } from 'lucide-react';
import { SavedMatchTemplate } from '../../types';
import { transitionMaterialStandard } from '../../constants/ui';
import { useMatchTemplatesContext } from '../../context/MatchTemplatesContext';
import {
  getTemplateBadgeSummary,
  getTemplateRosterSummary,
} from '../../utils/templates';
import {
  m3CardInteractive,
  m3FilterChip,
  m3IconButton,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';

interface SavedTemplatesBarProps {
  onApplyTemplate: (template: SavedMatchTemplate) => void;
}

export function SavedTemplatesBar({ onApplyTemplate }: SavedTemplatesBarProps) {
  const { savedTemplates, handleDeleteMatchTemplate } =
    useMatchTemplatesContext();
  const [isExpanded, setIsExpanded] = useState(false);
  const [appliedTemplate, setAppliedTemplate] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    if (!appliedTemplate) return;
    const timer = window.setTimeout(() => setAppliedTemplate(null), 2200);
    return () => window.clearTimeout(timer);
  }, [appliedTemplate]);

  if (savedTemplates.length === 0) return null;

  const handleSelect = (template: SavedMatchTemplate) => {
    onApplyTemplate(template);
    setAppliedTemplate({ id: template.id, name: template.name });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={transitionMaterialStandard}
      className={`${m3NestedSurface} overflow-hidden`}
    >
      {/* Collapsible Header Trigger */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface-container-high transition-colors cursor-pointer"
      >
        <div className={`flex items-center gap-1.5 ${m3SectionLabel} min-w-0`}>
          <Bookmark className="w-3.5 h-3.5 text-lime-400 shrink-0" />
          <span className="truncate">
            Saved Templates ({savedTemplates.length})
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <AnimatePresence>
            {appliedTemplate && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={transitionMaterialStandard}
                className={`${m3FilterChip} inline-flex items-center gap-1 text-[11px] font-bold text-lime-300 bg-lime-400/15 border-lime-400/30 px-2 py-0.5 cursor-default`}
              >
                <Check className="w-3 h-3" />
                <span>Applied</span>
              </motion.span>
            )}
          </AnimatePresence>

          <motion.span
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={transitionMaterialStandard}
            className="text-zinc-400 flex items-center justify-center"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
        </div>
      </button>

      {/* Expandable Template Grid */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={transitionMaterialStandard}
            className="overflow-hidden"
          >
            <div className="px-3.5 pb-3.5 pt-1 border-t border-outline-variant bg-surface-container">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pt-2">
                <AnimatePresence initial={false}>
                  {savedTemplates.map((template) => {
                    const isFixed =
                      template.settings.partnerFormat === 'fixed';
                    const rosterSummary = getTemplateRosterSummary(
                      template.players,
                      isFixed
                    );
                    const isJustApplied = appliedTemplate?.id === template.id;

                    return (
                      <motion.div
                        key={template.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={transitionMaterialStandard}
                        onClick={() => handleSelect(template)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelect(template);
                          }
                        }}
                        className={`${m3CardInteractive} group px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left ${
                          isJustApplied
                            ? 'bg-lime-400/12 border-lime-400/45'
                            : 'bg-surface-container-low hover:bg-surface-container-high border-outline-variant hover:border-lime-400/45'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-zinc-100 group-hover:text-lime-300 truncate transition-colors">
                            {template.name}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {getTemplateBadgeSummary(template)}
                          </div>
                          {rosterSummary.hasRoster && (
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-lime-300 pt-0.5">
                              <Users className="w-2.5 h-2.5" />
                              <span>{rosterSummary.countLabel}</span>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteMatchTemplate(template.id);
                          }}
                          className={`${m3IconButton} p-1 text-zinc-500 hover:text-rose-400 shrink-0`}
                          title={`Delete template "${template.name}"`}
                          aria-label={`Delete template ${template.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}