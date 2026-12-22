// kart.js — kart state and arcade physics: throttle, drift charge and release,
// groove riding bonus, boosts, hits and track projection.

import { CONFIG } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { projectToTrack, trackPoint } from './tracks.js';

export class Kart {
  constructor(index, slot, spec, track, isPlayer = false) {
    const P = CONFIG.physics;
    this.index = index;
    this.slot = slot;
    this.spec = spec;
    this.name = spec.name;
    this.color = spec.color;
    this.accent = spec.accent;
    this.isPlayer = isPlayer;
    this.radius = P.kartRadius;
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const gridS = track.length - 110 - row * 86;
    const gridD = (col === 0 ? -1 : 1) * track.halfWidth * 0.3;
    const p = trackPoint(track, gridS, gridD);
    this.x = p.x;
    this.y = p.y;
    this.heading = Math.atan2(p.ty, p.tx);
    this.sampleIdx = p.index;
    this.prevS = p.s;
    this.s = p.s;
    this.d = gridD;
    this.dist = gridS - track.length;
    this.vx = 0;
    this.vy = 0;
    this.baseTop = P.maxSpeed * spec.topSpeed;
    this.baseAccel = P.accel * spec.accel;
    this.grip = spec.grip;
    this.weight = spec.weight;
    this.speedMul = 1;
    this.offTrack = false;
    this.lap = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.bestLap = null;
    this.finished = false;
    this.finishTime = 0;
    this.place = slot + 1;
    this.drift = { active: false, dir: 0, charge: 0, time: 0 };
    this.boost = 0;
    this.boostPower = 0;
    this.ride = 0;
    this.spin = 0;
    this.spinAngle = 0;
    this.shield = 0;
    this.ghost = 0;
    this.overclock = 0;
    this.slow = 0;
    this.magnet = 0;
    this.tailwind = 0;
    this.item = null;
    this.itemFlash = 0;
    this.lastGrooveDist = this.dist;
    this.driver = null;
  }

  applyBoost(seconds, power) {
    this.boost = Math.max(this.boost, seconds);
    this.boostPower = Math.max(this.boostPower, power);
  }

  applyHit(kind, game) {
    if (this.ghost > 0) return false;
    if (this.shield > 0) {
      this.shield = 0;
      this.applyBoost(0.3, 0.18);
      game.events.push({ type: 'shieldBreak', kart: this });
      return false;
    }
    this.spin = CONFIG.physics.spinTime;
    this.slow = Math.max(this.slow, 0.45);
    this.drift.active = false;
    this.drift.charge = 0;
    this.drift.dir = 0;
    this.vx *= 0.4;
    this.vy *= 0.4;
    game.events.push({ type: 'hit', kart: this, kind });
    return true;
  }

  releaseDrift(game) {
    const P = CONFIG.physics;
    if (this.drift.charge >= P.driftReleaseMin) {
      const span = P.driftBoostMax - P.driftBoostBase;
      const seconds = P.driftBoostBase + span * Math.min(1, this.drift.charge);
      this.applyBoost(seconds, 0.34);
      game.events.push({ type: 'boost', kart: this });
    }
    this.drift.active = false;
    this.drift.charge = 0;
    this.drift.dir = 0;
    this.drift.time = 0;
  }

  control(dt, ctrl, game) {
    const P = CONFIG.physics;
    const steer = clamp(ctrl.steer || 0, -1, 1);
    const throttle = ctrl.throttle === undefined ? 1 : ctrl.throttle;
    const wantDrift = !!ctrl.drift;
    let speed = Math.hypot(this.vx, this.vy);

    if (this.boost > 0) {
      this.boost = Math.max(0, this.boost - dt);
      if (this.boost === 0) this.boostPower = 0;
    }
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt);
    if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
    if (this.ghost > 0) this.ghost = Math.max(0, this.ghost - dt);
    if (this.overclock > 0) this.overclock = Math.max(0, this.overclock - dt);
    if (this.slow > 0) this.slow = Math.max(0, this.slow - dt);
    if (this.magnet > 0) this.magnet = Math.max(0, this.magnet - dt);
    if (this.tailwind > 0) this.tailwind = Math.max(0, this.tailwind - dt);
    if (this.itemFlash > 0) this.itemFlash = Math.max(0, this.itemFlash - dt);

    const spdFactor = Math.min(1, speed / 140);

    if (this.spin > 0) {
      this.drift.active = false;
      this.drift.charge = 0;
      this.drift.dir = 0;
    } else if (this.drift.active) {
      if (!wantDrift || speed < 90) {
        this.releaseDrift(game);
      } else {
        const chargeRate = dt / P.driftChargeTime * (this.overclock > 0 ? 2 : 1);
        this.drift.charge = Math.min(1.6, this.drift.charge + chargeRate);
        this.drift.time += dt;
      }
    } else if (wantDrift && speed > P.driftMinSpeed && Math.abs(steer) > 0.3) {
      this.drift.active = true;
      this.drift.dir = Math.sign(steer);
      this.drift.charge = 0;
      this.drift.time = 0;
      game.events.push({ type: 'drift', kart: this });
    }

    let turn = 0;
    if (this.spin <= 0) {
      if (this.drift.active) {
        turn = this.drift.dir * P.turnRate * (1.0 + 0.55 * this.drift.dir * steer);
      } else {
        turn = steer * P.turnRate;
      }
      if (this.boost > 0) turn *= 0.9;
    }
    this.heading += turn * dt * spdFactor * clamp(this.grip, 0.85, 1.15);

    const maxMul = (this.boost > 0 ? 1 + this.boostPower : 1)
      * (1 + P.grooveRideBonus * this.ride)
      * (this.overclock > 0 ? 1.07 : 1)
      * (this.ghost > 0 ? 1.05 : 1)
      * (this.offTrack ? P.offTrackMax : 1)
      * (this.slow > 0 ? 0.6 : 1)
      * this.speedMul;
    const maxAllowed = this.baseTop * maxMul;

    if (throttle > 0 && this.spin <= 0) {
      const accel = (this.baseAccel
        + (this.boost > 0 ? P.boostAccel : 0)
        + (this.ride > 0.1 ? P.grooveRideAccel : 0)) * throttle;
      this.vx += Math.cos(this.heading) * accel * dt;
      this.vy += Math.sin(this.heading) * accel * dt;
    }

    // Grip: rotate the velocity vector toward the heading.
    speed = Math.hypot(this.vx, this.vy);
    if (speed > 1) {
      const velAngle = Math.atan2(this.vy, this.vx);
      const diff = wrapAngle(this.heading - velAngle);
      const gripRate = (this.drift.active ? 1.9 : 7.0) * this.grip * (this.offTrack ? 0.7 : 1);
      const a = diff * (1 - Math.exp(-gripRate * dt));
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rvx = this.vx * ca - this.vy * sa;
      const rvy = this.vx * sa + this.vy * ca;
      this.vx = rvx;
      this.vy = rvy;
    }

    speed = Math.hypot(this.vx, this.vy);
    let drag = this.offTrack ? P.offTrackDrag : P.drag;
    if (throttle < 0) drag += P.brake;
    if (speed > 0 && drag > 0) {
      const f = Math.max(0, 1 - drag * dt);
      this.vx *= f;
      this.vy *= f;
    }
    speed = Math.hypot(this.vx, this.vy);
    if (speed > maxAllowed) {
      const target = maxAllowed + (speed - maxAllowed) * Math.exp(-8 * dt);
      const f = target / speed;
      this.vx *= f;
      this.vy *= f;
    }
  }

  move(dt, game) {
    const track = game.track;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.spin > 0) this.spinAngle += dt * 9;

    const pr = projectToTrack(track, this.x, this.y, this.sampleIdx);
    this.sampleIdx = pr.index;
    this.s = pr.s;
    this.d = pr.d;

    const limit = track.halfWidth + 84;
    if (Math.abs(this.d) > limit) {
      const clampedD = Math.sign(this.d) * limit;
      const p = trackPoint(track, this.s, clampedD);
      const outward = this.vx * track.nx[pr.index] + this.vy * track.ny[pr.index];
      if (outward * Math.sign(this.d) > 0) {
        this.vx -= track.nx[pr.index] * outward * 1.2;
        this.vy -= track.ny[pr.index] * outward * 1.2;
      }
      this.x = p.x;
      this.y = p.y;
      this.d = clampedD;
    }
    this.offTrack = Math.abs(this.d) > track.halfWidth - 4;

    let ds = pr.s - this.prevS;
    if (ds > track.length / 2) ds -= track.length;
    if (ds < -track.length / 2) ds += track.length;
    this.dist += ds;
    this.prevS = pr.s;

    const done = Math.max(0, Math.floor(this.dist / track.length));
    if (done > this.lap) {
      this.lap = done;
      const lapTime = game.raceTime - this.lapStart;
      this.lapStart = game.raceTime;
      if (lapTime > 1) {
        this.lapTimes.push(lapTime);
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
      }
      game.events.push({ type: 'lap', kart: this });
    }
    if (!this.finished && this.dist >= CONFIG.laps * track.length) {
      this.finished = true;
      this.finishTime = game.raceTime;
      game.events.push({ type: 'finish', kart: this });
    }
  }
}
