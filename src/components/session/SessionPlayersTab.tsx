import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Pencil,
  Trash2,
  User,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { Player, SavedPair, SavedPlayer, TournamentSession } from '../../types';
import { easeApple } from '../../constants/ui';
import { isSamePairNames, parseOptionalDupr } from '../../utils/storage';

interface SessionPlayersTabProps {
  session: TournamentSession;
  isHost: boolean;
  activeSessionMeId?: string;
  savedPlayers: SavedPlayer[];
  savedPairs: SavedPair[];
  onAddLatePlayer: (
    name: string,
    partnerName: string,
    dupr?: number
  ) => Promise<void> | void;
  onUpdateActiveRotating: (
    playerId: string,
    name: string,
    dupr?: number
  ) => Promise<void> | void;
  onUpdateActiveFixedTeam: (
    p1Id: string,
    p2Id: string,
    p1Name: string,
    p2Name: string,
    dupr?: number
  ) => Promise<void> | void;
  onToggleManualSavePlayer: (player: Player) => void;
  onToggleSaveFixedPair: (p1Name: string, p2Name: string, dupr?: number) => void;
  onClaimSessionPlayerAsMe: (player: Player) => void;
  onRequestRemoveSessionEntry: (player: Player) => void;
  onTogglePlayerActive: (player: Player) => void;
}

export function SessionPlayersTab({
  session,
  isHost,
  activeSessionMeId,
  savedPlayers,
  savedPairs,
  onAddLatePlayer,
  onUpdateActiveRotating,
  onUpdateActiveFixedTeam,
  onToggleManualSavePlayer,
  onToggleSaveFixedPair,
  onClaimSessionPlayerAsMe,
  onRequestRemoveSessionEntry,
  onTogglePlayerActive,
}: SessionPlayersTabProps) {
  const [newName, setNewName] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newDupr, setNewDupr] = useState('');

  const [editingActiveId, setEditingActiveId] = useState<string | null>(null);
  const [editActiveName, setEditActiveName] = useState('');
  const [editActivePartnerName, setEditActivePartnerName] = useState('');
  const [editActiveDupr, setEditActiveDupr] = useState('');

  const isFixedSession = session.settings.partnerFormat === 'fixed';

  const findSavedMatch = (player: Player): SavedPlayer | undefined => {
    return savedPlayers.find(
      (sp) =>
        (player.savedId && sp.id === player.savedId) ||
        sp.name.trim().toLowerCase() === player.name.trim().toLowerCase()
    );
  };

  const handleLateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHost || !newName.trim()) return;
    if (isFixedSession && !newPartnerName.trim()) return;

    const validDupr = parseOptionalDupr(newDupr);
    await onAddLatePlayer(newName.trim(), newPartnerName.trim(), validDupr);
    setNewName('');
    setNewPartnerName('');
    setNewDupr('');
  };

  const handleStartEditRotating = (p: Player) => {
    setEditingActiveId(p.id);
    setEditActiveName(p.name);
    setEditActiveDupr(p.dupr !== undefined ? p.dupr.toString() : '');
  };

  const handleSaveEditRotating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHost || !editingActiveId) return;
    const cleanName = editActiveName.trim();
    if (!cleanName) return;

    await onUpdateActiveRotating(
      editingActiveId,
      cleanName,
      parseOptionalDupr(editActiveDupr)
    );
    setEditingActiveId(null);
  };

  const handleStartEditFixedTeam = (teamKey: string, p1: Player, p2: Player) => {
    setEditingActiveId(teamKey);
    setEditActiveName(p1.name);
    setEditActivePartnerName(p2.name);
    setEditActiveDupr(p1.dupr !== undefined ? p1.dupr.toString() : '');
  };

  const handleSaveEditFixedTeam = async (
    e: React.FormEvent,
    p1Id: string,
    p2Id: string
  ) => {
    e.preventDefault();
    if (!isHost || !editingActiveId) return;
    const cleanP1 = editActiveName.trim();
    const cleanP2 = editActivePartnerName.trim();
    if (!cleanP1 || !cleanP2) return;

    await onUpdateActiveFixedTeam(
      p1Id,
      p2Id,
      cleanP1,
      cleanP2,
      parseOptionalDupr(editActiveDupr)
    );
    setEditingActiveId(null);
  };

  return (
    <motion.div
      key="players"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: easeApple }}
      className="space-y-4"
    >
      {isHost && (
        <form
          onSubmit={handleLateSubmit}
          className="bg-zinc-900/90 p-3.5 rounded-3xl border border-white/10 flex flex-wrap sm:flex-nowrap gap-2"
        >
          <input
            type="text"
            placeholder={isFixedSession ? 'Player 1...' : 'Add late player...'}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="min-w-0 flex-1 px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
          />
          {isFixedSession && (
            <input
              type="text"
              placeholder="Player 2..."
              value={newPartnerName}
              onChange={(e) => setNewPartnerName(e.target.value)}
              className="min-w-0 flex-1 px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
            />
          )}
          <input
            type="number"
            step="0.01"
            min="2"
            max="8"
            placeholder="DUPR"
            value={newDupr}
            onChange={(e) => setNewDupr(e.target.value)}
            className="w-20 shrink-0 px-3 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-lime-400"
          />
          <motion.button
            whileTap={{ scale: 0.95 }}
            type="submit"
            className="shrink-0 px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-2xl text-sm font-bold cursor-pointer transition"
          >
            Add
          </motion.button>
        </form>
      )}

      <div className="bg-zinc-900/90 rounded-3xl border border-white/10 divide-y divide-white/5 overflow-hidden">
        <AnimatePresence initial={false}>
          {isFixedSession
            ? Array.from({ length: Math.floor(session.players.length / 2) }).map(
                (_, idx) => {
                  const p1 = session.players[idx * 2];
                  const p2 = session.players[idx * 2 + 1];
                  if (!p1 || !p2) return null;
                  const teamKey = p1.teamId || `${p1.id}_${p2.id}`;
                  const isEditingThisTeam = editingActiveId === teamKey;
                  const isSavedPair = savedPairs.some((pair) =>
                    isSamePairNames(pair.p1Name, pair.p2Name, p1.name, p2.name)
                  );

                  if (isEditingThisTeam && isHost) {
                    return (
                      <form
                        key={teamKey}
                        onSubmit={(e) => handleSaveEditFixedTeam(e, p1.id, p2.id)}
                        className="p-3.5 bg-zinc-950/80 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editActiveName}
                            onChange={(e) => setEditActiveName(e.target.value)}
                            placeholder="Player 1"
                            className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                            autoFocus
                          />
                          <input
                            type="text"
                            value={editActivePartnerName}
                            onChange={(e) => setEditActivePartnerName(e.target.value)}
                            placeholder="Player 2"
                            className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="0.01"
                            min="2"
                            max="8"
                            value={editActiveDupr}
                            onChange={(e) => setEditActiveDupr(e.target.value)}
                            placeholder="Team DUPR (opt)"
                            className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                          />
                          <button
                            type="submit"
                            className="px-3.5 py-2 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingActiveId(null)}
                            className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <motion.div
                      key={teamKey}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22 }}
                      className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`font-medium text-sm truncate transition-colors ${
                            p1.active ? 'text-zinc-100' : 'text-zinc-500 line-through'
                          }`}
                        >
                          {p1.name} &amp; {p2.name}
                        </span>
                        {p1.dupr && (
                          <span className="text-xs font-mono bg-white/5 border border-white/10 text-zinc-400 px-2 py-0.5 rounded-md shrink-0">
                            {p1.dupr.toFixed(2)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onToggleSaveFixedPair(p1.name, p2.name, p1.dupr)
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

                        {[p1, p2].map((member) => {
                          const isMemberMe = activeSessionMeId === member.id;
                          return (
                            <button
                              key={member.id}
                              type="button"
                              onClick={() => onClaimSessionPlayerAsMe(member)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                                isMemberMe
                                  ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                  : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                              }`}
                              title={`Track ${member.name} as Me`}
                            >
                              {isMemberMe ? 'Me ✓' : member.name.split(' ')[0]}
                            </button>
                          );
                        })}

                        {isHost && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEditFixedTeam(teamKey, p1, p2)}
                              className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                              title="Edit team names or DUPR"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingActiveId === teamKey) setEditingActiveId(null);
                                onRequestRemoveSessionEntry(p1);
                              }}
                              className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                              title="Remove team from session"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {isHost ? (
                          <motion.button
                            whileTap={{ scale: 0.93 }}
                            onClick={() => onTogglePlayerActive(p1)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              p1.active
                                ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                                : 'bg-zinc-800 text-zinc-400 border border-white/10'
                            }`}
                          >
                            {p1.active ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" /> Active
                              </>
                            ) : (
                              <>
                                <UserX className="w-3.5 h-3.5" /> Resting
                              </>
                            )}
                          </motion.button>
                        ) : (
                          <span className="text-xs text-zinc-400">
                            {p1.active ? 'Playing' : 'Resting'}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                }
              )
            : session.players.map((p) => {
                const isPlayerMe = activeSessionMeId === p.id;
                const isEditingThisPlayer = editingActiveId === p.id;
                const isSavedRegular = Boolean(findSavedMatch(p));

                if (isEditingThisPlayer && isHost) {
                  return (
                    <form
                      key={p.id}
                      onSubmit={handleSaveEditRotating}
                      className="p-3.5 bg-zinc-950/80 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editActiveName}
                        onChange={(e) => setEditActiveName(e.target.value)}
                        placeholder="Player name"
                        className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                        autoFocus
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="2"
                        max="8"
                        value={editActiveDupr}
                        onChange={(e) => setEditActiveDupr(e.target.value)}
                        placeholder="DUPR"
                        className="w-20 shrink-0 px-2.5 py-2 rounded-xl border border-white/15 bg-zinc-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                      />
                      <button
                        type="submit"
                        className="shrink-0 px-3.5 py-2 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingActiveId(null)}
                        className="shrink-0 p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl cursor-pointer"
                        title="Cancel"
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
                    transition={{ duration: 0.22 }}
                    className="p-4 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-medium text-sm truncate transition-colors ${
                          p.active ? 'text-zinc-100' : 'text-zinc-500 line-through'
                        }`}
                      >
                        {p.name}
                      </span>
                      {p.dupr && (
                        <span className="text-xs font-mono bg-white/5 border border-white/10 text-zinc-400 px-2 py-0.5 rounded-md shrink-0">
                          {p.dupr.toFixed(2)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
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

                      <button
                        type="button"
                        onClick={() => onClaimSessionPlayerAsMe(p)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          isPlayerMe
                            ? 'bg-lime-400 text-zinc-950 border-lime-400'
                            : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                        }`}
                        title="Track this player's stats as Me"
                      >
                        <User className="w-3 h-3" />
                        <span>{isPlayerMe ? 'Me' : 'Mark Me'}</span>
                      </button>

                      {isHost && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEditRotating(p)}
                            className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            title="Edit player name or DUPR"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingActiveId === p.id) setEditingActiveId(null);
                              onRequestRemoveSessionEntry(p);
                            }}
                            className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                            title="Remove player from session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {isHost ? (
                        <motion.button
                          whileTap={{ scale: 0.93 }}
                          onClick={() => onTogglePlayerActive(p)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            p.active
                              ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                              : 'bg-zinc-800 text-zinc-400 border border-white/10'
                          }`}
                        >
                          {p.active ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Active
                            </>
                          ) : (
                            <>
                              <UserX className="w-3.5 h-3.5" /> Resting
                            </>
                          )}
                        </motion.button>
                      ) : (
                        <span className="text-xs text-zinc-400">
                          {p.active ? 'Playing' : 'Resting'}
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}