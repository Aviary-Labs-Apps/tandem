import { CareerStatKey } from '../types';
import type { AppTheme } from '../context/ThemeContext';
import { getCanvasTheme } from './ui';

export interface LifetimeStats {
  wins: number;
  losses: number;
  games: number;
  winPct: number;
  pointDiff: number;
  avgPointDiff: number;
  pointsFor: number;
  sessionsCount: number;
  firstPlaceFinishes: number;
  podiumFinishes: number;
  clutchWins: number;
  clutchGames: number;
  clutchWinPct: number | null;
  currentStreak: number;
  bestStreak: number;
}

export const EMPTY_LIFETIME_STATS: LifetimeStats = {
  wins: 0,
  losses: 0,
  games: 0,
  winPct: 0,
  pointDiff: 0,
  avgPointDiff: 0,
  pointsFor: 0,
  sessionsCount: 0,
  firstPlaceFinishes: 0,
  podiumFinishes: 0,
  clutchWins: 0,
  clutchGames: 0,
  clutchWinPct: null,
  currentStreak: 0,
  bestStreak: 0,
};

export interface StatDisplayMeta {
  key: CareerStatKey;
  label: string;
  shortLabel: string;
  pickerLabel: string;
  formatValue: (stats: LifetimeStats | null) => string;
  getSubLabel?: (stats: LifetimeStats | null) => string | undefined;
  getValueClass: (stats: LifetimeStats | null) => string;
  getCanvasHexColor: (stats: LifetimeStats | null, theme?: AppTheme) => string;
  isMono?: boolean;
}

export const ALL_CAREER_STATS: StatDisplayMeta[] = [
  {
    key: 'record',
    label: 'Record',
    shortLabel: 'Record',
    pickerLabel: 'Win-Loss Record',
    formatValue: (s) => `${s?.wins ?? 0}-${s?.losses ?? 0}`,
    getSubLabel: (s) => {
      const games = s?.games ?? 0;
      return `${games} ${games === 1 ? 'game' : 'games'}`;
    },
    getValueClass: () => 'text-ink-strong',
    getCanvasHexColor: (_s, theme = 'dark') => getCanvasTheme(theme).textStrong,
  },
  {
    key: 'winPct',
    label: 'Win Rate',
    shortLabel: 'Win Rate',
    pickerLabel: 'Win Rate %',
    formatValue: (s) => `${s?.winPct ?? 0}%`,
    getSubLabel: (s) => `${s?.wins ?? 0}W of ${s?.games ?? 0}`,
    getValueClass: (s) =>
      (s?.games ?? 0) > 0 && (s?.winPct ?? 0) >= 50
        ? 'text-accent-icon'
        : 'text-ink-secondary',
    getCanvasHexColor: (_s, theme = 'dark') => getCanvasTheme(theme).primary,
  },
  {
    key: 'pointDiff',
    label: 'Pt Diff',
    shortLabel: 'Pt Diff',
    pickerLabel: 'Point Diff (+/-)',
    formatValue: (s) => {
      const diff = s?.pointDiff ?? 0;
      return diff > 0 ? `+${diff}` : `${diff}`;
    },
    getSubLabel: () => 'Total margin',
    getValueClass: (s) => {
      const diff = s?.pointDiff ?? 0;
      if (diff > 0) return 'text-accent-icon';
      if (diff < 0) return 'text-danger-ink';
      return 'text-ink-secondary';
    },
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return (s?.pointDiff ?? 0) > 0
        ? palette.primary
        : (s?.pointDiff ?? 0) < 0
        ? palette.danger
        : palette.textPrimary;
    },
    isMono: true,
  },
  {
    key: 'firstPlace',
    label: '1st Place',
    shortLabel: '1st Place',
    pickerLabel: '1st Place Finishes',
    formatValue: (s) => `${s?.firstPlaceFinishes ?? 0}`,
    getSubLabel: (s) => {
      const n = s?.firstPlaceFinishes ?? 0;
      return n === 1 ? 'Session title' : 'Session titles';
    },
    getValueClass: (s) =>
      (s?.firstPlaceFinishes ?? 0) > 0 ? 'text-accent-icon' : 'text-ink-strong',
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return (s?.firstPlaceFinishes ?? 0) > 0
        ? palette.primary
        : palette.textStrong;
    },
  },
  {
    key: 'podiums',
    label: 'Podiums',
    shortLabel: 'Podiums',
    pickerLabel: 'Podiums (Top 3)',
    formatValue: (s) => `${s?.podiumFinishes ?? 0}`,
    getSubLabel: () => 'Top 3 finishes',
    getValueClass: (s) =>
      (s?.podiumFinishes ?? 0) > 0 ? 'text-accent-ink' : 'text-ink-strong',
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return (s?.podiumFinishes ?? 0) > 0
        ? palette.primaryInkSoft
        : palette.textStrong;
    },
  },
  {
    key: 'sessions',
    label: 'Sessions',
    shortLabel: 'Sessions',
    pickerLabel: 'Sessions Played',
    formatValue: (s) => `${s?.sessionsCount ?? 0}`,
    getSubLabel: () => 'Events played',
    getValueClass: () => 'text-ink-strong',
    getCanvasHexColor: (_s, theme = 'dark') => getCanvasTheme(theme).textStrong,
  },
  {
    key: 'avgPointDiff',
    label: 'Avg Diff',
    shortLabel: 'Avg Diff',
    pickerLabel: 'Avg Pt Diff / Game',
    formatValue: (s) => {
      const avg = s?.avgPointDiff ?? 0;
      return avg > 0 ? `+${avg.toFixed(1)}` : avg.toFixed(1);
    },
    getSubLabel: () => 'Per game',
    getValueClass: (s) => {
      const avg = s?.avgPointDiff ?? 0;
      if (avg > 0) return 'text-accent-icon';
      if (avg < 0) return 'text-danger-ink';
      return 'text-ink-secondary';
    },
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return (s?.avgPointDiff ?? 0) > 0
        ? palette.primary
        : (s?.avgPointDiff ?? 0) < 0
        ? palette.danger
        : palette.textPrimary;
    },
    isMono: true,
  },
  {
    key: 'clutchWinPct',
    label: 'Clutch %',
    shortLabel: 'Clutch %',
    pickerLabel: 'Clutch Win % (by 2)',
    formatValue: (s) =>
      s?.clutchWinPct !== null && s?.clutchWinPct !== undefined
        ? `${s.clutchWinPct}%`
        : '—',
    getSubLabel: (s) =>
      (s?.clutchGames ?? 0) > 0
        ? `${s!.clutchWins}/${s!.clutchGames} by 2 pts`
        : '2-pt games',
    getValueClass: (s) =>
      s?.clutchWinPct !== null && s?.clutchWinPct !== undefined
        ? 'text-accent-icon'
        : 'text-ink-subtle',
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return s?.clutchWinPct !== null && s?.clutchWinPct !== undefined
        ? palette.primary
        : palette.textMuted;
    },
  },
  {
    key: 'currentStreak',
    label: 'Cur Streak',
    shortLabel: 'Streak',
    pickerLabel: 'Current Streak',
    formatValue: (s) =>
      (s?.currentStreak ?? 0) > 0 ? `${s!.currentStreak}W` : '0',
    getSubLabel: () => 'Active run',
    getValueClass: (s) =>
      (s?.currentStreak ?? 0) > 0 ? 'text-accent-icon' : 'text-ink-tertiary',
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return (s?.currentStreak ?? 0) > 0
        ? palette.primary
        : palette.textStatSoft;
    },
  },
  {
    key: 'bestStreak',
    label: 'Best Streak',
    shortLabel: 'Best Streak',
    pickerLabel: 'Best Win Streak',
    formatValue: (s) =>
      (s?.bestStreak ?? 0) > 0 ? `${s!.bestStreak}W` : '0',
    getSubLabel: () => 'All-time run',
    getValueClass: (s) =>
      (s?.bestStreak ?? 0) > 0 ? 'text-accent-ink' : 'text-ink-tertiary',
    getCanvasHexColor: (s, theme = 'dark') => {
      const palette = getCanvasTheme(theme);
      return (s?.bestStreak ?? 0) > 0
        ? palette.primaryInkSoft
        : palette.textStatSoft;
    },
  },
  {
    key: 'pointsFor',
    label: 'Pts Scored',
    shortLabel: 'Total Pts',
    pickerLabel: 'Total Points Scored',
    formatValue: (s) => `${s?.pointsFor ?? 0}`,
    getSubLabel: () => 'Career points',
    getValueClass: () => 'text-ink',
    getCanvasHexColor: (_s, theme = 'dark') => getCanvasTheme(theme).textPrimary,
    isMono: true,
  },
];

export const STAT_META_MAP: Record<CareerStatKey, StatDisplayMeta> =
  Object.fromEntries(
    ALL_CAREER_STATS.map((item) => [item.key, item])
  ) as Record<CareerStatKey, StatDisplayMeta>;
