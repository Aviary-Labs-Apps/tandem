import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Info } from 'lucide-react';
import { easeApple } from '../../constants/ui';

export interface CustomSelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface CustomSelectProps<T extends string> {
  label: string;
  value: T;
  options: CustomSelectOption<T>[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (value: T) => void;
  showSelectedInfoTooltip?: boolean;
  infoAriaLabel?: string;
  onSelectedTooltipVisibilityChange?: (visible: boolean) => void;
}

export function CustomSelect<T extends string>({
  label,
  value,
  options,
  isOpen,
  onOpenChange,
  onChange,
  showSelectedInfoTooltip = false,
  infoAriaLabel,
  onSelectedTooltipVisibilityChange,
}: CustomSelectProps<T>) {
  const [hoveredValue, setHoveredValue] = useState<T | null>(null);
  const [showSelectedTip, setShowSelectedTip] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption =
    options.find((opt) => opt.value === value) || options[0];

  const updateSelectedTip = (visible: boolean) => {
    setShowSelectedTip(visible);
    onSelectedTooltipVisibilityChange?.(visible);
  };

  useEffect(() => {
    if (!isOpen) {
      setHoveredValue(null);
      return;
    }

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onOpenChange(false);
        setHoveredValue(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onOpenChange(false);
        setHoveredValue(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onOpenChange]);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-xs font-medium text-zinc-400">
          {label}
        </label>

        {showSelectedInfoTooltip && selectedOption?.description && (
          <div
            className="relative"
            onMouseEnter={() => updateSelectedTip(true)}
            onMouseLeave={() => updateSelectedTip(false)}
          >
            <button
              type="button"
              onClick={() => updateSelectedTip(!showSelectedTip)}
              className="text-zinc-500 hover:text-lime-400 transition cursor-pointer p-0.5 rounded-full"
              aria-label={infoAriaLabel || `About ${label.toLowerCase()}`}
            >
              <Info className="w-3.5 h-3.5" />
            </button>
            <AnimatePresence>
              {showSelectedTip && !isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: easeApple }}
                  className="pointer-events-none absolute right-0 bottom-full mb-2 w-60 p-2.5 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-white/15 shadow-xl shadow-black/50 text-xs text-zinc-200 leading-relaxed z-40"
                >
                  <div className="font-semibold text-lime-300 mb-0.5">
                    {selectedOption.label}
                  </div>
                  <p className="text-zinc-300">{selectedOption.description}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          onOpenChange(!isOpen);
          setHoveredValue(null);
          updateSelectedTip(false);
        }}
        className={`w-full flex items-center justify-between gap-2 pl-3.5 pr-3 py-2.5 rounded-xl border bg-zinc-950 text-left text-zinc-100 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-lime-400 ${
          isOpen
            ? 'border-lime-400/60 ring-2 ring-lime-400/20'
            : 'border-white/10 hover:border-white/20'
        }`}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown
          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-lime-400' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: easeApple }}
            className="absolute left-0 right-0 mt-1.5 z-40 rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/70 p-1.5 space-y-1"
          >
            {options.map((option) => {
              const isSelected = value === option.value;
              const isHovered = hoveredValue === option.value;

              return (
                <div
                  key={option.value}
                  className="relative"
                  onMouseEnter={() => setHoveredValue(option.value)}
                  onMouseLeave={() =>
                    setHoveredValue((curr) =>
                      curr === option.value ? null : curr
                    )
                  }
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onFocus={() => setHoveredValue(option.value)}
                    onBlur={() =>
                      setHoveredValue((curr) =>
                        curr === option.value ? null : curr
                      )
                    }
                    onClick={() => {
                      onChange(option.value);
                      onOpenChange(false);
                      setHoveredValue(null);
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
                    {isHovered && option.description && (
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
  );
}