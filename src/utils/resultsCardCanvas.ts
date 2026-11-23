import { LeaderboardRow, Player, TournamentSession } from '../types';

export interface PodiumStandingEntry {
  key: string;
  rank: number;
  displayName: string;
  teamNames?: [string, string];
  duprText?: string;
  isMe: boolean;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number;
  pointDiff: number;
  pointsFor: number;
}

export interface PodiumSummaryData {
  entries: PodiumStandingEntry[];
  top3: PodiumStandingEntry[];
  requesterEntry: PodiumStandingEntry | null;
}

export function buildPodiumSummary(
  session: TournamentSession,
  leaderboard: LeaderboardRow[],
  playerLookup: Record<string, Player>,
  activeSessionMeId?: string
): PodiumSummaryData {
  const isFixed = session.settings.partnerFormat === 'fixed';
  const entries: PodiumStandingEntry[] = [];

  if (isFixed) {
    const seenTeams = new Set<string>();

    leaderboard.forEach((row) => {
      const player = playerLookup[row.playerId];
      const teamId = player?.teamId;

      if (teamId) {
        if (seenTeams.has(teamId)) return;
        seenTeams.add(teamId);

        const members = session.players.filter((p) => p.teamId === teamId);
        const p1 = members[0] || player;
        const p2 = members[1];
        const memberIds = members.map((m) => m.id);
        const isMe = Boolean(
          activeSessionMeId && memberIds.includes(activeSessionMeId)
        );

        let duprText: string | undefined;
        if (p1?.dupr !== undefined && p2?.dupr !== undefined) {
          duprText =
            Math.abs(p1.dupr - p2.dupr) < 0.005
              ? p1.dupr.toFixed(2)
              : `${((p1.dupr + p2.dupr) / 2).toFixed(2)} avg`;
        } else if (p1?.dupr !== undefined) {
          duprText = p1.dupr.toFixed(2);
        } else if (p2?.dupr !== undefined) {
          duprText = p2.dupr.toFixed(2);
        }

        const displayName = p2 ? `${p1.name} & ${p2.name}` : p1.name;

        entries.push({
          key: teamId,
          rank: entries.length + 1,
          displayName,
          teamNames: p2 ? [p1.name, p2.name] : undefined,
          duprText,
          isMe,
          gamesPlayed: row.gamesPlayed,
          wins: row.wins,
          losses: row.losses,
          winPct: row.winPct,
          pointDiff: row.pointDiff,
          pointsFor: row.pointsFor,
        });
      } else {
        entries.push({
          key: row.playerId,
          rank: entries.length + 1,
          displayName: row.name,
          duprText: row.dupr !== undefined ? row.dupr.toFixed(2) : undefined,
          isMe: Boolean(activeSessionMeId && row.playerId === activeSessionMeId),
          gamesPlayed: row.gamesPlayed,
          wins: row.wins,
          losses: row.losses,
          winPct: row.winPct,
          pointDiff: row.pointDiff,
          pointsFor: row.pointsFor,
        });
      }
    });
  } else {
    leaderboard.forEach((row, idx) => {
      entries.push({
        key: row.playerId,
        rank: idx + 1,
        displayName: row.name,
        duprText: row.dupr !== undefined ? row.dupr.toFixed(2) : undefined,
        isMe: Boolean(activeSessionMeId && row.playerId === activeSessionMeId),
        gamesPlayed: row.gamesPlayed,
        wins: row.wins,
        losses: row.losses,
        winPct: row.winPct,
        pointDiff: row.pointDiff,
        pointsFor: row.pointsFor,
      });
    });
  }

  const top3 = entries.slice(0, 3);
  const requesterEntry = entries.find((e) => e.isMe) ?? null;

  return {
    entries,
    top3,
    requesterEntry,
  };
}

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
  activeSessionMeId?: string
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

  // 1. Base zinc-950 canvas & ambient top radial glow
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
  ambientGlow.addColorStop(0, 'rgba(163, 230, 53, 0.10)');
  ambientGlow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = ambientGlow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle outer frame
  drawRoundedRect(ctx, 36, 36, WIDTH - 72, HEIGHT - 72, 44);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. Top Logo Header (/tandem-text-logo.svg)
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

  // 3. Session Title & Metadata Pill
  ctx.fillStyle = '#ffffff';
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
  const metaText = `${dateLabel}  •  ${session.rounds.length} ${
    session.rounds.length === 1 ? 'Round' : 'Rounds'
  }  •  ${formatLabel}`;

  ctx.font = `600 19px ${fontStack}`;
  const metaTextW = ctx.measureText(metaText).width;
  const metaPillW = Math.min(WIDTH - 120, metaTextW + 48);
  const metaPillH = 42;
  const metaPillX = (WIDTH - metaPillW) / 2;
  const metaPillY = 216;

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

  // 4. Podium Columns
  const { top3, requesterEntry } = buildPodiumSummary(
    session,
    leaderboard,
    playerLookup,
    activeSessionMeId
  );

  const PODIUM_BOTTOM = requesterEntry && requesterEntry.rank >= 4 ? 1058 : 1120;

  if (top3.length === 0) {
    ctx.fillStyle = '#71717a';
    ctx.font = `500 26px ${fontStack}`;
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

      // Extra radial flourish behind podium card when requester is on the podium
      if (entry.isMe) {
        const meGlow = ctx.createRadialGradient(
          centerX,
          colY + colH * 0.42,
          20,
          centerX,
          colY + colH * 0.42,
          colW * 0.95
        );
        meGlow.addColorStop(0, 'rgba(163, 230, 53, 0.24)');
        meGlow.addColorStop(1, 'rgba(163, 230, 53, 0)');
        ctx.fillStyle = meGlow;
        ctx.fillRect(colX - 40, colY - 40, colW + 80, colH + 80);
      }

      // Column Surface
      drawRoundedRect(ctx, colX, colY, colW, colH, 32);
      ctx.fillStyle = entry.isMe ? '#1a2218' : '#18181b';
      ctx.fill();

      // Top inner highlight gradient for 1st place or "Me"
      if (entry.isMe || entry.rank === 1) {
        const topSheen = ctx.createLinearGradient(0, colY, 0, colY + 220);
        topSheen.addColorStop(
          0,
          entry.isMe
            ? 'rgba(163, 230, 53, 0.16)'
            : 'rgba(163, 230, 53, 0.08)'
        );
        topSheen.addColorStop(1, 'rgba(24, 24, 27, 0)');
        ctx.fillStyle = topSheen;
        ctx.fill();
      }

      // Column Border
      drawRoundedRect(ctx, colX, colY, colW, colH, 32);
      ctx.strokeStyle = entry.isMe
        ? '#a3e635'
        : entry.rank === 1
        ? 'rgba(163, 230, 53, 0.40)'
        : 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = entry.isMe ? 3 : 2;
      ctx.stroke();

      // Rank Badge at top of column
      const rankLabel =
        entry.rank === 1 ? '1ST PLACE' : entry.rank === 2 ? '2ND' : '3RD';
      ctx.font = `800 17px ${fontStack}`;
      const badgeTextW = ctx.measureText(rankLabel).width;
      const hasCrown = entry.rank === 1;
      const badgeW = badgeTextW + (hasCrown ? 54 : 34);
      const badgeH = 36;
      const badgeX = centerX - badgeW / 2;
      const badgeY = colY + 28;

      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 18);
      ctx.fillStyle =
        entry.rank === 1
          ? 'rgba(163, 230, 53, 0.16)'
          : 'rgba(255, 255, 255, 0.07)';
      ctx.fill();

      if (hasCrown) {
        drawCrownIcon(ctx, badgeX + 24, badgeY + badgeH / 2, 18, '#a3e635');
        ctx.fillStyle = '#a3e635';
        ctx.textAlign = 'left';
        ctx.fillText(rankLabel, badgeX + 40, badgeY + badgeH / 2 + 1);
      } else {
        ctx.fillStyle = entry.rank === 2 ? '#e4e4e7' : '#a1a1aa';
        ctx.textAlign = 'center';
        ctx.fillText(rankLabel, centerX, badgeY + badgeH / 2 + 1);
      }

      // "YOU" Flourish Pill when requester is on the podium
      let cursorY = badgeY + badgeH + 22;
      if (entry.isMe) {
        const youW = 74;
        const youH = 28;
        drawRoundedRect(ctx, centerX - youW / 2, cursorY, youW, youH, 14);
        ctx.fillStyle = '#a3e635';
        ctx.fill();

        ctx.fillStyle = '#09090b';
        ctx.font = `800 15px ${fontStack}`;
        ctx.textAlign = 'center';
        ctx.fillText('YOU', centerX, cursorY + youH / 2 + 1);
        cursorY += youH + 20;
      } else {
        cursorY += 12;
      }

      // Player or Fixed Team Names
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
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
        ctx.fillStyle = '#e4e4e7';
        ctx.font = `600 25px ${fontStack}`;
        ctx.fillText(line2, centerX, cursorY + 48);
        cursorY += 76;
      } else {
        ctx.font = `700 31px ${fontStack}`;
        const line = fitTextWithEllipsis(ctx, entry.displayName, maxNameW);
        ctx.fillText(line, centerX, cursorY + 18);
        cursorY += 46;
      }

      // Optional DUPR Pill
      if (entry.duprText) {
        ctx.font = `600 16px ${monoStack}`;
        const duprLabel = `DUPR ${entry.duprText}`;
        const duprW = ctx.measureText(duprLabel).width + 24;
        const duprH = 28;
        drawRoundedRect(ctx, centerX - duprW / 2, cursorY, duprW, duprH, 9);
        ctx.fillStyle = entry.isMe
          ? 'rgba(163, 230, 53, 0.14)'
          : 'rgba(255, 255, 255, 0.06)';
        ctx.fill();

        ctx.fillStyle = entry.isMe ? '#bef264' : '#a1a1aa';
        ctx.fillText(duprLabel, centerX, cursorY + duprH / 2 + 1);
      }

      // Stats Block anchored cleanly to bottom of column
      const statsTop = PODIUM_BOTTOM - 286;

      ctx.strokeStyle = entry.isMe
        ? 'rgba(163, 230, 53, 0.22)'
        : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(colX + 28, statsTop);
      ctx.lineTo(colX + colW - 28, statsTop);
      ctx.stroke();

      // Stat 1: Record
      ctx.fillStyle = '#71717a';
      ctx.font = `700 14px ${fontStack}`;
      ctx.fillText('RECORD', centerX, statsTop + 34);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 28px ${monoStack}`;
      ctx.fillText(`${entry.wins}W – ${entry.losses}L`, centerX, statsTop + 68);

      // Stat 2: Point Differential
      ctx.fillStyle = '#71717a';
      ctx.font = `700 14px ${fontStack}`;
      ctx.fillText('POINT DIFF', centerX, statsTop + 118);

      const diffPrefix = entry.pointDiff > 0 ? '+' : '';
      ctx.fillStyle =
        entry.pointDiff > 0
          ? '#a3e635'
          : entry.pointDiff < 0
          ? '#fda4af'
          : '#e4e4e7';
      ctx.font = `700 28px ${monoStack}`;
      ctx.fillText(`${diffPrefix}${entry.pointDiff}`, centerX, statsTop + 152);

      // Stat 3: Win %
      ctx.fillStyle = '#71717a';
      ctx.font = `700 14px ${fontStack}`;
      ctx.fillText('WIN RATE', centerX, statsTop + 202);

      ctx.fillStyle = '#d4d4d8';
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

    drawRoundedRect(ctx, stripX, stripY, stripW, stripH, 22);
    ctx.fillStyle = 'rgba(163, 230, 53, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const diffPrefix = requesterEntry.pointDiff > 0 ? '+' : '';
    const summaryText = `Finished #${requesterEntry.rank}   •   ${requesterEntry.wins}W – ${requesterEntry.losses}L   •   ${diffPrefix}${requesterEntry.pointDiff} Diff   •   ${Math.round(requesterEntry.winPct * 100)}% Win`;

    ctx.font = `600 21px ${fontStack}`;
    const textW = ctx.measureText(summaryText).width;
    const pillW = 66;
    const totalContentW = pillW + 16 + textW;
    const contentStartX = WIDTH / 2 - totalContentW / 2;

    drawRoundedRect(
      ctx,
      contentStartX,
      stripY + (stripH - 30) / 2,
      pillW,
      30,
      15
    );
    ctx.fillStyle = '#a3e635';
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.font = `800 15px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText('YOU', contentStartX + pillW / 2, stripY + stripH / 2 + 1);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = `600 21px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      summaryText,
      contentStartX + pillW + 16,
      stripY + stripH / 2 + 1
    );
  }

  // 6. Subtle Footer Caption
  ctx.textAlign = 'center';
  ctx.fillStyle = '#52525b';
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText(
    `Pickleball Round Robin  •  Room ${session.code}`,
    WIDTH / 2,
    HEIGHT - 68
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export results image.'));
    }, 'image/png');
  });
}