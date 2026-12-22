// ai.js — rival drivers: follow the racing line, read curvature to decide
// when to drift, ride grooves, spend items and keep the pack honest.

import { clamp, wrapAngle } from './random.js';
import { trackPoint } from './tracks.js';

const CURV_DRIFT = 0.0031;
const CURV_KEEP = 0.0016;

export class Driver {
  constructor(rng, skill, lane = 0) {
    this.rng = rng;
    this.skill = skill;
    this.lane = lane;
    this.steer = 0;
    this.itemDelay = 0;
    this.wobblePhase = rng() * Math.PI * 2;
  }

  drive(kart, game, dt) {
    const track = game.track;
    if (kart.finished) return { steer: 0, throttle: 0.2, drift: false, useItem: false };

    // Rubber band: modest catch-up and a small penalty for a clear leader.
    const leaderDist = game.leader ? game.leader.dist : kart.dist;
    const gap = leaderDist - kart.dist;
    let mul = this.skill;
    if (gap > 700) mul += 0.045;
    else if (gap < -400) mul -= 0.03;
    if (kart.spin > 0) mul = 0.8;
    kart.speedMul = clamp(mul, 0.82, 1.04);

    const speed = Math.hypot(kart.vx, kart.vy);
    const look = 120 + speed * 0.36;
    const sAhead = kart.s + look;
    const n = track.n;
    const idxAhead = Math.floor(((sAhead % track.length) / track.length) * n) % n;

    let targetD = track.lineD[idxAhead]
      + Math.sin(game.time * 0.7 + this.wobblePhase) * 14
      + this.lane;
    if (Math.abs(kart.d) > track.halfWidth * 0.85) targetD = 0;
    targetD = clamp(targetD, -track.halfWidth * 0.72, track.halfWidth * 0.72);

    const target = trackPoint(track, sAhead, targetD);
    const want = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = wrapAngle(want - kart.heading);
    let steer = clamp(diff * 2.4, -1, 1);

    const curvAhead = track.curv[(idxAhead + 6) % n];
    const curveSign = Math.sign(curvAhead);
    const wantDrift = Math.abs(curvAhead) > CURV_DRIFT
      && speed > 235
      && curveSign === Math.sign(diff || 1)
      && Math.abs(steer) > 0.25;
    let drift;
    if (kart.drift.active) {
      drift = Math.abs(curvAhead) > CURV_KEEP || kart.drift.charge < 0.32;
    } else {
      drift = wantDrift;
      if (wantDrift) steer = curveSign * Math.max(0.55, Math.abs(steer));
    }

    let use = false;
    if (kart.item) {
      if (this.itemDelay <= 0) this.itemDelay = 0.7 + this.rng() * 1.8;
      this.itemDelay -= dt;
      if (this.itemDelay <= 0) {
        use = true;
        this.itemDelay = 0;
      }
    } else {
      this.itemDelay = 0;
    }

    this.steer += (steer - this.steer) * Math.min(1, dt * 10);
    return { steer: this.steer, throttle: 1, drift, useItem: use };
  }
}
