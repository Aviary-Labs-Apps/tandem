import { FixedTeam, Player } from '../types';

export function createFixedTeamId(seed?: string): string {
  const suffix = Math.random().toString(36).slice(2, 6);
  return seed ? `team_${Date.now()}_${seed}_${suffix}` : `team_${Date.now()}_${suffix}`;
}

export function createFixedTeamPlayers(params: {
  p1Name: string;
  p2Name: string;
  dupr?: number;
  p1SavedId?: string;
  p2SavedId?: string;
  p1Id?: string;
  p2Id?: string;
  teamId?: string;
  active?: boolean;
}): [Player, Player] {
  const teamId = params.teamId ?? createFixedTeamId();
  const active = params.active ?? true;
  const p1Id =
    params.p1Id ?? `p_${Date.now()}_a_${Math.random().toString(36).slice(2, 5)}`;
  const p2Id =
    params.p2Id ?? `p_${Date.now()}_b_${Math.random().toString(36).slice(2, 5)}`;

  return [
    {
      id: p1Id,
      name: params.p1Name.trim(),
      dupr: params.dupr,
      active,
      teamId,
      savedId: params.p1SavedId,
    },
    {
      id: p2Id,
      name: params.p2Name.trim(),
      dupr: params.dupr,
      active,
      teamId,
      savedId: params.p2SavedId,
    },
  ];
}

/**
 * Groups a flat Player[] roster into canonical FixedTeam pairs keyed by `teamId`.
 * Preserves insertion order and falls back safely for any legacy `teamId`-less entries.
 */
export function groupPlayersIntoFixedTeams(players: Player[]): FixedTeam[] {
  const teams: FixedTeam[] = [];
  const buckets = new Map<string, Player[]>();
  const orderedTeamIds: string[] = [];
  const legacyUnassigned: Player[] = [];

  for (const player of players) {
    if (player.teamId) {
      let bucket = buckets.get(player.teamId);
      if (!bucket) {
        bucket = [];
        buckets.set(player.teamId, bucket);
        orderedTeamIds.push(player.teamId);
      }
      bucket.push(player);
    } else {
      legacyUnassigned.push(player);
    }
  }

  for (const teamId of orderedTeamIds) {
    const members = buckets.get(teamId)!;
    for (let i = 0; i + 1 < members.length; i += 2) {
      const p1 = members[i];
      const p2 = members[i + 1];
      teams.push({
        teamId,
        p1,
        p2,
        active: p1.active && p2.active,
        dupr: p1.dupr ?? p2.dupr,
      });
    }
  }

  for (let i = 0; i + 1 < legacyUnassigned.length; i += 2) {
    const p1 = legacyUnassigned[i];
    const p2 = legacyUnassigned[i + 1];
    teams.push({
      teamId: `legacy_${p1.id}_${p2.id}`,
      p1,
      p2,
      active: p1.active && p2.active,
      dupr: p1.dupr ?? p2.dupr,
    });
  }

  return teams;
}

export function findFixedTeamById(
  players: Player[],
  teamId: string
): FixedTeam | undefined {
  return groupPlayersIntoFixedTeams(players).find((t) => t.teamId === teamId);
}

export function findFixedTeamByPlayerId(
  players: Player[],
  playerId: string
): FixedTeam | undefined {
  return groupPlayersIntoFixedTeams(players).find(
    (t) => t.p1.id === playerId || t.p2.id === playerId
  );
}

export function updateFixedTeamPlayers(
  players: Player[],
  teamId: string,
  updates: { p1Name: string; p2Name: string; dupr?: number }
): Player[] {
  const targetTeam = findFixedTeamById(players, teamId);
  if (!targetTeam) return players;

  return players.map((p) => {
    if (p.id === targetTeam.p1.id) {
      return { ...p, name: updates.p1Name, dupr: updates.dupr };
    }
    if (p.id === targetTeam.p2.id) {
      return { ...p, name: updates.p2Name, dupr: updates.dupr };
    }
    return p;
  });
}

export function removeFixedTeamPlayers(
  players: Player[],
  teamId: string
): Player[] {
  const targetTeam = findFixedTeamById(players, teamId);
  if (!targetTeam) {
    return players.filter((p) => p.teamId !== teamId);
  }
  const removeIds = new Set([targetTeam.p1.id, targetTeam.p2.id]);
  return players.filter((p) => !removeIds.has(p.id));
}

export function toggleFixedTeamActive(
  players: Player[],
  teamId: string,
  nextActive?: boolean
): Player[] {
  const targetTeam = findFixedTeamById(players, teamId);
  if (!targetTeam) return players;

  const resolvedActive =
    nextActive !== undefined ? nextActive : !targetTeam.active;
  const targetIds = new Set([targetTeam.p1.id, targetTeam.p2.id]);

  return players.map((p) =>
    targetIds.has(p.id) ? { ...p, active: resolvedActive } : p
  );
}