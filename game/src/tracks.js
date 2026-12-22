// tracks.js — twelve radial circuits, closed Catmull-Rom sampling, 24 layouts
// (each circuit runs forward and reverse) and track-space helpers.

import { CONFIG } from './config.js';
import { clamp, wrapAngle } from './random.js';

const TRACK_SPECS = [
  { name: 'Emberline Loop',   radius: 880, ax: 1.22, ay: 0.92, a2: 0.14, p2: 0.6, a3: 0.09, p3: 1.4, a4: 0.04, p4: 0.3, width: 108,
    theme: { bg: ['#120a10', '#2a1220'], asphalt: '#22222e', edge: '#f6f2ea', curbA: '#ff7a3c', curbB: '#fff3d6', accent: '#ffb347', glow: '#ffd166' } },
  { name: 'Cobalt Switch',    radius: 820, ax: 1.05, ay: 1.18, a2: 0.20, p2: 2.1, a3: 0.12, p3: 0.4, a4: 0.07, p4: 1.1, width: 102,
    theme: { bg: ['#070d1c', '#121f3a'], asphalt: '#1f2534', edge: '#eaf4ff', curbA: '#3ca6ff', curbB: '#dff4ff', accent: '#6fc3ff', glow: '#9fe6ff' } },
  { name: 'Lime Terraces',    radius: 900, ax: 1.30, ay: 0.85, a2: 0.10, p2: 1.2, a3: 0.18, p3: 3.0, a4: 0.05, p4: 0.7, width: 112,
    theme: { bg: ['#08130c', '#13261a'], asphalt: '#20282a', edge: '#f0ffe6', curbA: '#9bff4f', curbB: '#f4ffe0', accent: '#c4ff7a', glow: '#d9ff9e' } },
  { name: 'Violet Vault',     radius: 800, ax: 1.12, ay: 1.10, a2: 0.24, p2: 3.4, a3: 0.08, p3: 1.8, a4: 0.08, p4: 2.2, width: 104,
    theme: { bg: ['#0d0818', '#1d1233'], asphalt: '#242236', edge: '#f3ecff', curbA: '#a86dff', curbB: '#efe4ff', accent: '#c49bff', glow: '#dcb9ff' } },
  { name: 'Rose Quay',        radius: 860, ax: 1.18, ay: 1.00, a2: 0.12, p2: 0.9, a3: 0.14, p3: 2.2, a4: 0.09, p4: 4.0, width: 106,
    theme: { bg: ['#170a12', '#2c1324'], asphalt: '#262230', edge: '#fff0f6', curbA: '#ff5f9e', curbB: '#ffe0ec', accent: '#ff8bbd', glow: '#ffb3d1' } },
  { name: 'Amber Knuckle',    radius: 840, ax: 1.00, ay: 1.24, a2: 0.18, p2: 4.4, a3: 0.16, p3: 0.9, a4: 0.04, p4: 1.9, width: 100,
    theme: { bg: ['#141006', '#2a2008'], asphalt: '#26241f', edge: '#fff9e6', curbA: '#ffc93c', curbB: '#fff2c2', accent: '#ffd968', glow: '#ffe89e' } },
  { name: 'Cyan Quarry',      radius: 920, ax: 1.26, ay: 0.88, a2: 0.15, p2: 5.0, a3: 0.10, p3: 2.6, a4: 0.06, p4: 0.1, width: 110,
    theme: { bg: ['#04141a', '#0a2833'], asphalt: '#1e2830', edge: '#e6fffb', curbA: '#3cf0d0', curbB: '#d4fff7', accent: '#6ff5dd', glow: '#a8ffef' } },
  { name: 'Neon Shelf',       radius: 780, ax: 1.08, ay: 1.15, a2: 0.22, p2: 1.6, a3: 0.10, p3: 4.1, a4: 0.07, p4: 3.2, width: 98,
    theme: { bg: ['#0a0b1a', '#1a1640'], asphalt: '#22223a', edge: '#eef0ff', curbA: '#7d7bff', curbB: '#e6e4ff', accent: '#9c9bff', glow: '#c3c2ff' } },
  { name: 'Saffron Chute',    radius: 880, ax: 1.34, ay: 0.80, a2: 0.08, p2: 2.8, a3: 0.16, p3: 5.2, a4: 0.03, p4: 0.6, width: 114,
    theme: { bg: ['#151005', '#2e2208'], asphalt: '#28251c', edge: '#fff8e0', curbA: '#ffab2e', curbB: '#fff0c8', accent: '#ffc35c', glow: '#ffd98a' } },
  { name: 'Indigo Crown',     radius: 850, ax: 1.14, ay: 1.04, a2: 0.20, p2: 0.2, a3: 0.09, p3: 3.6, a4: 0.09, p4: 1.3, width: 102,
    theme: { bg: ['#080a1c', '#141a3d'], asphalt: '#20233a', edge: '#eef1ff', curbA: '#4f63ff', curbB: '#dde2ff', accent: '#7f90ff', glow: '#aab6ff' } },
  { name: 'Ochre Ridge',      radius: 900, ax: 0.98, ay: 1.26, a2: 0.16, p2: 2.4, a3: 0.12, p3: 5.0, a4: 0.05, p4: 2.7, width: 108,
    theme: { bg: ['#140e08', '#2b1d0e'], asphalt: '#26221c', edge: '#fff4e2', curbA: '#d98a2b', curbB: '#f7e3c4', accent: '#eba64c', glow: '#ffc877' } },
  { name: 'Prism Run',        radius: 810, ax: 1.20, ay: 1.05, a2: 0.13, p2: 4.8, a3: 0.15, p3: 1.1, a4: 0.08, p4: 3.5, width: 104,
    theme: { bg: ['#0a0f14', '#162630'], asphalt: '#1f2831', edge: '#eefbff', curbA: '#56d7ff', curbB: '#ff9ad5', accent: '#8de3ff', glow: '#b9f0ff' } }
];

const SAMPLES = 440;

function radialControlPoints(spec) {
  const points = [];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const th = (i / count) * Math.PI * 2;
    const wobble = 1
      + spec.a2 * Math.cos(2 * th + spec.p2)
      + spec.a3 * Math.cos(3 * th + spec.p3)
      + spec.a4 * Math.cos(4 * th + spec.p4);
    const r = spec.radius * wobble;
    points.push([Math.cos(th) * r * spec.ax, Math.sin(th) * r * spec.ay]);
  }
  return points;
}

function splineClosed(points, perSegment) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      const t = j / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  return out;
}

function resampleUniform(loop, n) {
  const m = loop.length;
  const cum = [0];
  for (let i = 0; i < m; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % m];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[m];
  const points = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const target = (i / n) * total;
    while (j < m - 1 && cum[j + 1] < target) j++;
    const span = cum[j + 1] - cum[j] || 1;
    const t = (target - cum[j]) / span;
    const a = loop[j];
    const b = loop[(j + 1) % m];
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { points, total };
}

export function trackNames() {
  return TRACK_SPECS.map((spec, index) => ({ index, name: spec.name }));
}

const cache = new Map();

export function buildTrack(index, reversed = false) {
  const wrapped = ((index % TRACK_SPECS.length) + TRACK_SPECS.length) % TRACK_SPECS.length;
  const key = wrapped + (reversed ? 'r' : 'f');
  if (cache.has(key)) return cache.get(key);
  const spec = TRACK_SPECS[wrapped];
  let control = radialControlPoints(spec);
  if (reversed) control = control.slice().reverse();
  const dense = splineClosed(control, 24);
  const res = resampleUniform(dense, SAMPLES);
  const n = res.points.length;
  const length = res.total;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const tx = new Float64Array(n);
  const ty = new Float64Array(n);
  const nx = new Float64Array(n);
  const ny = new Float64Array(n);
  const curv = new Float64Array(n);
  const lineD = new Float64Array(n);
  const s = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    x[i] = res.points[i][0];
    y[i] = res.points[i][1];
    s[i] = (i / n) * length;
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const len = Math.hypot(dx, dy) || 1;
    tx[i] = dx / len;
    ty[i] = dy / len;
    nx[i] = -ty[i];
    ny[i] = tx[i];
  }
  const ds = length / n;
  const rawCurv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const h0 = Math.atan2(ty[a], tx[a]);
    const h1 = Math.atan2(ty[b], tx[b]);
    rawCurv[i] = wrapAngle(h1 - h0) / (2 * ds);
  }
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += rawCurv[(i + k + n * 2) % n];
    curv[i] = sum / 9;
  }
  const halfWidth = spec.width / 2;
  const maxOffset = halfWidth * 0.5;
  for (let i = 0; i < n; i++) {
    const ahead = (i + 14) % n;
    lineD[i] = clamp(curv[ahead] * 22000, -1, 1) * maxOffset;
  }

  const boxes = [];
  for (const row of CONFIG.items.rows) {
    for (let k = 0; k < CONFIG.items.perRow; k++) {
      const t = CONFIG.items.perRow === 1 ? 0.5 : k / (CONFIG.items.perRow - 1);
      const d = (t - 0.5) * 2 * CONFIG.items.spread * halfWidth;
      boxes.push({ s: row * length, d });
    }
  }

  const track = {
    index: wrapped,
    layoutId: wrapped * 2 + (reversed ? 1 : 0),
    name: spec.name,
    reversed: !!reversed,
    halfWidth,
    theme: spec.theme,
    n,
    length,
    x, y, tx, ty, nx, ny, curv, lineD, s,
    boxes
  };
  cache.set(key, track);
  return track;
}

// Point and tangent at arc-length s with lateral offset d (positive = right).
export function trackPoint(track, s, d) {
  const len = track.length;
  let ss = s % len;
  if (ss < 0) ss += len;
  const f = (ss / len) * track.n;
  const i = Math.floor(f) % track.n;
  const j = (i + 1) % track.n;
  const t = f - Math.floor(f);
  const cx = track.x[i] + (track.x[j] - track.x[i]) * t;
  const cy = track.y[i] + (track.y[j] - track.y[i]) * t;
  const nxx = track.nx[i] + (track.nx[j] - track.nx[i]) * t;
  const nyy = track.ny[i] + (track.ny[j] - track.ny[i]) * t;
  const nlen = Math.hypot(nxx, nyy) || 1;
  const ux = nxx / nlen;
  const uy = nyy / nlen;
  const txx = track.tx[i] + (track.tx[j] - track.tx[i]) * t;
  const tyy = track.ty[i] + (track.ty[j] - track.ty[i]) * t;
  const tlen = Math.hypot(txx, tyy) || 1;
  return {
    index: i,
    x: cx + ux * d,
    y: cy + uy * d,
    nx: ux,
    ny: uy,
    tx: txx / tlen,
    ty: tyy / tlen,
    s: ss
  };
}

// Nearest centreline sample around a hint index; returns signed lateral d.
export function projectToTrack(track, x, y, hint = -1) {
  const n = track.n;
  let best = 0;
  let bestD2 = Infinity;
  if (hint >= 0) {
    for (let k = -26; k <= 26; k++) {
      const i = ((hint + k) % n + n) % n;
      const dx = x - track.x[i];
      const dy = y - track.y[i];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const dx = x - track.x[i];
      const dy = y - track.y[i];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  }
  const dx = x - track.x[best];
  const dy = y - track.y[best];
  const along = dx * track.tx[best] + dy * track.ty[best];
  const d = dx * track.nx[best] + dy * track.ny[best];
  let s = track.s[best] + along;
  if (s < 0) s += track.length;
  if (s >= track.length) s -= track.length;
  return { index: best, s, d };
}
