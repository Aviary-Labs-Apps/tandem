import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Info, SlidersHorizontal } from 'lucide-react';
import {
  MatchmakingMode,
  RoundGenerationMode,
  ScoringFormat,
  SessionSettings,
} from '../../types';
import { easeApple, MATCHMAKING_OPTIONS } from '../../constants/ui';

interface FormatAccordionProps {
  settings: SessionSettings;
  onChangeSettings: React.Dispatch<React.SetStateAction<SessionSettings>>;
}

export function FormatAccordion({
  settings,
  onChangeSettings,
}: FormatAccordionProps) {
  const [showRules, setShowRules] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [hoveredMode, setHoveredMode] = useState<MatchmakingMode | null>(null);
  const [showSelectedModeTip, setShowSelectedModeTip] = useState(false);
  const modeDropdownRef = useRef<HTMLDivElement | null>(null);

  const isFixed = settings.partnerFormat === 'fixed';
  const isKotc = settings.mode === 'king_of_the_court';

  useEffect(() => {
    if (!modeMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        modeDropdownRef.current &&
        !modeDropdownRef.current.contains(e.target as Node)
      ) {
        setModeMenuOpen(false);
        setHoveredMode(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModeMenuOpen(false);
        setHoveredMode(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [modeMenuOpen]);

  const visibleMatchmakingOptions = MATCHMAKING_OPTIONS.filter(
    (opt) => !(isFixed && opt.rotatingOnly)
  ).map((opt) =>
    opt.value === 'social_mix' && isFixed
      ? {
          ...opt,
          label: 'Standard Round Robin',
          description:
            'Rotates fixed partner teams fairly across courts so everyone plays a balanced slate of opponents.',
        }
      : opt
  );

  const selectedModeMeta =
    visibleMatchmakingOptions.find((o) => o.value === settings.mode) ||
    visibleMatchmakingOptions[0];

  return (
    <div
      className={`border border-white/10 rounded-2xl bg-zinc-950/60 ${
        modeMenuOpen || showSelectedModeTip ? 'overflow-visible' : 'overflow-hidden'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setShowRules(!showRules);
          if (showRules) {
            setModeMenuOpen(false);
            setHoveredMode(null);
            setShowSelectedModeTip(false);
          }
        }}
        className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium text-zinc-200 hover:bg-white/[0.03] cursor-pointer transition"
      >
        <span className="inline-flex items-center gap-2.5">
          <SlidersHorizontal className="w-4 h-4 text-lime-400" />
          <span>Format &amp; Customization Options</span>
        </span>
        <motion.div
          animate={{ rotate: showRules ? 180 : 0 }}
          transition={{ duration: 0.22, ease: easeApple }}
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
            transition={{ duration: 0.25, ease: easeApple }}
            className={
              modeMenuOpen || showSelectedModeTip ? 'overflow-visible' : 'overflow-hidden'
            }
          >
            <div className="p-4 space-y-4 border-t border-white/10 text-sm bg-zinc-900/50 rounded-b-2xl">
              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Custom Matchmaking Mode Selector with Option Hover Tooltips */}
                <div ref={modeDropdownRef} className="relative">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-zinc-400">
                      Matchmaking Mode
                    </label>
                    <div
                      className="relative"
                      onMouseEnter={() => setShowSelectedModeTip(true)}
                      onMouseLeave={() => setShowSelectedModeTip(false)}
                    >
                      <button
                        type="button"
                        onClick={() => setShowSelectedModeTip((v) => !v)}
                        className="text-zinc-500 hover:text-lime-400 transition cursor-pointer p-0.5 rounded-full"
                        aria-label="About selected matchmaking mode"
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                      <AnimatePresence>
                        {showSelectedModeTip && selectedModeMeta && !modeMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: 4, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.97 }}
                            transition={{ duration: 0.16, ease: easeApple }}
                            className="pointer-events-none absolute right-0 bottom-full mb-2 w-60 p-2.5 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-white/15 shadow-xl shadow-black/50 text-xs text-zinc-200 leading-relaxed z-40"
                          >
                            <div className="font-semibold text-lime-300 mb-0.5">
                              {selectedModeMeta.label}
                            </div>
                            <p className="text-zinc-300">{selectedModeMeta.description}</p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={modeMenuOpen}
                    onClick={() => {
                      setModeMenuOpen((prev) => !prev);
                      setHoveredMode(null);
                      setShowSelectedModeTip(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 pl-3.5 pr-3 py-2.5 rounded-xl border bg-zinc-950 text-left text-zinc-100 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-lime-400 ${
                      modeMenuOpen
                        ? 'border-lime-400/60 ring-2 ring-lime-400/20'
                        : 'border-white/10 hover:border-white/20'
                    }`}
                  >
                    <span className="truncate">{selectedModeMeta?.label}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                        modeMenuOpen ? 'rotate-180 text-lime-400' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {modeMenuOpen && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.98 }}
                        transition={{ duration: 0.18, ease: easeApple }}
                        className="absolute left-0 right-0 mt-1.5 z-40 rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/70 p-1.5 space-y-1"
                      >
                        {visibleMatchmakingOptions.map((option) => {
                          const isSelected = settings.mode === option.value;
                          const isHovered = hoveredMode === option.value;

                          return (
                            <div
                              key={option.value}
                              className="relative"
                              onMouseEnter={() => setHoveredMode(option.value)}
                              onMouseLeave={() =>
                                setHoveredMode((curr) =>
                                  curr === option.value ? null : curr
                                )
                              }
                            >
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onFocus={() => setHoveredMode(option.value)}
                                onBlur={() =>
                                  setHoveredMode((curr) =>
                                    curr === option.value ? null : curr
                                  )
                                }
                                onClick={() => {
                                  onChangeSettings((prev) => ({
                                    ...prev,
                                    mode: option.value,
                                  }));
                                  setModeMenuOpen(false);
                                  setHoveredMode(null);
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                                    : 'text-zinc-200 hover:bg-white/[0.06] border border-transparent'
                                }`}
                              >
                                <span className="truncate">{option.label}</span>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                                )}
                              </button>

                              <AnimatePresence>
                                {isHovered && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 4, scale: 0.97 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                    transition={{ duration: 0.15, ease: easeApple }}
                                    className="pointer-events-none absolute left-0 sm:left-full sm:ml-2.5 bottom-full sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 mb-1.5 sm:mb-0 w-full sm:w-64 p-3 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-lime-400/35 shadow-2xl shadow-black/60 z-50"
                                  >
                                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-lime-300 mb-1">
                                      <Info className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{option.label}</span>
                                    </div>
                                    <p className="text-xs text-zinc-200 leading-relaxed">
                                      {option.description}
                                    </p>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Scoring Format
                  </label>
                  <div className="relative">
                    <select
                      value={settings.scoring}
                      onChange={(e) =>
                        onChangeSettings((prev) => ({
                          ...prev,
                          scoring: e.target.value as ScoringFormat,
                        }))
                      }
                      className="w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                    >
                      <option value="11_win2">Game to 11 (Win by 2)</option>
                      <option value="11_cap">Game to 11 (Hard Cap)</option>
                      <option value="15_win2">Game to 15 (Win by 2)</option>
                      <option value="15_cap">Game to 15 (Hard Cap)</option>
                      <option value="21_win2">Game to 21 (Win by 2)</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                  </div>
                </div>
              </div>

              {isKotc && (
                <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/25 text-xs text-amber-200/90 leading-relaxed">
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
                    className={settings.roundMode === 'fixed_count' ? '' : 'sm:col-span-2'}
                  >
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Number of Rounds
                    </label>
                    <div className="relative">
                      <select
                        value={settings.roundMode}
                        onChange={(e) =>
                          onChangeSettings((prev) => ({
                            ...prev,
                            roundMode: e.target.value as RoundGenerationMode,
                          }))
                        }
                        className="w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-xl border border-white/10 bg-zinc-950 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-lime-400"
                      >
                        <option value="endless">Round-by-Round (Endless)</option>
                        <option value="fixed_count">Fixed Number of Rounds</option>
                        <option value="all_combinations">
                          {isFixed
                            ? 'Full Round Robin (Play Every Team)'
                            : 'All Partner Combinations'}
                        </option>
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                    </div>
                  </div>

                  {settings.roundMode === 'fixed_count' && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                        Total Rounds
                      </label>
                      <div className="flex items-center border border-white/10 bg-zinc-950 rounded-xl overflow-hidden h-[42px]">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeSettings((s) => ({
                              ...s,
                              targetRounds: Math.max(1, s.targetRounds - 1),
                            }))
                          }
                          className="px-3.5 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer"
                        >
                          −
                        </button>
                        <div className="flex-1 text-center font-bold text-sm text-white">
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
                          className="px-3.5 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer"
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
                  <div className="font-medium text-zinc-200">Allow Crowd Score Entry</div>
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