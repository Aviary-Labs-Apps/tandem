import React from 'react';
import { AlertTriangle, Trash2, Users } from 'lucide-react';
import { Player } from '../../types';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { useMeModalsContext } from '../../context/MeIdentityContext';
import { m3ButtonOutlined, m3ButtonTonal } from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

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
          <ModalHeader
            title={`Remove "${pendingMeRemoval.playerName}" as Me?`}
            icon={<AlertTriangle className="w-5 h-5 text-amber-300" />}
            subtitle={
              <>
                This player is currently marked as{' '}
                <span className="font-semibold text-lime-300">Me</span>. Removing them will
                also remove your{' '}
                <span className="font-semibold text-white">career stats section</span> from
                the home screen.
              </>
            }
          />

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setPendingMeRemoval(null)}
              className={`${m3ButtonTonal} flex-1 py-2.5 px-4 text-xs sm:text-sm`}
            >
              Keep Player
            </button>
            <button
              type="button"
              onClick={() => executeConfirmedMeRemoval(pendingMeRemoval)}
              className="flex-1 py-2.5 px-4 bg-rose-500 hover:bg-rose-400 text-white rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Confirm &amp; Remove
            </button>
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
    >
      {resolvedMeProfile && (
        <>
          <ModalHeader
            title={`Unmark "${resolvedMeProfile.name}" as Me?`}
            subtitle={
              <>
                This will clear the career stats card on your home screen. Choose whether to keep{' '}
                <span className="font-semibold text-zinc-200">
                  {resolvedMeProfile.name}
                </span>{' '}
                on your saved roster or delete them completely.
              </>
            }
            onClose={() => setShowUnmarkMeModal(false)}
          />

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleUnmarkMeToRoster}
              className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-outline bg-surface-container-low hover:border-lime-400/50 hover:bg-surface-container-highest text-left transition-colors cursor-pointer"
            >
              <div className="mt-0.5 p-2 rounded-lg bg-lime-400/15 border border-lime-400/30 text-lime-400 shrink-0">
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
            </button>

            <button
              type="button"
              onClick={handleRemoveMeCompletely}
              className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] hover:border-rose-500/55 hover:bg-rose-500/[0.15] text-left transition-colors cursor-pointer"
            >
              <div className="mt-0.5 p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 shrink-0">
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
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowUnmarkMeModal(false)}
            className={`${m3ButtonTonal} w-full py-2.5 px-4 text-xs`}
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
          <ModalHeader
            title={`Remove ${pendingRemoval.displayName}?`}
            icon={<AlertTriangle className="w-5 h-5 text-amber-300" />}
            subtitle={
              pendingRemoval.hasScoredMatches ? (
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
              )
            }
          />

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`${m3ButtonTonal} flex-1 py-2.5 px-4 text-xs`}
            >
              Cancel
            </button>
            {pendingRemoval.hasScoredMatches && onMarkResting && (
              <button
                type="button"
                onClick={onMarkResting}
                className={`${m3ButtonOutlined} flex-1 py-2.5 px-4 rounded-full text-xs text-zinc-100`}
              >
                Mark Resting
              </button>
            )}
            <button
              type="button"
              onClick={onConfirmRemove}
              className="flex-1 py-2.5 px-4 bg-rose-500 hover:bg-rose-400 text-white rounded-full text-xs font-bold transition-colors cursor-pointer"
            >
              Remove
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}