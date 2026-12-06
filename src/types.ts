export type PartnerFormat = 'rotating' | 'fixed';

export type MatchmakingMode =
  | 'balanced_dupr'
  | 'tiered_dupr'
  | 'social_mix'
  | 'king_of_the_court';

export type ScoringFormat =
  | '11_win2'
  | '11_cap'
  | '15_win2'
  | '15_cap'
  | '21_win2';

export type RoundGenerationMode =
  | 'endless'
  | 'fixed_count'
  | 'all_combinations';

export type SessionStatus = 'active' | 'completed';

export interface Player {
  id: string;
  name: string;
  dupr?: number;
  active: boolean;
  teamId?: string; // Shared between two players when partnerFormat === 'fixed'
  savedId?: string; // Links player to a local SavedPlayer profile
}

export interface FixedTeam {
  teamId: string;
  p1: Player;
  p2: Player;
  active: boolean;
  dupr?: number;
}

export interface SavedPlayer {
  id: string;
  name: string;
  dupr?: number;
  isMe?: boolean;
  updatedAt: number;
}

export interface SavedPair {
  id: string;
  p1Name: string;
  p2Name: string;
  p1SavedId?: string;
  p2SavedId?: string;
  dupr?: number;
  updatedAt: number;
}

export interface SessionSettings {
  courts: number;
  courtLabels?: string[]; // Optional custom court numbers/names (top court first)
  partnerFormat: PartnerFormat;
  mode: MatchmakingMode;
  scoring: ScoringFormat;
  roundMode: RoundGenerationMode;
  targetRounds: number;
  crowdScoring: boolean;
  unratedFallbackDupr?: number; // Optional host override for unrated players in DUPR modes
}

export interface SavedMatchTemplate {
  id: string;
  name: string;
  title: string;
  settings: SessionSettings;
  players?: Player[]; // Present when saved with roster; omitted when saved without roster
  createdAt: number;
  updatedAt: number;
}

export interface Match {
  id: string;
  court: number;
  courtLabel?: string;
  isChallengeCourt?: boolean;
  teamA: [string, string];
  teamB: [string, string];
  scoreA: number | null;
  scoreB: number | null;
  completed: boolean;
  scoreOverridden?: boolean;
  scoring?: ScoringFormat;
  firstServe?: 'A' | 'B';
}

export interface Round {
  roundNumber: number;
  matches: Match[];
  byes: string[]; // Player IDs sitting out
}

export interface HostTransferInvite {
  tokenHash: string;
  fromUid: string;
}

export interface TournamentSession {
  code: string;
  hostUid: string;
  coHostUids?: string[];
  coHostTokenHash?: string;
  hostTransfer?: HostTransferInvite;
  title: string;
  createdAt: number;
  endedAt?: number;
  status?: SessionStatus;
  expiresAt?: Date | number;
  settings: SessionSettings;
  players: Player[];
  rounds: Round[];
}

export interface LeaderboardRow {
  playerId: string;
  name: string;
  dupr?: number;
  duprDelta?: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
}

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

export interface MeProfile {
  name: string;
  dupr?: number;
  savedId?: string;
}