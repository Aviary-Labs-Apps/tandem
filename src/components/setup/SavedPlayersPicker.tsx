import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, ChevronDown, Pencil, Plus, User, X } from 'lucide-react';
import { Player, SavedPlayer } from '../../types';
import { easeApple } from '../../constants/ui';
import { MeProfile, parseOptionalDupr } from '../../utils/storage';

interface SavedPlayersPickerProps {
  isFixed: boolean;
  draftPlayers: Player[];
  savedPlayers: SavedPlayer[];
  meProfile: MeProfile | null;
  onQuickAddMe: () => void;
  onClearMeProfile: (e: React.MouseEvent) => void;
  onQuickAddSavedPlayer: (sp: SavedPlayer) => void;
  onUpdateSavedPlayer: (savedId: string, name: string, dupr?: number) => void;
  onToggleSavedPlayerIsMe: (savedId: string) => void;
  onDeleteSavedPlayer: (savedId: string) => void;
}

export function SavedPlayersPicker({
  isFixed,
  draftPlayers,
  savedPlayers,
  meProfile,
  onQuickAddMe,
  onClearMeProfile,
  onQuickAddSavedPlayer,
  onUpdateSavedPlayer,
  onToggleSavedPlayerIsMe,
  onDeleteSavedPlayer,
}: SavedPlayersPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editingSavedId, setEditingSavedId] = useState<string | null>(null);
  const [editSavedName, setEditSavedName] = useState('');
  const [editSavedDupr, setEditSavedDupr] = useState('');

  const isMeAlreadyInDraft = meProfile
    ? draftPlayers.some(
        (dp) =>
          (meProfile.savedId && dp.savedId === meProfile.savedId) ||
          dp.name.trim().toLowerCase() === meProfile.name.trim().toLowerCase()
      )
    : false;

  const showStandaloneMeChip = Boolean(meProfile && !isMeAlreadyInDraft);

  const availableSavedPlayers = savedPlayers.filter(
    (sp) =>
      !(
        showStandaloneMeChip &&
        meProfile &&
        (sp.id === meProfile.savedId ||
          sp.name.trim().toLowerCase() === meProfile.name.trim().toLowerCase())
      ) &&
      !draftPlayers.some(
        (dp) => dp.savedId === sp.id || dp.name.toLowerCase() === sp.name.toLowerCase()
      )
  );

  const quickAddCount =
    availableSavedPlayers.length + (showStandaloneMeChip ? 1 : 0);

  if (quickAddCount === 0) return null;

  const handleStartEdit = (e: React.MouseEvent, sp: SavedPlayer) => {
    e.stopPropagation();
    setEditingSavedId(sp.id);
    setEditSavedName(sp.name);
    setEditSavedDupr(sp.dupr !== undefined ? sp.dupr.toString() : '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSavedId) return;
    const cleanName = editSavedName.trim();
    if (!cleanName) return;
    onUpdateSavedPlayer(editingSavedId, cleanName, parseOptionalDupr(editSavedDupr));
    setEditingSavedId(null);
  };

  return (
    <div className="border border-white/10 rounded-2xl overflow-hidden bg-zinc-950/60">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-medium text-zinc-200 hover:bg-white/[0.03] cursor-pointer transition"
      >
        <span className="inline-flex items-center gap-2.5">
          <Bookmark className="w-4 h-4 text-lime-400" />
          <span>
            Saved Players{showStandaloneMeChip ? ' & Me' : ''} ({quickAddCount})
          </span>
        </span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.22, ease: easeApple }}
        >
          <ChevronDown className="w-4 h-4 text-zinc-400" />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: easeApple }}
            className="overflow-hidden"
          >
            <div className="p-3.5 space-y-3 border-t border-white/10 bg-zinc-900/50">
              <div className="text-[11px] text-zinc-400">
                {isFixed
                  ? 'Tap two players to pair them into a fixed team.'
                  : 'Tap any tile to add them to the roster.'}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {/* Distinct "Me" Quick-Add Tile */}
                {showStandaloneMeChip && meProfile && (
                  <div
                    onClick={onQuickAddMe}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onQuickAddMe();
                      }
                    }}
                    className="p-2.5 rounded-2xl border border-lime-400/60 bg-lime-400/20 hover:bg-lime-400/30 text-lime-100 shadow-sm shadow-lime-400/10 flex flex-col justify-between gap-1.5 transition cursor-pointer min-w-0"
                    title="Quick-add yourself to the roster"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-lime-400 text-zinc-950">
                        <User className="w-2.5 h-2.5" /> Me
                      </span>
                      <button
                        type="button"
                        onClick={onClearMeProfile}
                        className="p-0.5 rounded-full text-lime-200/70 hover:text-rose-300 hover:bg-black/25 transition cursor-pointer"
                        title="Clear saved Me profile"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-xs font-bold truncate">
                        {meProfile.name}
                      </span>
                      {meProfile.dupr && (
                        <span className="text-[10px] font-mono text-lime-300/90 shrink-0">
                          {meProfile.dupr.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Standard Saved Regulars Grid Tiles */}
                {availableSavedPlayers.map((sp) => (
                  <div
                    key={sp.id}
                    onClick={() => {
                      if (editingSavedId === sp.id) return;
                      onQuickAddSavedPlayer(sp);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (editingSavedId === sp.id) return;
                        onQuickAddSavedPlayer(sp);
                      }
                    }}
                    className={`p-2.5 rounded-2xl border flex flex-col justify-between gap-1.5 transition cursor-pointer min-w-0 ${
                      editingSavedId === sp.id
                        ? 'bg-zinc-800 border-lime-400 text-white'
                        : 'bg-zinc-950 border-white/10 text-zinc-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Plus className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleStartEdit(e, sp)}
                          className="p-1 rounded-full text-zinc-500 hover:text-white hover:bg-white/10 transition cursor-pointer"
                          title={`Edit ${sp.name}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (editingSavedId === sp.id) setEditingSavedId(null);
                            onDeleteSavedPlayer(sp.id);
                          }}
                          className="p-1 rounded-full text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                          title={`Remove ${sp.name} from saved players`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-xs font-semibold truncate">{sp.name}</span>
                      {sp.dupr && (
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          {sp.dupr.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Inline Editor Bar for Selected Saved Regular */}
              {editingSavedId && (
                <form
                  onSubmit={handleSaveEdit}
                  className="p-2.5 rounded-2xl bg-zinc-950 border border-lime-400/40 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={editSavedName}
                    onChange={(e) => setEditSavedName(e.target.value)}
                    placeholder="Saved name"
                    className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                    autoFocus
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="2.0"
                    max="8.0"
                    value={editSavedDupr}
                    onChange={(e) => setEditSavedDupr(e.target.value)}
                    placeholder="DUPR"
                    className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <button
                    type="button"
                    onClick={() => onToggleSavedPlayerIsMe(editingSavedId)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                      savedPlayers.find((s) => s.id === editingSavedId)?.isMe
                        ? 'bg-lime-400 text-zinc-950 border-lime-400'
                        : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    Me
                  </button>
                  <button
                    type="submit"
                    className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSavedId(null)}
                    className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}