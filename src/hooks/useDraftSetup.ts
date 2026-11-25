import { useCallback, useState } from 'react';
import {
  PartnerFormat,
  Player,
  SessionSettings,
  TournamentSession,
} from '../types';
import { createSession } from '../firebase';
import { generateInitialRounds } from '../engine/matchmaker';
import { DEFAULT_SETTINGS, DEFAULT_TITLE } from '../constants/ui';
import {
  isDuprMatchmakingMode,
  resolveEffectiveMatchmakingMode,
} from '../utils/duprFallback';
import {
  DraftSetupSnapshot,
  getSavedDraftSetup,
  MeProfile,
  parseCourtLabels,
  persistDraftSetup,
  RecentSession,
} from '../utils/storage';
import {
  createFixedTeamId,
  groupPlayersIntoFixedTeams,
} from '../utils/teams';

interface UseDraftSetupOptions {
  onError: (msg: string) => void;
  onEnterSetup: () => void;
  onExitToLanding: () => void;
}

export function useDraftSetup({
  onError,
  onEnterSetup,
  onExitToLanding,
}: UseDraftSetupOptions) {
  const [savedDraftSetup, setSavedDraftSetup] =
    useState<DraftSetupSnapshot | null>(getSavedDraftSetup);
  const [title, setTitle] = useState<string>(DEFAULT_TITLE);
  const [courtNumbersInput, setCourtNumbersInput] = useState<string>('');
  const [draftPlayers, setDraftPlayers] = useState<Player[]>([]);
  const [settings, setSettings] = useState<SessionSettings>({
    ...DEFAULT_SETTINGS,
  });
  const [draftMePlayerId, setDraftMePlayerId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const resetSetupFormState = useCallback(() => {
    setTitle(DEFAULT_TITLE);
    setCourtNumbersInput('');
    setDraftPlayers([]);
    setSettings({ ...DEFAULT_SETTINGS });
    setDraftMePlayerId(null);
  }, []);

  const dismissSavedDraft = useCallback(() => {
    setSavedDraftSetup(null);
    persistDraftSetup(null);
  }, []);

  const startFreshSetup = useCallback(() => {
    onError('');
    resetSetupFormState();
    dismissSavedDraft();
    onEnterSetup();
  }, [onError, resetSetupFormState, dismissSavedDraft, onEnterSetup]);

  const resumeSavedDraft = useCallback(() => {
    if (!savedDraftSetup) return;
    onError('');
    setTitle(savedDraftSetup.title);
    setCourtNumbersInput(savedDraftSetup.courtNumbersInput);
    setDraftPlayers(savedDraftSetup.draftPlayers);
    setSettings({ ...savedDraftSetup.settings });
    setDraftMePlayerId(savedDraftSetup.draftMePlayerId);
    onEnterSetup();
  }, [savedDraftSetup, onError, onEnterSetup]);

  const cloneRecentSession = useCallback(
    (
      source: RecentSession,
      includeRoster: boolean,
      savedPlayers: { id: string; name: string; dupr?: number }[],
      resolvedMeProfile: MeProfile | null
    ) => {
      if (!source.settings) return;
      onError('');

      const clonedSettings: SessionSettings = {
        ...DEFAULT_SETTINGS,
        ...source.settings,
      };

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

      onEnterSetup();
    },
    [onError, onEnterSetup]
  );

  const exitSetupToLanding = useCallback(() => {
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
      settings.crowdScoring !== DEFAULT_SETTINGS.crowdScoring ||
      settings.unratedFallbackDupr !== DEFAULT_SETTINGS.unratedFallbackDupr;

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
    onError('');
    onExitToLanding();
  }, [
    draftPlayers,
    title,
    courtNumbersInput,
    settings,
    draftMePlayerId,
    resetSetupFormState,
    onError,
    onExitToLanding,
  ]);

  const handlePartnerFormatChange = useCallback((nextFormat: PartnerFormat) => {
    setDraftPlayers([]);
    setDraftMePlayerId(null);
    setSettings((s) => {
      const nextMode =
        nextFormat === 'fixed' &&
        (s.mode === 'balanced_dupr' || s.mode === 'tiered_dupr')
          ? 'social_mix'
          : s.mode;
      return {
        ...s,
        partnerFormat: nextFormat,
        mode: nextMode,
        unratedFallbackDupr: isDuprMatchmakingMode(nextMode)
          ? s.unratedFallbackDupr
          : undefined,
      };
    });
  }, []);

  const handleStartRoundRobin = useCallback(
    async (params: {
      resolvedMeProfile: MeProfile | null;
      recordRecentSession: (entry: RecentSession) => void;
      setSessionMeOverride: React.Dispatch<
        React.SetStateAction<Record<string, string>>
      >;
      onSessionCreated: (created: TournamentSession) => void;
    }) => {
      const {
        resolvedMeProfile,
        recordRecentSession,
        setSessionMeOverride,
        onSessionCreated,
      } = params;

      const isFixed = settings.partnerFormat === 'fixed';
      const hasEnoughEntries = isFixed
        ? groupPlayersIntoFixedTeams(draftPlayers).length >= 2
        : draftPlayers.length >= 4;

      if (!hasEnoughEntries) {
        onError(
          isFixed
            ? 'Add at least 2 fixed teams (4 players) to start.'
            : 'Add at least 4 players to start a doubles round robin.'
        );
        return;
      }

      setCreating(true);
      onError('');
      try {
        const labels = parseCourtLabels(courtNumbersInput, settings.courts);
        const effectiveMode = resolveEffectiveMatchmakingMode(
          settings.mode,
          draftPlayers,
          settings.partnerFormat
        );
        const finalSettings: SessionSettings = {
          ...settings,
          mode: effectiveMode,
          courtLabels: labels,
          unratedFallbackDupr: isDuprMatchmakingMode(effectiveMode)
            ? settings.unratedFallbackDupr
            : undefined,
        };

        const initialRounds = generateInitialRounds(
          draftPlayers,
          finalSettings.courts,
          finalSettings.mode,
          finalSettings.roundMode,
          finalSettings.targetRounds,
          finalSettings.partnerFormat,
          labels,
          finalSettings.unratedFallbackDupr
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

        dismissSavedDraft();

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
        onSessionCreated(created);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to start round robin. Check Firebase config.';
        onError(message);
      } finally {
        setCreating(false);
      }
    },
    [
      settings,
      draftPlayers,
      courtNumbersInput,
      title,
      draftMePlayerId,
      onError,
      dismissSavedDraft,
      resetSetupFormState,
    ]
  );

  return {
    savedDraftSetup,
    title,
    setTitle,
    courtNumbersInput,
    setCourtNumbersInput,
    draftPlayers,
    setDraftPlayers,
    settings,
    setSettings,
    draftMePlayerId,
    setDraftMePlayerId,
    creating,
    dismissSavedDraft,
    startFreshSetup,
    resumeSavedDraft,
    cloneRecentSession,
    exitSetupToLanding,
    handlePartnerFormatChange,
    handleStartRoundRobin,
  };
}

export type DraftSetupState = ReturnType<typeof useDraftSetup>;