import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Check,
  Pencil,
  Trash2,
  User,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Player } from '../../types';
import { transitionMaterialStandard } from '../../constants/ui';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { useTournamentSessionContext } from '../../context/TournamentSessionContext';
import { parseOptionalDupr } from '../../utils/parsers';
import { findSavedPlayerMatch, isSamePairNames } from '../../utils/players';
import { groupPlayersIntoFixedTeams } from '../../utils/teams';
import {
  InlinePairEditForm,
  InlinePlayerEditForm,
} from '../shared/InlineRosterEditForms';
import {
  m3ButtonPrimary,
  m3Card,
  m3FilterChip,
  m3IconButton,
  m3Input,
} from '../ui/surfaces';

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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={transitionMaterialStandard}
      className="space-y-4"
    >
      {canEditRoster && (
        <form
          onSubmit={handleLateSubmit}
          className={`${m3Card} p-3.5 flex flex-wrap sm:flex-nowrap gap-2`}
        >
          <input
            type="text"
            placeholder={isFixedSession ? 'Player 1...' : 'Add late player...'}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className={`${m3Input} min-w-0 flex-1 px-4 py-2.5 text-sm`}
          />
          {isFixedSession && (
            <input
              type="text"
              placeholder="Player 2..."
              value={newPartnerName}
              onChange={(e) => setNewPartnerName(e.target.value)}
              className={`${m3Input} min-w-0 flex-1 px-4 py-2.5 text-sm`}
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
            className={`${m3Input} w-20 shrink-0 px-3 py-2.5 text-sm tabular-nums`}
          />
          <button
            type="submit"
            className={`${m3ButtonPrimary} shrink-0 px-4 py-2.5 rounded-xl text-sm`}
          >
            Add
          </button>
        </form>
      )}

      <div className={`${m3Card} divide-y divide-outline-variant overflow-hidden`}>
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
                      className="p-3.5 bg-surface-container-low space-y-2"
                      inputBgClassName="bg-surface-container"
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
                    transition={transitionMaterialStandard}
                    className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`font-semibold text-sm truncate transition-colors ${
                          team.active ? 'text-ink' : 'text-ink-subtle line-through'
                        }`}
                      >
                        {p1.name} &amp; {p2.name}
                      </span>
                      {team.dupr !== undefined && (
                        <span className="text-xs font-mono tabular-nums bg-surface-container-high border border-outline-variant text-ink-tertiary px-2 py-0.5 rounded-md shrink-0">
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
                        className={`${m3IconButton} p-1.5 ${
                          isSavedPair
                            ? 'text-accent-icon bg-accent/15 hover:bg-accent/20 hover:text-accent-ink'
                            : 'text-ink-subtle'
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
                            className={`${m3FilterChip} px-2.5 py-1 text-[11px] ${
                              isMemberMe
                                ? 'bg-lime-400 text-zinc-950 border-lime-400'
                                : 'bg-surface-container-low text-ink-tertiary border-outline hover:bg-surface-container-high hover:text-ink-strong'
                            }`}
                            title={`Track ${member.name} as Me`}
                          >
                            {isMemberMe ? (
                              <span className="inline-flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                <span>Me</span>
                              </span>
                            ) : (
                              member.name.split(' ')[0]
                            )}
                          </button>
                        );
                      })}

                      {canEditRoster && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingActiveId(teamId)}
                            className={`${m3IconButton} p-1.5`}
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
                            className={`${m3IconButton} p-1.5 hover:text-danger-ink`}
                            title="Remove team from session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {canEditRoster ? (
                        <button
                          type="button"
                          onClick={() => handleTogglePlayerActive(p1)}
                          className={`${m3FilterChip} inline-flex items-center gap-1.5 px-3 py-1.5 ${
                            team.active
                              ? 'bg-accent/12 text-accent-ink border-accent/35'
                              : 'bg-surface-container-high text-ink-muted border-outline'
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
                        </button>
                      ) : (
                        <span className="text-xs text-ink-muted">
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
                const isSavedRegular = Boolean(
                  findSavedPlayerMatch(savedPlayers, p)
                );

                if (isEditingThisPlayer && canEditRoster) {
                  return (
                    <InlinePlayerEditForm
                      key={p.id}
                      initialName={p.name}
                      initialDupr={p.dupr}
                      className="p-3.5 bg-surface-container-low flex items-center gap-2"
                      inputBgClassName="bg-surface-container"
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
                    transition={transitionMaterialStandard}
                    className="p-4 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-semibold text-sm truncate transition-colors ${
                          p.active ? 'text-ink' : 'text-ink-subtle line-through'
                        }`}
                      >
                        {p.name}
                      </span>
                      {p.dupr && (
                        <span className="text-xs font-mono tabular-nums bg-surface-container-high border border-outline-variant text-ink-tertiary px-2 py-0.5 rounded-md shrink-0">
                          {p.dupr.toFixed(2)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleManualSavePlayer(p)}
                        className={`${m3IconButton} p-1.5 ${
                          isSavedRegular
                            ? 'text-accent-icon bg-accent/15 hover:bg-accent/20 hover:text-accent-ink'
                            : 'text-ink-subtle'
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
                        className={`${m3FilterChip} inline-flex items-center gap-1 px-2.5 py-1 ${
                          isPlayerMe
                            ? 'bg-lime-400 text-zinc-950 border-lime-400'
                            : 'bg-surface-container-low text-ink-tertiary border-outline hover:bg-surface-container-high hover:text-ink-strong'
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
                            className={`${m3IconButton} p-1.5`}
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
                            className={`${m3IconButton} p-1.5 hover:text-danger-ink`}
                            title="Remove player from session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {canEditRoster ? (
                        <button
                          type="button"
                          onClick={() => handleTogglePlayerActive(p)}
                          className={`${m3FilterChip} inline-flex items-center gap-1.5 px-3 py-1.5 ${
                            p.active
                              ? 'bg-accent/12 text-accent-ink border-accent/35'
                              : 'bg-surface-container-high text-ink-muted border-outline'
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
                        </button>
                      ) : (
                        <span className="text-xs text-ink-muted">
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