import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type AppTheme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'tandem_theme';

const LIGHT_META_COLOR = '#f1f3f5';
const DARK_META_COLOR = '#09090b';

function readStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light'
      ? 'light'
      : 'dark';
  } catch {
    return 'dark';
  }
}

function applyThemeToDocument(theme: AppTheme) {
  if (typeof document === 'undefined') return;

  const isLight = theme === 'light';
  const root = document.documentElement;
  root.classList.toggle('light', isLight);
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = theme;

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      'content',
      isLight ? LIGHT_META_COLOR : DARK_META_COLOR
    );
  }

  const bugDropScript = document.querySelector(
    'script[data-repo="danieledwardharrington/tandem"]'
  );
  if (bugDropScript) {
    bugDropScript.setAttribute('data-theme', theme);
    bugDropScript.setAttribute('data-bg', isLight ? '#ffffff' : '#18181b');
    bugDropScript.setAttribute('data-text', isLight ? '#18181b' : '#f4f4f5');
    bugDropScript.setAttribute(
      'data-border-color',
      isLight ? 'rgba(24, 24, 27, 0.14)' : 'rgba(255, 255, 255, 0.12)'
    );
    bugDropScript.setAttribute(
      'data-shadow',
      isLight
        ? '0 20px 44px rgba(15, 23, 42, 0.16)'
        : '0 24px 48px rgba(0, 0, 0, 0.65)'
    );
    bugDropScript.setAttribute('data-color', isLight ? '#65a30d' : '#a3e635');
  }
}

interface ThemeContextValue {
  theme: AppTheme;
  isLight: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(readStoredTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota or private-mode access errors
    }
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo(
    () => ({
      theme,
      isLight: theme === 'light',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeContext must be used within a ThemeProvider');
  }
  return ctx;
}
