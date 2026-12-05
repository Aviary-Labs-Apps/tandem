import { LeaderboardRow, Player, TournamentSession } from '../types';

export interface PodiumStandingEntry {
  key: string;
  rank: number;
  displayName: string;
  teamNames?: [string, string];
  duprText?: string;
  isMe: boolean;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number;
  pointDiff: number;
  pointsFor: number;
}

export interface PodiumSummaryData {
  entries: PodiumStandingEntry[];
  top3: PodiumStandingEntry[];
  requesterEntry: PodiumStandingEntry | null;
}

/**
 * Collapses session leaderboard rows into individual or fixed-team podium entries,
 * flagging the active "Me" participant and top three finishers.
 */
export function buildPodiumSummary(
  session: TournamentSession,
  leaderboard: LeaderboardRow[],
  playerLookup: Record<string, Player>,
  activeSessionMeId?: string
): PodiumSummaryData {
  const isFixed = session.settings.partnerFormat === 'fixed';
  const entries: PodiumStandingEntry[] = [];

  if (isFixed) {
    const seenTeams = new Set<string>();

    leaderboard.forEach((row) => {
      const player = playerLookup[row.playerId];
      const teamId = player?.teamId;

      if (teamId) {
        if (seenTeams.has(teamId)) return;
        seenTeams.add(teamId);

        const members = session.players.filter((p) => p.teamId === teamId);
        const p1 = members[0] || player;
        const p2 = members[1];
        const memberIds = members.map((m) => m.id);
        const isMe = Boolean(
          activeSessionMeId && memberIds.includes(activeSessionMeId)
        );

        let duprText: string | undefined;
        if (p1?.dupr !== undefined && p2?.dupr !== undefined) {
          duprText =
            Math.abs(p1.dupr - p2.dupr) < 0.005
              ? p1.dupr.toFixed(2)
              : `${((p1.dupr + p2.dupr) / 2).toFixed(2)} avg`;
        } else if (p1?.dupr !== undefined) {
          duprText = p1.dupr.toFixed(2);
        } else if (p2?.dupr !== undefined) {
          duprText = p2.dupr.toFixed(2);
        }

        const displayName = p2 ? `${p1.name} & ${p2.name}` : p1.name;

        entries.push({
          key: teamId,
          rank: entries.length + 1,
          displayName,
          teamNames: p2 ? [p1.name, p2.name] : undefined,
          duprText,
          isMe,
          gamesPlayed: row.gamesPlayed,
          wins: row.wins,
          losses: row.losses,
          winPct: row.winPct,
          pointDiff: row.pointDiff,
          pointsFor: row.pointsFor,
        });
      } else {
        entries.push({
          key: row.playerId,
          rank: entries.length + 1,
          displayName: row.name,
          duprText: row.dupr !== undefined ? row.dupr.toFixed(2) : undefined,
          isMe: Boolean(activeSessionMeId && row.playerId === activeSessionMeId),
          gamesPlayed: row.gamesPlayed,
          wins: row.wins,
          losses: row.losses,
          winPct: row.winPct,
          pointDiff: row.pointDiff,
          pointsFor: row.pointsFor,
        });
      }
    });
  } else {
    leaderboard.forEach((row, idx) => {
      entries.push({
        key: row.playerId,
        rank: idx + 1,
        displayName: row.name,
        duprText: row.dupr !== undefined ? row.dupr.toFixed(2) : undefined,
        isMe: Boolean(activeSessionMeId && row.playerId === activeSessionMeId),
        gamesPlayed: row.gamesPlayed,
        wins: row.wins,
        losses: row.losses,
        winPct: row.winPct,
        pointDiff: row.pointDiff,
        pointsFor: row.pointsFor,
      });
    });
  }

  const top3 = entries.slice(0, 3);
  const requesterEntry = entries.find((e) => e.isMe) ?? null;

  return {
    entries,
    top3,
    requesterEntry,
  };
}
