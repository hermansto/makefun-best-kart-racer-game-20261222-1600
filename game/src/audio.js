// audio.js — procedural WebAudio: engine hum that follows speed, drift hiss,
// countdown ticks, pickups, boosts, hits and the finish fanfare. Silent when
// the browser blocks audio; every call is guarded.

import { CONFIG } from './config.js';

export function createAudio(options = {}) {
  const masterVol = options.master === undefined ? CONFIG.audio.master : options.master;
  let ctx = null;
  let master = null;
  let engine = null;
  let engineFilter = null;
  let engineGain = null;
  let driftGain = null;

  function noiseBuffer(ac) {
    const len = Math.floor(ac.sampleRate * 1.0);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x3fffffff - 1) * 0.5;
    }
    return buf;
  }

  function setup() {
    master = ctx.createGain();
    master.gain.value = masterVol;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 70;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engine.start();
    const driftSrc = ctx.createBufferSource();
    driftSrc.buffer = noiseBuffer(ctx);
    driftSrc.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900;
    band.Q.value = 0.8;
    driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    driftSrc.connect(band);
    band.connect(driftGain);
    driftGain.connect(master);
    driftSrc.start();
  }

  function blip(freq, dur, type = 'sine', gain = 0.15, slide = 0) {
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (err) {
      // audio is optional
    }
  }

  const api = {
    ready: false,
    resume() {
      if (!ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          setup();
          api.ready = true;
        } catch (err) {
          ctx = null;
          return;
        }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    update(game) {
      if (!ctx || !engineGain || !driftGain) return;
      try {
        const t = ctx.currentTime;
        const kart = game.player;
        if (!kart) {
          engineGain.gain.setTargetAtTime(0, t, 0.1);
          driftGain.gain.setTargetAtTime(0, t, 0.1);
          return;
        }
        const speed = Math.hypot(kart.vx, kart.vy);
        const frac = Math.min(1.4, speed / 520);
        const active = game.state === 'racing' || game.state === 'finished';
        engine.frequency.setTargetAtTime(66 + frac * 230 + (kart.boost > 0 ? 70 : 0), t, 0.05);
        engineFilter.frequency.setTargetAtTime(420 + frac * 700, t, 0.08);
        engineGain.gain.setTargetAtTime(active ? 0.045 + 0.05 * frac : 0, t, 0.08);
        const drifting = kart.drift.active ? 0.05 + 0.06 * Math.min(1, kart.drift.charge) : 0;
        driftGain.gain.setTargetAtTime(drifting, t, 0.05);
      } catch (err) {
        // audio is optional
      }
    },
    event(name, game, ev) {
      if (!ctx) return;
      try {
        if (name === 'tick') blip(440, 0.14, 'square', 0.12);
        else if (name === 'go') blip(880, 0.35, 'square', 0.16);
        else if (name === 'pickup') {
          blip(660, 0.08, 'triangle', 0.14);
          setTimeout(() => blip(990, 0.1, 'triangle', 0.12), 70);
        } else if (name === 'drift') blip(300, 0.07, 'triangle', 0.06, 140);
        else if (name === 'boost') blip(200, 0.3, 'sawtooth', 0.12, 520);
        else if (name === 'hit') blip(120, 0.25, 'square', 0.16, -60);
        else if (name === 'lap') {
          blip(784, 0.12, 'sine', 0.14);
          setTimeout(() => blip(1046, 0.18, 'sine', 0.14), 110);
        } else if (name === 'item' || name === 'cutter' || name === 'flare') blip(520, 0.16, 'triangle', 0.12, 260);
        else if (name === 'playerFinish' || name === 'finish') {
          [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.22, 'triangle', 0.14), i * 130));
        } else if (name === 'shieldBreak') blip(900, 0.15, 'sine', 0.12, -300);
        else if (name === 'bump') blip(90, 0.08, 'square', 0.08);
        else if (name === 'countdown') blip(330, 0.1, 'square', 0.08);
      } catch (err) {
        // audio is optional
      }
    }
  };
  return api;
}
