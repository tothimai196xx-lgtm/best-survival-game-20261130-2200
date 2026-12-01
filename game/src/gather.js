// Gathering: six node kinds, each giving its own resource, each regrowing.
// Hold E (or click a node) near it; an axe chops faster, a pickaxe breaks
// stone and obsidian faster. Gathering costs stamina — rest between pulls.

import { dist, burst, floater, say } from './world.js';

export const NODE_INFO = {
  tree: { label: 'Ember Pine', yields: { wood: 2, fiber: 1 }, color: '#7fb069', verb: 'Chopping' },
  rock: { label: 'Basalt Rock', yields: { stone: 2 }, color: '#9a9a9a', verb: 'Mining' },
  berry: { label: 'Ash-Berry Bush', yields: { berry: 3 }, color: '#c94f7c', verb: 'Picking' },
  obsidian: { label: 'Obsidian Shard', yields: { obsidian: 2 }, color: '#3b2d5c', verb: 'Prying' },
  sulfur: { label: 'Sulfur Vent', yields: { sulfur: 2 }, color: '#e0c53a', verb: 'Scraping' },
  ember: { label: 'Ember Crystal', yields: { ember: 1, stone: 1 }, color: '#ff7b2f', verb: 'Chipping' },
};

export function nearestNode(state, x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const n of state.nodes) {
    if (n.amount <= 0) continue;
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** How long one pull takes: tools help, hunger slows you down. */
export function gatherTime(state, node) {
  const p = state.player;
  let t = 1.5;
  if (node.kind === 'tree' && p.gear.axe) t = 0.8;
  if ((node.kind === 'rock' || node.kind === 'obsidian') && p.gear.pickaxe) t = 0.8;
  if (p.hunger < 20) t *= 1.4;
  return t;
}

/** Called every frame while E is held (or a clicked node is targeted). */
export function updateGather(state, dt, gathering) {
  const p = state.player;
  if (!gathering) { p.gatherProgress = 0; return; }
  let node = p.gatherTarget;
  if (!node || node.amount <= 0) node = nearestNode(state, p.x, p.y, 110);
  if (!node) { p.gatherProgress = 0; p.gatherTarget = null; return; }
  p.gatherTarget = node;
  if (dist(p.x, p.y, node.x, node.y) > 120) { p.gatherProgress = 0; return; }
  p.gatherProgress += dt / gatherTime(state, node);
  p.stamina = Math.max(0, p.stamina - 5 * dt);
  if (Math.random() < dt * 6) {
    burst(state, node.x, node.y - 14, NODE_INFO[node.kind].color, 1, 30);
  }
  if (p.gatherProgress >= 1) {
    p.gatherProgress = 0;
    harvestNode(state, node);
  }
}

export function harvestNode(state, node) {
  const p = state.player;
  const info = NODE_INFO[node.kind];
  node.amount -= 1;
  for (const [key, n] of Object.entries(info.yields)) {
    p.inv[key] = (p.inv[key] || 0) + n;
    floater(state, node.x, node.y - 26, `+${n} ${key}`, info.color);
  }
  state.stats.gathered += 1;
  burst(state, node.x, node.y - 10, info.color, 10, 70);
  if (node.amount <= 0) say(state, `${info.label} spent — it will regrow.`);
}
