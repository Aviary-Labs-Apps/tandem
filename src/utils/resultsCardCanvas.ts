import { LeaderboardRow, Player, TournamentSession } from '../types';
import type { AppTheme } from '../context/ThemeContext';
import { getCanvasTheme } from '../constants/ui';
import { summarizeSessionProgress } from './scoring';
import {
  canvasToPngBlob,
  drawRoundedRect,
  drawTandemLogoHeader,
  fitTextWithEllipsis,
} from './canvas';
import { buildPodiumSummary } from './podium';
export type { PodiumStandingEntry, PodiumSummaryData } from './podium';
export { buildPodiumSummary };

function drawCrownIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  const halfW = size * 0.55;
  const halfH = size * 0.4;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy + halfH);
  ctx.lineTo(cx - halfW * 1.08, cy - halfH * 0.55);
  ctx.lineTo(cx - halfW * 0.42, cy + halfH * 0.1);
  ctx.lineTo(cx, cy - halfH * 0.95);
  ctx.lineTo(cx + halfW * 0.42, cy + halfH * 0.1);
  ctx.lineTo(cx + halfW * 1.08, cy - halfH * 0.55);
  ctx.lineTo(cx + halfW, cy + halfH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export async function renderResultsCardBlob(
  session: TournamentSession,
  leaderboard: LeaderboardRow[],
  playerLookup: Record<string, Player>,
  activeSessionMeId?: string,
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

  // 1. Flat Material surface canvas & outer border
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawRoundedRect(ctx, 36, 36, WIDTH - 72, HEIGHT - 72, 24);
  ctx.strokeStyle = palette.outlineVariant;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. Top Logo Header
  await drawTandemLogoHeader(ctx, WIDTH, fontStack, theme);

  // 3. Session Title & Metadata Chip
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 42px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cleanTitle = fitTextWithEllipsis(
    ctx,
    session.title || 'Round Robin Results',
    WIDTH - 160
  );
  ctx.fillText(cleanTitle, WIDTH / 2, 174);

  const dateLabel = new Date(
    session.endedAt ?? session.createdAt
  ).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formatLabel =
    session.settings.partnerFormat === 'fixed'
      ? 'Fixed Partners'
      : 'Rotating Partners';
  const progress = summarizeSessionProgress(session);
  const roundsCount =
    progress.activeRoundCount > 0
      ? progress.activeRoundCount
      : session.rounds.length;
  const metaText = `${dateLabel}  •  ${roundsCount} ${
    roundsCount === 1 ? 'Round' : 'Rounds'
  }  •  ${formatLabel}`;

  ctx.font = `600 19px ${fontStack}`;
  const metaTextW = ctx.measureText(metaText).width;
  const metaPillW = Math.min(WIDTH - 120, metaTextW + 48);
  const metaPillH = 42;
  const metaPillX = (WIDTH - metaPillW) / 2;
  const metaPillY = 216;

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

  // 4. Podium Columns
  const { top3, requesterEntry } = buildPodiumSummary(
    session,
    leaderboard,
    playerLookup,
    activeSessionMeId
  );

  const PODIUM_BOTTOM = requesterEntry && requesterEntry.rank >= 4 ? 1058 : 1120;

  if (top3.length === 0) {
    ctx.fillStyle = palette.textMuted;
    ctx.font = `400 26px ${fontStack}`;
    ctx.fillText('No completed matches recorded yet.', WIDTH / 2, 660);
  } else {
    const isTwoSpot = top3.length === 2;
    const orderedSlots = isTwoSpot
      ? [top3[0], top3[1]]
      : top3.length === 1
      ? [top3[0]]
      : [top3[1], top3[0], top3[2]]; // Olympic order: 2nd (left), 1st (center), 3rd (right)

    const colW = isTwoSpot ? 360 : top3.length === 1 ? 420 : 292;
    const gap = isTwoSpot ? 32 : 24;
    const totalRowW =
      orderedSlots.length * colW + (orderedSlots.length - 1) * gap;
    const startX = (WIDTH - totalRowW) / 2;

    orderedSlots.forEach((entry, slotIdx) => {
      const colX = startX + slotIdx * (colW + gap);
      const colH =
        entry.rank === 1 ? 720 : entry.rank === 2 ? 640 : 590;
      const colY = PODIUM_BOTTOM - colH;
      const centerX = colX + colW / 2;

      // Solid Material Column Surface
      drawRoundedRect(ctx, colX, colY, colW, colH, 20);
      ctx.fillStyle = entry.isMe
        ? palette.primaryContainerTint
        : palette.surfaceContainer;
      ctx.fill();

      // Column Border
      drawRoundedRect(ctx, colX, colY, colW, colH, 20);
      ctx.strokeStyle = entry.isMe
        ? palette.primary
        : entry.rank === 1
        ? palette.primaryBorder
        : palette.outline;
      ctx.lineWidth = entry.isMe ? 3 : 2;
      ctx.stroke();

      // Rank Badge at top of column
      const rankLabel =
        entry.rank === 1 ? '1ST PLACE' : entry.rank === 2 ? '2ND' : '3RD';
      ctx.font = `700 17px ${fontStack}`;
      const badgeTextW = ctx.measureText(rankLabel).width;
      const hasCrown = entry.rank === 1;
      const badgeW = badgeTextW + (hasCrown ? 54 : 34);
      const badgeH = 36;
      const badgeX = centerX - badgeW / 2;
      const badgeY = colY + 28;

      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 10);
      ctx.fillStyle =
        entry.rank === 1
          ? palette.primaryTintBg
          : palette.surfaceContainerHigh;
      ctx.fill();

      if (hasCrown) {
        drawCrownIcon(ctx, badgeX + 24, badgeY + badgeH / 2, 18, palette.primary);
        ctx.fillStyle = palette.primary;
        ctx.textAlign = 'left';
        ctx.fillText(rankLabel, badgeX + 40, badgeY + badgeH / 2 + 1);
      } else {
        ctx.fillStyle =
          entry.rank === 2 ? palette.textTertiary : palette.textSecondary;
        ctx.textAlign = 'center';
        ctx.fillText(rankLabel, centerX, badgeY + badgeH / 2 + 1);
      }

      // "YOU" Chip when requester is on the podium
      let cursorY = badgeY + badgeH + 22;
      if (entry.isMe) {
        const youW = 72;
        const youH = 28;
        drawRoundedRect(ctx, centerX - youW / 2, cursorY, youW, youH, 8);
        ctx.fillStyle = palette.primaryFill;
        ctx.fill();

        ctx.fillStyle = palette.onPrimary;
        ctx.font = `700 15px ${fontStack}`;
        ctx.textAlign = 'center';
        ctx.fillText('YOU', centerX, cursorY + youH / 2 + 1);
        cursorY += youH + 20;
      } else {
        cursorY += 12;
      }

      // Player or Fixed Team Names
      ctx.textAlign = 'center';
      ctx.fillStyle = palette.textPrimary;
      const maxNameW = colW - 36;

      if (entry.teamNames) {
        ctx.font = `700 27px ${fontStack}`;
        const line1 = fitTextWithEllipsis(ctx, entry.teamNames[0], maxNameW);
        const line2 = fitTextWithEllipsis(
          ctx,
          `& ${entry.teamNames[1]}`,
          maxNameW
        );
        ctx.fillText(line1, centerX, cursorY + 14);
        ctx.fillStyle = palette.textTertiary;
        ctx.font = `600 25px ${fontStack}`;
        ctx.fillText(line2, centerX, cursorY + 48);
        cursorY += 76;
      } else {
        ctx.font = `700 31px ${fontStack}`;
        const line = fitTextWithEllipsis(ctx, entry.displayName, maxNameW);
        ctx.fillText(line, centerX, cursorY + 18);
        cursorY += 46;
      }

      // Optional DUPR Tag
      if (entry.duprText) {
        ctx.font = `600 16px ${monoStack}`;
        const duprLabel = `DUPR ${entry.duprText}`;
        const duprW = ctx.measureText(duprLabel).width + 24;
        const duprH = 28;
        drawRoundedRect(ctx, centerX - duprW / 2, cursorY, duprW, duprH, 8);
        ctx.fillStyle = entry.isMe
          ? palette.primaryTintBg
          : palette.surfaceContainerHigh;
        ctx.fill();

        ctx.fillStyle = entry.isMe
          ? palette.primaryInkSoft
          : palette.textSecondary;
        ctx.fillText(duprLabel, centerX, cursorY + duprH / 2 + 1);
      }

      // Stats Block anchored cleanly to bottom of column
      const statsTop = PODIUM_BOTTOM - 286;

      ctx.strokeStyle = entry.isMe
        ? palette.primaryDivider
        : palette.outlineVariant;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(colX + 28, statsTop);
      ctx.lineTo(colX + colW - 28, statsTop);
      ctx.stroke();

      // Stat 1: Record
      ctx.fillStyle = palette.textMuted;
      ctx.font = `700 14px ${fontStack}`;
      ctx.fillText('RECORD', centerX, statsTop + 34);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = `700 28px ${monoStack}`;
      ctx.fillText(`${entry.wins}W - ${entry.losses}L`, centerX, statsTop + 68);

      // Stat 2: Point Differential
      ctx.fillStyle = palette.textMuted;
      ctx.font = `700 14px ${fontStack}`;
      ctx.fillText('POINT DIFF', centerX, statsTop + 118);

      const diffPrefix = entry.pointDiff > 0 ? '+' : '';
      ctx.fillStyle =
        entry.pointDiff > 0
          ? palette.primary
          : entry.pointDiff < 0
          ? palette.danger
          : palette.textTertiary;
      ctx.font = `700 28px ${monoStack}`;
      ctx.fillText(`${diffPrefix}${entry.pointDiff}`, centerX, statsTop + 152);

      // Stat 3: Win %
      ctx.fillStyle = palette.textMuted;
      ctx.font = `700 14px ${fontStack}`;
      ctx.fillText('WIN RATE', centerX, statsTop + 202);

      ctx.fillStyle = palette.textStatSoft;
      ctx.font = `700 24px ${monoStack}`;
      ctx.fillText(
        `${Math.round(entry.winPct * 100)}%`,
        centerX,
        statsTop + 234
      );
    });
  }

  // 5. 4th+ Finish Strip (Single line below podium when requester placed 4th or lower)
  if (requesterEntry && requesterEntry.rank >= 4) {
    const stripW = 924;
    const stripH = 68;
    const stripX = (WIDTH - stripW) / 2;
    const stripY = PODIUM_BOTTOM + 34;

    drawRoundedRect(ctx, stripX, stripY, stripW, stripH, 14);
    ctx.fillStyle = palette.primaryContainerTint;
    ctx.fill();
    ctx.strokeStyle = palette.primaryBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    const diffPrefix = requesterEntry.pointDiff > 0 ? '+' : '';
    const summaryText = `Finished #${requesterEntry.rank}   •   ${requesterEntry.wins}W - ${requesterEntry.losses}L   •   ${diffPrefix}${requesterEntry.pointDiff} Diff   •   ${Math.round(requesterEntry.winPct * 100)}% Win`;

    ctx.font = `600 21px ${fontStack}`;
    const textW = ctx.measureText(summaryText).width;
    const pillW = 64;
    const totalContentW = pillW + 16 + textW;
    const contentStartX = WIDTH / 2 - totalContentW / 2;

    drawRoundedRect(
      ctx,
      contentStartX,
      stripY + (stripH - 30) / 2,
      pillW,
      30,
      8
    );
    ctx.fillStyle = palette.primaryFill;
    ctx.fill();

    ctx.fillStyle = palette.onPrimary;
    ctx.font = `700 15px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText('YOU', contentStartX + pillW / 2, stripY + stripH / 2 + 1);

    ctx.fillStyle = palette.textPrimary;
    ctx.font = `600 21px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      summaryText,
      contentStartX + pillW + 16,
      stripY + stripH / 2 + 1
    );
  }

  // 6. Footer Caption
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textFooter;
  ctx.font = `400 18px ${fontStack}`;
  ctx.fillText(
    `Pickleball Round Robin  •  Room ${session.code}`,
    WIDTH / 2,
    HEIGHT - 68
  );

  return canvasToPngBlob(canvas, 'Failed to export results image.');
}