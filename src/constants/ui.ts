import { MatchmakingMode, SessionSettings } from '../types';

export interface MatchmakingOptionMeta {
  value: MatchmakingMode;
  label: string;
  description: string;
  rotatingOnly?: boolean;
}

export const MATCHMAKING_OPTIONS: MatchmakingOptionMeta[] = [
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
];

export const DEFAULT_TITLE = 'Open Play Round Robin';

export const DEFAULT_SETTINGS: SessionSettings = {
  courts: 2,
  partnerFormat: 'rotating',
  mode: 'balanced_dupr',
  scoring: '11_win2',
  roundMode: 'endless',
  targetRounds: 6,
  crowdScoring: false,
};

export const springSmooth = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
};

export const easeApple = [0.22, 1, 0.36, 1] as const;