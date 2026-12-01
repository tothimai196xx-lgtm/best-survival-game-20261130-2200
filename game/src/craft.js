// Crafting: twelve recipes, each turning gathered stock into an answer
// for a danger — light for the dark, food for hunger, steel for raiders.
// A recipe lists its cost in plain resources; craft() spends it once.

import { floater, say, burst } from './world.js';

export const RECIPES = [
  { id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 }, desc: 'Light radius at night; bats keep their distance.' },
  { id: 'axe', name: 'Stone Axe', cost: { wood: 2, stone: 2 }, desc: 'Chop trees twice as fast.' },
  { id: 'spear', name: 'Wooden Spear', cost: { wood: 3, stone: 1 }, desc: 'Longer reach, 16 damage.' },
  { id: 'stew', name: 'Berry Stew', cost: { berry: 3, wood: 1 }, desc: 'Eat: +45 hunger, +12 health. (Use with Q after cooking.)' },
  { id: 'bandage', name: 'Ash Bandage', cost: { fiber: 3 }, desc: 'Heal 25 health at once.' },
  { id: 'pickaxe', name: 'Stone Pickaxe', cost: { wood: 2, stone: 3 }, desc: 'Mine rock and obsidian twice as fast.' },
  { id: 'blade', name: 'Ember Blade', cost: { ember: 2, obsidian: 2, wood: 1 }, desc: '26 damage. The island\u2019s sharpest answer.' },
  { id: 'armor', name: 'Cinder Armor', cost: { hide: 2, fiber: 3 }, desc: 'Raider hits hurt 40% less.' },
  { id: 'trap', name: 'Rope Trap', cost: { fiber: 2, wood: 1 }, desc: 'A snare that wounds the next raider to step in it.' },
  { id: 'poultice', name: 'Sulfur Poultice', cost: { sulfur: 2, berry: 1 }, desc: 'Heal 40 health, cures the night chill.' },
  { id: 'arrows', name: 'Obsidian Arrows', cost: { obsidian: 1, wood: 1, fiber: 1 }, desc: 'Sharpened tips: +6 damage on every swing.' },
  { id: 'lantern', name: 'Ember Lantern', cost: { ember: 1, sulfur: 1, stone: 2 }, desc: 'A wide, steady light. Night raids thin out near it.' },
];

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, n]) => (inv[k] || 0) >= n);
}

export function missingCost(inv, cost) {
  return Object.entries(cost).filter(([k, n]) => (inv[k] || 0) < n).map(([k, n]) => `${n - (inv[k] || 0)} ${k}`).join(', ');
}

export function craftItem(state, id) {
  const p = state.player;
  const recipe = recipeById(id);
  if (!recipe) return false;
  if (!canAfford(p.inv, recipe.cost)) {
    say(state, `Need ${missingCost(p.inv, recipe.cost)} for ${recipe.name}.`);
    return false;
  }
  for (const [k, n] of Object.entries(recipe.cost)) p.inv[k] -= n;
  state.stats.crafted += 1;
  applyCraft(state, id);
  burst(state, p.x, p.y - 20, '#ffd166', 12, 90);
  floater(state, p.x, p.y - 34, `Crafted ${recipe.name}!`, '#ffd166');
  say(state, `Crafted ${recipe.name} — ${recipe.desc}`);
  return true;
}

/** What each finished item actually does to the survivor. */
export function applyCraft(state, id) {
  const p = state.player;
  if (id === 'torch') p.gear.torch = true;
  if (id === 'axe') p.gear.axe = true;
  if (id === 'spear') p.gear.spear = true;
  if (id === 'pickaxe') p.gear.pickaxe = true;
  if (id === 'blade') p.gear.blade = true;
  if (id === 'armor') p.gear.armor = true;
  if (id === 'trap') p.gear.trap += 1;
  if (id === 'lantern') p.gear.lantern = true;
  if (id === 'stew') { p.inv.stew = (p.inv.stew || 0) + 1; }
  if (id === 'bandage') { p.hp = Math.min(p.maxHp, p.hp + 25); }
  if (id === 'poultice') { p.hp = Math.min(p.maxHp, p.hp + 40); }
  if (id === 'arrows') { p.gear.arrows = (p.gear.arrows || 0) + 1; }
}

/** Eating cooked stew, kept apart from raw berries. */
export function eatStew(state) {
  const p = state.player;
  if ((p.inv.stew || 0) <= 0) { say(state, 'No Berry Stew cooked yet — craft one first (recipe 4).'); return false; }
  p.inv.stew -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 45);
  p.hp = Math.min(p.maxHp, p.hp + 12);
  state.stats.eaten += 1;
  say(state, 'Ate Berry Stew. (+45 hunger, +12 health)');
  return true;
}
