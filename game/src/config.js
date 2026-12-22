// config.js — GLOWLINE GP tuning constants, kart roster and item roster.

export const CONFIG = {
  laps: 3,
  kartCount: 8,
  trackCount: 12,
  layoutCount: 24,
  itemCount: 12,
  physics: {
    maxSpeed: 455,
    accel: 540,
    brake: 4.6,
    drag: 0.5,
    turnRate: 2.75,
    driftMinSpeed: 175,
    driftChargeTime: 1.0,
    driftReleaseMin: 0.3,
    driftBoostBase: 0.55,
    driftBoostMax: 1.35,
    boostSpeed: 0.42,
    boostAccel: 900,
    offTrackMax: 0.5,
    offTrackDrag: 1.9,
    grooveRideBonus: 0.17,
    grooveRideAccel: 150,
    kartRadius: 15,
    spinTime: 0.85,
    shieldTime: 5.0,
    ghostTime: 2.2,
    overclockTime: 3.0
  },
  groove: {
    spacing: 20,
    width: 16,
    life: 22,
    maxSegments: 900,
    rideRadius: 18
  },
  items: {
    boxRadius: 26,
    boxRespawn: 3.5,
    rows: [0.16, 0.46, 0.78],
    perRow: 5,
    spread: 0.62
  },
  camera: {
    zoom: 0.9,
    lookAhead: 0.24,
    smoothing: 6.5
  },
  audio: {
    master: 0.32
  }
};

export const KARTS = [
  { id: 'ember',  name: 'Ember',  color: '#ff7a3c', accent: '#ffd166', topSpeed: 1.00, accel: 1.00, grip: 1.00, weight: 1.00 },
  { id: 'cobalt', name: 'Cobalt', color: '#3ca6ff', accent: '#b8f2ff', topSpeed: 0.99, accel: 1.05, grip: 1.02, weight: 0.95 },
  { id: 'lime',   name: 'Lime',   color: '#9bff4f', accent: '#eeffb0', topSpeed: 1.01, accel: 0.98, grip: 1.04, weight: 0.93 },
  { id: 'violet', name: 'Violet', color: '#a86dff', accent: '#f0d6ff', topSpeed: 1.02, accel: 0.96, grip: 0.99, weight: 1.06 },
  { id: 'rose',   name: 'Rose',   color: '#ff5f9e', accent: '#ffd0e4', topSpeed: 0.98, accel: 1.07, grip: 1.00, weight: 0.91 },
  { id: 'amber',  name: 'Amber',  color: '#ffc93c', accent: '#fff3bf', topSpeed: 1.00, accel: 0.99, grip: 1.01, weight: 1.02 },
  { id: 'cyan',   name: 'Cyan',   color: '#3cf0d0', accent: '#d4fff7', topSpeed: 1.00, accel: 1.02, grip: 0.97, weight: 0.97 },
  { id: 'bone',   name: 'Bone',   color: '#f4f1e8', accent: '#ff9d5c', topSpeed: 0.97, accel: 1.01, grip: 1.05, weight: 1.04 }
];

export const ITEMS = [
  { id: 'surge',     name: 'Glow Surge',    color: '#ffd166', note: 'a hot boost for a clean getaway' },
  { id: 'cutter',    name: 'Groove Cutter', color: '#7df9ff', note: 'burns away every groove ahead' },
  { id: 'mirror',    name: 'Mirror Shell',  color: '#c9b8ff', note: 'blocks the next hit' },
  { id: 'snare',     name: 'Snare Pod',     color: '#ff6b6b', note: 'drops a spinner behind you' },
  { id: 'veil',      name: 'Phase Veil',    color: '#a8ffef', note: 'slips through karts and hits' },
  { id: 'flared',    name: 'Ember Flare',   color: '#ff8f3d', note: 'shoves nearby rivals sideways' },
  { id: 'magnet',    name: 'Magnet Coil',   color: '#6ea8ff', note: 'drags rivals inward for a moment' },
  { id: 'tar',       name: 'Tar Bloom',     color: '#8a76a3', note: 'leaves a slick slow patch' },
  { id: 'tailwind',  name: 'Tailwind Wick', color: '#9bff4f', note: 'paints groove without drifting' },
  { id: 'kink',      name: 'Kink Bomb',     color: '#ff5f9e', note: 'lobbed ahead, spins what it clips' },
  { id: 'overclock', name: 'Overclock',     color: '#ffc93c', note: 'charges drift and launch faster' },
  { id: 'rewind',    name: 'Second Wind',   color: '#e8e6ff', note: 'clears a spin, refills your drift' }
];

export const ITEM_BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
