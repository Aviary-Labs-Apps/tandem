import { useCallback, useState } from 'react';
import {
  getRecentSessions,
  RecentSession,
  removeRecentSessionFromStorage,
  saveRecentSession,
} from '../utils/storage';

/**
 * Tracks up to four recently visited or hosted tournament sessions for quick resume and cloning.
 */
export function useRecentSessions() {
  const [recentSessions, setRecentSessions] =
    useState<RecentSession[]>(getRecentSessions);

  const recordRecentSession = useCallback((entry: RecentSession) => {
    saveRecentSession(entry);
    setRecentSessions(getRecentSessions());
  }, []);

  const deleteRecentSession = useCallback((code: string) => {
    const updated = removeRecentSessionFromStorage(code);
    setRecentSessions(updated);
  }, []);

  return {
    recentSessions,
    setRecentSessions,
    recordRecentSession,
    deleteRecentSession,
  };
}

export type RecentSessionsState = ReturnType<typeof useRecentSessions>;
