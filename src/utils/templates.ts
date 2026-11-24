import {
  MatchmakingMode,
  Player,
  RoundGenerationMode,
  SavedMatchTemplate,
  SavedPlayer,
  ScoringFormat,
  SessionSettings,
} from '../types';
import { groupPlayersIntoFixedTeams } from './teams';

export function cloneSettingsForTemplate(
  settings: SessionSettings
): SessionSettings {
  return {
    ...settings,
    courtLabels: settings.courtLabels ? [...settings.courtLabels] : undefined,
  };
}

export function sanitizePlayersForTemplate(
  players: Player[],
  partnerFormat: SessionSettings['partnerFormat']
): Player[] {
  if (players.length === 0) return [];

  if (partnerFormat === 'fixed') {
    const teams = groupPlayersIntoFixedTeams(players);
    const sanitized: Player[] = [];
    teams.forEach((team, idx) => {
      const teamId = `tpl_team_${idx}`;
      sanitized.push(
        {
          id: `tpl_p_${idx}_a`,
          name: team.p1.name.trim(),
          dupr: team.p1.dupr,
          active: true,
          teamId,
          savedId: team.p1.savedId,
        },
        {
          id: `tpl_p_${idx}_b`,
          name: team.p2.name.trim(),
          dupr: team.p2.dupr,
          active: true,
          teamId,
          savedId: team.p2.savedId,
        }
      );
    });
    return sanitized;
  }

  return players.map((p, idx) => ({
    id: `tpl_p_${idx}`,
    name: p.name.trim(),
    dupr: p.dupr,
    active: true,
    savedId: p.savedId,
  }));
}

export function instantiateTemplatePlayers(
  templatePlayers: Player[],
  partnerFormat: SessionSettings['partnerFormat'],
  savedPlayers: SavedPlayer[],
  canonicalMe: SavedPlayer | null
): { players: Player[]; mePlayerId: string | null } {
  const stamp = Date.now();
  let mePlayerId: string | null = null;

  const resolveSavedLink = (p: Player): SavedPlayer | undefined =>
    savedPlayers.find(
      (sp) =>
        (p.savedId && sp.id === p.savedId) ||
        sp.name.trim().toLowerCase() === p.name.trim().toLowerCase()
    );

  const checkIsMe = (p: Player, linkedSaved?: SavedPlayer): boolean => {
    if (!canonicalMe) return false;
    if (linkedSaved && linkedSaved.id === canonicalMe.id) return true;
    if (p.savedId && p.savedId === canonicalMe.id) return true;
    return (
      p.name.trim().toLowerCase() === canonicalMe.name.trim().toLowerCase()
    );
  };

  if (partnerFormat === 'fixed') {
    const teams = groupPlayersIntoFixedTeams(templatePlayers);
    const instantiated: Player[] = [];

    teams.forEach((team, idx) => {
      const rand = Math.random().toString(36).slice(2, 6);
      const teamId = `team_${stamp}_${idx}_${rand}`;

      [team.p1, team.p2].forEach((member, memberIdx) => {
        const linked = resolveSavedLink(member);
        const newId = `p_${stamp}_${idx}_${memberIdx}_${rand}`;
        if (!mePlayerId && checkIsMe(member, linked)) {
          mePlayerId = newId;
        }
        instantiated.push({
          id: newId,
          name: linked?.name ?? member.name,
          dupr: linked?.dupr ?? member.dupr,
          active: true,
          teamId,
          savedId: linked?.id ?? member.savedId,
        });
      });
    });

    return { players: instantiated, mePlayerId };
  }

  const instantiated = templatePlayers.map((p, idx) => {
    const rand = Math.random().toString(36).slice(2, 6);
    const linked = resolveSavedLink(p);
    const newId = `p_${stamp}_${idx}_${rand}`;
    if (!mePlayerId && checkIsMe(p, linked)) {
      mePlayerId = newId;
    }
    return {
      id: newId,
      name: linked?.name ?? p.name,
      dupr: linked?.dupr ?? p.dupr,
      active: true,
      savedId: linked?.id ?? p.savedId,
    };
  });

  return { players: instantiated, mePlayerId };
}

export function formatMatchmakingShortLabel(
  mode: MatchmakingMode,
  isFixed: boolean
): string {
  switch (mode) {
    case 'balanced_dupr':
      return 'DUPR Balanced';
    case 'tiered_dupr':
      return 'DUPR Grouped';
    case 'king_of_the_court':
      return 'King of the Court';
    case 'social_mix':
    default:
      return isFixed ? 'Standard Round Robin' : 'Social Mix';
  }
}

export function formatScoringShortLabel(scoring: ScoringFormat): string {
  switch (scoring) {
    case '11_win2':
      return 'To 11 (Win by 2)';
    case '11_cap':
      return 'To 11 (Hard Cap)';
    case '15_win2':
      return 'To 15 (Win by 2)';
    case '15_cap':
      return 'To 15 (Hard Cap)';
    case '21_win2':
      return 'To 21 (Win by 2)';
  }
}

export function formatRoundModeShortLabel(
  roundMode: RoundGenerationMode,
  targetRounds: number
): string {
  switch (roundMode) {
    case 'fixed_count':
      return `${targetRounds} ${targetRounds === 1 ? 'Round' : 'Rounds'}`;
    case 'all_combinations':
      return 'Full Round Robin';
    case 'endless':
    default:
      return 'Endless Rounds';
  }
}

export function getTemplateRosterSummary(
  players: Player[] | undefined,
  isFixed: boolean
): {
  hasRoster: boolean;
  countLabel: string;
  previewNames: string;
} {
  const list = players ?? [];
  const hasRoster = list.length > 0;
  if (!hasRoster) {
    return { hasRoster: false, countLabel: '', previewNames: '' };
  }

  if (isFixed) {
    const teamCount = Math.floor(list.length / 2);
    const countLabel = `${teamCount} ${teamCount === 1 ? 'team' : 'teams'}`;
    const pairs: string[] = [];
    for (let i = 0; i + 1 < list.length; i += 2) {
      pairs.push(`${list[i].name} & ${list[i + 1].name}`);
    }
    const shown = pairs.slice(0, 3).join(', ');
    const previewNames =
      pairs.length > 3 ? `${shown} +${pairs.length - 3} more` : shown;
    return { hasRoster: true, countLabel, previewNames };
  }

  const countLabel = `${list.length} ${
    list.length === 1 ? 'player' : 'players'
  }`;
  const shown = list
    .slice(0, 5)
    .map((p) => p.name)
    .join(', ');
  const previewNames =
    list.length > 5 ? `${shown} +${list.length - 5} more` : shown;
  return { hasRoster: true, countLabel, previewNames };
}

export function getTemplateBadgeSummary(template: SavedMatchTemplate): string {
  const isFixed = template.settings.partnerFormat === 'fixed';
  const courtsLabel = `${template.settings.courts} ${
    template.settings.courts === 1 ? 'Court' : 'Courts'
  }`;
  const modeLabel = formatMatchmakingShortLabel(
    template.settings.mode,
    isFixed
  );
  return `${courtsLabel} • ${modeLabel}`;
}