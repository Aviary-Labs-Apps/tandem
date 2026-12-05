/**
 * Shared Material 3 surface, button, input, chip, and typography tokens
 * so views and modals share a single theme-aware source of truth.
 */
export const m3Card =
  'bg-surface-container border border-outline-variant rounded-2xl';

export const m3CardInteractive =
  'bg-surface-container hover:bg-surface-container-high border border-outline-variant transition-colors cursor-pointer rounded-2xl';

export const m3NestedSurface =
  'bg-surface-container-low border border-outline-variant rounded-xl';

export const m3ElevatedMenu =
  'bg-surface-menu border border-outline rounded-xl shadow-m3-menu';

export const m3DialogContainer =
  'relative w-full bg-surface-floating border border-outline-variant rounded-[28px] p-6 space-y-5 shadow-m3-dialog';

export const m3Input =
  'bg-surface-container-low border border-outline rounded-xl text-ink-strong placeholder:text-ink-subtle focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors';

export const m3ButtonPrimary =
  'bg-lime-400 hover:bg-lime-300 active:bg-lime-400/90 text-zinc-950 font-bold rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none';

export const m3ButtonTonal =
  'bg-surface-tonal hover:bg-surface-tonal-hover text-ink font-semibold rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none';

export const m3ButtonOutlined =
  'bg-surface-container hover:bg-surface-container-high text-ink-secondary border border-outline font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none';

export const m3FilterChip =
  'rounded-lg text-xs font-semibold border transition-colors cursor-pointer';

export const m3IconButton =
  'p-2 rounded-full text-ink-muted hover:text-ink-strong hover:bg-surface-container-highest transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none';

export const m3SectionLabel =
  'text-[11px] font-semibold uppercase tracking-wider text-ink-muted';
