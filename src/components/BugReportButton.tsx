import { useEffect, useState } from 'react';
import { Bug } from 'lucide-react';
import {
  isBugDropReady,
  openBugDrop,
  subscribeBugDropReady,
} from '../utils/bugdrop';
import { m3ButtonOutlined } from './ui/surfaces';

interface BugReportButtonProps {
  variant?: 'header' | 'footer';
}

export function BugReportButton({ variant = 'footer' }: BugReportButtonProps) {
  const [ready, setReady] = useState<boolean>(isBugDropReady);

  useEffect(() => {
    return subscribeBugDropReady(() => setReady(true));
  }, []);

  if (!ready) return null;

  if (variant === 'header') {
    return (
      <button
        type="button"
        onClick={openBugDrop}
        className={`${m3ButtonOutlined} p-2 text-ink-muted hover:text-accent-icon shrink-0`}
        title="Report a bug or suggest a feature"
        aria-label="Report a bug or suggest a feature"
      >
        <Bug className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div className="pt-1 flex justify-center">
      <button
        type="button"
        onClick={openBugDrop}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-ink-subtle hover:text-ink-secondary hover:bg-surface-container transition-colors cursor-pointer"
      >
        <Bug className="w-3.5 h-3.5" />
        <span>Report a bug or suggest a feature</span>
      </button>
    </div>
  );
}