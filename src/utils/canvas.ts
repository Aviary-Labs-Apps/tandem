import type { AppTheme } from '../context/ThemeContext';
import { getTandemLogoSrc } from '../constants/logo';
import { getCanvasTheme } from '../constants/ui';

/**
 * Draws a rounded rectangle path onto a 2D canvas context, falling back to quadratic curves
 * when `ctx.roundRect` is unavailable.
 */
export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
  }
  ctx.closePath();
}

/**
 * Truncates `text` with an ellipsis so its measured width fits within `maxWidth`.
 */
export function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/**
 * Loads an image URL asynchronously for canvas drawing, returning `null` on load error.
 */
export function loadLogoImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Draws the centered Tandem header logo onto a share card canvas, with text fallback.
 */
export async function drawTandemLogoHeader(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  fontStack: string,
  theme: AppTheme = 'dark'
): Promise<void> {
  const logoImg = await loadLogoImage(getTandemLogoSrc(theme));
  const palette = getCanvasTheme(theme);
  const label = 'tandem';
  const centerY = 100;

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `600 44px ${fontStack}`;
  ctx.textBaseline = 'middle';

  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const targetH = 62;
    const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
    const targetW = targetH * aspect;
    const gap = 16;
    const textW = ctx.measureText(label).width;
    const totalW = targetW + gap + textW;
    const startX = (canvasWidth - totalW) / 2;

    ctx.drawImage(logoImg, startX, centerY - targetH / 2, targetW, targetH);
    ctx.textAlign = 'left';
    ctx.fillText(label, startX + targetW + gap, centerY + 2);
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(label, canvasWidth / 2, centerY);
  }
}

/**
 * Exports a rendered canvas element to a PNG Blob.
 */
export function canvasToPngBlob(
  canvas: HTMLCanvasElement,
  errorMessage: string
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(errorMessage));
    }, 'image/png');
  });
}
