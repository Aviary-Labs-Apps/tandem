import React, { createContext, useContext, useMemo } from 'react';
import {
  DraftSetupState,
  useDraftSetup,
  UseDraftSetupOptions,
} from '../hooks/useDraftSetup';

const DraftSetupContext = createContext<DraftSetupState | null>(null);

interface DraftSetupProviderProps extends UseDraftSetupOptions {
  children: React.ReactNode;
}

export function DraftSetupProvider({
  children,
  onError,
  onEnterSetup,
  onExitToLanding,
}: DraftSetupProviderProps) {
  const draft = useDraftSetup({
    onError,
    onEnterSetup,
    onExitToLanding,
  });

  const value = useMemo<DraftSetupState>(
    () => draft,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      draft.savedDraftSetup,
      draft.title,
      draft.courtNumbersInput,
      draft.draftPlayers,
      draft.settings,
      draft.draftMePlayerId,
      draft.creating,
      draft.cloneRecentSession,
      draft.exitSetupToLanding,
      draft.handleStartRoundRobin,
    ]
  );

  return (
    <DraftSetupContext.Provider value={value}>
      {children}
    </DraftSetupContext.Provider>
  );
}

export function useDraftSetupContext(): DraftSetupState {
  const ctx = useContext(DraftSetupContext);
  if (!ctx) {
    throw new Error(
      'useDraftSetupContext must be used inside a DraftSetupProvider'
    );
  }
  return ctx;
}
