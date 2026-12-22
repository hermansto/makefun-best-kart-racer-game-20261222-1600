// hud.js — race HUD (lap counter, position, timer, item slot, speed and drift
// gauges, minimap), countdown, finish board and the title screen.

import { CONFIG } from './config.js';
import { clamp } from './random.js';
import { itemMeta } from './items.js';

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function fmtTime(t) {
  const safe = Math.max(0, t);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(8,9,18,0.64)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.miniKey = null;
    this.mini = null;
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (game.state === 'title') {
      this.drawTitle(ctx, game, W, H);
      return;
    }
    this.drawRaceHud(ctx, game, W, H);
    if (game.state === 'countdown') this.drawCountdown(ctx, game, W, H);
    if (game.state === 'racing' && game.raceTime < 0.9) this.drawGo(ctx, game, W, H);
    if (game.state === 'finished') this.drawFinish(ctx, game, W, H);
    if (game.paused) {
      ctx.fillStyle = 'rgba(4,5,12,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 42px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2 - 6);
      ctx.font = '400 20px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText('press P to resume', W / 2, H / 2 + 32);
    }
  }

  drawRaceHud(ctx, game, W, H) {
    const player = game.player;
    if (!player) return;
    const theme = game.track.theme;
    const count = game.karts.length;
    const lap = Math.min(CONFIG.laps, player.lap + 1);
    ctx.textBaseline = 'alphabetic';

    // Lap counter + position
    panel(ctx, 24, 22, 252, 98);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 13px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('LAP', 44, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText(`${lap}/${CONFIG.laps}`, 44, 98);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 13px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('POS', 160, 50);
    ctx.fillStyle = theme.accent;
    ctx.font = '800 30px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText(`P${player.place}/${count}`, 158, 84);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 13px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText(fmtTime(game.raceTime), 158, 106);

    // Item slot
    const ix = W - 24 - 262;
    panel(ctx, ix, 22, 262, 108);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 13px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('ITEM', ix + 22, 50);
    if (player.item) {
      const meta = itemMeta(player.item);
      ctx.fillStyle = meta.color;
      ctx.save();
      ctx.translate(ix + 36, 82);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.fillText(meta.name, ix + 60, 82);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '400 12px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.fillText(meta.note, ix + 22, 112);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.font = '600 18px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.fillText('— empty —', ix + 22, 84);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '400 12px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.fillText('drive through a glowing box', ix + 22, 112);
    }

    // Track name strip
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 14px "Segoe UI", system-ui, Arial, sans-serif';
    const modeLabel = game.mode === 'time' ? 'TIME ATTACK' : 'GRAND PRIX';
    ctx.fillText(`${pad2(game.trackIndex + 1)}/${CONFIG.trackCount} · ${game.track.name.toUpperCase()} · ${game.reversed ? 'REVERSE' : 'FORWARD'} · ${modeLabel}`, W / 2, 42);

    // Speed and drift gauges
    const speed = Math.hypot(player.vx, player.vy);
    const spFrac = clamp(speed / (player.baseTop * 1.5), 0, 1);
    const gx = 24;
    const gy = H - 78;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 12px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('SPEED', gx, gy - 6);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(gx, gy, 250, 12, 6);
    ctx.fill();
    const speedGrad = ctx.createLinearGradient(gx, 0, gx + 250, 0);
    speedGrad.addColorStop(0, theme.accent);
    speedGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = speedGrad;
    ctx.beginPath();
    ctx.roundRect(gx, gy, Math.max(8, 250 * spFrac), 12, 6);
    ctx.fill();

    const dy = H - 40;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('DRIFT', gx, dy - 6);
    const charge = player.drift.active ? player.drift.charge : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(gx, dy, 250, 12, 6);
    ctx.fill();
    ctx.fillStyle = charge >= CONFIG.physics.driftReleaseMin ? player.accent : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.roundRect(gx, dy, Math.max(6, 250 * clamp(charge / 1.6, 0, 1)), 12, 6);
    ctx.fill();

    this.drawMinimap(ctx, game, W - 24 - 190, H - 24 - 190, 190);
  }

  drawMinimap(ctx, game, x, y, size) {
    const track = game.track;
    if (this.miniKey !== track.layoutId) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < track.n; i += 2) {
        if (track.x[i] < minX) minX = track.x[i];
        if (track.x[i] > maxX) maxX = track.x[i];
        if (track.y[i] < minY) minY = track.y[i];
        if (track.y[i] > maxY) maxY = track.y[i];
      }
      const pad = 18;
      const scale = Math.min((size - pad * 2) / (maxX - minX), (size - pad * 2) / (maxY - minY));
      this.mini = {
        minX, minY, scale,
        ox: (size - (maxX - minX) * scale) / 2,
        oy: (size - (maxY - minY) * scale) / 2
      };
      this.miniKey = track.layoutId;
    }
    const m = this.mini;
    const map = (wx, wy) => [x + m.ox + (wx - m.minX) * m.scale, y + m.oy + (wy - m.minY) * m.scale];
    ctx.fillStyle = 'rgba(8,9,18,0.64)';
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = rgba(track.theme.accent, 0.55);
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < track.n; i += 3) {
      const [px, py] = map(track.x[i], track.y[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    for (const kart of game.karts) {
      const [px, py] = map(kart.x, kart.y);
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(px, py, kart.isPlayer ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (kart.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  drawCountdown(ctx, game, W, H) {
    const n = clamp(Math.ceil(game.countdown), 1, 3);
    const frac = game.countdown - Math.floor(game.countdown);
    const scale = 1 + 0.18 * frac;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '600 24px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('GET READY', W / 2, H / 2 - 130);
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.fillStyle = game.track.theme.accent;
    ctx.font = '800 150px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText(`${n}`, 0, 0);
    ctx.restore();
  }

  drawGo(ctx, game, W, H) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9bff4f';
    ctx.font = '800 140px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('GO!', W / 2, H / 2);
    ctx.restore();
  }

  drawFinish(ctx, game, W, H) {
    const player = game.player;
    const count = game.karts.length;
    ctx.fillStyle = 'rgba(4,5,12,0.72)';
    ctx.fillRect(0, 0, W, H);
    const pw = 600;
    const ph = 460;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2 - 10;
    panel(ctx, px, py, pw, ph, 22);
    ctx.textAlign = 'center';
    ctx.fillStyle = game.track.theme.accent;
    ctx.font = '800 44px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('FINISH', W / 2, py + 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 68px "Segoe UI", system-ui, Arial, sans-serif';
    if (game.mode === 'time') {
      ctx.fillText('TIME ATTACK', W / 2, py + 160);
    } else {
      ctx.fillText(`P${player.place} of ${count}`, W / 2, py + 160);
    }
    ctx.font = '600 18px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    const winnerName = game.winner ? game.winner.name : (game.standings[0] ? game.standings[0].name : '-');
    ctx.fillText(player.place === 1 && game.mode !== 'time' ? 'winner of the race' : `race winner: ${winnerName}`, W / 2, py + 196);

    ctx.font = '500 19px "Segoe UI", system-ui, Arial, sans-serif';
    let y = py + 244;
    for (let i = 0; i < player.lapTimes.length; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText(`LAP ${i + 1}   ${fmtTime(player.lapTimes[i])}`, W / 2, y);
      y += 30;
    }
    ctx.fillStyle = game.track.theme.accent;
    ctx.font = '700 22px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText(`TOTAL ${fmtTime(player.finishTime)}` + (player.bestLap ? `   ·   BEST LAP ${fmtTime(player.bestLap)}` : ''), W / 2, y + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '500 17px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('R — race again    ·    ESC — title screen', W / 2, py + ph - 34);
  }

  drawTitle(ctx, game, W, H) {
    const theme = game.track.theme;
    const dim = ctx.createLinearGradient(0, 0, W, 0);
    dim.addColorStop(0, 'rgba(5,6,14,0.9)');
    dim.addColorStop(0.62, 'rgba(5,6,14,0.58)');
    dim.addColorStop(1, 'rgba(5,6,14,0.2)');
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const titleGrad = ctx.createLinearGradient(64, 0, 700, 0);
    titleGrad.addColorStop(0, '#ffffff');
    titleGrad.addColorStop(1, theme.accent);
    ctx.font = '800 96px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillStyle = titleGrad;
    ctx.fillText('GLOWLINE', 60, 176);
    const gw = ctx.measureText('GLOWLINE').width;
    ctx.fillStyle = theme.accent;
    ctx.fillText('GP', 60 + gw + 22, 176);

    ctx.font = '500 24px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('every drift burns a glowing groove the next kart can ride', 64, 222);
    ctx.font = '400 18px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText('the racing line is a resource you leave behind, inherit, and steal', 64, 252);

    const badges = [`${CONFIG.layoutCount} LAYOUTS`, `${CONFIG.kartCount} KARTS`, `${CONFIG.itemCount} ITEMS`, `${CONFIG.laps}-LAP FINISHES`];
    let bx = 64;
    ctx.font = '700 15px "Segoe UI", system-ui, Arial, sans-serif';
    for (const label of badges) {
      const w = ctx.measureText(label).width + 28;
      ctx.fillStyle = rgba(theme.accent, 0.16);
      ctx.beginPath();
      ctx.roundRect(bx, 284, w, 34, 17);
      ctx.fill();
      ctx.strokeStyle = rgba(theme.accent, 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, bx + 14, 306);
      bx += w + 12;
    }

    // Track selector
    panel(ctx, 60, 352, 620, 128, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 13px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('◀  ▶  CHOOSE CIRCUIT', 84, 384);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText(`${pad2(game.trackIndex + 1)} / ${CONFIG.trackCount}  ·  ${game.track.name.toUpperCase()}`, 84, 430);
    ctx.fillStyle = theme.accent;
    ctx.font = '700 17px "Segoe UI", system-ui, Arial, sans-serif';
    const dirLabel = game.reversed ? 'REVERSE RUN' : 'FORWARD RUN';
    const modeLabel = game.mode === 'time' ? 'TIME ATTACK · SOLO CLOCK' : `GRAND PRIX · ${CONFIG.kartCount} KARTS · ${CONFIG.laps} LAPS`;
    ctx.fillText(`${dirLabel}   ·   ${modeLabel}`, 84, 462);

    const pulse = 0.65 + 0.35 * Math.sin(game.time * 4);
    ctx.fillStyle = `rgba(255,255,255,${pulse})`;
    ctx.font = '800 28px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', 64, 556);

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '400 15px "Segoe UI", system-ui, Arial, sans-serif';
    ctx.fillText('← → circuit   ·   ↑ ↓ direction   ·   M mode', 64, 610);
    ctx.fillText('race: ← → steer · SPACE drift · SHIFT or click use item · R restart · ESC menu', 64, 636);
    ctx.fillText('mouse: hold left to steer, right-click to fire an item', 64, 662);
  }
}
