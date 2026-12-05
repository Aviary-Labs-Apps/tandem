import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { parseOptionalDupr } from '../../utils/parsers';
import { m3IconButton, m3Input } from '../ui/surfaces';

interface InlinePlayerEditFormProps {
  initialName: string;
  initialDupr?: number;
  namePlaceholder?: string;
  duprPlaceholder?: string;
  className?: string;
  inputBgClassName?: string;
  inputTextSizeClassName?: string;
  cancelVariant?: 'icon' | 'text';
  onMarkMe?: () => void;
  onSave: (cleanName: string, validDupr?: number) => void;
  onCancel: () => void;
}

export function InlinePlayerEditForm({
  initialName,
  initialDupr,
  namePlaceholder = 'Player name',
  duprPlaceholder = 'DUPR',
  className = 'p-2.5 bg-surface-container flex items-center gap-2',
  inputBgClassName = 'bg-surface-container-low',
  inputTextSizeClassName = 'text-xs',
  cancelVariant = 'icon',
  onMarkMe,
  onSave,
  onCancel,
}: InlinePlayerEditFormProps) {
  const [name, setName] = useState(initialName);
  const [dupr, setDupr] = useState(
    initialDupr !== undefined ? initialDupr.toString() : ''
  );

  useEffect(() => {
    setName(initialName);
    setDupr(initialDupr !== undefined ? initialDupr.toString() : '');
  }, [initialName, initialDupr]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onSave(cleanName, parseOptionalDupr(dupr));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className={className}>
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={namePlaceholder}
        className={`${m3Input} min-w-0 flex-1 px-3 py-1.5 ${inputBgClassName} ${inputTextSizeClassName}`}
        autoFocus
      />
      <input
        type="number"
        step="0.01"
        min="2.0"
        max="8.0"
        value={dupr}
        onChange={(e) => setDupr(e.target.value)}
        placeholder={duprPlaceholder}
        className={`${m3Input} w-20 shrink-0 px-2.5 py-1.5 tabular-nums ${inputBgClassName} ${inputTextSizeClassName}`}
      />
      {onMarkMe && (
        <button
          type="button"
          onClick={onMarkMe}
          className="shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer bg-surface-container-high text-ink-tertiary border-outline hover:text-ink-strong hover:bg-surface-container-highest transition-colors"
        >
          Me
        </button>
      )}
      <button
        type="submit"
        className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-lg text-xs font-bold cursor-pointer transition-colors"
      >
        Save
      </button>
      {cancelVariant === 'text' ? (
        <button
          type="button"
          onClick={onCancel}
          className="shrink-0 px-2.5 py-1.5 bg-surface-tonal hover:bg-surface-tonal-hover text-ink-secondary rounded-lg text-xs font-semibold cursor-pointer transition-colors"
        >
          Cancel
        </button>
      ) : (
        <button
          type="button"
          onClick={onCancel}
          className={`${m3IconButton} shrink-0 p-1.5`}
          title="Cancel edit"
          aria-label="Cancel edit"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </form>
  );
}

interface InlinePairEditFormProps {
  initialP1Name: string;
  initialP2Name: string;
  initialDupr?: number;
  p1Placeholder?: string;
  p2Placeholder?: string;
  duprPlaceholder?: string;
  className?: string;
  inputBgClassName?: string;
  inputTextSizeClassName?: string;
  cancelVariant?: 'icon' | 'text';
  onSave: (cleanP1: string, cleanP2: string, validDupr?: number) => void;
  onCancel: () => void;
}

export function InlinePairEditForm({
  initialP1Name,
  initialP2Name,
  initialDupr,
  p1Placeholder = 'Player 1',
  p2Placeholder = 'Player 2',
  duprPlaceholder = 'Team DUPR (opt)',
  className = 'p-2.5 bg-surface-container space-y-2',
  inputBgClassName = 'bg-surface-container-low',
  inputTextSizeClassName = 'text-xs',
  cancelVariant = 'icon',
  onSave,
  onCancel,
}: InlinePairEditFormProps) {
  const [p1Name, setP1Name] = useState(initialP1Name);
  const [p2Name, setP2Name] = useState(initialP2Name);
  const [dupr, setDupr] = useState(
    initialDupr !== undefined ? initialDupr.toString() : ''
  );

  useEffect(() => {
    setP1Name(initialP1Name);
    setP2Name(initialP2Name);
    setDupr(initialDupr !== undefined ? initialDupr.toString() : '');
  }, [initialP1Name, initialP2Name, initialDupr]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanP1 = p1Name.trim();
    const cleanP2 = p2Name.trim();
    if (!cleanP1 || !cleanP2) return;
    onSave(cleanP1, cleanP2, parseOptionalDupr(dupr));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className={className}>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={p1Name}
          onChange={(e) => setP1Name(e.target.value)}
          placeholder={p1Placeholder}
          className={`${m3Input} min-w-0 flex-1 px-3 py-1.5 ${inputBgClassName} ${inputTextSizeClassName}`}
          autoFocus
        />
        <input
          type="text"
          value={p2Name}
          onChange={(e) => setP2Name(e.target.value)}
          placeholder={p2Placeholder}
          className={`${m3Input} min-w-0 flex-1 px-3 py-1.5 ${inputBgClassName} ${inputTextSizeClassName}`}
        />
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step="0.01"
          min="2.0"
          max="8.0"
          value={dupr}
          onChange={(e) => setDupr(e.target.value)}
          placeholder={duprPlaceholder}
          className={`${m3Input} min-w-0 flex-1 px-3 py-1.5 tabular-nums ${inputBgClassName} ${inputTextSizeClassName}`}
        />
        <button
          type="submit"
          className="shrink-0 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-lg text-xs font-bold cursor-pointer transition-colors"
        >
          Save
        </button>
        {cancelVariant === 'text' ? (
          <button
            type="button"
            onClick={onCancel}
            className="shrink-0 px-2.5 py-1.5 bg-surface-tonal hover:bg-surface-tonal-hover text-ink-secondary rounded-lg text-xs font-semibold cursor-pointer transition-colors"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className={`${m3IconButton} shrink-0 p-1.5`}
            title="Cancel edit"
            aria-label="Cancel edit"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </form>
  );
}