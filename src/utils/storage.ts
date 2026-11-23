import { Player, SavedPlayer, SessionSettings } from '../types';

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

const SAVED_PLAYERS_KEY = 'tandem_saved_players';
const MY_STATS_KEY = 'tandem_my_stats';
const RECENT_SESSIONS_KEY = 'tandem_recent_sessions';
const DRAFT_SETUP_KEY = 'tandem_draft_setup';
const ME_PROFILE_KEY = 'tandem_me_profile';
const HIGHLIGHTED_STATS_KEY = 'tandem_highlighted_stats';

export function getSavedHighlightedStats(): CareerStatKey[] {
  try {
    const raw = localStorage.getItem(HIGHLIGHTED_STATS_KEY);
    if (raw === null) return [...DEFAULT_HIGHLIGHTED_STATS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_HIGHLIGHTED_STATS];
    const deduped: CareerStatKey[] = [];
    for (const item of parsed) {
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

export function saveRecentSession(entry: RecentSession) {
  try {
    const existing = getRecentSessions().filter((item) => item.code !== entry.code);
    const updated = [entry, ...existing].slice(0, 4);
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

export function getMySessionSummaries(): Record<string, SessionPersonalSummary> {
  try {
    const raw = localStorage.getItem(MY_STATS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function persistMySessionSummaries(next: Record<string, SessionPersonalSummary>) {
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