import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Pencil,
  Trash2,
  User,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Player, SavedPlayer } from '../../types';
import { easeApple } from '../../constants/ui';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { useTournamentSessionContext } from '../../context/TournamentSessionContext';
import { parseOptionalDupr } from '../../utils/parsers';
import { isSamePairNames } from '../../utils/players';
import { groupPlayersIntoFixedTeams } from '../../utils/teams';
import {
  InlinePairEditForm,
  InlinePlayerEditForm,
} from '../shared/InlineRosterEditForms';

export function SessionPlayersTab() {
  const {
    session,
    isHost,
    isSessionCompleted,
    activeSessionMeId,
    handleAddLatePlayer,
    handleUpdateActiveRotating,
    handleUpdateActiveFixedTeam,
    handleRequestRemoveSessionEntry,
    handleTogglePlayerActive,
  } = useTournamentSessionContext();

  const { savedPlayers, savedPairs, handleToggleSaveFixedPair } =
    useSavedRosterContext();
  const { handleToggleManualSavePlayer, handleClaimSessionPlayerAsMe } =
    useMeIdentityContext();

  const [newName, setNewName] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newDupr, setNewDupr] = useState('');
  const [editingActiveId, setEditingActiveId] = useState<string | null>(null);

  const canEditRoster = isHost && !isSessionCompleted;
  const isFixedSession = session?.settings.partnerFormat === 'fixed';

  const fixedTeams = useMemo(
    () =>
      isFixedSession && session
        ? groupPlayersIntoFixedTeams(session.players)
        : [],
    [isFixedSession, session]
  );

  if (!session) return null;

  const findSavedMatch = (player: Player): SavedPlayer | undefined => {
    return savedPlayers.find(
      (sp) =>
        (player.savedId && sp.id === player.savedId) ||
        sp.name.trim().toLowerCase() === player.name.trim().toLowerCase()
    );
  };

  const handleLateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditRoster || !newName.trim()) return;
    if (isFixedSession && !newPartnerName.trim()) return;

    const validDupr = parseOptionalDupr(newDupr);
    await handleAddLatePlayer(newName.trim(), newPartnerName.trim(), validDupr);
    setNewName('');
    setNewPartnerName('');
    setNewDupr('');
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
      {canEditRoster && (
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
            ? fixedTeams.map((team) => {
                const { teamId, p1, p2 } = team;
                const isEditingThisTeam = editingActiveId === teamId;
                const isSavedPair = savedPairs.some((pair) =>
                  isSamePairNames(pair.p1Name, pair.p2Name, p1.name, p2.name)
                );

                if (isEditingThisTeam && canEditRoster) {
                  return (
                    <InlinePairEditForm
                      key={teamId}
                      initialP1Name={p1.name}
                      initialP2Name={p2.name}
                      initialDupr={team.dupr}
                      className="p-3.5 bg-zinc-950/80 space-y-2"
                      inputBgClassName="bg-zinc-900"
                      inputTextSizeClassName="text-sm"
                      cancelVariant="text"
                      onSave={async (cleanP1, cleanP2, validDupr) => {
                        await handleUpdateActiveFixedTeam(
                          p1.id,
                          p2.id,
                          cleanP1,
                          cleanP2,
                          validDupr
                        );
                        setEditingActiveId(null);
                      }}
                      onCancel={() => setEditingActiveId(null)}
                    />
                  );
                }

                return (
                  <motion.div
                    key={teamId}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22 }}
                    className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`font-medium text-sm truncate transition-colors ${
                          team.active ? 'text-zinc-100' : 'text-zinc-500 line-through'
                        }`}
                      >
                        {p1.name} &amp; {p2.name}
                      </span>
                      {team.dupr !== undefined && (
                        <span className="text-xs font-mono bg-white/5 border border-white/10 text-zinc-400 px-2 py-0.5 rounded-md shrink-0">
                          {team.dupr.toFixed(2)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleSaveFixedPair(p1.name, p2.name, team.dupr)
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
                            onClick={() =>
                              handleClaimSessionPlayerAsMe(
                                session,
                                member,
                                activeSessionMeId
                              )
                            }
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

                      {canEditRoster && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingActiveId(teamId)}
                            className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            title="Edit team names or DUPR"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingActiveId === teamId) setEditingActiveId(null);
                              handleRequestRemoveSessionEntry(p1);
                            }}
                            className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                            title="Remove team from session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {canEditRoster ? (
                        <motion.button
                          whileTap={{ scale: 0.93 }}
                          onClick={() => handleTogglePlayerActive(p1)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            team.active
                              ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                              : 'bg-zinc-800 text-zinc-400 border border-white/10'
                          }`}
                        >
                          {team.active ? (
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
                          {team.active ? 'Playing' : 'Resting'}
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })
            : session.players.map((p) => {
                const isPlayerMe = activeSessionMeId === p.id;
                const isEditingThisPlayer = editingActiveId === p.id;
                const isSavedRegular = Boolean(findSavedMatch(p));

                if (isEditingThisPlayer && canEditRoster) {
                  return (
                    <InlinePlayerEditForm
                      key={p.id}
                      initialName={p.name}
                      initialDupr={p.dupr}
                      className="p-3.5 bg-zinc-950/80 flex items-center gap-2"
                      inputBgClassName="bg-zinc-900"
                      inputTextSizeClassName="text-sm"
                      onSave={async (cleanName, validDupr) => {
                        await handleUpdateActiveRotating(
                          p.id,
                          cleanName,
                          validDupr
                        );
                        setEditingActiveId(null);
                      }}
                      onCancel={() => setEditingActiveId(null)}
                    />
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
                        onClick={() => handleToggleManualSavePlayer(p)}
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
                        onClick={() =>
                          handleClaimSessionPlayerAsMe(
                            session,
                            p,
                            activeSessionMeId
                          )
                        }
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

                      {canEditRoster && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingActiveId(p.id)}
                            className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            title="Edit player name or DUPR"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingActiveId === p.id) setEditingActiveId(null);
                              handleRequestRemoveSessionEntry(p);
                            }}
                            className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                            title="Remove player from session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {canEditRoster ? (
                        <motion.button
                          whileTap={{ scale: 0.93 }}
                          onClick={() => handleTogglePlayerActive(p)}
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