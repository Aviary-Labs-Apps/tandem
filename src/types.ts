export type MatchmakingMode = 'balanced_dupr' | 'tiered_dupr' | 'social_mix';
export type ScoringFormat = '11_win2' | '11_cap' | '15_win2' | '15_cap' | '21_win2';
export type RoundGenerationMode = 'endless' | 'fixed_count' | 'all_combinations';

export interface Player {
  id: string;
  name: string;
  dupr?: number; // Optional 2.00 - 8.00 rating
  active: boolean; // Allows mid-session arrivals or early departures
}

export interface Match {
  id: string;
  court: number;
  teamA: [string, string]; // Player IDs
  teamB: [string, string]; // Player IDs
  firstServe: 'A' | 'B';
  scoreA: number | null;
  scoreB: number | null;
  completed: boolean;
}

export interface Round {
  roundNumber: number;
  matches: Match[];
  byes: string[]; // Player IDs sitting out
}

export interface SessionSettings {
  courts: number;
  mode: MatchmakingMode;
  scoring: ScoringFormat;
  roundMode: RoundGenerationMode;
  targetRounds: number; // Used when roundMode === 'fixed_count'
  crowdScoring: boolean; // Allow viewers with code to enter court scores
}

export interface TournamentSession {
  code: string;
  title: string;
  hostToken: string;
  createdAt: number;
  expiresAt: Date;
  settings: SessionSettings;
  players: Player[];
  rounds: Round[];
}

export interface PlayerStats {
  playerId: string;
  name: string;
  dupr?: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  duprDelta?: number; // Estimated performance vs expected DUPR
}