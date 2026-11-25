import {
  Player,
  SavedMatchTemplate,
  SavedPair,
  SavedPlayer,
  SessionSettings,
} from '../types';
import {
  cloneSettingsForTemplate,
  sanitizePlayersForTemplate,
} from './templates';

export type CareerStatKey =
  | 'record'
  | 'winPct'
  | 'pointDiff'
  | 'firstPlace'
  | 'podiums'
  | 'sessions'
  | 'avgPointDiff'
  | 'clutchWinPct'
  | 'currentStreak'
  | 'bestStreak'
  | 'pointsFor';

export const DEFAULT_HIGHLIGHTED_STATS: CareerStatKey[] = [
  'record',
  'winPct',
  'pointDiff',
];

const VALID_CAREER_STAT_KEYS = new Set<CareerStatKey>([
  'record',
  'winPct',
  'pointDiff',
  'firstPlace',
  'podiums',
  'sessions',
  'avgPointDiff',
  'clutchWinPct',
  'currentStreak',
  'bestStreak',
  'pointsFor',
]);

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

export interface MeProfile {
  name: string;
  dupr?: number;
  savedId?: string;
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

export interface TandemBackupPayload {
  app: 'tandem';
  version: 1;
  exportedAt: string;
  data: {
    meProfile: MeProfile | null;
    savedPlayers: SavedPlayer[];
    savedPairs?: SavedPair[];
    savedTemplates?: SavedMatchTemplate[];
    mySummaries: Record<string, SessionPersonalSummary>;
    highlightedStats: CareerStatKey[];
    recentSessions: RecentSession[];
  };
}

export interface BackupPreviewSummary {
  exportedAt: string | null;
  meName: string | null;
  savedPlayersCount: number;
  savedPairsCount: number;
  savedTemplatesCount: number;
  trackedSessionsCount: number;
  recentSessionsCount: number;
}

export type ParsedBackupResult =
  | {
      ok: true;
      payload: TandemBackupPayload;
      summary: BackupPreviewSummary;
    }
  | {
      ok: false;
      error: string;
    };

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
    const lowerName = cleanName.toLowerCase();

    const existingMatch = list.find(
      (sp) =>
        (legacyMeProfile.savedId && sp.id === legacyMeProfile.savedId) ||
        sp.name.trim().toLowerCase() === lowerName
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
  const canonicalLower = canonicalMe?.name.trim().toLowerCase() ?? null;
  const deduped: SavedPlayer[] = [];

  for (const sp of list) {
    if (canonicalId && sp.id === canonicalId) {
      deduped.push({ ...sp, isMe: true });
      continue;
    }
    if (canonicalLower && sp.name.trim().toLowerCase() === canonicalLower) {
      changed = true;
      continue;
    }
    if (sp.isMe) {
      changed = true;
    }
    deduped.push({ ...sp, isMe: false });
  }

  deduped.sort((a, b) => {
    if (a.isMe && !b.isMe) return -1;
    if (!a.isMe && b.isMe) return 1;
    return b.updatedAt - a.updatedAt;
  });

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
    savedPlayers: deduped,
    meProfile: derivedMeProfile,
    changed,
  };
}

function sanitizeHighlightedStatsList(raw: unknown): CareerStatKey[] {
  if (!Array.isArray(raw)) return [...DEFAULT_HIGHLIGHTED_STATS];
  const deduped: CareerStatKey[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      VALID_CAREER_STAT_KEYS.has(item as CareerStatKey) &&
      !deduped.includes(item as CareerStatKey)
    ) {
      deduped.push(item as CareerStatKey);
    }
    if (deduped.length >= 3) break;
  }
  return deduped;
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

export function parseCourtLabels(input: string, count: number): string[] {
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from({ length: count }, (_, idx) => parts[idx] || String(idx + 1));
}

export function parseOptionalDupr(raw: string): number | undefined {
  const parsed = parseFloat(raw);
  if (!isNaN(parsed) && parsed >= 2.0 && parsed <= 8.0) {
    return Number(parsed.toFixed(2));
  }
  return undefined;
}

function sanitizeOptionalDuprNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && !isNaN(raw) && raw >= 2.0 && raw <= 8.0) {
    return Number(raw.toFixed(2));
  }
  return undefined;
}

function sanitizeSessionSettingsRecord(raw: unknown): SessionSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const courts =
    typeof s.courts === 'number' && s.courts >= 1 && s.courts <= 16
      ? Math.round(s.courts)
      : 2;
  const partnerFormat = s.partnerFormat === 'fixed' ? 'fixed' : 'rotating';
  const validModes = new Set([
    'balanced_dupr',
    'tiered_dupr',
    'social_mix',
    'king_of_the_court',
  ]);
  const mode =
    typeof s.mode === 'string' && validModes.has(s.mode)
      ? (s.mode as SessionSettings['mode'])
      : 'social_mix';
  const validScoring = new Set([
    '11_win2',
    '11_cap',
    '15_win2',
    '15_cap',
    '21_win2',
  ]);
  const scoring =
    typeof s.scoring === 'string' && validScoring.has(s.scoring)
      ? (s.scoring as SessionSettings['scoring'])
      : '11_win2';
  const validRoundModes = new Set([
    'endless',
    'fixed_count',
    'all_combinations',
  ]);
  const roundMode =
    typeof s.roundMode === 'string' && validRoundModes.has(s.roundMode)
      ? (s.roundMode as SessionSettings['roundMode'])
      : 'endless';
  const targetRounds =
    typeof s.targetRounds === 'number' &&
    s.targetRounds >= 1 &&
    s.targetRounds <= 50
      ? Math.round(s.targetRounds)
      : 6;

  return {
    courts,
    courtLabels: Array.isArray(s.courtLabels)
      ? s.courtLabels.filter((lbl): lbl is string => typeof lbl === 'string')
      : undefined,
    partnerFormat,
    mode,
    scoring,
    roundMode,
    targetRounds,
    crowdScoring: Boolean(s.crowdScoring),
    unratedFallbackDupr: sanitizeOptionalDuprNumber(s.unratedFallbackDupr),
  };
}

export function buildBackupPayload(
  overrides?: Partial<TandemBackupPayload['data']>
): TandemBackupPayload {
  const { draftSetup: _draftSetup, ...persistedProfileData } =
    getTandemStore().data;

  const mergedData: TandemBackupPayload['data'] = {
    ...persistedProfileData,
    ...overrides,
  };

  const normalized = normalizeSavedRosterWithMe(
    mergedData.savedPlayers,
    mergedData.meProfile ?? null
  );

  return {
    app: 'tandem',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      ...mergedData,
      meProfile: normalized.meProfile,
      savedPlayers: normalized.savedPlayers,
    },
  };
}

export function parseAndValidateBackupJson(rawText: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON file. Please select a valid Tandem backup file.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'Unrecognized file structure.',
    };
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== 'tandem' || !record.data || typeof record.data !== 'object') {
    return {
      ok: false,
      error: 'This file is not a valid Tandem backup export.',
    };
  }

  const rawData = record.data as Record<string, unknown>;

  // Sanitize savedPlayers
  const rawSavedPlayers: SavedPlayer[] = [];
  if (Array.isArray(rawData.savedPlayers)) {
    rawData.savedPlayers.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const p = item as Record<string, unknown>;
      const cleanName = typeof p.name === 'string' ? p.name.trim() : '';
      if (!cleanName) return;
      rawSavedPlayers.push({
        id:
          typeof p.id === 'string' && p.id.trim()
            ? p.id.trim()
            : `sp_imp_${Date.now()}_${idx}`,
        name: cleanName,
        dupr: sanitizeOptionalDuprNumber(p.dupr),
        isMe: Boolean(p.isMe),
        updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : Date.now(),
      });
    });
  }

  // Sanitize savedPairs
  const savedPairs: SavedPair[] = [];
  if (Array.isArray(rawData.savedPairs)) {
    rawData.savedPairs.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const pair = item as Record<string, unknown>;
      const cleanP1 = typeof pair.p1Name === 'string' ? pair.p1Name.trim() : '';
      const cleanP2 = typeof pair.p2Name === 'string' ? pair.p2Name.trim() : '';
      if (!cleanP1 || !cleanP2) return;
      if (
        savedPairs.some((existing) =>
          isSamePairNames(existing.p1Name, existing.p2Name, cleanP1, cleanP2)
        )
      ) {
        return;
      }
      savedPairs.push({
        id:
          typeof pair.id === 'string' && pair.id.trim()
            ? pair.id.trim()
            : `pair_imp_${Date.now()}_${idx}`,
        p1Name: cleanP1,
        p2Name: cleanP2,
        p1SavedId:
          typeof pair.p1SavedId === 'string' && pair.p1SavedId.trim()
            ? pair.p1SavedId.trim()
            : undefined,
        p2SavedId:
          typeof pair.p2SavedId === 'string' && pair.p2SavedId.trim()
            ? pair.p2SavedId.trim()
            : undefined,
        dupr: sanitizeOptionalDuprNumber(pair.dupr),
        updatedAt:
          typeof pair.updatedAt === 'number' ? pair.updatedAt : Date.now(),
      });
    });
  }

  // Sanitize savedTemplates
  const savedTemplates: SavedMatchTemplate[] = [];
  if (Array.isArray(rawData.savedTemplates)) {
    rawData.savedTemplates.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const tpl = item as Record<string, unknown>;
      const cleanName = typeof tpl.name === 'string' ? tpl.name.trim() : '';
      const parsedSettings = sanitizeSessionSettingsRecord(tpl.settings);
      if (!cleanName || !parsedSettings) return;

      const rawTplPlayers: Player[] = [];
      if (Array.isArray(tpl.players)) {
        tpl.players.forEach((pItem, pIdx) => {
          if (!pItem || typeof pItem !== 'object') return;
          const p = pItem as Record<string, unknown>;
          const pName = typeof p.name === 'string' ? p.name.trim() : '';
          if (!pName) return;
          rawTplPlayers.push({
            id:
              typeof p.id === 'string' && p.id.trim()
                ? p.id.trim()
                : `tpl_p_${idx}_${pIdx}`,
            name: pName,
            dupr: sanitizeOptionalDuprNumber(p.dupr),
            active: true,
            teamId:
              typeof p.teamId === 'string' && p.teamId.trim()
                ? p.teamId.trim()
                : undefined,
            savedId:
              typeof p.savedId === 'string' && p.savedId.trim()
                ? p.savedId.trim()
                : undefined,
          });
        });
      }

      const sanitizedPlayers =
        rawTplPlayers.length > 0
          ? sanitizePlayersForTemplate(
              rawTplPlayers,
              parsedSettings.partnerFormat
            )
          : undefined;

      savedTemplates.push({
        id:
          typeof tpl.id === 'string' && tpl.id.trim()
            ? tpl.id.trim()
            : `tpl_imp_${Date.now()}_${idx}`,
        name: cleanName,
        title:
          typeof tpl.title === 'string' && tpl.title.trim()
            ? tpl.title.trim()
            : cleanName,
        settings: cloneSettingsForTemplate(parsedSettings),
        players:
          sanitizedPlayers && sanitizedPlayers.length > 0
            ? sanitizedPlayers
            : undefined,
        createdAt:
          typeof tpl.createdAt === 'number' ? tpl.createdAt : Date.now(),
        updatedAt:
          typeof tpl.updatedAt === 'number' ? tpl.updatedAt : Date.now(),
      });
    });
  }

  // Sanitize meProfile
  let rawMeProfile: MeProfile | null = null;
  if (rawData.meProfile && typeof rawData.meProfile === 'object') {
    const mp = rawData.meProfile as Record<string, unknown>;
    const cleanName = typeof mp.name === 'string' ? mp.name.trim() : '';
    if (cleanName) {
      rawMeProfile = {
        name: cleanName,
        dupr: sanitizeOptionalDuprNumber(mp.dupr),
        savedId:
          typeof mp.savedId === 'string' && mp.savedId.trim()
            ? mp.savedId.trim()
            : undefined,
      };
    }
  }

  const normalized = normalizeSavedRosterWithMe(rawSavedPlayers, rawMeProfile);

  // Sanitize mySummaries
  const mySummaries: Record<string, SessionPersonalSummary> = {};
  if (rawData.mySummaries && typeof rawData.mySummaries === 'object') {
    for (const [key, val] of Object.entries(
      rawData.mySummaries as Record<string, unknown>
    )) {
      if (!val || typeof val !== 'object') continue;
      const s = val as Record<string, unknown>;
      const code =
        typeof s.code === 'string' && s.code.trim() ? s.code.trim() : key;
      const title =
        typeof s.title === 'string' && s.title.trim()
          ? s.title.trim()
          : 'Round Robin';
      const playerId =
        typeof s.playerId === 'string' && s.playerId.trim()
          ? s.playerId.trim()
          : '';
      if (!code || !playerId) continue;

      const wins = typeof s.wins === 'number' && s.wins >= 0 ? s.wins : 0;
      const losses =
        typeof s.losses === 'number' && s.losses >= 0 ? s.losses : 0;
      const pointsFor =
        typeof s.pointsFor === 'number' && s.pointsFor >= 0 ? s.pointsFor : 0;
      const pointsAgainst =
        typeof s.pointsAgainst === 'number' && s.pointsAgainst >= 0
          ? s.pointsAgainst
          : 0;

      mySummaries[code] = {
        code,
        title,
        playerId,
        wins,
        losses,
        pointsFor,
        pointsAgainst,
        clutchWins:
          typeof s.clutchWins === 'number' ? s.clutchWins : undefined,
        clutchGames:
          typeof s.clutchGames === 'number' ? s.clutchGames : undefined,
        matchResults: Array.isArray(s.matchResults)
          ? s.matchResults.filter((r): r is boolean => typeof r === 'boolean')
          : undefined,
        finalRank: typeof s.finalRank === 'number' ? s.finalRank : undefined,
        sessionCreatedAt:
          typeof s.sessionCreatedAt === 'number'
            ? s.sessionCreatedAt
            : undefined,
        updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
      };
    }
  }

  // Sanitize highlightedStats
  const highlightedStats =
    rawData.highlightedStats !== undefined
      ? sanitizeHighlightedStatsList(rawData.highlightedStats)
      : [...DEFAULT_HIGHLIGHTED_STATS];

  // Sanitize recentSessions
  const recentSessions: RecentSession[] = [];
  if (Array.isArray(rawData.recentSessions)) {
    for (const item of rawData.recentSessions) {
      if (!item || typeof item !== 'object') continue;
      const rs = item as Record<string, unknown>;
      const code = typeof rs.code === 'string' ? rs.code.trim() : '';
      const title = typeof rs.title === 'string' ? rs.title.trim() : '';
      if (!code || !title) continue;
      recentSessions.push({
        code,
        title,
        isHost: Boolean(rs.isHost),
        timestamp: typeof rs.timestamp === 'number' ? rs.timestamp : Date.now(),
        settings:
          rs.settings && typeof rs.settings === 'object'
            ? (rs.settings as SessionSettings)
            : undefined,
        players: Array.isArray(rs.players)
          ? (rs.players as Player[])
          : undefined,
      });
      if (recentSessions.length >= 4) break;
    }
  }

  const payload: TandemBackupPayload = {
    app: 'tandem',
    version: 1,
    exportedAt:
      typeof record.exportedAt === 'string'
        ? record.exportedAt
        : new Date().toISOString(),
    data: {
      meProfile: normalized.meProfile,
      savedPlayers: normalized.savedPlayers,
      savedPairs,
      savedTemplates,
      mySummaries,
      highlightedStats,
      recentSessions,
    },
  };

  const canonicalMe = normalized.savedPlayers.find((sp) => sp.isMe);
  const regularsCount = normalized.savedPlayers.filter((sp) => !sp.isMe).length;

  return {
    ok: true,
    payload,
    summary: {
      exportedAt:
        typeof record.exportedAt === 'string' ? record.exportedAt : null,
      meName: canonicalMe?.name ?? null,
      savedPlayersCount: regularsCount,
      savedPairsCount: savedPairs.length,
      savedTemplatesCount: savedTemplates.length,
      trackedSessionsCount: Object.keys(mySummaries).length,
      recentSessionsCount: recentSessions.length,
    },
  };
}

export function applyBackupImport(
  payload: TandemBackupPayload,
  mode: 'replace' | 'merge',
  current: {
    meProfile: MeProfile | null;
    savedPlayers: SavedPlayer[];
    savedPairs: SavedPair[];
    savedTemplates: SavedMatchTemplate[];
    mySummaries: Record<string, SessionPersonalSummary>;
    highlightedStats: CareerStatKey[];
    recentSessions: RecentSession[];
  }
): Required<TandemBackupPayload['data']> {
  const incomingPairs = payload.data.savedPairs ?? [];
  const incomingTemplates = payload.data.savedTemplates ?? [];

  if (mode === 'replace') {
    const normalized = normalizeSavedRosterWithMe(
      payload.data.savedPlayers,
      payload.data.meProfile
    );
    const nextPairs = incomingPairs;
    const nextTemplates = incomingTemplates;
    const nextSummaries = payload.data.mySummaries;
    const nextHighlights = payload.data.highlightedStats;
    const nextRecent = payload.data.recentSessions.slice(0, 4);

    updateTandemStore({
      meProfile: normalized.meProfile,
      savedPlayers: normalized.savedPlayers,
      savedPairs: nextPairs,
      savedTemplates: nextTemplates,
      mySummaries: nextSummaries,
      highlightedStats: nextHighlights,
      recentSessions: nextRecent,
    });

    return {
      meProfile: normalized.meProfile,
      savedPlayers: normalized.savedPlayers,
      savedPairs: nextPairs,
      savedTemplates: nextTemplates,
      mySummaries: nextSummaries,
      highlightedStats: nextHighlights,
      recentSessions: nextRecent,
    };
  }

  // Merge mode
  const currentNormalized = normalizeSavedRosterWithMe(
    current.savedPlayers,
    current.meProfile
  );
  const incomingNormalized = normalizeSavedRosterWithMe(
    payload.data.savedPlayers,
    payload.data.meProfile
  );

  const canonicalMeSource =
    currentNormalized.savedPlayers.find((sp) => sp.isMe) ??
    incomingNormalized.savedPlayers.find((sp) => sp.isMe) ??
    null;

  const mergedPlayersMap = new Map<string, SavedPlayer>();
  for (const existing of currentNormalized.savedPlayers) {
    mergedPlayersMap.set(existing.name.trim().toLowerCase(), {
      ...existing,
      isMe: canonicalMeSource ? existing.id === canonicalMeSource.id : false,
    });
  }
  for (const incoming of incomingNormalized.savedPlayers) {
    const key = incoming.name.trim().toLowerCase();
    const prev = mergedPlayersMap.get(key);
    const isCanonicalMe =
      canonicalMeSource !== null &&
      (incoming.id === canonicalMeSource.id ||
        key === canonicalMeSource.name.trim().toLowerCase());

    if (!prev) {
      mergedPlayersMap.set(key, {
        ...incoming,
        isMe: isCanonicalMe,
      });
    } else {
      mergedPlayersMap.set(key, {
        ...prev,
        dupr: prev.dupr ?? incoming.dupr,
        isMe: prev.isMe || isCanonicalMe,
        updatedAt: Math.max(prev.updatedAt, incoming.updatedAt),
      });
    }
  }

  const finalNormalized = normalizeSavedRosterWithMe(
    Array.from(mergedPlayersMap.values()),
    canonicalMeSource
      ? {
          name: canonicalMeSource.name,
          dupr: canonicalMeSource.dupr,
          savedId: canonicalMeSource.id,
        }
      : null
  );

  const mergedPairs: SavedPair[] = [...current.savedPairs];
  for (const incomingPair of incomingPairs) {
    const existingIdx = mergedPairs.findIndex((p) =>
      isSamePairNames(
        p.p1Name,
        p.p2Name,
        incomingPair.p1Name,
        incomingPair.p2Name
      )
    );
    if (existingIdx === -1) {
      mergedPairs.push(incomingPair);
    } else {
      const prev = mergedPairs[existingIdx];
      mergedPairs[existingIdx] = {
        ...prev,
        p1SavedId: prev.p1SavedId ?? incomingPair.p1SavedId,
        p2SavedId: prev.p2SavedId ?? incomingPair.p2SavedId,
        dupr: prev.dupr ?? incomingPair.dupr,
        updatedAt: Math.max(prev.updatedAt, incomingPair.updatedAt),
      };
    }
  }
  const nextPairs = mergedPairs.sort((a, b) => b.updatedAt - a.updatedAt);

  const mergedTemplatesMap = new Map<string, SavedMatchTemplate>();
  for (const existingTpl of current.savedTemplates) {
    mergedTemplatesMap.set(existingTpl.name.trim().toLowerCase(), existingTpl);
  }
  for (const incomingTpl of incomingTemplates) {
    const key = incomingTpl.name.trim().toLowerCase();
    const prev = mergedTemplatesMap.get(key);
    if (!prev || incomingTpl.updatedAt > prev.updatedAt) {
      mergedTemplatesMap.set(key, incomingTpl);
    }
  }
  const nextTemplates = Array.from(mergedTemplatesMap.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );

  const nextSummaries: Record<string, SessionPersonalSummary> = {
    ...current.mySummaries,
  };
  for (const [code, incomingSummary] of Object.entries(
    payload.data.mySummaries
  )) {
    const prev = nextSummaries[code];
    if (!prev || incomingSummary.updatedAt > prev.updatedAt) {
      nextSummaries[code] = incomingSummary;
    }
  }

  const recentMap = new Map<string, RecentSession>();
  for (const item of [...current.recentSessions, ...payload.data.recentSessions]) {
    const prev = recentMap.get(item.code);
    if (!prev || item.timestamp > prev.timestamp) {
      recentMap.set(item.code, {
        ...prev,
        ...item,
        settings: item.settings ?? prev?.settings,
        players: item.players ?? prev?.players,
      });
    }
  }
  const nextRecent = Array.from(recentMap.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 4);

  const nextHighlights =
    current.highlightedStats.length > 0
      ? current.highlightedStats
      : payload.data.highlightedStats;

  updateTandemStore({
    meProfile: finalNormalized.meProfile,
    savedPlayers: finalNormalized.savedPlayers,
    savedPairs: nextPairs,
    savedTemplates: nextTemplates,
    mySummaries: nextSummaries,
    highlightedStats: nextHighlights,
    recentSessions: nextRecent,
  });

  return {
    meProfile: finalNormalized.meProfile,
    savedPlayers: finalNormalized.savedPlayers,
    savedPairs: nextPairs,
    savedTemplates: nextTemplates,
    mySummaries: nextSummaries,
    highlightedStats: nextHighlights,
    recentSessions: nextRecent,
  };
}