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
import { DEFAULT_TITLE, easeApple } from '../../constants/ui';
import { useDraftSetupContext } from '../../context/DraftSetupContext';
import { useMatchTemplatesActions } from '../../context/MatchTemplatesContext';
import { useMeIdentityContext } from '../../context/MeIdentityContext';
import { useSavedRosterContext } from '../../context/SavedRosterContext';
import { isDuprMatchmakingMode } from '../../utils/duprFallback';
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

    const newId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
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

    const newId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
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
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: easeApple }}
        className="min-h-screen bg-zinc-950 text-zinc-100 py-6 px-4"
      >
        <div className="max-w-xl mx-auto space-y-5">
          {/* Top Navigation Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={onExitSetup}
                className="p-2.5 rounded-full bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white hover:bg-zinc-800 transition cursor-pointer shrink-0"
                title="Save draft & return home"
              >
                <ArrowLeft className="w-5 h-5" />
              </motion.button>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                  New Round Robin
                </h1>
                <p className="text-xs text-zinc-400 truncate">
                  Add players, set your courts, and launch instantly.
                </p>
              </div>
            </div>

            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={handleSaveTemplateClick}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                templateSavedNotice
                  ? 'bg-lime-400/15 text-lime-300 border-lime-400/35'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-white/10 hover:border-lime-400/40'
              }`}
              title={
                draftPlayers.length === 0
                  ? 'Save current customization settings as a template'
                  : 'Save customization settings (with or without roster) as a template'
              }
            >
              {templateSavedNotice ? (
                <>
                  <Check className="w-3.5 h-3.5 text-lime-400" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5 text-lime-400" />
                  <span>Save Template</span>
                </>
              )}
            </motion.button>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm font-medium"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Elevated Setup Card */}
          <div className="bg-zinc-900/90 rounded-3xl border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl shadow-black/30">
            {/* Saved Templates Bar (Only visible when at least one template is saved) */}
            <SavedTemplatesBar onApplyTemplate={handleApplyTemplate} />

            {/* Session Title & Courts Stepper */}
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Session Name
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => onTitleChange(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-white/10 bg-zinc-950 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Courts
                </label>
                <div className="flex items-center border border-white/10 bg-zinc-950 rounded-2xl overflow-hidden h-[46px]">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() =>
                      onSettingsChange((s) => ({
                        ...s,
                        courts: Math.max(1, s.courts - 1),
                      }))
                    }
                    className="px-4 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer transition"
                  >
                    −
                  </motion.button>
                  <div className="flex-1 text-center font-bold text-sm text-white">
                    {settings.courts}
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() =>
                      onSettingsChange((s) => ({
                        ...s,
                        courts: Math.min(16, s.courts + 1),
                      }))
                    }
                    className="px-4 h-full hover:bg-white/5 font-bold text-zinc-300 cursor-pointer transition"
                  >
                    +
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Optional Custom Court Numbers */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Court Numbers{' '}
                  <span className="text-zinc-500 font-normal">(Optional)</span>
                </label>
                {isKotc && (
                  <span className="text-[11px] text-amber-300 font-medium">
                    1st court = Challenge Court
                  </span>
                )}
              </div>
              <input
                type="text"
                placeholder={`e.g. ${Array.from(
                  { length: settings.courts },
                  (_, i) => i + 4
                ).join(', ')} (defaults to 1–${settings.courts})`}
                value={courtNumbersInput}
                onChange={(e) => onCourtNumbersChange(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl border border-white/10 bg-zinc-950 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-lime-400"
              />
            </div>

            {/* Partner Format Segmented Pill */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Partner Format
              </label>
              <div className="grid grid-cols-2 gap-1 bg-zinc-950 p-1 rounded-2xl border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setNewName('');
                    setNewPartnerName('');
                    setNewDupr('');
                    onPartnerFormatChange('rotating');
                  }}
                  className={`py-2 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer ${
                    !isFixed
                      ? 'bg-zinc-800 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-zinc-200'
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
                  className={`py-2 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer ${
                    isFixed
                      ? 'bg-zinc-800 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-zinc-200'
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

              <motion.button
                whileHover={{ scale: canStart ? 1.01 : 1 }}
                whileTap={{ scale: canStart ? 0.98 : 1 }}
                type="button"
                disabled={loading || !canStart}
                onClick={() => handleStartRoundRobin(onSessionCreated)}
                className="w-full py-4 px-6 bg-lime-400 hover:bg-lime-300 disabled:opacity-40 disabled:hover:bg-lime-400 text-zinc-950 font-bold rounded-full shadow-lg shadow-lime-400/10 flex items-center justify-center gap-2 transition cursor-pointer"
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
              </motion.button>
            </div>
          </div>
        </div>
      </motion.div>
    </>
  );
}