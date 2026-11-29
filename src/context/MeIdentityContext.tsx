import React, { createContext, useContext, useMemo } from 'react';
import { MeIdentityState, useMeIdentity } from '../hooks/useMeIdentity';
import { useCareerStatsActions } from './CareerStatsContext';
import { useSavedRosterContext } from './SavedRosterContext';

export type MeModalsState = Pick<
  MeIdentityState,
  | 'pendingMeRemoval'
  | 'setPendingMeRemoval'
  | 'showUnmarkMeModal'
  | 'setShowUnmarkMeModal'
  | 'pendingSwitchMe'
  | 'setPendingSwitchMe'
  | 'executeConfirmedMeRemoval'
  | 'handleUnmarkMeToRoster'
  | 'handleRemoveMeCompletely'
  | 'handleConfirmSwitchMe'
>;

export type MeIdentityActions = Pick<
  MeIdentityState,
  | 'setPendingMeRemoval'
  | 'setShowUnmarkMeModal'
  | 'updateMeProfile'
  | 'handleUpdateMeProfile'
  | 'handleToggleManualSavePlayer'
  | 'handleToggleSavedPlayerIsMe'
  | 'handleToggleDraftPlayerMe'
  | 'handleDeleteSavedPlayer'
  | 'handleClearMeProfile'
  | 'handleClaimSessionPlayerAsMe'
>;

const MeModalsContext = createContext<MeModalsState | null>(null);
const MeIdentityContext = createContext<MeIdentityActions | null>(null);

export function MeIdentityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    savedPlayers,
    savedPlayersRef,
    canonicalMePlayer,
    resolvedMeProfile,
    commitSavedPlayers,
    findSavedMatch,
  } = useSavedRosterContext();
  const { purgeCareerStats, clearSessionMeTracking, setSessionMeOverride } =
    useCareerStatsActions();

  const me = useMeIdentity({
    savedPlayers,
    savedPlayersRef,
    canonicalMePlayer,
    resolvedMeProfile,
    commitSavedPlayers,
    findSavedMatch,
    purgeCareerStats,
    clearSessionMeTracking,
    setSessionMeOverride,
  });

  const modalState = useMemo<MeModalsState>(
    () => ({
      pendingMeRemoval: me.pendingMeRemoval,
      setPendingMeRemoval: me.setPendingMeRemoval,
      showUnmarkMeModal: me.showUnmarkMeModal,
      setShowUnmarkMeModal: me.setShowUnmarkMeModal,
      pendingSwitchMe: me.pendingSwitchMe,
      setPendingSwitchMe: me.setPendingSwitchMe,
      executeConfirmedMeRemoval: me.executeConfirmedMeRemoval,
      handleUnmarkMeToRoster: me.handleUnmarkMeToRoster,
      handleRemoveMeCompletely: me.handleRemoveMeCompletely,
      handleConfirmSwitchMe: me.handleConfirmSwitchMe,
    }),
    [
      me.pendingMeRemoval,
      me.setPendingMeRemoval,
      me.showUnmarkMeModal,
      me.setShowUnmarkMeModal,
      me.pendingSwitchMe,
      me.setPendingSwitchMe,
      me.executeConfirmedMeRemoval,
      me.handleUnmarkMeToRoster,
      me.handleRemoveMeCompletely,
      me.handleConfirmSwitchMe,
    ]
  );

  const actions = useMemo<MeIdentityActions>(
    () => ({
      setPendingMeRemoval: me.setPendingMeRemoval,
      setShowUnmarkMeModal: me.setShowUnmarkMeModal,
      updateMeProfile: me.updateMeProfile,
      handleUpdateMeProfile: me.handleUpdateMeProfile,
      handleToggleManualSavePlayer: me.handleToggleManualSavePlayer,
      handleToggleSavedPlayerIsMe: me.handleToggleSavedPlayerIsMe,
      handleToggleDraftPlayerMe: me.handleToggleDraftPlayerMe,
      handleDeleteSavedPlayer: me.handleDeleteSavedPlayer,
      handleClearMeProfile: me.handleClearMeProfile,
      handleClaimSessionPlayerAsMe: me.handleClaimSessionPlayerAsMe,
    }),
    [
      me.setPendingMeRemoval,
      me.setShowUnmarkMeModal,
      me.updateMeProfile,
      me.handleUpdateMeProfile,
      me.handleToggleManualSavePlayer,
      me.handleToggleSavedPlayerIsMe,
      me.handleToggleDraftPlayerMe,
      me.handleDeleteSavedPlayer,
      me.handleClearMeProfile,
      me.handleClaimSessionPlayerAsMe,
    ]
  );

  return (
    <MeIdentityContext.Provider value={actions}>
      <MeModalsContext.Provider value={modalState}>
        {children}
      </MeModalsContext.Provider>
    </MeIdentityContext.Provider>
  );
}

export function useMeIdentityContext(): MeIdentityActions {
  const ctx = useContext(MeIdentityContext);
  if (!ctx) {
    throw new Error(
      'useMeIdentityContext must be used inside a MeIdentityProvider'
    );
  }
  return ctx;
}

export function useMeModalsContext(): MeModalsState {
  const ctx = useContext(MeModalsContext);
  if (!ctx) {
    throw new Error(
      'useMeModalsContext must be used inside a MeIdentityProvider'
    );
  }
  return ctx;
}
