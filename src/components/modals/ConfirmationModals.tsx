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
            icon={<AlertTriangle className="w-5 h-5 text-warning-ink" />}
            subtitle={
              <>
                This player is currently marked as{' '}
                <span className="font-semibold text-accent-ink">Me</span>. Removing them will
                also remove your{' '}
                <span className="font-semibold text-ink-strong">career stats section</span> from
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
              className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer"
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
                <span className="font-semibold text-ink-secondary">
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
              className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-outline bg-surface-container-low hover:border-accent/50 hover:bg-surface-container-highest text-left transition-colors cursor-pointer"
            >
              <div className="mt-0.5 p-2 rounded-lg bg-accent/15 border border-accent/30 text-accent-icon shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-ink-strong">
                  Unmark &amp; Move to Roster
                </div>
                <div className="mt-0.5 text-xs text-ink-muted leading-relaxed">
                  Removes &ldquo;Me&rdquo; tracking and keeps{' '}
                  {resolvedMeProfile.name} in your saved roster.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleRemoveMeCompletely}
              className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-danger/35 bg-danger/10 hover:border-danger/55 hover:bg-danger/15 text-left transition-colors cursor-pointer"
            >
              <div className="mt-0.5 p-2 rounded-lg bg-danger/15 border border-danger/30 text-danger-ink shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-danger-ink">
                  Remove Player Entirely
                </div>
                <div className="mt-0.5 text-xs text-danger-ink/85 leading-relaxed">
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
            icon={<AlertTriangle className="w-5 h-5 text-warning-ink" />}
            subtitle={
              pendingRemoval.hasScoredMatches ? (
                <>
                  Completed match scores stay on record so opponents&apos; standings remain
                  accurate, while{' '}
                  <span className="font-semibold text-ink-strong">
                    {pendingRemoval.displayName}
                  </span>{' '}
                  is removed from the leaderboard and future rounds.
                </>
              ) : (
                <>
                  This will remove{' '}
                  <span className="font-semibold text-ink-strong">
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
                className={`${m3ButtonOutlined} flex-1 py-2.5 px-4 rounded-full text-xs text-ink`}
              >
                Mark Resting
              </button>
            )}
            <button
              type="button"
              onClick={onConfirmRemove}
              className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-xs font-bold transition-colors cursor-pointer"
            >
              Remove
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}