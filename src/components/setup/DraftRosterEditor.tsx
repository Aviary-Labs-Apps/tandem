import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { FixedTeam, Player, SavedPair, SavedPlayer } from '../../types';
import { transitionMaterialStandard } from '../../constants/ui';
import { createId } from '../../utils/id';
import { parseOptionalDupr } from '../../utils/parsers';
import {
  findSavedPlayerByName,
  findSavedPlayerMatch,
  isSamePairNames,
} from '../../utils/players';
import { createFixedTeamId, createFixedTeamPlayers } from '../../utils/teams';
import {
  InlinePairEditForm,
  InlinePlayerEditForm,
} from '../shared/InlineRosterEditForms';
import {
  m3ButtonOutlined,
  m3FilterChip,
  m3IconButton,
  m3Input,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';

interface DraftRosterEditorProps {
  isFixed: boolean;
  draftPlayers: Player[];
  draftFixedTeams: FixedTeam[];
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

  const handleAddSingleOrTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const validDupr = parseOptionalDupr(newDupr);

    if (isFixed) {
      const trimmedPartner = newPartnerName.trim();
      if (!trimmedPartner) return;
      const existingSp1 = findSavedPlayerByName(savedPlayers, trimmed);
      const existingSp2 = findSavedPlayerByName(savedPlayers, trimmedPartner);

      onAddPlayers(
        createFixedTeamPlayers({
          p1Name: trimmed,
          p2Name: trimmedPartner,
          dupr: validDupr,
          p1SavedId: existingSp1?.id,
          p2SavedId: existingSp2?.id,
        })
      );
      onClearInputs();
      nameInputRef.current?.focus();
      return;
    }

    const existingSp = findSavedPlayerByName(savedPlayers, trimmed);
    const newId = createId('p');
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
          const sp1 = findSavedPlayerByName(savedPlayers, parts[0]);
          const sp2 = findSavedPlayerByName(savedPlayers, parts[1]);
          parsedPairs.push(
            ...createFixedTeamPlayers({
              p1Name: parts[0],
              p2Name: parts[1],
              dupr: duprVal,
              p1SavedId: sp1?.id,
              p2SavedId: sp2?.id,
              teamId: createFixedTeamId(String(i)),
            })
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

    const parsed: Player[] = lines.map((line) => {
      const match = line.match(/^(.*?)\s+([2-8](?:\.\d{1,3})?)$/);
      const nameVal = match ? match[1].trim() : line;
      const duprVal = match ? Number(parseFloat(match[2]).toFixed(2)) : undefined;
      const existingSp = findSavedPlayerByName(savedPlayers, nameVal);
      return {
        id: createId('p'),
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

  const hasEntries = isFixed
    ? draftFixedTeams.length > 0
    : draftPlayers.length > 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className={`inline-flex items-center gap-1.5 ${m3SectionLabel}`}>
          <Users className="w-3.5 h-3.5 text-accent-icon" />{' '}
          {isFixed
            ? `Fixed Teams (${draftFixedTeams.length})`
            : `Players (${draftPlayers.length})`}
        </label>
        <button
          type="button"
          onClick={onToggleBulkPaste}
          className="text-xs font-semibold text-accent-icon hover:text-accent-ink cursor-pointer transition-colors"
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
            className={`${m3Input} w-full p-3.5 text-sm`}
          />
          <button
            type="button"
            onClick={handleBulkImport}
            className={`${m3ButtonOutlined} px-4 py-2 bg-surface-container-high hover:bg-surface-container-highest text-ink-strong text-xs`}
          >
            {isFixed ? 'Add Pasted Teams' : 'Add Pasted Players'}
          </button>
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
              className={`${m3Input} min-w-0 flex-1 px-3.5 py-3 text-sm`}
            />
            <input
              type="text"
              placeholder="Player 2"
              value={newPartnerName}
              onChange={(e) => onNewPartnerNameChange(e.target.value)}
              className={`${m3Input} min-w-0 flex-1 px-3.5 py-3 text-sm`}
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
              className={`${m3Input} min-w-0 flex-1 px-3.5 py-3 text-sm tabular-nums`}
            />
            <button
              type="submit"
              className={`${m3ButtonOutlined} shrink-0 px-4 py-3 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-ink-strong text-sm inline-flex items-center gap-1`}
            >
              <Plus className="w-4 h-4" /> Add Team
            </button>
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
            className={`${m3Input} min-w-0 flex-1 px-3.5 py-3 text-sm`}
          />
          <input
            type="number"
            step="0.01"
            min="2.0"
            max="8.0"
            placeholder="DUPR"
            value={newDupr}
            onChange={(e) => onNewDuprChange(e.target.value)}
            className={`${m3Input} w-20 sm:w-24 shrink-0 px-3 py-3 text-sm tabular-nums`}
          />
          <button
            type="submit"
            className={`${m3ButtonOutlined} shrink-0 px-3.5 py-3 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-ink-strong text-sm inline-flex items-center gap-1`}
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      )}

      {/* Animated Auto-Scrolling Roster List */}
      {!hasEntries ? (
        <div className="py-8 px-4 text-center rounded-xl border border-dashed border-outline bg-surface-container-low">
          <p className="text-sm text-ink-muted">
            {isFixed ? (
              <>
                Add at least <span className="text-ink-secondary font-semibold">2 teams</span> to
                generate your first round.
              </>
            ) : (
              <>
                Add at least <span className="text-ink-secondary font-semibold">4 players</span> to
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
          className={`${m3NestedSurface} max-h-64 overflow-y-auto divide-y divide-outline-variant`}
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
                      <InlinePairEditForm
                        key={team.teamId}
                        initialP1Name={team.p1.name}
                        initialP2Name={team.p2.name}
                        initialDupr={team.dupr}
                        className="p-3 bg-surface-container space-y-2"
                        cancelVariant="text"
                        onSave={(cleanP1, cleanP2, validDupr) => {
                          onUpdateFixedTeam(
                            team.teamId,
                            cleanP1,
                            cleanP2,
                            validDupr
                          );
                          setEditingDraftId(null);
                          nameInputRef.current?.focus();
                        }}
                        onCancel={() => setEditingDraftId(null)}
                      />
                    );
                  }

                  return (
                    <motion.div
                      key={team.teamId}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={transitionMaterialStandard}
                      onAnimationComplete={() => {
                        if (
                          idx === draftFixedTeams.length - 1 &&
                          pendingScrollToBottomRef.current
                        ) {
                          pendingScrollToBottomRef.current = false;
                          scrollRosterToBottom();
                        }
                      }}
                      className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-mono tabular-nums text-ink-subtle w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-ink truncate">
                          {team.p1.name} &amp; {team.p2.name}
                        </span>
                        {team.dupr !== undefined && (
                          <span className="text-xs font-mono tabular-nums bg-accent/12 border border-accent/30 text-accent-ink px-2 py-0.5 rounded-md shrink-0">
                            {team.dupr.toFixed(2)}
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
                              team.dupr
                            )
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
                        <button
                          type="button"
                          onClick={() => setEditingDraftId(team.teamId)}
                          className={`${m3IconButton} p-1.5 text-ink-subtle`}
                          title="Edit team"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingDraftId === team.teamId) {
                              setEditingDraftId(null);
                            }
                            onRemoveFixedTeam(team.teamId);
                          }}
                          className={`${m3IconButton} p-1.5 text-ink-subtle hover:text-danger-ink`}
                          title="Remove team"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })
              : draftPlayers.map((p, idx) => {
                  const linkedSaved = findSavedPlayerMatch(savedPlayers, p);
                  const isSavedRegular = Boolean(linkedSaved);
                  const isMe =
                    draftMePlayerId === p.id ||
                    Boolean(
                      linkedSaved?.isMe &&
                        (!draftMePlayerId || draftMePlayerId === p.id)
                    );

                  if (editingDraftId === p.id) {
                    return (
                      <InlinePlayerEditForm
                        key={p.id}
                        initialName={p.name}
                        initialDupr={p.dupr}
                        className="p-3 bg-surface-container flex items-center gap-2"
                        onSave={(cleanName, validDupr) => {
                          onUpdateRotatingPlayer(p.id, cleanName, validDupr);
                          setEditingDraftId(null);
                          nameInputRef.current?.focus();
                        }}
                        onCancel={() => setEditingDraftId(null)}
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
                      onAnimationComplete={() => {
                        if (
                          idx === draftPlayers.length - 1 &&
                          pendingScrollToBottomRef.current
                        ) {
                          pendingScrollToBottomRef.current = false;
                          scrollRosterToBottom();
                        }
                      }}
                      className="px-4 py-3 flex items-center justify-between text-sm overflow-hidden gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-mono tabular-nums text-ink-subtle w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-ink truncate">
                          {p.name}
                        </span>
                        {p.dupr && (
                          <span className="text-xs font-mono tabular-nums bg-accent/12 border border-accent/30 text-accent-ink px-2 py-0.5 rounded-md shrink-0">
                            {p.dupr.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => onToggleManualSavePlayer(p)}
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
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleDraftPlayerMe(p)}
                          className={`${m3FilterChip} px-2.5 py-1 text-[11px] ${
                            isMe
                              ? 'bg-lime-400 text-zinc-950 border-lime-400'
                              : 'bg-surface-container text-ink-tertiary border-outline hover:bg-surface-container-high hover:text-ink-strong'
                          }`}
                          title="Mark as Me to track your lifetime stats"
                        >
                          {isMe ? 'Me' : 'Mark Me'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingDraftId(p.id)}
                          className={`${m3IconButton} p-1.5 text-ink-subtle`}
                          title="Edit player"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingDraftId === p.id && !isMe) {
                              setEditingDraftId(null);
                            }
                            onRemoveRotatingPlayer(p, linkedSaved?.id, isMe);
                          }}
                          className={`${m3IconButton} p-1.5 text-ink-subtle hover:text-danger-ink`}
                          title="Remove player"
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