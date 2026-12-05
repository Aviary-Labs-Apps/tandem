import { ArrowLeftRight, Trash2, User } from 'lucide-react';
import { SavedPlayer } from '../../types';
import { m3ButtonTonal } from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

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
    <ModalShell
      isOpen={Boolean(currentMeName && incomingPlayer)}
      onClose={onClose}
    >
      {currentMeName && incomingPlayer && (
        <>
          <ModalHeader
            title={'Switch "Me" Player'}
            icon={<User className="w-4 h-4 text-accent-icon" />}
            subtitle={
              <>
                Replace{' '}
                <span className="text-ink-secondary font-semibold">
                  {currentMeName}
                </span>{' '}
                with{' '}
                <span className="text-accent-ink font-semibold">
                  {incomingPlayer.name}
                </span>
              </>
            }
            onClose={onClose}
          />

          <p className="text-xs sm:text-sm text-ink-tertiary leading-relaxed">
            You already have{' '}
            <span className="font-semibold text-ink-strong">{currentMeName}</span>{' '}
            set as &ldquo;Me&rdquo;. What would you like to do with their
            profile?
          </p>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onSwapToRoster}
              className="w-full py-3 px-4 rounded-xl bg-accent/12 hover:bg-accent/20 border border-accent/35 text-accent-ink text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-accent-icon shrink-0" />
              <span>Swap Players (Move {currentMeName} to Roster)</span>
            </button>

            <button
              type="button"
              onClick={onReplaceAndDelete}
              className="w-full py-3 px-4 rounded-xl bg-danger/12 hover:bg-danger/20 border border-danger/35 text-danger-ink text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-danger-ink shrink-0" />
              <span>Replace &amp; Delete {currentMeName}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`${m3ButtonTonal} w-full py-2.5 px-4 text-xs`}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}