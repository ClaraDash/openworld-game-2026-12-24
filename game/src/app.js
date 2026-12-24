// app.js — input + game loop for Fold the Continent 《折叠大陆》.
// Keyboard + mouse: WASD/arrows move, E truck, F fold mode (mouse picks
// the crease, click folds that side over), R unfold, T rest in town,
// click plots a route waypoint, P pause, M mute, Enter start/next.

import {
  createGame, startGame, step, applyFold, unfold, toggleVehicle,
  restAtTown, nextTask, addWaypoint, say, foldCost, acceptSideQuest,
  tradeSummary,
} from './sim.js';
import { draw, screenToWorld, creaseFromHover, VIEW_W, VIEW_H } from './render.js';
import { shotPreset } from './shots.js';
import { sfx, toggleMute } from './sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
let state = createGame();
let ui = { foldMode: false, hover: null, foldAnim: null, tNow: 0, showLog: false };
let pendingFold = null;
const keys = new Set();

if (shot >= 1 && shot <= 4) {
  document.body.classList.add('shot');
  const preset = shotPreset(shot);
  if (preset) {
    state = preset.state;
    ui = { ...ui, ...preset.ui, tNow: 2.35 };
  }
}

function announce(text) { if (statusEl) statusEl.textContent = text; }

function beginFold(axis, line, side) {
  if (pendingFold || state.phase !== 'playing') return;
  const { cost, moved, frontMult } = foldCost(state, axis, line, side);
  if (moved === 0 || moved === state.tiles.length) { sfx.denied(); say(state, 'That crease folds nothing — pick another.'); return; }
  if (cost > state.foldPower) {
    sfx.denied();
    const frontNote = frontMult && frontMult !== 1
      ? ` The weather front prices this crease ×${frontMult.toFixed(2)}.` : '';
    say(state, `That fold costs ${cost} fold-power; you have ${Math.round(state.foldPower)}. Rest in a town (T).${frontNote}`);
    return;
  }
  pendingFold = { axis, line, side };
  ui.foldAnim = { axis, line, side, t: 0 };
  ui.foldMode = false;
  sfx.fold();
}

function finishFold() {
  const f = pendingFold;
  pendingFold = null; ui.foldAnim = null;
  if (!f) return;
  const res = applyFold(state, f.axis, f.line, f.side);
  if (res.ok && res.combo >= 2) sfx.combo(res.combo);
  if (!res.ok) { sfx.denied(); say(state, res.reason); }
  announce(state.message);
}

function primaryAction() {
  if (state.phase === 'title' || state.phase === 'finished') { startGame(state); announce(state.message); }
  else if (state.phase === 'delivered') { nextTask(state); announce(state.message); }
  else if (state.phase === 'paused') { state.phase = 'playing'; }
}

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (shot) return;
  if (k === 'enter' || k === ' ') primaryAction();
  else if (k === 'l') {
    // Discovery log: what the caravans and the front have taught you.
    ui.showLog = !ui.showLog;
    if (ui.showLog) announce(`Discovery log — ${tradeSummary(state)}`);
  } else if (k === 'p' || k === 'escape') {
    if (ui.showLog) ui.showLog = false;
    else if (ui.foldMode) ui.foldMode = false;
    else if (state.phase === 'playing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'playing';
  } else if (k === 'r' && state.phase === 'paused') { state = createGame(); startGame(state); }
  else if (k === 'r' && state.phase === 'playing') {
    const res = unfold(state);
    if (res.ok) sfx.unfold(); else { sfx.denied(); say(state, res.reason); }
  } else if (k === 'f' && state.phase === 'playing') {
    ui.foldMode = !ui.foldMode;
    if (ui.foldMode) say(state, 'Fold mode: move the mouse to a crease, click the side to fold over.');
  } else if (k === 'e' && state.phase === 'playing') {
    const res = toggleVehicle(state);
    if (res.ok) sfx.truck(); else { sfx.denied(); say(state, res.reason); }
  } else if (k === 't' && state.phase === 'playing') {
    const res = restAtTown(state);
    if (res.ok) sfx.rest(); else { sfx.denied(); say(state, res.reason); }
  } else if (k === 'b' && state.phase === 'playing') {
    const res = acceptSideQuest(state);
    if (res.ok) sfx.pickup(); else { sfx.denied(); say(state, res.reason); }
  } else if (k === 'm') { say(state, toggleMute() ? 'Sound off.' : 'Sound on.'); }
  announce(state.message);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * VIEW_W / rect.width,
    y: (e.clientY - rect.top) * VIEW_H / rect.height,
  };
}
canvas.addEventListener('mousemove', (e) => {
  const p = canvasPoint(e);
  ui.hover = screenToWorld(p.x, p.y);
});
canvas.addEventListener('click', (e) => {
  if (shot) return;
  if (state.phase !== 'playing') { primaryAction(); return; }
  const p = canvasPoint(e);
  const w = screenToWorld(p.x, p.y);
  if (ui.foldMode) {
    const c = creaseFromHover(state, w);
    beginFold(c.axis, c.line, c.side);
  } else {
    addWaypoint(state, w.x, w.y);
    say(state, 'Route waypoint plotted — the gold line is your plan.');
  }
  announce(state.message);
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (state.phase === 'playing') { state.route = []; say(state, 'Route cleared.'); }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    ui.tNow += dt;
    if (ui.foldAnim) {
      ui.foldAnim.t += dt / 0.85;
      if (ui.foldAnim.t >= 1) finishFold();
    } else if (state.phase === 'playing') {
      let dx = 0, dy = 0;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (keys.has('w') || keys.has('arrowup')) dy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dy += 1;
      const event = step(state, dx, dy, dt);
      if (event === 'pickup') { sfx.pickup(); announce(state.message); }
      if (event === 'delivered') { sfx.delivered(); announce('Delivered!'); }
      if (event === 'side-delivered') { sfx.combo(2); announce(state.message); }
    } else if (state.phase === 'delivered' || state.phase === 'title') {
      step(state, 0, 0, dt); // let the message timer breathe
    }
  }
  draw(ctx, state, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce("Fold the Continent — you don't walk the map, you fold it. Press Enter to start.");
