import { MeProfile, Player, SavedPlayer } from '../types';

/**
 * Case-insensitive, whitespace-trimmed comparison for player names.
 */
export function isSameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Order-insensitive comparison for two fixed-partner pairs by member names.
 */
export function isSamePairNames(
  a1: string,
  a2: string,
  b1: string,
  b2: string
): boolean {
  const x1 = a1.trim().toLowerCase();
  const x2 = a2.trim().toLowerCase();
  const y1 = b1.trim().toLowerCase();
  const y2 = b2.trim().toLowerCase();
  return (x1 === y1 && x2 === y2) || (x1 === y2 && x2 === y1);
}

/**
 * Finds a saved player matching the given name (trimmed, case-insensitive).
 */
export function findSavedPlayerByName(
  savedPlayers: SavedPlayer[],
  name: string
): SavedPlayer | undefined {
  return savedPlayers.find((sp) => isSameName(sp.name, name));
}

/**
 * Finds a saved player linked to a session/draft player by `savedId` or name.
 */
export function findSavedPlayerMatch(
  savedPlayers: SavedPlayer[],
  player: Pick<Player, 'name' | 'savedId'>
): SavedPlayer | undefined {
  return savedPlayers.find(
    (sp) =>
      (player.savedId && sp.id === player.savedId) ||
      isSameName(sp.name, player.name)
  );
}

/**
 * Returns true if the given player matches the active "Me" profile by savedId or name.
 */
export function isPlayerMatchingMe(
  player: Pick<Player, 'name' | 'savedId'>,
  meProfile: Pick<MeProfile, 'name' | 'savedId'> | null
): boolean {
  if (!meProfile) return false;
  if (meProfile.savedId && player.savedId === meProfile.savedId) {
    return true;
  }
  return isSameName(player.name, meProfile.name);
}

/**
 * Sorts saved roster entries with the "Me" player first, then most recently updated.
 */
export function sortSavedRoster(list: SavedPlayer[]): SavedPlayer[] {
  return [...list].sort((a, b) => {
    if (a.isMe && !b.isMe) return -1;
    if (!a.isMe && b.isMe) return 1;
    return b.updatedAt - a.updatedAt;
  });
}

/**
 * Ensures at most one canonical `isMe` player exists in the saved roster and
 * synchronizes it with any legacy `meProfile` record.
 */
export function normalizeSavedRosterWithMe(
  rawSavedPlayers: SavedPlayer[],
  legacyMeProfile: MeProfile | null
): {
  savedPlayers: SavedPlayer[];
  meProfile: MeProfile | null;
  changed: boolean;
} {
  let changed = false;
  const list = rawSavedPlayers.map((sp) => ({ ...sp }));

  const meCandidates = list
    .filter((sp) => sp.isMe)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  let canonicalMe: SavedPlayer | null = meCandidates[0] ?? null;

  if (meCandidates.length > 1) {
    changed = true;
  }

  if (!canonicalMe && legacyMeProfile && legacyMeProfile.name.trim()) {
    const cleanName = legacyMeProfile.name.trim();
    const existingMatch = list.find(
      (sp) =>
        (legacyMeProfile.savedId && sp.id === legacyMeProfile.savedId) ||
        isSameName(sp.name, cleanName)
    );

    if (existingMatch) {
      existingMatch.isMe = true;
      existingMatch.dupr = existingMatch.dupr ?? legacyMeProfile.dupr;
      canonicalMe = existingMatch;
    } else {
      canonicalMe = {
        id:
          legacyMeProfile.savedId ||
          `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        dupr: legacyMeProfile.dupr,
        isMe: true,
        updatedAt: Date.now(),
      };
      list.unshift(canonicalMe);
    }
    changed = true;
  }

  const canonicalId = canonicalMe?.id ?? null;
  const deduped: SavedPlayer[] = [];

  for (const sp of list) {
    if (canonicalId && sp.id === canonicalId) {
      deduped.push({ ...sp, isMe: true });
      continue;
    }
    if (canonicalMe && isSameName(sp.name, canonicalMe.name)) {
      changed = true;
      continue;
    }
    if (sp.isMe) {
      changed = true;
    }
    deduped.push({ ...sp, isMe: false });
  }

  const sorted = sortSavedRoster(deduped);

  const derivedMeProfile: MeProfile | null = canonicalMe
    ? {
        name: canonicalMe.name,
        dupr: canonicalMe.dupr,
        savedId: canonicalMe.id,
      }
    : null;

  if (
    Boolean(legacyMeProfile) !== Boolean(derivedMeProfile) ||
    (legacyMeProfile &&
      derivedMeProfile &&
      (legacyMeProfile.savedId !== derivedMeProfile.savedId ||
        legacyMeProfile.name !== derivedMeProfile.name ||
        legacyMeProfile.dupr !== derivedMeProfile.dupr))
  ) {
    changed = true;
  }

  return {
    savedPlayers: sorted,
    meProfile: derivedMeProfile,
    changed,
  };
}
