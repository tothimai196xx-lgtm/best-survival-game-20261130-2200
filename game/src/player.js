// The survivor: movement, hunger, stamina, wounds and the three ways to die.
// Hunger always falls; a full belly heals slowly, an empty one kills.
// Stamina pays for sprinting, gathering and swinging; it comes back at rest.

import { WORLD_W, WORLD_H, clamp, dist, isNightTime, burst, say } from './world.js';

export const BASE_SPEED = 165;

export function createPlayer() {
  return {
    x: WORLD_W / 2,
    y: WORLD_H * 0.62,
    r: 15,
    hp: 100, maxHp: 100,
    hunger: 92, maxHunger: 100,
    stamina: 100, maxStamina: 100,
    facing: 1, // 1 right, -1 left
    moving: false,
    sprinting: false,
    attackCd: 0,
    swing: 0, // swing animation 0..1
    hurtFlash: 0,
    gatherTarget: null,
    gatherProgress: 0,
    inv: { wood: 4, stone: 2, berry: 3, fiber: 2, obsidian: 0, sulfur: 0, ember: 0, hide: 0 },
    gear: { axe: false, pickaxe: false, spear: false, blade: false, armor: false, torch: false, trap: 0 },
    steps: 0,
  };
}

/** Weapon damage follows what the player has crafted, best first. */
export function weaponDamage(p) {
  if (p.gear.blade) return 26;
  if (p.gear.spear) return 16;
  return 8;
}

export function weaponReach(p) {
  return p.gear.spear || p.gear.blade ? 78 : 58;
}

export function movePlayer(state, input, dt) {
  const p = state.player;
  let dx = 0, dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  const len = Math.hypot(dx, dy);
  p.moving = len > 0;
  if (len > 0) {
    dx /= len; dy /= len;
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
    const wantSprint = input.sprint && p.stamina > 5 && p.hunger > 8;
    p.sprinting = wantSprint;
    const speed = BASE_SPEED * (wantSprint ? 1.55 : 1) * (isNightTime(state.time) && !p.gear.torch ? 0.92 : 1);
    p.x = clamp(p.x + dx * speed * dt, 24, WORLD_W - 24);
    p.y = clamp(p.y + dy * speed * dt, 190, WORLD_H - 24); // keep clear of the crater rim
    if (wantSprint) p.stamina = Math.max(0, p.stamina - 16 * dt);
    p.steps += dt * speed;
  } else {
    p.sprinting = false;
  }
  if (p.attackCd > 0) p.attackCd -= dt;
  if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 4);
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
}

/** Hunger, stamina and slow healing tick every frame. */
export function drainPlayer(state, dt) {
  const p = state.player;
  const night = isNightTime(state.time);
  p.hunger = Math.max(0, p.hunger - dt * (night ? 0.55 : 0.42));
  if (!p.moving && !p.sprinting) p.stamina = Math.min(p.maxStamina, p.stamina + 13 * dt);
  // A fed survivor mends; a starving one withers.
  if (p.hunger > 55 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 1.6 * dt);
  if (p.hunger <= 0) {
    p.hp -= 3.5 * dt;
    if (p.hp <= 0) killPlayer(state, 'starved');
  }
  // Shelter warmth at night: standing by your own fire steadies you.
  const nearFire = state.structures.some((s) => s.kind === 'campfire' && dist(p.x, p.y, s.x, s.y) < 130);
  if (nearFire && night && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 2.2 * dt);
}

export function hurtPlayer(state, amount, source) {
  const p = state.player;
  if (state.over || state.won) return;
  const reduced = p.gear.armor ? amount * 0.6 : amount;
  p.hp -= reduced;
  p.hurtFlash = 0.35;
  burst(state, p.x, p.y - 10, '#ff5a4a', 8, 90);
  if (p.hp <= 0) {
    p.hp = 0;
    killPlayer(state, source);
  }
}

export function killPlayer(state, cause) {
  if (state.over) return;
  state.over = true;
  state.causeOfDeath = cause;
  state.deathDay = state.day;
}

/** One death cause, one honest tip for the next run. */
export function deathTip(cause) {
  if (cause === 'starved') return 'Tip: gather ash-berries by day and cook Berry Stew — an empty belly kills faster than any raider.';
  if (cause === 'ash wolf') return 'Tip: ash wolves hunt in packs at night. Raise a wall, keep a campfire lit, and craft the Wooden Spear before dusk.';
  if (cause === 'ember bat') return 'Tip: ember bats dive from above — a Torch keeps them at arm\u2019s length and a campfire\u2019s glow drives them off.';
  if (cause === 'cinder imp') return 'Tip: cinder imps spit burning embers from afar. Close the distance fast, or build a shelter to break their line of fire.';
  if (cause === 'lava') return 'Tip: the lava river on the volcano\u2019s slope is not a shortcut. Walk around it, even at night.';
  return 'Tip: daylight is for gathering. Spend it well and the night will go easier.';
}

export function eatBerry(state) {
  const p = state.player;
  if (p.inv.berry <= 0) { say(state, 'No ash-berries left — gather some from the bushes.'); return false; }
  p.inv.berry -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 16);
  p.hp = Math.min(p.maxHp, p.hp + 4);
  state.stats.eaten += 1;
  say(state, 'Ate an ash-berry. (+16 hunger)');
  return true;
}

/** Swing at whatever the mouse points at: raider first, then node. */
export function swingWeapon(state, wx, wy) {
  const p = state.player;
  if (p.attackCd > 0 || state.over || state.won) return;
  p.attackCd = 0.42;
  p.swing = 1;
  p.stamina = Math.max(0, p.stamina - 6);
  const reach = weaponReach(p);
  let hit = false;
  for (const e of state.enemies) {
    if (e.hp > 0 && dist(wx, wy, e.x, e.y) < 34 && dist(p.x, p.y, e.x, e.y) < reach + 30) {
      e.hp -= weaponDamage(p);
      e.flash = 0.25;
      e.x += (e.x - p.x) * 0.12;
      e.y += (e.y - p.y) * 0.12;
      burst(state, e.x, e.y - 8, '#ffd166', 7, 80);
      hit = true;
    }
  }
  if (!hit) {
    // A whiffed swing can still start gathering a close node.
    for (const n of state.nodes) {
      if (n.amount > 0 && dist(wx, wy, n.x, n.y) < 30 && dist(p.x, p.y, n.x, n.y) < 110) {
        p.gatherTarget = n;
        break;
      }
    }
  }
  return hit;
}
