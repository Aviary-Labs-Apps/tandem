import React, { createContext, useContext, useMemo } from 'react';
import {
  RecentSessionsState,
  useRecentSessions,
} from '../hooks/useRecentSessions';

export type RecentSessionsActions = Pick<
  RecentSessionsState,
  'recordRecentSession' | 'deleteRecentSession' | 'setRecentSessions'
>;

const RecentSessionsContext = createContext<RecentSessionsState | null>(null);
const RecentSessionsActionsContext =
  createContext<RecentSessionsActions | null>(null);

export function RecentSessionsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const recent = useRecentSessions();

  const actions = useMemo<RecentSessionsActions>(
    () => ({
      recordRecentSession: recent.recordRecentSession,
      deleteRecentSession: recent.deleteRecentSession,
      setRecentSessions: recent.setRecentSessions,
    }),
    [recent.recordRecentSession, recent.deleteRecentSession, recent.setRecentSessions]
  );

  const value = useMemo<RecentSessionsState>(
    () => recent,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recent.recentSessions]
  );

  return (
    <RecentSessionsActionsContext.Provider value={actions}>
      <RecentSessionsContext.Provider value={value}>
        {children}
      </RecentSessionsContext.Provider>
    </RecentSessionsActionsContext.Provider>
  );
}

export function useRecentSessionsContext(): RecentSessionsState {
  const ctx = useContext(RecentSessionsContext);
  if (!ctx) {
    throw new Error(
      'useRecentSessionsContext must be used inside a RecentSessionsProvider'
    );
  }
  return ctx;
}

export function useRecentSessionsActions(): RecentSessionsActions {
  const ctx = useContext(RecentSessionsActionsContext);
  if (!ctx) {
    throw new Error(
      'useRecentSessionsActions must be used inside a RecentSessionsProvider'
    );
  }
  return ctx;
}
