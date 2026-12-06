import React, { useCallback, useMemo, useState } from 'react';
import { TournamentSession } from './types';
import { RecentSession } from './utils/storage';
import {
  MeRemovalModal,
  UnmarkMeModal,
} from './components/modals/ConfirmationModals';
import { SwitchMeModal } from './components/modals/SwitchMeModal';
import { CloneSessionModal } from './components/modals/CloneSessionModal';
import { LandingView } from './components/landing/LandingView';
import { SetupView } from './components/setup/SetupView';
import { SessionView } from './components/session/SessionView';
import { LocalProfileProvider } from './context/LocalProfileContext';
import { ThemeProvider } from './context/ThemeContext';
import { useSavedRosterContext } from './context/SavedRosterContext';
import { useMeModalsContext } from './context/MeIdentityContext';
import {
  DraftSetupProvider,
  useDraftSetupContext,
} from './context/DraftSetupContext';
import type { PendingHostInvite } from './hooks/useTournamentSession';
import {
  TournamentSessionProvider,
  useTournamentSessionContext,
} from './context/TournamentSessionContext';

type AppView = 'landing' | 'setup' | 'session';

function SwitchMeModalHost() {
  const { resolvedMeProfile } = useSavedRosterContext();
  const { pendingSwitchMe, setPendingSwitchMe, handleConfirmSwitchMe } =
    useMeModalsContext();

  return (
    <SwitchMeModal
      currentMeName={resolvedMeProfile?.name ?? null}
      incomingPlayer={pendingSwitchMe}
      onClose={() => setPendingSwitchMe(null)}
      onSwapToRoster={() => handleConfirmSwitchMe('swap')}
      onReplaceAndDelete={() => handleConfirmSwitchMe('replace_delete')}
    />
  );
}

interface AppContentProps {
  view: AppView;
  setView: React.Dispatch<React.SetStateAction<AppView>>;
  error: string;
}

function AppContent({ view, setView, error }: AppContentProps) {
  const [sessionToClone, setSessionToClone] = useState<RecentSession | null>(
    null
  );

  const { cloneRecentSession } = useDraftSetupContext();
  const {
    session,
    setActiveCode,
    setSession,
    setSelectedRoundIdx,
    openSessionByCode,
    resetActiveSession,
  } = useTournamentSessionContext();

  const handleSessionCreated = useCallback(
    (created: TournamentSession) => {
      const newUrl = `${window.location.pathname}?code=${created.code}`;
      window.history.pushState({}, '', newUrl);
      setActiveCode(created.code);
      setSession(created);
      setSelectedRoundIdx(0);
      setView('session');
    },
    [setActiveCode, setSession, setSelectedRoundIdx, setView]
  );

  const handleReturnHome = useCallback(() => {
    window.history.pushState({}, '', window.location.pathname);
    resetActiveSession();
    setView('landing');
  }, [resetActiveSession, setView]);

  const handleJoinCode = useCallback(
    (rawCode: string) => {
      openSessionByCode(rawCode);
      setView('session');
    },
    [openSessionByCode, setView]
  );

  return (
    <>
      <MeRemovalModal />
      <UnmarkMeModal />
      <SwitchMeModalHost />
      <CloneSessionModal
        sourceSession={sessionToClone}
        onClose={() => setSessionToClone(null)}
        onConfirmClone={(source, includeRoster) => {
          cloneRecentSession(source, includeRoster);
          setSessionToClone(null);
        }}
      />

      {view === 'session' && session ? (
        <SessionView onReturnHome={handleReturnHome} />
      ) : view === 'setup' ? (
        <SetupView error={error} onSessionCreated={handleSessionCreated} />
      ) : (
        <LandingView
          error={error}
          onJoinCode={handleJoinCode}
          onSelectSessionToClone={setSessionToClone}
        />
      )}
    </>
  );
}

export default function App() {
  const initialInvite = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code')?.trim().toUpperCase() || '';
    const transfer = params.get('transfer')?.trim() || '';
    const cohost = params.get('cohost')?.trim() || '';
    const pendingInvite: PendingHostInvite | null = transfer
      ? { kind: 'transfer', token: transfer }
      : cohost
      ? { kind: 'cohost', token: cohost }
      : null;

    return { code, pendingInvite };
  }, []);

  const [view, setView] = useState<AppView>(
    initialInvite.code ? 'session' : 'landing'
  );
  const [error, setError] = useState('');

  const handleEnterSetup = useCallback(() => setView('setup'), []);
  const handleExitToLanding = useCallback(() => setView('landing'), []);
  const handleSessionLoaded = useCallback(() => setView('session'), []);
  const handleSessionNotFound = useCallback((msg: string) => {
    setError(msg);
    setView('landing');
  }, []);

  return (
    <ThemeProvider>
      <LocalProfileProvider>
        <TournamentSessionProvider
          initialCode={initialInvite.code}
          initialPendingInvite={initialInvite.pendingInvite}
          onSessionNotFound={handleSessionNotFound}
          onSessionLoaded={handleSessionLoaded}
        >
          <DraftSetupProvider
            onError={setError}
            onEnterSetup={handleEnterSetup}
            onExitToLanding={handleExitToLanding}
          >
            <AppContent view={view} setView={setView} error={error} />
          </DraftSetupProvider>
        </TournamentSessionProvider>
      </LocalProfileProvider>
    </ThemeProvider>
  );
}
