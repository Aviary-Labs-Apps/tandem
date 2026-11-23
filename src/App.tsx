import { useCallback, useEffect, useMemo, useState } from 'react';
import { PartnerFormat, Player, SessionSettings } from './types';
import { createSession } from './firebase';
import { generateInitialRounds } from './engine/matchmaker';
import { DEFAULT_SETTINGS, DEFAULT_TITLE } from './constants/ui';
import { getScoringRuleSpec } from './utils/scoring';
import {
  DraftSetupSnapshot,
  getSavedDraftSetup,
  parseCourtLabels,
  persistDraftSetup,
  RecentSession,
} from './utils/storage';
import {
  createFixedTeamId,
  findFixedTeamById,
  groupPlayersIntoFixedTeams,
  updateFixedTeamPlayers,
} from './utils/teams';
import { ShareSessionModal } from './components/modals/ShareSessionModal';
import { EndSessionModal } from './components/modals/EndSessionModal';
import { ScoreOverrideModal } from './components/modals/ScoreOverrideModal';
import {
  MeRemovalModal,
  SessionRemovalModal,
  UnmarkMeModal,
} from './components/modals/ConfirmationModals';
import { SwitchMeModal } from './components/modals/SwitchMeModal';
import { CloneSessionModal } from './components/modals/CloneSessionModal';
import { LandingView } from './components/landing/LandingView';
import { SetupView } from './components/setup/SetupView';
import { SessionView } from './components/session/SessionView';
import { useLocalProfile } from './hooks/useLocalProfile';
import { useTournamentSession } from './hooks/useTournamentSession';

export default function App() {
  const initialCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('code')?.toUpperCase() || '';
  }, []);

  const [view, setView] = useState<'landing' | 'setup' | 'session'>(
    initialCode ? 'session' : 'landing'
  );
  const [showShareModal, setShowShareModal] = useState(false);
  const [sessionToClone, setSessionToClone] = useState<RecentSession | null>(
    null
  );

  // Setup draft state
  const [savedDraftSetup, setSavedDraftSetup] =
    useState<DraftSetupSnapshot | null>(getSavedDraftSetup);
  const [title, setTitle] = useState<string>(DEFAULT_TITLE);
  const [courtNumbersInput, setCourtNumbersInput] = useState<string>('');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);
  const [settings, setSettings] = useState<SessionSettings>({
    ...DEFAULT_SETTINGS,
  });

  const {
    recentSessions,
    savedPlayers,
    setSavedPlayers,
    savedPairs,
    draftMePlayerId,
    setDraftMePlayerId,
    resolvedMeProfile,
    lifetimeMeStats,
    highlightedStats,
    updateHighlightedStats,
    exportBackupJson,
    importBackupPayload,
    handleToggleSaveFixedPair,
    handleUpdateSavedPairRecord,
    handleDeleteSavedPair,
    pendingMeRemoval,
    setPendingMeRemoval,
    showUnmarkMeModal,
    setShowUnmarkMeModal,
    setSessionMeOverride,
    updateMeProfile,
    recordRecentSession,
    deleteRecentSession,
    resolveSessionMeId,
    syncSessionMeStats,
    clearSessionMeTracking,
    handleUpdateMeProfile,
    handleUpdateSavedPlayerRecord,
    handleUnmarkMeToRoster,
    handleRemoveMeCompletely,
    executeConfirmedMeRemoval,
    handleToggleManualSavePlayer,
    handleToggleSavedPlayerIsMe,
    handleToggleDraftPlayerMe,
    handleDeleteSavedPlayer,
    handleClearMeProfile,
    handleClaimSessionPlayerAsMe,
    pendingSwitchMe,
    handleConfirmSwitchMe,
    setPendingSwitchMe,
  } = useLocalProfile();

  const handleSessionLoaded = useCallback(() => {
    setView('session');
  }, []);

  const {
    setActiveCode,
    session,
    setSession,
    loading,
    setLoading,
    error,
    setError,
    isHost,
    isSessionCompleted,
    canEditScores,
    activeSessionMeId,
    selectedRoundIdx,
    setSelectedRoundIdx,
    sessionHistory,
    roundValidationError,
    confirmIncompleteRound,
    setConfirmIncompleteRound,
    showEndSessionModal,
    setShowEndSessionModal,
    pendingScoreOverride,
    setPendingScoreOverride,
    pendingSessionRemoval,
    setPendingSessionRemoval,
    leaderboard,
    playerLookup,
    openSessionByCode,
    resetActiveSession,
    handleUndoSessionAction,
    handleUpdateSessionScoring,
    handleScoreChange,
    handleConfirmScoreOverride,
    handleClearScoreOverride,
    handleGenerateNextRound,
    handleEndSession,
    handleTogglePlayerActive,
    handleRequestRemoveSessionEntry,
    handleConfirmRemoveSessionEntry,
    handleAddLatePlayer,
    handleUpdateActiveRotating,
    handleUpdateActiveFixedTeam,
  } = useTournamentSession({
    initialCode,
    savedPlayers,
    setSavedPlayers,
    updateMeProfile,
    recordRecentSession,
    resolveSessionMeId,
    syncSessionMeStats,
    clearSessionMeTracking,
    onSessionNotFound: useCallback((msg: string) => {
      setError(msg);
      setView('landing');
    }, []),
    onSessionLoaded: handleSessionLoaded,
  });

  // Cache live session settings & roster in recentSessions for future cloning
  useEffect(() => {
    if (!session) return;
    recordRecentSession({
      code: session.code,
      title: session.title,
      isHost,
      timestamp: Date.now(),
      settings: session.settings,
      players: session.players,
    });
  }, [session, isHost, recordRecentSession]);

  const resetSetupFormState = () => {
    setTitle(DEFAULT_TITLE);
    setCourtNumbersInput('');
    setDraftPlayers([]);
    setSettings({ ...DEFAULT_SETTINGS });
    setDraftMePlayerId(null);
  };

  const handleStartFreshSetup = () => {
    setError('');
    resetSetupFormState();
    setSavedDraftSetup(null);
    persistDraftSetup(null);
    setView('setup');
  };

  const handleResumeSavedDraft = () => {
    if (!savedDraftSetup) return;
    setError('');
    setTitle(savedDraftSetup.title);
    setCourtNumbersInput(savedDraftSetup.courtNumbersInput);
    setDraftPlayers(savedDraftSetup.draftPlayers);
    setSettings({ ...savedDraftSetup.settings });
    setDraftMePlayerId(savedDraftSetup.draftMePlayerId);
    setView('setup');
  };

  const handleCloneRecentSession = (
    source: RecentSession,
    includeRoster: boolean
  ) => {
    if (!source.settings) return;
    setError('');

    const clonedSettings: SessionSettings = {
      ...DEFAULT_SETTINGS,
      ...source.settings,
    };

    // Restore custom court labels only if they differ from default 1..N numbering
    const labels = clonedSettings.courtLabels;
    const isDefaultLabels =
      !labels ||
      (labels.length === clonedSettings.courts &&
        labels.every((lbl, idx) => lbl === String(idx + 1)));

    setTitle(source.title || DEFAULT_TITLE);
    setCourtNumbersInput(isDefaultLabels ? '' : labels.join(', '));
    setSettings(clonedSettings);

    if (includeRoster && source.players && source.players.length > 0) {
      const teamIdMap = new Map<string, string>();
      let matchedMeDraftId: string | null = null;

      const clonedPlayers: Player[] = source.players.map((p, idx) => {
        const newId = `p_${Date.now()}_${idx}_${Math.random()
          .toString(36)
          .slice(2, 6)}`;

        let mappedTeamId: string | undefined;
        if (clonedSettings.partnerFormat === 'fixed' && p.teamId) {
          if (!teamIdMap.has(p.teamId)) {
            teamIdMap.set(p.teamId, createFixedTeamId(String(teamIdMap.size)));
          }
          mappedTeamId = teamIdMap.get(p.teamId);
        }

        const matchedSaved = savedPlayers.find(
          (sp) =>
            (p.savedId && sp.id === p.savedId) ||
            sp.name.trim().toLowerCase() === p.name.trim().toLowerCase()
        );

        const isMePlayer =
          resolvedMeProfile &&
          ((resolvedMeProfile.savedId &&
            (p.savedId === resolvedMeProfile.savedId ||
              matchedSaved?.id === resolvedMeProfile.savedId)) ||
            p.name.trim().toLowerCase() ===
              resolvedMeProfile.name.trim().toLowerCase());

        if (isMePlayer && !matchedMeDraftId) {
          matchedMeDraftId = newId;
        }

        return {
          id: newId,
          name: p.name,
          dupr: p.dupr ?? matchedSaved?.dupr,
          active: true,
          teamId: mappedTeamId,
          savedId: matchedSaved?.id ?? p.savedId,
        };
      });

      setDraftPlayers(clonedPlayers);
      setDraftMePlayerId(matchedMeDraftId);
    } else {
      setDraftPlayers([]);
      setDraftMePlayerId(null);
    }

    setSessionToClone(null);
    setView('setup');
  };

  const handleExitSetupToLanding = () => {
    const hasCustomizations =
      draftPlayers.length > 0 ||
      title.trim() !== DEFAULT_TITLE ||
      courtNumbersInput.trim() !== '' ||
      settings.courts !== DEFAULT_SETTINGS.courts ||
      settings.partnerFormat !== DEFAULT_SETTINGS.partnerFormat ||
      settings.mode !== DEFAULT_SETTINGS.mode ||
      settings.scoring !== DEFAULT_SETTINGS.scoring ||
      settings.roundMode !== DEFAULT_SETTINGS.roundMode ||
      settings.targetRounds !== DEFAULT_SETTINGS.targetRounds ||
      settings.crowdScoring !== DEFAULT_SETTINGS.crowdScoring;

    if (hasCustomizations) {
      const snapshot: DraftSetupSnapshot = {
        title: title.trim() || DEFAULT_TITLE,
        courtNumbersInput,
        draftPlayers,
        settings: { ...settings },
        draftMePlayerId,
        updatedAt: Date.now(),
      };
      setSavedDraftSetup(snapshot);
      persistDraftSetup(snapshot);
    }

    resetSetupFormState();
    setError('');
    setView('landing');
  };

  const handlePartnerFormatChange = (nextFormat: PartnerFormat) => {
    setDraftPlayers([]);
    setDraftMePlayerId(null);
    setSettings((s) => ({
      ...s,
      partnerFormat: nextFormat,
      mode:
        nextFormat === 'fixed' &&
        (s.mode === 'balanced_dupr' || s.mode === 'tiered_dupr')
          ? 'social_mix'
          : s.mode,
    }));
  };

  const handleStartRoundRobin = async () => {
    const isFixed = settings.partnerFormat === 'fixed';
    const hasEnoughEntries = isFixed
      ? groupPlayersIntoFixedTeams(draftPlayers).length >= 2
      : draftPlayers.length >= 4;

    if (!hasEnoughEntries) {
      setError(
        isFixed
          ? 'Add at least 2 fixed teams (4 players) to start.'
          : 'Add at least 4 players to start a doubles round robin.'
      );
      return;
    }
    setLoading(true);
    setError('');
    try {
      const labels = parseCourtLabels(courtNumbersInput, settings.courts);
      const finalSettings: SessionSettings = {
        ...settings,
        courtLabels: labels,
      };

      const initialRounds = generateInitialRounds(
        draftPlayers,
        finalSettings.courts,
        finalSettings.mode,
        finalSettings.roundMode,
        finalSettings.targetRounds,
        finalSettings.partnerFormat,
        labels
      );

      const created = await createSession({
        title: title.trim() || 'Tandem Round Robin',
        settings: finalSettings,
        players: draftPlayers,
        rounds: initialRounds,
      });

      recordRecentSession({
        code: created.code,
        title: created.title,
        isHost: true,
        timestamp: Date.now(),
        settings: created.settings,
        players: created.players,
      });

      setSavedDraftSetup(null);
      persistDraftSetup(null);

      if (draftMePlayerId) {
        setSessionMeOverride((prev) => ({
          ...prev,
          [created.code]: draftMePlayerId,
        }));
      } else if (resolvedMeProfile) {
        const matched = created.players.find(
          (p) =>
            (resolvedMeProfile.savedId &&
              p.savedId === resolvedMeProfile.savedId) ||
            p.name.trim().toLowerCase() ===
              resolvedMeProfile.name.trim().toLowerCase()
        );
        if (matched) {
          setSessionMeOverride((prev) => ({
            ...prev,
            [created.code]: matched.id,
          }));
        }
      }

      resetSetupFormState();

      const newUrl = `${window.location.pathname}?code=${created.code}`;
      window.history.pushState({}, '', newUrl);
      setActiveCode(created.code);
      setSession(created);
      setSelectedRoundIdx(0);
      setView('session');
    } catch (err: any) {
      setError(
        err.message || 'Failed to start round robin. Check Firebase config.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReturnHome = () => {
    window.history.pushState({}, '', window.location.pathname);
    resetActiveSession();
    setView('landing');
  };

  const handleJoinCode = (rawCode: string) => {
    openSessionByCode(rawCode);
    setView('session');
  };

  const shareUrl = session
    ? `${window.location.origin}${window.location.pathname}?code=${session.code}`
    : '';

  if (view === 'session' && session) {
    const activeRuleSpec = getScoringRuleSpec(session.settings.scoring);

    return (
      <>
        <MeRemovalModal
          pendingRemoval={pendingMeRemoval}
          onClose={() => setPendingMeRemoval(null)}
          onConfirm={(action) =>
            executeConfirmedMeRemoval(action, draftPlayers, setDraftPlayers)
          }
        />

        <ScoreOverrideModal
          pendingOverride={pendingScoreOverride}
          ruleShortLabel={activeRuleSpec.shortLabel}
          onClose={() => setPendingScoreOverride(null)}
          onConfirm={handleConfirmScoreOverride}
        />

        <SessionRemovalModal
          pendingRemoval={pendingSessionRemoval}
          onClose={() => setPendingSessionRemoval(null)}
          onMarkResting={() => {
            if (!pendingSessionRemoval) return;
            const target = session.players.find((p) =>
              pendingSessionRemoval.playerIds.includes(p.id)
            );
            setPendingSessionRemoval(null);
            if (target && target.active) {
              handleTogglePlayerActive(target);
            }
          }}
          onConfirmRemove={handleConfirmRemoveSessionEntry}
        />

        <EndSessionModal
          isOpen={showEndSessionModal}
          session={session}
          onClose={() => setShowEndSessionModal(false)}
          onConfirm={handleEndSession}
        />

        <ShareSessionModal
          isOpen={showShareModal}
          sessionCode={session.code}
          shareUrl={shareUrl}
          onClose={() => setShowShareModal(false)}
        />

        <SessionView
          session={session}
          isHost={isHost}
          isCompleted={isSessionCompleted}
          canEditScores={canEditScores}
          activeSessionMeId={activeSessionMeId}
          savedPlayers={savedPlayers}
          savedPairs={savedPairs}
          leaderboard={leaderboard}
          playerLookup={playerLookup}
          selectedRoundIdx={selectedRoundIdx}
          onSelectRoundIdx={setSelectedRoundIdx}
          canUndo={sessionHistory.length > 0}
          onUndo={handleUndoSessionAction}
          roundValidationError={roundValidationError}
          confirmIncompleteRound={confirmIncompleteRound}
          onSetConfirmIncompleteRound={setConfirmIncompleteRound}
          onReturnHome={handleReturnHome}
          onOpenShareModal={() => setShowShareModal(true)}
          onRequestEndSession={() => setShowEndSessionModal(true)}
          onUpdateScoring={handleUpdateSessionScoring}
          onScoreChange={handleScoreChange}
          onRequestScoreOverride={setPendingScoreOverride}
          onClearScoreOverride={handleClearScoreOverride}
          onGenerateNextRound={handleGenerateNextRound}
          onAddLatePlayer={handleAddLatePlayer}
          onUpdateActiveRotating={handleUpdateActiveRotating}
          onUpdateActiveFixedTeam={handleUpdateActiveFixedTeam}
          onToggleManualSavePlayer={(player) => handleToggleManualSavePlayer(player)}
          onToggleSaveFixedPair={handleToggleSaveFixedPair}
          onClaimSessionPlayerAsMe={(player) =>
            handleClaimSessionPlayerAsMe(session, player, activeSessionMeId)
          }
          onRequestRemoveSessionEntry={handleRequestRemoveSessionEntry}
          onTogglePlayerActive={handleTogglePlayerActive}
        />
      </>
    );
  }

  if (view === 'setup') {
    return (
      <>
        <MeRemovalModal
          pendingRemoval={pendingMeRemoval}
          onClose={() => setPendingMeRemoval(null)}
          onConfirm={(action) =>
            executeConfirmedMeRemoval(action, draftPlayers, setDraftPlayers)
          }
        />
        <SetupView
          title={title}
          courtNumbersInput={courtNumbersInput}
          draftPlayers={draftPlayers}
          settings={settings}
          savedPlayers={savedPlayers}
          savedPairs={savedPairs}
          meProfile={resolvedMeProfile}
          draftMePlayerId={draftMePlayerId}
          loading={loading}
          error={error}
          onTitleChange={setTitle}
          onCourtNumbersChange={setCourtNumbersInput}
          onSettingsChange={setSettings}
          onDraftPlayersChange={setDraftPlayers}
          onDraftMePlayerIdChange={setDraftMePlayerId}
          onPartnerFormatChange={handlePartnerFormatChange}
          onExitSetup={handleExitSetupToLanding}
          onStartRoundRobin={handleStartRoundRobin}
          onClearMeProfile={handleClearMeProfile}
          onUpdateSavedPlayer={(savedId, cleanName, validDupr) =>
            handleUpdateSavedPlayerRecord(
              savedId,
              cleanName,
              validDupr,
              setDraftPlayers
            )
          }
          onToggleSavedPlayerIsMe={(savedId) =>
            handleToggleSavedPlayerIsMe(savedId, draftPlayers)
          }
          onDeleteSavedPlayer={handleDeleteSavedPlayer}
          onUpdateSavedPair={handleUpdateSavedPairRecord}
          onDeleteSavedPair={handleDeleteSavedPair}
          onToggleSaveFixedPair={handleToggleSaveFixedPair}
          onUpdateRotatingPlayer={(playerId, cleanName, validDupr) => {
            const target = draftPlayers.find((p) => p.id === playerId);
            setDraftPlayers((prev) =>
              prev.map((p) =>
                p.id === playerId
                  ? { ...p, name: cleanName, dupr: validDupr }
                  : p
              )
            );
            if (target && draftMePlayerId === target.id) {
              updateMeProfile({
                name: cleanName,
                dupr: validDupr,
                savedId: target.savedId,
              });
            }
            if (target?.savedId) {
              handleUpdateSavedPlayerRecord(
                target.savedId,
                cleanName,
                validDupr,
                setDraftPlayers
              );
            }
          }}
          onUpdateFixedTeam={(teamId, cleanP1, cleanP2, validDupr) => {
            const targetTeam = findFixedTeamById(draftPlayers, teamId);
            setDraftPlayers((prev) =>
              updateFixedTeamPlayers(prev, teamId, {
                p1Name: cleanP1,
                p2Name: cleanP2,
                dupr: validDupr,
              })
            );

            if (targetTeam) {
              if (draftMePlayerId === targetTeam.p1.id) {
                updateMeProfile({
                  name: cleanP1,
                  dupr: validDupr,
                  savedId: targetTeam.p1.savedId,
                });
              } else if (draftMePlayerId === targetTeam.p2.id) {
                updateMeProfile({
                  name: cleanP2,
                  dupr: validDupr,
                  savedId: targetTeam.p2.savedId,
                });
              }

              if (targetTeam.p1.savedId) {
                handleUpdateSavedPlayerRecord(
                  targetTeam.p1.savedId,
                  cleanP1,
                  validDupr,
                  setDraftPlayers
                );
              }
              if (targetTeam.p2.savedId) {
                handleUpdateSavedPlayerRecord(
                  targetTeam.p2.savedId,
                  cleanP2,
                  validDupr,
                  setDraftPlayers
                );
              }
            }
          }}
          onRemoveRotatingPlayer={(player, linkedSavedId, isMe) => {
            if (isMe) {
              setPendingMeRemoval({
                kind: 'delete_draft_player',
                player,
                linkedSavedId,
                playerName: player.name,
              });
              return;
            }
            setDraftPlayers((prev) =>
              prev.filter((item) => item.id !== player.id)
            );
          }}
          onToggleManualSavePlayer={(player) =>
            handleToggleManualSavePlayer(player, { isDraft: true }, setDraftPlayers)
          }
          onToggleDraftPlayerMe={handleToggleDraftPlayerMe}
        />
      </>
    );
  }

  return (
    <>
      <MeRemovalModal
        pendingRemoval={pendingMeRemoval}
        onClose={() => setPendingMeRemoval(null)}
        onConfirm={(action) =>
          executeConfirmedMeRemoval(action, draftPlayers, setDraftPlayers)
        }
      />
      <UnmarkMeModal
        isOpen={showUnmarkMeModal}
        meProfile={resolvedMeProfile}
        onClose={() => setShowUnmarkMeModal(false)}
        onUnmarkToRoster={handleUnmarkMeToRoster}
        onRemoveCompletely={handleRemoveMeCompletely}
      />
      <SwitchMeModal
        currentMeName={resolvedMeProfile?.name ?? null}
        incomingPlayer={pendingSwitchMe}
        onClose={() => setPendingSwitchMe(null)}
        onSwapToRoster={() => handleConfirmSwitchMe('swap', draftPlayers)}
        onReplaceAndDelete={() =>
          handleConfirmSwitchMe('replace_delete', draftPlayers)
        }
      />
      <CloneSessionModal
        sourceSession={sessionToClone}
        onClose={() => setSessionToClone(null)}
        onConfirmClone={handleCloneRecentSession}
      />
      <LandingView
        error={error}
        meProfile={resolvedMeProfile}
        lifetimeMeStats={lifetimeMeStats}
        highlightedStats={highlightedStats}
        savedDraftSetup={savedDraftSetup}
        savedPlayers={savedPlayers}
        savedPairs={savedPairs}
        recentSessions={recentSessions}
        onResumeDraft={handleResumeSavedDraft}
        onDismissDraft={() => {
          setSavedDraftSetup(null);
          persistDraftSetup(null);
        }}
        onStartFreshSetup={handleStartFreshSetup}
        onJoinCode={handleJoinCode}
        onSelectSessionToClone={setSessionToClone}
        onDeleteRecentSession={deleteRecentSession}
        onOpenUnmarkMeModal={() => setShowUnmarkMeModal(true)}
        onUpdateMeProfile={(cleanName, validDupr) =>
          handleUpdateMeProfile(cleanName, validDupr, setDraftPlayers)
        }
        onUpdateHighlightedStats={updateHighlightedStats}
        onUpdateSavedPlayer={(savedId, cleanName, validDupr) =>
          handleUpdateSavedPlayerRecord(
            savedId,
            cleanName,
            validDupr,
            setDraftPlayers
          )
        }
        onToggleSavedPlayerIsMe={(savedId) =>
          handleToggleSavedPlayerIsMe(savedId, draftPlayers)
        }
        onDeleteSavedPlayer={handleDeleteSavedPlayer}
        onUpdateSavedPair={handleUpdateSavedPairRecord}
        onDeleteSavedPair={handleDeleteSavedPair}
        onExportBackup={exportBackupJson}
        onImportBackup={importBackupPayload}
      />
    </>
  );
}