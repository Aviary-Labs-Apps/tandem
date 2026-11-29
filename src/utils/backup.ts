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
  sanitizeOptionalDuprNumber,
  sanitizeSessionSettingsRecord,
} from './parsers';
import {
  isSameName,
  isSamePairNames,
  normalizeSavedRosterWithMe,
} from './players';
import {
  getTandemStore,
  RecentSession,
  SessionPersonalSummary,
  updateTandemStore,
} from './storage';
import {
  cloneSettingsForTemplate,
  sanitizePlayersForTemplate,
} from './templates';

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

/**
 * Serializes local profile, roster, templates, summaries, and recent sessions into a backup payload.
 */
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

/**
 * Validates and sanitizes raw JSON text exported by Tandem.
 */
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

  const highlightedStats =
    rawData.highlightedStats !== undefined
      ? sanitizeHighlightedStatsList(rawData.highlightedStats)
      : [...DEFAULT_HIGHLIGHTED_STATS];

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

/**
 * Applies a validated backup payload either by replacing local data or merging with it.
 */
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
        isSameName(incoming.name, canonicalMeSource.name));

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
