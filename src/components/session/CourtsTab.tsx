import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Crown,
  Flag,
  Info,
  RotateCcw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { Player, ScoringFormat, TournamentSession } from '../../types';
import { easeApple } from '../../constants/ui';
import {
  getEffectiveMatchStatus,
  getScoringRuleSpec,
} from '../../utils/scoring';
import { PendingScoreOverride } from '../modals/ScoreOverrideModal';

interface CourtsTabProps {
  session: TournamentSession;
  selectedRoundIdx: number;
  onSelectRoundIdx: (idx: number) => void;
  isHost: boolean;
  isCompleted: boolean;
  canEditScores: boolean;
  canUndo: boolean;
  onUndo: () => void;
  activeSessionMeId?: string;
  playerLookup: Record<string, Player>;
  roundValidationError: string | null;
  confirmIncompleteRound: boolean;
  onSetConfirmIncompleteRound: (val: boolean) => void;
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
  onRequestEndSession: () => void;
  onViewStandings: () => void;
}

export function CourtsTab({
  session,
  selectedRoundIdx,
  onSelectRoundIdx,
  isHost,
  isCompleted,
  canEditScores,
  canUndo,
  onUndo,
  activeSessionMeId,
  playerLookup,
  roundValidationError,
  confirmIncompleteRound,
  onSetConfirmIncompleteRound,
  onUpdateScoring,
  onScoreChange,
  onRequestScoreOverride,
  onClearScoreOverride,
  onGenerateNextRound,
  onRequestEndSession,
  onViewStandings,
}: CourtsTabProps) {
  const roundsScrollRef = useRef<HTMLDivElement | null>(null);
  const roundButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  useEffect(() => {
    const container = roundsScrollRef.current;
    if (!container) return;

    const frameId = requestAnimationFrame(() => {
      if (
        selectedRoundIdx === session.rounds.length - 1 &&
        session.rounds.length > 1
      ) {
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
  }, [selectedRoundIdx, session.rounds.length]);

  const currentRound = session.rounds[selectedRoundIdx];
  if (!currentRound) return null;

  const isKotcSession = session.settings.mode === 'king_of_the_court';
  const isEndlessSession =
    session.settings.roundMode === 'endless' || isKotcSession;
  const activeRuleSpec = getScoringRuleSpec(session.settings.scoring);

  const finalizedCourtsCount = currentRound.matches.filter(
    (m) => getEffectiveMatchStatus(m, session.settings.scoring).status === 'final'
  ).length;

  return (
    <motion.div
      key={`courts-${selectedRoundIdx}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: easeApple }}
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
              <motion.button
                key={r.roundNumber}
                ref={(el) => {
                  roundButtonRefs.current[idx] = el;
                }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onSelectRoundIdx(idx)}
                className={`relative px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-lime-400 text-zinc-950 shadow-sm'
                    : 'bg-zinc-900 text-zinc-400 border border-white/10 hover:text-white hover:border-white/20'
                }`}
              >
                Round {r.roundNumber}
              </motion.button>
            );
          })}
        </div>

        {isHost && canUndo && (
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={onUndo}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-white/15 transition cursor-pointer"
            title="Undo last score, round, or roster change"
          >
            <RotateCcw className="w-3.5 h-3.5 text-lime-400" />
            <span>Undo</span>
          </motion.button>
        )}
      </div>

      {/* Active Scoring Rule Bar & Round Completion Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-zinc-900/70 border border-white/10 text-xs">
        <div className="flex items-center gap-2">
          <Trophy className="w-3.5 h-3.5 text-lime-400 shrink-0" />
          {isHost && !isCompleted ? (
            <div className="relative inline-flex items-center">
              <select
                aria-label="Active scoring format"
                value={session.settings.scoring}
                onChange={(e) => onUpdateScoring(e.target.value as ScoringFormat)}
                className="appearance-none bg-transparent pr-5 font-semibold text-zinc-100 hover:text-lime-300 focus:outline-none cursor-pointer"
              >
                <option value="11_win2" className="bg-zinc-900 text-white">
                  Game to 11 • Win by 2
                </option>
                <option value="11_cap" className="bg-zinc-900 text-white">
                  Game to 11 • Hard Cap
                </option>
                <option value="15_win2" className="bg-zinc-900 text-white">
                  Game to 15 • Win by 2
                </option>
                <option value="15_cap" className="bg-zinc-900 text-white">
                  Game to 15 • Hard Cap
                </option>
                <option value="21_win2" className="bg-zinc-900 text-white">
                  Game to 21 • Win by 2
                </option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 w-3.5 h-3.5 text-zinc-400" />
            </div>
          ) : (
            <span className="font-semibold text-zinc-200">{activeRuleSpec.label}</span>
          )}
        </div>

        <span
          className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
            finalizedCourtsCount === currentRound.matches.length &&
            currentRound.matches.length > 0
              ? 'bg-lime-400/15 text-lime-300 border-lime-400/30'
              : 'bg-white/5 text-zinc-400 border-white/10'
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
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.3,
                delay: matchIdx * 0.05,
                ease: easeApple,
              }}
              className={`bg-zinc-900/90 rounded-3xl border shadow-lg shadow-black/20 overflow-hidden transition-colors ${
                isMatchInvalid
                  ? 'border-amber-400/45'
                  : isChallenge
                  ? 'border-amber-400/35'
                  : 'border-white/10'
              }`}
            >
              {/* Court Card Header */}
              <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between gap-2 bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-lime-400">
                    Court {displayCourt}
                  </span>
                  {isChallenge && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30">
                      <Crown className="w-3 h-3" /> Challenge Court
                    </span>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  {isMatchFinal && (
                    <motion.span
                      key={isMatchOverridden ? 'final-override' : 'final'}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-lime-400/15 border border-lime-400/30 px-2.5 py-0.5 rounded-full text-lime-300"
                    >
                      {isMatchOverridden && <ShieldCheck className="w-3 h-3" />}
                      <span>{isMatchOverridden ? 'Final • Override' : 'Final'}</span>
                    </motion.span>
                  )}
                  {isMatchInvalid && (
                    <motion.span
                      key="invalid"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-400/15 border border-amber-400/35 px-2.5 py-0.5 rounded-full text-amber-300"
                    >
                      <AlertTriangle className="w-3 h-3" /> Check Score
                    </motion.span>
                  )}
                  {isMatchInProgress && (
                    <motion.span
                      key="progress"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      className="text-[11px] font-medium bg-white/5 border border-white/10 px-2.5 py-0.5 rounded-full text-zinc-400"
                    >
                      In Progress
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <div className="p-3.5 space-y-2.5">
                {/* Team A Surface */}
                <div
                  className={`flex items-center justify-between p-3 rounded-2xl border transition-colors duration-300 ${
                    aWon
                      ? 'bg-lime-400/10 border-lime-400/40'
                      : 'bg-zinc-950/60 border-white/5'
                  }`}
                >
                  <div className="space-y-1">
                    {servingTeam === 'A' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-300 bg-lime-400/10 border border-lime-400/25 px-2 py-0.5 rounded-full mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                        1st Serve
                      </span>
                    )}
                    {[pA1, pA2].map((p, idx) => {
                      const isMe = p && p.id === activeSessionMeId;
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`font-medium text-sm leading-none transition-colors ${
                              aWon ? 'text-white font-semibold' : 'text-zinc-200'
                            }`}
                          >
                            {p?.name || 'Unknown'}
                          </span>
                          {isMe && (
                            <span className="inline-flex items-center leading-none text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.5 rounded-full">
                              You
                            </span>
                          )}
                          {p?.dupr !== undefined && (
                            <span className="inline-flex items-center leading-none translate-y-[0.5px] text-[11px] font-mono bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.5 rounded-md">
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
                    max={activeRuleSpec.winBy2 ? 99 : activeRuleSpec.target}
                    disabled={!canEditScores}
                    placeholder="–"
                    value={match.scoreA ?? ''}
                    onChange={(e) =>
                      onScoreChange(selectedRoundIdx, match.id, 'A', e.target.value)
                    }
                    className={`w-14 h-12 text-center text-xl font-bold rounded-2xl border bg-zinc-900 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:border-transparent disabled:opacity-75 transition ${
                      isMatchInvalid
                        ? 'border-amber-400/50 focus:ring-amber-400'
                        : 'border-white/15 focus:ring-lime-400'
                    }`}
                  />
                </div>

                {/* Team B Surface */}
                <div
                  className={`flex items-center justify-between p-3 rounded-2xl border transition-colors duration-300 ${
                    bWon
                      ? 'bg-lime-400/10 border-lime-400/40'
                      : 'bg-zinc-950/60 border-white/5'
                  }`}
                >
                  <div className="space-y-1">
                    {servingTeam === 'B' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-lime-300 bg-lime-400/10 border border-lime-400/25 px-2 py-0.5 rounded-full mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                        1st Serve
                      </span>
                    )}
                    {[pB1, pB2].map((p, idx) => {
                      const isMe = p && p.id === activeSessionMeId;
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`font-medium text-sm leading-none transition-colors ${
                              bWon ? 'text-white font-semibold' : 'text-zinc-200'
                            }`}
                          >
                            {p?.name || 'Unknown'}
                          </span>
                          {isMe && (
                            <span className="inline-flex items-center leading-none text-[10px] font-bold uppercase tracking-wider bg-lime-400/20 text-lime-300 border border-lime-400/35 px-1.5 py-0.5 rounded-full">
                              You
                            </span>
                          )}
                          {p?.dupr !== undefined && (
                            <span className="inline-flex items-center leading-none translate-y-[0.5px] text-[11px] font-mono bg-white/5 border border-white/10 text-zinc-400 px-1.5 py-0.5 rounded-md">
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
                    max={activeRuleSpec.winBy2 ? 99 : activeRuleSpec.target}
                    disabled={!canEditScores}
                    placeholder="–"
                    value={match.scoreB ?? ''}
                    onChange={(e) =>
                      onScoreChange(selectedRoundIdx, match.id, 'B', e.target.value)
                    }
                    className={`w-14 h-12 text-center text-xl font-bold rounded-2xl border bg-zinc-900 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:border-transparent disabled:opacity-75 transition ${
                      isMatchInvalid
                        ? 'border-amber-400/50 focus:ring-amber-400'
                        : 'border-white/15 focus:ring-lime-400'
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
                      className="px-3 py-2 rounded-xl bg-lime-400/10 border border-lime-400/30 text-[11px] text-lime-200 flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5 text-lime-300 shrink-0" />
                        <span>Rule overridden • Score counts as final</span>
                      </span>
                      {canEditScores && (
                        <button
                          type="button"
                          onClick={() => onClearScoreOverride(selectedRoundIdx, match.id)}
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
                      className="px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-[11px] font-medium text-amber-200 space-y-2"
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
                                onRequestScoreOverride({
                                  roundIndex: selectedRoundIdx,
                                  matchId: match.id,
                                  courtDisplay: displayCourt,
                                  teamANames,
                                  teamBNames,
                                  scoreA: match.scoreA!,
                                  scoreB: match.scoreB!,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 font-semibold transition cursor-pointer"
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
                      className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] text-zinc-400 flex items-center justify-between gap-2"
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
                              onRequestScoreOverride({
                                roundIndex: selectedRoundIdx,
                                matchId: match.id,
                                courtDisplay: displayCourt,
                                teamANames,
                                teamBNames,
                                scoreA: match.scoreA!,
                                scoreB: match.scoreB!,
                              })
                            }
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 hover:bg-lime-400/15 border border-white/10 hover:border-lime-400/35 text-zinc-300 hover:text-lime-300 font-semibold transition cursor-pointer"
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
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.12 }}
          className="bg-zinc-900/70 border border-white/10 rounded-2xl p-3.5 flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mr-1">
            On Deck / Sitting Out:
          </span>
          {currentRound.byes.map((id) => (
            <span
              key={id}
              className={`px-3 py-1 rounded-full text-xs font-medium border ${
                id === activeSessionMeId
                  ? 'bg-lime-400/15 border-lime-400/35 text-lime-300'
                  : 'bg-zinc-800 border-white/10 text-zinc-200'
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
        <div className="p-4 rounded-3xl bg-zinc-900/80 border border-lime-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-lime-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">
                Round Robin Ended
              </p>
              <p className="text-xs text-zinc-400">
                Scores are locked and final standings are ready.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewStandings}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-lime-400 hover:bg-lime-300 text-zinc-950 text-xs font-bold transition cursor-pointer"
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
                className="p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/35 text-amber-200 text-xs font-medium flex items-start gap-2.5"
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
                className="p-4 rounded-2xl bg-zinc-900 border border-amber-400/35 space-y-3"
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
                    onClick={() => onSetConfirmIncompleteRound(false)}
                    className="flex-1 py-2 px-3 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 transition cursor-pointer"
                  >
                    Keep Scoring
                  </button>
                  <button
                    type="button"
                    onClick={() => onGenerateNextRound(true)}
                    className="flex-1 py-2 px-3 rounded-full bg-amber-400 hover:bg-amber-300 text-xs font-bold text-zinc-950 transition cursor-pointer"
                  >
                    Generate Anyway
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onGenerateNextRound(false)}
            className="w-full py-3.5 px-6 bg-lime-400 hover:bg-lime-300 text-zinc-950 font-bold rounded-full shadow-lg shadow-lime-400/10 flex items-center justify-center transition cursor-pointer"
          >
            Generate Round {session.rounds.length + 1}
          </motion.button>

          {isEndlessSession && (
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onRequestEndSession}
              className="w-full py-3 px-5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-semibold text-sm rounded-full border border-white/10 hover:border-white/20 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Flag className="w-4 h-4 text-zinc-400" />
              <span>End Round Robin</span>
            </motion.button>
          )}
        </div>
      )}
    </motion.div>
  );
}