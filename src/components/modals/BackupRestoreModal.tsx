import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Database,
  FileJson,
  GitMerge,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  ParsedBackupResult,
  parseAndValidateBackupJson,
  TandemBackupPayload,
} from '../../utils/storage';

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmRestore: (
    payload: TandemBackupPayload,
    mode: 'replace' | 'merge'
  ) => void;
}

export function BackupRestoreModal({
  isOpen,
  onClose,
  onConfirmRestore,
}: BackupRestoreModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [parseResult, setParseResult] = useState<ParsedBackupResult | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);

  const resetModalState = () => {
    setSelectedFileName('');
    setParseResult(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetModalState();
    onClose();
  };

  const processFile = async (file: File) => {
    setSelectedFileName(file.name);
    try {
      const text = await file.text();
      setParseResult(parseAndValidateBackupJson(text));
    } catch {
      setParseResult({
        ok: false,
        error: 'Could not read the selected file.',
      });
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const formattedExportDate = (() => {
    if (!parseResult || !parseResult.ok || !parseResult.summary.exportedAt) {
      return null;
    }
    const d = new Date(parseResult.summary.exportedAt);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  })();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={handleClose}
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
                  <Database className="w-4 h-4 text-lime-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Restore Local Backup
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Import saved players, templates, career stats, and recent rooms.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hidden File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {/* File Dropzone / Picker */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`p-5 rounded-2xl border border-dashed text-center space-y-2 transition cursor-pointer ${
                isDragging
                  ? 'border-lime-400 bg-lime-400/10'
                  : 'border-white/15 bg-zinc-950/70 hover:border-lime-400/45 hover:bg-zinc-950'
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto">
                {selectedFileName ? (
                  <FileJson className="w-5 h-5 text-lime-400" />
                ) : (
                  <Upload className="w-4 h-4 text-zinc-300" />
                )}
              </div>
              <div className="text-xs font-semibold text-zinc-200 truncate px-2">
                {selectedFileName || 'Choose a tandem-backup.json file'}
              </div>
              <p className="text-[11px] text-zinc-500">
                {selectedFileName
                  ? 'Click to select a different backup file'
                  : 'Tap to browse or drag & drop your exported JSON'}
              </p>
            </div>

            {/* Validation Error */}
            {parseResult && !parseResult.ok && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{parseResult.error}</span>
              </div>
            )}

            {/* Parsed Backup Preview & Restore Mode Actions */}
            {parseResult && parseResult.ok && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-semibold uppercase tracking-wider text-lime-300">
                      Backup Contents
                    </span>
                    {formattedExportDate && (
                      <span>Exported {formattedExportDate}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-0.5">
                    <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        Me Profile
                      </div>
                      <div className="font-semibold text-zinc-100 truncate">
                        {parseResult.summary.meName || 'None'}
                      </div>
                    </div>
                    <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        Saved Roster
                      </div>
                      <div className="font-semibold text-zinc-100">
                        {parseResult.summary.savedPlayersCount} player
                        {parseResult.summary.savedPlayersCount === 1 ? '' : 's'}
                        {parseResult.summary.savedPairsCount > 0 &&
                          ` • ${parseResult.summary.savedPairsCount} pair${
                            parseResult.summary.savedPairsCount === 1 ? '' : 's'
                          }`}
                      </div>
                    </div>
                    <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        Career Sessions
                      </div>
                      <div className="font-semibold text-zinc-100">
                        {parseResult.summary.trackedSessionsCount}
                      </div>
                    </div>
                    <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        Templates &amp; Rooms
                      </div>
                      <div className="font-semibold text-zinc-100">
                        {parseResult.summary.savedTemplatesCount} template
                        {parseResult.summary.savedTemplatesCount === 1
                          ? ''
                          : 's'}{' '}
                        • {parseResult.summary.recentSessionsCount} room
                        {parseResult.summary.recentSessionsCount === 1
                          ? ''
                          : 's'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <motion.button
                    whileTap={{ scale: 0.985 }}
                    type="button"
                    onClick={() => {
                      onConfirmRestore(parseResult.payload, 'merge');
                      handleClose();
                    }}
                    className="w-full p-3.5 rounded-2xl bg-lime-400 hover:bg-lime-300 text-zinc-950 text-left flex items-center gap-3 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-zinc-950/15 flex items-center justify-center shrink-0">
                      <GitMerge className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold">
                        Merge with Current Data
                      </div>
                      <div className="text-[11px] text-zinc-900/80">
                        Combine backup roster, templates &amp; stats without losing
                        current entries.
                      </div>
                    </div>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.985 }}
                    type="button"
                    onClick={() => {
                      onConfirmRestore(parseResult.payload, 'replace');
                      handleClose();
                    }}
                    className="w-full p-3.5 rounded-2xl bg-zinc-950 hover:bg-zinc-800 border border-white/10 text-left flex items-center gap-3 transition cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                      <RefreshCw className="w-3.5 h-3.5 text-zinc-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-100">
                        Replace All Local Data
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Overwrite this browser&apos;s roster, templates &amp; stats
                        with the backup file.
                      </div>
                    </div>
                  </motion.button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}