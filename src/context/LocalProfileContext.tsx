import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
} from 'react';
import {
  applyBackupImport,
  buildBackupPayload,
  TandemBackupPayload,
} from '../utils/backup';
import {
  CareerStatsProvider,
  useCareerStatsActions,
  useCareerStatsContext,
} from './CareerStatsContext';
import {
  MatchTemplatesProvider,
  useMatchTemplatesContext,
} from './MatchTemplatesContext';
import { MeIdentityProvider } from './MeIdentityContext';
import {
  RecentSessionsProvider,
  useRecentSessionsContext,
} from './RecentSessionsContext';
import {
  SavedRosterProvider,
  useSavedRosterContext,
} from './SavedRosterContext';

export interface LocalBackupActions {
  exportBackupJson: () => void;
  importBackupPayload: (
    payload: TandemBackupPayload,
    mode: 'replace' | 'merge'
  ) => void;
}

const LocalBackupContext = createContext<LocalBackupActions | null>(null);

function LocalBackupProvider({ children }: { children: React.ReactNode }) {
  const {
    resolvedMeProfile,
    savedPlayers,
    savedPairs,
    replaceSavedRosterState,
  } = useSavedRosterContext();
  const { savedTemplates, replaceSavedTemplatesState } =
    useMatchTemplatesContext();
  const { mySummaries, highlightedStats } = useCareerStatsContext();
  const { replaceCareerStatsState } = useCareerStatsActions();
  const { recentSessions, setRecentSessions } = useRecentSessionsContext();

  const snapshotRef = useRef({
    resolvedMeProfile,
    savedPlayers,
    savedPairs,
    savedTemplates,
    mySummaries,
    highlightedStats,
    recentSessions,
  });
  snapshotRef.current = {
    resolvedMeProfile,
    savedPlayers,
    savedPairs,
    savedTemplates,
    mySummaries,
    highlightedStats,
    recentSessions,
  };

  const exportBackupJson = useCallback(() => {
    const snap = snapshotRef.current;
    const payload = buildBackupPayload({
      meProfile: snap.resolvedMeProfile,
      savedPlayers: snap.savedPlayers,
      savedPairs: snap.savedPairs,
      savedTemplates: snap.savedTemplates,
      mySummaries: snap.mySummaries,
      highlightedStats: snap.highlightedStats,
      recentSessions: snap.recentSessions,
    });
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tandem-backup-${dateSlug}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const importBackupPayload = useCallback(
    (payload: TandemBackupPayload, mode: 'replace' | 'merge') => {
      const snap = snapshotRef.current;
      const nextState = applyBackupImport(payload, mode, {
        meProfile: snap.resolvedMeProfile,
        savedPlayers: snap.savedPlayers,
        savedPairs: snap.savedPairs,
        savedTemplates: snap.savedTemplates,
        mySummaries: snap.mySummaries,
        highlightedStats: snap.highlightedStats,
        recentSessions: snap.recentSessions,
      });

      replaceSavedRosterState(nextState.savedPlayers, nextState.savedPairs);
      replaceSavedTemplatesState(nextState.savedTemplates);
      replaceCareerStatsState(
        nextState.mySummaries,
        nextState.highlightedStats
      );
      setRecentSessions(nextState.recentSessions);
    },
    [
      replaceSavedRosterState,
      replaceSavedTemplatesState,
      replaceCareerStatsState,
      setRecentSessions,
    ]
  );

  const value = useMemo<LocalBackupActions>(
    () => ({ exportBackupJson, importBackupPayload }),
    [exportBackupJson, importBackupPayload]
  );

  return (
    <LocalBackupContext.Provider value={value}>
      {children}
    </LocalBackupContext.Provider>
  );
}

/**
 * Composes all local-persistence providers cleanly without coupling to draft setup state.
 */
export function LocalProfileProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SavedRosterProvider>
      <MatchTemplatesProvider>
        <RecentSessionsProvider>
          <CareerStatsProvider>
            <MeIdentityProvider>
              <LocalBackupProvider>{children}</LocalBackupProvider>
            </MeIdentityProvider>
          </CareerStatsProvider>
        </RecentSessionsProvider>
      </MatchTemplatesProvider>
    </SavedRosterProvider>
  );
}

export function useLocalBackupContext(): LocalBackupActions {
  const ctx = useContext(LocalBackupContext);
  if (!ctx) {
    throw new Error(
      'useLocalBackupContext must be used inside a LocalProfileProvider'
    );
  }
  return ctx;
}
