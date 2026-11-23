import { AnimatePresence, motion } from 'motion/react';
import { Copy, SlidersHorizontal, Users, X } from 'lucide-react';
import {
  MatchmakingMode,
  RoundGenerationMode,
  ScoringFormat,
} from '../../types';
import { RecentSession } from '../../utils/storage';

interface CloneSessionModalProps {
  sourceSession: RecentSession | null;
  onClose: () => void;
  onConfirmClone: (source: RecentSession, includeRoster: boolean) => void;
}

function formatModeLabel(mode: MatchmakingMode, isFixed: boolean): string {
  switch (mode) {
    case 'balanced_dupr':
      return 'DUPR Balanced';
    case 'tiered_dupr':
      return 'DUPR Grouped';
    case 'king_of_the_court':
      return 'King of the Court';
    case 'social_mix':
    default:
      return isFixed ? 'Standard Round Robin' : 'Social Mix';
  }
}

function formatScoringLabel(scoring: ScoringFormat): string {
  switch (scoring) {
    case '11_win2':
      return 'To 11 (Win by 2)';
    case '11_cap':
      return 'To 11 (Hard Cap)';
    case '15_win2':
      return 'To 15 (Win by 2)';
    case '15_cap':
      return 'To 15 (Hard Cap)';
    case '21_win2':
      return 'To 21 (Win by 2)';
  }
}

function formatRoundModeLabel(
  roundMode: RoundGenerationMode,
  targetRounds: number
): string {
  switch (roundMode) {
    case 'fixed_count':
      return `${targetRounds} ${targetRounds === 1 ? 'Round' : 'Rounds'}`;
    case 'all_combinations':
      return 'Full Round Robin';
    case 'endless':
    default:
      return 'Endless Rounds';
  }
}

export function CloneSessionModal({
  sourceSession,
  onClose,
  onConfirmClone,
}: CloneSessionModalProps) {
  const settings = sourceSession?.settings;
  const players = sourceSession?.players ?? [];
  const isFixed = settings?.partnerFormat === 'fixed';
  const hasRoster = players.length > 0;

  const rosterCountLabel = isFixed
    ? `${Math.floor(players.length / 2)} ${
        Math.floor(players.length / 2) === 1 ? 'team' : 'teams'
      }`
    : `${players.length} ${players.length === 1 ? 'player' : 'players'}`;

  const previewNames = (() => {
    if (!hasRoster) return '';
    if (isFixed) {
      const pairs: string[] = [];
      for (let i = 0; i + 1 < players.length; i += 2) {
        pairs.push(`${players[i].name} & ${players[i + 1].name}`);
      }
      const shown = pairs.slice(0, 3).join(', ');
      return pairs.length > 3 ? `${shown} +${pairs.length - 3} more` : shown;
    }
    const shown = players
      .slice(0, 5)
      .map((p) => p.name)
      .join(', ');
    return players.length > 5 ? `${shown} +${players.length - 5} more` : shown;
  })();

  return (
    <AnimatePresence>
      {sourceSession && settings && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-md bg-zinc-900 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-lime-400/15 border border-lime-400/30 flex items-center justify-center shrink-0">
                  <Copy className="w-4 h-4 text-lime-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Copy Session Setup
                  </h2>
                  <p className="text-xs text-zinc-400 truncate">
                    {sourceSession.title}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Settings Snapshot Pills */}
            <div className="p-3 rounded-2xl bg-zinc-950/80 border border-white/10 flex flex-wrap gap-1.5">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {isFixed ? 'Fixed Partners' : 'Rotating Partners'}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {settings.courts} {settings.courts === 1 ? 'Court' : 'Courts'}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {formatModeLabel(settings.mode, isFixed)}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                {formatScoringLabel(settings.scoring)}
              </span>
              {settings.mode !== 'king_of_the_court' && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-zinc-200 border border-white/10">
                  {formatRoundModeLabel(
                    settings.roundMode,
                    settings.targetRounds
                  )}
                </span>
              )}
            </div>

            {/* Clone Mode Options */}
            <div className="space-y-2.5">
              <motion.button
                whileTap={{ scale: 0.985 }}
                type="button"
                onClick={() => onConfirmClone(sourceSession, false)}
                className="w-full p-4 rounded-2xl bg-zinc-950/90 hover:bg-zinc-800/90 border border-white/10 hover:border-lime-400/40 text-left flex items-start gap-3 transition cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-xl bg-white/5 group-hover:bg-lime-400/15 border border-white/10 group-hover:border-lime-400/30 flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                  <SlidersHorizontal className="w-4 h-4 text-zinc-300 group-hover:text-lime-400 transition-colors" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-bold text-white group-hover:text-lime-300 transition-colors">
                    Match Customization Only
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Copy courts, partner format, matchmaking, and scoring rules
                    with an empty roster.
                  </p>
                </div>
              </motion.button>

              {hasRoster && (
                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="button"
                  onClick={() => onConfirmClone(sourceSession, true)}
                  className="w-full p-4 rounded-2xl bg-lime-400/10 hover:bg-lime-400/15 border border-lime-400/35 hover:border-lime-400/60 text-left flex items-start gap-3 transition cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-xl bg-lime-400/20 border border-lime-400/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4 text-lime-300" />
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white group-hover:text-lime-300 transition-colors">
                        Customization + Roster
                      </span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-lime-400/20 text-lime-300 shrink-0">
                        {rosterCountLabel}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Copy all match settings plus your players, DUPRs, and
                      partner pairings.
                    </p>
                    {previewNames && (
                      <p className="text-[11px] text-zinc-500 truncate pt-0.5">
                        {previewNames}
                      </p>
                    )}
                  </div>
                </motion.button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}