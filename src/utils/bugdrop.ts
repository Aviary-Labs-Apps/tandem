import type { AppTheme } from '../context/ThemeContext';

interface BugDropApi {
  open: () => void;
  close: () => void;
  hide: () => void;
  show: () => void;
  isOpen: () => boolean;
  isButtonVisible: () => boolean;
  setTheme?: (theme: AppTheme | 'auto') => void;
}

declare global {
  interface Window {
    BugDrop?: BugDropApi;
  }
}

const BUGDROP_LIGHT_VARS: Record<string, string> = {
  '--bd-bg-primary': '#ffffff',
  '--bd-bg-secondary': '#f5f6f8',
  '--bd-bg-tertiary': '#ebedf0',
  '--bd-text-primary': '#18181b',
  '--bd-text-secondary': '#52525b',
  '--bd-text-muted': '#71717a',
  '--bd-border': '#d4d4d8',
  '--bd-border-width': '1px',
  '--bd-border-style': '1px solid #d4d4d8',
  '--bd-primary': '#4d7c0f',
  '--bd-primary-hover': '#3f6212',
  '--bd-primary-text': '#ffffff',
  '--bd-border-focus': '#65a30d',
  '--bd-overlay-bg': 'rgba(15, 23, 42, 0.42)',
  '--bd-shadow-sm': '0 1px 2px rgba(15, 23, 42, 0.06)',
  '--bd-shadow-md': '0 6px 16px rgba(15, 23, 42, 0.1)',
  '--bd-shadow-lg':
    '0 24px 48px rgba(15, 23, 42, 0.16), 0 6px 16px rgba(15, 23, 42, 0.08)',
  '--bd-shadow-glow': 'none',
  '--bd-success': '#15803d',
  '--bd-error': '#be123c',
};

const BUGDROP_DARK_VARS: Record<string, string> = {
  '--bd-bg-primary': '#202024',
  '--bd-bg-secondary': '#18181b',
  '--bd-bg-tertiary': '#27272a',
  '--bd-text-primary': '#f4f4f5',
  '--bd-text-secondary': '#a1a1aa',
  '--bd-text-muted': '#71717a',
  '--bd-border': '#3f3f46',
  '--bd-border-width': '1px',
  '--bd-border-style': '1px solid #3f3f46',
  '--bd-primary': '#a3e635',
  '--bd-primary-hover': '#bef264',
  '--bd-primary-text': '#09090b',
  '--bd-border-focus': '#a3e635',
  '--bd-overlay-bg': 'rgba(0, 0, 0, 0.65)',
  '--bd-shadow-sm': '0 1px 2px rgba(0, 0, 0, 0.35)',
  '--bd-shadow-md': '0 8px 20px rgba(0, 0, 0, 0.45)',
  '--bd-shadow-lg': '0 24px 48px rgba(0, 0, 0, 0.5)',
  '--bd-shadow-glow': 'none',
  '--bd-success': '#15803d',
  '--bd-error': '#fda4af',
};

export function syncBugDropTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const isLight = theme === 'light';

  const bugDropScript = document.querySelector(
    'script[data-repo="danieledwardharrington/tandem"]'
  );
  if (bugDropScript) {
    bugDropScript.setAttribute('data-theme', theme);
    bugDropScript.setAttribute('data-bg', isLight ? '#ffffff' : '#202024');
    bugDropScript.setAttribute('data-text', isLight ? '#18181b' : '#f4f4f5');
    bugDropScript.setAttribute(
      'data-border-color',
      isLight ? '#d4d4d8' : '#3f3f46'
    );
    bugDropScript.setAttribute('data-shadow', 'soft');
    bugDropScript.setAttribute('data-color', isLight ? '#4d7c0f' : '#a3e635');
  }

  // Let BugDrop toggle internal dark state first; then override its frozen load-time vars
  window.BugDrop?.setTheme?.(theme);

  const host = document.getElementById('bugdrop-host');
  const roots = host?.shadowRoot?.querySelectorAll('.bd-root');
  if (!roots || roots.length === 0) return;

  const vars = isLight ? BUGDROP_LIGHT_VARS : BUGDROP_DARK_VARS;
  roots.forEach((bdRoot) => {
    if (!(bdRoot instanceof HTMLElement)) return;
    bdRoot.classList.toggle('bd-dark', !isLight);
    bdRoot.style.color = isLight ? '#18181b' : '#f4f4f5';
    for (const [prop, val] of Object.entries(vars)) {
      bdRoot.style.setProperty(prop, val);
    }
  });
}

export function isBugDropReady(): boolean {
  return typeof window !== 'undefined' && typeof window.BugDrop?.open === 'function';
}

export function subscribeBugDropReady(onReady: () => void): () => void {
  if (isBugDropReady()) {
    onReady();
    return () => {};
  }

  const handler = () => onReady();
  window.addEventListener('bugdrop:ready', handler);
  document.addEventListener('bugdrop:ready', handler);

  return () => {
    window.removeEventListener('bugdrop:ready', handler);
    document.removeEventListener('bugdrop:ready', handler);
  };
}

export function openBugDrop(): boolean {
  if (!isBugDropReady()) return false;
  const activeTheme: AppTheme = document.documentElement.classList.contains('light')
    ? 'light'
    : 'dark';
  syncBugDropTheme(activeTheme);
  window.BugDrop!.open();
  return true;
}