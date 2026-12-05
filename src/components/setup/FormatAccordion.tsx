import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import {
  MatchmakingMode,
  RoundGenerationMode,
  ScoringFormat,
  SessionSettings,
} from '../../types';
import {
  MATCHMAKING_OPTIONS,
  transitionMaterialStandard,
} from '../../constants/ui';
import { CustomSelect, CustomSelectOption } from '../ui/CustomSelect';
import { m3NestedSurface } from '../ui/surfaces';

interface FormatAccordionProps {
  settings: SessionSettings;
  onChangeSettings: React.Dispatch<React.SetStateAction<SessionSettings>>;
}

const SCORING_OPTIONS: CustomSelectOption<ScoringFormat>[] = [
  { value: '11_win2', label: 'Game to 11 (Win by 2)' },
  { value: '11_cap', label: 'Game to 11 (Hard Cap)' },
  { value: '15_win2', label: 'Game to 15 (Win by 2)' },
  { value: '15_cap', label: 'Game to 15 (Hard Cap)' },
  { value: '21_win2', label: 'Game to 21 (Win by 2)' },
];

type OpenDropdownKey = 'mode' | 'scoring' | 'roundMode' | null;

export function FormatAccordion({
  settings,
  onChangeSettings,
}: FormatAccordionProps) {
  const [showRules, setShowRules] = useState(false);
  const [openMenu, setOpenMenu] = useState<OpenDropdownKey>(null);
  const [showSelectedModeTip, setShowSelectedModeTip] = useState(false);

  const isFixed = settings.partnerFormat === 'fixed';
  const isKotc = settings.mode === 'king_of_the_court';
  const hasOpenOverlay = openMenu !== null || showSelectedModeTip;

  const visibleMatchmakingOptions: CustomSelectOption<MatchmakingMode>[] =
    MATCHMAKING_OPTIONS.filter((opt) => !(isFixed && opt.rotatingOnly)).map(
      (opt) =>
        opt.value === 'social_mix' && isFixed
          ? {
              ...opt,
              label: 'Standard Round Robin',
              description:
                'Rotates fixed partner teams fairly across courts so everyone plays a balanced slate of opponents.',
            }
          : opt
    );

  const roundModeOptions: CustomSelectOption<RoundGenerationMode>[] = [
    { value: 'endless', label: 'Round-by-Round (Endless)' },
    { value: 'fixed_count', label: 'Fixed Number of Rounds' },
    {
      value: 'all_combinations',
      label: isFixed
        ? 'Full Round Robin (Play Every Team)'
        : 'All Partner Combinations',
    },
  ];

  return (
    <div
      className={`${m3NestedSurface} ${
        hasOpenOverlay ? 'overflow-visible' : 'overflow-hidden'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setShowRules(!showRules);
          if (showRules) {
            setOpenMenu(null);
            setShowSelectedModeTip(false);
          }
        }}
        className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-semibold text-zinc-200 hover:bg-surface-container-high cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-2.5">
          <SlidersHorizontal className="w-4 h-4 text-lime-400" />
          <span>Format &amp; Customization Options</span>
        </span>
        <motion.div
          animate={{ rotate: showRules ? 180 : 0 }}
          transition={transitionMaterialStandard}
        >
          <ChevronDown className="w-4 h-4 text-zinc-400" />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {showRules && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={transitionMaterialStandard}
            className={hasOpenOverlay ? 'overflow-visible' : 'overflow-hidden'}
          >
            <div className="p-4 space-y-4 border-t border-outline-variant text-sm bg-surface-container rounded-b-xl">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <CustomSelect
                  label="Matchmaking Mode"
                  value={settings.mode}
                  options={visibleMatchmakingOptions}
                  isOpen={openMenu === 'mode'}
                  onOpenChange={(open) => setOpenMenu(open ? 'mode' : null)}
                  onChange={(mode) =>
                    onChangeSettings((prev) => ({
                      ...prev,
                      mode,
                    }))
                  }
                  showSelectedInfoTooltip
                  infoAriaLabel="About selected matchmaking mode"
                  onSelectedTooltipVisibilityChange={setShowSelectedModeTip}
                />

                <CustomSelect
                  label="Scoring Format"
                  value={settings.scoring}
                  options={SCORING_OPTIONS}
                  isOpen={openMenu === 'scoring'}
                  onOpenChange={(open) => setOpenMenu(open ? 'scoring' : null)}
                  onChange={(scoring) =>
                    onChangeSettings((prev) => ({
                      ...prev,
                      scoring,
                    }))
                  }
                />
              </div>

              {isKotc && (
                <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 text-xs text-amber-200 leading-relaxed">
                  Winners move up a court (winners on the Challenge Court stay on top);
                  losers move down a court (losers on the bottom court stay).{' '}
                  {isFixed
                    ? 'Fixed partners stay paired together as they move courts.'
                    : 'Partners split after every match and pair with new partners on their new court.'}
                </div>
              )}

              {!isKotc && (
                <div className="grid sm:grid-cols-2 gap-3.5 items-end">
                  <div
                    className={
                      settings.roundMode === 'fixed_count' ? '' : 'sm:col-span-2'
                    }
                  >
                    <CustomSelect
                      label="Number of Rounds"
                      value={settings.roundMode}
                      options={roundModeOptions}
                      isOpen={openMenu === 'roundMode'}
                      onOpenChange={(open) =>
                        setOpenMenu(open ? 'roundMode' : null)
                      }
                      onChange={(roundMode) =>
                        onChangeSettings((prev) => ({
                          ...prev,
                          roundMode,
                        }))
                      }
                    />
                  </div>

                  {settings.roundMode === 'fixed_count' && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                        Total Rounds
                      </label>
                      <div className="flex items-center border border-outline bg-surface-container-low rounded-xl overflow-hidden h-[42px]">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeSettings((s) => ({
                              ...s,
                              targetRounds: Math.max(1, s.targetRounds - 1),
                            }))
                          }
                          className="px-3.5 h-full hover:bg-surface-container-high font-bold text-zinc-300 cursor-pointer transition-colors"
                        >
                          −
                        </button>
                        <div className="flex-1 text-center font-bold tabular-nums text-sm text-white">
                          {settings.targetRounds}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeSettings((s) => ({
                              ...s,
                              targetRounds: Math.min(25, s.targetRounds + 1),
                            }))
                          }
                          className="px-3.5 h-full hover:bg-surface-container-high font-bold text-zinc-300 cursor-pointer transition-colors"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <div>
                  <div className="font-semibold text-zinc-200">Allow Crowd Score Entry</div>
                  <div className="text-xs text-zinc-400">
                    Let anyone with the room code submit or override court scores
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.crowdScoring}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({
                      ...prev,
                      crowdScoring: e.target.checked,
                    }))
                  }
                  className="w-5 h-5 accent-lime-400 rounded cursor-pointer"
                />
              </label>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}