// Cindermaw world: the volcanic island, its clock and its weather.
// One day lasts DAY_LEN seconds and always runs through the same five
// phases — dawn, day, dusk, night, deep-night — so the light, the danger
// and the music all follow one number: state.time, 0..1 inside the day.

export const TILE = 40;
export const WORLD_COLS = 34;
export const WORLD_ROWS = 24;
export const WORLD_W = WORLD_COLS * TILE;
export const WORLD_H = WORLD_ROWS * TILE;
export const DAY_LEN = 75; // seconds per in-game day
export const TOTAL_DAYS = 7;

// Phase boundaries inside a day, as fractions of DAY_LEN.
export const PHASES = [
  { key: 'dawn', name: 'Dawn', from: 0.0, to: 0.12 },
  { key: 'day', name: 'Day', from: 0.12, to: 0.55 },
  { key: 'dusk', name: 'Dusk', from: 0.55, to: 0.68 },
  { key: 'night', name: 'Night', from: 0.68, to: 0.88 },
  { key: 'deep', name: 'Deep Night', from: 0.88, to: 1.0 },
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }

/** Small deterministic generator so a seed always grows the same island. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function phaseOf(time) {
  for (const p of PHASES) if (time >= p.from && time < p.to) return p;
  return PHASES[1];
}

export function isNightTime(time) {
  const p = phaseOf(time);
  return p.key === 'night' || p.key === 'deep';
}

/** Daylight 0..1: full at noon, gone in deep night. Drives sky, light and spawns. */
export function daylight(time) {
  if (time < 0.12) return lerp(0.25, 1, time / 0.12);
  if (time < 0.55) return 1;
  if (time < 0.68) return lerp(1, 0.15, (time - 0.55) / 0.13);
  if (time < 0.88) return 0.12;
  return lerp(0.12, 0.05, (time - 0.88) / 0.12);
}

/** Build a fresh island: terrain patches, the volcano, lava and resource nodes. */
export function createWorld(seed) {
  const rand = mulberry32(seed);
  const ground = [];
  for (let r = 0; r < WORLD_ROWS; r++) {
    const row = [];
    for (let c = 0; c < WORLD_COLS; c++) {
      const v = rand();
      // Ash fields near the volcano (top), scrub and grass further south.
      const nearVolcano = r < 6;
      row.push(nearVolcano ? (v < 0.55 ? 'ash' : 'rock') : v < 0.18 ? 'scrub' : v < 0.3 ? 'ash' : 'grass');
    }
    ground.push(row);
  }
  // The volcano sits at the top-centre; lava runs down its eastern slope.
  const volcano = { x: WORLD_W * 0.5, y: 70, r: 150 };
  const lava = [];
  for (let i = 0; i < 40; i++) {
    lava.push({
      x: volcano.x + 60 + rand() * 90 + (rand() - 0.5) * 30,
      y: 170 + i * 17 + rand() * 10,
      r: 13 + rand() * 10,
      pulse: rand() * Math.PI * 2,
    });
  }
  const state = {
    seed,
    day: 1,
    time: 0.2, // start mid-morning of day 1
    ground,
    volcano,
    lava,
    nodes: [],
    structures: [],
    enemies: [],
    projectiles: [],
    particles: [],
    floaters: [],
    ashFall: [],
    spawnTimer: 6,
    lavaTimer: 0,
    beaconLit: false,
    won: false,
    over: false,
    causeOfDeath: '',
    deathDay: 1,
    stats: { gathered: 0, crafted: 0, kills: 0, built: 0, eaten: 0 },
    message: '',
    messageTimer: 0,
    log: [],
  };
  for (let i = 0; i < 160; i++) {
    state.ashFall.push({ x: rand() * WORLD_W, y: rand() * WORLD_H, s: 0.6 + rand() * 1.6, drift: (rand() - 0.5) * 12 });
  }
  spawnInitialNodes(state, rand);
  return state;
}

function scatterNode(state, rand, kind, count) {
  for (let i = 0; i < count; i++) {
    let x, y, tries = 0;
    do {
      x = 70 + rand() * (WORLD_W - 140);
      y = 200 + rand() * (WORLD_H - 260);
      tries++;
    } while (tries < 20 && dist(x, y, WORLD_W / 2, WORLD_H / 2) < 110);
    state.nodes.push({ kind, x, y, amount: 3, maxAmount: 3, respawn: 0, wobble: rand() * Math.PI * 2 });
  }
}

export function spawnInitialNodes(state, rand) {
  scatterNode(state, rand, 'tree', 14);
  scatterNode(state, rand, 'rock', 12);
  scatterNode(state, rand, 'berry', 10);
  scatterNode(state, rand, 'obsidian', 7);
  scatterNode(state, rand, 'sulfur', 7);
  scatterNode(state, rand, 'ember', 6);
}

/** Advance the clock; returns true when a new day dawns. */
export function advanceTime(state, dt) {
  state.time += dt / DAY_LEN;
  if (state.time >= 1) {
    state.time -= 1;
    state.day += 1;
    state.log.push(`Day ${state.day} dawns over Cindermaw.`);
    return true;
  }
  return false;
}

/** Nodes slowly grow back after being harvested. */
export function updateNodes(state, dt) {
  for (const n of state.nodes) {
    if (n.amount < n.maxAmount) {
      n.respawn += dt;
      if (n.respawn > 14) { n.amount = n.maxAmount; n.respawn = 0; }
    }
  }
}

/** Drifting ash and embers; purely visual, cheap and endless. */
export function updateWeather(state, dt) {
  for (const a of state.ashFall) {
    a.y += a.s * 14 * dt;
    a.x += a.drift * dt + Math.sin(a.y * 0.01) * 6 * dt;
    if (a.y > WORLD_H) { a.y = -4; a.x = Math.random() * WORLD_W; }
  }
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.grav * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) f.life -= dt;
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

export function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, grav: 60, life: 0.5 + Math.random() * 0.4, color, size: 2 + Math.random() * 3 });
  }
}

export function floater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || '#ffe9a8', life: 1.2 });
}

export function say(state, text) {
  state.message = text;
  state.messageTimer = 3.2;
  state.log.push(text);
  if (state.log.length > 6) state.log.shift();
}
