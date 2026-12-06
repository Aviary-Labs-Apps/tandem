import React, { createContext, useContext, useEffect, useRef } from 'react';
import {
  PendingHostInvite,
  useTournamentSession,
} from '../hooks/useTournamentSession';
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
  initialPendingInvite?: PendingHostInvite | null;
  onSessionNotFound: (msg: string) => void;
  onSessionLoaded: () => void;
  children: React.ReactNode;
}

export function TournamentSessionProvider({
  initialCode,
  initialPendingInvite = null,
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
    initialPendingInvite,
    savedPlayers,
    setSavedPlayers,
    updateMeProfile,
    resolveSessionMeId,
    syncSessionMeStats,
    clearSessionMeTracking,
    onSessionNotFound,
    onSessionLoaded,
  });

  const { session, isHost } = tournament;
  const lastRecordedSignatureRef = useRef<string | null>(null);

  // Persist room metadata/roster once on join and whenever non-score fields change
  useEffect(() => {
    if (!session) {
      lastRecordedSignatureRef.current = null;
      return;
    }

    const signature = JSON.stringify({
      code: session.code,
      title: session.title,
      isHost,
      settings: session.settings,
      players: session.players,
    });

    if (lastRecordedSignatureRef.current === signature) {
      return;
    }
    lastRecordedSignatureRef.current = signature;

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
