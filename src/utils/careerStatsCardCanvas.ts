import { CareerStatKey, MeProfile } from '../types';
import type { AppTheme } from '../context/ThemeContext';
import {
  ALL_CAREER_STATS,
  LifetimeStats,
  STAT_META_MAP,
  StatDisplayMeta,
} from '../constants/careerStats';
import { getCanvasTheme } from '../constants/ui';
import { DEFAULT_HIGHLIGHTED_STATS } from './parsers';
import {
  canvasToPngBlob,
  drawRoundedRect,
  drawTandemLogoHeader,
  fitTextWithEllipsis,
} from './canvas';

export type CareerShareMode = 'highlighted' | 'all';

export async function renderCareerStatsCardBlob(
  meProfile: MeProfile,
  stats: LifetimeStats | null,
  highlightedStats: CareerStatKey[],
  mode: CareerShareMode,
  theme: AppTheme = 'dark'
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

  const palette = getCanvasTheme(theme);
  const fontStack = palette.fontSans;
  const monoStack = palette.fontMono;

  // 1. Flat Material surface background & crisp outer card border
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawRoundedRect(ctx, 36, 36, WIDTH - 72, HEIGHT - 72, 24);
  ctx.strokeStyle = palette.outlineVariant;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. Top Tandem Logo Header
  await drawTandemLogoHeader(ctx, WIDTH, fontStack, theme);

  // 3. Eyebrow Label + Player Name + Metadata Container
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = palette.primary;
  ctx.font = `700 17px ${fontStack}`;
  ctx.fillText('CAREER STATS', WIDTH / 2, 162);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 50px ${fontStack}`;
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

  drawRoundedRect(ctx, metaPillX, metaPillY, metaPillW, metaPillH, 12);
  ctx.fillStyle = palette.surfaceContainer;
  ctx.fill();
  ctx.strokeStyle = palette.outlineVariant;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = palette.textSecondary;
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

      // Solid Material surface container
      drawRoundedRect(ctx, x, cardY, cardW, cardH, 20);
      ctx.fillStyle = palette.surfaceContainer;
      ctx.fill();

      drawRoundedRect(ctx, x, cardY, cardW, cardH, 20);
      ctx.strokeStyle = palette.primaryBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Top lime accent bar
      const pillBarW = 48;
      const pillBarH = 4;
      drawRoundedRect(
        ctx,
        cx - pillBarW / 2,
        cardY + 34,
        pillBarW,
        pillBarH,
        2
      );
      ctx.fillStyle = palette.primary;
      ctx.fill();

      // Stat Label
      ctx.textAlign = 'center';
      ctx.fillStyle = palette.textSecondary;
      ctx.font = `700 19px ${fontStack}`;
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
      ctx.fillStyle = meta.getCanvasHexColor(stats, theme);
      ctx.font = `700 ${baseValueSize}px ${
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
        ctx.fillStyle = palette.textMuted;
        ctx.font = `600 18px ${fontStack}`;
        ctx.fillText(
          fitTextWithEllipsis(ctx, subLabel, cardW - 40),
          cx,
          cardY + cardH - 54
        );
      }
    });
  } else {
    // ALL STATS MODE: 3 Top Hero Cards + 2x4 Grid (11 stats total)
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

      drawRoundedRect(ctx, x, heroY, heroCardW, heroCardH, 18);
      ctx.fillStyle = isPinned
        ? palette.primaryContainerTint
        : palette.surfaceContainer;
      ctx.fill();

      drawRoundedRect(ctx, x, heroY, heroCardW, heroCardH, 18);
      ctx.strokeStyle = isPinned
        ? palette.primaryBorder
        : palette.outlineVariant;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = palette.textSecondary;
      ctx.font = `700 16px ${fontStack}`;
      ctx.fillText(meta.label.toUpperCase(), cx, heroY + 46);

      const valueText = meta.formatValue(stats);
      const fontSize = valueText.length >= 6 ? 48 : 56;
      ctx.fillStyle = meta.getCanvasHexColor(stats, theme);
      ctx.font = `700 ${fontSize}px ${meta.isMono ? monoStack : fontStack}`;
      ctx.fillText(
        fitTextWithEllipsis(ctx, valueText, heroCardW - 32),
        cx,
        heroY + 124
      );

      const subLabel = meta.getSubLabel?.(stats);
      if (subLabel) {
        ctx.fillStyle = palette.textMuted;
        ctx.font = `600 15px ${fontStack}`;
        ctx.fillText(
          fitTextWithEllipsis(ctx, subLabel, heroCardW - 32),
          cx,
          heroY + 190
        );
      }
    });

    // Bottom 2x4 Grid (8 remaining stats)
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

      drawRoundedRect(ctx, x, y, cellW, cellH, 16);
      ctx.fillStyle = palette.surfaceContainer;
      ctx.fill();

      drawRoundedRect(ctx, x, y, cellW, cellH, 16);
      ctx.strokeStyle = palette.outlineVariant;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Left side: Label + Sub-caption
      ctx.textAlign = 'left';
      ctx.fillStyle = palette.textTertiary;
      ctx.font = `700 22px ${fontStack}`;
      ctx.fillText(meta.label, x + 28, y + 54);

      const subLabel = meta.getSubLabel?.(stats);
      if (subLabel) {
        ctx.fillStyle = palette.textMuted;
        ctx.font = `400 16px ${fontStack}`;
        ctx.fillText(subLabel, x + 28, y + 92);
      }

      // Right side: Stat Value
      ctx.textAlign = 'right';
      ctx.fillStyle = meta.getCanvasHexColor(stats, theme);
      ctx.font = `700 36px ${meta.isMono ? monoStack : fontStack}`;
      ctx.fillText(meta.formatValue(stats), x + cellW - 28, y + cellH / 2 + 2);
    });
  }

  // 5. Footer Caption
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textFooter;
  ctx.font = `400 18px ${fontStack}`;
  ctx.fillText(
    'Tandem Pickleball  •  Lifetime Career Stats',
    WIDTH / 2,
    HEIGHT - 68
  );

  return canvasToPngBlob(canvas, 'Failed to export career stats image.');
}