import React, { useCallback, useEffect, useState } from 'react';
import { MeProfile, Player, SavedPlayer, TournamentSession } from '../types';
import { findSavedPlayerMatch, isSameName } from '../utils/players';
import type { PendingMeRemovalAction } from '../components/modals/ConfirmationModals';
import type { SavedRosterState } from './useSavedRoster';

export interface UseMeIdentityOptions {
  savedPlayers: SavedPlayer[];
  savedPlayersRef: SavedRosterState['savedPlayersRef'];
  canonicalMePlayer: SavedPlayer | null;
  resolvedMeProfile: MeProfile | null;
  commitSavedPlayers: SavedRosterState['commitSavedPlayers'];
  findSavedMatch: SavedRosterState['findSavedMatch'];
  purgeCareerStats: () => void;
  clearSessionMeTracking: (code: string) => void;
  setSessionMeOverride: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
}

export interface ToggleManualSaveResult {
  savedId?: string;
  pendingRemoval?: boolean;
}

/**
 * Manages "Me" identity selection, profile edits, session claiming, and removal/switch confirmation modals.
 */
export function useMeIdentity({
  savedPlayersRef,
  canonicalMePlayer,
  commitSavedPlayers,
  findSavedMatch,
  purgeCareerStats,
  clearSessionMeTracking,
  setSessionMeOverride,
}: UseMeIdentityOptions) {
  const [pendingMeRemoval, setPendingMeRemoval] =
    useState<PendingMeRemovalAction | null>(null);
  const [showUnmarkMeModal, setShowUnmarkMeModal] = useState(false);
  const [pendingSwitchMe, setPendingSwitchMe] = useState<SavedPlayer | null>(
    null
  );

  useEffect(() => {
    if (!canonicalMePlayer) {
      setShowUnmarkMeModal(false);
    }
  }, [canonicalMePlayer]);

  const updateMeProfile = useCallback(
    (next: MeProfile | null) => {
      if (!next) {
        commitSavedPlayers((prev) => prev.map((sp) => ({ ...sp, isMe: false })));
        return;
      }

      const cleanName = next.name.trim();
      if (!cleanName) return;

      commitSavedPlayers((prev) => {
        const targetMatch = prev.find(
          (sp) =>
            sp.isMe ||
            (next.savedId && sp.id === next.savedId) ||
            isSameName(sp.name, cleanName)
        );

        if (targetMatch) {
          return prev.map((sp) =>
            sp.id === targetMatch.id
              ? {
                  ...sp,
                  name: cleanName,
                  dupr: next.dupr,
                  isMe: true,
                  updatedAt: Date.now(),
                }
              : { ...sp, isMe: false }
          );
        }

        const created: SavedPlayer = {
          id:
            next.savedId ||
            `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          dupr: next.dupr,
          isMe: true,
          updatedAt: Date.now(),
        };
        return [created, ...prev.map((sp) => ({ ...sp, isMe: false }))];
      });
    },
    [commitSavedPlayers]
  );

  const handleUpdateMeProfile = useCallback(
    (cleanName: string, validDupr?: number) => {
      commitSavedPlayers((prev) => {
        const canonical = prev.find((sp) => sp.isMe);
        if (!canonical) return prev;
        return prev.map((sp) =>
          sp.id === canonical.id
            ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
            : sp
        );
      });
    },
    [commitSavedPlayers]
  );

  const handleUnmarkMeToRoster = useCallback(() => {
    commitSavedPlayers((prev) => {
      const canonical = prev.find((sp) => sp.isMe);
      if (!canonical) return prev;
      return prev.map((sp) =>
        sp.id === canonical.id
          ? { ...sp, isMe: false, updatedAt: Date.now() }
          : sp
      );
    });
    purgeCareerStats();
    setShowUnmarkMeModal(false);
  }, [commitSavedPlayers, purgeCareerStats]);

  const handleRemoveMeCompletely = useCallback(() => {
    commitSavedPlayers((prev) => {
      const canonical = prev.find((sp) => sp.isMe);
      if (!canonical) return prev;
      return prev.filter((sp) => sp.id !== canonical.id);
    });
    purgeCareerStats();
    setShowUnmarkMeModal(false);
  }, [commitSavedPlayers, purgeCareerStats]);

  const executeConfirmedMeRemoval = useCallback(
    (action: PendingMeRemovalAction) => {
      if (action.kind === 'delete_saved') {
        commitSavedPlayers((prev) =>
          prev.filter((sp) => sp.id !== action.savedId)
        );
        purgeCareerStats();
      } else if (action.kind === 'clear_me_profile') {
        commitSavedPlayers((prev) =>
          prev.map((sp) => ({ ...sp, isMe: false }))
        );
        purgeCareerStats();
      } else if (action.kind === 'delete_draft_player') {
        action.onConfirmRemoveFromDraft?.();
        commitSavedPlayers((prev) =>
          prev.map((sp) =>
            sp.isMe || (action.linkedSavedId && sp.id === action.linkedSavedId)
              ? { ...sp, isMe: false }
              : sp
          )
        );
        purgeCareerStats();
      } else if (action.kind === 'unmark_saved_me') {
        commitSavedPlayers((prev) =>
          prev.map((sp) =>
            sp.id === action.savedId ? { ...sp, isMe: false } : sp
          )
        );
        purgeCareerStats();
      }

      setPendingMeRemoval(null);
    },
    [commitSavedPlayers, purgeCareerStats]
  );

  const handleToggleManualSavePlayer = useCallback(
    (
      player: Player,
      options?: { makeMe?: boolean }
    ): ToggleManualSaveResult => {
      const existing = findSavedMatch(player);

      if (existing && !options?.makeMe) {
        if (existing.isMe) {
          setPendingMeRemoval({
            kind: 'delete_saved',
            savedId: existing.id,
            playerName: existing.name,
          });
          return { pendingRemoval: true };
        }

        commitSavedPlayers((prev) =>
          prev.filter((sp) => sp.id !== existing.id)
        );
        return { savedId: undefined };
      }

      const isThisPlayerMe = Boolean(options?.makeMe || existing?.isMe);
      let resolvedSavedId = existing?.id;

      commitSavedPlayers((prev) => {
        const currentMatch = findSavedPlayerMatch(prev, player);
        let next = isThisPlayerMe
          ? prev.map((sp) => ({ ...sp, isMe: false }))
          : [...prev];

        if (currentMatch) {
          const updated: SavedPlayer = {
            ...currentMatch,
            name: player.name.trim(),
            dupr: player.dupr !== undefined ? player.dupr : currentMatch.dupr,
            isMe: isThisPlayerMe ? true : currentMatch.isMe,
            updatedAt: Date.now(),
          };
          resolvedSavedId = updated.id;
          return next.map((sp) => (sp.id === currentMatch.id ? updated : sp));
        }

        const created: SavedPlayer = {
          id:
            player.savedId ||
            `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: player.name.trim(),
          dupr: player.dupr,
          isMe: isThisPlayerMe,
          updatedAt: Date.now(),
        };
        resolvedSavedId = created.id;
        return [...next, created];
      });

      return { savedId: resolvedSavedId };
    },
    [findSavedMatch, commitSavedPlayers]
  );

  const promoteSavedPlayerToMe = useCallback(
    (target: SavedPlayer, previousMeToRoster: boolean) => {
      commitSavedPlayers((prev) =>
        prev
          .filter((sp) => {
            if (sp.id === target.id) return true;
            if (sp.isMe && !previousMeToRoster) return false;
            return true;
          })
          .map((sp) =>
            sp.id === target.id
              ? { ...sp, isMe: true, updatedAt: Date.now() }
              : { ...sp, isMe: false }
          )
      );

      purgeCareerStats();
    },
    [commitSavedPlayers, purgeCareerStats]
  );

  const handleToggleSavedPlayerIsMe = useCallback(
    (savedId: string) => {
      const current = savedPlayersRef.current;
      const target = current.find((sp) => sp.id === savedId);
      if (!target) return;

      if (target.isMe) {
        setPendingMeRemoval({
          kind: 'unmark_saved_me',
          savedId: target.id,
          playerName: target.name,
        });
        return;
      }

      if (canonicalMePlayer) {
        setPendingSwitchMe(target);
        return;
      }

      promoteSavedPlayerToMe(target, false);
    },
    [savedPlayersRef, canonicalMePlayer, promoteSavedPlayerToMe]
  );

  const handleConfirmSwitchMe = useCallback(
    (mode: 'swap' | 'replace_delete') => {
      if (!pendingSwitchMe) return;
      const target = pendingSwitchMe;
      setPendingSwitchMe(null);
      promoteSavedPlayerToMe(target, mode === 'swap');
    },
    [pendingSwitchMe, promoteSavedPlayerToMe]
  );

  const handleToggleDraftPlayerMe = useCallback(
    (p: Player, isCurrentlyThisPlayerMe: boolean): string | null => {
      if (isCurrentlyThisPlayerMe) {
        setPendingMeRemoval({
          kind: 'clear_me_profile',
          playerName: p.name,
        });
        return null;
      }

      let canonicalId = '';
      commitSavedPlayers((prev) => {
        const linkedSaved = findSavedPlayerMatch(prev, p);
        if (linkedSaved) {
          canonicalId = linkedSaved.id;
          return prev.map((sp) =>
            sp.id === linkedSaved.id
              ? {
                  ...sp,
                  name: p.name.trim(),
                  dupr: p.dupr !== undefined ? p.dupr : sp.dupr,
                  isMe: true,
                  updatedAt: Date.now(),
                }
              : { ...sp, isMe: false }
          );
        }

        canonicalId =
          p.savedId ||
          `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const created: SavedPlayer = {
          id: canonicalId,
          name: p.name.trim(),
          dupr: p.dupr,
          isMe: true,
          updatedAt: Date.now(),
        };
        return [created, ...prev.map((sp) => ({ ...sp, isMe: false }))];
      });

      return canonicalId || null;
    },
    [commitSavedPlayers]
  );

  const handleDeleteSavedPlayer = useCallback(
    (savedId: string) => {
      const target = savedPlayersRef.current.find((sp) => sp.id === savedId);
      if (!target) return;

      if (target.isMe) {
        setPendingMeRemoval({
          kind: 'delete_saved',
          savedId: target.id,
          playerName: target.name,
        });
        return;
      }

      commitSavedPlayers((prev) => prev.filter((sp) => sp.id !== savedId));
    },
    [savedPlayersRef, commitSavedPlayers]
  );

  const handleClearMeProfile = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const labelName = canonicalMePlayer?.name || 'this player';
      setPendingMeRemoval({
        kind: 'clear_me_profile',
        playerName: labelName,
      });
    },
    [canonicalMePlayer]
  );

  const handleClaimSessionPlayerAsMe = useCallback(
    (
      session: TournamentSession,
      player: Player,
      activeSessionMeId?: string
    ) => {
      const isCurrentlyMe = activeSessionMeId === player.id;
      if (isCurrentlyMe) {
        clearSessionMeTracking(session.code);
        return;
      }

      setSessionMeOverride((prev) => ({ ...prev, [session.code]: player.id }));

      commitSavedPlayers((prev) => {
        const existingSaved = findSavedPlayerMatch(prev, player);
        if (existingSaved) {
          return prev.map((sp) =>
            sp.id === existingSaved.id
              ? {
                  ...sp,
                  name: player.name.trim(),
                  dupr: player.dupr !== undefined ? player.dupr : sp.dupr,
                  isMe: true,
                  updatedAt: Date.now(),
                }
              : { ...sp, isMe: false }
          );
        }

        const created: SavedPlayer = {
          id:
            player.savedId ||
            `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: player.name.trim(),
          dupr: player.dupr,
          isMe: true,
          updatedAt: Date.now(),
        };
        return [created, ...prev.map((sp) => ({ ...sp, isMe: false }))];
      });
    },
    [clearSessionMeTracking, setSessionMeOverride, commitSavedPlayers]
  );

  return {
    pendingMeRemoval,
    setPendingMeRemoval,
    showUnmarkMeModal,
    setShowUnmarkMeModal,
    pendingSwitchMe,
    setPendingSwitchMe,
    updateMeProfile,
    handleUpdateMeProfile,
    handleUnmarkMeToRoster,
    handleRemoveMeCompletely,
    executeConfirmedMeRemoval,
    handleToggleManualSavePlayer,
    handleToggleSavedPlayerIsMe,
    handleConfirmSwitchMe,
    handleToggleDraftPlayerMe,
    handleDeleteSavedPlayer,
    handleClearMeProfile,
    handleClaimSessionPlayerAsMe,
  };
}

export type MeIdentityState = ReturnType<typeof useMeIdentity>;
