import { useCallback, useMemo, useRef, useState } from 'react';
import { MeProfile, Player, SavedPair, SavedPlayer } from '../types';
import {
  findSavedPlayerByName,
  findSavedPlayerMatch,
  isSamePairNames,
  normalizeSavedRosterWithMe,
  sortSavedRoster,
} from '../utils/players';
import {
  getSavedMeProfile,
  getSavedPairs,
  getSavedPlayers,
  persistMeProfile,
  persistSavedPairs,
  persistSavedPlayers,
} from '../utils/storage';

/**
 * Manages persisted individual regular players ("Me" + regulars) and fixed-partner pairs.
 */
export function useSavedRoster() {
  const [savedPlayers, setSavedPlayersState] = useState<SavedPlayer[]>(() => {
    const normalized = normalizeSavedRosterWithMe(
      getSavedPlayers(),
      getSavedMeProfile()
    );
    if (normalized.changed) {
      persistSavedPlayers(normalized.savedPlayers);
      persistMeProfile(normalized.meProfile);
    }
    return normalized.savedPlayers;
  });
  const [savedPairs, setSavedPairsState] = useState<SavedPair[]>(getSavedPairs);

  const savedPlayersRef = useRef<SavedPlayer[]>(savedPlayers);
  savedPlayersRef.current = savedPlayers;

  const savedPairsRef = useRef<SavedPair[]>(savedPairs);
  savedPairsRef.current = savedPairs;

  const canonicalMePlayer = useMemo(
    () => savedPlayers.find((sp) => sp.isMe) ?? null,
    [savedPlayers]
  );

  const resolvedMeProfile = useMemo<MeProfile | null>(() => {
    if (!canonicalMePlayer) return null;
    return {
      name: canonicalMePlayer.name,
      dupr: canonicalMePlayer.dupr,
      savedId: canonicalMePlayer.id,
    };
  }, [canonicalMePlayer]);

  const commitSavedPlayers = useCallback(
    (
      nextOrUpdater: SavedPlayer[] | ((prev: SavedPlayer[]) => SavedPlayer[])
    ): SavedPlayer[] => {
      const nextRaw =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(savedPlayersRef.current)
          : nextOrUpdater;
      const sorted = sortSavedRoster(nextRaw);
      const canonicalMe = sorted.find((sp) => sp.isMe) ?? null;

      savedPlayersRef.current = sorted;
      setSavedPlayersState(sorted);
      persistSavedPlayers(sorted);
      persistMeProfile(
        canonicalMe
          ? {
              name: canonicalMe.name,
              dupr: canonicalMe.dupr,
              savedId: canonicalMe.id,
            }
          : null
      );
      return sorted;
    },
    []
  );

  const replaceSavedRosterState = useCallback(
    (nextSavedPlayers: SavedPlayer[], nextSavedPairs: SavedPair[]) => {
      const sorted = sortSavedRoster(nextSavedPlayers);
      savedPlayersRef.current = sorted;
      savedPairsRef.current = nextSavedPairs;
      setSavedPlayersState(sorted);
      setSavedPairsState(nextSavedPairs);
    },
    []
  );

  const findSavedMatch = useCallback(
    (player: Pick<Player, 'name' | 'savedId'>): SavedPlayer | undefined => {
      return findSavedPlayerMatch(savedPlayersRef.current, player);
    },
    []
  );

  const handleUpdateSavedPlayerRecord = useCallback(
    (savedId: string, cleanName: string, validDupr?: number) => {
      commitSavedPlayers((prev) =>
        prev.map((sp) =>
          sp.id === savedId
            ? { ...sp, name: cleanName, dupr: validDupr, updatedAt: Date.now() }
            : sp
        )
      );
    },
    [commitSavedPlayers]
  );

  const handleToggleSaveFixedPair = useCallback(
    (p1Name: string, p2Name: string, dupr?: number) => {
      const cleanP1 = p1Name.trim();
      const cleanP2 = p2Name.trim();
      if (!cleanP1 || !cleanP2) return;

      const currentPairs = savedPairsRef.current;
      const existing = currentPairs.find((pair) =>
        isSamePairNames(pair.p1Name, pair.p2Name, cleanP1, cleanP2)
      );

      let next: SavedPair[];
      if (existing) {
        next = currentPairs.filter((pair) => pair.id !== existing.id);
      } else {
        const p1Saved = findSavedPlayerByName(savedPlayersRef.current, cleanP1);
        const p2Saved = findSavedPlayerByName(savedPlayersRef.current, cleanP2);
        const created: SavedPair = {
          id: `pair_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          p1Name: cleanP1,
          p2Name: cleanP2,
          p1SavedId: p1Saved?.id,
          p2SavedId: p2Saved?.id,
          dupr,
          updatedAt: Date.now(),
        };
        next = [created, ...currentPairs];
      }

      savedPairsRef.current = next;
      setSavedPairsState(next);
      persistSavedPairs(next);
    },
    []
  );

  const handleUpdateSavedPairRecord = useCallback(
    (
      pairId: string,
      cleanP1: string,
      cleanP2: string,
      validDupr: number | undefined
    ) => {
      if (!cleanP1 || !cleanP2) return;
      const p1Saved = findSavedPlayerByName(savedPlayersRef.current, cleanP1);
      const p2Saved = findSavedPlayerByName(savedPlayersRef.current, cleanP2);
      const next = savedPairsRef.current.map((pair) =>
        pair.id === pairId
          ? {
              ...pair,
              p1Name: cleanP1,
              p2Name: cleanP2,
              p1SavedId: p1Saved?.id,
              p2SavedId: p2Saved?.id,
              dupr: validDupr,
              updatedAt: Date.now(),
            }
          : pair
      );
      savedPairsRef.current = next;
      setSavedPairsState(next);
      persistSavedPairs(next);
    },
    []
  );

  const handleDeleteSavedPair = useCallback((pairId: string) => {
    const next = savedPairsRef.current.filter((pair) => pair.id !== pairId);
    savedPairsRef.current = next;
    setSavedPairsState(next);
    persistSavedPairs(next);
  }, []);

  return {
    savedPlayers,
    savedPlayersRef,
    setSavedPlayers: commitSavedPlayers,
    commitSavedPlayers,
    savedPairs,
    replaceSavedRosterState,
    canonicalMePlayer,
    resolvedMeProfile,
    findSavedMatch,
    handleUpdateSavedPlayerRecord,
    handleToggleSaveFixedPair,
    handleUpdateSavedPairRecord,
    handleDeleteSavedPair,
  };
}

export type SavedRosterState = ReturnType<typeof useSavedRoster>;
