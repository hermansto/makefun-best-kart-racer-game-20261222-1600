// race.js — the race state machine: title, countdown, racing, finished.
// Owns karts, groove field, item boxes, lobbed shots, standings and particles,
// and wires the browser boot (renderer, HUD, audio, input) at the bottom.

import { CONFIG, KARTS } from './config.js';
import { hashSeed, makeRng, clamp } from './random.js';
import { buildTrack, trackPoint } from './tracks.js';
import { GrooveField } from './groove.js';
import { Kart } from './kart.js';
import { Driver } from './ai.js';
import { rollItem, updateItems, useItem, applyMagnet } from './items.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

export class RaceGame {
  constructor() {
    this.state = 'title';
    this.time = 0;
    this.trackIndex = 0;
    this.reversed = false;
    this.mode = 'gp';
    this.track = buildTrack(0, false);
    this.karts = [];
    this.player = null;
    this.groove = new GrooveField();
    this.pods = [];
    this.patches = [];
    this.projectiles = [];
    this.boxes = this.buildBoxes();
    this.particles = [];
    this.events = [];
    this.rng = makeRng(hashSeed('glowline-gp'));
    this.raceTime = 0;
    this.countdown = 0;
    this.paused = false;
    this.autopilot = false;
    this.standings = [];
    this.leader = null;
    this.playerInput = { steer: 0, throttle: 1, drift: false, useItem: false };
    this.winner = null;
    this.bumpCd = 0;
  }

  buildBoxes() {
    const track = this.track;
    return track.boxes.map((box, index) => {
      const p = trackPoint(track, box.s, box.d);
      return { x: p.x, y: p.y, s: box.s, d: box.d, active: true, timer: 0, phase: index * 1.3 };
    });
  }

  setTrack(index, reversed = false) {
    const count = CONFIG.trackCount;
    this.trackIndex = ((index % count) + count) % count;
    this.reversed = !!reversed;
    this.track = buildTrack(this.trackIndex, this.reversed);
    this.boxes = this.buildBoxes();
  }

  startRace(opts = {}) {
    if (typeof opts.track === 'number') this.trackIndex = opts.track;
    if (typeof opts.reversed === 'boolean') this.reversed = opts.reversed;
    if (opts.mode) this.mode = opts.mode;
    this.track = buildTrack(this.trackIndex, this.reversed);
    this.rng = makeRng(hashSeed('glowline:' + this.track.name + (this.reversed ? ':rev' : ':fwd')));
    this.groove = new GrooveField();
    this.pods = [];
    this.patches = [];
    this.projectiles = [];
    this.particles = [];
    this.events = [];
    this.boxes = this.buildBoxes();
    this.autopilot = !!opts.autopilot;
    this.raceTime = 0;
    this.countdown = 3.6;
    this.state = 'countdown';
    this.winner = null;
    this.bumpCd = 0;
    this.paused = false;

    const count = this.mode === 'time' ? 1 : CONFIG.kartCount;
    const slots = [];
    for (let i = 0; i < count; i++) slots.push(i);
    const playerSlot = count > 1 ? Math.min(5, count - 1) : 0;
    const others = slots.filter((s) => s !== playerSlot);

    this.karts = [];
    for (let i = 0; i < count; i++) {
      const isPlayer = i === 0;
      const slot = isPlayer ? playerSlot : others[i - 1];
      const kart = new Kart(i, slot, KARTS[i], this.track, isPlayer);
      if (!isPlayer) {
        const rng = makeRng(hashSeed(KARTS[i].id + ':' + this.track.name));
        kart.driver = new Driver(rng, 0.995 - i * 0.014, ((i % 3) - 1) * 12);
      }
      this.karts.push(kart);
    }
    this.player = this.karts[0];
    if (this.autopilot) {
      this.player.driver = new Driver(makeRng(hashSeed('autopilot:' + this.track.name)), 0.98, 0);
    }
    this.computeStandings();
    this.events.push({ type: 'countdown' });
    return this;
  }

  update(dt) {
    if (this.paused) return;
    this.time += dt;
    if (this.state === 'title') return;

    if (this.state === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after >= 1) this.events.push({ type: 'tick', n: after });
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.raceTime = 0;
        for (const kart of this.karts) kart.lapStart = 0;
        this.events.push({ type: 'go' });
      }
      return;
    }

    if (this.state !== 'racing' && this.state !== 'finished') return;
    if (this.state === 'racing') this.raceTime += dt;
    if (this.bumpCd > 0) this.bumpCd -= dt;

    for (const kart of this.karts) {
      let ctrl;
      if (kart.finished || (kart.isPlayer && this.state === 'finished')) {
        ctrl = { steer: 0, throttle: 0.12, drift: false, useItem: false };
      } else if (kart.isPlayer && !this.autopilot) {
        ctrl = this.playerInput;
      } else if (kart.driver) {
        ctrl = kart.driver.drive(kart, this, dt);
      } else {
        ctrl = { steer: 0, throttle: 1, drift: false, useItem: false };
      }
      if (ctrl.useItem && kart.item) useItem(this, kart);
      kart.control(dt, ctrl, this);
      kart.move(dt, this);
      this.emitGroove(kart);
      this.rideGroove(kart, dt);
      this.emitKartParticles(kart, dt);
    }

    this.resolveCollisions();
    applyMagnet(this, dt);
    this.updateBoxes(dt);
    updateItems(this, dt);
    this.groove.update(dt);
    this.updateParticles(dt);
    this.computeStandings();

    if (this.state === 'racing' && this.player.finished) {
      this.state = 'finished';
      this.winner = this.standings[0] || this.player;
      this.events.push({ type: 'playerFinish' });
    }
  }

  emitGroove(kart) {
    const G = CONFIG.groove;
    const laying = (kart.drift.active && kart.drift.charge > 0.06) || kart.tailwind > 0;
    if (!laying) {
      kart.lastGrooveDist = kart.dist;
      return;
    }
    if (Math.abs(kart.dist - kart.lastGrooveDist) < G.spacing) return;
    kart.lastGrooveDist = kart.dist;
    const power = kart.drift.active ? Math.min(1, 0.35 + kart.drift.charge * 0.5) : 0.5;
    const angle = kart.heading + (kart.drift.active ? kart.drift.dir * 0.22 : 0);
    this.groove.add(
      kart.x - Math.cos(kart.heading) * 9,
      kart.y - Math.sin(kart.heading) * 9,
      angle,
      kart.color,
      power,
      kart.index
    );
  }

  rideGroove(kart, dt) {
    const strength = this.groove.rideAt(kart.x, kart.y, kart.heading, kart.index);
    if (strength > 0.08) {
      kart.ride = Math.min(1, Math.max(kart.ride, strength));
      if (this.rng() < dt * 26) {
        this.burst(kart.x - Math.cos(kart.heading) * 16, kart.y - Math.sin(kart.heading) * 16, '#ffffff', 1, 70, 0.3, 2.2);
      }
    } else {
      kart.ride = Math.max(0, kart.ride - dt * 3.5);
    }
  }

  emitKartParticles(kart, dt) {
    if (kart.drift.active && kart.drift.charge > 0.25 && this.rng() < dt * 46) {
      const side = kart.drift.dir >= 0 ? 1 : -1;
      const rx = kart.x - Math.cos(kart.heading) * 15 + Math.cos(kart.heading + Math.PI / 2) * 10 * side;
      const ry = kart.y - Math.sin(kart.heading) * 15 + Math.sin(kart.heading + Math.PI / 2) * 10 * side;
      this.particles.push({
        x: rx, y: ry,
        vx: -Math.cos(kart.heading) * 60 - Math.cos(kart.heading + Math.PI / 2) * 90 * side,
        vy: -Math.sin(kart.heading) * 60 - Math.sin(kart.heading + Math.PI / 2) * 90 * side,
        life: 0.34, maxLife: 0.34, color: kart.accent, size: 2.6
      });
    }
    if (kart.boost > 0 && this.rng() < dt * 60) {
      this.particles.push({
        x: kart.x - Math.cos(kart.heading) * 18 + (this.rng() - 0.5) * 10,
        y: kart.y - Math.sin(kart.heading) * 18 + (this.rng() - 0.5) * 10,
        vx: -Math.cos(kart.heading) * 120 + (this.rng() - 0.5) * 50,
        vy: -Math.sin(kart.heading) * 120 + (this.rng() - 0.5) * 50,
        life: 0.28, maxLife: 0.28, color: kart.accent, size: 3.4
      });
    }
    if (kart.offTrack && Math.hypot(kart.vx, kart.vy) > 130 && this.rng() < dt * 30) {
      this.particles.push({
        x: kart.x - Math.cos(kart.heading) * 12, y: kart.y - Math.sin(kart.heading) * 12,
        vx: (this.rng() - 0.5) * 90, vy: (this.rng() - 0.5) * 90,
        life: 0.4, maxLife: 0.4, color: '#9a927e', size: 3
      });
    }
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
  }

  resolveCollisions() {
    const list = this.karts;
    const rr = CONFIG.physics.kartRadius * 2;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.ghost > 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.ghost > 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (rr - d) * 0.5;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const va = a.vx * nx + a.vy * ny;
        const vb = b.vx * nx + b.vy * ny;
        if (va - vb > 0) {
          const diff = (va - vb) * 0.8;
          a.vx -= nx * diff * 0.5;
          a.vy -= ny * diff * 0.5;
          b.vx += nx * diff * 0.5;
          b.vy += ny * diff * 0.5;
          if (this.bumpCd <= 0) {
            this.bumpCd = 0.25;
            this.events.push({ type: 'bump' });
          }
        }
      }
    }
  }

  updateBoxes(dt) {
    const reach = (CONFIG.items.boxRadius + CONFIG.physics.kartRadius - 4) ** 2;
    for (const box of this.boxes) {
      if (!box.active) {
        box.timer -= dt;
        if (box.timer <= 0) box.active = true;
        continue;
      }
      for (const kart of this.karts) {
        if (kart.item) continue;
        const dx = kart.x - box.x;
        const dy = kart.y - box.y;
        if (dx * dx + dy * dy < reach) {
          box.active = false;
          box.timer = CONFIG.items.boxRespawn;
          const item = rollItem(this.rng, kart.place, this.karts.length);
          kart.item = item;
          kart.itemFlash = 0.7;
          this.burst(box.x, box.y, '#ffe9a8', 12, 150, 0.45, 3);
          this.events.push({ type: 'pickup', kart, item });
          break;
        }
      }
    }
  }

  updateParticles(dt) {
    const ps = this.particles;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      ps[w++] = p;
    }
    ps.length = w;
  }

  burst(x, y, color, n, speed = 140, life = 0.5, size = 3) {
    for (let i = 0; i < n; i++) {
      const angle = this.rng() * Math.PI * 2;
      const sp = speed * (0.35 + this.rng() * 0.65);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * sp,
        vy: Math.sin(angle) * sp,
        life: life * (0.6 + this.rng() * 0.6),
        maxLife: life,
        color,
        size: size * (0.6 + this.rng() * 0.7)
      });
    }
  }

  computeStandings() {
    const sorted = this.karts.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    for (let i = 0; i < sorted.length; i++) sorted[i].place = i + 1;
    this.standings = sorted;
    this.leader = sorted[0] || null;
  }
}

export function bootRace(canvas, config) {
  const game = new RaceGame();
  const renderer = new Renderer(canvas);
  const hud = new Hud(canvas);
  const audio = createAudio(CONFIG.audio);
  const input = createInput(canvas);
  const step = 1 / 60;
  let acc = 0;
  let last = performance.now();

  function handleTitle(edges, clicks) {
    for (const code of edges) {
      if (code === 'Enter' || code === 'NumpadEnter') {
        audio.resume();
        game.startRace({});
        renderer.ready = false;
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        game.setTrack(game.trackIndex - 1, game.reversed);
        renderer.ready = false;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        game.setTrack(game.trackIndex + 1, game.reversed);
        renderer.ready = false;
      } else if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'Tab') {
        game.setTrack(game.trackIndex, !game.reversed);
        renderer.ready = false;
      } else if (code === 'KeyM') {
        game.mode = game.mode === 'gp' ? 'time' : 'gp';
      }
    }
    for (const click of clicks) {
      if (click) {
        audio.resume();
        game.startRace({});
        renderer.ready = false;
      }
    }
  }

  function handleRaceKeys(edges, clicks) {
    for (const code of edges) {
      if (code === 'KeyR') {
        audio.resume();
        game.startRace({ track: game.trackIndex, reversed: game.reversed, mode: game.mode, autopilot: false });
        renderer.ready = false;
      } else if (code === 'Escape') {
        game.state = 'title';
        game.paused = false;
      } else if (code === 'KeyP') {
        game.paused = !game.paused;
      } else if ((code === 'Enter' || code === 'NumpadEnter') && game.state === 'finished') {
        game.startRace({ track: game.trackIndex, reversed: game.reversed, mode: game.mode, autopilot: false });
        renderer.ready = false;
      }
    }
    return clicks.length > 0;
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const edges = input.takeEdges();
    const clicks = input.takeClicks();
    const rightClick = input.takeRight();

    if (game.state === 'title') {
      handleTitle(edges, clicks);
      if (game.state === 'title') {
        game.time += dt;
        renderer.draw(game, dt);
        hud.draw(game, dt);
        audio.update(game);
        requestAnimationFrame(frame);
        return;
      }
    }

    const clickFired = handleRaceKeys(edges, clicks);
    if (game.state === 'title') {
      game.time += dt;
      renderer.draw(game, dt);
      hud.draw(game, dt);
      audio.update(game);
      requestAnimationFrame(frame);
      return;
    }

    const keySteer = (input.down('ArrowRight', 'KeyD') ? 1 : 0) - (input.down('ArrowLeft', 'KeyA') ? 1 : 0);
    let steer = keySteer;
    if (input.mouse.down) {
      const mx = (input.mouse.x - canvas.width / 2) / (canvas.width * 0.3);
      if (Math.abs(mx) > 0.05) steer = clamp(steer + mx * 1.4, -1, 1);
    }
    const brake = input.down('ArrowDown', 'KeyS');
    const useItemEdge = edges.includes('KeyE')
      || edges.includes('ShiftLeft')
      || edges.includes('ShiftRight')
      || clickFired
      || rightClick;

    if (game.state === 'countdown') {
      game.playerInput = { steer: 0, throttle: 0, drift: false, useItem: false };
    } else if (game.state === 'finished') {
      game.playerInput = { steer: 0, throttle: 0.12, drift: false, useItem: false };
    } else {
      game.playerInput = {
        steer,
        throttle: brake ? -1 : 1,
        drift: input.down('Space'),
        useItem: useItemEdge
      };
    }

    if (!game.paused) {
      acc += dt;
      let guard = 0;
      while (acc >= step && guard < 8) {
        game.update(step);
        acc -= step;
        guard++;
      }
      if (acc > step * 4) acc = 0;
    }

    const evs = game.events;
    game.events = [];
    for (const ev of evs) {
      const name = typeof ev === 'string' ? ev : ev.type;
      audio.event(name, game, ev);
    }

    const renderDt = game.paused ? 0 : dt;
    renderer.draw(game, renderDt);
    hud.draw(game, renderDt);
    audio.update(game);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  const api = {
    game,
    renderer,
    hud,
    audio,
    input,
    start(opts = {}) {
      game.startRace(opts);
      renderer.ready = false;
      renderer.draw(game, 0);
      hud.draw(game, 0);
      return api.state();
    },
    simulate(seconds, opts = {}) {
      const s = 1 / 60;
      const n = Math.max(0, Math.round(seconds * 60));
      for (let i = 0; i < n; i++) game.update(s);
      game.events.length = 0;
      if (opts.pause !== false) game.paused = true;
      renderer.draw(game, 0);
      hud.draw(game, 0);
      return api.state();
    },
    pause(flag = true) {
      game.paused = !!flag;
      renderer.draw(game, 0);
      hud.draw(game, 0);
    },
    setTrack(index, reversed = false) {
      game.setTrack(index, reversed);
      renderer.ready = false;
      renderer.draw(game, 0);
      hud.draw(game, 0);
    },
    giveItem(id) {
      if (game.player) game.player.item = id;
      renderer.draw(game, 0);
      hud.draw(game, 0);
    },
    render() {
      renderer.draw(game, 0);
      hud.draw(game, 0);
    },
    state() {
      const p = game.player;
      return {
        state: game.state,
        trackIndex: game.trackIndex,
        track: game.track.name,
        reversed: game.reversed,
        mode: game.mode,
        raceTime: Number(game.raceTime.toFixed(3)),
        place: p ? p.place : 0,
        lap: p ? Math.min(CONFIG.laps, p.lap + 1) : 0,
        dist: p ? Math.round(p.dist) : 0,
        item: p ? p.item : null,
        finished: p ? p.finished : false,
        grooves: game.groove.segs.length,
        karts: game.karts.length,
        standings: game.standings.map((k) => ({
          name: k.name,
          place: k.place,
          lap: Math.min(CONFIG.laps, k.lap + 1),
          time: k.finished ? Number(k.finishTime.toFixed(2)) : null
        }))
      };
    }
  };

  window.GLOWLINE = api;
  window.__shotReady = true;
  return game;
}
