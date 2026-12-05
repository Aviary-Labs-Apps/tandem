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
import { transitionMaterialStandard } from '../../constants/ui';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import {
  InlinePairEditForm,
  InlinePlayerEditForm,
} from '../shared/InlineRosterEditForms';
import {
  m3Card,
  m3FilterChip,
  m3IconButton,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';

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
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={transitionMaterialStandard}
          className={`${m3Card} overflow-hidden`}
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
            className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-semibold text-ink hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-accent-icon" />
              <span>Saved Roster</span>
              <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-lg bg-surface-container-high border border-outline-variant text-ink-muted">
                {totalCount}
              </span>
            </span>
            <motion.div
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={transitionMaterialStandard}
            >
              <ChevronDown className="w-4 h-4 text-ink-muted" />
            </motion.div>
          </button>

          <AnimatePresence initial={false}>
            {isOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={transitionMaterialStandard}
                className="overflow-hidden"
              >
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-outline-variant space-y-3">
                  {/* Saved Fixed-Partner Pairs */}
                  {savedPairs.length > 0 && (
                    <div className="space-y-1.5">
                      <div className={`flex items-center gap-1.5 px-1 ${m3SectionLabel}`}>
                        <Users className="w-3 h-3 text-accent-icon" />
                        <span>Saved Pairs ({savedPairs.length})</span>
                      </div>

                      <div className={`${m3NestedSurface} divide-y divide-outline-variant overflow-hidden`}>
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
                                <span className="font-semibold text-ink truncate">
                                  {pair.p1Name} &amp; {pair.p2Name}
                                </span>
                                {pair.dupr !== undefined && (
                                  <span className="font-mono tabular-nums text-[11px] bg-accent/12 border border-accent/30 text-accent-ink px-1.5 py-0.5 rounded-md shrink-0">
                                    {pair.dupr.toFixed(2)}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => handleStartEditPair(e, pair)}
                                  className={`${m3IconButton} p-1.5`}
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
                                  className={`${m3IconButton} p-1.5 hover:text-danger-ink`}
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
                        <div className={`flex items-center gap-1.5 px-1 ${m3SectionLabel}`}>
                          <Bookmark className="w-3 h-3 text-accent-icon" />
                          <span>Individual Players ({savedPlayers.length})</span>
                        </div>
                      )}

                      <div className={`${m3NestedSurface} divide-y divide-outline-variant overflow-hidden`}>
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
                                <span className="font-semibold text-ink truncate">
                                  {sp.name}
                                </span>
                                {sp.dupr !== undefined && (
                                  <span className="font-mono tabular-nums text-[11px] bg-surface-container-high border border-outline-variant text-ink-tertiary px-1.5 py-0.5 rounded-md shrink-0">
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
                                  className={`${m3FilterChip} px-2 py-0.5 text-[10px] ${
                                    sp.isMe
                                      ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                      : 'bg-surface-container text-ink-tertiary border-outline hover:bg-surface-container-high hover:text-ink-strong'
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
                                  className={`${m3IconButton} p-1.5`}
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
                                  className={`${m3IconButton} p-1.5 hover:text-danger-ink`}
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