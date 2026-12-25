// render.js — canvas drawing for Fold the Continent 《折叠大陆》.
// The whole sheet fills the frame (it IS the open world); HUD is a slim
// top strip, a small task card and a minimap — under 15% of the frame.
// Landmarks are drawn far larger than their tiles so a screenshot reads
// at thumbnail size: lighthouse, snowpeak, port, temple, forest, volcano.

import { WORLD_W, WORLD_H, TASKS, currentTask, targetPlace, sheetBounds, distance, grade, seasonOf, placeById } from './sim.js';
import { frontKind, frontStrengthAt, isEscorting } from './caravan.js';

export const VIEW_W = 1280, VIEW_H = 720;

const TERRAIN_COLORS = {
  grass: ['#7ec850', '#74bd47'], meadow: ['#a8e063', '#9bd657'],
  forest: ['#3e8e4f', '#357a43'], clearing: ['#b5dd7a', '#a9d16e'],
  mountain: ['#9a8f85', '#8a7f74'], valley: ['#c9e29a', '#bcd68c'],
  river: ['#3fa7d6', '#3598c4'], bridge: ['#e8d8a8', '#dcc98f'],
  desert: ['#f2d492', '#eac87f'], oasis: ['#7fd1b9', '#6fc4aa'],
  snow: ['#f4f8fb', '#e6eef5'], pinewood: ['#dfe9e2', '#cfded4'],
  lava: ['#e4572e', '#d14a24'], basalt: ['#5a4a52', '#4d3f46'],
  town: ['#e9c46a', '#dfb95c'], road: ['#d9c9a3', '#cdbb92'],
  coast: ['#f6e3b4', '#eed9a4'],
};

let cam = { x: 0, y: 0, s: 24 };
export function camera() { return cam; }
export function screenToWorld(px, py) {
  return { x: (px - cam.x) / cam.s, y: (py - cam.y) / cam.s };
}

function fitCamera(state) {
  const b = sheetBounds(state);
  const s = Math.min((VIEW_W - 8) / b.w, (VIEW_H - 60) / b.h);
  cam = {
    s,
    x: (VIEW_W - b.w * s) / 2 - b.minX * s,
    y: 56 + (VIEW_H - 60 - b.h * s) / 2 - b.minY * s,
  };
  return b;
}
const X = (wx) => cam.x + wx * cam.s;
const Y = (wy) => cam.y + wy * cam.s;

function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function drawTile(ctx, t, lift = 0, flip = 1) {
  const s = cam.s;
  const px = X(t.x), py = Y(t.y) - lift;
  const colors = TERRAIN_COLORS[t.terrain] || TERRAIN_COLORS.grass;
  ctx.fillStyle = colors[(t.ox + t.oy) % 2];
  ctx.fillRect(px, py, s + 0.6, s + 0.6);
  const r = tileHash(t.ox, t.oy);
  ctx.save();
  ctx.translate(px + s / 2, py + s / 2);
  ctx.scale(flip, 1);
  ctx.translate(-s / 2, -s / 2);
  if (t.terrain === 'forest' || t.terrain === 'pinewood') {
    ctx.fillStyle = t.terrain === 'forest' ? '#256b38' : '#2f6b4f';
    for (let i = 0; i < 3; i++) {
      const tx = s * (0.22 + 0.28 * i), ty = s * (0.3 + ((r * 7 + i * 0.37) % 0.45));
      ctx.beginPath();
      ctx.moveTo(tx, ty - s * 0.3); ctx.lineTo(tx - s * 0.17, ty + s * 0.16); ctx.lineTo(tx + s * 0.17, ty + s * 0.16);
      ctx.closePath(); ctx.fill();
    }
  } else if (t.terrain === 'mountain') {
    ctx.fillStyle = '#6f6359';
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.06, s * 0.92); ctx.lineTo(s * 0.94, s * 0.92);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.08); ctx.lineTo(s * 0.36, s * 0.36); ctx.lineTo(s * 0.64, s * 0.36);
    ctx.closePath(); ctx.fill();
  } else if (t.terrain === 'river') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s * 0.15, s * (0.3 + r * 0.4));
    ctx.quadraticCurveTo(s * 0.5, s * (0.15 + r * 0.4), s * 0.85, s * (0.35 + r * 0.4));
    ctx.stroke();
  } else if (t.terrain === 'bridge') {
    ctx.fillStyle = '#b08954';
    for (let i = 0; i < 4; i++) ctx.fillRect(s * 0.06, s * (0.14 + i * 0.22), s * 0.88, s * 0.1);
  } else if (t.terrain === 'desert') {
    ctx.strokeStyle = 'rgba(190,140,60,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s * 0.5, s * 0.95, s * 0.42, Math.PI, 2 * Math.PI); ctx.stroke();
  } else if (t.terrain === 'lava') {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(s * (0.3 + r * 0.4), s * (0.3 + r * 0.3), s * 0.13, 0, 7); ctx.fill();
  } else if (t.terrain === 'meadow' || t.terrain === 'oasis') {
    ctx.fillStyle = t.terrain === 'meadow' ? '#ff8fab' : '#2a9d8f';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(s * ((r * 13 + i * 0.27) % 0.85 + 0.08), s * ((r * 7 + i * 0.31) % 0.8 + 0.1), 2.2, 0, 7);
      ctx.fill();
    }
  } else if (t.terrain === 'town') {
    ctx.fillStyle = '#c96f4a';
    ctx.fillRect(s * 0.18, s * 0.42, s * 0.3, s * 0.34);
    ctx.fillStyle = '#8d4a2f';
    ctx.beginPath();
    ctx.moveTo(s * 0.12, s * 0.44); ctx.lineTo(s * 0.33, s * 0.2); ctx.lineTo(s * 0.54, s * 0.44);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (t.folds % 2 === 1) { // folded paper edge
    ctx.strokeStyle = 'rgba(255,251,235,0.85)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 0.8, py + 0.8, s - 1.6, s - 1.6);
  }
}

// --- Landmarks: deliberately oversized, readable at thumbnail size. ---
function drawLandmark(ctx, p, tNow, inverted) {
  const px = X(p.x), py = Y(p.y);
  const u = cam.s; // one tile
  ctx.save();
  ctx.translate(px, py);
  if (inverted) ctx.scale(1, -1);
  // ground shadow / plaza
  ctx.fillStyle = 'rgba(60,40,20,0.18)';
  ctx.beginPath(); ctx.ellipse(0, u * 0.55, u * 1.15, u * 0.34, 0, 0, 7); ctx.fill();
  if (p.kind === 'lighthouse') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e6' : '#e63946';
      const w = u * (0.62 - i * 0.09);
      ctx.fillRect(-w / 2, -u * (0.5 + i * 0.62), w, u * 0.62);
    }
    ctx.fillStyle = '#22303c'; ctx.fillRect(-u * 0.34, -u * 3.25, u * 0.68, u * 0.3);
    const glow = 0.55 + 0.35 * Math.sin(tNow * 2.4);
    ctx.fillStyle = `rgba(255,214,64,${glow})`;
    ctx.beginPath(); ctx.arc(0, -u * 3.1, u * 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = `rgba(255,214,64,${glow * 0.28})`;
    ctx.beginPath();
    ctx.moveTo(0, -u * 3.1); ctx.lineTo(u * 3.4, -u * 3.9); ctx.lineTo(u * 3.4, -u * 2.3);
    ctx.closePath(); ctx.fill();
  } else if (p.kind === 'snowpeak') {
    ctx.fillStyle = '#7d8ca3';
    ctx.beginPath(); ctx.moveTo(0, -u * 3.4); ctx.lineTo(-u * 1.7, u * 0.6); ctx.lineTo(u * 1.7, u * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -u * 3.4); ctx.lineTo(-u * 0.62, -u * 1.95); ctx.lineTo(-u * 0.2, -u * 2.2);
    ctx.lineTo(u * 0.18, -u * 1.9); ctx.lineTo(u * 0.62, -u * 1.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c96f4a'; ctx.fillRect(-u * 0.5, u * 0.05, u * 0.42, u * 0.42);
    ctx.fillStyle = '#8d4a2f';
    ctx.beginPath(); ctx.moveTo(-u * 0.58, u * 0.07); ctx.lineTo(-u * 0.29, -u * 0.28); ctx.lineTo(0, u * 0.07); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'port') {
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(-u * 1.5, u * 0.25, u * 3, u * 0.28);
    // ship
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath(); ctx.moveTo(-u * 1.25, u * 0.2); ctx.lineTo(u * 1.05, u * 0.2); ctx.lineTo(u * 0.75, u * 0.72); ctx.lineTo(-u * 0.9, u * 0.72); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-u * 0.1, u * 0.2); ctx.lineTo(-u * 0.1, -u * 2.1); ctx.stroke();
    ctx.fillStyle = '#fff8e7';
    ctx.beginPath(); ctx.moveTo(-u * 0.02, -u * 2.05); ctx.lineTo(u * 1.15, -u * 0.7); ctx.lineTo(-u * 0.02, -u * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(-u * 0.1, -u * 2.1); ctx.lineTo(u * 0.55, -u * 1.92); ctx.lineTo(-u * 0.1, -u * 1.74); ctx.closePath(); ctx.fill();
    for (const cx of [-1.35, 1.25]) {
      ctx.fillStyle = '#e9c46a'; ctx.fillRect(u * cx - u * 0.22, -u * 0.25, u * 0.44, u * 0.44);
      ctx.strokeStyle = '#b08954'; ctx.lineWidth = 2; ctx.strokeRect(u * cx - u * 0.22, -u * 0.25, u * 0.44, u * 0.44);
    }
  } else if (p.kind === 'temple') {
    const tiers = [[1.75, 0.55], [1.3, -0.35], [0.88, -1.25], [0.48, -2.1]];
    for (const [w, yy] of tiers) {
      ctx.fillStyle = '#e0aa6e'; ctx.fillRect(-u * w, u * yy - u * 0.45, u * w * 2, u * 0.9);
      ctx.fillStyle = '#c98d4e'; ctx.fillRect(-u * w, u * yy - u * 0.45, u * w * 2, u * 0.16);
    }
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(0, -u * 2.95, u * 0.42, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f4a259'; ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + tNow * 0.15;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * u * 0.52, -u * 2.95 + Math.sin(a) * u * 0.52);
      ctx.lineTo(Math.cos(a) * u * 0.72, -u * 2.95 + Math.sin(a) * u * 0.72);
      ctx.stroke();
    }
    ctx.fillStyle = '#5a3d2b'; ctx.fillRect(-u * 0.26, -u * 0.1, u * 0.52, u * 0.75);
  } else if (p.kind === 'forest') {
    for (const [tx, th] of [[-1.15, 2.1], [0, 3.1], [1.15, 2.4]]) {
      ctx.fillStyle = '#6d4c41'; ctx.fillRect(u * tx - 4, -u * 0.2, 8, u * 0.75);
      ctx.fillStyle = '#1f6b3a';
      ctx.beginPath(); ctx.arc(u * tx, -u * th * 0.62, u * th * 0.42, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a8a4c';
      ctx.beginPath(); ctx.arc(u * tx - u * 0.3, -u * th * 0.8, u * th * 0.3, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(u * Math.sin(tNow * 1.7 + i * 2.2) * 1.1, -u * (0.7 + (i % 3) * 0.55) + Math.cos(tNow * 2.3 + i) * 4, 3.2, 0, 7);
      ctx.fill();
    }
  } else if (p.kind === 'volcano') {
    ctx.fillStyle = '#6b4a4a';
    ctx.beginPath(); ctx.moveTo(-u * 0.55, -u * 2.5); ctx.lineTo(u * 0.55, -u * 2.5);
    ctx.lineTo(u * 1.85, u * 0.6); ctx.lineTo(-u * 1.85, u * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.ellipse(0, -u * 2.5, u * 0.55, u * 0.2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.ellipse(0, -u * 2.52, u * 0.32, u * 0.11, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f4842c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(u * 0.2, -u * 2.4);
    ctx.quadraticCurveTo(u * 0.75, -u * 1.2, u * 0.55, u * 0.45); ctx.stroke();
    ctx.fillStyle = 'rgba(120,120,130,0.55)';
    for (let i = 0; i < 3; i++) {
      const ph = (tNow * 0.35 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(Math.sin(ph * 5 + i) * u * 0.4, -u * 2.8 - ph * u * 1.6, u * (0.28 + ph * 0.5), 0, 7);
      ctx.fill();
    }
  } else if (p.kind === 'capital') {
    const houses = [[-1.25, 1.5, '#e76f51'], [-0.45, 2.2, '#f4a259'], [0.4, 2.9, '#e9c46a'], [1.2, 1.7, '#2a9d8f']];
    for (const [hx, hh, col] of houses) {
      ctx.fillStyle = '#fff3e0'; ctx.fillRect(u * hx - u * 0.34, -u * hh + u * 0.55, u * 0.68, u * hh);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(u * hx - u * 0.46, -u * hh + u * 0.55); ctx.lineTo(u * hx, -u * hh - u * 0.05);
      ctx.lineTo(u * hx + u * 0.46, -u * hh + u * 0.55); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(u * hx - u * 0.16, -u * hh + u * 0.95, u * 0.13, u * 0.18);
      ctx.fillRect(u * hx + u * 0.05, -u * hh + u * 1.35, u * 0.13, u * 0.18);
    }
    // crease flag
    ctx.strokeStyle = '#5a3d2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(u * 0.4, -u * 2.95); ctx.lineTo(u * 0.4, -u * 3.75); ctx.stroke();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(u * 0.4, -u * 3.75); ctx.lineTo(u * 1.15, -u * 3.55); ctx.lineTo(u * 0.4, -u * 3.32); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'falls') {
    ctx.fillStyle = '#8a9a8b';
    ctx.beginPath(); ctx.moveTo(-u * 1.5, u * 0.6); ctx.lineTo(-u * 1.1, -u * 2.3); ctx.lineTo(u * 1.1, -u * 2.3); ctx.lineTo(u * 1.5, u * 0.6); ctx.closePath(); ctx.fill();
    const grad = ctx.createLinearGradient(0, -u * 2.3, 0, u * 0.6);
    grad.addColorStop(0, '#bfe9ff'); grad.addColorStop(1, '#3fa7d6');
    ctx.fillStyle = grad; ctx.fillRect(-u * 0.5, -u * 2.3, u * 1.0, u * 2.9);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const off = ((tNow * 60 + i * 40) % 90) / 90;
      ctx.beginPath();
      ctx.moveTo(u * (-0.32 + i * 0.32), -u * 2.3 + off * u * 2.5);
      ctx.lineTo(u * (-0.32 + i * 0.32), -u * 1.95 + off * u * 2.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(0, u * 0.62, u * 0.95, u * 0.24, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
  // Name plate (never inverted — judges must read it)
  ctx.font = `700 ${Math.max(13, u * 0.52)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const label = `${p.name} ${p.zh}`;
  const w = ctx.measureText(label).width + 14;
  const ly = py + u * 0.78;
  ctx.fillStyle = 'rgba(24,32,28,0.72)';
  ctx.beginPath(); ctx.roundRect(px - w / 2, ly - 12, w, 22, 7); ctx.fill();
  ctx.fillStyle = '#fff8e7';
  ctx.fillText(label, px, ly + 4);
  if (p.town && p.favor > 0) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('♥'.repeat(Math.min(5, p.favor)), px, ly + 26);
  }
}

function drawTruck(ctx, state) {
  const v = state.vehicle, u = cam.s;
  const px = X(v.x), py = Y(v.y);
  ctx.save(); ctx.translate(px, py); ctx.scale(v.dir, 1);
  ctx.fillStyle = 'rgba(60,40,20,0.25)';
  ctx.beginPath(); ctx.ellipse(0, u * 0.42, u * 0.95, u * 0.26, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e76f51'; ctx.beginPath(); ctx.roundRect(-u * 0.95, -u * 0.55, u * 1.15, u * 0.78, 6); ctx.fill();
  ctx.fillStyle = '#f4a259'; ctx.beginPath(); ctx.roundRect(u * 0.12, -u * 0.42, u * 0.72, u * 0.65, 6); ctx.fill();
  ctx.fillStyle = '#bfe9ff'; ctx.fillRect(u * 0.3, -u * 0.34, u * 0.34, u * 0.34);
  ctx.fillStyle = '#fff3e0'; ctx.fillRect(-u * 0.85, -u * 0.48, u * 0.9, u * 0.2); // paper cargo cover
  ctx.fillStyle = '#22303c';
  for (const wx of [-0.58, 0.5]) { ctx.beginPath(); ctx.arc(u * wx, u * 0.3, u * 0.24, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#e9ecef';
  for (const wx of [-0.58, 0.5]) { ctx.beginPath(); ctx.arc(u * wx, u * 0.3, u * 0.1, 0, 7); ctx.fill(); }
  ctx.restore();
}

function drawCourier(ctx, state, tNow) {
  if (state.mode === 'truck') return;
  const p = state.player, u = cam.s;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase * 3)) * u * 0.12 : Math.sin(tNow * 2) * 1.5;
  const px = X(p.x), py = Y(p.y) - bob;
  ctx.fillStyle = 'rgba(60,40,20,0.3)';
  ctx.beginPath(); ctx.ellipse(X(p.x), Y(p.y) + u * 0.5, u * 0.42, u * 0.16, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(px, py); ctx.scale(p.dir, 1);
  const swing = p.moving ? Math.sin(p.walkPhase * 3) * u * 0.22 : 0;
  ctx.strokeStyle = '#31456b'; ctx.lineWidth = u * 0.17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, u * 0.12); ctx.lineTo(swing, u * 0.52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, u * 0.12); ctx.lineTo(-swing, u * 0.52); ctx.stroke();
  ctx.fillStyle = '#2a9d8f'; ctx.beginPath(); ctx.roundRect(-u * 0.27, -u * 0.52, u * 0.54, u * 0.68, 8); ctx.fill();
  // parcel on the back when carrying
  if (state.carrying) {
    ctx.fillStyle = '#e9c46a'; ctx.fillRect(-u * 0.52, -u * 0.62, u * 0.4, u * 0.42);
    ctx.strokeStyle = '#b08954'; ctx.lineWidth = 2; ctx.strokeRect(-u * 0.52, -u * 0.62, u * 0.4, u * 0.42);
    ctx.beginPath(); ctx.moveTo(-u * 0.32, -u * 0.62); ctx.lineTo(-u * 0.32, -u * 0.2); ctx.stroke();
  }
  ctx.strokeStyle = '#e8b08a'; ctx.lineWidth = u * 0.14;
  ctx.beginPath(); ctx.moveTo(u * 0.2, -u * 0.38); ctx.lineTo(u * 0.42, -u * 0.05 + swing * 0.5); ctx.stroke();
  ctx.fillStyle = '#f2c094'; ctx.beginPath(); ctx.arc(u * 0.05, -u * 0.78, u * 0.3, 0, 7); ctx.fill();
  ctx.fillStyle = '#e63946'; // courier cap
  ctx.beginPath(); ctx.arc(u * 0.05, -u * 0.86, u * 0.32, Math.PI, 2 * Math.PI); ctx.fill();
  ctx.fillRect(u * 0.05, -u * 0.9, u * 0.48, u * 0.1);
  ctx.fillStyle = '#22303c'; ctx.beginPath(); ctx.arc(u * 0.2, -u * 0.76, 2.6, 0, 7); ctx.fill();
  ctx.restore();
}

// The weather front: a soft north-south band of tinted air sliding
// across the paper, strongest at its heart. Folding inside it is
// priced by what it carries, so the band must be readable at a glance.
function drawWeatherFront(ctx, state, bounds) {
  if (!state.trade) return;
  const front = state.trade.front;
  const kind = frontKind(front);
  const half = front.width / 2;
  const x0 = Math.max(bounds.minX, front.x - half);
  const x1 = Math.min(bounds.maxX, front.x + half);
  if (x1 <= x0) return;
  const grad = ctx.createLinearGradient(X(x0), 0, X(x1), 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, kind.tint);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(X(x0), Y(bounds.minY), (x1 - x0) * cam.s, bounds.h * cam.s);
  ctx.strokeStyle = 'rgba(255,248,231,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.moveTo(X(front.x), Y(bounds.minY));
  ctx.lineTo(X(front.x), Y(bounds.maxY));
  ctx.stroke();
  ctx.setLineDash([]);
  if (front.x > bounds.minX && front.x < bounds.maxX) {
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = kind.name;
    const w = ctx.measureText(label).width + 16;
    const ly = Y(bounds.minY) + 16;
    ctx.fillStyle = 'rgba(24,32,28,0.66)';
    ctx.beginPath(); ctx.roundRect(X(front.x) - w / 2, ly - 12, w, 20, 7); ctx.fill();
    ctx.fillStyle = '#fff8e7';
    ctx.fillText(label, X(front.x), ly + 3);
  }
}

// One paper camel with cargo sacks; a gold ring marks an escorted
// caravan, and perishable cargo gets a shrinking freshness tick.
function drawCaravan(ctx, state, caravan, tNow) {
  const u = cam.s;
  const dest = placeById(state, caravan.to);
  const dir = dest && dest.x < caravan.x ? -1 : 1;
  const bob = Math.abs(Math.sin(tNow * 5 + caravan.id * 1.7)) * u * 0.06;
  const px = X(caravan.x);
  const py = Y(caravan.y) - bob;
  ctx.fillStyle = 'rgba(60,40,20,0.25)';
  ctx.beginPath(); ctx.ellipse(px, Y(caravan.y) + u * 0.42, u * 0.72, u * 0.2, 0, 0, 7); ctx.fill();
  if (isEscorting(caravan, state.player)) {
    ctx.strokeStyle = 'rgba(255,210,63,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px, Y(caravan.y) + u * 0.42, u * 0.95, u * 0.34, 0, 0, 7); ctx.stroke();
  }
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(dir, 1);
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = u * 0.13;
  ctx.lineCap = 'round';
  const stride = Math.sin(tNow * 5 + caravan.id * 1.7) * u * 0.16;
  ctx.beginPath(); ctx.moveTo(-u * 0.42, u * 0.1); ctx.lineTo(-u * 0.42 + stride, u * 0.48); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(u * 0.4, u * 0.1); ctx.lineTo(u * 0.4 - stride, u * 0.48); ctx.stroke();
  ctx.fillStyle = '#c98d5e';
  ctx.beginPath(); ctx.roundRect(-u * 0.62, -u * 0.34, u * 1.2, u * 0.52, u * 0.24); ctx.fill();
  ctx.beginPath(); ctx.arc(-u * 0.18, -u * 0.42, u * 0.24, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(u * 0.28, -u * 0.42, u * 0.24, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c98d5e';
  ctx.lineWidth = u * 0.2;
  ctx.beginPath(); ctx.moveTo(u * 0.52, -u * 0.24); ctx.quadraticCurveTo(u * 0.82, -u * 0.62, u * 0.92, -u * 0.78); ctx.stroke();
  ctx.fillStyle = '#c98d5e';
  ctx.beginPath(); ctx.ellipse(u * 1.02, -u * 0.8, u * 0.24, u * 0.15, 0.3, 0, 7); ctx.fill();
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.arc(u * 1.06, -u * 0.84, 2.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.fillRect(-u * 0.42, -u * 0.72, u * 0.78, u * 0.2);
  ctx.fillStyle = '#e9c46a';
  ctx.fillRect(-u * 0.34, -u * 0.98, u * 0.3, u * 0.3);
  ctx.fillRect(u * 0.04, -u * 0.98, u * 0.3, u * 0.3);
  ctx.strokeStyle = '#b08954';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-u * 0.34, -u * 0.98, u * 0.3, u * 0.3);
  ctx.strokeRect(u * 0.04, -u * 0.98, u * 0.3, u * 0.3);
  ctx.restore();
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = `驼队 ${caravan.zh} → ${dest ? dest.zh : ''}`;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(24,32,28,0.66)';
  ctx.beginPath(); ctx.roundRect(px - w / 2, py - u * 1.52, w, 17, 6); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(label, px, py - u * 1.52 + 12.5);
}

function drawCaravans(ctx, state, tNow) {
  if (!state.trade) return;
  for (const caravan of state.trade.caravans) drawCaravan(ctx, state, caravan, tNow);
}

// Discovery log overlay (L): the little milestones the road remembers.
function drawDiscoveryLog(ctx, state) {
  const entries = state.trade ? state.trade.log.slice(-8) : [];
  const w = 640;
  const h = 96 + Math.max(1, entries.length) * 26;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(16,22,20,0.92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#f4a259'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4a259'; ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('发现日志 DISCOVERY LOG', VIEW_W / 2, y + 42);
  ctx.font = '600 14.5px system-ui, sans-serif'; ctx.fillStyle = '#eef6f0';
  if (!entries.length) ctx.fillText('Nothing yet — the road is still teaching you.', VIEW_W / 2, y + 84);
  entries.forEach((entry, i) => ctx.fillText(`· ${entry.text}`, VIEW_W / 2, y + 84 + i * 26));
  ctx.fillStyle = '#cfe8d8'; ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('L / Esc — close', VIEW_W / 2, y + h - 16);
}

function drawRoute(ctx, state, tNow) {
  const target = targetPlace(state);
  const pts = [{ x: state.player.x, y: state.player.y }, ...state.route, { x: target.x, y: target.y }];
  ctx.save();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.setLineDash([12, 10]); ctx.lineDashOffset = -tNow * 46;
  ctx.shadowColor = 'rgba(90,60,0,0.55)'; ctx.shadowBlur = 4;
  ctx.beginPath();
  pts.forEach((pt, i) => i === 0 ? ctx.moveTo(X(pt.x), Y(pt.y)) : ctx.lineTo(X(pt.x), Y(pt.y)));
  ctx.stroke();
  ctx.setLineDash([]); ctx.shadowBlur = 0;
  for (const w of state.route) {
    ctx.fillStyle = '#fff8e7'; ctx.strokeStyle = '#b08954'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(w.x), Y(w.y), 6, 0, 7); ctx.fill(); ctx.stroke();
  }
  // target beacon
  const pulse = 1 + 0.18 * Math.sin(tNow * 4);
  ctx.strokeStyle = '#e63946'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(X(target.x), Y(target.y) + cam.s * 0.55, cam.s * 1.25 * pulse, cam.s * 0.42 * pulse, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = '#e63946';
  const by = Y(target.y) - cam.s * 3.9 + Math.sin(tNow * 3) * 6;
  ctx.beginPath();
  ctx.moveTo(X(target.x), by + 26); ctx.lineTo(X(target.x) - 13, by); ctx.lineTo(X(target.x) + 13, by);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(24,32,28,0.75)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 6); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, frac)), 13, 5); ctx.fill();
  ctx.fillStyle = '#fff8e7'; ctx.font = '700 11.5px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 13);
}

function drawHud(ctx, state, ui) {
  const task = currentTask(state);
  const target = targetPlace(state);
  // slim top strip
  ctx.fillStyle = 'rgba(20,28,24,0.88)'; ctx.fillRect(0, 0, VIEW_W, 52);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('FOLD THE CONTINENT 《折叠大陆》', 16, 24);
  ctx.fillStyle = '#cfe8d8'; ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText("You don't walk the map. You fold it.", 16, 43);
  const dist = distance(state.player, target).toFixed(0);
  ctx.fillStyle = '#fff8e7'; ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(`Order ${state.taskIndex + 1}/${TASKS.length} · ${state.carrying ? 'Deliver' : 'Pick up'} → ${target.name} ${target.zh} · ${dist} tiles`, 400, 25);
  ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`Folds 折叠 ${state.foldsUsed}/${task.limit} (par ${task.par})    ★ ${state.stars}    Coins ${state.coins}    ${seasonOf(state).name}`, 400, 44);
  bar(ctx, VIEW_W - 356, 8, 164, state.foldPower / state.maxFoldPower, '#b388ff', `折纸力 FOLD ${Math.round(state.foldPower)}`);
  bar(ctx, VIEW_W - 182, 8, 164, state.fuel / state.maxFuel, '#f4842c', `燃料 FUEL ${Math.round(state.fuel)}`);
  // task card bottom-left: two large lines only — cargo, then the
  // live message. Controls live on the title screen, not over the map.
  ctx.fillStyle = 'rgba(20,28,24,0.82)';
  ctx.beginPath(); ctx.roundRect(14, VIEW_H - 76, 624, 62, 12); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`📦 ${task.cargo} ${task.zh} · reward ${task.reward}+${state.sideQuest ? `   📌 ${state.sideQuest.cargo} → ${placeById(state, state.sideQuest.to).name} (${state.sideQuest.reward})` : ''}`, 28, VIEW_H - 48);
  ctx.fillStyle = '#e8f2ea'; ctx.font = '700 14.5px system-ui, sans-serif';
  const frontHere = state.trade ? frontStrengthAt(state.trade.front, state.player.x) : 0;
  ctx.fillText(ui.foldMode
    ? 'FOLD MODE: click a side of the red crease to fold it over · F/Esc exit'
    : state.messageT > 0 ? state.message
    : frontHere > 0.5 ? '🐫 You are inside the weather front — creases cost more here.'
    : 'F fold mode · E truck · R unfold · T rest in town · B quest board', 28, VIEW_H - 24);
  drawMinimap(ctx, state);
  if (ui.foldMode && ui.hover) drawCreasePreview(ctx, state, ui);
}

function drawMinimap(ctx, state) {
  const w = 132, h = 94, x0 = VIEW_W - w - 14, y0 = VIEW_H - h - 14;
  const b = sheetBounds(state);
  ctx.fillStyle = 'rgba(20,28,24,0.85)';
  ctx.beginPath(); ctx.roundRect(x0 - 6, y0 - 22, w + 12, h + 30, 12); ctx.fill();
  ctx.fillStyle = '#cfe8d8'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('MAP 地图 (folded shape)', x0, y0 - 8);
  const sx = w / b.w, sy = h / b.h, s = Math.min(sx, sy);
  for (const t of state.tiles) {
    ctx.fillStyle = (TERRAIN_COLORS[t.terrain] || TERRAIN_COLORS.grass)[0];
    ctx.fillRect(x0 + (t.x - b.minX) * s, y0 + (t.y - b.minY) * s, Math.max(1.4, s), Math.max(1.4, s));
  }
  const target = targetPlace(state);
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.arc(x0 + (target.x - b.minX) * s, y0 + (target.y - b.minY) * s, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#22303c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x0 + (state.player.x - b.minX) * s, y0 + (state.player.y - b.minY) * s, 4.5, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  for (const p of state.places) {
    ctx.beginPath(); ctx.arc(x0 + (p.x - b.minX) * s, y0 + (p.y - b.minY) * s, 2.4, 0, 7); ctx.fill();
  }
}

export function creaseFromHover(state, hover) {
  // Nearest crease to the mouse: vertical or horizontal, whichever the
  // mouse is closer to a whole-tile boundary on; side = mouse's side.
  const dv = Math.abs(hover.x - Math.round(hover.x));
  const dh = Math.abs(hover.y - Math.round(hover.y));
  if (dv <= dh) {
    const line = Math.round(hover.x);
    return { axis: 'v', line, side: hover.x >= line ? 'high' : 'low' };
  }
  const line = Math.round(hover.y);
  return { axis: 'h', line, side: hover.y >= line ? 'high' : 'low' };
}

function drawCreasePreview(ctx, state, ui) {
  const c = creaseFromHover(state, ui.hover);
  const b = sheetBounds(state);
  ctx.save();
  ctx.strokeStyle = '#e63946'; ctx.lineWidth = 4; ctx.setLineDash([14, 9]);
  ctx.beginPath();
  if (c.axis === 'v') { ctx.moveTo(X(c.line), Y(b.minY)); ctx.lineTo(X(c.line), Y(b.maxY)); }
  else { ctx.moveTo(X(b.minX), Y(c.line)); ctx.lineTo(X(b.maxX), Y(c.line)); }
  ctx.stroke(); ctx.setLineDash([]);
  // ghost of where the target would land
  const target = targetPlace(state);
  const onSide = c.axis === 'v'
    ? (c.side === 'high' ? target.x >= c.line : target.x < c.line)
    : (c.side === 'high' ? target.y >= c.line : target.y < c.line);
  ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  if (onSide) {
    const gx = c.axis === 'v' ? 2 * c.line - target.x : target.x;
    const gy = c.axis === 'h' ? 2 * c.line - target.y : target.y;
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(X(gx), Y(gy), cam.s * 0.9, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(`${target.name} lands here → ${Math.hypot(gx - state.player.x, gy - state.player.y).toFixed(0)} tiles`, X(gx), Y(gy) - cam.s * 1.2);
  }
  ctx.fillStyle = 'rgba(20,28,24,0.85)';
  ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 300, 60, 600, 30, 9); ctx.fill();
  ctx.fillStyle = '#fff8e7';
  ctx.fillText('Click a side of the red crease to fold it over — terrain flips as it lands', VIEW_W / 2, 80);
  ctx.restore();
}

function overlayCard(ctx, title, lines, accent = '#ffd23f') {
  const w = 620, h = 92 + lines.length * 30;
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(16,22,20,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent; ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(title, VIEW_W / 2, y + 52);
  ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#eef6f0';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 92 + i * 30));
}

/**
 * ui: { foldMode, hover:{x,y}|null, foldAnim:{axis,line,side,t}|null, tNow }
 * foldAnim renders the folding side mid-flip (compressed toward the
 * crease, lifted, landmarks inverted) before the logic fold lands.
 */
export function draw(ctx, state, ui) {
  const tNow = ui.tNow;
  // desk under the paper
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#274156'); grad.addColorStop(1, '#16283a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  fitCamera(state);
  // paper shadow
  const b = sheetBounds(state);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(X(b.minX) + 10, Y(b.minY) + 14, b.w * cam.s, b.h * cam.s);

  const anim = ui.foldAnim;
  const isFoldingTile = (t) => anim && (anim.axis === 'v'
    ? (anim.side === 'high' ? t.x + 0.5 >= anim.line : t.x + 0.5 < anim.line)
    : (anim.side === 'high' ? t.y + 0.5 >= anim.line : t.y + 0.5 < anim.line));
  const sorted = [...state.tiles].sort((a, c) => a.layer - c.layer || a.y - c.y);
  for (const t of sorted) if (!isFoldingTile(t)) drawTile(ctx, t);
  // crease grid every 8 tiles — the paper remembers where it bends
  ctx.strokeStyle = 'rgba(255,248,231,0.35)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 7]);
  for (let gx = Math.ceil(b.minX / 8) * 8; gx < b.maxX; gx += 8) {
    ctx.beginPath(); ctx.moveTo(X(gx), Y(b.minY)); ctx.lineTo(X(gx), Y(b.maxY)); ctx.stroke();
  }
  for (let gy = Math.ceil(b.minY / 8) * 8; gy < b.maxY; gy += 8) {
    ctx.beginPath(); ctx.moveTo(X(b.minX), Y(gy)); ctx.lineTo(X(b.maxX), Y(gy)); ctx.stroke();
  }
  ctx.setLineDash([]);
  drawWeatherFront(ctx, state, b);

  if (anim) {
    // The flipping flap: compress toward the crease, lift high, paper
    // back — staged so the fold reads at thumbnail size: a tall lift,
    // a soft shadow on the sheet below, a bright lifted far edge and
    // two curved arrows tracing the flip over the crease.
    const k = Math.cos(Math.PI * Math.min(1, anim.t)); // 1 -> -1
    const lift = Math.sin(Math.PI * Math.min(1, anim.t)) * cam.s * 2.7;
    const flapTiles = sorted.filter(isFoldingTile);
    if (flapTiles.length) {
      const xs = flapTiles.map((t) => anim.axis === 'v' ? anim.line + (t.x + 0.5 - anim.line) * k : t.x + 0.5);
      const ys = flapTiles.map((t) => anim.axis === 'h' ? anim.line + (t.y + 0.5 - anim.line) * k : t.y + 0.5);
      const fx0 = Math.min(...xs) - 0.5, fx1 = Math.max(...xs) + 0.5;
      const fy0 = Math.min(...ys) - 0.5, fy1 = Math.max(...ys) + 0.5;
      // shadow the lifted flap throws on the sheet beneath it
      ctx.fillStyle = `rgba(20,30,20,${0.30 * Math.sin(Math.PI * Math.min(1, anim.t))})`;
      ctx.beginPath();
      ctx.roundRect(X(fx0) + cam.s * 0.5, Y(fy0) + cam.s * 0.9,
        (fx1 - fx0) * cam.s, (fy1 - fy0) * cam.s, 14);
      ctx.fill();
    }
    for (const t of flapTiles) {
      const cx = t.x + 0.5, cy = t.y + 0.5;
      const fx = anim.axis === 'v' ? anim.line + (cx - anim.line) * k : cx;
      const fy = anim.axis === 'h' ? anim.line + (cy - anim.line) * k : cy;
      const ghost = { ...t, x: fx - 0.5, y: fy - 0.5 };
      ctx.save();
      ctx.globalAlpha = 0.98;
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 16;
      drawTile(ctx, ghost, lift, anim.axis === 'v' && k < 0 ? -1 : 1);
      ctx.restore();
      if (anim.t > 0.12 && anim.t < 0.95) { // paper-back sheen, stronger
        ctx.fillStyle = `rgba(255,248,231,${0.42 * Math.sin(Math.PI * anim.t)})`;
        ctx.fillRect(X(ghost.x), Y(ghost.y) - lift, cam.s, cam.s);
      }
    }
    // bright lifted far edge of the flap
    if (flapTiles.length && anim.axis === 'v') {
      const far = anim.side === 'high'
        ? Math.max(...flapTiles.map((t) => anim.line + (t.x + 1 - anim.line) * k))
        : Math.min(...flapTiles.map((t) => anim.line + (t.x - anim.line) * k));
      ctx.strokeStyle = 'rgba(255,251,235,0.95)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(X(far), Y(b.minY) - lift); ctx.lineTo(X(far), Y(b.maxY) - lift); ctx.stroke();
    }
    // crease highlight with a glow pass
    for (const [w, style] of [[13, 'rgba(230,57,70,0.35)'], [6, '#e63946']]) {
      ctx.strokeStyle = style; ctx.lineWidth = w;
      ctx.beginPath();
      if (anim.axis === 'v') { ctx.moveTo(X(anim.line), Y(b.minY)); ctx.lineTo(X(anim.line), Y(b.maxY)); }
      else { ctx.moveTo(X(b.minX), Y(anim.line)); ctx.lineTo(X(b.maxX), Y(anim.line)); }
      ctx.stroke();
    }
    // curved arrows: the flap is rotating over the crease
    if (anim.axis === 'v' && anim.t > 0.08 && anim.t < 0.92) {
      const dir = anim.side === 'high' ? -1 : 1;
      for (const ay of [b.minY + 5.6, b.maxY - 3.2]) {
        const cxp = X(anim.line), cyp = Y(ay) - lift * 0.55, r = cam.s * 1.9;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cxp, cyp, r, dir > 0 ? Math.PI * 1.15 : -Math.PI * 0.15,
          dir > 0 ? Math.PI * 1.95 : Math.PI * 0.65, dir < 0);
        ctx.stroke();
        const ea = dir > 0 ? Math.PI * 1.95 : Math.PI * 0.65;
        const ex = cxp + Math.cos(ea) * r, ey = cyp + Math.sin(ea) * r;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(ex + dir * 16, ey + 4);
        ctx.lineTo(ex - dir * 8, ey - 13);
        ctx.lineTo(ex - dir * 4, ey + 15);
        ctx.closePath(); ctx.fill();
      }
      ctx.lineCap = 'butt';
    }
  }

  drawRoute(ctx, state, tNow);
  // side-quest beacon (blue) — the quest board's parcel destination
  if (state.sideQuest) {
    const dest = placeById(state, state.sideQuest.to);
    const pulse = 1 + 0.15 * Math.sin(tNow * 3.4 + 1);
    ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(X(dest.x), Y(dest.y) + cam.s * 0.55, cam.s * 1.05 * pulse, cam.s * 0.36 * pulse, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#4cc9f0'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('📌', X(dest.x), Y(dest.y) - cam.s * 3.55 + Math.sin(tNow * 3) * 5);
  }
  // landmarks back-to-front; ones on the flipping flap ride it, inverted
  const places = [...state.places].sort((a, c) => a.y - c.y);
  for (const p of places) {
    const onFlap = anim && (anim.axis === 'v'
      ? (anim.side === 'high' ? p.x >= anim.line : p.x < anim.line)
      : (anim.side === 'high' ? p.y >= anim.line : p.y < anim.line));
    if (onFlap) {
      const k = Math.cos(Math.PI * Math.min(1, anim.t));
      const lift = Math.sin(Math.PI * Math.min(1, anim.t)) * cam.s * 2.7;
      const fx = anim.axis === 'v' ? anim.line + (p.x - anim.line) * k : p.x;
      const fy = anim.axis === 'h' ? anim.line + (p.y - anim.line) * k : p.y;
      const saved = { x: p.x, y: p.y };
      p.x = fx; p.y = fy - lift / cam.s;
      drawLandmark(ctx, p, tNow, anim.t > 0.22);
      p.x = saved.x; p.y = saved.y;
    } else {
      drawLandmark(ctx, p, tNow, false);
    }
  }
  drawCaravans(ctx, state, tNow);
  drawTruck(ctx, state);
  drawCourier(ctx, state, tNow);
  // weather veil
  if (state.weather.id === 'rain' || state.weather.id === 'snow') {
    ctx.strokeStyle = state.weather.id === 'rain' ? 'rgba(180,220,255,0.5)' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 90; i++) {
      const rx = (i * 173 + tNow * (state.weather.id === 'rain' ? 420 : 60)) % VIEW_W;
      const ry = (i * 97 + tNow * (state.weather.id === 'rain' ? 620 : 130)) % VIEW_H;
      ctx.beginPath(); ctx.moveTo(rx, ry);
      ctx.lineTo(rx - (state.weather.id === 'rain' ? 5 : 0), ry + (state.weather.id === 'rain' ? 14 : 3));
      ctx.stroke();
    }
  }
  drawHud(ctx, state, ui);
  // season wash over the paper (spring green → winter blue)
  ctx.fillStyle = seasonOf(state).tint;
  ctx.fillRect(X(b.minX), Y(b.minY), b.w * cam.s, b.h * cam.s);
  // Crease Combo banner — compact, so the fold itself stays the
  // biggest thing on screen; the fuse bar rides underneath.
  if (state.combo >= 2 && state.phase === 'playing') {
    const pop = 1 + 0.04 * Math.sin(tNow * 9);
    ctx.save();
    ctx.translate(VIEW_W / 2, 84); ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(90,30,10,0.82)';
    ctx.beginPath(); ctx.roundRect(-168, -21, 336, 42, 12); ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-168, -21, 336, 42, 12); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`CREASE COMBO ×${state.combo} 连折!`, 0, 3);
    ctx.fillStyle = 'rgba(255,248,231,0.35)';
    ctx.fillRect(-150, 11, 300, 4);
    ctx.fillStyle = '#ff8fab';
    ctx.fillRect(-150, 11, 300 * Math.max(0, state.comboT / 14), 4);
    ctx.restore();
  }

  if (state.phase === 'title') {
    ctx.fillStyle = 'rgba(10,16,20,0.42)'; ctx.fillRect(0, 52, VIEW_W, VIEW_H - 52);
    overlayCard(ctx, 'FOLD THE CONTINENT 《折叠大陆》', [
      "You don't walk the map. You fold it.",
      'You are the courier. Ten orders cross one paper continent —',
      'fold a far shore over the crease and the temple lands at your feet.',
      'Mountains fold into valleys. Rivers fold into bridges.',
      '',
      'WASD walk / drive · E truck · F fold mode (click a crease side)',
      'Chain target-closing folds for a CREASE COMBO 连折 bonus',
      'R unfold · T rest · B quest board in town · click: route waypoint',
      '',
      'Press ENTER or click to start the first delivery',
    ]);
  } else if (state.phase === 'paused') {
    overlayCard(ctx, 'PAUSED 暂停', [
      'The continent holds its breath.',
      'P / Enter — resume · R — restart the whole route',
    ], '#b388ff');
  } else if (state.phase === 'delivered' && state.lastDelivery) {
    const d = state.lastDelivery;
    overlayCard(ctx, `DELIVERED! ${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)}`, [
      `${d.cargo} reached ${d.to} ${d.zh}`,
      `Folds used ${d.foldsUsed} (par ${d.par}, budget ${d.limit}) · time ${d.time.toFixed(0)}s`,
      `Earned ${d.earned} coins · ${d.to} favour ♥${d.favor} (cheaper rests)`,
      `Best crease combo ×${d.bestCombo || 0} · side parcels ${state.sideDone} · ${d.season || ''}`,
      '',
      `Press ENTER for order ${state.taskIndex + 2} of ${TASKS.length}`,
    ], '#7ec850');
  } else if (state.phase === 'finished') {
    overlayCard(ctx, 'ALL TEN ORDERS DELIVERED!', [
      `Stars ${state.stars}/${TASKS.length * 3} · score ${state.score} · coins ${state.coins}`,
      `Total folds ${state.totalFolds} · best combo ×${state.bestCombo} · side parcels ${state.sideDone}`,
      `Walked ${state.stats.walked.toFixed(0)} tiles · drove ${state.stats.driven.toFixed(0)} tiles · combo coins ${state.comboCoins}`,
      `Grade: ${grade(state)}`,
      '',
      'Press ENTER to fold a fresh continent',
    ], '#ffd23f');
  }
  if (ui.showLog) drawDiscoveryLog(ctx, state);
}
