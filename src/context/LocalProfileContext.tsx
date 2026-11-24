import React, { createContext, useContext } from 'react';
import {
  LocalProfileState,
  useLocalProfile,
  UseLocalProfileOptions,
} from '../hooks/useLocalProfile';

const LocalProfileContext = createContext<LocalProfileState | null>(null);

interface LocalProfileProviderProps extends UseLocalProfileOptions {
  children: React.ReactNode;
}

export function LocalProfileProvider({
  children,
  draftPlayers,
  setDraftPlayers,
  draftMePlayerId,
  setDraftMePlayerId,
}: LocalProfileProviderProps) {
  const value = useLocalProfile({
    draftPlayers,
    setDraftPlayers,
    draftMePlayerId,
    setDraftMePlayerId,
  });

  return (
    <LocalProfileContext.Provider value={value}>
      {children}
    </LocalProfileContext.Provider>
  );
}

export function useLocalProfileContext(): LocalProfileState {
  const ctx = useContext(LocalProfileContext);
  if (!ctx) {
    throw new Error(
      'useLocalProfileContext must be used inside a LocalProfileProvider'
    );
  }
  return ctx;
}