// Rendering: the island, its volcano and lava, the survivor, the raiders
// and the night itself. The camera follows the survivor; daylight picks
// the sky; after dusk a darkness layer falls and every fire punches a
// hole of warm light through it.

import { WORLD_W, WORLD_H, TILE, WORLD_COLS, WORLD_ROWS, daylight, phaseOf, isNightTime, clamp, lerp } from './world.js';
import { NODE_INFO } from './gather.js';
import { RAIDER_TYPES } from './enemies.js';
import { lightRadius } from './build.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const renderer = {
    canvas, ctx,
    viewW: 1280, viewH: 800,
    cam: { x: 0, y: 0 },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.viewW = w;
      renderer.viewH = h;
    },
  };
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  return renderer;
}

function skyColors(time) {
  const d = daylight(time);
  const p = phaseOf(time).key;
  if (p === 'dawn') return ['#f7b267', '#e07a5f', '#7d5a6e'];
  if (p === 'dusk') return ['#ff8c42', '#b5443c', '#3c2a4d'];
  if (p === 'night' || p === 'deep') return ['#0d1026', '#1a1430', '#2c1a2e'];
  return ['#ffd9a0', '#f4a261', '#e76f51'];
}

export function updateCamera(renderer, state) {
  const p = state.player;
  const vw = renderer.viewW, vh = renderer.viewH;
  renderer.cam.x = vw >= WORLD_W ? (WORLD_W - vw) / 2 : clamp(p.x - vw / 2, 0, WORLD_W - vw);
  renderer.cam.y = vh >= WORLD_H ? (WORLD_H - vh) / 2 : clamp(p.y - vh / 2, 0, WORLD_H - vh);
}

export function drawWorld(renderer, state) {
  const { ctx, viewW, viewH, cam } = renderer;
  const time = state.time;
  const d = daylight(time);
  const sky = skyColors(time);
  const grad = ctx.createLinearGradient(0, 0, 0, viewH);
  grad.addColorStop(0, sky[0]);
  grad.addColorStop(0.55, sky[1]);
  grad.addColorStop(1, sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, viewH);

  // Sun / moon arc.
  const sunX = lerp(viewW * 0.12, viewW * 0.88, time);
  const sunY = viewH * 0.2 - Math.sin(time * Math.PI) * viewH * 0.08;
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = isNightTime(time) ? '#f5f0dc' : '#fff3b0';
  ctx.beginPath();
  ctx.arc(sunX, Math.max(sunY, 30), isNightTime(time) ? 22 : 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Ground tiles.
  for (let r = 0; r < WORLD_ROWS; r++) {
    for (let c = 0; c < WORLD_COLS; c++) {
      const kind = state.ground[r][c];
      const x = c * TILE, y = r * TILE;
      if (kind === 'grass') ctx.fillStyle = '#6f8f4f';
      else if (kind === 'scrub') ctx.fillStyle = '#7d7a45';
      else if (kind === 'ash') ctx.fillStyle = '#8a7d72';
      else ctx.fillStyle = '#6e625a';
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      if ((r * 7 + c * 13) % 5 === 0) ctx.fillRect(x + 8, y + 10, 6, 4);
      if ((r * 5 + c * 11) % 7 === 0) ctx.fillRect(x + 22, y + 26, 5, 3);
    }
  }

  // Volcano cone and crater glow.
  const v = state.volcano;
  ctx.fillStyle = '#4a3a34';
  ctx.beginPath();
  ctx.moveTo(v.x - 210, 210);
  ctx.quadraticCurveTo(v.x - 90, 40, v.x, 30);
  ctx.quadraticCurveTo(v.x + 90, 40, v.x + 210, 210);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2d28';
  ctx.beginPath();
  ctx.moveTo(v.x - 120, 210);
  ctx.quadraticCurveTo(v.x - 60, 90, v.x, 82);
  ctx.quadraticCurveTo(v.x + 60, 90, v.x + 120, 210);
  ctx.closePath();
  ctx.fill();
  const glow = 0.5 + 0.5 * Math.sin(performance.now() / 500);
  ctx.fillStyle = `rgba(255,${90 + Math.floor(glow * 60)},30,${0.75 + glow * 0.2})`;
  ctx.beginPath();
  ctx.ellipse(v.x, 78, 52, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lava river down the eastern slope.
  for (const l of state.lava) {
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 400 + l.pulse);
    ctx.fillStyle = `rgba(255,${100 + Math.floor(pulse * 60)},20,${0.55 + pulse * 0.35})`;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,120,0.8)';
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting ash on the ground.
  ctx.fillStyle = 'rgba(230,220,205,0.5)';
  for (const a of state.ashFall) {
    ctx.fillRect(a.x, a.y, a.s + 1, a.s + 1);
  }

  for (const n of state.nodes) drawNode(ctx, n);
  for (const s of state.structures) drawStructure(ctx, s, state);
  for (const e of state.enemies) drawRaider(ctx, e);
  for (const pr of state.projectiles) {
    ctx.fillStyle = '#ff7b2f';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  drawPlayer(ctx, state);
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - (1.2 - f.life) * 30);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Night darkness, then warm light pools cut through it.
  if (d < 0.85) {
    const dark = (0.85 - d) * 0.75;
    ctx.fillStyle = `rgba(8,8,28,${dark})`;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lights = [];
    const p = state.player;
    lights.push({ x: p.x - cam.x, y: p.y - cam.y, r: lightRadius(state), c: '255,190,90' });
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.lit) lights.push({ x: s.x - cam.x, y: s.y - cam.y, r: 190, c: '255,150,50' });
      if (s.kind === 'beacon' && s.lit) lights.push({ x: s.x - cam.x, y: s.y - cam.y, r: 320, c: '255,120,40' });
      if (s.kind === 'shelter') lights.push({ x: s.x - cam.x, y: s.y - cam.y, r: 70, c: '255,200,120' });
    }
    lights.push({ x: v.x - cam.x, y: 90 - cam.y, r: 260, c: '255,90,30' });
    for (const l of lights) {
      const g = ctx.createRadialGradient(l.x, l.y, 8, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(${l.c},0.5)`);
      g.addColorStop(1, `rgba(${l.c},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawNode(ctx, n) {
  const info = NODE_INFO[n.kind];
  const bob = Math.sin(n.wobble + performance.now() / 900) * 1.5;
  ctx.save();
  ctx.translate(n.x, n.y + bob * 0.3);
  if (n.amount <= 0) {
    ctx.fillStyle = 'rgba(60,50,45,0.8)';
    if (n.kind === 'tree') { ctx.fillRect(-3, -18, 6, 18); }
    else { ctx.beginPath(); ctx.arc(0, -4, 10, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    return;
  }
  if (n.kind === 'tree') {
    ctx.fillStyle = '#5d3a24';
    ctx.fillRect(-4, -20, 8, 22);
    ctx.fillStyle = '#4e7a3a';
    ctx.beginPath(); ctx.arc(-10, -26, 14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, -28, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -38, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7b2f';
    ctx.beginPath(); ctx.arc(-8, -30, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(9, -32, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (n.kind === 'rock') {
    ctx.fillStyle = '#8d8d94';
    ctx.beginPath();
    ctx.moveTo(-16, 2); ctx.lineTo(-10, -18); ctx.lineTo(4, -22); ctx.lineTo(16, -6); ctx.lineTo(12, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5b5bc';
    ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(4, -22); ctx.lineTo(8, -12); ctx.lineTo(-4, -10); ctx.closePath(); ctx.fill();
  } else if (n.kind === 'berry') {
    ctx.fillStyle = '#3f6b2f';
    ctx.beginPath(); ctx.arc(-8, -8, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(9, -10, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -16, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e75480';
    for (const [bx, by] of [[-10, -12], [8, -14], [0, -20], [-2, -8], [11, -7]]) {
      ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.kind === 'obsidian') {
    ctx.fillStyle = '#2c2140';
    for (const [ox, oy, h] of [[-12, 0, 26], [0, 0, 34], [12, 0, 22]]) {
      ctx.beginPath(); ctx.moveTo(ox - 6, 0); ctx.lineTo(ox, -h); ctx.lineTo(ox + 6, 0); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#7b5fc7';
    ctx.beginPath(); ctx.moveTo(-2, -30); ctx.lineTo(0, -34); ctx.lineTo(2, -30); ctx.closePath(); ctx.fill();
  } else if (n.kind === 'sulfur') {
    ctx.fillStyle = '#c9b458';
    ctx.beginPath(); ctx.ellipse(0, -4, 18, 9, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e0c53a';
    ctx.beginPath(); ctx.arc(-6, -10, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -12, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,220,200,0.5)';
    ctx.beginPath(); ctx.arc(2, -22 - bob, 5, 0, Math.PI * 2); ctx.fill();
  } else if (n.kind === 'ember') {
    const glow = 0.6 + 0.4 * Math.sin(performance.now() / 300 + n.wobble);
    ctx.fillStyle = `rgba(255,123,47,${0.25 + glow * 0.3})`;
    ctx.beginPath(); ctx.arc(0, -14, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7b2f';
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(10, -12); ctx.lineTo(0, -2); ctx.lineTo(-10, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(5, -12); ctx.lineTo(0, -8); ctx.lineTo(-5, -12); ctx.closePath(); ctx.fill();
  }
  // Remaining stock pips.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(-12, 4, 24, 4);
  ctx.fillStyle = info.color;
  ctx.fillRect(-12, 4, 24 * (n.amount / n.maxAmount), 4);
  ctx.restore();
}

function drawStructure(ctx, s, state) {
  ctx.save();
  ctx.translate(s.x, s.y);
  const hurt = s.hp < s.maxHp * 0.5;
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#7a7a7a';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 16, Math.sin(a) * 5 - 2, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, -4); ctx.moveTo(12, 0); ctx.lineTo(-12, -4); ctx.stroke();
    if (s.lit) {
      const fl = 0.7 + 0.3 * Math.sin(performance.now() / 120 + s.x);
      ctx.fillStyle = `rgba(255,${120 + Math.floor(fl * 60)},30,0.9)`;
      ctx.beginPath();
      ctx.moveTo(0, -34 * fl); ctx.quadraticCurveTo(10, -14, 6, -2); ctx.quadraticCurveTo(0, 4, -6, -2); ctx.quadraticCurveTo(-10, -14, 0, -34 * fl);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, -8, 5 * fl, 0, Math.PI * 2); ctx.fill();
    }
  } else if (s.kind === 'wall') {
    ctx.fillStyle = hurt ? '#8a6a45' : '#6b4a2f';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(i * 9 - 4, -34, 8, 36);
      ctx.beginPath(); ctx.moveTo(i * 9 - 4, -34); ctx.lineTo(i * 9, -40); ctx.lineTo(i * 9 + 4, -34); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#4e3421';
    ctx.fillRect(-24, -20, 48, 4);
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = '#a8763e';
    ctx.beginPath(); ctx.moveTo(-26, 2); ctx.lineTo(0, -36); ctx.lineTo(26, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7d5a30';
    ctx.beginPath(); ctx.moveTo(-26, 2); ctx.lineTo(0, -36); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b1c10';
    ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(0, -16); ctx.lineTo(8, 2); ctx.closePath(); ctx.fill();
  } else if (s.kind === 'beacon') {
    ctx.fillStyle = '#8d8d94';
    ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(-12, -44); ctx.lineTo(12, -44); ctx.lineTo(18, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e6e75';
    ctx.fillRect(-14, -30, 28, 5);
    ctx.fillStyle = '#4a4a52';
    ctx.fillRect(-16, -50, 32, 8);
    if (s.lit) {
      const fl = 0.7 + 0.3 * Math.sin(performance.now() / 130);
      ctx.fillStyle = `rgba(255,140,40,${0.5 + fl * 0.4})`;
      ctx.beginPath(); ctx.arc(0, -58, 26 * fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, -56, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BEACON LIT', 0, -78);
    } else {
      ctx.fillStyle = '#c9c9c9';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BEACON — press F nearby', 0, -60);
    }
  }
  // Health bar when damaged.
  if (s.hp < s.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-20, 8, 40, 5);
    ctx.fillStyle = s.hp > s.maxHp * 0.5 ? '#7fb069' : '#e4572e';
    ctx.fillRect(-20, 8, 40 * (s.hp / s.maxHp), 5);
  }
  ctx.restore();
}

function drawRaider(ctx, e) {
  const def = RAIDER_TYPES[e.kind];
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.flash > 0) ctx.globalAlpha = 0.6;
  if (e.kind === 'wolf') {
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.ellipse(0, -8, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(18, -14, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(15, -28); ctx.lineTo(19, -20); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(20, -20); ctx.lineTo(23, -28); ctx.lineTo(26, -19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a3540';
    ctx.beginPath(); ctx.moveTo(-18, -10); ctx.lineTo(-26, -4); ctx.lineTo(-16, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(20, -16, 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 4;
    const run = Math.sin(performance.now() / 90 + e.wobble) * 5;
    ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(-12, 6 + run); ctx.moveTo(8, -2); ctx.lineTo(10, 6 - run); ctx.stroke();
  } else if (e.kind === 'bat') {
    const flap = Math.sin(performance.now() / 80 + e.wobble) * 0.7;
    ctx.fillStyle = '#5a2a1a';
    ctx.save(); ctx.rotate(-0.5 - flap * 0.4); ctx.beginPath(); ctx.ellipse(-16, -12, 16, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.rotate(0.5 + flap * 0.4); ctx.beginPath(); ctx.ellipse(16, -12, 16, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(0, -8, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(-3, -10, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -10, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a1a10';
    ctx.beginPath(); ctx.moveTo(-5, -16); ctx.lineTo(-3, -22); ctx.lineTo(-1, -16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1, -16); ctx.lineTo(3, -22); ctx.lineTo(5, -16); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.ellipse(0, -10, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(-10, -30); ctx.lineTo(-4, -22); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -20); ctx.lineTo(10, -30); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(-4, -14, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(4, -14, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-6, 2); ctx.lineTo(-8, 8); ctx.moveTo(6, 2); ctx.lineTo(8, 8); ctx.stroke();
    const glow = 0.5 + 0.5 * Math.sin(performance.now() / 200 + e.wobble);
    ctx.fillStyle = `rgba(255,123,47,${glow})`;
    ctx.beginPath(); ctx.arc(10, -4, 4, 0, Math.PI * 2); ctx.fill();
  }
  // HP bar.
  if (e.hp < e.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(-16, -34, 32, 4);
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(-16, -34, 32 * (e.hp / e.maxHp), 4);
  }
  ctx.restore();
}

function drawPlayer(ctx, state) {
  const p = state.player;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 40);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 2, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  const bob = p.moving ? Math.sin(p.steps / 18) * 2 : Math.sin(performance.now() / 600) * 1;
  // Cloak body.
  ctx.fillStyle = '#2e5d4b';
  ctx.beginPath();
  ctx.moveTo(-11, 2);
  ctx.quadraticCurveTo(-13, -16, 0, -18 + bob);
  ctx.quadraticCurveTo(13, -16, 11, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-11, -4, 22, 2);
  // Hooded head.
  ctx.fillStyle = '#24473a';
  ctx.beginPath(); ctx.arc(0, -24 + bob, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(p.facing * 3, -24 + bob, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath(); ctx.arc(p.facing * 5, -25 + bob, 1.5, 0, Math.PI * 2); ctx.fill();
  // Torch in hand when crafted.
  if (p.gear.torch) {
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.facing * 10, -10); ctx.lineTo(p.facing * 16, -22); ctx.stroke();
    ctx.fillStyle = `rgba(255,${150 + Math.floor(Math.sin(performance.now() / 150) * 40)},40,0.9)`;
    ctx.beginPath(); ctx.arc(p.facing * 16, -26, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Weapon swing arc.
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,230,160,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -12, 30, p.facing > 0 ? -1.2 : Math.PI - 1.2, p.facing > 0 ? 0.6 : Math.PI + 0.6);
    ctx.stroke();
  }
  ctx.restore();
  // Gather progress ring above the node.
  if (p.gatherTarget && p.gatherProgress > 0) {
    const n = p.gatherTarget;
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(n.x, n.y - 44, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(n.x, n.y - 44, 12, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}
