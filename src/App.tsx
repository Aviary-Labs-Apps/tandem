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
import {
  LocalProfileProvider,
  useLocalProfileContext,
} from './context/LocalProfileContext';
import {
  TournamentSessionProvider,
  useTournamentSessionContext,
} from './context/TournamentSessionContext';
import { DraftSetupState, useDraftSetup } from './hooks/useDraftSetup';

type AppView = 'landing' | 'setup' | 'session';

interface AppContentProps {
  view: AppView;
  setView: React.Dispatch<React.SetStateAction<AppView>>;
  error: string;
  draftSetup: DraftSetupState;
}

function AppContent({ view, setView, error, draftSetup }: AppContentProps) {
  const [sessionToClone, setSessionToClone] = useState<RecentSession | null>(
    null
  );

  const profile = useLocalProfileContext();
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
      <SwitchMeModal
        currentMeName={profile.resolvedMeProfile?.name ?? null}
        incomingPlayer={profile.pendingSwitchMe}
        onClose={() => profile.setPendingSwitchMe(null)}
        onSwapToRoster={() => profile.handleConfirmSwitchMe('swap')}
        onReplaceAndDelete={() =>
          profile.handleConfirmSwitchMe('replace_delete')
        }
      />
      <CloneSessionModal
        sourceSession={sessionToClone}
        onClose={() => setSessionToClone(null)}
        onConfirmClone={(source, includeRoster) => {
          draftSetup.cloneRecentSession(
            source,
            includeRoster,
            profile.savedPlayers,
            profile.resolvedMeProfile
          );
          setSessionToClone(null);
        }}
      />

      {view === 'session' && session ? (
        <SessionView onReturnHome={handleReturnHome} />
      ) : view === 'setup' ? (
        <SetupView
          title={draftSetup.title}
          courtNumbersInput={draftSetup.courtNumbersInput}
          draftPlayers={draftSetup.draftPlayers}
          settings={draftSetup.settings}
          draftMePlayerId={draftSetup.draftMePlayerId}
          loading={draftSetup.creating}
          error={error}
          onTitleChange={draftSetup.setTitle}
          onCourtNumbersChange={draftSetup.setCourtNumbersInput}
          onSettingsChange={draftSetup.setSettings}
          onDraftPlayersChange={draftSetup.setDraftPlayers}
          onDraftMePlayerIdChange={draftSetup.setDraftMePlayerId}
          onPartnerFormatChange={draftSetup.handlePartnerFormatChange}
          onExitSetup={draftSetup.exitSetupToLanding}
          onStartRoundRobin={() =>
            draftSetup.handleStartRoundRobin({
              resolvedMeProfile: profile.resolvedMeProfile,
              recordRecentSession: profile.recordRecentSession,
              setSessionMeOverride: profile.setSessionMeOverride,
              onSessionCreated: handleSessionCreated,
            })
          }
        />
      ) : (
        <LandingView
          error={error}
          savedDraftSetup={draftSetup.savedDraftSetup}
          onResumeDraft={draftSetup.resumeSavedDraft}
          onDismissDraft={draftSetup.dismissSavedDraft}
          onStartFreshSetup={draftSetup.startFreshSetup}
          onJoinCode={handleJoinCode}
          onSelectSessionToClone={setSessionToClone}
        />
      )}
    </>
  );
}

export default function App() {
  const initialCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('code')?.toUpperCase() || '';
  }, []);

  const [view, setView] = useState<AppView>(
    initialCode ? 'session' : 'landing'
  );
  const [error, setError] = useState('');

  const handleEnterSetup = useCallback(() => setView('setup'), []);
  const handleExitToLanding = useCallback(() => setView('landing'), []);
  const handleSessionLoaded = useCallback(() => setView('session'), []);
  const handleSessionNotFound = useCallback((msg: string) => {
    setError(msg);
    setView('landing');
  }, []);

  const draftSetup = useDraftSetup({
    onError: setError,
    onEnterSetup: handleEnterSetup,
    onExitToLanding: handleExitToLanding,
  });

  return (
    <LocalProfileProvider
      draftPlayers={draftSetup.draftPlayers}
      setDraftPlayers={draftSetup.setDraftPlayers}
      draftMePlayerId={draftSetup.draftMePlayerId}
      setDraftMePlayerId={draftSetup.setDraftMePlayerId}
    >
      <TournamentSessionProvider
        initialCode={initialCode}
        onSessionNotFound={handleSessionNotFound}
        onSessionLoaded={handleSessionLoaded}
      >
        <AppContent
          view={view}
          setView={setView}
          error={error}
          draftSetup={draftSetup}
        />
      </TournamentSessionProvider>
    </LocalProfileProvider>
  );
}