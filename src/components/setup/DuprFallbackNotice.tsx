import { useEffect, useMemo, useState } from 'react';
import { Info, X } from 'lucide-react';
import { Player, SessionSettings } from '../../types';
import {
  isDuprMatchmakingMode,
  MAX_DUPR,
  MIN_DUPR,
  summarizeDuprRoster,
} from '../../utils/duprFallback';
import { parseOptionalDupr } from '../../utils/parsers';
import { m3IconButton, m3Input, m3NestedSurface } from '../ui/surfaces';

interface DuprFallbackNoticeProps {
  settings: SessionSettings;
  draftPlayers: Player[];
  onChangeSettings: (
    updater: (prev: SessionSettings) => SessionSettings
  ) => void;
}

export function DuprFallbackNotice({
  settings,
  draftPlayers,
  onChangeSettings,
}: DuprFallbackNoticeProps) {
  const [fallbackInput, setFallbackInput] = useState<string>(
    settings.unratedFallbackDupr !== undefined
      ? settings.unratedFallbackDupr.toFixed(2)
      : ''
  );

  useEffect(() => {
    setFallbackInput((prev) => {
      if (settings.unratedFallbackDupr === undefined) {
        return prev === '' ? prev : '';
      }
      const parsedPrev = parseOptionalDupr(prev);
      if (parsedPrev === settings.unratedFallbackDupr) {
        return prev;
      }
      return settings.unratedFallbackDupr.toFixed(2);
    });
  }, [settings.unratedFallbackDupr]);

  const isDuprMode = isDuprMatchmakingMode(settings.mode);

  const duprSummary = useMemo(
    () =>
      summarizeDuprRoster(
        draftPlayers,
        settings.partnerFormat,
        settings.unratedFallbackDupr
      ),
    [draftPlayers, settings.partnerFormat, settings.unratedFallbackDupr]
  );

  if (!isDuprMode || duprSummary.totalEntries === 0 || !duprSummary.hasUnrated) {
    return null;
  }

  const handleFallbackInputChange = (raw: string) => {
    setFallbackInput(raw);
    if (raw.trim() === '') {
      onChangeSettings((prev) => ({
        ...prev,
        unratedFallbackDupr: undefined,
      }));
      return;
    }
    const valid = parseOptionalDupr(raw);
    if (valid !== undefined) {
      onChangeSettings((prev) => ({
        ...prev,
        unratedFallbackDupr: valid,
      }));
    }
  };

  const handleFallbackInputBlur = () => {
    const trimmed = fallbackInput.trim();
    const valid = trimmed ? parseOptionalDupr(trimmed) : undefined;
    if (valid !== undefined) {
      setFallbackInput(valid.toFixed(2));
      if (settings.unratedFallbackDupr !== valid) {
        onChangeSettings((prev) => ({
          ...prev,
          unratedFallbackDupr: valid,
        }));
      }
      return;
    }

    setFallbackInput('');
    if (settings.unratedFallbackDupr !== undefined) {
      onChangeSettings((prev) => ({
        ...prev,
        unratedFallbackDupr: undefined,
      }));
    }
  };

  const handleClearFallbackOverride = () => {
    setFallbackInput('');
    onChangeSettings((prev) => ({
      ...prev,
      unratedFallbackDupr: undefined,
    }));
  };

  if (duprSummary.allUnrated) {
    return (
      <div className="px-3.5 py-2.5 rounded-xl bg-warning/10 border border-warning/30 flex items-center gap-2 text-[11px] sm:text-xs text-warning-ink-soft">
        <Info className="w-3.5 h-3.5 text-warning-ink shrink-0" />
        <span className="truncate">
          No players have a rating; will use Social Mix.
        </span>
      </div>
    );
  }

  return (
    <div className={`${m3NestedSurface} px-3.5 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3`}>
      <div className="flex items-center gap-1.5 min-w-0 text-[11px] sm:text-xs text-ink-tertiary">
        <Info className="w-3.5 h-3.5 text-accent-icon shrink-0" />
        <span className="truncate">
          {duprSummary.hasCustomOverride
            ? `Unrated players match at custom (${duprSummary.effectiveFallbackDupr.toFixed(2)})`
            : duprSummary.usesMedian
            ? `Unrated players match at group median (${duprSummary.medianDupr.toFixed(2)})`
            : 'Unrated players match at 3.50 default (<2 rated)'}
        </span>
      </div>

      <div className="flex items-center justify-end gap-1.5 shrink-0">
        <label
          htmlFor="unrated-fallback-dupr"
          className="text-[11px] text-ink-muted whitespace-nowrap"
        >
          Override
        </label>
        <div className="relative flex items-center">
          <input
            id="unrated-fallback-dupr"
            type="number"
            inputMode="decimal"
            step="0.01"
            min={MIN_DUPR}
            max={MAX_DUPR}
            placeholder={duprSummary.medianDupr.toFixed(2)}
            value={fallbackInput}
            onChange={(e) => handleFallbackInputChange(e.target.value)}
            onBlur={handleFallbackInputBlur}
            aria-label="Custom DUPR override for unrated players"
            className={`${m3Input} bg-surface-container w-20 px-2.5 py-1 font-mono tabular-nums text-xs ${
              duprSummary.hasCustomOverride ? 'border-accent/50 pr-6' : ''
            }`}
          />
          {duprSummary.hasCustomOverride && (
            <button
              type="button"
              onClick={handleClearFallbackOverride}
              className={`${m3IconButton} absolute right-1 p-0.5`}
              title="Reset to automatic median"
              aria-label="Reset custom unrated DUPR override"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
