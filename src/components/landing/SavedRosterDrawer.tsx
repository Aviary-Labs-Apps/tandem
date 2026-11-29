import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  ChevronDown,
  Pencil,
  Trash2,
  Users,
} from 'lucide-react';
import { SavedPair, SavedPlayer } from '../../types';
import { easeApple } from '../../constants/ui';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import {
  InlinePairEditForm,
  InlinePlayerEditForm,
} from '../shared/InlineRosterEditForms';

export function SavedRosterDrawer() {
  const {
    savedPlayers: allSavedPlayers,
    savedPairs,
    handleUpdateSavedPlayerRecord,
    handleUpdateSavedPairRecord,
    handleDeleteSavedPair,
  } = useSavedRosterContext();
  const { handleToggleSavedPlayerIsMe, handleDeleteSavedPlayer } =
    useMeIdentityContext();

  const savedPlayers = useMemo(
    () => allSavedPlayers.filter((sp) => !sp.isMe),
    [allSavedPlayers]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPairId, setEditingPairId] = useState<string | null>(null);

  const totalCount = savedPlayers.length + savedPairs.length;

  const handleStartEdit = (e: React.MouseEvent, sp: SavedPlayer) => {
    e.stopPropagation();
    setEditingPairId(null);
    setEditingId(sp.id);
  };

  const handleStartEditPair = (e: React.MouseEvent, pair: SavedPair) => {
    e.stopPropagation();
    setEditingId(null);
    setEditingPairId(pair.id);
  };

  return (
    <AnimatePresence>
      {totalCount > 0 && (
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
              if (isOpen) {
                setEditingId(null);
                setEditingPairId(null);
              }
            }}
            aria-expanded={isOpen}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-semibold text-zinc-100 hover:bg-white/[0.03] transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-lime-400" />
              <span>Saved Roster</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
                {totalCount}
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
                <div className="px-3.5 pb-3.5 pt-2 border-t border-white/5 space-y-3">
                  {/* Saved Fixed-Partner Pairs */}
                  {savedPairs.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        <Users className="w-3 h-3 text-lime-400" />
                        <span>Saved Pairs ({savedPairs.length})</span>
                      </div>

                      <div className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-zinc-950/70 overflow-hidden">
                        {savedPairs.map((pair) => {
                          if (editingPairId === pair.id) {
                            return (
                              <InlinePairEditForm
                                key={pair.id}
                                initialP1Name={pair.p1Name}
                                initialP2Name={pair.p2Name}
                                initialDupr={pair.dupr}
                                onSave={(cleanP1, cleanP2, validDupr) => {
                                  handleUpdateSavedPairRecord(
                                    pair.id,
                                    cleanP1,
                                    cleanP2,
                                    validDupr
                                  );
                                  setEditingPairId(null);
                                }}
                                onCancel={() => setEditingPairId(null)}
                              />
                            );
                          }

                          return (
                            <div
                              key={pair.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-zinc-100 truncate">
                                  {pair.p1Name} &amp; {pair.p2Name}
                                </span>
                                {pair.dupr !== undefined && (
                                  <span className="font-mono text-[11px] bg-lime-400/10 border border-lime-400/25 text-lime-300 px-1.5 py-0.5 rounded-md shrink-0">
                                    {pair.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => handleStartEditPair(e, pair)}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                  title={`Edit ${pair.p1Name} & ${pair.p2Name}`}
                                  aria-label={`Edit ${pair.p1Name} & ${pair.p2Name}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingPairId === pair.id) {
                                      setEditingPairId(null);
                                    }
                                    handleDeleteSavedPair(pair.id);
                                  }}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                                  title={`Delete ${pair.p1Name} & ${pair.p2Name}`}
                                  aria-label={`Delete ${pair.p1Name} & ${pair.p2Name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Individual Saved Players */}
                  {savedPlayers.length > 0 && (
                    <div className="space-y-1.5">
                      {savedPairs.length > 0 && (
                        <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          <Bookmark className="w-3 h-3 text-lime-400" />
                          <span>Individual Players ({savedPlayers.length})</span>
                        </div>
                      )}

                      <div className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-zinc-950/70 overflow-hidden">
                        {savedPlayers.map((sp) => {
                          if (editingId === sp.id) {
                            return (
                              <InlinePlayerEditForm
                                key={sp.id}
                                initialName={sp.name}
                                initialDupr={sp.dupr}
                                onSave={(cleanName, validDupr) => {
                                  handleUpdateSavedPlayerRecord(
                                    sp.id,
                                    cleanName,
                                    validDupr
                                  );
                                  setEditingId(null);
                                }}
                                onCancel={() => setEditingId(null)}
                              />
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
                                  onClick={() =>
                                    handleToggleSavedPlayerIsMe(sp.id)
                                  }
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
                                    handleDeleteSavedPlayer(sp.id);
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
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}