// items.js — twelve pick-up items with counter-play, plus pods, tar patches
// and lobbed shots that live in the world between karts.

import { CONFIG, ITEMS, ITEM_BY_ID } from './config.js';
import { clamp } from './random.js';

// Weighted pools: leaders draw defence, the back of the pack draws pace.
export function rollItem(rng, place, count) {
  const front = place <= Math.max(1, Math.floor(count / 3));
  const back = place > count - Math.max(1, Math.ceil(count / 3));
  let pool;
  if (front) pool = ['mirror', 'snare', 'tar', 'cutter', 'veil', 'magnet', 'rewind', 'flared'];
  else if (back) pool = ['surge', 'overclock', 'kink', 'snare', 'tailwind', 'magnet', 'surge', 'rewind'];
  else pool = ITEMS.map((item) => item.id);
  const r = rng();
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))];
}

export function itemMeta(id) {
  return ITEM_BY_ID.get(id) || { id, name: 'Item', color: '#ffffff', note: '' };
}

export function useItem(game, kart) {
  const id = kart.item;
  if (!id) return false;
  kart.item = null;
  kart.itemFlash = 0.5;
  const fx = Math.cos(kart.heading);
  const fy = Math.sin(kart.heading);
  switch (id) {
    case 'surge':
      kart.applyBoost(1.5, 0.34);
      break;
    case 'cutter': {
      const cut = game.groove.cutAhead(kart.x, kart.y, kart.heading, 320, 120);
      if (cut > 6) kart.applyBoost(0.45, 0.24);
      game.events.push({ type: 'cutter', kart, cut });
      break;
    }
    case 'mirror':
      kart.shield = CONFIG.physics.shieldTime;
      break;
    case 'snare':
      game.pods.push({
        x: kart.x - fx * 46,
        y: kart.y - fy * 46,
        arm: 0.35,
        life: 14,
        owner: kart.index,
        radius: 22
      });
      break;
    case 'veil':
      kart.ghost = CONFIG.physics.ghostTime;
      break;
    case 'flared': {
      let hits = 0;
      for (const other of game.karts) {
        if (other === kart) continue;
        const dx = other.x - kart.x;
        const dy = other.y - kart.y;
        const dd = Math.hypot(dx, dy);
        if (dd < 190 && dd > 0.01) {
          const push = (1 - dd / 190) * 260;
          other.vx += (dx / dd) * push;
          other.vy += (dy / dd) * push;
          if (dd < 95) {
            if (other.applyHit('flare', game)) hits++;
          }
        }
      }
      game.burst(kart.x, kart.y, '#ff8f3d', 18, 220, 0.5, 3.5);
      game.events.push({ type: 'flare', kart, hits });
      break;
    }
    case 'magnet':
      kart.magnet = 1.5;
      break;
    case 'tar':
      game.patches.push({ x: kart.x - fx * 55, y: kart.y - fy * 55, radius: 82, life: 14 });
      break;
    case 'tailwind':
      kart.tailwind = 2.8;
      break;
    case 'kink':
      game.projectiles.push({
        kind: 'kink',
        x: kart.x + fx * 40,
        y: kart.y + fy * 40,
        vx: fx * 540,
        vy: fy * 540,
        life: 1.9,
        owner: kart.index,
        radius: 20
      });
      break;
    case 'overclock':
      kart.overclock = CONFIG.physics.overclockTime;
      break;
    case 'rewind':
      kart.spin = 0;
      kart.slow = 0;
      kart.drift.charge = Math.max(kart.drift.charge, 0.7);
      kart.applyBoost(0.45, 0.22);
      break;
    default:
      break;
  }
  game.events.push({ type: 'item', kart, id });
  return true;
}

export function applyMagnet(game, dt) {
  for (const kart of game.karts) {
    if (kart.magnet <= 0) continue;
    for (const other of game.karts) {
      if (other === kart || other.ghost > 0) continue;
      const dx = kart.x - other.x;
      const dy = kart.y - other.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d < 240) {
        const f = (1 - d / 240) * 420 * dt;
        other.vx += (dx / d) * f;
        other.vy += (dy / d) * f;
        other.slow = Math.max(other.slow, 0.25);
      }
    }
  }
}

export function updateItems(game, dt) {
  // Snare pods: arm, then spin any kart that rolls over them.
  for (const pod of game.pods) {
    pod.arm -= dt;
    pod.life -= dt;
    if (pod.arm > 0) continue;
    for (const kart of game.karts) {
      if (kart.index === pod.owner) continue;
      const dx = kart.x - pod.x;
      const dy = kart.y - pod.y;
      if (dx * dx + dy * dy < (pod.radius + kart.radius) ** 2) {
        kart.applyHit('snare', game);
        pod.life = 0;
        break;
      }
    }
  }
  game.pods = game.pods.filter((pod) => pod.life > 0);

  // Tar patches: any kart inside slows down until it leaves.
  for (const patch of game.patches) {
    patch.life -= dt;
    for (const kart of game.karts) {
      const dx = kart.x - patch.x;
      const dy = kart.y - patch.y;
      if (dx * dx + dy * dy < patch.radius * patch.radius) {
        kart.slow = Math.max(kart.slow, 0.5);
      }
    }
  }
  game.patches = game.patches.filter((patch) => patch.life > 0);

  // Lobbed shots: fly straight and spin the first kart they clip.
  for (const shot of game.projectiles) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    for (const kart of game.karts) {
      if (kart.index === shot.owner) continue;
      const dx = kart.x - shot.x;
      const dy = kart.y - shot.y;
      if (dx * dx + dy * dy < (shot.radius + kart.radius) ** 2) {
        kart.applyHit('kink', game);
        game.burst(shot.x, shot.y, '#ff5f9e', 14, 180, 0.45, 3);
        shot.life = 0;
        break;
      }
    }
  }
  game.projectiles = game.projectiles.filter((shot) => shot.life > 0);
}
