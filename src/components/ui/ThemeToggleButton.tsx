import { Moon, Sun } from 'lucide-react';
import { useThemeContext } from '../../context/ThemeContext';
import { m3ButtonOutlined, m3IconButton } from './surfaces';

interface ThemeToggleButtonProps {
  variant?: 'outlined' | 'icon';
}

export function ThemeToggleButton({
  variant = 'outlined',
}: ThemeToggleButtonProps) {
  const { isLight, toggleTheme } = useThemeContext();
  const label = isLight ? 'Switch to dark mode' : 'Switch to light mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={
        variant === 'icon'
          ? `${m3IconButton} shrink-0`
          : `${m3ButtonOutlined} p-2 text-ink-muted hover:text-accent-icon shrink-0`
      }
      title={label}
      aria-label={label}
    >
      {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
    </button>
  );
}
