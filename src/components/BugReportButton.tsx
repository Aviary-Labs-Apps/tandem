import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Bug } from 'lucide-react';
import {
  isBugDropReady,
  openBugDrop,
  subscribeBugDropReady,
} from '../utils/bugdrop';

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
      <motion.button
        whileTap={{ scale: 0.94 }}
        type="button"
        onClick={openBugDrop}
        className="p-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-zinc-400 hover:text-lime-300 transition cursor-pointer shrink-0"
        title="Report a bug or suggest a feature"
        aria-label="Report a bug or suggest a feature"
      >
        <Bug className="w-4 h-4" />
      </motion.button>
    );
  }

  return (
    <div className="pt-1 flex justify-center">
      <motion.button
        whileTap={{ scale: 0.96 }}
        type="button"
        onClick={openBugDrop}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04] transition cursor-pointer"
      >
        <Bug className="w-3.5 h-3.5" />
        <span>Report a bug or suggest a feature</span>
      </motion.button>
    </div>
  );
}