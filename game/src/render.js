// render.js — canvas renderer: circuit surface, glowing groove field, item
// boxes, pods and shots, karts, particles and the rotating chase camera.

import { CONFIG } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { trackPoint } from './tracks.js';

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 0, y: 0, angle: 0, zoom: CONFIG.camera.zoom };
    this.ready = false;
    this.roadKey = null;
    this.road = null;
    this.lineKey = null;
    this.linePath = null;
  }

  roadPath(track) {
    if (this.roadKey === track.layoutId && this.road) return this.road;
    const p = new Path2D();
    const n = track.n;
    const w = track.halfWidth;
    p.moveTo(track.x[0] + track.nx[0] * w, track.y[0] + track.ny[0] * w);
    for (let i = 1; i < n; i++) p.lineTo(track.x[i] + track.nx[i] * w, track.y[i] + track.ny[i] * w);
    for (let i = n - 1; i >= 0; i--) p.lineTo(track.x[i] - track.nx[i] * w, track.y[i] - track.ny[i] * w);
    p.closePath();
    this.roadKey = track.layoutId;
    this.road = p;
    return p;
  }

  centerLine(track) {
    if (this.lineKey === track.layoutId && this.linePath) return this.linePath;
    const p = new Path2D();
    const n = track.n;
    p.moveTo(track.x[0], track.y[0]);
    for (let i = 4; i < n; i += 4) p.lineTo(track.x[i], track.y[i]);
    p.closePath();
    this.lineKey = track.layoutId;
    this.linePath = p;
    return p;
  }

  updateCamera(game, dt) {
    const cam = this.cam;
    const C = CONFIG.camera;
    const track = game.track;
    if (game.state === 'title' || !game.player) {
      const s = (game.time * 220) % track.length;
      const p = trackPoint(track, s, 0);
      const targetAngle = Math.atan2(p.ty, p.tx) + Math.PI / 2;
      if (!this.ready) {
        cam.x = p.x;
        cam.y = p.y;
        cam.angle = targetAngle;
        cam.zoom = 0.8;
        this.ready = true;
        return;
      }
      const k = 1 - Math.exp(-2.5 * dt);
      cam.x += (p.x - cam.x) * k;
      cam.y += (p.y - cam.y) * k;
      cam.angle += wrapAngle(targetAngle - cam.angle) * k;
      cam.zoom += (0.8 - cam.zoom) * k;
      return;
    }
    const kart = game.player;
    const tx = kart.x + kart.vx * C.lookAhead;
    const ty = kart.y + kart.vy * C.lookAhead;
    const targetAngle = kart.heading + Math.PI / 2;
    let zoom = C.zoom;
    if (game.state === 'countdown') zoom = 1.04;
    if (kart.boost > 0) zoom = C.zoom * 0.92;
    if (game.state === 'finished') zoom = 0.82;
    if (!this.ready) {
      cam.x = tx;
      cam.y = ty;
      cam.angle = targetAngle;
      cam.zoom = zoom;
      this.ready = true;
      return;
    }
    const smooth = 1 - Math.exp(-C.smoothing * dt);
    cam.x += (tx - cam.x) * smooth;
    cam.y += (ty - cam.y) * smooth;
    cam.angle += wrapAngle(targetAngle - cam.angle) * (1 - Math.exp(-4.2 * dt));
    cam.zoom += (zoom - cam.zoom) * smooth;
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const theme = game.track.theme;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, theme.bg[0]);
    bg.addColorStop(1, theme.bg[1]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const haze = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.45, W * 0.72);
    haze.addColorStop(0, rgba(theme.accent, 0.18));
    haze.addColorStop(1, rgba(theme.accent, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, W, H);

    this.updateCamera(game, dt);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.rotate(-this.cam.angle);
    ctx.translate(-this.cam.x, -this.cam.y);
    this.drawTrack(ctx, game.track);
    this.drawGrooves(ctx, game);
    this.drawPatches(ctx, game);
    this.drawBoxes(ctx, game);
    this.drawShots(ctx, game);
    this.drawKarts(ctx, game);
    this.drawParticles(ctx, game);
    ctx.restore();
    this.drawOverlay(ctx, game, W, H);
  }

  drawTrack(ctx, track) {
    const theme = track.theme;
    const road = this.roadPath(track);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = theme.asphalt;
    ctx.fill(road);
    ctx.lineWidth = 10;
    ctx.setLineDash([26, 26]);
    ctx.strokeStyle = rgba(theme.curbA, 0.95);
    ctx.stroke(road);
    ctx.lineDashOffset = 26;
    ctx.strokeStyle = rgba(theme.curbB, 0.9);
    ctx.stroke(road);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = rgba(theme.edge, 0.8);
    ctx.stroke(road);
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 28]);
    ctx.strokeStyle = rgba(theme.edge, 0.14);
    ctx.stroke(this.centerLine(track));
    ctx.setLineDash([]);
    ctx.restore();
    this.drawStartLine(ctx, track);
  }

  drawStartLine(ctx, track) {
    const p = trackPoint(track, 0, 0);
    const hw = track.halfWidth;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    const cols = 12;
    const cellAcross = (hw * 2) / cols;
    const cellAlong = 9;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(248,248,252,0.92)' : 'rgba(12,12,20,0.92)';
        ctx.fillRect(-cellAlong + r * cellAlong, -hw + c * cellAcross, cellAlong, cellAcross);
      }
    }
    ctx.restore();
    // grid slot brackets behind the line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    for (let slot = 0; slot < CONFIG.kartCount; slot++) {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const s = track.length - 110 - row * 86;
      const d = (col === 0 ? -1 : 1) * hw * 0.3;
      const g = trackPoint(track, s, d);
      const half = 20;
      ctx.beginPath();
      ctx.moveTo(g.x - g.nx * half - g.tx * 10, g.y - g.ny * half - g.ty * 10);
      ctx.lineTo(g.x + g.nx * half - g.tx * 10, g.y + g.ny * half - g.ty * 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawGrooves(ctx, game) {
    const segs = game.groove.segs;
    if (!segs.length) return;
    const width = CONFIG.groove.width;
    const grouped = new Map();
    for (const seg of segs) {
      if (seg.life <= 0) continue;
      let arr = grouped.get(seg.color);
      if (!arr) { arr = []; grouped.set(seg.color, arr); }
      arr.push(seg);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [color, arr] of grouped) {
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        let any = false;
        for (const seg of arr) {
          const fade = clamp(seg.life / seg.maxLife, 0, 1);
          const value = (0.25 + 0.75 * fade) * seg.power;
          const b = Math.min(2, Math.floor(value * 3));
          if (b !== band) continue;
          any = true;
          ctx.moveTo(seg.x - seg.dx * 11, seg.y - seg.dy * 11);
          ctx.lineTo(seg.x + seg.dx * 11, seg.y + seg.dy * 11);
        }
        if (!any) continue;
        const alpha = 0.14 + 0.2 * band;
        ctx.strokeStyle = rgba(color, alpha);
        ctx.lineWidth = width * (0.85 + 0.1 * band);
        ctx.stroke();
        ctx.strokeStyle = rgba('#ffffff', alpha * 0.4);
        ctx.lineWidth = width * 0.3;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawPatches(ctx, game) {
    for (const patch of game.patches) {
      const fade = clamp(patch.life / 14, 0, 1);
      ctx.fillStyle = `rgba(16,11,26,${0.45 + 0.35 * fade})`;
      ctx.beginPath();
      ctx.arc(patch.x, patch.y, patch.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(170,120,255,${0.4 * fade})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(patch.x, patch.y, patch.radius - 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawBoxes(ctx, game) {
    const time = game.time;
    for (const box of game.boxes) {
      if (!box.active) {
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(box.x, box.y, 10, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = 'rgba(255,214,120,0.10)';
      ctx.beginPath();
      ctx.arc(box.x, box.y, 27, 0, Math.PI * 2);
      ctx.fill();
      const size = 15 * (1 + 0.1 * Math.sin(time * 4 + box.phase));
      ctx.save();
      ctx.translate(box.x, box.y);
      ctx.rotate(time * 1.3 + box.phase);
      const grad = ctx.createLinearGradient(-size, -size, size, size);
      grad.addColorStop(0, '#fff3c4');
      grad.addColorStop(1, '#ffb347');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-size, -size, size * 2, size * 2, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawShots(ctx, game) {
    const time = game.time;
    for (const pod of game.pods) {
      const blink = pod.arm > 0 ? 0.35 : 0.6 + 0.4 * Math.sin(time * 14);
      ctx.fillStyle = `rgba(255,107,107,${blink})`;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,220,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + time * 2;
        ctx.beginPath();
        ctx.moveTo(pod.x + Math.cos(a) * 13, pod.y + Math.sin(a) * 13);
        ctx.lineTo(pod.x + Math.cos(a) * 18, pod.y + Math.sin(a) * 18);
        ctx.stroke();
      }
    }
    for (const shot of game.projectiles) {
      ctx.fillStyle = 'rgba(255,95,158,0.25)';
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,235,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(shot.x - shot.vx * 0.06, shot.y - shot.vy * 0.06);
      ctx.stroke();
      ctx.fillStyle = '#ff5f9e';
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawKarts(ctx, game) {
    const time = game.time;
    const ordered = game.karts.slice().sort((a, b) => a.dist - b.dist);
    for (const k of ordered) {
      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(3, 6, 20, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      if (k.ride > 0.1) {
        ctx.fillStyle = rgba(k.accent, 0.22 * k.ride);
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 23, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.rotate(k.heading + (k.spin > 0 ? k.spinAngle : 0));
      if (k.ghost > 0) ctx.globalAlpha = 0.6;
      if (k.boost > 0) {
        const fl = 18 + 26 * Math.min(1, k.boost) * (0.75 + 0.25 * Math.sin(time * 40));
        const grad = ctx.createLinearGradient(-16, 0, -16 - fl, 0);
        grad.addColorStop(0, rgba(k.accent, 0.95));
        grad.addColorStop(1, rgba(k.color, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-14, -8);
        ctx.lineTo(-16 - fl, 0);
        ctx.lineTo(-14, 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#0c0d14';
      for (const [wx, wy] of [[-11, -12], [-11, 12], [12, -12], [12, 12]]) {
        ctx.beginPath();
        ctx.roundRect(wx - 5, wy - 3, 10, 6, 2);
        ctx.fill();
      }
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.roundRect(-16, -10, 34, 20, 7);
      ctx.fill();
      ctx.fillStyle = k.accent;
      ctx.beginPath();
      ctx.roundRect(8, -7, 12, 14, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(10,10,18,0.85)';
      ctx.beginPath();
      ctx.ellipse(-2, 0, 8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = k.accent;
      ctx.beginPath();
      ctx.arc(-2, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-13, -2, 6, 4);
      ctx.restore();

      if (k.shield > 0) {
        const pulse = 0.65 + 0.25 * Math.sin(time * 6);
        ctx.strokeStyle = rgba('#c9b8ff', pulse);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (k.overclock > 0) {
        ctx.strokeStyle = rgba('#ffc93c', 0.75);
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 22, time * 5, time * 5 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (k.spin > 0) {
        for (let i = 0; i < 3; i++) {
          const a = time * 9 + (i * Math.PI * 2) / 3;
          ctx.fillStyle = '#ffe08a';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 16, -20 + Math.sin(a) * 4, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (k.itemFlash > 0) {
        ctx.strokeStyle = rgba('#ffe9a8', 0.75 * Math.min(1, k.itemFlash * 2));
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 30 + (0.7 - k.itemFlash) * 30, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.font = '600 11px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = k.isPlayer ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.62)';
      ctx.fillText(k.name, k.x, k.y - 30);
    }
  }

  drawParticles(ctx, game) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of game.particles) {
      const fade = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = rgba(p.color, 0.75 * fade);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawOverlay(ctx, game, W, H) {
    const player = game.player;
    if (game.state !== 'title' && player && player.boost > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + game.time * 0.7;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * Math.min(W, H) * 0.42, H / 2 + Math.sin(a) * Math.min(W, H) * 0.42);
        ctx.lineTo(W / 2 + Math.cos(a) * Math.max(W, H) * 0.72, H / 2 + Math.sin(a) * Math.max(W, H) * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.74);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }
}
