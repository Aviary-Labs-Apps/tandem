import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import {
  easeMaterialStandard,
  transitionMaterialEmphasized,
} from '../../constants/ui';
import { m3DialogContainer, m3IconButton } from '../ui/surfaces';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

export function ModalShell({
  isOpen,
  onClose,
  children,
  size = 'sm',
  className,
}: ModalShellProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const sizeClass = size === 'md' ? 'max-w-md' : 'max-w-sm';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: easeMaterialStandard }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-scrim flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={transitionMaterialEmphasized}
            onClick={(e) => e.stopPropagation()}
            className={className ?? `${m3DialogContainer} ${sizeClass}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ModalHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  icon?: React.ReactNode;
  onClose?: () => void;
}

/**
 * Shared Material 3 dialog header replacing duplicated icon-badge/close-button rows.
 */
export function ModalHeader({
  title,
  subtitle,
  eyebrow,
  icon,
  onClose,
}: ModalHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-icon">
            {eyebrow}
          </div>
        )}
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="shrink-0 flex items-center">{icon}</span>}
          <h2 className="text-lg font-bold text-ink-strong tracking-tight truncate">
            {title}
          </h2>
        </div>
        {subtitle && (
          <p className="text-xs text-ink-muted leading-relaxed">{subtitle}</p>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className={`${m3IconButton} -mr-1 -mt-1 shrink-0`}
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}