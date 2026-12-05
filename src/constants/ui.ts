import { MatchmakingMode, ScoringFormat, SessionSettings } from '../types';

export interface ScoringOptionMeta {
  value: ScoringFormat;
  label: string;
}

export const SCORING_OPTIONS: ScoringOptionMeta[] = [
  { value: '11_win2', label: 'Game to 11 (Win by 2)' },
  { value: '11_cap', label: 'Game to 11 (Hard Cap)' },
  { value: '15_win2', label: 'Game to 15 (Win by 2)' },
  { value: '15_cap', label: 'Game to 15 (Hard Cap)' },
  { value: '21_win2', label: 'Game to 21 (Win by 2)' },
];

export interface MatchmakingOptionMeta {
  value: MatchmakingMode;
  label: string;
  description: string;
  rotatingOnly?: boolean;
}

export const MATCHMAKING_OPTIONS: MatchmakingOptionMeta[] = [
  {
    value: 'social_mix',
    label: 'Pure Social Mix',
    description:
      'Rotates partners and opponents broadly across all skill levels while minimizing repeat pairings and byes.',
  },
  {
    value: 'king_of_the_court',
    label: 'King of the Court (Bump Up/Down)',
    description:
      'Winners move up a court toward the Challenge Court while losers move down a court after every round.',
  },
  {
    value: 'balanced_dupr',
    label: 'DUPR Balanced Teams',
    description:
      'Pairs higher and lower DUPR players together so every court has evenly matched total team ratings.',
    rotatingOnly: true,
  },
  {
    value: 'tiered_dupr',
    label: 'DUPR Grouped Courts',
    description:
      'Groups players of similar DUPR skill levels onto the same courts for competitive, peer-level matchups.',
    rotatingOnly: true,
  },
];

export const DEFAULT_TITLE = 'Open Play Round Robin';

export const DEFAULT_SETTINGS: SessionSettings = {
  courts: 2,
  partnerFormat: 'rotating',
  mode: 'social_mix',
  scoring: '11_win2',
  roundMode: 'endless',
  targetRounds: 6,
  crowdScoring: false,
};

/** Material 3 Standard easing for utility reveals and layout transitions. */
export const easeMaterialStandard = [0.2, 0, 0, 1] as const;

/** Material 3 Emphasized decelerate easing for dialogs and active indicators. */
export const easeMaterialEmphasized = [0.05, 0.7, 0.1, 1] as const;

export const transitionMaterialStandard = {
  duration: 0.22,
  ease: easeMaterialStandard,
};

export const transitionMaterialEmphasized = {
  duration: 0.24,
  ease: easeMaterialEmphasized,
};

export const transitionTabIndicator = {
  duration: 0.2,
  ease: easeMaterialEmphasized,
};

/**
 * Shared canvas palette & font tokens used by share PNG card renderers so
 * exported images match the app's Material dark tonal surface hierarchy.
 */
export const CANVAS_THEME = {
  fontSans: '"Titillium Web", system-ui, -apple-system, sans-serif',
  fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  surface: '#09090b',
  surfaceContainerLow: '#111114',
  surfaceContainer: '#18181b',
  surfaceContainerHigh: '#202024',
  outline: '#3f3f46',
  outlineVariant: '#27272a',
  primary: '#a3e635',
  primaryContainerTint: '#171d16',
  primaryBorder: 'rgba(163, 230, 53, 0.36)',
  textPrimary: '#fafafa',
  textSecondary: '#a1a1aa',
  textMuted: '#71717a',
  danger: '#fda4af',
} as const;