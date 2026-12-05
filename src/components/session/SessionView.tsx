import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Eye,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { springSmooth } from '../../constants/ui';
import { useMatchTemplatesActions } from '../../context/MatchTemplatesContext';
import { useTournamentSessionContext } from '../../context/TournamentSessionContext';
import {
  getScoringRuleSpec,
  isSessionFinished as checkSessionFinished,
} from '../../utils/scoring';
import { groupPlayersIntoFixedTeams } from '../../utils/teams';
import { ScoreOverrideModal } from '../modals/ScoreOverrideModal';
import { SessionRemovalModal } from '../modals/ConfirmationModals';
import { EndSessionModal } from '../modals/EndSessionModal';
import { SaveTemplateModal } from '../modals/SaveTemplateModal';
import { BugReportButton } from '../BugReportButton';
import { useDeferredMount } from '../../hooks/useDeferredMount';

const ShareSessionModal = lazy(() =>
  import('../modals/ShareSessionModal').then((m) => ({
    default: m.ShareSessionModal,
  })),
);

const ShareResultsModal = lazy(() =>
  import('../modals/ShareResultsModal').then((m) => ({
    default: m.ShareResultsModal,
  })),
);
import { CourtsTab } from './CourtsTab';
import { StandingsTab } from './StandingsTab';
import { SessionPlayersTab } from './SessionPlayersTab';

interface SessionViewProps {
  onReturnHome: () => void;
}

export function SessionView({ onReturnHome }: SessionViewProps) {
  const { handleSaveMatchTemplate } = useMatchTemplatesActions();
  const {
    session,
    isHost,
    isSessionCompleted: isCompleted,
    activeSessionMeId,
    leaderboard,
    playerLookup,
    showEndSessionModal,
    setShowEndSessionModal,
    pendingScoreOverride,
    setPendingScoreOverride,
    pendingSessionRemoval,
    setPendingSessionRemoval,
    handleConfirmScoreOverride,
    handleEndSession,
    handleTogglePlayerActive,
    handleConfirmRemoveSessionEntry,
  } = useTournamentSessionContext();

  const [activeTab, setActiveTab] = useState<'courts' | 'standings' | 'players'>(
    session?.status === 'completed' ? 'standings' : 'courts'
  );
  const [showShareModal, setShowShareModal] = useState(false);
  const [showShareResultsModal, setShowShareResultsModal] = useState(false);
  const mountShareModal = useDeferredMount(showShareModal);
  const mountShareResultsModal = useDeferredMount(showShareResultsModal);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [templateSavedNotice, setTemplateSavedNotice] = useState(false);
  const prevStatusRef = useRef(session?.status);

  useEffect(() => {
    if (!session) return;
    if (prevStatusRef.current !== 'completed' && session.status === 'completed') {
      setActiveTab('standings');
    }
    prevStatusRef.current = session.status;
  }, [session]);

  useEffect(() => {
    if (!templateSavedNotice) return;
    const timer = window.setTimeout(() => setTemplateSavedNotice(false), 2400);
    return () => window.clearTimeout(timer);
  }, [templateSavedNotice]);

  const isFixedSession = session?.settings.partnerFormat === 'fixed';

  const fixedTeams = useMemo(
    () =>
      isFixedSession && session
        ? groupPlayersIntoFixedTeams(session.players)
        : [],
    [isFixedSession, session]
  );

  if (!session) return null;

  const isKotcSession = session.settings.mode === 'king_of_the_court';
  const hasCompletedGames = leaderboard.some((row) => row.gamesPlayed > 0);
  const isSessionFinished = checkSessionFinished(session);

  const activeTeamsCount = fixedTeams.filter((t) => t.active).length;
  const activePlayersCount = session.players.filter((p) => p.active).length;
  const shareUrl = `${window.location.origin}${window.location.pathname}?code=${session.code}`;

  const tabs = [
    { id: 'courts' as const, label: `Courts (${session.rounds.length})` },
    { id: 'standings' as const, label: 'Leaderboard' },
    {
      id: 'players' as const,
      label: isFixedSession
        ? `Teams (${fixedTeams.length})`
        : `Players (${session.players.length})`,
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-28">
      <ScoreOverrideModal
        pendingOverride={pendingScoreOverride}
        ruleShortLabel={getScoringRuleSpec(session.settings.scoring).shortLabel}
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

      <SaveTemplateModal
        isOpen={showSaveTemplateModal}
        defaultName={session.title}
        settings={session.settings}
        players={session.players}
        onClose={() => setShowSaveTemplateModal(false)}
        onConfirmSave={(params) => {
          handleSaveMatchTemplate(params);
          setTemplateSavedNotice(true);
        }}
      />

      {mountShareModal && (
        <Suspense fallback={null}>
          <ShareSessionModal
            isOpen={showShareModal}
            sessionCode={session.code}
            shareUrl={shareUrl}
            onClose={() => setShowShareModal(false)}
          />
        </Suspense>
      )}

      {mountShareResultsModal && (
        <Suspense fallback={null}>
          <ShareResultsModal
            isOpen={showShareResultsModal}
            session={session}
            leaderboard={leaderboard}
            playerLookup={playerLookup}
            activeSessionMeId={activeSessionMeId}
            onClose={() => setShowShareResultsModal(false)}
          />
        </Suspense>
      )}

      {/* Frosted Apple/Material Sticky App Bar */}
      <header className="sticky top-0 z-20 bg-zinc-950/80 backdrop-blur-xl border-b border-white/10 px-4 pt-3.5 pb-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={onReturnHome}
              className="p-2 -ml-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="Back to Tandem Home"
            >
              <ArrowLeft className="w-5 h-5" />
            </motion.button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-white text-base sm:text-lg tracking-tight truncate">
                  {session.title}
                </h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-lime-400/15 text-lime-300 border border-lime-400/30">
                  {session.code}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5">
                {isHost ? (
                  <span className="inline-flex items-center gap-1 text-lime-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" /> Host
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <Eye className="w-3.5 h-3.5" /> Live Viewer
                  </span>
                )}
                {isCompleted && (
                  <>
                    <span className="text-zinc-600">•</span>
                    <span className="inline-flex items-center gap-1 text-lime-300 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Final
                    </span>
                  </>
                )}
                <span className="text-zinc-600">•</span>
                <span>
                  {isFixedSession
                    ? `${activeTeamsCount} active team${
                        activeTeamsCount === 1 ? '' : 's'
                      }`
                    : `${activePlayersCount} active`}
                </span>
                {isKotcSession && (
                  <>
                    <span className="text-zinc-600">•</span>
                    <span className="text-amber-300 font-medium">King of the Court</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <BugReportButton variant="header" />
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => setShowSaveTemplateModal(true)}
              className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-full border transition cursor-pointer shrink-0 ${
                templateSavedNotice
                  ? 'bg-lime-400/15 text-lime-300 border-lime-400/35'
                  : 'bg-white/5 hover:bg-white/10 text-zinc-200 border-white/10 hover:border-lime-400/40'
              }`}
              title="Save this session as a reusable match template"
              aria-label="Save as template"
            >
              {templateSavedNotice ? (
                <>
                  <Check className="w-4 h-4 text-lime-400" />
                  <span className="hidden sm:inline">Saved</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4 text-lime-400" />
                  <span className="hidden sm:inline">Template</span>
                </>
              )}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 text-white text-sm font-medium px-3.5 py-2 rounded-full border border-white/10 transition cursor-pointer shrink-0"
            >
              <Share2 className="w-4 h-4 text-lime-400" />
              <span>Share</span>
            </motion.button>
          </div>
        </div>

        {/* Spring-Animated Segmented Pill Navigation */}
        <div className="max-w-3xl mx-auto grid grid-cols-3 gap-1 bg-zinc-900/90 p-1 rounded-full border border-white/10 mt-3.5 relative">
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-1.5 text-xs sm:text-sm font-semibold rounded-full transition-colors cursor-pointer z-10 ${
                  isSelected ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isSelected && (
                  <motion.div
                    layoutId="activeTabPill"
                    transition={springSmooth}
                    className="absolute inset-0 bg-zinc-800 rounded-full shadow-sm border border-white/10 -z-10"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5">
        <AnimatePresence mode="wait">
          {activeTab === 'courts' && (
            <CourtsTab onViewStandings={() => setActiveTab('standings')} />
          )}

          {activeTab === 'standings' && (
            <StandingsTab
              isFinished={isSessionFinished}
              hasCompletedGames={hasCompletedGames}
              onOpenShareResults={() => setShowShareResultsModal(true)}
            />
          )}

          {activeTab === 'players' && <SessionPlayersTab />}
        </AnimatePresence>
      </main>
    </div>
  );
}