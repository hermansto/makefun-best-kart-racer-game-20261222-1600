// GLOWLINE GP bootstrap (kerangka CP1; isi inti ditulis di CP2).
import { CONFIG } from './config.js';
import { bootRace } from './race.js';

const canvas = document.getElementById('stage');
bootRace(canvas, CONFIG);
