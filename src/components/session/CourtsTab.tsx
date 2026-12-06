import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Flag,
  Info,
  RotateCcw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { ScoringFormat } from '../../types';
import {
  SCORING_OPTIONS,
  easeMaterialStandard,
  transitionMaterialStandard,
} from '../../constants/ui';
import { useTournamentSessionContext } from '../../context/TournamentSessionContext';
import {
  getEffectiveMatchStatus,
  getMatchScoringFormat,
  getScoringRuleSpec,
  isEndlessSession as checkEndlessSession,
  isSessionFinished as checkSessionFinished,
} from '../../utils/scoring';
import { ScoringChangeModal } from '../modals/ScoringChangeModal';
import { CustomSelect } from '../ui/CustomSelect';
import {
  m3ButtonOutlined,
  m3ButtonPrimary,
  m3ButtonTonal,
  m3Card,
  m3FilterChip,
} from '../ui/surfaces';

interface CourtsTabProps {
  onViewStandings: () => void;
}

export function CourtsTab({ onViewStandings }: CourtsTabProps) {
  const {
    session,
    selectedRoundIdx,
    setSelectedRoundIdx,
    isHost,
    isSessionCompleted: isCompleted,
    canEditScores,
    sessionHistory,
    handleUndoSessionAction,
    activeSessionMeId,
    playerLookup,
    roundValidationError,
    confirmIncompleteRound,
    setConfirmIncompleteRound,
    handleUpdateSessionScoring,
    handleScoreChange,
    setPendingScoreOverride,
    handleClearScoreOverride,
    handleGenerateNextRound,
    setShowEndSessionModal,
  } = useTournamentSessionContext();

  const roundsScrollRef = useRef<HTMLDivElement | null>(null);
  const roundButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const [isScoringMenuOpen, setIsScoringMenuOpen] = useState(false);
  const [pendingScoringChange, setPendingScoringChange] =
    useState<ScoringFormat | null>(null);

  const roundsCount = session?.rounds.length ?? 0;

  useEffect(() => {
    setIsScoringMenuOpen(false);
  }, [selectedRoundIdx, isCompleted, isHost]);

  useEffect(() => {
    const container = roundsScrollRef.current;
    if (!container || roundsCount === 0) return;

    const frameId = requestAnimationFrame(() => {
      if (selectedRoundIdx === roundsCount - 1 && roundsCount > 1) {
        container.scrollTo({
          left: container.scrollWidth,
          behavior: 'smooth',
        });
      } else if (selectedRoundIdx > 0) {
        roundButtonRefs.current[selectedRoundIdx]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest',
        });
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [selectedRoundIdx, roundsCount]);

  if (!session) return null;

  const currentRound = session.rounds[selectedRoundIdx];
  if (!currentRound) return null;

  const canUndo = sessionHistory.length > 0;
  const isKotcSession = session.settings.mode === 'king_of_the_court';
  const isEndlessSession = checkEndlessSession(session);
  const isScheduledFinished = !isEndlessSession && checkSessionFinished(session);
  const isViewingLastRound = selectedRoundIdx === session.rounds.length - 1;
  const activeRuleSpec = getScoringRuleSpec(session.settings.scoring);

  const finalizedCourtsCount = currentRound.matches.filter(
    (m) => getEffectiveMatchStatus(m, session.settings.scoring).status === 'final'
  ).length;

  const handleSelectScoringOption = (nextScoring: ScoringFormat) => {
    if (nextScoring === session.settings.scoring) {
      return;
    }
    setPendingScoringChange(nextScoring);
  };

  const handleConfirmScoringChange = () => {
    if (!pendingScoringChange) return;
    const nextScoring = pendingScoringChange;
    setPendingScoringChange(null);
    void handleUpdateSessionScoring(nextScoring);
  };

  return (
    <>
      <ScoringChangeModal
        currentScoring={session.settings.scoring}
        pendingScoring={pendingScoringChange}
        onClose={() => setPendingScoringChange(null)}
        onConfirm={handleConfirmScoringChange}
      />

      <motion.div
        key={`courts-${selectedRoundIdx}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={transitionMaterialStandard}
        className="space-y-4"
      >
        {/* Round Selector Chips + Host Undo */}
        <div className="flex items-center justify-between gap-2">
          <div
            ref={roundsScrollRef}
            className="min-w-0 flex-1 flex items-center gap-2 overflow-x-auto pb-1"
          >
            {session.rounds.map((r, idx) => {
              const active = selectedRoundIdx === idx;
              return (
                <button
                  key={r.roundNumber}
                  ref={(el) => {
                    roundButtonRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setSelectedRoundIdx(idx)}
                  className={`${m3FilterChip} px-3.5 py-1.5 whitespace-nowrap ${
                    active
                      ? 'bg-lime-400 text-zinc-950 border-lime-400'
                      : 'bg-surface-container text-ink-muted border-outline hover:text-ink-strong hover:border-outline-strong'
                  }`}
                >
                  Round {r.roundNumber}
                </button>
              );
            })}
          </div>

          {isHost && canUndo && (
            <button
              type="button"
              onClick={handleUndoSessionAction}
              className={`${m3ButtonOutlined} shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs`}
              title="Undo last score, round, or roster change"
            >
              <RotateCcw className="w-3.5 h-3.5 text-accent-icon" />
              <span>Undo</span>
            </button>
          )}
        </div>

        {/* Active Scoring Rule Bar & Round Completion Counter */}
        <div
          className={`${m3Card} relative z-20 rounded-xl flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs`}
        >
          <div className="flex items-center gap-2">
            <Trophy className="w-3.5 h-3.5 text-accent-icon shrink-0" />
            {isHost && !isCompleted ? (
              <CustomSelect
                variant="compact"
                ariaLabel="Active scoring format"
                value={session.settings.scoring}
                options={SCORING_OPTIONS}
                isOpen={isScoringMenuOpen}
                onOpenChange={setIsScoringMenuOpen}
                onChange={handleSelectScoringOption}
              />
            ) : (
              <span className="font-semibold text-ink-secondary">{activeRuleSpec.label}</span>
            )}
          </div>

        <span
          className={`font-mono tabular-nums text-[11px] font-semibold px-2.5 py-0.5 rounded-lg border ${
            finalizedCourtsCount === currentRound.matches.length &&
            currentRound.matches.length > 0
              ? 'bg-accent/12 text-accent-ink border-accent/35'
              : 'bg-surface-container-low text-ink-muted border-outline-variant'
          }`}
        >
          {finalizedCourtsCount}/{currentRound.matches.length} Final
        </span>
      </div>

      {/* Staggered Elevated Court Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2">
        {currentRound.matches.map((match, matchIdx) => {
          const pA1 = playerLookup[match.teamA[0]];
          const pA2 = playerLookup[match.teamA[1]];
          const pB1 = playerLookup[match.teamB[0]];
          const pB2 = playerLookup[match.teamB[1]];

          const matchScoring = getMatchScoringFormat(
            match,
            session.settings.scoring
          );
          const matchRuleSpec = getScoringRuleSpec(matchScoring);
          const hasLockedRule =
            Boolean(match.scoring) && match.scoring !== session.settings.scoring;
          const scoreValidation = getEffectiveMatchStatus(
            match,
            session.settings.scoring
          );
          const isMatchFinal = scoreValidation.status === 'final';
          const isMatchOverridden =
            scoreValidation.status === 'final' && Boolean(scoreValidation.overridden);
          const isMatchInvalid = scoreValidation.status === 'invalid';
          const isMatchInProgress = scoreValidation.status === 'in_progress';

          const canTriggerOverride =
            canEditScores &&
            !isMatchFinal &&
            match.scoreA !== null &&
            match.scoreB !== null &&
            match.scoreA !== match.scoreB;

          const aWon =
            isMatchFinal &&
            match.scoreA !== null &&
            match.scoreB !== null &&
            match.scoreA > match.scoreB;
          const bWon =
            isMatchFinal &&
            match.scoreA !== null &&
            match.scoreB !== null &&
            match.scoreB > match.scoreA;

          const servingTeam = match.firstServe || 'A';
          const displayCourt =
            match.courtLabel ||
            session.settings.courtLabels?.[match.court - 1] ||
            String(match.court);
          const isChallenge =
            match.isChallengeCourt ?? (isKotcSession && matchIdx === 0);

          const teamANames = `${pA1?.name || 'Unknown'} & ${pA2?.name || 'Unknown'}`;
          const teamBNames = `${pB1?.name || 'Unknown'} & ${pB2?.name || 'Unknown'}`;

          return (
            <motion.div
              key={match.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                delay: matchIdx * 0.03,
                ease: easeMaterialStandard,
              }}
              className={`${m3Card} overflow-hidden transition-colors ${
                isMatchInvalid
                  ? 'border-warning/50'
                  : isChallenge
                  ? 'border-warning/40'
                  : ''
              }`}
            >
              {/* Court Card Header */}
              <div className="px-4 py-2.5 border-b border-outline-variant flex items-center justify-between gap-2 bg-surface-container-low">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-accent-icon">
                    Court {displayCourt}
                  </span>
                  {isChallenge && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-warning/12 text-warning-ink border border-warning/35">
                      <Crown className="w-3 h-3" /> Challenge Court
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {hasLockedRule && (
                    <span className="text-[10px] font-semibold bg-surface-container-high border border-outline-variant px-2 py-0.5 rounded-lg text-ink-muted">
                      {matchRuleSpec.shortLabel}
                    </span>
                  )}
                  <AnimatePresence mode="wait">
                    {isMatchFinal && (
                      <motion.span
                        key={isMatchOverridden ? 'final-override' : 'final'}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={transitionMaterialStandard}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold bg-accent/12 border border-accent/35 px-2 py-0.5 rounded-lg text-accent-ink"
                      >
                        {isMatchOverridden && <ShieldCheck className="w-3 h-3" />}
                        <span>{isMatchOverridden ? 'Final • Override' : 'Final'}</span>
                      </motion.span>
                    )}
                    {isMatchInvalid && (
                      <motion.span
                        key="invalid"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={transitionMaterialStandard}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold bg-warning/12 border border-warning/35 px-2 py-0.5 rounded-lg text-warning-ink"
                      >
                        <AlertTriangle className="w-3 h-3" /> Check Score
                      </motion.span>
                    )}
                    {isMatchInProgress && (
                      <motion.span
                        key="progress"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={transitionMaterialStandard}
                        className="text-[11px] font-semibold bg-surface-container-high border border-outline px-2 py-0.5 rounded-lg text-ink-muted"
                      >
                        In Progress
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="p-3.5 space-y-2.5">
                {/* Team A Surface */}
                <div
                  className={`flex items-center justify-between p-3 rounded-xl border transition-colors duration-200 ${
                    aWon
                      ? 'bg-accent/12 border-accent/45'
                      : 'bg-surface-container-low border-outline-variant'
                  }`}
                >
                  <div className="space-y-1">
                    {servingTeam === 'A' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent-ink bg-accent/12 border border-accent/30 px-2 py-0.5 rounded-md mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent-icon" />
                        1st Serve
                      </span>
                    )}
                    {[pA1, pA2].map((p, idx) => {
                      const isMe = p && p.id === activeSessionMeId;
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`text-sm leading-none transition-colors ${
                              aWon ? 'text-ink-strong font-bold' : 'font-semibold text-ink-secondary'
                            }`}
                          >
                            {p?.name || 'Unknown'}
                          </span>
                          {isMe && (
                            <span className="inline-flex items-center leading-none text-[10px] font-bold uppercase tracking-wider bg-accent/20 text-accent-ink border border-accent/35 px-1.5 py-0.5 rounded-md">
                              You
                            </span>
                          )}
                          {p?.dupr !== undefined && (
                            <span className="inline-flex items-center leading-none text-[11px] font-mono tabular-nums bg-surface-container-high border border-outline-variant text-ink-muted px-1.5 py-0.5 rounded-md">
                              {p.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={matchRuleSpec.winBy2 ? 99 : matchRuleSpec.target}
                    disabled={!canEditScores}
                    placeholder="–"
                    value={match.scoreA ?? ''}
                    onChange={(e) =>
                      handleScoreChange(
                        selectedRoundIdx,
                        match.id,
                        'A',
                        e.target.value
                      )
                    }
                    className={`w-14 h-12 text-center text-xl font-bold font-mono tabular-nums rounded-xl border bg-surface-floating text-ink-strong placeholder:text-ink-subtle focus:outline-none focus:ring-1 disabled:opacity-75 transition-colors ${
                      isMatchInvalid
                        ? 'border-warning/60 focus:border-warning focus:ring-warning'
                        : 'border-outline focus:border-accent focus:ring-accent'
                    }`}
                  />
                </div>

                {/* Team B Surface */}
                <div
                  className={`flex items-center justify-between p-3 rounded-xl border transition-colors duration-200 ${
                    bWon
                      ? 'bg-accent/12 border-accent/45'
                      : 'bg-surface-container-low border-outline-variant'
                  }`}
                >
                  <div className="space-y-1">
                    {servingTeam === 'B' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent-ink bg-accent/12 border border-accent/30 px-2 py-0.5 rounded-md mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent-icon" />
                        1st Serve
                      </span>
                    )}
                    {[pB1, pB2].map((p, idx) => {
                      const isMe = p && p.id === activeSessionMeId;
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`text-sm leading-none transition-colors ${
                              bWon ? 'text-ink-strong font-bold' : 'font-semibold text-ink-secondary'
                            }`}
                          >
                            {p?.name || 'Unknown'}
                          </span>
                          {isMe && (
                            <span className="inline-flex items-center leading-none text-[10px] font-bold uppercase tracking-wider bg-accent/20 text-accent-ink border border-accent/35 px-1.5 py-0.5 rounded-md">
                              You
                            </span>
                          )}
                          {p?.dupr !== undefined && (
                            <span className="inline-flex items-center leading-none text-[11px] font-mono tabular-nums bg-surface-container-high border border-outline-variant text-ink-muted px-1.5 py-0.5 rounded-md">
                              {p.dupr.toFixed(2)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={matchRuleSpec.winBy2 ? 99 : matchRuleSpec.target}
                    disabled={!canEditScores}
                    placeholder="–"
                    value={match.scoreB ?? ''}
                    onChange={(e) =>
                      handleScoreChange(
                        selectedRoundIdx,
                        match.id,
                        'B',
                        e.target.value
                      )
                    }
                    className={`w-14 h-12 text-center text-xl font-bold font-mono tabular-nums rounded-xl border bg-surface-floating text-ink-strong placeholder:text-ink-subtle focus:outline-none focus:ring-1 disabled:opacity-75 transition-colors ${
                      isMatchInvalid
                        ? 'border-warning/60 focus:border-warning focus:ring-warning'
                        : 'border-outline focus:border-accent focus:ring-accent'
                    }`}
                  />
                </div>

                {/* Rule Validation & Manual Override Controls */}
                <AnimatePresence initial={false}>
                  {isMatchOverridden && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={transitionMaterialStandard}
                      className="px-3 py-2 rounded-xl bg-accent/12 border border-accent/35 text-[11px] text-accent-ink flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-accent-icon shrink-0" />
                        <span>Rule overridden • Score counts as final</span>
                      </span>
                      {canEditScores && (
                        <button
                          type="button"
                          onClick={() =>
                            handleClearScoreOverride(selectedRoundIdx, match.id)
                          }
                          className="shrink-0 text-[11px] font-semibold text-ink-tertiary hover:text-ink-strong underline underline-offset-2 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </motion.div>
                  )}

                  {scoreValidation.status === 'invalid' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={transitionMaterialStandard}
                      className="px-3 py-2 rounded-xl bg-warning/10 border border-warning/35 text-[11px] font-medium text-warning-ink-soft space-y-2"
                    >
                      <div className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-warning-ink shrink-0 mt-0.5" />
                        <span>{scoreValidation.message}</span>
                      </div>
                      {canTriggerOverride &&
                        match.scoreA !== null &&
                        match.scoreB !== null && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingScoreOverride({
                                  roundIndex: selectedRoundIdx,
                                  matchId: match.id,
                                  courtDisplay: displayCourt,
                                  teamANames,
                                  teamBNames,
                                  scoreA: match.scoreA!,
                                  scoreB: match.scoreB!,
                                  ruleShortLabel: matchRuleSpec.shortLabel,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-warning/20 hover:bg-warning/30 border border-warning/40 text-warning-ink-soft font-semibold transition-colors cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span>Override &amp; Finalize</span>
                            </button>
                          </div>
                        )}
                    </motion.div>
                  )}

                  {scoreValidation.status === 'in_progress' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={transitionMaterialStandard}
                      className="px-3 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant text-[11px] text-ink-muted flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                        <span>{scoreValidation.message}</span>
                      </span>
                      {canTriggerOverride &&
                        match.scoreA !== null &&
                        match.scoreB !== null && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingScoreOverride({
                                roundIndex: selectedRoundIdx,
                                matchId: match.id,
                                courtDisplay: displayCourt,
                                teamANames,
                                teamBNames,
                                scoreA: match.scoreA!,
                                scoreB: match.scoreB!,
                                ruleShortLabel: matchRuleSpec.shortLabel,
                              })
                            }
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-container-high hover:bg-accent/15 border border-outline hover:border-accent/40 text-ink-tertiary hover:text-accent-ink font-semibold transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>Override</span>
                          </button>
                        )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Sitting Out / On Deck Card */}
      {currentRound.byes.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transitionMaterialStandard}
          className={`${m3Card} rounded-xl p-3.5 flex flex-wrap items-center gap-2`}
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted mr-1">
            Sitting Out:
          </span>
          {currentRound.byes.map((id) => (
            <span
              key={id}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                id === activeSessionMeId
                  ? 'bg-accent/12 border-accent/35 text-accent-ink'
                  : 'bg-surface-container-high border-outline text-ink-secondary'
              }`}
            >
              {playerLookup[id]?.name}
              {id === activeSessionMeId ? ' (You)' : ''}
            </span>
          ))}
        </motion.div>
      )}

      {/* Completed Session Banner */}
      {isCompleted && (
        <div className={`${m3Card} p-4 border-accent/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-accent-icon shrink-0" />
            <div>
              <p className="text-sm font-bold text-ink-strong">Round Robin Ended</p>
              <p className="text-xs text-ink-muted">
                Scores are locked and final standings are ready.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewStandings}
            className={`${m3ButtonPrimary} shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>View Final Leaderboard</span>
          </button>
        </div>
      )}

      {/* Host Next Round & End Session Controls */}
      {!isCompleted && isHost && (
        <div className="space-y-2.5">
          {isViewingLastRound && (
            <AnimatePresence>
              {roundValidationError && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={transitionMaterialStandard}
                  className="p-3.5 rounded-xl bg-warning/10 border border-warning/35 text-warning-ink-soft text-xs font-medium flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
                  <span>{roundValidationError}</span>
                </motion.div>
              )}

              {confirmIncompleteRound && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={transitionMaterialStandard}
                  className={`${m3Card} p-4 border-warning/40 space-y-3`}
                >
                  <div className="flex items-start gap-2.5 text-xs text-ink-secondary">
                    <AlertTriangle className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
                    <span>
                      Not all courts in Round {session.rounds.length} have reached a final
                      score ({activeRuleSpec.shortLabel}). Generate Round{' '}
                      {session.rounds.length + 1} anyway?
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmIncompleteRound(false)}
                      className={`${m3ButtonTonal} flex-1 py-2 px-3 text-xs`}
                    >
                      Keep Scoring
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateNextRound(true)}
                      className="flex-1 py-2 px-3 rounded-full bg-amber-400 hover:bg-amber-300 text-xs font-bold text-zinc-950 transition-colors cursor-pointer"
                    >
                      Generate Anyway
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {isEndlessSession && isViewingLastRound && (
            <button
              type="button"
              onClick={() => handleGenerateNextRound(false)}
              className={`${m3ButtonPrimary} w-full py-3.5 px-6 flex items-center justify-center`}
            >
              Generate Round {session.rounds.length + 1}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowEndSessionModal(true)}
            className={
              isScheduledFinished
                ? `${m3ButtonPrimary} w-full py-3.5 px-6 flex items-center justify-center gap-2`
                : `${m3ButtonOutlined} w-full py-3 px-5 rounded-full text-sm text-ink-tertiary hover:text-ink-strong flex items-center justify-center gap-2`
            }
          >
            <Flag
              className={`w-4 h-4 ${isScheduledFinished ? '' : 'text-ink-muted'}`}
            />
            <span>End Round Robin</span>
          </button>

          {!isEndlessSession && isViewingLastRound && (
            <button
              type="button"
              onClick={() => handleGenerateNextRound(false)}
              className={`${m3ButtonTonal} w-full py-3 px-5 text-sm`}
            >
              Add Bonus Round (Round {session.rounds.length + 1})
            </button>
          )}
        </div>
      )}
      </motion.div>
    </>
  );
}