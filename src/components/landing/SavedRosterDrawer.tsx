import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, ChevronDown, Pencil, Trash2, X } from 'lucide-react';
import { SavedPlayer } from '../../types';
import { easeApple } from '../../constants/ui';
import { parseOptionalDupr } from '../../utils/storage';

interface SavedRosterDrawerProps {
  savedPlayers: SavedPlayer[];
  onUpdateSavedPlayer: (savedId: string, name: string, dupr?: number) => void;
  onToggleSavedPlayerIsMe: (savedId: string) => void;
  onDeleteSavedPlayer: (savedId: string) => void;
}

export function SavedRosterDrawer({
  savedPlayers,
  onUpdateSavedPlayer,
  onToggleSavedPlayerIsMe,
  onDeleteSavedPlayer,
}: SavedRosterDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDupr, setEditDupr] = useState('');

  const handleStartEdit = (e: React.MouseEvent, sp: SavedPlayer) => {
    e.stopPropagation();
    setEditingId(sp.id);
    setEditName(sp.name);
    setEditDupr(sp.dupr !== undefined ? sp.dupr.toString() : '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const cleanName = editName.trim();
    if (!cleanName) return;
    onUpdateSavedPlayer(editingId, cleanName, parseOptionalDupr(editDupr));
    setEditingId(null);
  };

  return (
    <AnimatePresence>
      {savedPlayers.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.24, ease: easeApple }}
          className="rounded-3xl bg-zinc-900/80 border border-white/10 overflow-hidden shadow-lg shadow-black/20"
        >
          <button
            type="button"
            onClick={() => {
              setIsOpen((v) => !v);
              if (isOpen) setEditingId(null);
            }}
            aria-expanded={isOpen}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-semibold text-zinc-100 hover:bg-white/[0.03] transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-lime-400" />
              <span>Saved Roster</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
                {savedPlayers.length}
              </span>
            </span>
            <motion.div
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ duration: 0.2, ease: easeApple }}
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
                transition={{ duration: 0.24, ease: easeApple }}
                className="overflow-hidden"
              >
                <div className="px-3.5 pb-3.5 pt-1 border-t border-white/5 space-y-2">
                  <div className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-zinc-950/70 overflow-hidden">
                    {savedPlayers.map((sp) => {
                      if (editingId === sp.id) {
                        return (
                          <form
                            key={sp.id}
                            onSubmit={handleSaveEdit}
                            className="p-2.5 bg-zinc-900 flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Player name"
                              className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                              autoFocus
                            />
                            <input
                              type="number"
                              step="0.01"
                              min="2.0"
                              max="8.0"
                              value={editDupr}
                              onChange={(e) => setEditDupr(e.target.value)}
                              placeholder="DUPR"
                              className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                            />
                            <button
                              type="submit"
                              className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                              title="Cancel edit"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={sp.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-zinc-100 truncate">
                              {sp.name}
                            </span>
                            {sp.dupr !== undefined && (
                              <span className="font-mono text-[11px] bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.5 rounded-md shrink-0">
                                {sp.dupr.toFixed(2)}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onToggleSavedPlayerIsMe(sp.id)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                sp.isMe
                                  ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                  : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                              }`}
                              title={
                                sp.isMe
                                  ? 'Marked as Me'
                                  : `Mark ${sp.name} as Me`
                              }
                            >
                              {sp.isMe ? 'Me' : 'Mark Me'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleStartEdit(e, sp)}
                              className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                              title={`Edit ${sp.name}`}
                              aria-label={`Edit ${sp.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingId === sp.id) setEditingId(null);
                                onDeleteSavedPlayer(sp.id);
                              }}
                              className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                              title={`Delete ${sp.name}`}
                              aria-label={`Delete ${sp.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}