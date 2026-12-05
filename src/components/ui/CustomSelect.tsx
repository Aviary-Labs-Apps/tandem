import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Info } from 'lucide-react';
import { transitionMaterialStandard } from '../../constants/ui';
import { m3ElevatedMenu } from './surfaces';

export interface CustomSelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface CustomSelectProps<T extends string> {
  label?: string;
  ariaLabel?: string;
  value: T;
  options: CustomSelectOption<T>[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (value: T) => void;
  variant?: 'default' | 'compact';
  menuWidthClassName?: string;
  showSelectedInfoTooltip?: boolean;
  infoAriaLabel?: string;
  onSelectedTooltipVisibilityChange?: (visible: boolean) => void;
}

export function CustomSelect<T extends string>({
  label,
  ariaLabel,
  value,
  options,
  isOpen,
  onOpenChange,
  onChange,
  variant = 'default',
  menuWidthClassName,
  showSelectedInfoTooltip = false,
  infoAriaLabel,
  onSelectedTooltipVisibilityChange,
}: CustomSelectProps<T>) {
  const [hoveredValue, setHoveredValue] = useState<T | null>(null);
  const [showSelectedTip, setShowSelectedTip] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption =
    options.find((opt) => opt.value === value) || options[0];

  const isCompact = variant === 'compact';
  const hasHeader = Boolean(
    label || (showSelectedInfoTooltip && selectedOption?.description)
  );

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
    <div ref={containerRef} className={isCompact ? 'relative inline-block' : 'relative'}>
      {hasHeader && (
        <div className="flex items-center justify-between mb-1.5">
          {label && (
            <label className="block text-xs font-medium text-ink-muted">
              {label}
            </label>
          )}

          {showSelectedInfoTooltip && selectedOption?.description && (
            <div
              className="relative"
              onMouseEnter={() => updateSelectedTip(true)}
              onMouseLeave={() => updateSelectedTip(false)}
            >
              <button
                type="button"
                onClick={() => updateSelectedTip(!showSelectedTip)}
                className="text-ink-subtle hover:text-accent-icon transition cursor-pointer p-0.5 rounded-full"
                aria-label={
                  infoAriaLabel ||
                  (label ? `About ${label.toLowerCase()}` : 'More information')
                }
              >
                <Info className="w-3.5 h-3.5" />
              </button>
              <AnimatePresence>
                {showSelectedTip && !isOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={transitionMaterialStandard}
                    className={`pointer-events-none absolute right-0 bottom-full mb-2 w-60 p-2.5 ${m3ElevatedMenu} text-xs text-ink-secondary leading-relaxed z-40`}
                  >
                    <div className="font-semibold text-accent-ink mb-0.5">
                      {selectedOption.label}
                    </div>
                    <p className="text-ink-tertiary">{selectedOption.description}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        aria-label={ariaLabel || label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          onOpenChange(!isOpen);
          setHoveredValue(null);
          updateSelectedTip(false);
        }}
        className={
          isCompact
            ? `inline-flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-lg border bg-surface-container-high text-xs font-semibold text-ink transition-colors cursor-pointer focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent ${
                isOpen
                  ? 'border-accent ring-1 ring-accent text-accent-ink'
                  : 'border-outline-variant hover:border-outline hover:text-accent-ink'
              }`
            : `w-full flex items-center justify-between gap-2 pl-3.5 pr-3 py-2.5 rounded-xl border bg-surface-container-low text-left text-ink transition-colors cursor-pointer focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent ${
                isOpen
                  ? 'border-accent ring-1 ring-accent'
                  : 'border-outline hover:border-outline-strong'
              }`
        }
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown
          className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-ink-muted shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-accent-icon' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={transitionMaterialStandard}
            className={`absolute ${
              menuWidthClassName ??
              (isCompact ? 'left-0 min-w-[236px]' : 'left-0 right-0')
            } mt-1.5 z-40 ${m3ElevatedMenu} p-1.5 space-y-1`}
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
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent/12 text-accent-ink border border-accent/35'
                        : 'text-ink-secondary hover:bg-surface-container-high border border-transparent'
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-accent-icon shrink-0" />
                    )}
                  </button>

                  <AnimatePresence>
                    {isHovered && option.description && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={transitionMaterialStandard}
                        className={`pointer-events-none absolute left-0 sm:left-full sm:ml-2.5 bottom-full sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 mb-1.5 sm:mb-0 w-full sm:w-64 p-3 ${m3ElevatedMenu} border-accent/40 z-50`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent-ink mb-1">
                          <Info className="w-3 h-3 shrink-0" />
                          <span className="truncate">{option.label}</span>
                        </div>
                        <p className="text-xs text-ink-secondary leading-relaxed">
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