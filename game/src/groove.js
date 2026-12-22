// groove.js — the GLOWLINE: drift trails left on the asphalt. Any kart that
// rides a live groove gets extra top speed and launch; grooves decay in time
// and items can cut them.

import { CONFIG } from './config.js';
import { clamp } from './random.js';

export class GrooveField {
  constructor() {
    this.segs = [];
    this.oldest = 0;
  }

  add(x, y, angle, color, power, owner) {
    const max = CONFIG.groove.maxSegments;
    const life = CONFIG.groove.life;
    const seg = {
      x, y,
      dx: Math.cos(angle),
      dy: Math.sin(angle),
      color,
      power: clamp(power, 0.2, 1),
      owner,
      life,
      maxLife: life,
      age: 0
    };
    if (this.segs.length >= max) {
      this.segs[this.oldest] = seg;
      this.oldest = (this.oldest + 1) % this.segs.length;
    } else {
      this.segs.push(seg);
    }
  }

  update(dt) {
    const segs = this.segs;
    let w = 0;
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      if (!seg) continue;
      seg.life -= dt;
      seg.age += dt;
      if (seg.life > 0) segs[w++] = seg;
    }
    segs.length = w;
    this.oldest = w >= CONFIG.groove.maxSegments ? this.oldest % Math.max(1, w) : 0;
  }

  // Strongest aligned groove under the kart, 0..1.
  rideAt(x, y, heading, kartIndex) {
    const R = CONFIG.groove.rideRadius;
    const R2 = R * R;
    const hx = Math.cos(heading);
    const hy = Math.sin(heading);
    let best = 0;
    for (let i = 0; i < this.segs.length; i++) {
      const seg = this.segs[i];
      const dx = x - seg.x;
      if (dx > R || dx < -R) continue;
      const dy = y - seg.y;
      if (dy > R || dy < -R) continue;
      if (dx * dx + dy * dy > R2) continue;
      if (seg.owner === kartIndex && seg.age < 0.9) continue;
      const align = Math.abs(seg.dx * hx + seg.dy * hy);
      if (align < 0.5) continue;
      const strength = seg.power * clamp(seg.life / seg.maxLife, 0, 1) * align;
      if (strength > best) best = strength;
    }
    return best;
  }

  cutNear(x, y, radius) {
    const r2 = radius * radius;
    let removed = 0;
    for (const seg of this.segs) {
      if (!seg || seg.life <= 0) continue;
      const dx = seg.x - x;
      const dy = seg.y - y;
      if (dx * dx + dy * dy <= r2) { seg.life = 0; removed++; }
    }
    if (removed) this.update(0);
    return removed;
  }

  // Burn every groove inside a forward cone (Groove Cutter item).
  cutAhead(x, y, heading, range, halfCone) {
    const hx = Math.cos(heading);
    const hy = Math.sin(heading);
    let removed = 0;
    for (const seg of this.segs) {
      if (!seg || seg.life <= 0) continue;
      const dx = seg.x - x;
      const dy = seg.y - y;
      const fwd = dx * hx + dy * hy;
      if (fwd < -8 || fwd > range) continue;
      const side = Math.abs(-dx * hy + dy * hx);
      if (side > halfCone) continue;
      seg.life = 0;
      removed++;
    }
    if (removed) this.update(0);
    return removed;
  }

  count() {
    return this.segs.length;
  }
}
