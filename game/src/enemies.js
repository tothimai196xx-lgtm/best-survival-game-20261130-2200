// The three night raiders: ash wolves, ember bats, cinder imps.
// They spawn after dusk, more of them each night, and hunt the survivor
// — or the nearest wall or campfire when it stands in their way.
// Dawn burns them away; a lit campfire thins their nerve.

import { WORLD_W, WORLD_H, clamp, dist, isNightTime, phaseOf, burst, floater, say } from './world.js';
import { hurtPlayer, weaponDamage } from './player.js';
import { damageStructure } from './build.js';

export const RAIDER_TYPES = {
  wolf: { name: 'Ash Wolf', hp: 34, speed: 95, damage: 11, color: '#8a7f8d', score: 1 },
  bat: { name: 'Ember Bat', hp: 16, speed: 140, damage: 7, color: '#ff6b35', score: 1 },
  imp: { name: 'Cinder Imp', hp: 26, speed: 62, damage: 9, color: '#c0392b', score: 1 },
};

function pickRaiderKind(rand) {
  const r = rand();
  if (r < 0.45) return 'wolf';
  if (r < 0.75) return 'bat';
  return 'imp';
}

/** How many raiders tonight grows with the day: night 1 is a warning. */
export function nightlyQuota(day) {
  return Math.min(3 + day * 2, 14);
}

export function spawnRaiders(state, dt) {
  if (!isNightTime(state.time)) return;
  const phase = phaseOf(state.time);
  const want = phase.key === 'deep' ? nightlyQuota(state.day) : Math.ceil(nightlyQuota(state.day) / 2);
  const alive = state.enemies.filter((e) => e.hp > 0).length;
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && alive < want) {
    state.spawnTimer = 2.5 + Math.random() * 2;
    const kind = pickRaiderKind(Math.random);
    const side = Math.floor(Math.random() * 4);
    let x, y;
    if (side === 0) { x = Math.random() * WORLD_W; y = 220; }
    else if (side === 1) { x = Math.random() * WORLD_W; y = WORLD_H - 30; }
    else if (side === 2) { x = 30; y = 240 + Math.random() * (WORLD_H - 280); }
    else { x = WORLD_W - 30; y = 240 + Math.random() * (WORLD_H - 280); }
    const def = RAIDER_TYPES[kind];
    state.enemies.push({
      kind, x, y, hp: def.hp, maxHp: def.hp,
      speed: def.speed * (0.9 + Math.random() * 0.25),
      attackCd: 1 + Math.random(), flash: 0, wobble: Math.random() * Math.PI * 2,
      spitCd: 2 + Math.random() * 2, target: null,
    });
    burst(state, x, y, '#ff5a2a', 10, 80);
    if (alive === 0) say(state, `Night ${state.day}: ${def.name}s are coming — stay by the fire!`);
  }
}

export function updateEnemies(state, dt) {
  const p = state.player;
  const dawn = !isNightTime(state.time);
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.attackCd > 0) e.attackCd -= dt;
    if (e.spitCd > 0) e.spitCd -= dt;
    if (dawn) { e.hp = 0; burst(state, e.x, e.y - 8, '#ffd166', 12, 70); continue; }
    const def = RAIDER_TYPES[e.kind];
    // Bats wobble; wolves run straight; imps keep a spitting distance.
    const d = dist(e.x, e.y, p.x, p.y);
    let tx = p.x, ty = p.y;
    if (e.kind === 'imp' && d < 170) { tx = e.x + (e.x - p.x); ty = e.y + (e.y - p.y); }
    if (e.kind === 'bat') { tx += Math.sin(e.wobble + performance.now() / 300) * 60; ty += Math.cos(e.wobble) * 40; }
    // A wall between raider and survivor gets chewed first.
    const wall = state.structures.find((s) => (s.kind === 'wall' || s.kind === 'campfire') && dist(e.x, e.y, s.x, s.y) < 46 && dist(p.x, p.y, s.x, s.y) > 90);
    if (wall && e.kind !== 'bat') {
      if (e.attackCd <= 0) { e.attackCd = 1.1; damageStructure(state, wall, def.damage); }
      continue;
    }
    const dx = tx - e.x, dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    const nearFire = state.structures.some((s) => s.kind === 'campfire' && dist(e.x, e.y, s.x, s.y) < 110);
    const speed = e.speed * (nearFire ? 0.75 : 1) * (p.gear.lantern ? 0.85 : 1);
    e.x = clamp(e.x + (dx / len) * speed * dt, 20, WORLD_W - 20);
    e.y = clamp(e.y + (dy / len) * speed * dt, 200, WORLD_H - 20);
    // Imps spit burning embers from range.
    if (e.kind === 'imp' && d < 260 && d > 90 && e.spitCd <= 0) {
      e.spitCd = 2.6;
      state.projectiles.push({ x: e.x, y: e.y - 8, vx: (dx / len) * 240, vy: (dy / len) * 240, life: 1.4, damage: def.damage, from: 'imp' });
      burst(state, e.x, e.y - 8, '#ff7b2f', 4, 50);
    }
    // Melee contact.
    if (d < p.r + 16 && e.attackCd <= 0) {
      e.attackCd = 1.2;
      hurtPlayer(state, def.damage, def.name.toLowerCase().includes('wolf') ? 'ash wolf' : def.name.toLowerCase().includes('bat') ? 'ember bat' : 'cinder imp');
      burst(state, p.x, p.y - 10, '#ff5a4a', 8, 90);
    }
    // Rope traps wound the careless.
    if (p.gear.trap > 0 && Math.random() < dt * 0.5 && d < 40) {
      p.gear.trap -= 1;
      e.hp -= 20;
      e.flash = 0.3;
      floater(state, e.x, e.y - 24, 'Trap!', '#ffd166');
    }
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0 || e.flash > 0);
  // Count kills once, when a raider's hp first drops to zero.
  for (const e of state.enemies) {
    if (e.hp <= 0 && !e.counted) {
      e.counted = true;
      state.stats.kills += 1;
      const p2 = state.player;
      if (Math.random() < 0.4) { p2.inv.hide += 1; floater(state, e.x, e.y - 24, '+1 hide', '#d8c9a3'); }
      burst(state, e.x, e.y - 8, RAIDER_TYPES[e.kind].color, 14, 110);
    }
  }
  state.enemies = state.enemies.filter((e) => !(e.hp <= 0 && e.counted));
}

/** Imp embers fly straight and fizzle on walls, ground or the survivor. */
export function updateProjectiles(state, dt) {
  const p = state.player;
  for (const pr of state.projectiles) {
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.life > 0 && dist(pr.x, pr.y, p.x, p.y) < p.r + 8) {
      pr.life = 0;
      hurtPlayer(state, pr.damage, 'cinder imp');
    }
    if (Math.random() < dt * 20) state.particles.push({ x: pr.x, y: pr.y, vx: 0, vy: -12, grav: 0, life: 0.3, color: '#ff7b2f', size: 2 });
  }
  state.projectiles = state.projectiles.filter((pr) => pr.life > 0 && pr.x > 0 && pr.x < WORLD_W && pr.y > 190 && pr.y < WORLD_H);
}
