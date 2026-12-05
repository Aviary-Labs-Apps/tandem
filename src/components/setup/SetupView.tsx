import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, BookmarkPlus, Check, Play } from 'lucide-react';
import {
  Player,
  SavedMatchTemplate,
  SavedPair,
  SavedPlayer,
  SessionSettings,
  TournamentSession,
} from '../../types';
import {
  DEFAULT_TITLE,
  transitionMaterialStandard,
} from '../../constants/ui';
import { useDraftSetupContext } from '../../context/DraftSetupContext';
import { useMatchTemplatesActions } from '../../context/MatchTemplatesContext';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { isDuprMatchmakingMode } from '../../utils/duprFallback';
import { createId } from '../../utils/id';
import { parseCourtLabels, parseOptionalDupr } from '../../utils/parsers';
import {
  findSavedPlayerByName,
  findSavedPlayerMatch,
  isSamePairNames,
} from '../../utils/players';
import {
  createFixedTeamPlayers,
  findFixedTeamById,
  groupPlayersIntoFixedTeams,
  removeFixedTeamPlayers,
  updateFixedTeamPlayers,
} from '../../utils/teams';
import {
  cloneSettingsForTemplate,
  instantiateTemplatePlayers,
} from '../../utils/templates';
import { SaveTemplateModal } from '../modals/SaveTemplateModal';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import {
  m3ButtonOutlined,
  m3ButtonPrimary,
  m3Card,
  m3FilterChip,
  m3Input,
  m3SectionLabel,
} from '../ui/surfaces';
import { DuprFallbackNotice } from './DuprFallbackNotice';
import { FormatAccordion } from './FormatAccordion';
import { SavedPlayersPicker } from './SavedPlayersPicker';
import { SavedTemplatesBar } from './SavedTemplatesBar';
import { DraftRosterEditor } from './DraftRosterEditor';

interface SetupViewProps {
  error: string;
  onSessionCreated: (created: TournamentSession) => void;
}

export function SetupView({ error, onSessionCreated }: SetupViewProps) {
  const {
    title,
    setTitle: onTitleChange,
    courtNumbersInput,
    setCourtNumbersInput: onCourtNumbersChange,
    draftPlayers,
    setDraftPlayers: onDraftPlayersChange,
    settings,
    setSettings: onSettingsChange,
    draftMePlayerId,
    creating: loading,
    handlePartnerFormatChange: onPartnerFormatChange,
    exitSetupToLanding: onExitSetup,
    handleStartRoundRobin,
  } = useDraftSetupContext();

  const {
    savedPlayers,
    savedPairs,
    canonicalMePlayer,
    resolvedMeProfile: meProfile,
    handleUpdateSavedPlayerRecord,
    handleToggleSaveFixedPair,
  } = useSavedRosterContext();
  const { handleSaveMatchTemplate } = useMatchTemplatesActions();
  const {
    updateMeProfile,
    handleToggleManualSavePlayer,
    handleToggleDraftPlayerMe,
    setPendingMeRemoval,
  } = useMeIdentityContext();

  const [newName, setNewName] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newDupr, setNewDupr] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [templateSavedNotice, setTemplateSavedNotice] = useState(false);

  useEffect(() => {
    if (!templateSavedNotice) return;
    const timer = window.setTimeout(() => setTemplateSavedNotice(false), 2400);
    return () => window.clearTimeout(timer);
  }, [templateSavedNotice]);

  const isFixed = settings.partnerFormat === 'fixed';
  const isKotc = settings.mode === 'king_of_the_court';

  const draftFixedTeams = useMemo(
    () => groupPlayersIntoFixedTeams(draftPlayers),
    [draftPlayers]
  );

  const neededPlayers = Math.max(0, 4 - draftPlayers.length);
  const neededTeams = Math.max(0, 2 - draftFixedTeams.length);
  const canStart = isFixed
    ? draftFixedTeams.length >= 2
    : draftPlayers.length >= 4;

  const resolvedSettingsForTemplate = useMemo<SessionSettings>(() => {
    const trimmedCourts = courtNumbersInput.trim();
    return {
      ...settings,
      courtLabels: trimmedCourts
        ? parseCourtLabels(trimmedCourts, settings.courts)
        : undefined,
      unratedFallbackDupr: isDuprMatchmakingMode(settings.mode)
        ? settings.unratedFallbackDupr
        : undefined,
    };
  }, [courtNumbersInput, settings]);

  const handleSaveTemplateClick = () => {
    if (draftPlayers.length === 0) {
      handleSaveMatchTemplate({
        name: title.trim() || DEFAULT_TITLE,
        settings: resolvedSettingsForTemplate,
      });
      setTemplateSavedNotice(true);
      return;
    }
    setShowSaveTemplateModal(true);
  };

  const handleApplyTemplate = (template: SavedMatchTemplate) => {
    setNewName('');
    setNewPartnerName('');
    setNewDupr('');

    const nextSettings = cloneSettingsForTemplate(template.settings);
    onTitleChange(template.title || template.name);
    onSettingsChange(nextSettings);
    onCourtNumbersChange(
      nextSettings.courtLabels && nextSettings.courtLabels.length > 0
        ? nextSettings.courtLabels.join(', ')
        : ''
    );

    if (template.players && template.players.length > 0) {
      const instantiated = instantiateTemplatePlayers(
        template.players,
        nextSettings.partnerFormat,
        savedPlayers,
        canonicalMePlayer
      );
      onDraftPlayersChange(instantiated.players);
    }
  };

  const handleQuickAddSavedPair = (pair: SavedPair) => {
    if (!isFixed) return;
    const alreadyAdded = draftFixedTeams.some((team) =>
      isSamePairNames(team.p1.name, team.p2.name, pair.p1Name, pair.p2Name)
    );
    if (alreadyAdded) return;

    const sp1 = findSavedPlayerByName(savedPlayers, pair.p1Name);
    const sp2 = findSavedPlayerByName(savedPlayers, pair.p2Name);

    const [p1, p2] = createFixedTeamPlayers({
      p1Name: pair.p1Name,
      p2Name: pair.p2Name,
      dupr: pair.dupr ?? sp1?.dupr ?? sp2?.dupr,
      p1SavedId: sp1?.id,
      p2SavedId: sp2?.id,
    });

    onDraftPlayersChange((prev) => [...prev, p1, p2]);
  };

  const handleQuickAddMeProfile = () => {
    if (!meProfile) return;
    if (isFixed) {
      if (!newName.trim()) {
        setNewName(meProfile.name);
        if (meProfile.dupr && !newDupr) {
          setNewDupr(meProfile.dupr.toString());
        }
        return;
      }
      if (
        !newPartnerName.trim() &&
        newName.trim().toLowerCase() !== meProfile.name.trim().toLowerCase()
      ) {
        const firstSaved = findSavedPlayerByName(savedPlayers, newName);
        const teamDupr = parseOptionalDupr(newDupr) ?? meProfile.dupr;
        const [p1, p2] = createFixedTeamPlayers({
          p1Name: newName.trim(),
          p2Name: meProfile.name,
          dupr: teamDupr,
          p1SavedId: firstSaved?.id,
          p2SavedId: meProfile.savedId,
        });

        onDraftPlayersChange((prev) => [...prev, p1, p2]);
        setNewName('');
        setNewPartnerName('');
        setNewDupr('');
      }
      return;
    }

    const alreadyAdded = draftPlayers.some(
      (p) =>
        (meProfile.savedId && p.savedId === meProfile.savedId) ||
        p.name.trim().toLowerCase() === meProfile.name.trim().toLowerCase()
    );
    if (alreadyAdded) return;

    const newId = createId('p');
    onDraftPlayersChange((prev) => [
      ...prev,
      {
        id: newId,
        name: meProfile.name,
        dupr: meProfile.dupr,
        active: true,
        savedId: meProfile.savedId,
      },
    ]);
  };

  const handleQuickAddSavedPlayer = (sp: SavedPlayer) => {
    if (isFixed) {
      if (!newName.trim()) {
        setNewName(sp.name);
        if (sp.dupr && !newDupr) setNewDupr(sp.dupr.toString());
        return;
      }
      if (
        !newPartnerName.trim() &&
        newName.trim().toLowerCase() !== sp.name.toLowerCase()
      ) {
        const firstSaved = findSavedPlayerByName(savedPlayers, newName);
        const teamDupr = parseOptionalDupr(newDupr) ?? sp.dupr;
        const [p1, p2] = createFixedTeamPlayers({
          p1Name: newName.trim(),
          p2Name: sp.name,
          dupr: teamDupr,
          p1SavedId: firstSaved?.id,
          p2SavedId: sp.id,
        });

        onDraftPlayersChange((prev) => [...prev, p1, p2]);
        setNewName('');
        setNewPartnerName('');
        setNewDupr('');
        return;
      }
      return;
    }

    const alreadyAdded = draftPlayers.some(
      (p) => p.savedId === sp.id || p.name.toLowerCase() === sp.name.toLowerCase()
    );
    if (alreadyAdded) return;

    const newId = createId('p');
    onDraftPlayersChange((prev) => [
      ...prev,
      {
        id: newId,
        name: sp.name,
        dupr: sp.dupr,
        active: true,
        savedId: sp.id,
      },
    ]);
  };

  const handleUpdateRotatingPlayer = (
    playerId: string,
    cleanName: string,
    validDupr?: number
  ) => {
    const target = draftPlayers.find((p) => p.id === playerId);
    onDraftPlayersChange((prev) =>
      prev.map((p) =>
        p.id === playerId ? { ...p, name: cleanName, dupr: validDupr } : p
      )
    );
    if (target && draftMePlayerId === target.id) {
      updateMeProfile({
        name: cleanName,
        dupr: validDupr,
        savedId: target.savedId,
      });
    } else if (target?.savedId) {
      handleUpdateSavedPlayerRecord(target.savedId, cleanName, validDupr);
    }
  };

  const handleUpdateFixedTeam = (
    teamId: string,
    cleanP1: string,
    cleanP2: string,
    validDupr?: number
  ) => {
    const targetTeam = findFixedTeamById(draftPlayers, teamId);
    onDraftPlayersChange((prev) =>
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
      } else if (targetTeam.p1.savedId) {
        handleUpdateSavedPlayerRecord(
          targetTeam.p1.savedId,
          cleanP1,
          validDupr
        );
      }

      if (draftMePlayerId === targetTeam.p2.id) {
        updateMeProfile({
          name: cleanP2,
          dupr: validDupr,
          savedId: targetTeam.p2.savedId,
        });
      } else if (targetTeam.p2.savedId) {
        handleUpdateSavedPlayerRecord(
          targetTeam.p2.savedId,
          cleanP2,
          validDupr
        );
      }
    }
  };

  const handleRemoveRotatingPlayer = (
    player: Player,
    linkedSavedId?: string,
    isMe?: boolean
  ) => {
    if (isMe) {
      setPendingMeRemoval({
        kind: 'delete_draft_player',
        player,
        linkedSavedId,
        playerName: player.name,
        onConfirmRemoveFromDraft: () =>
          onDraftPlayersChange((prev) =>
            prev.filter((item) => item.id !== player.id)
          ),
      });
      return;
    }
    onDraftPlayersChange((prev) => prev.filter((item) => item.id !== player.id));
  };

  return (
    <>
      <SaveTemplateModal
        isOpen={showSaveTemplateModal}
        defaultName={title}
        settings={resolvedSettingsForTemplate}
        players={draftPlayers}
        onClose={() => setShowSaveTemplateModal(false)}
        onConfirmSave={(params) => {
          handleSaveMatchTemplate(params);
          setTemplateSavedNotice(true);
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={transitionMaterialStandard}
        className="min-h-screen bg-surface text-ink py-6 px-4"
      >
        <div className="max-w-xl mx-auto space-y-5">
          {/* Top Navigation Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onExitSetup}
                className={`${m3ButtonOutlined} p-2.5 rounded-full shrink-0`}
                title="Save draft & return home"
                aria-label="Save draft and return home"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-ink-strong truncate">
                New Round Robin
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggleButton />
              <button
                type="button"
                onClick={handleSaveTemplateClick}
                className={`${m3FilterChip} shrink-0 inline-flex items-center gap-1.5 px-3 py-2 ${
                  templateSavedNotice
                    ? 'bg-accent/12 text-accent-ink border-accent/35'
                    : 'bg-surface-container hover:bg-surface-container-high text-ink-secondary border-outline hover:border-accent/45'
                }`}
                title={
                  draftPlayers.length === 0
                    ? 'Save current customization settings as a template'
                    : 'Save customization settings (with or without roster) as a template'
                }
              >
                {templateSavedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-accent-icon" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3.5 h-3.5 text-accent-icon" />
                    <span>Save Template</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={transitionMaterialStandard}
                className="p-3.5 rounded-xl bg-danger/12 border border-danger/35 text-danger-ink text-sm font-medium"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Elevated Setup Card */}
          <div className={`${m3Card} p-5 sm:p-6 space-y-5`}>
            {/* Saved Templates Bar (Only visible when at least one template is saved) */}
            <SavedTemplatesBar onApplyTemplate={handleApplyTemplate} />

            {/* Session Title & Courts Stepper */}
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className={`block ${m3SectionLabel} mb-1.5`}>
                  Session Name
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => onTitleChange(e.target.value)}
                  className={`${m3Input} w-full px-4 py-3 text-sm font-semibold`}
                />
              </div>

              <div>
                <label className={`block ${m3SectionLabel} mb-1.5`}>
                  Courts
                </label>
                <div className="flex items-center border border-outline bg-surface-container-low rounded-xl overflow-hidden h-[46px]">
                  <button
                    type="button"
                    onClick={() =>
                      onSettingsChange((s) => ({
                        ...s,
                        courts: Math.max(1, s.courts - 1),
                      }))
                    }
                    className="px-4 h-full hover:bg-surface-container-high font-bold text-ink-tertiary cursor-pointer transition-colors"
                  >
                    −
                  </button>
                  <div className="flex-1 text-center font-bold tabular-nums text-sm text-ink-strong">
                    {settings.courts}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSettingsChange((s) => ({
                        ...s,
                        courts: Math.min(16, s.courts + 1),
                      }))
                    }
                    className="px-4 h-full hover:bg-surface-container-high font-bold text-ink-tertiary cursor-pointer transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Optional Custom Court Numbers */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={`block ${m3SectionLabel}`}>
                  Court Numbers{' '}
                  <span className="text-ink-subtle font-normal">(Optional)</span>
                </label>
                {isKotc && (
                  <span className="text-[11px] text-warning-ink font-semibold">
                    1st court = Challenge Court
                  </span>
                )}
              </div>
              <input
                type="text"
                placeholder={`e.g. ${Array.from(
                  { length: settings.courts },
                  (_, i) => i + 4
                ).join(', ')} (defaults to 1-${settings.courts})`}
                value={courtNumbersInput}
                onChange={(e) => onCourtNumbersChange(e.target.value)}
                className={`${m3Input} w-full px-4 py-2.5 text-sm`}
              />
            </div>

            {/* Partner Format Segmented Switch */}
            <div>
              <label className={`block ${m3SectionLabel} mb-1.5`}>
                Partner Format
              </label>
              <div className="grid grid-cols-2 gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setNewName('');
                    setNewPartnerName('');
                    setNewDupr('');
                    onPartnerFormatChange('rotating');
                  }}
                  className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    !isFixed
                      ? 'bg-surface-container-highest text-ink-strong border border-outline'
                      : 'text-ink-muted hover:text-ink-secondary border border-transparent'
                  }`}
                >
                  Rotating Partners
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewName('');
                    setNewPartnerName('');
                    setNewDupr('');
                    onPartnerFormatChange('fixed');
                  }}
                  className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    isFixed
                      ? 'bg-surface-container-highest text-ink-strong border border-outline'
                      : 'text-ink-muted hover:text-ink-secondary border border-transparent'
                  }`}
                >
                  Fixed Partners
                </button>
              </div>
            </div>

            {/* Format & Customization Options Accordion */}
            <FormatAccordion
              settings={settings}
              onChangeSettings={onSettingsChange}
            />

            {/* Saved Regulars, Pairs & "Me" Quick-Add Grid */}
            {!showBulkPaste && (
              <SavedPlayersPicker
                isFixed={isFixed}
                draftPlayers={draftPlayers}
                onQuickAddMe={handleQuickAddMeProfile}
                onQuickAddSavedPlayer={handleQuickAddSavedPlayer}
                onQuickAddSavedPair={handleQuickAddSavedPair}
              />
            )}

            {/* Player / Fixed Team Roster Builder */}
            <DraftRosterEditor
              isFixed={isFixed}
              draftPlayers={draftPlayers}
              draftFixedTeams={draftFixedTeams}
              savedPlayers={savedPlayers}
              savedPairs={savedPairs}
              draftMePlayerId={draftMePlayerId}
              showBulkPaste={showBulkPaste}
              onToggleBulkPaste={() => setShowBulkPaste((v) => !v)}
              newName={newName}
              newPartnerName={newPartnerName}
              newDupr={newDupr}
              onNewNameChange={setNewName}
              onNewPartnerNameChange={setNewPartnerName}
              onNewDuprChange={setNewDupr}
              onAddPlayers={(added) =>
                onDraftPlayersChange((prev) => [...prev, ...added])
              }
              onClearInputs={() => {
                setNewName('');
                setNewPartnerName('');
                setNewDupr('');
              }}
              onUpdateRotatingPlayer={handleUpdateRotatingPlayer}
              onUpdateFixedTeam={handleUpdateFixedTeam}
              onRemoveFixedTeam={(teamId) =>
                onDraftPlayersChange((prev) => removeFixedTeamPlayers(prev, teamId))
              }
              onRemoveRotatingPlayer={handleRemoveRotatingPlayer}
              onToggleManualSavePlayer={(player) => {
                const result = handleToggleManualSavePlayer(player);
                if (result.pendingRemoval) return;
                onDraftPlayersChange((prev) =>
                  prev.map((dp) =>
                    dp.id === player.id
                      ? { ...dp, savedId: result.savedId }
                      : dp
                  )
                );
              }}
              onToggleSaveFixedPair={handleToggleSaveFixedPair}
              onToggleDraftPlayerMe={(player) => {
                const linkedSaved = findSavedPlayerMatch(savedPlayers, player);
                const isMe =
                  draftMePlayerId === player.id ||
                  Boolean(
                    linkedSaved?.isMe &&
                      (!draftMePlayerId || draftMePlayerId === player.id)
                  );
                const canonicalId = handleToggleDraftPlayerMe(player, isMe);
                if (canonicalId) {
                  onDraftPlayersChange((prev) =>
                    prev.map((dp) =>
                      dp.id === player.id
                        ? { ...dp, savedId: canonicalId }
                        : dp
                    )
                  );
                }
              }}
            />

            {/* DUPR Fallback Notice & Primary Pill CTA */}
            <div className="space-y-2.5">
              <DuprFallbackNotice
                settings={settings}
                draftPlayers={draftPlayers}
                onChangeSettings={onSettingsChange}
              />

              <button
                type="button"
                disabled={loading || !canStart}
                onClick={() => handleStartRoundRobin(onSessionCreated)}
                className={`${m3ButtonPrimary} w-full py-4 px-6 flex items-center justify-center gap-2`}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>
                  {loading
                    ? 'Creating Courts...'
                    : isFixed && neededTeams > 0
                    ? `Add ${neededTeams} More Team${neededTeams === 1 ? '' : 's'}`
                    : !isFixed && neededPlayers > 0
                    ? `Add ${neededPlayers} More Player${neededPlayers === 1 ? '' : 's'}`
                    : 'Start Round Robin'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </>
  );
}