import React, { createContext, useContext, useMemo } from 'react';
import { SavedRosterState, useSavedRoster } from '../hooks/useSavedRoster';

const SavedRosterContext = createContext<SavedRosterState | null>(null);

export function SavedRosterProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const roster = useSavedRoster();

  const value = useMemo<SavedRosterState>(
    () => roster,
    // Memoize on reactive state slices; callbacks & refs are stable across renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      roster.savedPlayers,
      roster.savedPairs,
      roster.canonicalMePlayer,
      roster.resolvedMeProfile,
    ]
  );

  return (
    <SavedRosterContext.Provider value={value}>
      {children}
    </SavedRosterContext.Provider>
  );
}

export function useSavedRosterContext(): SavedRosterState {
  const ctx = useContext(SavedRosterContext);
  if (!ctx) {
    throw new Error(
      'useSavedRosterContext must be used inside a SavedRosterProvider'
    );
  }
  return ctx;
}
