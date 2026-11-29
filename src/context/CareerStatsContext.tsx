import React, { createContext, useContext, useMemo } from 'react';
import { CareerStatsState, useCareerStats } from '../hooks/useCareerStats';
import { useSavedRosterContext } from './SavedRosterContext';

export type CareerStatsActions = Pick<
  CareerStatsState,
  | 'updateHighlightedStats'
  | 'purgeCareerStats'
  | 'replaceCareerStatsState'
  | 'setSessionMeOverride'
  | 'syncSessionMeStats'
  | 'clearSessionMeTracking'
>;

const CareerStatsContext = createContext<CareerStatsState | null>(null);
const CareerStatsActionsContext = createContext<CareerStatsActions | null>(
  null
);

export function CareerStatsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { canonicalMePlayer } = useSavedRosterContext();
  const career = useCareerStats(canonicalMePlayer);

  const actions = useMemo<CareerStatsActions>(
    () => ({
      updateHighlightedStats: career.updateHighlightedStats,
      purgeCareerStats: career.purgeCareerStats,
      replaceCareerStatsState: career.replaceCareerStatsState,
      setSessionMeOverride: career.setSessionMeOverride,
      syncSessionMeStats: career.syncSessionMeStats,
      clearSessionMeTracking: career.clearSessionMeTracking,
    }),
    [
      career.updateHighlightedStats,
      career.purgeCareerStats,
      career.replaceCareerStatsState,
      career.setSessionMeOverride,
      career.syncSessionMeStats,
      career.clearSessionMeTracking,
    ]
  );

  const value = useMemo<CareerStatsState>(
    () => career,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      career.mySummaries,
      career.highlightedStats,
      career.sessionMeOverride,
      career.lifetimeMeStats,
      career.resolveSessionMeId,
    ]
  );

  return (
    <CareerStatsActionsContext.Provider value={actions}>
      <CareerStatsContext.Provider value={value}>
        {children}
      </CareerStatsContext.Provider>
    </CareerStatsActionsContext.Provider>
  );
}

export function useCareerStatsContext(): CareerStatsState {
  const ctx = useContext(CareerStatsContext);
  if (!ctx) {
    throw new Error(
      'useCareerStatsContext must be used inside a CareerStatsProvider'
    );
  }
  return ctx;
}

export function useCareerStatsActions(): CareerStatsActions {
  const ctx = useContext(CareerStatsActionsContext);
  if (!ctx) {
    throw new Error(
      'useCareerStatsActions must be used inside a CareerStatsProvider'
    );
  }
  return ctx;
}
