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
import { easeApple } from '../../constants/ui';
import {
  isSamePairNames,
  MeProfile,
  parseOptionalDupr,
} from '../../utils/storage';

interface SavedPlayersPickerProps {
  isFixed: boolean;
  draftPlayers: Player[];
  savedPlayers: SavedPlayer[];
  savedPairs: SavedPair[];
  meProfile: MeProfile | null;
  onQuickAddMe: () => void;
  onClearMeProfile: (e: React.MouseEvent) => void;
  onQuickAddSavedPlayer: (sp: SavedPlayer) => void;
  onQuickAddSavedPair: (pair: SavedPair) => void;
  onUpdateSavedPlayer: (savedId: string, name: string, dupr?: number) => void;
  onToggleSavedPlayerIsMe: (savedId: string) => void;
  onDeleteSavedPlayer: (savedId: string) => void;
  onUpdateSavedPair: (
    pairId: string,
    p1Name: string,
    p2Name: string,
    dupr?: number
  ) => void;
  onDeleteSavedPair: (pairId: string) => void;
}

export function SavedPlayersPicker({
  isFixed,
  draftPlayers,
  savedPlayers,
  savedPairs,
  meProfile,
  onQuickAddMe,
  onClearMeProfile,
  onQuickAddSavedPlayer,
  onQuickAddSavedPair,
  onUpdateSavedPlayer,
  onToggleSavedPlayerIsMe,
  onDeleteSavedPlayer,
  onUpdateSavedPair,
  onDeleteSavedPair,
}: SavedPlayersPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editingSavedId, setEditingSavedId] = useState<string | null>(null);
  const [editSavedName, setEditSavedName] = useState('');
  const [editSavedDupr, setEditSavedDupr] = useState('');

  const [editingPairId, setEditingPairId] = useState<string | null>(null);
  const [editPairP1, setEditPairP1] = useState('');
  const [editPairP2, setEditPairP2] = useState('');
  const [editPairDupr, setEditPairDupr] = useState('');

  const draftTeams = useMemo(() => {
    const teams: Array<{ p1Name: string; p2Name: string }> = [];
    for (let i = 0; i + 1 < draftPlayers.length; i += 2) {
      teams.push({
        p1Name: draftPlayers[i].name,
        p2Name: draftPlayers[i + 1].name,
      });
    }
    return teams;
  }, [draftPlayers]);

  const availableSavedPairs = useMemo(() => {
    if (!isFixed) return [];
    return savedPairs.filter(
      (pair) =>
        !draftTeams.some((t) =>
          isSamePairNames(t.p1Name, t.p2Name, pair.p1Name, pair.p2Name)
        )
    );
  }, [isFixed, savedPairs, draftTeams]);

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
    availableSavedPairs.length +
    availableSavedPlayers.length +
    (showStandaloneMeChip ? 1 : 0);

  if (quickAddCount === 0) return null;

  const handleStartEdit = (e: React.MouseEvent, sp: SavedPlayer) => {
    e.stopPropagation();
    setEditingPairId(null);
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

  const handleStartEditPair = (e: React.MouseEvent, pair: SavedPair) => {
    e.stopPropagation();
    setEditingSavedId(null);
    setEditingPairId(pair.id);
    setEditPairP1(pair.p1Name);
    setEditPairP2(pair.p2Name);
    setEditPairDupr(pair.dupr !== undefined ? pair.dupr.toString() : '');
  };

  const handleSaveEditPair = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPairId) return;
    const cleanP1 = editPairP1.trim();
    const cleanP2 = editPairP2.trim();
    if (!cleanP1 || !cleanP2) return;
    onUpdateSavedPair(
      editingPairId,
      cleanP1,
      cleanP2,
      parseOptionalDupr(editPairDupr)
    );
    setEditingPairId(null);
  };

  const hasIndividualTiles =
    showStandaloneMeChip || availableSavedPlayers.length > 0;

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
            Saved {isFixed && availableSavedPairs.length > 0 ? 'Pairs & ' : ''}
            Players{showStandaloneMeChip ? ' & Me' : ''} ({quickAddCount})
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
            <div className="p-3.5 space-y-3.5 border-t border-white/10 bg-zinc-900/50">
              {/* Saved Fixed-Partner Pairs Quick-Add Section */}
              {isFixed && availableSavedPairs.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1 font-semibold text-zinc-300">
                      <Users className="w-3 h-3 text-lime-400" />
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
                          onQuickAddSavedPair(pair);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (editingPairId === pair.id) return;
                            onQuickAddSavedPair(pair);
                          }
                        }}
                        className={`p-2.5 rounded-2xl border flex flex-col justify-between gap-1.5 transition cursor-pointer min-w-0 ${
                          editingPairId === pair.id
                            ? 'bg-zinc-800 border-lime-400 text-white'
                            : 'bg-zinc-950 border-white/10 text-zinc-200 hover:border-lime-400/40 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-400">
                            <Plus className="w-3 h-3 shrink-0" /> Pair
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleStartEditPair(e, pair)}
                              className="p-1 rounded-full text-zinc-500 hover:text-white hover:bg-white/10 transition cursor-pointer"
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
                                onDeleteSavedPair(pair.id);
                              }}
                              className="p-1 rounded-full text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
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
                            <span className="text-[10px] font-mono text-lime-300/90 shrink-0">
                              {pair.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Inline Editor Bar for Selected Saved Pair */}
                  {editingPairId && (
                    <form
                      onSubmit={handleSaveEditPair}
                      className="p-2.5 rounded-2xl bg-zinc-950 border border-lime-400/40 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editPairP1}
                          onChange={(e) => setEditPairP1(e.target.value)}
                          placeholder="Player 1"
                          className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                          autoFocus
                        />
                        <input
                          type="text"
                          value={editPairP2}
                          onChange={(e) => setEditPairP2(e.target.value)}
                          placeholder="Player 2"
                          className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.01"
                          min="2.0"
                          max="8.0"
                          value={editPairDupr}
                          onChange={(e) => setEditPairDupr(e.target.value)}
                          placeholder="Team DUPR (opt)"
                          className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/10 bg-zinc-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                        />
                        <button
                          type="submit"
                          className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPairId(null)}
                          className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Individual Saved Players Quick-Add Section */}
              {hasIndividualTiles && (
                <div className="space-y-2">
                  <div className="text-[11px] text-zinc-400">
                    {isFixed
                      ? 'Tap two individual players to pair them into a fixed team:'
                      : 'Tap any tile to add them to the roster:'}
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
                                if (editingSavedId === sp.id) {
                                  setEditingSavedId(null);
                                }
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
                          <span className="text-xs font-semibold truncate">
                            {sp.name}
                          </span>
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
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}