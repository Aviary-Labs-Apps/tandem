import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  Database,
  Download,
  Hash,
  Plus,
  RotateCcw,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { easeApple, springSmooth } from '../../constants/ui';
import { useDraftSetupContext } from '../../context/DraftSetupContext';
import { useLocalBackupContext } from '../../context/LocalProfileContext';
import { useMatchTemplatesActions } from '../../context/MatchTemplatesContext';
import { useRecentSessionsContext } from '../../context/RecentSessionsContext';
import { TandemBackupPayload } from '../../utils/backup';
import { RecentSession } from '../../utils/storage';
import { groupPlayersIntoFixedTeams } from '../../utils/teams';
import { InstallPrompt } from '../InstallPrompt';
import { LifetimeStatsCard } from './LifetimeStatsCard';
import { SavedRosterDrawer } from './SavedRosterDrawer';
import { BugReportButton } from '../BugReportButton';
import { SaveTemplateModal } from '../modals/SaveTemplateModal';
import { useDeferredMount } from '../../hooks/useDeferredMount';

const BackupRestoreModal = lazy(() =>
  import('../modals/BackupRestoreModal').then((m) => ({
    default: m.BackupRestoreModal,
  })),
);

interface LandingViewProps {
  error: string;
  onJoinCode: (code: string) => void;
  onSelectSessionToClone: (session: RecentSession) => void;
}

export function LandingView({
  error,
  onJoinCode,
  onSelectSessionToClone,
}: LandingViewProps) {
  const {
    savedDraftSetup,
    resumeSavedDraft: onResumeDraft,
    dismissSavedDraft: onDismissDraft,
    startFreshSetup: onStartFreshSetup,
  } = useDraftSetupContext();
  const { recentSessions, deleteRecentSession } = useRecentSessionsContext();
  const { handleSaveMatchTemplate } = useMatchTemplatesActions();
  const { exportBackupJson, importBackupPayload } = useLocalBackupContext();

  const [joinInput, setJoinInput] = useState('');
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const mountRestoreModal = useDeferredMount(showRestoreModal);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [templateSourceSession, setTemplateSourceSession] =
    useState<RecentSession | null>(null);
  const [templateSavedNotice, setTemplateSavedNotice] = useState(false);

  useEffect(() => {
    if (!backupNotice) return;
    const timer = window.setTimeout(() => setBackupNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [backupNotice]);

  useEffect(() => {
    if (!templateSavedNotice) return;
    const timer = window.setTimeout(() => setTemplateSavedNotice(false), 2400);
    return () => window.clearTimeout(timer);
  }, [templateSavedNotice]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinCode(joinInput);
  };

  const handleExportClick = () => {
    exportBackupJson();
    setBackupNotice('Backup downloaded');
  };

  const handleConfirmRestore = (
    payload: TandemBackupPayload,
    mode: 'replace' | 'merge'
  ) => {
    importBackupPayload(payload, mode);
    setBackupNotice(mode === 'merge' ? 'Backup merged' : 'Backup restored');
  };

  const draftTeamCount = savedDraftSetup
    ? groupPlayersIntoFixedTeams(savedDraftSetup.draftPlayers).length
    : 0;

  return (
    <>
      {mountRestoreModal && (
        <Suspense fallback={null}>
          <BackupRestoreModal
            isOpen={showRestoreModal}
            onClose={() => setShowRestoreModal(false)}
            onConfirmRestore={handleConfirmRestore}
          />
        </Suspense>
      )}

      <SaveTemplateModal
        isOpen={Boolean(templateSourceSession)}
        defaultName={templateSourceSession?.title ?? ''}
        settings={templateSourceSession?.settings ?? null}
        players={templateSourceSession?.players}
        onClose={() => setTemplateSourceSession(null)}
        onConfirmSave={(params) => {
          handleSaveMatchTemplate(params);
          setTemplateSavedNotice(true);
        }}
      />

      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-center px-4 py-12 relative overflow-hidden">
        {/* Subtle Breathing Ambient Radial Glow */}
        <motion.div
          animate={{
            opacity: [0.65, 1, 0.65],
            scale: [1, 1.06, 1],
          }}
          transition={{
            duration: 7,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[540px] h-[340px] bg-lime-400/10 blur-[120px] rounded-full"
        />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: easeApple }}
          className="max-w-md w-full mx-auto space-y-7 relative z-10"
        >
          {/* Hero Brand Mark */}
          <div className="text-center space-y-3">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, delay: 0.05, ease: easeApple }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-lime-300 text-xs font-semibold tracking-wide"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Zero-Signup Pickleball Manager</span>
            </motion.div>
            <h1 className="flex justify-center pt-1">
              <img
                src="/tandem-text-logo.svg"
                alt="Tandem"
                className="h-32 sm:h-36 w-auto select-none"
              />
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 max-w-sm mx-auto leading-relaxed">
              Smart DUPR-aware matchups, real-time court boards, and live standings—no accounts required.
            </p>
          </div>

          {/* Personal Lifetime Stats Card */}
          <LifetimeStatsCard />

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm text-center font-medium"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Primary Action Cards */}
          <div className="space-y-3.5">
            {/* Continue In-Progress Round Robin Setup */}
            <AnimatePresence>
              {savedDraftSetup && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, height: 0, scale: 0.96 }}
                  transition={springSmooth}
                  onClick={onResumeDraft}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onResumeDraft();
                    }
                  }}
                  className="group w-full p-4 rounded-3xl bg-lime-400/10 hover:bg-lime-400/15 border border-lime-400/35 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-lime-400/20 border border-lime-400/30 text-lime-300 flex items-center justify-center shrink-0">
                      <RotateCcw className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-lime-300">
                        Continue Setup
                      </div>
                      <div className="text-sm font-semibold text-white truncate">
                        {savedDraftSetup.title}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {savedDraftSetup.settings.partnerFormat === 'fixed'
                          ? `${draftTeamCount} team${
                              draftTeamCount === 1 ? '' : 's'
                            }`
                          : `${savedDraftSetup.draftPlayers.length} player${
                              savedDraftSetup.draftPlayers.length === 1 ? '' : 's'
                            }`}{' '}
                        • {savedDraftSetup.settings.courts} court
                        {savedDraftSetup.settings.courts === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold text-lime-300 px-2.5 py-1 rounded-full bg-lime-400/15">
                      Resume
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDismissDraft();
                      }}
                      className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                      title="Discard saved draft"
                      aria-label="Discard saved draft"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action 1: Create New Round Robin */}
            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.985 }}
              transition={springSmooth}
              onClick={onStartFreshSetup}
              className="w-full group text-left p-5 rounded-3xl bg-zinc-900/90 hover:bg-zinc-900 border border-white/10 hover:border-lime-400/40 shadow-xl shadow-black/30 transition-colors flex items-center justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-base font-bold text-white group-hover:text-lime-300 transition-colors">
                  <span>Create a Round Robin</span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-400">
                  Set up players, courts, and optional DUPR ratings in seconds.
                </p>
              </div>
              <div className="w-11 h-11 rounded-full bg-lime-400 text-zinc-950 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </div>
            </motion.button>

            {/* Divider */}
            <div className="flex items-center gap-3 px-2">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
                or join live
              </span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            {/* Action 2: Join Existing Room Code */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1, ease: easeApple }}
              className="p-5 rounded-3xl bg-zinc-900/90 border border-white/10 shadow-xl shadow-black/30 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
                <Hash className="w-4 h-4 text-lime-400" />
                <span>Enter a Room Code</span>
              </div>

              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="e.g. K7P9M2"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  className="min-w-0 flex-1 px-4 py-3 rounded-2xl bg-zinc-950 border border-white/10 font-mono font-bold tracking-widest uppercase text-base text-white placeholder:text-zinc-600 placeholder:font-sans placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-lime-400"
                />
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  type="submit"
                  disabled={joinInput.trim().length < 4}
                  className="shrink-0 px-5 py-3 rounded-2xl bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-30 font-bold text-sm inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <span>Join</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
              </form>
            </motion.div>
          </div>

          {/* Expandable/Collapsible Saved Roster Section */}
          <SavedRosterDrawer />

          {/* Recent Sessions Quick-Resume */}
          <AnimatePresence>
            {recentSessions.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: easeApple }}
                className="space-y-2.5 pt-2 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Recent Sessions</span>
                  </div>
                  <AnimatePresence>
                    {templateSavedNotice && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-lime-300 bg-lime-400/15 border border-lime-400/30 px-2 py-0.5 rounded-full"
                      >
                        <Check className="w-2.5 h-2.5" />
                        <span>Template saved</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                <div className="grid gap-2">
                  <AnimatePresence initial={false}>
                    {recentSessions.map((item) => (
                      <motion.div
                        key={item.code}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, height: 0 }}
                        transition={{ duration: 0.2, ease: easeApple }}
                        onClick={() => onJoinCode(item.code)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onJoinCode(item.code);
                          }
                        }}
                        className="group w-full px-4 py-3 rounded-2xl bg-zinc-900/60 hover:bg-zinc-900 border border-white/5 hover:border-white/15 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-zinc-200 truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {item.isHost ? 'Host session' : 'Viewer session'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-full bg-white/5 text-lime-300 border border-white/10 mr-0.5">
                            {item.code}
                          </span>
                          {item.settings && (
                            <>
                              <motion.button
                                whileTap={{ scale: 0.88 }}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTemplateSourceSession(item);
                                }}
                                className="p-1.5 rounded-full text-zinc-400 hover:text-lime-300 hover:bg-white/10 transition-colors cursor-pointer"
                                title="Save session as match template"
                                aria-label={`Save ${item.title} as template`}
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                              </motion.button>
                              <motion.button
                                whileTap={{ scale: 0.88 }}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectSessionToClone(item);
                                }}
                                className="p-1.5 rounded-full text-zinc-400 hover:text-lime-300 hover:bg-white/10 transition-colors cursor-pointer"
                                title="Copy session settings or roster"
                                aria-label={`Copy setup from ${item.title}`}
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </motion.button>
                            </>
                          )}
                          <motion.button
                            whileTap={{ scale: 0.88 }}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteRecentSession(item.code);
                            }}
                            className="p-1.5 rounded-full text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
                            title="Remove from recent sessions"
                            aria-label={`Remove ${item.title} from recent sessions`}
                          >
                            <X className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Local JSON Backup & Restore Bar */}
          <div className="px-4 py-3 rounded-2xl bg-zinc-900/60 border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Database className="w-4 h-4 text-lime-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <span>Local Data Backup</span>
                  <AnimatePresence>
                    {backupNotice && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-lime-300 bg-lime-400/15 px-1.5 py-0.5 rounded-full"
                      >
                        <Check className="w-2.5 h-2.5" />
                        {backupNotice}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <p className="text-[11px] text-zinc-500 truncate">
                  Save or transfer stats &amp; roster as JSON
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleExportClick}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                title="Download JSON backup of your stats and saved players"
              >
                <Download className="w-3 h-3 text-lime-400" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRestoreModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                title="Restore or merge from a Tandem JSON backup"
              >
                <Upload className="w-3 h-3 text-lime-400" />
                <span>Restore</span>
              </button>
            </div>
          </div>

          {/* Mobile PWA Install Prompt */}
          <InstallPrompt />

          {/* Subtle Feedback & Bug Report Footer Trigger */}
          <BugReportButton variant="footer" />
        </motion.div>
      </div>
    </>
  );
}