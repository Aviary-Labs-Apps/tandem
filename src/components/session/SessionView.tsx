import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Eye, Share2, ShieldCheck } from 'lucide-react';
import {
  Player,
  SavedPair,
  SavedPlayer,
  ScoringFormat,
  TournamentSession,
} from '../../types';
import { LeaderboardRow } from '../../engine/matchmaker';
import { springSmooth } from '../../constants/ui';
import { getEffectiveMatchStatus } from '../../utils/scoring';
import { groupPlayersIntoFixedTeams } from '../../utils/teams';
import { PendingScoreOverride } from '../modals/ScoreOverrideModal';
import { ShareResultsModal } from '../modals/ShareResultsModal';
import { BugReportButton } from '../BugReportButton';
import { CourtsTab } from './CourtsTab';
import { StandingsTab } from './StandingsTab';
import { SessionPlayersTab } from './SessionPlayersTab';

interface SessionViewProps {
  session: TournamentSession;
  isHost: boolean;
  isCompleted: boolean;
  canEditScores: boolean;
  activeSessionMeId?: string;
  savedPlayers: SavedPlayer[];
  savedPairs: SavedPair[];
  leaderboard: LeaderboardRow[];
  playerLookup: Record<string, Player>;
  selectedRoundIdx: number;
  onSelectRoundIdx: (idx: number) => void;
  canUndo: boolean;
  onUndo: () => void;
  roundValidationError: string | null;
  confirmIncompleteRound: boolean;
  onSetConfirmIncompleteRound: (val: boolean) => void;
  onReturnHome: () => void;
  onOpenShareModal: () => void;
  onRequestEndSession: () => void;
  onUpdateScoring: (scoring: ScoringFormat) => void;
  onScoreChange: (
    roundIndex: number,
    matchId: string,
    team: 'A' | 'B',
    value: string
  ) => void;
  onRequestScoreOverride: (override: PendingScoreOverride) => void;
  onClearScoreOverride: (roundIndex: number, matchId: string) => void;
  onGenerateNextRound: (forceIncomplete: boolean) => void;
  onAddLatePlayer: (
    name: string,
    partnerName: string,
    dupr?: number
  ) => Promise<void> | void;
  onUpdateActiveRotating: (
    playerId: string,
    name: string,
    dupr?: number
  ) => Promise<void> | void;
  onUpdateActiveFixedTeam: (
    p1Id: string,
    p2Id: string,
    p1Name: string,
    p2Name: string,
    dupr?: number
  ) => Promise<void> | void;
  onToggleManualSavePlayer: (player: Player) => void;
  onToggleSaveFixedPair: (p1Name: string, p2Name: string, dupr?: number) => void;
  onClaimSessionPlayerAsMe: (player: Player) => void;
  onRequestRemoveSessionEntry: (player: Player) => void;
  onTogglePlayerActive: (player: Player) => void;
}

export function SessionView({
  session,
  isHost,
  isCompleted,
  canEditScores,
  activeSessionMeId,
  savedPlayers,
  savedPairs,
  leaderboard,
  playerLookup,
  selectedRoundIdx,
  onSelectRoundIdx,
  canUndo,
  onUndo,
  roundValidationError,
  confirmIncompleteRound,
  onSetConfirmIncompleteRound,
  onReturnHome,
  onOpenShareModal,
  onRequestEndSession,
  onUpdateScoring,
  onScoreChange,
  onRequestScoreOverride,
  onClearScoreOverride,
  onGenerateNextRound,
  onAddLatePlayer,
  onUpdateActiveRotating,
  onUpdateActiveFixedTeam,
  onToggleManualSavePlayer,
  onToggleSaveFixedPair,
  onClaimSessionPlayerAsMe,
  onRequestRemoveSessionEntry,
  onTogglePlayerActive,
}: SessionViewProps) {
  const [activeTab, setActiveTab] = useState<'courts' | 'standings' | 'players'>(
    session.status === 'completed' ? 'standings' : 'courts'
  );
  const [showShareResultsModal, setShowShareResultsModal] = useState(false);
  const prevStatusRef = useRef(session.status);

  useEffect(() => {
    if (prevStatusRef.current !== 'completed' && session.status === 'completed') {
      setActiveTab('standings');
    }
    prevStatusRef.current = session.status;
  }, [session.status]);

  const isFixedSession = session.settings.partnerFormat === 'fixed';
  const isKotcSession = session.settings.mode === 'king_of_the_court';
  const isEndlessSession =
    session.settings.roundMode === 'endless' || isKotcSession;

  const fixedTeams = useMemo(
    () => (isFixedSession ? groupPlayersIntoFixedTeams(session.players) : []),
    [isFixedSession, session.players]
  );

  const hasCompletedGames = leaderboard.some((row) => row.gamesPlayed > 0);
  const allScheduledMatchesFinal =
    !isEndlessSession &&
    session.rounds.length > 0 &&
    session.rounds.every(
      (r) =>
        r.matches.length > 0 &&
        r.matches.every(
          (m) =>
            getEffectiveMatchStatus(m, session.settings.scoring).status === 'final'
        )
    );
  const isSessionFinished = isCompleted || allScheduledMatchesFinal;

  const activeTeamsCount = fixedTeams.filter((t) => t.active).length;
  const activePlayersCount = session.players.filter((p) => p.active).length;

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
      <ShareResultsModal
        isOpen={showShareResultsModal}
        session={session}
        leaderboard={leaderboard}
        playerLookup={playerLookup}
        activeSessionMeId={activeSessionMeId}
        onClose={() => setShowShareResultsModal(false)}
      />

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
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={onOpenShareModal}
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
            <CourtsTab
              session={session}
              selectedRoundIdx={selectedRoundIdx}
              onSelectRoundIdx={onSelectRoundIdx}
              isHost={isHost}
              isCompleted={isCompleted}
              canEditScores={canEditScores}
              canUndo={canUndo}
              onUndo={onUndo}
              activeSessionMeId={activeSessionMeId}
              playerLookup={playerLookup}
              roundValidationError={roundValidationError}
              confirmIncompleteRound={confirmIncompleteRound}
              onSetConfirmIncompleteRound={onSetConfirmIncompleteRound}
              onUpdateScoring={onUpdateScoring}
              onScoreChange={onScoreChange}
              onRequestScoreOverride={onRequestScoreOverride}
              onClearScoreOverride={onClearScoreOverride}
              onGenerateNextRound={onGenerateNextRound}
              onRequestEndSession={onRequestEndSession}
              onViewStandings={() => setActiveTab('standings')}
            />
          )}

          {activeTab === 'standings' && (
            <StandingsTab
              leaderboard={leaderboard}
              activeSessionMeId={activeSessionMeId}
              isFinished={isSessionFinished}
              hasCompletedGames={hasCompletedGames}
              onOpenShareResults={() => setShowShareResultsModal(true)}
            />
          )}

          {activeTab === 'players' && (
            <SessionPlayersTab
              session={session}
              isHost={isHost && !isCompleted}
              activeSessionMeId={activeSessionMeId}
              savedPlayers={savedPlayers}
              savedPairs={savedPairs}
              onAddLatePlayer={onAddLatePlayer}
              onUpdateActiveRotating={onUpdateActiveRotating}
              onUpdateActiveFixedTeam={onUpdateActiveFixedTeam}
              onToggleManualSavePlayer={onToggleManualSavePlayer}
              onToggleSaveFixedPair={onToggleSaveFixedPair}
              onClaimSessionPlayerAsMe={onClaimSessionPlayerAsMe}
              onRequestRemoveSessionEntry={onRequestRemoveSessionEntry}
              onTogglePlayerActive={onTogglePlayerActive}
            />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}