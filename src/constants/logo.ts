import type { AppTheme } from '../context/ThemeContext';

export const TANDEM_LOGO_DARK_SRC = '/tandem-logo-dark.png';
export const TANDEM_LOGO_LIGHT_SRC = '/tandem-logo-light.png';

/**
 * Returns the raster Tandem logo URL matching the active theme.
 */
export function getTandemLogoSrc(theme: AppTheme): string {
  return theme === 'light' ? TANDEM_LOGO_LIGHT_SRC : TANDEM_LOGO_DARK_SRC;
}
