// HUD and screens: everything drawn in screen space — the day clock,
// the three survival bars, the inventory strip, the craft and build
// panels, the title screen, and the Last Stand report when you die.

import { PHASES, phaseOf, clamp, daylight } from './world.js';
import { RECIPES, canAfford } from './craft.js';
import { BUILDINGS, canAffordBuild } from './build.js';
import { deathTip } from './player.js';

export const INV_LABELS = {
  wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber',
  obsidian: 'Obsidian', sulfur: 'Sulfur', ember: 'Ember', hide: 'Hide', stew: 'Stew',
};
export const INV_COLORS = {
  wood: '#a8763e', stone: '#9a9a9a', berry: '#e75480', fiber: '#c9b458',
  obsidian: '#7b5fc7', sulfur: '#e0c53a', ember: '#ff7b2f', hide: '#d8c9a3', stew: '#ff9f5a',
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 4);
}

/** Top-left: day, phase and the clock of the current day. */
export function drawTopBar(ctx, state, viewW) {
  const phase = phaseOf(state.time);
  ctx.fillStyle = 'rgba(10,8,14,0.62)';
  roundRect(ctx, 12, 10, 300, 54, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`DAY ${state.day} / 7 — ${phase.name.toUpperCase()}`, 24, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, 24, 42, 276, 8, 4);
  ctx.fill();
  const stops = ['#f7b267', '#ffd166', '#ff8c42', '#7a6ff0', '#3c2a5e'];
  const g = ctx.createLinearGradient(24, 0, 300, 0);
  PHASES.forEach((p, i) => g.addColorStop(p.from, stops[i]));
  ctx.fillStyle = g;
  roundRect(ctx, 24, 42, 276 * clamp(state.time, 0, 1), 8, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(24 + 276 * state.time, 46, 5, 0, Math.PI * 2);
  ctx.fill();
  if (state.beaconLit) {
    ctx.fillStyle = '#ff7b2f';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('BEACON LIT — survive to dawn of day 8!', 330, 30);
  }
}

export function drawSurvivalBars(ctx, state, viewW) {
  const p = state.player;
  const x = 12, w = 240;
  bar(ctx, x, 72, w, 20, p.hp / p.maxHp, '#e4572e', 'HP', `${Math.ceil(p.hp)}`);
  const hungerColor = p.hunger < 25 ? '#ff3b30' : '#f2a541';
  bar(ctx, x, 96, w, 20, p.hunger / p.maxHunger, hungerColor, 'HUNGER', `${Math.ceil(p.hunger)}`);
  bar(ctx, x, 120, w, 20, p.stamina / p.maxStamina, '#5aa9e6', 'STAMINA', `${Math.ceil(p.stamina)}`);
  if (p.hunger < 25) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STARVING — press Q to eat!', x, 158);
  }
}

export function drawInventory(ctx, state, viewW, viewH) {
  const p = state.player;
  const items = Object.entries(p.inv).filter(([, n]) => n > 0);
  const w = Math.max(220, items.length * 62 + 16);
  const x = (viewW - w) / 2, y = viewH - 52;
  ctx.fillStyle = 'rgba(10,8,14,0.62)';
  roundRect(ctx, x, y, w, 42, 8);
  ctx.fill();
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  items.forEach(([key, n], i) => {
    const cx = x + 16 + i * 62 + 24;
    ctx.fillStyle = INV_COLORS[key] || '#ccc';
    ctx.beginPath();
    ctx.arc(cx - 14, y + 21, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(`${INV_LABELS[key] || key}`, cx + 8, y + 17);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`x${n}`, cx + 8, y + 33);
  });
  if (items.length === 0) {
    ctx.fillStyle = '#fff';
    ctx.fillText('Inventory empty — gather wood and stone!', x + w / 2, y + 26);
  }
}

export function drawHints(ctx, state, viewW, viewH) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · Shift sprint · E gather · Click attack', viewW - 14, 24);
  ctx.fillText('Q eat · C craft · B build · F beacon · Esc pause', viewW - 14, 42);
  if (state.messageTimer > 0 && state.message) {
    ctx.fillStyle = 'rgba(10,8,14,0.7)';
    const w = Math.min(560, ctx.measureText(state.message).width + 32);
    roundRect(ctx, (viewW - w) / 2, 76, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, viewW / 2, 95);
  }
}

/** Craft panel: twelve recipes with costs, affordable ones glowing. */
export function drawCraftPanel(ctx, state, viewW, viewH) {
  const p = state.player;
  const w = 640, h = 420;
  const x = (viewW - w) / 2, y = (viewH - h) / 2;
  ctx.fillStyle = 'rgba(8,6,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFT — 12 recipes (keys 1–9, 0, -, =)', x + 18, y + 30);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#ccc';
  ctx.fillText('Press C to close. Click a recipe or press its key.', x + 18, y + 50);
  RECIPES.forEach((r, i) => {
    const ry = y + 62 + i * 28;
    const ok = canAfford(p.inv, r.cost);
    ctx.fillStyle = ok ? 'rgba(255,209,102,0.16)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, x + 12, ry, w - 24, 25, 5);
    ctx.fill();
    ctx.fillStyle = ok ? '#fff' : '#999';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${i + 1}. ${r.name}`, x + 20, ry + 17);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#bbb';
    const cost = Object.entries(r.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
    ctx.fillText(cost, x + 170, ry + 17);
    ctx.fillStyle = '#888';
    ctx.font = '10px sans-serif';
    ctx.fillText(r.desc.length > 52 ? r.desc.slice(0, 52) + '…' : r.desc, x + 330, ry + 17);
  });
}

/** Build bar: four structures with costs, click one then click the ground. */
export function drawBuildBar(ctx, state, viewW, viewH, selected) {
  const p = state.player;
  const w = 560, h = 74;
  const x = (viewW - w) / 2, y = viewH - 140;
  ctx.fillStyle = 'rgba(8,6,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUILD (B to close) — click a structure, then click the ground', x + 14, y + 20);
  BUILDINGS.forEach((b, i) => {
    const bx = x + 14 + i * 136;
    const ok = canAffordBuild(p.inv, b.cost);
    ctx.fillStyle = i === selected ? 'rgba(255,179,71,0.35)' : 'rgba(255,255,255,0.07)';
    roundRect(ctx, bx, y + 28, 128, 38, 6);
    ctx.fill();
    ctx.fillStyle = ok ? '#fff' : '#999';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${i + 1}. ${b.name}`, bx + 8, y + 44);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#bbb';
    ctx.fillText(Object.entries(b.cost).map(([k, n]) => `${n} ${k}`).join(' + '), bx + 8, y + 59);
  });
}

export function drawTitle(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(12,6,10,0.55)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff7b2f';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('CINDERMAW', viewW / 2, viewH * 0.3);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('7 days · 5 phases · 12 crafts · 3 night raiders', viewW / 2, viewH * 0.3 + 36);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText('A volcano island. A dying fire. A beacon that must burn.', viewW / 2, viewH * 0.3 + 70);
  ctx.fillText('Gather by day. Craft what the night demands. Build, and light the beacon.', viewW / 2, viewH * 0.3 + 96);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('WASD move · E gather · Click to attack · Q eat · C craft · B build · F light beacon', viewW / 2, viewH * 0.3 + 140);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px sans-serif';
  const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 400);
  ctx.globalAlpha = pulse;
  ctx.fillText('— Press ENTER or CLICK to begin —', viewW / 2, viewH * 0.3 + 190);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '13px sans-serif';
  ctx.fillText('Survive 7 days and light the beacon before dawn of day 8. The PYRELINE engine', viewW / 2, viewH - 60);
  ctx.fillText('runs the island: dawn, day, dusk, night and deep night — each with its own danger.', viewW / 2, viewH - 40);
}

export function drawPaused(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('PAUSED', viewW / 2, viewH / 2 - 10);
  ctx.font = '15px sans-serif';
  ctx.fillText('Press Esc or Enter to keep surviving.', viewW / 2, viewH / 2 + 24);
}

/** The win screen: the beacon burns, the boat can come. */
export function drawWin(ctx, state, viewW, viewH) {
  ctx.fillStyle = 'rgba(10,20,8,0.72)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('THE BEACON BURNS', viewW / 2, viewH * 0.3);
  ctx.fillStyle = '#fff';
  ctx.font = '18px sans-serif';
  ctx.fillText(`You survived all 7 days on Cindermaw Isle — and the rescue boats saw the light.`, viewW / 2, viewH * 0.3 + 40);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`Gathered ${state.stats.gathered} · Crafted ${state.stats.crafted} · Raiders slain ${state.stats.kills} · Built ${state.stats.built}`, viewW / 2, viewH * 0.3 + 80);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Press ENTER to play again.', viewW / 2, viewH * 0.3 + 130);
}

/** The Last Stand report: what killed you, how far you got, one tip. */
export function drawLastStand(ctx, state, viewW, viewH) {
  ctx.fillStyle = 'rgba(20,4,4,0.78)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a4a';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('LAST STAND REPORT', viewW / 2, viewH * 0.28);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  const cause = state.causeOfDeath || 'the island';
  ctx.fillText(`Fell on day ${state.deathDay} of 7 — ${cause === 'starved' ? 'starved on an empty belly' : `slain by ${cause === 'lava' ? 'the lava' : 'a ' + cause}`}.`, viewW / 2, viewH * 0.28 + 44);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`Gathered ${state.stats.gathered} · Crafted ${state.stats.crafted} · Raiders slain ${state.stats.kills} · Built ${state.stats.built}`, viewW / 2, viewH * 0.28 + 76);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(deathTip(cause), viewW / 2, viewH * 0.28 + 116);
  ctx.fillStyle = '#fff';
  ctx.font = '15px sans-serif';
  ctx.fillText('The island keeps your lessons. Press ENTER to try again.', viewW / 2, viewH * 0.28 + 160);
}
