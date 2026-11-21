import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeftRight, Trash2, User, X } from 'lucide-react';
import { SavedPlayer } from '../../types';
import { springSmooth } from '../../constants/ui';

interface SwitchMeModalProps {
  currentMeName: string | null;
  incomingPlayer: SavedPlayer | null;
  onClose: () => void;
  onSwapToRoster: () => void;
  onReplaceAndDelete: () => void;
}

export function SwitchMeModal({
  currentMeName,
  incomingPlayer,
  onClose,
  onSwapToRoster,
  onReplaceAndDelete,
}: SwitchMeModalProps) {
  return (
    <AnimatePresence>
      {currentMeName && incomingPlayer && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={springSmooth}
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center text-lime-400 shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white leading-snug">
                    Switch &ldquo;Me&rdquo; Player
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Replace{' '}
                    <span className="text-zinc-200 font-semibold">
                      {currentMeName}
                    </span>{' '}
                    with{' '}
                    <span className="text-lime-300 font-semibold">
                      {incomingPlayer.name}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              You already have{' '}
              <span className="font-semibold text-white">{currentMeName}</span>{' '}
              set as &ldquo;Me&rdquo;. What would you like to do with their
              profile?
            </p>

            <div className="space-y-2 pt-1">
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onSwapToRoster}
                className="w-full py-3 px-4 rounded-2xl bg-lime-400/15 hover:bg-lime-400/25 border border-lime-400/35 text-lime-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4 text-lime-400 shrink-0" />
                <span>Swap Players (Move {currentMeName} to Roster)</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onReplaceAndDelete}
                className="w-full py-3 px-4 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Replace &amp; Delete {currentMeName}</span>
              </motion.button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}