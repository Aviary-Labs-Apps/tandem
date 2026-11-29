import React, { createContext, useContext, useEffect } from 'react';
import { useTournamentSession } from '../hooks/useTournamentSession';
import { useCareerStatsContext } from './CareerStatsContext';
import { useMeIdentityContext } from './MeIdentityContext';
import { useRecentSessionsActions } from './RecentSessionsContext';
import { useSavedRosterContext } from './SavedRosterContext';

export type TournamentSessionState = ReturnType<typeof useTournamentSession>;

const TournamentSessionContext = createContext<TournamentSessionState | null>(
  null
);

interface TournamentSessionProviderProps {
  initialCode: string;
  onSessionNotFound: (msg: string) => void;
  onSessionLoaded: () => void;
  children: React.ReactNode;
}

export function TournamentSessionProvider({
  initialCode,
  onSessionNotFound,
  onSessionLoaded,
  children,
}: TournamentSessionProviderProps) {
  const { savedPlayers, setSavedPlayers } = useSavedRosterContext();
  const { updateMeProfile } = useMeIdentityContext();
  const { recordRecentSession } = useRecentSessionsActions();
  const { resolveSessionMeId, syncSessionMeStats, clearSessionMeTracking } =
    useCareerStatsContext();

  const tournament = useTournamentSession({
    initialCode,
    savedPlayers,
    setSavedPlayers,
    updateMeProfile,
    recordRecentSession,
    resolveSessionMeId,
    syncSessionMeStats,
    clearSessionMeTracking,
    onSessionNotFound,
    onSessionLoaded,
  });

  const { session, isHost } = tournament;

  // Cache live session settings & roster in recentSessions for future cloning
  useEffect(() => {
    if (!session) return;
    recordRecentSession({
      code: session.code,
      title: session.title,
      isHost,
      timestamp: Date.now(),
      settings: session.settings,
      players: session.players,
    });
  }, [session, isHost, recordRecentSession]);

  return (
    <TournamentSessionContext.Provider value={tournament}>
      {children}
    </TournamentSessionContext.Provider>
  );
}

export function useTournamentSessionContext(): TournamentSessionState {
  const ctx = useContext(TournamentSessionContext);
  if (!ctx) {
    throw new Error(
      'useTournamentSessionContext must be used inside a TournamentSessionProvider'
    );
  }
  return ctx;
}