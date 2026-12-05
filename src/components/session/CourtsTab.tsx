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
                      : 'bg-surface-container text-zinc-400 border-outline hover:text-white hover:border-zinc-500'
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
              <RotateCcw className="w-3.5 h-3.5 text-lime-400" />
              <span>Undo</span>
            </button>
          )}
        </div>

        {/* Active Scoring Rule Bar & Round Completion Counter */}
        <div
          className={`${m3Card} relative z-20 rounded-xl flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs`}
        >
          <div className="flex items-center gap-2">
            <Trophy className="w-3.5 h-3.5 text-lime-400 shrink-0" />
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
              <span className="font-semibold text-zinc-200">{activeRuleSpec.label}</span>
            )}
          </div>

        <span
          className={`font-mono tabular-nums text-[11px] font-semibold px-2.5 py-0.5 rounded-lg border ${
            finalizedCourtsCount === currentRound.matches.length &&
            currentRound.matches.length > 0
              ? 'bg-lime-400/12 text-lime-300 border-lime-400/35'
              : 'bg-surface-container-low text-zinc-400 border-outline-variant'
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
                  ? 'border-amber-400/50'
                  : isChallenge
                  ? 'border-amber-400/40'
                  : ''
              }`}
            >
              {/* Court Card Header */}
              <div className="px-4 py-2.5 border-b border-outline-variant flex items-center justify-between gap-2 bg-surface-container-low">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-lime-400">
                    Court {displayCourt}
                  </span>
                  {isChallenge && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-400/12 text-amber-300 border border-amber-400/35">
                      <Crown className="w-3 h-3" /> Challenge Court
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {hasLockedRule && (
                    <span className="text-[10px] font-semibold bg-surface-container-high border border-outline-variant px-2 py-0.5 rounded-lg text-zinc-400">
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
                        className="inline-flex items-center gap-1 text-[11px] font-semibold bg-lime-400/12 border border-lime-400/35 px-2 py-0.5 rounded-lg text-lime-300"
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
                        className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-400/12 border border-amber-400/35 px-2 py-0.5 rounded-lg text-amber-300"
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
                        className="text-[11px] font-semibold bg-surface-container-high border border-outline px-2 py-0.5 rounded-lg text-zinc-400"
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
                      ? 'bg-lime-400/12 border-lime-400/45'
                      : 'bg-surface-container-low border-outline-variant'
                  }`}
                >
                  <div className="space-y-1">
                    {servingTeam === 'A' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-300 bg-lime-400/12 border border-lime-400/30 px-2 py-0.5 rounded-md mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                        1st Serve
                      </span>
                    )}
                    {[pA1, pA2].map((p, idx) => {
                      const isMe = p && p.id === activeSessionMeId;
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`text-sm leading-none transition-colors ${
                              aWon ? 'text-white font-bold' : 'font-semibold text-zinc-200'
                            }`}
                          >
                            {p?.name || 'Unknown'}
                          </span>
                          {isMe && (
                            <span className="inline-flex items-center leading-none text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.5 rounded-md">
                              You
                            </span>
                          )}
                          {p?.dupr !== undefined && (
                            <span className="inline-flex items-center leading-none text-[11px] font-mono tabular-nums bg-surface-container-high border border-outline-variant text-zinc-400 px-1.5 py-0.5 rounded-md">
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
                    className={`w-14 h-12 text-center text-xl font-bold font-mono tabular-nums rounded-xl border bg-surface-container-high text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 disabled:opacity-75 transition-colors ${
                      isMatchInvalid
                        ? 'border-amber-400/60 focus:border-amber-400 focus:ring-amber-400'
                        : 'border-outline focus:border-lime-400 focus:ring-lime-400'
                    }`}
                  />
                </div>

                {/* Team B Surface */}
                <div
                  className={`flex items-center justify-between p-3 rounded-xl border transition-colors duration-200 ${
                    bWon
                      ? 'bg-lime-400/12 border-lime-400/45'
                      : 'bg-surface-container-low border-outline-variant'
                  }`}
                >
                  <div className="space-y-1">
                    {servingTeam === 'B' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-300 bg-lime-400/12 border border-lime-400/30 px-2 py-0.5 rounded-md mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                        1st Serve
                      </span>
                    )}
                    {[pB1, pB2].map((p, idx) => {
                      const isMe = p && p.id === activeSessionMeId;
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`text-sm leading-none transition-colors ${
                              bWon ? 'text-white font-bold' : 'font-semibold text-zinc-200'
                            }`}
                          >
                            {p?.name || 'Unknown'}
                          </span>
                          {isMe && (
                            <span className="inline-flex items-center leading-none text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.5 rounded-md">
                              You
                            </span>
                          )}
                          {p?.dupr !== undefined && (
                            <span className="inline-flex items-center leading-none text-[11px] font-mono tabular-nums bg-surface-container-high border border-outline-variant text-zinc-400 px-1.5 py-0.5 rounded-md">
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
                    className={`w-14 h-12 text-center text-xl font-bold font-mono tabular-nums rounded-xl border bg-surface-container-high text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 disabled:opacity-75 transition-colors ${
                      isMatchInvalid
                        ? 'border-amber-400/60 focus:border-amber-400 focus:ring-amber-400'
                        : 'border-outline focus:border-lime-400 focus:ring-lime-400'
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
                      className="px-3 py-2 rounded-xl bg-lime-400/12 border border-lime-400/35 text-[11px] text-lime-200 flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-lime-300 shrink-0" />
                        <span>Rule overridden • Score counts as final</span>
                      </span>
                      {canEditScores && (
                        <button
                          type="button"
                          onClick={() =>
                            handleClearScoreOverride(selectedRoundIdx, match.id)
                          }
                          className="shrink-0 text-[11px] font-semibold text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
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
                      className="px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/35 text-[11px] font-medium text-amber-200 space-y-2"
                    >
                      <div className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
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
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 font-semibold transition-colors cursor-pointer"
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
                      className="px-3 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant text-[11px] text-zinc-400 flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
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
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-container-high hover:bg-lime-400/15 border border-outline hover:border-lime-400/40 text-zinc-300 hover:text-lime-300 font-semibold transition-colors cursor-pointer"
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
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mr-1">
            Sitting Out:
          </span>
          {currentRound.byes.map((id) => (
            <span
              key={id}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                id === activeSessionMeId
                  ? 'bg-lime-400/12 border-lime-400/35 text-lime-300'
                  : 'bg-surface-container-high border-outline text-zinc-200'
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
        <div className={`${m3Card} p-4 border-lime-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-lime-400 shrink-0" />
            <div>
              <p className="text-sm font-bold text-white">Round Robin Ended</p>
              <p className="text-xs text-zinc-400">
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
      {!isCompleted && isHost && selectedRoundIdx === session.rounds.length - 1 && (
        <div className="space-y-2.5">
          <AnimatePresence>
            {roundValidationError && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={transitionMaterialStandard}
                className="p-3.5 rounded-xl bg-amber-400/10 border border-amber-400/35 text-amber-200 text-xs font-medium flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>{roundValidationError}</span>
              </motion.div>
            )}

            {confirmIncompleteRound && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={transitionMaterialStandard}
                className={`${m3Card} p-4 border-amber-400/40 space-y-3`}
              >
                <div className="flex items-start gap-2.5 text-xs text-zinc-200">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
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

          <button
            type="button"
            onClick={() => handleGenerateNextRound(false)}
            className={`${m3ButtonPrimary} w-full py-3.5 px-6 flex items-center justify-center`}
          >
            Generate Round {session.rounds.length + 1}
          </button>

          {isEndlessSession && (
            <button
              type="button"
              onClick={() => setShowEndSessionModal(true)}
              className={`${m3ButtonOutlined} w-full py-3 px-5 rounded-full text-sm text-zinc-300 hover:text-white flex items-center justify-center gap-2`}
            >
              <Flag className="w-4 h-4 text-zinc-400" />
              <span>End Round Robin</span>
            </button>
          )}
        </div>
      )}
      </motion.div>
    </>
  );
}