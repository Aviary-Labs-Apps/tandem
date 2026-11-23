import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { Player, SavedPair, SavedPlayer } from '../../types';
import { isSamePairNames, parseOptionalDupr } from '../../utils/storage';

interface DraftRosterEditorProps {
  isFixed: boolean;
  draftPlayers: Player[];
  draftFixedTeams: Array<{ teamId: string; p1: Player; p2: Player }>;
  savedPlayers: SavedPlayer[];
  savedPairs: SavedPair[];
  draftMePlayerId: string | null;
  showBulkPaste: boolean;
  onToggleBulkPaste: () => void;
  newName: string;
  newPartnerName: string;
  newDupr: string;
  onNewNameChange: (val: string) => void;
  onNewPartnerNameChange: (val: string) => void;
  onNewDuprChange: (val: string) => void;
  onAddPlayers: (players: Player[]) => void;
  onClearInputs: () => void;
  onUpdateRotatingPlayer: (playerId: string, name: string, dupr?: number) => void;
  onUpdateFixedTeam: (
    teamId: string,
    p1Name: string,
    p2Name: string,
    dupr?: number
  ) => void;
  onRemoveFixedTeam: (teamId: string) => void;
  onRemoveRotatingPlayer: (
    player: Player,
    linkedSavedId?: string,
    isMe?: boolean
  ) => void;
  onToggleManualSavePlayer: (player: Player) => void;
  onToggleSaveFixedPair: (p1Name: string, p2Name: string, dupr?: number) => void;
  onToggleDraftPlayerMe: (player: Player) => void;
}

export function DraftRosterEditor({
  isFixed,
  draftPlayers,
  draftFixedTeams,
  savedPlayers,
  savedPairs,
  draftMePlayerId,
  showBulkPaste,
  onToggleBulkPaste,
  newName,
  newPartnerName,
  newDupr,
  onNewNameChange,
  onNewPartnerNameChange,
  onNewDuprChange,
  onAddPlayers,
  onClearInputs,
  onUpdateRotatingPlayer,
  onUpdateFixedTeam,
  onRemoveFixedTeam,
  onRemoveRotatingPlayer,
  onToggleManualSavePlayer,
  onToggleSaveFixedPair,
  onToggleDraftPlayerMe,
}: DraftRosterEditorProps) {
  const [bulkText, setBulkText] = useState('');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editDraftName, setEditDraftName] = useState('');
  const [editDraftPartnerName, setEditDraftPartnerName] = useState('');
  const [editDraftDupr, setEditDraftDupr] = useState('');

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const rosterListRef = useRef<HTMLDivElement | null>(null);
  const prevPlayerCountRef = useRef<number>(draftPlayers.length);
  const pendingScrollToBottomRef = useRef<boolean>(false);

  const scrollRosterToBottom = () => {
    const el = rosterListRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    if (draftPlayers.length > prevPlayerCountRef.current && rosterListRef.current) {
      pendingScrollToBottomRef.current = true;
      requestAnimationFrame(scrollRosterToBottom);

      // Fallback after the 200ms row expansion finishes (e.g. if reduced-motion skips animation)
      const timer = window.setTimeout(() => {
        if (pendingScrollToBottomRef.current) {
          pendingScrollToBottomRef.current = false;
          scrollRosterToBottom();
        }
      }, 230);

      prevPlayerCountRef.current = draftPlayers.length;
      return () => window.clearTimeout(timer);
    }
    prevPlayerCountRef.current = draftPlayers.length;
  }, [draftPlayers.length]);

  useEffect(() => {
    setEditingDraftId(null);
  }, [isFixed]);

  const findSavedMatch = (player: Player): SavedPlayer | undefined => {
    return savedPlayers.find(
      (sp) =>
        (player.savedId && sp.id === player.savedId) ||
        sp.name.trim().toLowerCase() === player.name.trim().toLowerCase()
    );
  };

  const handleAddSingleOrTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const validDupr = parseOptionalDupr(newDupr);

    if (isFixed) {
      const trimmedPartner = newPartnerName.trim();
      if (!trimmedPartner) return;
      const existingSp1 = savedPlayers.find(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase()
      );
      const existingSp2 = savedPlayers.find(
        (s) => s.name.toLowerCase() === trimmedPartner.toLowerCase()
      );

      const teamId = `team_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      onAddPlayers([
        {
          id: `p_${Date.now()}_a_${Math.random().toString(36).slice(2, 5)}`,
          name: trimmed,
          dupr: validDupr,
          active: true,
          teamId,
          savedId: existingSp1?.id,
        },
        {
          id: `p_${Date.now()}_b_${Math.random().toString(36).slice(2, 5)}`,
          name: trimmedPartner,
          dupr: validDupr,
          active: true,
          teamId,
          savedId: existingSp2?.id,
        },
      ]);
      onClearInputs();
      nameInputRef.current?.focus();
      return;
    }

    const existingSp = savedPlayers.find(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    const newId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    onAddPlayers([
      {
        id: newId,
        name: trimmed,
        dupr: validDupr,
        active: true,
        savedId: existingSp?.id,
      },
    ]);
    onClearInputs();
    nameInputRef.current?.focus();
  };

  const handleBulkImport = () => {
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (isFixed) {
      const parsedPairs: Player[] = [];

      lines.forEach((line, i) => {
        const duprMatch = line.match(/^(.*?)\s+([2-8](?:\.\d{1,3})?)$/);
        const rawNames = duprMatch ? duprMatch[1].trim() : line;
        const duprVal = duprMatch
          ? Number(parseFloat(duprMatch[2]).toFixed(2))
          : undefined;
        const parts = rawNames
          .split(/\s*(?:&|\/|\+|,|\band\b)\s*/i)
          .map((s) => s.trim())
          .filter(Boolean);

        if (parts.length >= 2) {
          const sp1 = savedPlayers.find(
            (s) => s.name.toLowerCase() === parts[0].toLowerCase()
          );
          const sp2 = savedPlayers.find(
            (s) => s.name.toLowerCase() === parts[1].toLowerCase()
          );
          const teamId = `team_${Date.now()}_${i}`;
          parsedPairs.push(
            {
              id: `p_${Date.now()}_${i}_a`,
              name: parts[0],
              dupr: duprVal,
              active: true,
              teamId,
              savedId: sp1?.id,
            },
            {
              id: `p_${Date.now()}_${i}_b`,
              name: parts[1],
              dupr: duprVal,
              active: true,
              teamId,
              savedId: sp2?.id,
            }
          );
        }
      });

      if (parsedPairs.length > 0) {
        onAddPlayers(parsedPairs);
        setBulkText('');
        onToggleBulkPaste();
      }
      return;
    }

    const parsed: Player[] = lines.map((line, i) => {
      const match = line.match(/^(.*?)\s+([2-8](?:\.\d{1,3})?)$/);
      const nameVal = match ? match[1].trim() : line;
      const duprVal = match ? Number(parseFloat(match[2]).toFixed(2)) : undefined;
      const existingSp = savedPlayers.find(
        (s) => s.name.toLowerCase() === nameVal.toLowerCase()
      );
      return {
        id: `p_${Date.now()}_${i}`,
        name: nameVal,
        dupr: duprVal,
        active: true,
        savedId: existingSp?.id,
      };
    });

    if (parsed.length > 0) {
      onAddPlayers(parsed);
      setBulkText('');
      onToggleBulkPaste();
    }
  };

  const handleStartEditRotating = (p: Player) => {
    setEditingDraftId(p.id);
    setEditDraftName(p.name);
    setEditDraftDupr(p.dupr !== undefined ? p.dupr.toString() : '');
  };

  const handleSaveEditRotating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraftId) return;
    const cleanName = editDraftName.trim();
    if (!cleanName) return;
    onUpdateRotatingPlayer(editingDraftId, cleanName, parseOptionalDupr(editDraftDupr));
    setEditingDraftId(null);
    nameInputRef.current?.focus();
  };

  const handleStartEditFixedTeam = (teamId: string, p1: Player, p2: Player) => {
    setEditingDraftId(teamId);
    setEditDraftName(p1.name);
    setEditDraftPartnerName(p2.name);
    setEditDraftDupr(p1.dupr !== undefined ? p1.dupr.toString() : '');
  };

  const handleSaveEditFixedTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraftId) return;
    const cleanP1 = editDraftName.trim();
    const cleanP2 = editDraftPartnerName.trim();
    if (!cleanP1 || !cleanP2) return;
    onUpdateFixedTeam(
      editingDraftId,
      cleanP1,
      cleanP2,
      parseOptionalDupr(editDraftDupr)
    );
    setEditingDraftId(null);
    nameInputRef.current?.focus();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          <Users className="w-3.5 h-3.5 text-lime-400" />{' '}
          {isFixed
            ? `Fixed Teams (${draftFixedTeams.length})`
            : `Players (${draftPlayers.length})`}
        </label>
        <button
          type="button"
          onClick={onToggleBulkPaste}
          className="text-xs font-semibold text-lime-400 hover:text-lime-300 cursor-pointer"
        >
          {showBulkPaste ? 'Single Entry' : 'Paste List from Text'}
        </button>
      </div>

      {showBulkPaste ? (
        <div className="space-y-2.5">
          <textarea
            rows={5}
            placeholder={
              isFixed
                ? `One team per line (optional DUPR at end):\nAlex & Jordan 3.85\nTaylor & Casey 4.10\nMorgan & Riley`
                : `One player per line (optional DUPR after name):\nAlex 3.85\nJordan 4.10\nTaylor`
            }
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            className="w-full p-3.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
          />
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={handleBulkImport}
            className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-full cursor-pointer transition"
          >
            {isFixed ? 'Add Pasted Teams' : 'Add Pasted Players'}
          </motion.button>
        </div>
      ) : isFixed ? (
        <form onSubmit={handleAddSingleOrTeam} className="space-y-2">
          <div className="flex items-center gap-2 w-full">
            <input
              ref={nameInputRef}
              type="text"
              placeholder="Player 1"
              value={newName}
              onChange={(e) => onNewNameChange(e.target.value)}
              className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
            />
            <input
              type="text"
              placeholder="Player 2"
              value={newPartnerName}
              onChange={(e) => onNewPartnerNameChange(e.target.value)}
              className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
            />
          </div>
          <div className="flex items-center gap-2 w-full">
            <input
              type="number"
              step="0.01"
              min="2.0"
              max="8.0"
              placeholder="Team DUPR (opt)"
              value={newDupr}
              onChange={(e) => onNewDuprChange(e.target.value)}
              className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
            />
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="submit"
              className="shrink-0 px-4 py-3 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-semibold text-sm inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" /> Add Team
            </motion.button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleAddSingleOrTeam} className="flex items-center gap-2 w-full">
          <input
            ref={nameInputRef}
            type="text"
            placeholder="Player name"
            value={newName}
            onChange={(e) => onNewNameChange(e.target.value)}
            className="min-w-0 flex-1 px-3.5 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
          />
          <input
            type="number"
            step="0.01"
            min="2.0"
            max="8.0"
            placeholder="DUPR"
            value={newDupr}
            onChange={(e) => onNewDuprChange(e.target.value)}
            className="w-20 sm:w-24 shrink-0 px-3 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
          />
          <motion.button
            whileTap={{ scale: 0.95 }}
            type="submit"
            className="shrink-0 px-3.5 py-3 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-semibold text-sm inline-flex items-center gap-1 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" /> Add
          </motion.button>
        </form>
      )}

      {/* Animated Auto-Scrolling Roster List */}
      {draftPlayers.length === 0 ? (
        <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-white/10 bg-zinc-950/40">
          <p className="text-sm text-zinc-400">
            {isFixed ? (
              <>
                Add at least <span className="text-zinc-200 font-medium">2 teams</span> to
                generate your first round.
              </>
            ) : (
              <>
                Add at least <span className="text-zinc-200 font-medium">4 players</span> to
                generate your first round.
              </>
            )}
          </p>
        </div>
      ) : (
        <div
          ref={rosterListRef}
          onWheel={() => {
            pendingScrollToBottomRef.current = false;
          }}
          onTouchStart={() => {
            pendingScrollToBottomRef.current = false;
          }}
          className="max-h-64 overflow-y-auto divide-y divide-white/5 border border-white/10 rounded-2xl bg-zinc-950/60"
        >
          <AnimatePresence initial={false}>
            {isFixed
              ? draftFixedTeams.map((team, idx) => {
                  const isSavedPair = savedPairs.some((pair) =>
                    isSamePairNames(
                      pair.p1Name,
                      pair.p2Name,
                      team.p1.name,
                      team.p2.name
                    )
                  );

                  if (editingDraftId === team.teamId) {
                    return (
                      <form
                        key={team.teamId}
                        onSubmit={handleSaveEditFixedTeam}
                        className="p-3 bg-zinc-900 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editDraftName}
                            onChange={(e) => setEditDraftName(e.target.value)}
                            placeholder="Player 1"
                            className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                            autoFocus
                          />
                          <input
                            type="text"
                            value={editDraftPartnerName}
                            onChange={(e) => setEditDraftPartnerName(e.target.value)}
                            placeholder="Player 2"
                            className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="0.01"
                            min="2.0"
                            max="8.0"
                            value={editDraftDupr}
                            onChange={(e) => setEditDraftDupr(e.target.value)}
                            placeholder="Team DUPR (opt)"
                            className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDraftId(null)}
                            className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <motion.div
                      key={team.teamId}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      onAnimationComplete={() => {
                        const isLastItem = isFixed
                          ? idx === draftFixedTeams.length - 1
                          : idx === draftPlayers.length - 1;
                        if (isLastItem && pendingScrollToBottomRef.current) {
                          pendingScrollToBottomRef.current = false;
                          scrollRosterToBottom();
                        }
                      }}
                      className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-mono text-zinc-500 w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-medium text-zinc-100 truncate">
                          {team.p1.name} &amp; {team.p2.name}
                        </span>
                        {team.p1.dupr && (
                          <span className="text-xs font-mono bg-lime-400/10 border border-lime-400/25 text-lime-300 px-2 py-0.5 rounded-md shrink-0">
                            {team.p1.dupr.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onToggleSaveFixedPair(
                              team.p1.name,
                              team.p2.name,
                              team.p1.dupr
                            )
                          }
                          className={`p-1.5 rounded-full transition cursor-pointer ${
                            isSavedPair
                              ? 'text-lime-400 bg-lime-400/15'
                              : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/10'
                          }`}
                          title={
                            isSavedPair
                              ? 'Saved in Pairs (click to unsave)'
                              : 'Save to Pairs'
                          }
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              isSavedPair ? 'fill-current' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleStartEditFixedTeam(team.teamId, team.p1, team.p2)
                          }
                          className="text-zinc-500 hover:text-white p-1 cursor-pointer transition"
                          title="Edit team"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingDraftId === team.teamId) setEditingDraftId(null);
                            onRemoveFixedTeam(team.teamId);
                          }}
                          className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })
              : draftPlayers.map((p, idx) => {
                  const linkedSaved = findSavedMatch(p);
                  const isSavedRegular = Boolean(linkedSaved);
                  const isMe =
                    draftMePlayerId === p.id ||
                    Boolean(
                      linkedSaved?.isMe && (!draftMePlayerId || draftMePlayerId === p.id)
                    );

                  if (editingDraftId === p.id) {
                    return (
                      <form
                        key={p.id}
                        onSubmit={handleSaveEditRotating}
                        className="p-3 bg-zinc-900 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={editDraftName}
                          onChange={(e) => setEditDraftName(e.target.value)}
                          placeholder="Player name"
                          className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                          autoFocus
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="2.0"
                          max="8.0"
                          value={editDraftDupr}
                          onChange={(e) => setEditDraftDupr(e.target.value)}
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
                          onClick={() => setEditingDraftId(null)}
                          className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    );
                  }

                  return (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      onAnimationComplete={() => {
                        const isLastItem = isFixed
                          ? idx === draftFixedTeams.length - 1
                          : idx === draftPlayers.length - 1;
                        if (isLastItem && pendingScrollToBottomRef.current) {
                          pendingScrollToBottomRef.current = false;
                          scrollRosterToBottom();
                        }
                      }}
                      className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-mono text-zinc-500 w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-medium text-zinc-100 truncate">{p.name}</span>
                        {p.dupr && (
                          <span className="text-xs font-mono bg-lime-400/10 border border-lime-400/25 text-lime-300 px-2 py-0.5 rounded-md shrink-0">
                            {p.dupr.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => onToggleManualSavePlayer(p)}
                            className={`p-1.5 rounded-full transition cursor-pointer ${
                              isSavedRegular
                                ? 'text-lime-400 bg-lime-400/15'
                                : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/10'
                            }`}
                            title={
                              isSavedRegular
                                ? 'Saved in Regulars (click to unsave)'
                                : 'Save to Regulars'
                            }
                          >
                            <Bookmark
                              className={`w-3.5 h-3.5 ${
                                isSavedRegular ? 'fill-current' : ''
                              }`}
                            />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleDraftPlayerMe(p)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                            isMe
                              ? 'bg-lime-400 text-zinc-950 border-lime-400'
                              : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                          }`}
                          title="Mark as Me to track your lifetime stats"
                        >
                          {isMe ? 'Me' : 'Mark Me'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEditRotating(p)}
                          className="text-zinc-500 hover:text-white p-1 cursor-pointer transition"
                          title="Edit player"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingDraftId === p.id && !isMe) setEditingDraftId(null);
                            onRemoveRotatingPlayer(p, linkedSaved?.id, isMe);
                          }}
                          className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}