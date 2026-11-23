import { Player, SavedPair, SavedPlayer, SessionSettings } from '../types';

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

export interface TandemBackupPayload {
  app: 'tandem';
  version: 1;
  exportedAt: string;
  data: {
    meProfile: MeProfile | null;
    savedPlayers: SavedPlayer[];
    savedPairs?: SavedPair[];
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

const SAVED_PLAYERS_KEY = 'tandem_saved_players';
const SAVED_PAIRS_KEY = 'tandem_saved_pairs';
const MY_STATS_KEY = 'tandem_my_stats';
const RECENT_SESSIONS_KEY = 'tandem_recent_sessions';
const DRAFT_SETUP_KEY = 'tandem_draft_setup';
const ME_PROFILE_KEY = 'tandem_me_profile';
const HIGHLIGHTED_STATS_KEY = 'tandem_highlighted_stats';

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
  try {
    const raw = localStorage.getItem(HIGHLIGHTED_STATS_KEY);
    if (raw === null) return [...DEFAULT_HIGHLIGHTED_STATS];
    return sanitizeHighlightedStatsList(JSON.parse(raw));
  } catch {
    return [...DEFAULT_HIGHLIGHTED_STATS];
  }
}

export function persistHighlightedStats(keys: CareerStatKey[]) {
  try {
    localStorage.setItem(HIGHLIGHTED_STATS_KEY, JSON.stringify(keys.slice(0, 3)));
  } catch {
    // Ignore storage errors
  }
}

export function getSavedMeProfile(): MeProfile | null {
  try {
    const raw = localStorage.getItem(ME_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function persistMeProfile(profile: MeProfile | null) {
  try {
    if (!profile) {
      localStorage.removeItem(ME_PROFILE_KEY);
    } else {
      localStorage.setItem(ME_PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSavedDraftSetup(): DraftSetupSnapshot | null {
  try {
    const raw = localStorage.getItem(DRAFT_SETUP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function persistDraftSetup(snapshot: DraftSetupSnapshot | null) {
  try {
    if (!snapshot) {
      localStorage.removeItem(DRAFT_SETUP_KEY);
    } else {
      localStorage.setItem(DRAFT_SETUP_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getRecentSessions(): RecentSession[] {
  try {
    const raw = localStorage.getItem(RECENT_SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function persistRecentSessions(list: RecentSession[]) {
  try {
    localStorage.setItem(RECENT_SESSIONS_KEY, JSON.stringify(list.slice(0, 4)));
  } catch {
    // Ignore storage errors
  }
}

export function saveRecentSession(entry: RecentSession) {
  try {
    const all = getRecentSessions();
    const prev = all.find((item) => item.code === entry.code);
    const merged: RecentSession = {
      ...prev,
      ...entry,
      settings: entry.settings ?? prev?.settings,
      players: entry.players ?? prev?.players,
    };
    const existing = all.filter((item) => item.code !== entry.code);
    const updated = [merged, ...existing].slice(0, 4);
    localStorage.setItem(RECENT_SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function removeRecentSessionFromStorage(code: string): RecentSession[] {
  try {
    const updated = getRecentSessions().filter((item) => item.code !== code);
    localStorage.setItem(RECENT_SESSIONS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export function getSavedPlayers(): SavedPlayer[] {
  try {
    const raw = localStorage.getItem(SAVED_PLAYERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function persistSavedPlayers(list: SavedPlayer[]) {
  try {
    localStorage.setItem(SAVED_PLAYERS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

export function getSavedPairs(): SavedPair[] {
  try {
    const raw = localStorage.getItem(SAVED_PAIRS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function persistSavedPairs(list: SavedPair[]) {
  try {
    localStorage.setItem(SAVED_PAIRS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

export function getMySessionSummaries(): Record<string, SessionPersonalSummary> {
  try {
    const raw = localStorage.getItem(MY_STATS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function persistMySessionSummaries(
  next: Record<string, SessionPersonalSummary>
) {
  try {
    localStorage.setItem(MY_STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function saveMySessionSummary(summary: SessionPersonalSummary) {
  const current = getMySessionSummaries();
  current[summary.code] = summary;
  persistMySessionSummaries(current);
}

export function clearAllMySessionSummaries() {
  try {
    localStorage.removeItem(MY_STATS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function removeMySessionSummary(code: string) {
  const current = getMySessionSummaries();
  delete current[code];
  persistMySessionSummaries(current);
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

export function buildBackupPayload(
  overrides?: Partial<TandemBackupPayload['data']>
): TandemBackupPayload {
  return {
    app: 'tandem',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      meProfile:
        overrides && 'meProfile' in overrides
          ? overrides.meProfile ?? null
          : getSavedMeProfile(),
      savedPlayers: overrides?.savedPlayers ?? getSavedPlayers(),
      savedPairs: overrides?.savedPairs ?? getSavedPairs(),
      mySummaries: overrides?.mySummaries ?? getMySessionSummaries(),
      highlightedStats:
        overrides?.highlightedStats ?? getSavedHighlightedStats(),
      recentSessions: overrides?.recentSessions ?? getRecentSessions(),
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
  const savedPlayers: SavedPlayer[] = [];
  if (Array.isArray(rawData.savedPlayers)) {
    rawData.savedPlayers.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const p = item as Record<string, unknown>;
      const cleanName = typeof p.name === 'string' ? p.name.trim() : '';
      if (!cleanName) return;
      savedPlayers.push({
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
        dupr: sanitizeOptionalDuprNumber(pair.dupr),
        updatedAt:
          typeof pair.updatedAt === 'number' ? pair.updatedAt : Date.now(),
      });
    });
  }

  // Sanitize meProfile
  let meProfile: MeProfile | null = null;
  if (rawData.meProfile && typeof rawData.meProfile === 'object') {
    const mp = rawData.meProfile as Record<string, unknown>;
    const cleanName = typeof mp.name === 'string' ? mp.name.trim() : '';
    if (cleanName) {
      meProfile = {
        name: cleanName,
        dupr: sanitizeOptionalDuprNumber(mp.dupr),
        savedId:
          typeof mp.savedId === 'string' && mp.savedId.trim()
            ? mp.savedId.trim()
            : undefined,
      };
    }
  }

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
      meProfile,
      savedPlayers,
      savedPairs,
      mySummaries,
      highlightedStats,
      recentSessions,
    },
  };

  const meName =
    meProfile?.name ?? savedPlayers.find((sp) => sp.isMe)?.name ?? null;
  const nonMeRegularsCount = savedPlayers.filter(
    (sp) =>
      !sp.isMe &&
      (!meName || sp.name.trim().toLowerCase() !== meName.trim().toLowerCase())
  ).length;

  return {
    ok: true,
    payload,
    summary: {
      exportedAt:
        typeof record.exportedAt === 'string' ? record.exportedAt : null,
      meName,
      savedPlayersCount: nonMeRegularsCount,
      savedPairsCount: savedPairs.length,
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
    mySummaries: Record<string, SessionPersonalSummary>;
    highlightedStats: CareerStatKey[];
    recentSessions: RecentSession[];
  }
): Required<TandemBackupPayload['data']> {
  const incomingPairs = payload.data.savedPairs ?? [];

  if (mode === 'replace') {
    const nextMe = payload.data.meProfile;
    const nextSaved = payload.data.savedPlayers;
    const nextPairs = incomingPairs;
    const nextSummaries = payload.data.mySummaries;
    const nextHighlights = payload.data.highlightedStats;
    const nextRecent = payload.data.recentSessions.slice(0, 4);

    persistMeProfile(nextMe);
    persistSavedPlayers(nextSaved);
    persistSavedPairs(nextPairs);
    persistMySessionSummaries(nextSummaries);
    persistHighlightedStats(nextHighlights);
    persistRecentSessions(nextRecent);

    return {
      meProfile: nextMe,
      savedPlayers: nextSaved,
      savedPairs: nextPairs,
      mySummaries: nextSummaries,
      highlightedStats: nextHighlights,
      recentSessions: nextRecent,
    };
  }

  // Merge mode: preserve existing local data and layer incoming records cleanly
  const nextMe = current.meProfile ?? payload.data.meProfile;
  const activeMeLower = nextMe?.name.trim().toLowerCase() ?? null;

  const mergedPlayersMap = new Map<string, SavedPlayer>();
  for (const existing of current.savedPlayers) {
    mergedPlayersMap.set(existing.name.trim().toLowerCase(), existing);
  }
  for (const incoming of payload.data.savedPlayers) {
    const key = incoming.name.trim().toLowerCase();
    const prev = mergedPlayersMap.get(key);
    const shouldBeMe = activeMeLower !== null && key === activeMeLower;
    if (!prev) {
      mergedPlayersMap.set(key, {
        ...incoming,
        isMe: shouldBeMe,
      });
    } else {
      mergedPlayersMap.set(key, {
        ...prev,
        dupr: prev.dupr ?? incoming.dupr,
        isMe: prev.isMe || shouldBeMe,
        updatedAt: Math.max(prev.updatedAt, incoming.updatedAt),
      });
    }
  }

  const nextSaved = Array.from(mergedPlayersMap.values()).sort((a, b) => {
    if (a.isMe && !b.isMe) return -1;
    if (!a.isMe && b.isMe) return 1;
    return b.updatedAt - a.updatedAt;
  });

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
        dupr: prev.dupr ?? incomingPair.dupr,
        updatedAt: Math.max(prev.updatedAt, incomingPair.updatedAt),
      };
    }
  }
  const nextPairs = mergedPairs.sort((a, b) => b.updatedAt - a.updatedAt);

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

  persistMeProfile(nextMe);
  persistSavedPlayers(nextSaved);
  persistSavedPairs(nextPairs);
  persistMySessionSummaries(nextSummaries);
  persistHighlightedStats(nextHighlights);
  persistRecentSessions(nextRecent);

  return {
    meProfile: nextMe,
    savedPlayers: nextSaved,
    savedPairs: nextPairs,
    mySummaries: nextSummaries,
    highlightedStats: nextHighlights,
    recentSessions: nextRecent,
  };
}