import {
  CareerStatKey,
  MeProfile,
  Player,
  SavedMatchTemplate,
  SavedPair,
  SavedPlayer,
  SessionSettings,
} from '../types';
import {
  DEFAULT_HIGHLIGHTED_STATS,
  sanitizeHighlightedStatsList,
} from './parsers';
import { normalizeSavedRosterWithMe } from './players';

export interface RecentSession {
  code: string;
  title: string;
  isHost: boolean;
  timestamp: number;
  settings?: SessionSettings;
  players?: Player[];
}

export interface SessionPersonalSummary {
  code: string;
  title: string;
  playerId: string;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  clutchWins?: number;
  clutchGames?: number;
  matchResults?: boolean[];
  finalRank?: number;
  sessionCreatedAt?: number;
  updatedAt: number;
}

export interface DraftSetupSnapshot {
  title: string;
  courtNumbersInput: string;
  draftPlayers: Player[];
  settings: SessionSettings;
  draftMePlayerId: string | null;
  updatedAt: number;
}

export interface TandemStoreData {
  meProfile: MeProfile | null;
  savedPlayers: SavedPlayer[];
  savedPairs: SavedPair[];
  savedTemplates: SavedMatchTemplate[];
  mySummaries: Record<string, SessionPersonalSummary>;
  highlightedStats: CareerStatKey[];
  recentSessions: RecentSession[];
  draftSetup: DraftSetupSnapshot | null;
}

export interface TandemLocalStore {
  version: number;
  updatedAt: number;
  data: TandemStoreData;
}

export const TANDEM_STORE_KEY = 'tandem_store';
export const TANDEM_STORE_VERSION = 2;

const LEGACY_STORAGE_KEYS = {
  savedPlayers: 'tandem_saved_players',
  savedPairs: 'tandem_saved_pairs',
  myStats: 'tandem_my_stats',
  recentSessions: 'tandem_recent_sessions',
  draftSetup: 'tandem_draft_setup',
  meProfile: 'tandem_me_profile',
  highlightedStats: 'tandem_highlighted_stats',
} as const;

let cachedStore: TandemLocalStore | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === TANDEM_STORE_KEY || event.key === null) {
      cachedStore = null;
    }
  });
}

function createDefaultStoreData(): TandemStoreData {
  return {
    meProfile: null,
    savedPlayers: [],
    savedPairs: [],
    savedTemplates: [],
    mySummaries: {},
    highlightedStats: [...DEFAULT_HIGHLIGHTED_STATS],
    recentSessions: [],
    draftSetup: null,
  };
}

function createDefaultStore(): TandemLocalStore {
  return {
    version: TANDEM_STORE_VERSION,
    updatedAt: Date.now(),
    data: createDefaultStoreData(),
  };
}

function readLegacyJson<T>(key: string, fallback: T): { found: boolean; value: T } {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { found: false, value: fallback };
    return { found: true, value: JSON.parse(raw) as T };
  } catch {
    return { found: false, value: fallback };
  }
}

function writeStoreToStorage(store: TandemLocalStore): boolean {
  try {
    localStorage.setItem(TANDEM_STORE_KEY, JSON.stringify(store));
    cachedStore = store;
    return true;
  } catch {
    cachedStore = store;
    return false;
  }
}

function removeLegacyStorageKeys(): void {
  for (const key of Object.values(LEGACY_STORAGE_KEYS)) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

function migrateLegacyKeys(): TandemLocalStore | null {
  const savedPlayersRes = readLegacyJson<SavedPlayer[]>(
    LEGACY_STORAGE_KEYS.savedPlayers,
    []
  );
  const savedPairsRes = readLegacyJson<SavedPair[]>(
    LEGACY_STORAGE_KEYS.savedPairs,
    []
  );
  const myStatsRes = readLegacyJson<Record<string, SessionPersonalSummary>>(
    LEGACY_STORAGE_KEYS.myStats,
    {}
  );
  const recentSessionsRes = readLegacyJson<RecentSession[]>(
    LEGACY_STORAGE_KEYS.recentSessions,
    []
  );
  const draftSetupRes = readLegacyJson<DraftSetupSnapshot | null>(
    LEGACY_STORAGE_KEYS.draftSetup,
    null
  );
  const meProfileRes = readLegacyJson<MeProfile | null>(
    LEGACY_STORAGE_KEYS.meProfile,
    null
  );
  const highlightedStatsRes = readLegacyJson<unknown>(
    LEGACY_STORAGE_KEYS.highlightedStats,
    undefined
  );

  const hasAnyLegacy =
    savedPlayersRes.found ||
    savedPairsRes.found ||
    myStatsRes.found ||
    recentSessionsRes.found ||
    draftSetupRes.found ||
    meProfileRes.found ||
    highlightedStatsRes.found;

  if (!hasAnyLegacy) return null;

  const normalized = normalizeSavedRosterWithMe(
    Array.isArray(savedPlayersRes.value) ? savedPlayersRes.value : [],
    meProfileRes.value && typeof meProfileRes.value === 'object'
      ? meProfileRes.value
      : null
  );

  const migratedStore: TandemLocalStore = {
    version: TANDEM_STORE_VERSION,
    updatedAt: Date.now(),
    data: {
      meProfile: normalized.meProfile,
      savedPlayers: normalized.savedPlayers,
      savedPairs: Array.isArray(savedPairsRes.value) ? savedPairsRes.value : [],
      savedTemplates: [],
      mySummaries:
        myStatsRes.value && typeof myStatsRes.value === 'object'
          ? myStatsRes.value
          : {},
      highlightedStats: highlightedStatsRes.found
        ? sanitizeHighlightedStatsList(highlightedStatsRes.value)
        : [...DEFAULT_HIGHLIGHTED_STATS],
      recentSessions: Array.isArray(recentSessionsRes.value)
        ? recentSessionsRes.value.slice(0, 4)
        : [],
      draftSetup:
        draftSetupRes.value && typeof draftSetupRes.value === 'object'
          ? draftSetupRes.value
          : null,
    },
  };

  if (writeStoreToStorage(migratedStore)) {
    removeLegacyStorageKeys();
  }

  return migratedStore;
}

function migrateVersionedStore(raw: unknown): TandemLocalStore {
  if (!raw || typeof raw !== 'object') {
    return createDefaultStore();
  }

  const record = raw as Record<string, unknown>;
  const rawData =
    record.data && typeof record.data === 'object'
      ? (record.data as Record<string, unknown>)
      : {};

  const defaults = createDefaultStoreData();

  const data: TandemStoreData = {
    meProfile:
      rawData.meProfile && typeof rawData.meProfile === 'object'
        ? (rawData.meProfile as MeProfile)
        : defaults.meProfile,
    savedPlayers: Array.isArray(rawData.savedPlayers)
      ? (rawData.savedPlayers as SavedPlayer[])
      : defaults.savedPlayers,
    savedPairs: Array.isArray(rawData.savedPairs)
      ? (rawData.savedPairs as SavedPair[])
      : defaults.savedPairs,
    savedTemplates: Array.isArray(rawData.savedTemplates)
      ? (rawData.savedTemplates as SavedMatchTemplate[])
      : defaults.savedTemplates,
    mySummaries:
      rawData.mySummaries && typeof rawData.mySummaries === 'object'
        ? (rawData.mySummaries as Record<string, SessionPersonalSummary>)
        : defaults.mySummaries,
    highlightedStats:
      rawData.highlightedStats !== undefined
        ? sanitizeHighlightedStatsList(rawData.highlightedStats)
        : defaults.highlightedStats,
    recentSessions: Array.isArray(rawData.recentSessions)
      ? (rawData.recentSessions as RecentSession[]).slice(0, 4)
      : defaults.recentSessions,
    draftSetup:
      rawData.draftSetup && typeof rawData.draftSetup === 'object'
        ? (rawData.draftSetup as DraftSetupSnapshot)
        : defaults.draftSetup,
  };

  const storedVersion =
    typeof record.version === 'number' ? record.version : TANDEM_STORE_VERSION;

  const migrated: TandemLocalStore = {
    version: TANDEM_STORE_VERSION,
    updatedAt:
      typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
    data,
  };

  if (storedVersion !== TANDEM_STORE_VERSION) {
    migrated.updatedAt = Date.now();
    writeStoreToStorage(migrated);
  }

  return migrated;
}

/**
 * Returns the hydrated local store, performing legacy key or schema migration if needed.
 */
export function getTandemStore(): TandemLocalStore {
  if (cachedStore) return cachedStore;

  try {
    const raw = localStorage.getItem(TANDEM_STORE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      const hydrated = migrateVersionedStore(parsed);
      cachedStore = hydrated;
      return hydrated;
    }
  } catch {
    // Fall through to legacy migration or fresh default store
  }

  const migratedFromLegacy = migrateLegacyKeys();
  if (migratedFromLegacy) {
    return migratedFromLegacy;
  }

  const fresh = createDefaultStore();
  cachedStore = fresh;
  return fresh;
}

/**
 * Updates fields in the persisted Tandem store and refreshes the in-memory cache.
 */
export function updateTandemStore(
  updater:
    | Partial<TandemStoreData>
    | ((prev: TandemStoreData) => TandemStoreData)
): TandemLocalStore {
  const current = getTandemStore();
  const nextData =
    typeof updater === 'function'
      ? updater(current.data)
      : { ...current.data, ...updater };

  const nextStore: TandemLocalStore = {
    version: TANDEM_STORE_VERSION,
    updatedAt: Date.now(),
    data: nextData,
  };

  writeStoreToStorage(nextStore);
  return nextStore;
}

export function getSavedHighlightedStats(): CareerStatKey[] {
  return getTandemStore().data.highlightedStats;
}

export function persistHighlightedStats(keys: CareerStatKey[]) {
  updateTandemStore({ highlightedStats: keys.slice(0, 3) });
}

export function getSavedMeProfile(): MeProfile | null {
  return getTandemStore().data.meProfile;
}

export function persistMeProfile(profile: MeProfile | null) {
  updateTandemStore({ meProfile: profile });
}

export function getSavedDraftSetup(): DraftSetupSnapshot | null {
  return getTandemStore().data.draftSetup;
}

export function persistDraftSetup(snapshot: DraftSetupSnapshot | null) {
  updateTandemStore({ draftSetup: snapshot });
}

export function getRecentSessions(): RecentSession[] {
  return getTandemStore().data.recentSessions;
}

export function persistRecentSessions(list: RecentSession[]) {
  updateTandemStore({ recentSessions: list.slice(0, 4) });
}

export function saveRecentSession(entry: RecentSession) {
  updateTandemStore((prev) => {
    const existingEntry = prev.recentSessions.find(
      (item) => item.code === entry.code
    );
    const merged: RecentSession = {
      ...existingEntry,
      ...entry,
      settings: entry.settings ?? existingEntry?.settings,
      players: entry.players ?? existingEntry?.players,
    };
    const others = prev.recentSessions.filter(
      (item) => item.code !== entry.code
    );
    return {
      ...prev,
      recentSessions: [merged, ...others].slice(0, 4),
    };
  });
}

export function removeRecentSessionFromStorage(code: string): RecentSession[] {
  const nextStore = updateTandemStore((prev) => ({
    ...prev,
    recentSessions: prev.recentSessions.filter((item) => item.code !== code),
  }));
  return nextStore.data.recentSessions;
}

export function getSavedPlayers(): SavedPlayer[] {
  return getTandemStore().data.savedPlayers;
}

export function persistSavedPlayers(list: SavedPlayer[]) {
  updateTandemStore({ savedPlayers: list });
}

export function getSavedPairs(): SavedPair[] {
  return getTandemStore().data.savedPairs;
}

export function persistSavedPairs(list: SavedPair[]) {
  updateTandemStore({ savedPairs: list });
}

export function getSavedTemplates(): SavedMatchTemplate[] {
  return getTandemStore().data.savedTemplates;
}

export function persistSavedTemplates(list: SavedMatchTemplate[]) {
  updateTandemStore({ savedTemplates: list });
}

export function getMySessionSummaries(): Record<string, SessionPersonalSummary> {
  return getTandemStore().data.mySummaries;
}

export function persistMySessionSummaries(
  next: Record<string, SessionPersonalSummary>
) {
  updateTandemStore({ mySummaries: next });
}

export function saveMySessionSummary(summary: SessionPersonalSummary) {
  updateTandemStore((prev) => ({
    ...prev,
    mySummaries: {
      ...prev.mySummaries,
      [summary.code]: summary,
    },
  }));
}

export function clearAllMySessionSummaries() {
  updateTandemStore({ mySummaries: {} });
}

export interface CachedSessionHostTokens {
  coHostToken?: string;
  coHostTokenHash?: string;
  transferToken?: string;
  transferTokenHash?: string;
  updatedAt: number;
}

const HOST_TOKENS_STORAGE_KEY = 'tandem_host_tokens';
const MAX_CACHED_HOST_TOKEN_ROOMS = 10;

function readHostTokensMap(): Record<string, CachedSessionHostTokens> {
  try {
    const raw = localStorage.getItem(HOST_TOKENS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, CachedSessionHostTokens>)
      : {};
  } catch {
    return {};
  }
}

function writeHostTokensMap(
  map: Record<string, CachedSessionHostTokens>
): void {
  try {
    const entries = Object.entries(map)
      .sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))
      .slice(0, MAX_CACHED_HOST_TOKEN_ROOMS);
    localStorage.setItem(
      HOST_TOKENS_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

export function getCachedSessionHostTokens(
  code: string
): CachedSessionHostTokens | null {
  if (!code) return null;
  const map = readHostTokensMap();
  return map[code.toUpperCase()] ?? null;
}

export function updateCachedSessionHostTokens(
  code: string,
  patch: Partial<CachedSessionHostTokens>
): void {
  if (!code) return;
  const normalized = code.toUpperCase();
  const map = readHostTokensMap();
  const next: CachedSessionHostTokens = {
    ...(map[normalized] ?? { updatedAt: Date.now() }),
    ...patch,
    updatedAt: Date.now(),
  };

  if (!next.coHostToken && !next.transferToken) {
    delete map[normalized];
  } else {
    map[normalized] = next;
  }

  writeHostTokensMap(map);
}

export function clearCachedSessionHostTokens(code: string): void {
  if (!code) return;
  const map = readHostTokensMap();
  const normalized = code.toUpperCase();
  if (!(normalized in map)) return;
  delete map[normalized];
  writeHostTokensMap(map);
}

export function removeMySessionSummary(code: string) {
  updateTandemStore((prev) => {
    const nextSummaries = { ...prev.mySummaries };
    delete nextSummaries[code];
    return {
      ...prev,
      mySummaries: nextSummaries,
    };
  });
}
