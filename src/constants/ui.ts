import { MatchmakingMode, ScoringFormat, SessionSettings } from '../types';
import type { AppTheme } from '../context/ThemeContext';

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

export interface CanvasThemePalette {
  fontSans: string;
  fontMono: string;
  surface: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  outline: string;
  outlineVariant: string;
  primary: string;
  primaryInkSoft: string;
  primaryFill: string;
  onPrimary: string;
  primaryTintBg: string;
  primaryDivider: string;
  primaryContainerTint: string;
  primaryBorder: string;
  textStrong: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textMuted: string;
  textStatSoft: string;
  textFooter: string;
  danger: string;
}

const CANVAS_FONT_SANS =
  '"Titillium Web", system-ui, -apple-system, sans-serif';
const CANVAS_FONT_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

/**
 * Shared canvas palette & font tokens used by share PNG card renderers so
 * exported images match the app's active Material tonal surface hierarchy.
 */
export const DARK_CANVAS_THEME: CanvasThemePalette = {
  fontSans: CANVAS_FONT_SANS,
  fontMono: CANVAS_FONT_MONO,
  surface: '#09090b',
  surfaceContainerLow: '#111114',
  surfaceContainer: '#18181b',
  surfaceContainerHigh: '#202024',
  outline: '#3f3f46',
  outlineVariant: '#27272a',
  primary: '#a3e635',
  primaryInkSoft: '#bef264',
  primaryFill: '#a3e635',
  onPrimary: '#09090b',
  primaryTintBg: 'rgba(163, 230, 53, 0.14)',
  primaryDivider: 'rgba(163, 230, 53, 0.24)',
  primaryContainerTint: '#171d16',
  primaryBorder: 'rgba(163, 230, 53, 0.36)',
  textStrong: '#ffffff',
  textPrimary: '#fafafa',
  textSecondary: '#a1a1aa',
  textTertiary: '#e4e4e7',
  textMuted: '#71717a',
  textStatSoft: '#d4d4d8',
  textFooter: '#52525b',
  danger: '#fda4af',
};

export const LIGHT_CANVAS_THEME: CanvasThemePalette = {
  fontSans: CANVAS_FONT_SANS,
  fontMono: CANVAS_FONT_MONO,
  surface: '#f1f3f5',
  surfaceContainerLow: '#f5f6f8',
  surfaceContainer: '#ffffff',
  surfaceContainerHigh: '#ebedf0',
  outline: '#d4d4d8',
  outlineVariant: '#e4e4e7',
  primary: '#4d7c0f',
  primaryInkSoft: '#3f6212',
  primaryFill: '#a3e635',
  onPrimary: '#09090b',
  primaryTintBg: 'rgba(101, 163, 13, 0.12)',
  primaryDivider: 'rgba(101, 163, 13, 0.26)',
  primaryContainerTint: '#f3fae8',
  primaryBorder: 'rgba(101, 163, 13, 0.42)',
  textStrong: '#09090b',
  textPrimary: '#18181b',
  textSecondary: '#3f3f46',
  textTertiary: '#27272a',
  textMuted: '#52525b',
  textStatSoft: '#3f3f46',
  textFooter: '#71717a',
  danger: '#be123c',
};

export function getCanvasTheme(theme: AppTheme = 'dark'): CanvasThemePalette {
  return theme === 'light' ? LIGHT_CANVAS_THEME : DARK_CANVAS_THEME;
}

export const CANVAS_THEME = DARK_CANVAS_THEME;