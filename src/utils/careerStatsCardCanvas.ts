import { CareerStatKey, MeProfile } from '../types';
import {
  ALL_CAREER_STATS,
  LifetimeStats,
  STAT_META_MAP,
  StatDisplayMeta,
} from '../constants/careerStats';
import { DEFAULT_HIGHLIGHTED_STATS } from './parsers';

export type CareerShareMode = 'highlighted' | 'all';

function drawRoundedRect(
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

function fitTextWithEllipsis(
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

function loadLogoImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderCareerStatsCardBlob(
  meProfile: MeProfile,
  stats: LifetimeStats | null,
  highlightedStats: CareerStatKey[],
  mode: CareerShareMode
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const WIDTH = 1080;
  const HEIGHT = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  const fontStack =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const monoStack =
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // 1. Base zinc-950 surface & subtle ambient radial glow
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const ambientGlow = ctx.createRadialGradient(
    WIDTH / 2,
    180,
    40,
    WIDTH / 2,
    240,
    680
  );
  ambientGlow.addColorStop(0, 'rgba(163, 230, 53, 0.11)');
  ambientGlow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = ambientGlow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Outer card frame
  drawRoundedRect(ctx, 36, 36, WIDTH - 72, HEIGHT - 72, 44);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. Top Tandem Logo Header
  const logoImg = await loadLogoImage('/tandem-text-logo.svg');
  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const targetH = 44;
    const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
    const targetW = Math.min(340, targetH * aspect);
    const drawH = targetW / aspect;
    ctx.drawImage(
      logoImg,
      (WIDTH - targetW) / 2,
      82 + (targetH - drawH) / 2,
      targetW,
      drawH
    );
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 34px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TANDEM', WIDTH / 2, 104);
  }

  // 3. Eyebrow Label + Player Name + Metadata Pill
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#a3e635';
  ctx.font = `800 17px ${fontStack}`;
  ctx.fillText('CAREER STATS', WIDTH / 2, 162);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 50px ${fontStack}`;
  const cleanName = fitTextWithEllipsis(ctx, meProfile.name, WIDTH - 160);
  ctx.fillText(cleanName, WIDTH / 2, 214);

  const sessionsCount = stats?.sessionsCount ?? 0;
  const gamesCount = stats?.games ?? 0;
  const metaParts: string[] = [];
  if (meProfile.dupr !== undefined) {
    metaParts.push(`DUPR ${meProfile.dupr.toFixed(2)}`);
  }
  metaParts.push(
    `${sessionsCount} ${sessionsCount === 1 ? 'Session' : 'Sessions'}`
  );
  metaParts.push(`${gamesCount} ${gamesCount === 1 ? 'Game' : 'Games'}`);
  const metaText = metaParts.join('  •  ');

  ctx.font = `600 19px ${fontStack}`;
  const metaTextW = ctx.measureText(metaText).width;
  const metaPillW = Math.min(WIDTH - 140, metaTextW + 48);
  const metaPillH = 42;
  const metaPillX = (WIDTH - metaPillW) / 2;
  const metaPillY = 262;

  drawRoundedRect(ctx, metaPillX, metaPillY, metaPillW, metaPillH, 21);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#a1a1aa';
  ctx.fillText(
    fitTextWithEllipsis(ctx, metaText, metaPillW - 32),
    WIDTH / 2,
    metaPillY + metaPillH / 2 + 1
  );

  // 4. Stats Body
  const effectiveMode: CareerShareMode =
    mode === 'highlighted' && highlightedStats.length > 0
      ? 'highlighted'
      : 'all';

  if (effectiveMode === 'highlighted') {
    const items: StatDisplayMeta[] = highlightedStats
      .map((k) => STAT_META_MAP[k])
      .filter((m): m is StatDisplayMeta => Boolean(m));

    const count = items.length;
    const cardW = count === 1 ? 520 : count === 2 ? 430 : 292;
    const cardH = count === 1 ? 470 : 450;
    const gap = count === 2 ? 32 : 24;
    const totalW = count * cardW + (count - 1) * gap;
    const startX = (WIDTH - totalW) / 2;
    const cardY = 445;

    items.forEach((meta, idx) => {
      const x = startX + idx * (cardW + gap);
      const cx = x + cardW / 2;

      // Soft ambient glow behind centerpiece cards
      const glow = ctx.createRadialGradient(
        cx,
        cardY + cardH * 0.45,
        20,
        cx,
        cardY + cardH * 0.45,
        cardW * 0.9
      );
      glow.addColorStop(0, 'rgba(163, 230, 53, 0.14)');
      glow.addColorStop(1, 'rgba(163, 230, 53, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 30, cardY - 30, cardW + 60, cardH + 60);

      // Card surface
      drawRoundedRect(ctx, x, cardY, cardW, cardH, 34);
      ctx.fillStyle = '#18181b';
      ctx.fill();

      const topSheen = ctx.createLinearGradient(0, cardY, 0, cardY + 180);
      topSheen.addColorStop(0, 'rgba(163, 230, 53, 0.10)');
      topSheen.addColorStop(1, 'rgba(24, 24, 27, 0)');
      ctx.fillStyle = topSheen;
      ctx.fill();

      drawRoundedRect(ctx, x, cardY, cardW, cardH, 34);
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Top lime accent pill bar
      const pillBarW = 54;
      const pillBarH = 6;
      drawRoundedRect(
        ctx,
        cx - pillBarW / 2,
        cardY + 34,
        pillBarW,
        pillBarH,
        3
      );
      ctx.fillStyle = '#a3e635';
      ctx.fill();

      // Stat Label
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `800 19px ${fontStack}`;
      ctx.fillText(meta.label.toUpperCase(), cx, cardY + 92);

      // Hero Stat Value
      const valueText = meta.formatValue(stats);
      const baseValueSize =
        count === 1
          ? 104
          : count === 2
          ? 84
          : valueText.length >= 6
          ? 56
          : 68;
      ctx.fillStyle = meta.getCanvasHexColor(stats);
      ctx.font = `800 ${baseValueSize}px ${
        meta.isMono ? monoStack : fontStack
      }`;
      ctx.fillText(
        fitTextWithEllipsis(ctx, valueText, cardW - 40),
        cx,
        cardY + cardH * 0.54
      );

      // Sub-label caption
      const subLabel = meta.getSubLabel?.(stats);
      if (subLabel) {
        ctx.fillStyle = '#71717a';
        ctx.font = `600 18px ${fontStack}`;
        ctx.fillText(
          fitTextWithEllipsis(ctx, subLabel, cardW - 40),
          cx,
          cardY + cardH - 54
        );
      }
    });
  } else {
    // ALL STATS MODE: 3 Top Hero Cards + 2x4 Bento Grid (11 stats total)
    const topKeys: CareerStatKey[] = [...highlightedStats];
    for (const fallbackKey of DEFAULT_HIGHLIGHTED_STATS) {
      if (topKeys.length >= 3) break;
      if (!topKeys.includes(fallbackKey)) topKeys.push(fallbackKey);
    }
    for (const item of ALL_CAREER_STATS) {
      if (topKeys.length >= 3) break;
      if (!topKeys.includes(item.key)) topKeys.push(item.key);
    }

    const topMetas = topKeys
      .map((k) => STAT_META_MAP[k])
      .filter((m): m is StatDisplayMeta => Boolean(m));
    const remainingMetas = ALL_CAREER_STATS.filter(
      (item) => !topKeys.includes(item.key)
    );

    const containerW = 924;
    const containerX = (WIDTH - containerW) / 2;

    // Top 3 Hero Cards
    const heroGap = 20;
    const heroCardW = (containerW - heroGap * 2) / 3;
    const heroCardH = 236;
    const heroY = 352;

    topMetas.forEach((meta, idx) => {
      const x = containerX + idx * (heroCardW + heroGap);
      const cx = x + heroCardW / 2;
      const isPinned = highlightedStats.includes(meta.key);

      drawRoundedRect(ctx, x, heroY, heroCardW, heroCardH, 28);
      ctx.fillStyle = isPinned ? '#171d16' : '#18181b';
      ctx.fill();

      drawRoundedRect(ctx, x, heroY, heroCardW, heroCardH, 28);
      ctx.strokeStyle = isPinned
        ? 'rgba(163, 230, 53, 0.36)'
        : 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `700 16px ${fontStack}`;
      ctx.fillText(meta.label.toUpperCase(), cx, heroY + 46);

      const valueText = meta.formatValue(stats);
      const fontSize = valueText.length >= 6 ? 48 : 56;
      ctx.fillStyle = meta.getCanvasHexColor(stats);
      ctx.font = `800 ${fontSize}px ${meta.isMono ? monoStack : fontStack}`;
      ctx.fillText(
        fitTextWithEllipsis(ctx, valueText, heroCardW - 32),
        cx,
        heroY + 124
      );

      const subLabel = meta.getSubLabel?.(stats);
      if (subLabel) {
        ctx.fillStyle = '#71717a';
        ctx.font = `600 15px ${fontStack}`;
        ctx.fillText(
          fitTextWithEllipsis(ctx, subLabel, heroCardW - 32),
          cx,
          heroY + 190
        );
      }
    });

    // Bottom 2x4 Bento Grid (8 remaining stats)
    const gridY = heroY + heroCardH + 22;
    const colGap = 20;
    const rowGap = 18;
    const cellW = (containerW - colGap) / 2;
    const cellH = 142;

    remainingMetas.forEach((meta, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = containerX + col * (cellW + colGap);
      const y = gridY + row * (cellH + rowGap);

      drawRoundedRect(ctx, x, y, cellW, cellH, 24);
      ctx.fillStyle = '#18181b';
      ctx.fill();

      drawRoundedRect(ctx, x, y, cellW, cellH, 24);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Left side: Label + Sub-caption
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e4e4e7';
      ctx.font = `700 22px ${fontStack}`;
      ctx.fillText(meta.label, x + 28, y + 54);

      const subLabel = meta.getSubLabel?.(stats);
      if (subLabel) {
        ctx.fillStyle = '#71717a';
        ctx.font = `500 16px ${fontStack}`;
        ctx.fillText(subLabel, x + 28, y + 92);
      }

      // Right side: Stat Value
      ctx.textAlign = 'right';
      ctx.fillStyle = meta.getCanvasHexColor(stats);
      ctx.font = `800 36px ${meta.isMono ? monoStack : fontStack}`;
      ctx.fillText(meta.formatValue(stats), x + cellW - 28, y + cellH / 2 + 2);
    });
  }

  // 5. Subtle Footer Caption
  ctx.textAlign = 'center';
  ctx.fillStyle = '#52525b';
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText(
    'Tandem Pickleball  •  Lifetime Career Stats',
    WIDTH / 2,
    HEIGHT - 68
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export career stats image.'));
    }, 'image/png');
  });
}