// Building: four structures, placed with the mouse, paid for in resources.
// Campfire is light and warmth, wall is a body that raiders must chew
// through, shelter is slow healing, and the beacon — lit with ember —
// is how the island is beaten.

import { dist, burst, floater, say } from './world.js';

export const BUILDINGS = [
  { kind: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, hp: 60, desc: 'Light + warmth. Raiders hate its glow.' },
  { kind: 'wall', name: 'Palisade Wall', cost: { wood: 4, stone: 2 }, hp: 120, desc: 'Blocks raiders until they smash it.' },
  { kind: 'shelter', name: 'Shelter', cost: { wood: 8, fiber: 4 }, hp: 90, desc: 'Rest inside its ring: slow healing.' },
  { kind: 'beacon', name: 'Beacon', cost: { stone: 10, obsidian: 5, ember: 3 }, hp: 150, desc: 'Light it with ember (F) — then survive to dawn of day 8.' },
];

export function buildingByKind(kind) {
  return BUILDINGS.find((b) => b.kind === kind);
}

export function canAffordBuild(inv, cost) {
  return Object.entries(cost).every(([k, n]) => (inv[k] || 0) >= n);
}

/** Place a building at world coords; returns the building or null. */
export function placeBuilding(state, kind, x, y) {
  const p = state.player;
  const def = buildingByKind(kind);
  if (!def) return null;
  if (!canAffordBuild(p.inv, def.cost)) {
    say(state, `Need ${Object.entries(def.cost).filter(([k, n]) => (p.inv[k] || 0) < n).map(([k, n]) => `${n - (p.inv[k] || 0)} ${k}`).join(', ')} for ${def.name}.`);
    return null;
  }
  if (y < 210) { say(state, 'Too close to the crater — build further south.'); return null; }
  for (const s of state.structures) {
    if (dist(x, y, s.x, s.y) < 52) { say(state, 'Too close to another structure.'); return null; }
  }
  for (const n of state.nodes) {
    if (dist(x, y, n.x, n.y) < 44) { say(state, 'Something grows there — pick a clear patch.'); return null; }
  }
  for (const [k, n] of Object.entries(def.cost)) p.inv[k] -= n;
  const built = { kind, x, y, hp: def.hp, maxHp: def.hp, lit: kind === 'campfire', r: kind === 'wall' ? 22 : 26 };
  state.structures.push(built);
  state.stats.built += 1;
  burst(state, x, y - 10, '#ffb347', 14, 90);
  floater(state, x, y - 30, `${def.name} built!`, '#ffb347');
  say(state, `${def.name} built. ${def.desc}`);
  return built;
}

/** F near a beacon spends ember and lights it — the win condition. */
export function lightBeacon(state) {
  const p = state.player;
  const beacon = state.structures.find((s) => s.kind === 'beacon' && dist(p.x, p.y, s.x, s.y) < 110);
  if (!beacon) return false;
  if (beacon.lit) { say(state, 'The beacon already burns. Hold until dawn of day 8!'); return true; }
  if ((p.inv.ember || 0) < 2) { say(state, 'The beacon needs 2 ember to light — chip ember crystals.'); return false; }
  p.inv.ember -= 2;
  beacon.lit = true;
  state.beaconLit = true;
  burst(state, beacon.x, beacon.y - 30, '#ff7b2f', 30, 160);
  say(state, 'THE BEACON IS LIT! Survive until dawn of day 8 to win!');
  return true;
}

/** Structures take raider damage and shelter heals a nearby survivor. */
export function updateStructures(state, dt) {
  const p = state.player;
  const nearShelter = state.structures.some((s) => s.kind === 'shelter' && dist(p.x, p.y, s.x, s.y) < 120);
  if (nearShelter && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 2.5 * dt);
  state.structures = state.structures.filter((s) => s.hp > 0);
}

/** A raider smashing a structure it cannot walk around. */
export function damageStructure(state, s, amount) {
  s.hp -= amount;
  burst(state, s.x, s.y - 8, '#c9a06a', 5, 60);
  if (s.hp <= 0) {
    say(state, `Your ${buildingByKind(s.kind).name} was destroyed!`);
    if (s.kind === 'beacon' && s.lit) { state.beaconLit = false; say(state, 'The beacon is out! Build and light another!'); }
  }
}

/** Light radius the player carries: torch, lantern, campfire, beacon. */
export function lightRadius(state) {
  const p = state.player;
  let r = 90;
  if (p.gear.torch) r = 150;
  if (p.gear.lantern) r = 210;
  return r;
}
