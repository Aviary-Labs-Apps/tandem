import { CareerStatKey } from '../utils/storage';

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

export interface StatDisplayMeta {
  key: CareerStatKey;
  label: string;
  formatValue: (stats: LifetimeStats | null) => string;
  getSubLabel?: (stats: LifetimeStats | null) => string | undefined;
  getValueClass: (stats: LifetimeStats | null) => string;
  getCanvasHexColor: (stats: LifetimeStats | null) => string;
  isMono?: boolean;
}

export const ALL_CAREER_STATS: StatDisplayMeta[] = [
  {
    key: 'record',
    label: 'Record',
    formatValue: (s) => `${s?.wins ?? 0}-${s?.losses ?? 0}`,
    getSubLabel: (s) => {
      const games = s?.games ?? 0;
      return `${games} ${games === 1 ? 'game' : 'games'}`;
    },
    getValueClass: () => 'text-white',
    getCanvasHexColor: () => '#ffffff',
  },
  {
    key: 'winPct',
    label: 'Win Rate',
    formatValue: (s) => `${s?.winPct ?? 0}%`,
    getSubLabel: (s) => `${s?.wins ?? 0}W of ${s?.games ?? 0}`,
    getValueClass: () => 'text-lime-400',
    getCanvasHexColor: () => '#a3e635',
  },
  {
    key: 'pointDiff',
    label: 'Pt Diff',
    formatValue: (s) => {
      const diff = s?.pointDiff ?? 0;
      return diff > 0 ? `+${diff}` : `${diff}`;
    },
    getSubLabel: () => 'Total margin',
    getValueClass: (s) =>
      `font-mono ${(s?.pointDiff ?? 0) >= 0 ? 'text-zinc-100' : 'text-rose-400'}`,
    getCanvasHexColor: (s) =>
      (s?.pointDiff ?? 0) > 0
        ? '#a3e635'
        : (s?.pointDiff ?? 0) < 0
        ? '#fda4af'
        : '#f4f4f5',
    isMono: true,
  },
  {
    key: 'firstPlace',
    label: '1st Place',
    formatValue: (s) => `${s?.firstPlaceFinishes ?? 0}`,
    getSubLabel: (s) => {
      const n = s?.firstPlaceFinishes ?? 0;
      return n === 1 ? 'Session title' : 'Session titles';
    },
    getValueClass: (s) =>
      (s?.firstPlaceFinishes ?? 0) > 0 ? 'text-lime-400' : 'text-white',
    getCanvasHexColor: (s) =>
      (s?.firstPlaceFinishes ?? 0) > 0 ? '#a3e635' : '#ffffff',
  },
  {
    key: 'podiums',
    label: 'Podiums',
    formatValue: (s) => `${s?.podiumFinishes ?? 0}`,
    getSubLabel: () => 'Top 3 finishes',
    getValueClass: (s) =>
      (s?.podiumFinishes ?? 0) > 0 ? 'text-lime-300' : 'text-white',
    getCanvasHexColor: (s) =>
      (s?.podiumFinishes ?? 0) > 0 ? '#bef264' : '#ffffff',
  },
  {
    key: 'sessions',
    label: 'Sessions',
    formatValue: (s) => `${s?.sessionsCount ?? 0}`,
    getSubLabel: () => 'Events played',
    getValueClass: () => 'text-white',
    getCanvasHexColor: () => '#ffffff',
  },
  {
    key: 'avgPointDiff',
    label: 'Avg Diff',
    formatValue: (s) => {
      const avg = s?.avgPointDiff ?? 0;
      return avg > 0 ? `+${avg.toFixed(1)}` : avg.toFixed(1);
    },
    getSubLabel: () => 'Per game',
    getValueClass: (s) =>
      `font-mono ${(s?.avgPointDiff ?? 0) >= 0 ? 'text-zinc-100' : 'text-rose-400'}`,
    getCanvasHexColor: (s) =>
      (s?.avgPointDiff ?? 0) > 0
        ? '#a3e635'
        : (s?.avgPointDiff ?? 0) < 0
        ? '#fda4af'
        : '#f4f4f5',
    isMono: true,
  },
  {
    key: 'clutchWinPct',
    label: 'Clutch %',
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
        ? 'text-lime-400'
        : 'text-zinc-500',
    getCanvasHexColor: (s) =>
      s?.clutchWinPct !== null && s?.clutchWinPct !== undefined
        ? '#a3e635'
        : '#71717a',
  },
  {
    key: 'currentStreak',
    label: 'Cur Streak',
    formatValue: (s) =>
      (s?.currentStreak ?? 0) > 0 ? `${s!.currentStreak}W` : '0',
    getSubLabel: () => 'Active run',
    getValueClass: (s) =>
      (s?.currentStreak ?? 0) > 0 ? 'text-lime-400' : 'text-zinc-300',
    getCanvasHexColor: (s) =>
      (s?.currentStreak ?? 0) > 0 ? '#a3e635' : '#d4d4d8',
  },
  {
    key: 'bestStreak',
    label: 'Best Streak',
    formatValue: (s) =>
      (s?.bestStreak ?? 0) > 0 ? `${s!.bestStreak}W` : '0',
    getSubLabel: () => 'All-time run',
    getValueClass: (s) =>
      (s?.bestStreak ?? 0) > 0 ? 'text-lime-300' : 'text-zinc-300',
    getCanvasHexColor: (s) =>
      (s?.bestStreak ?? 0) > 0 ? '#bef264' : '#d4d4d8',
  },
  {
    key: 'pointsFor',
    label: 'Pts Scored',
    formatValue: (s) => `${s?.pointsFor ?? 0}`,
    getSubLabel: () => 'Career points',
    getValueClass: () => 'text-zinc-100 font-mono',
    getCanvasHexColor: () => '#f4f4f5',
    isMono: true,
  },
];

export const STAT_META_MAP: Record<CareerStatKey, StatDisplayMeta> =
  Object.fromEntries(
    ALL_CAREER_STATS.map((item) => [item.key, item])
  ) as Record<CareerStatKey, StatDisplayMeta>;