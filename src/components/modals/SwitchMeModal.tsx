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
            icon={<User className="w-4 h-4 text-lime-400" />}
            subtitle={
              <>
                Replace{' '}
                <span className="text-zinc-200 font-semibold">
                  {currentMeName}
                </span>{' '}
                with{' '}
                <span className="text-lime-300 font-semibold">
                  {incomingPlayer.name}
                </span>
              </>
            }
            onClose={onClose}
          />

          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            You already have{' '}
            <span className="font-semibold text-white">{currentMeName}</span>{' '}
            set as &ldquo;Me&rdquo;. What would you like to do with their
            profile?
          </p>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onSwapToRoster}
              className="w-full py-3 px-4 rounded-xl bg-lime-400/12 hover:bg-lime-400/20 border border-lime-400/35 text-lime-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-lime-400 shrink-0" />
              <span>Swap Players (Move {currentMeName} to Roster)</span>
            </button>

            <button
              type="button"
              onClick={onReplaceAndDelete}
              className="w-full py-3 px-4 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/35 text-rose-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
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