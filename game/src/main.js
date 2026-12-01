// Cindermaw boot and the one loop: input every frame, the island advancing
// in fixed 1/60 s steps, and the renderer painting what is there. Screens:
// title, play, paused, win and the Last Stand report. The PYRELINE engine
// owns the clock — dawn, day, dusk, night, deep-night — and everything
// else (hunger, spawns, light, sound) follows it.
//
// ?shot=title|day|night|end stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.

import { createWorld, advanceTime, updateNodes, updateWeather, isNightTime, phaseOf, TOTAL_DAYS, say } from './world.js';
import { createPlayer, movePlayer, drainPlayer, hurtPlayer, eatBerry, swingWeapon } from './player.js';
import { updateGather, nearestNode } from './gather.js';
import { RECIPES, craftItem, eatStew } from './craft.js';
import { BUILDINGS, placeBuilding, lightBeacon, updateStructures } from './build.js';
import { spawnRaiders, updateEnemies, updateProjectiles } from './enemies.js';
import { createRenderer, updateCamera, drawWorld, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './render.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_CRAFT, ACTION_BUILD, ACTION_EAT, ACTION_INTERACT } from './input.js';
import { createAudio } from './audio.js';
import { drawTopBar, drawSurvivalBars, drawInventory, drawHints, drawCraftPanel, drawBuildBar, drawTitle, drawPaused, drawWin, drawLastStand } from './ui.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(seed);
state.player = createPlayer();
const renderer = createRenderer(canvas);
const audio = createAudio();

function announce(message) {
  status.textContent = message;
}

/** A fixed demo island for screenshots: camp, raiders and stock, staged. */
function stageShot(name) {
  const p = state.player;
  if (name === 'title') {
    state.time = 0.15;
    return SCREEN_TITLE;
  }
  if (name === 'day') {
    state.time = 0.32;
    p.inv = { wood: 14, stone: 10, berry: 8, fiber: 7, obsidian: 4, sulfur: 3, ember: 2, hide: 2 };
    p.gear.torch = true; p.gear.axe = true;
    p.x = 640; p.y = 560;
    state.structures.push(
      { kind: 'campfire', x: 560, y: 500, hp: 60, maxHp: 60, lit: true, r: 26 },
      { kind: 'wall', x: 700, y: 470, hp: 120, maxHp: 120, lit: false, r: 22 },
      { kind: 'shelter', x: 740, y: 600, hp: 90, maxHp: 90, lit: false, r: 26 },
    );
    state.stats.gathered = 18; state.stats.crafted = 4; state.stats.built = 3;
    return SCREEN_PLAY;
  }
  if (name === 'night') {
    state.time = 0.78;
    state.day = 3;
    p.inv = { wood: 9, stone: 6, berry: 5, fiber: 4, obsidian: 3, sulfur: 2, ember: 3, hide: 1 };
    p.gear.torch = true; p.gear.spear = true;
    p.x = 640; p.y = 560;
    state.structures.push(
      { kind: 'campfire', x: 600, y: 520, hp: 60, maxHp: 60, lit: true, r: 26 },
      { kind: 'beacon', x: 760, y: 520, hp: 150, maxHp: 150, lit: false, r: 26 },
    );
    state.enemies.push(
      { kind: 'wolf', x: 520, y: 460, hp: 34, maxHp: 34, speed: 95, attackCd: 1, flash: 0, wobble: 1, spitCd: 2, target: null },
      { kind: 'bat', x: 720, y: 420, hp: 16, maxHp: 16, speed: 140, attackCd: 1, flash: 0, wobble: 2, spitCd: 2, target: null },
      { kind: 'imp', x: 820, y: 600, hp: 26, maxHp: 26, speed: 62, attackCd: 1, flash: 0, wobble: 3, spitCd: 1, target: null },
    );
    state.stats.gathered = 31; state.stats.crafted = 6; state.stats.built = 4; state.stats.kills = 5;
    return SCREEN_PLAY;
  }
  // end: the Last Stand report.
  state.time = 0.8;
  state.day = 5;
  state.over = true;
  state.causeOfDeath = 'ash wolf';
  state.deathDay = 5;
  state.player.hp = 0;
  state.stats = { gathered: 42, crafted: 8, kills: 9, built: 5, eaten: 6 };
  return SCREEN_OVER;
}

function runShot(name) {
  const screen = stageShot(name);
  let painted = 0;
  function paint() {
    updateCamera(renderer, state);
    drawWorld(renderer, state);
    drawHud(screen);
    if (screen === SCREEN_TITLE) drawTitle(renderer.ctx, renderer.viewW, renderer.viewH);
    if (screen === SCREEN_OVER) drawLastStand(renderer.ctx, state, renderer.viewW, renderer.viewH);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** HUD in screen space, shared by live play and staged shots. */
function drawHud(screen, craftOpen, buildOpen, buildSel) {
  const { ctx, viewW, viewH } = renderer;
  if (screen === SCREEN_TITLE) return;
  drawTopBar(ctx, state, viewW);
  drawSurvivalBars(ctx, state, viewW);
  drawInventory(ctx, state, viewW, viewH);
  drawHints(ctx, state, viewW, viewH);
  if (craftOpen) drawCraftPanel(ctx, state, viewW, viewH);
  if (buildOpen) drawBuildBar(ctx, state, viewW, viewH, buildSel);
  if (screen === SCREEN_PAUSED) drawPaused(ctx, viewW, viewH);
  if (screen === SCREEN_WIN) drawWin(ctx, state, viewW, viewH);
  if (screen === SCREEN_OVER) drawLastStand(ctx, state, viewW, viewH);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let craftOpen = false;
  let buildOpen = false;
  let buildSel = 0;
  let accumulator = 0;
  let last = performance.now();

  function startGame() {
    const fresh = createWorld(seed);
    Object.assign(state, fresh);
    state.player = createPlayer();
    state.stats = { gathered: 0, crafted: 0, kills: 0, built: 0, eaten: 0 };
    craftOpen = false; buildOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.ensure();
    announce('Playing. Survive 7 days and light the beacon.');
    say(state, 'Day 1 — gather wood, stone and berries before dusk.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.setNight(false, 0);
    audio.lose();
    announce(`Last Stand. Fell on day ${state.deathDay}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    state.won = true;
    audio.setNight(false, 0);
    audio.win();
    announce('You survived all 7 days. The beacon burns!');
  }

  /** A click on the craft panel crafts; on the build bar it picks a building. */
  function handleClick(sx, sy) {
    const { cam } = renderer;
    const wx = sx + cam.x, wy = sy + cam.y;
    if (craftOpen) {
      const w = 640, h = 420;
      const x = (renderer.viewW - w) / 2, y = (renderer.viewH - h) / 2;
      for (let i = 0; i < RECIPES.length; i++) {
        const ry = y + 62 + i * 28;
        if (sx >= x + 12 && sx <= x + w - 12 && sy >= ry && sy <= ry + 25) {
          if (craftItem(state, RECIPES[i].id)) audio.craft();
          return;
        }
      }
      craftOpen = false;
      return;
    }
    if (buildOpen) {
      const w = 560, h = 74;
      const x = (renderer.viewW - w) / 2, y = renderer.viewH - 140;
      for (let i = 0; i < BUILDINGS.length; i++) {
        const bx = x + 14 + i * 136;
        if (sx >= bx && sx <= bx + 128 && sy >= y + 28 && sy <= y + 66) {
          buildSel = i;
          return;
        }
      }
      const built = placeBuilding(state, BUILDINGS[buildSel].kind, wx, wy);
      if (built) audio.build();
      return;
    }
    audio.ensure();
    swingWeapon(state, wx, wy);
  }

  function handleActions() {
    const ck = input.craftKey(); // read number keys before takeActions clears them
    const actions = input.takeActions();
    if (ck >= 0 && craftOpen) {
      if (craftItem(state, RECIPES[ck].id)) audio.craft();
      input.consumeCraftKey();
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_CRAFT) { craftOpen = !craftOpen; buildOpen = false; }
    if (actions & ACTION_BUILD) { buildOpen = !buildOpen; craftOpen = false; }
    if (actions & ACTION_EAT) {
      if ((state.player.inv.stew || 0) > 0) { if (eatStew(state)) audio.eat(); }
      else if (eatBerry(state)) audio.eat();
    }
    if (actions & ACTION_INTERACT) {
      if (lightBeacon(state)) audio.craft();
    }
    if (input.clicked) {
      const c = input.clicked;
      input.clicked = null;
      handleClick(c.x, c.y);
    }
  }

  function step() {
    const dir = input.direction();
    movePlayer(state, dir, STEP);
    if (dir.gather || state.player.gatherTarget) {
      updateGather(state, STEP, dir.gather || !!state.player.gatherTarget);
      if (dir.gather && state.player.gatherTarget && Math.random() < STEP * 8) audio.chop();
    }
    if (dir.attack && input.mouseDown) {
      const { cam } = renderer;
      swingWeapon(state, input.mouseX + cam.x, input.mouseY + cam.y);
    }
    drainPlayer(state, STEP);
    const dawned = advanceTime(state, STEP);
    if (dawned) {
      if (state.day > TOTAL_DAYS && state.beaconLit) { winGame(); return; }
      if (state.day > TOTAL_DAYS) say(state, `Day ${state.day} — past the deadline! Light the beacon to win!`);
      else say(state, `Day ${state.day} of 7 dawns. ${state.day === TOTAL_DAYS ? 'Last day — light the beacon!' : ''}`);
    }
    // Lava burns anyone foolish enough to stand in it.
    for (const l of state.lava) {
      const dx = state.player.x - l.x, dy = state.player.y - l.y;
      if (dx * dx + dy * dy < l.r * l.r) {
        hurtPlayer(state, 14 * STEP, 'lava');
        break;
      }
    }
    updateNodes(state, STEP);
    updateWeather(state, STEP);
    updateStructures(state, STEP);
    spawnRaiders(state, STEP);
    updateEnemies(state, STEP);
    updateProjectiles(state, STEP);
    if (state.messageTimer > 0) state.messageTimer -= STEP;
    audio.setNight(isNightTime(state.time), phaseOf(state.time).key === 'deep' ? 1 : 0.6);
    if (state.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      updateWeather(state, STEP);
    }
    updateCamera(renderer, state);
    drawWorld(renderer, state);
    if (screen === SCREEN_TITLE) drawTitle(renderer.ctx, renderer.viewW, renderer.viewH);
    else drawHud(screen, craftOpen, buildOpen, buildSel);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  canvas.addEventListener('click', () => audio.ensure());
  announce('Cindermaw. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
