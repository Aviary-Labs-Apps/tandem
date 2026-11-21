import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Pencil, User, UserMinus, X } from 'lucide-react';
import { easeApple } from '../../constants/ui';
import { MeProfile, parseOptionalDupr } from '../../utils/storage';

export interface LifetimeStats {
  wins: number;
  losses: number;
  games: number;
  winPct: number;
  pointDiff: number;
  sessionsCount: number;
}

interface LifetimeStatsCardProps {
  meProfile: MeProfile | null;
  stats: LifetimeStats | null;
  onOpenUnmarkModal: () => void;
  onUpdateMeProfile: (cleanName: string, validDupr?: number) => void;
}

export function LifetimeStatsCard({
  meProfile,
  stats,
  onOpenUnmarkModal,
  onUpdateMeProfile,
}: LifetimeStatsCardProps) {
  const wins = stats?.wins ?? 0;
  const losses = stats?.losses ?? 0;
  const winPct = stats?.winPct ?? 0;
  const pointDiff = stats?.pointDiff ?? 0;
  const sessionsCount = stats?.sessionsCount ?? 0;

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDupr, setEditDupr] = useState('');

  useEffect(() => {
    if (!meProfile) {
      setIsEditing(false);
    }
  }, [meProfile]);

  const handleToggleEditor = () => {
    if (!meProfile) return;
    if (isEditing) {
      setIsEditing(false);
      return;
    }
    setEditName(meProfile.name);
    setEditDupr(meProfile.dupr !== undefined ? meProfile.dupr.toString() : '');
    setIsEditing(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!meProfile) return;
    const cleanName = editName.trim();
    if (!cleanName) return;
    onUpdateMeProfile(cleanName, parseOptionalDupr(editDupr));
    setIsEditing(false);
  };

  return (
    <AnimatePresence>
      {meProfile && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="p-4 rounded-3xl bg-zinc-900/90 border border-lime-400/25 shadow-lg shadow-black/25 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lime-400 min-w-0">
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{`${meProfile.name}'s Stats`}</span>
              {meProfile.dupr !== undefined && (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-zinc-300 shrink-0">
                  {meProfile.dupr.toFixed(2)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-zinc-500 mr-0.5">
                {sessionsCount} session
                {sessionsCount === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={onOpenUnmarkModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                title="Unmark Me or remove player"
              >
                <UserMinus className="w-3 h-3 text-zinc-400" />
                <span>Unmark</span>
              </button>
              <button
                type="button"
                onClick={handleToggleEditor}
                aria-expanded={isEditing}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                title="Edit Me profile"
              >
                <Pencil className="w-3 h-3 text-lime-400" />
                <span>Edit</span>
                <ChevronDown
                  className={`w-3 h-3 text-zinc-400 transition-transform duration-200 ${
                    isEditing ? 'rotate-180 text-lime-400' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-2xl bg-zinc-950/70 border border-white/5">
              <div className="text-base sm:text-lg font-extrabold text-white">
                {wins}-{losses}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                Record
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-zinc-950/70 border border-white/5">
              <div className="text-base sm:text-lg font-extrabold text-lime-400">
                {winPct}%
              </div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                Win Rate
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-zinc-950/70 border border-white/5">
              <div
                className={`text-base sm:text-lg font-extrabold font-mono ${
                  pointDiff >= 0 ? 'text-zinc-100' : 'text-rose-400'
                }`}
              >
                {pointDiff > 0 ? `+${pointDiff}` : pointDiff}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                Pt Diff
              </div>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {isEditing && (
              <motion.form
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: easeApple }}
                onSubmit={handleSubmit}
                className="overflow-hidden"
              >
                <div className="p-1 pt-3 mt-2.5 border-t border-white/10 flex items-center gap-2">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Your name"
                    className="min-w-0 flex-1 px-3 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                    autoFocus
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="2.0"
                    max="8.0"
                    value={editDupr}
                    onChange={(e) => setEditDupr(e.target.value)}
                    placeholder="DUPR"
                    className="w-20 shrink-0 px-2.5 py-1.5 rounded-xl border border-white/15 bg-zinc-950 text-xs text-white focus:outline-none focus:ring-2 focus:ring-lime-400"
                  />
                  <button
                    type="submit"
                    className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer transition"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="shrink-0 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                    title="Cancel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}