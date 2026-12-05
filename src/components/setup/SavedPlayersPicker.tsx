import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  ChevronDown,
  Pencil,
  Plus,
  User,
  Users,
  X,
} from 'lucide-react';
import { Player, SavedPair, SavedPlayer } from '../../types';
import { transitionMaterialStandard } from '../../constants/ui';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import {
  findSavedPlayerByName,
  isSameName,
  isSamePairNames,
} from '../../utils/players';
import { groupPlayersIntoFixedTeams } from '../../utils/teams';
import {
  InlinePairEditForm,
  InlinePlayerEditForm,
} from '../shared/InlineRosterEditForms';
import {
  m3CardInteractive,
  m3FilterChip,
  m3IconButton,
  m3NestedSurface,
} from '../ui/surfaces';

interface SavedPlayersPickerProps {
  isFixed: boolean;
  draftPlayers: Player[];
  onQuickAddMe?: () => void;
  onQuickAddSavedPlayer: (sp: SavedPlayer) => void;
  onQuickAddSavedPair: (pair: SavedPair) => void;
}

export function SavedPlayersPicker({
  isFixed,
  draftPlayers,
  onQuickAddMe,
  onQuickAddSavedPlayer,
  onQuickAddSavedPair,
}: SavedPlayersPickerProps) {
  const {
    savedPlayers,
    savedPairs,
    canonicalMePlayer,
    handleUpdateSavedPlayerRecord,
    handleUpdateSavedPairRecord,
    handleDeleteSavedPair,
  } = useSavedRosterContext();
  const {
    handleClearMeProfile,
    handleToggleSavedPlayerIsMe,
    handleDeleteSavedPlayer,
  } = useMeIdentityContext();

  const [isOpen, setIsOpen] = useState(false);
  const [editingSavedId, setEditingSavedId] = useState<string | null>(null);
  const [editingPairId, setEditingPairId] = useState<string | null>(null);

  const draftTeams = useMemo(
    () => groupPlayersIntoFixedTeams(draftPlayers),
    [draftPlayers]
  );

  const isSavedPlayerInDraft = (sp: SavedPlayer) =>
    draftPlayers.some(
      (dp) => dp.savedId === sp.id || isSameName(dp.name, sp.name)
    );

  const availableSavedPairs = useMemo(() => {
    if (!isFixed) return [];
    return savedPairs.filter(
      (pair) =>
        !draftTeams.some((t) =>
          isSamePairNames(t.p1.name, t.p2.name, pair.p1Name, pair.p2Name)
        )
    );
  }, [isFixed, savedPairs, draftTeams]);

  const showStandaloneMeChip = Boolean(
    canonicalMePlayer && !isSavedPlayerInDraft(canonicalMePlayer)
  );

  const availableSavedPlayers = savedPlayers.filter(
    (sp) => !sp.isMe && !isSavedPlayerInDraft(sp)
  );

  const quickAddCount =
    availableSavedPairs.length +
    availableSavedPlayers.length +
    (showStandaloneMeChip ? 1 : 0);

  if (quickAddCount === 0) return null;

  const editingSavedPlayer = editingSavedId
    ? availableSavedPlayers.find((sp) => sp.id === editingSavedId) ?? null
    : null;

  const editingSavedPair = editingPairId
    ? availableSavedPairs.find((pair) => pair.id === editingPairId) ?? null
    : null;

  const handleQuickAddPair = (pair: SavedPair) => {
    const p1Saved = findSavedPlayerByName(savedPlayers, pair.p1Name);
    const p2Saved = findSavedPlayerByName(savedPlayers, pair.p2Name);
    onQuickAddSavedPair({
      ...pair,
      p1SavedId: pair.p1SavedId ?? p1Saved?.id,
      p2SavedId: pair.p2SavedId ?? p2Saved?.id,
    });
  };

  const handleStartEdit = (e: React.MouseEvent, sp: SavedPlayer) => {
    e.stopPropagation();
    setEditingPairId(null);
    setEditingSavedId(sp.id);
  };

  const handleStartEditPair = (e: React.MouseEvent, pair: SavedPair) => {
    e.stopPropagation();
    setEditingSavedId(null);
    setEditingPairId(pair.id);
  };

  const hasIndividualTiles =
    showStandaloneMeChip || availableSavedPlayers.length > 0;

  return (
    <div className={`${m3NestedSurface} overflow-hidden`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-semibold text-ink-secondary hover:bg-surface-container-high cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-2.5">
          <Bookmark className="w-4 h-4 text-accent-icon" />
          <span>
            Saved {isFixed && availableSavedPairs.length > 0 ? 'Pairs & ' : ''}
            Players{showStandaloneMeChip ? ' & Me' : ''} ({quickAddCount})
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
            <div className="p-3.5 space-y-3.5 border-t border-outline-variant bg-surface-container">
              {/* Saved Fixed-Partner Pairs Quick-Add Section */}
              {isFixed && availableSavedPairs.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink-tertiary">
                      <Users className="w-3 h-3 text-accent-icon" />
                      <span>Saved Pairs</span>
                    </span>
                    <span>Tap to add team</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {availableSavedPairs.map((pair) => (
                      <div
                        key={pair.id}
                        onClick={() => {
                          if (editingPairId === pair.id) return;
                          handleQuickAddPair(pair);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (editingPairId === pair.id) return;
                            handleQuickAddPair(pair);
                          }
                        }}
                        className={`${m3CardInteractive} p-2.5 rounded-xl flex flex-col justify-between gap-1.5 min-w-0 ${
                          editingPairId === pair.id
                            ? 'bg-surface-container-highest border-accent text-ink-strong'
                            : 'bg-surface-container-low hover:bg-surface-container-high border-outline-variant text-ink-secondary hover:border-accent/45 hover:text-ink-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent-icon">
                            <Plus className="w-3 h-3 shrink-0" /> Pair
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleStartEditPair(e, pair)}
                              className={`${m3IconButton} p-1 text-ink-subtle`}
                              title={`Edit ${pair.p1Name} & ${pair.p2Name}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (editingPairId === pair.id) {
                                  setEditingPairId(null);
                                }
                                handleDeleteSavedPair(pair.id);
                              }}
                              className={`${m3IconButton} p-1 text-ink-subtle hover:text-danger-ink`}
                              title={`Remove ${pair.p1Name} & ${pair.p2Name}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <span className="text-xs font-semibold truncate">
                            {pair.p1Name} &amp; {pair.p2Name}
                          </span>
                          {pair.dupr !== undefined && (
                            <span className="text-[10px] font-mono tabular-nums text-accent-ink shrink-0">
                              {pair.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Inline Editor Bar for Selected Saved Pair */}
                  {editingSavedPair && (
                    <InlinePairEditForm
                      initialP1Name={editingSavedPair.p1Name}
                      initialP2Name={editingSavedPair.p2Name}
                      initialDupr={editingSavedPair.dupr}
                      className="p-2.5 rounded-xl bg-surface-container-low border border-accent/45 space-y-2"
                      inputBgClassName="bg-surface-container"
                      onSave={(cleanP1, cleanP2, validDupr) => {
                        handleUpdateSavedPairRecord(
                          editingSavedPair.id,
                          cleanP1,
                          cleanP2,
                          validDupr
                        );
                        setEditingPairId(null);
                      }}
                      onCancel={() => setEditingPairId(null)}
                    />
                  )}
                </div>
              )}

              {/* Individual Saved Players Quick-Add Section */}
              {hasIndividualTiles && (
                <div className="space-y-2">
                  <div className="text-[11px] text-ink-muted">
                    {isFixed
                      ? 'Tap two individual players to pair them into a fixed team:'
                      : 'Tap any tile to add them to the roster:'}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {/* Distinct "Me" Quick-Add Tile */}
                    {showStandaloneMeChip && canonicalMePlayer && (
                      <div
                        onClick={() => {
                          if (onQuickAddMe) {
                            onQuickAddMe();
                          } else {
                            onQuickAddSavedPlayer(canonicalMePlayer);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (onQuickAddMe) {
                              onQuickAddMe();
                            } else {
                              onQuickAddSavedPlayer(canonicalMePlayer);
                            }
                          }
                        }}
                        className="p-2.5 rounded-xl border border-accent/50 bg-accent/15 hover:bg-accent/20 text-ink flex flex-col justify-between gap-1.5 transition-colors cursor-pointer min-w-0"
                        title="Quick-add yourself to the roster"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-lime-400 text-zinc-950">
                            <User className="w-2.5 h-2.5" /> Me
                          </span>
                          <button
                            type="button"
                            onClick={handleClearMeProfile}
                            className="p-0.5 rounded-full text-ink-muted hover:text-danger-ink hover:bg-surface-container-highest transition-colors cursor-pointer"
                            title="Clear saved Me profile"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span className="text-xs font-bold truncate">
                            {canonicalMePlayer.name}
                          </span>
                          {canonicalMePlayer.dupr !== undefined && (
                            <span className="text-[10px] font-mono tabular-nums text-accent-ink shrink-0">
                              {canonicalMePlayer.dupr.toFixed(2)}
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
                        className={`${m3CardInteractive} p-2.5 rounded-xl flex flex-col justify-between gap-1.5 min-w-0 ${
                          editingSavedId === sp.id
                            ? 'bg-surface-container-highest border-accent text-ink-strong'
                            : 'bg-surface-container-low hover:bg-surface-container-high border-outline-variant text-ink-tertiary hover:border-outline hover:text-ink-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <Plus className="w-3.5 h-3.5 text-accent-icon shrink-0" />
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleStartEdit(e, sp)}
                              className={`${m3IconButton} p-1 text-ink-subtle`}
                              title={`Edit ${sp.name}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (editingSavedId === sp.id) {
                                  setEditingSavedId(null);
                                }
                                handleDeleteSavedPlayer(sp.id);
                              }}
                              className={`${m3IconButton} p-1 text-ink-subtle hover:text-danger-ink`}
                              title={`Remove ${sp.name} from saved players`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span className="text-xs font-semibold truncate">
                            {sp.name}
                          </span>
                          {sp.dupr !== undefined && (
                            <span className="text-[10px] font-mono tabular-nums text-ink-muted shrink-0">
                              {sp.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Inline Editor Bar for Selected Saved Regular */}
                  {editingSavedPlayer && (
                    <InlinePlayerEditForm
                      initialName={editingSavedPlayer.name}
                      initialDupr={editingSavedPlayer.dupr}
                      namePlaceholder="Saved name"
                      className="p-2.5 rounded-xl bg-surface-container-low border border-accent/45 flex items-center gap-2"
                      inputBgClassName="bg-surface-container"
                      onMarkMe={() => {
                        handleToggleSavedPlayerIsMe(editingSavedPlayer.id);
                        setEditingSavedId(null);
                      }}
                      onSave={(cleanName, validDupr) => {
                        handleUpdateSavedPlayerRecord(
                          editingSavedPlayer.id,
                          cleanName,
                          validDupr
                        );
                        setEditingSavedId(null);
                      }}
                      onCancel={() => setEditingSavedId(null)}
                    />
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}