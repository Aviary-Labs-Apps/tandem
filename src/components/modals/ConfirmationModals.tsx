import React from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Trash2, Users, X } from 'lucide-react';
import { Player } from '../../types';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { useMeModalsContext } from '../../context/MeIdentityContext';
import { ModalShell } from './ModalShell';

export type PendingMeRemovalAction =
  | { kind: 'delete_saved'; savedId: string; playerName: string }
  | { kind: 'clear_me_profile'; playerName: string }
  | {
      kind: 'delete_draft_player';
      player: Player;
      linkedSavedId?: string;
      playerName: string;
      onConfirmRemoveFromDraft?: () => void;
    }
  | { kind: 'unmark_saved_me'; savedId: string; playerName: string };

export interface PendingSessionRemoval {
  playerIds: string[];
  displayName: string;
  hasScoredMatches: boolean;
  isFixedTeam: boolean;
}

export function MeRemovalModal() {
  const {
    pendingMeRemoval,
    setPendingMeRemoval,
    executeConfirmedMeRemoval,
  } = useMeModalsContext();

  return (
    <ModalShell
      isOpen={Boolean(pendingMeRemoval)}
      onClose={() => setPendingMeRemoval(null)}
    >
      {pendingMeRemoval && (
        <>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white tracking-tight">
                Remove &quot;{pendingMeRemoval.playerName}&quot; as Me?
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed">
                This player is currently marked as{' '}
                <span className="font-semibold text-lime-300">Me</span>. Removing them will
                also remove your{' '}
                <span className="font-semibold text-white">career stats section</span> from
                the home screen.
              </p>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setPendingMeRemoval(null)}
              className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              Keep Player
            </button>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => executeConfirmedMeRemoval(pendingMeRemoval)}
              className="flex-1 py-2.5 px-4 bg-rose-500 hover:bg-rose-400 text-white rounded-full text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              Confirm &amp; Remove
            </motion.button>
          </div>
        </>
      )}
    </ModalShell>
  );
}

export function UnmarkMeModal() {
  const { resolvedMeProfile } = useSavedRosterContext();
  const {
    showUnmarkMeModal,
    setShowUnmarkMeModal,
    handleUnmarkMeToRoster,
    handleRemoveMeCompletely,
  } = useMeModalsContext();

  return (
    <ModalShell
      isOpen={Boolean(showUnmarkMeModal && resolvedMeProfile)}
      onClose={() => setShowUnmarkMeModal(false)}
      className="relative bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
    >
      {resolvedMeProfile && (
        <>
          <button
            type="button"
            onClick={() => setShowUnmarkMeModal(false)}
            aria-label="Close modal"
            className="absolute right-4 top-4 p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="space-y-1 pr-6">
            <h2 className="text-base font-bold text-white tracking-tight">
              Unmark &ldquo;{resolvedMeProfile.name}&rdquo; as Me?
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This will clear the career stats card on your home screen. Choose whether to keep{' '}
              <span className="font-semibold text-zinc-200">
                {resolvedMeProfile.name}
              </span>{' '}
              on your saved roster or delete them completely.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleUnmarkMeToRoster}
              className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-white/10 bg-zinc-950/70 hover:border-lime-400/45 hover:bg-zinc-800/80 text-left transition cursor-pointer"
            >
              <div className="mt-0.5 p-2 rounded-xl bg-lime-400/15 border border-lime-400/25 text-lime-400 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  Unmark &amp; Move to Roster
                </div>
                <div className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                  Removes &ldquo;Me&rdquo; tracking and keeps{' '}
                  {resolvedMeProfile.name} in your saved roster.
                </div>
              </div>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleRemoveMeCompletely}
              className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] hover:border-rose-500/50 hover:bg-rose-500/[0.14] text-left transition cursor-pointer"
            >
              <div className="mt-0.5 p-2 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-400 shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-rose-300">
                  Remove Player Entirely
                </div>
                <div className="mt-0.5 text-xs text-rose-300/75 leading-relaxed">
                  Unmarks &ldquo;Me&rdquo; and permanently removes{' '}
                  {resolvedMeProfile.name} from your saved roster.
                </div>
              </div>
            </motion.button>
          </div>

          <button
            type="button"
            onClick={() => setShowUnmarkMeModal(false)}
            className="w-full py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs font-semibold transition cursor-pointer"
          >
            Cancel
          </button>
        </>
      )}
    </ModalShell>
  );
}

interface SessionRemovalModalProps {
  pendingRemoval: PendingSessionRemoval | null;
  onClose: () => void;
  onMarkResting?: () => void;
  onConfirmRemove: () => void;
}

export function SessionRemovalModal({
  pendingRemoval,
  onClose,
  onMarkResting,
  onConfirmRemove,
}: SessionRemovalModalProps) {
  return (
    <ModalShell isOpen={Boolean(pendingRemoval)} onClose={onClose}>
      {pendingRemoval && (
        <>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white tracking-tight">
                Remove {pendingRemoval.displayName}?
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {pendingRemoval.hasScoredMatches ? (
                  <>
                    Completed match scores stay on record so opponents&apos; standings remain
                    accurate, while{' '}
                    <span className="font-semibold text-white">
                      {pendingRemoval.displayName}
                    </span>{' '}
                    is removed from the leaderboard and future rounds.
                  </>
                ) : (
                  <>
                    This will remove{' '}
                    <span className="font-semibold text-white">
                      {pendingRemoval.displayName}
                    </span>{' '}
                    from the session and update any unplayed matchups.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-xs font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            {pendingRemoval.hasScoredMatches && onMarkResting && (
              <button
                type="button"
                onClick={onMarkResting}
                className="flex-1 py-2.5 px-4 bg-white/10 hover:bg-white/15 text-zinc-100 rounded-full text-xs font-semibold transition cursor-pointer"
              >
                Mark Resting
              </button>
            )}
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={onConfirmRemove}
              className="flex-1 py-2.5 px-4 bg-rose-500 hover:bg-rose-400 text-white rounded-full text-xs font-bold transition cursor-pointer"
            >
              Remove
            </motion.button>
          </div>
        </>
      )}
    </ModalShell>
  );
}