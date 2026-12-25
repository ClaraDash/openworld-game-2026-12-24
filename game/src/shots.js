// shots.js — frozen moments for the four screenshots (?shot=1..4).
// Each preset drives the real sim into a posed state; the renderer's
// fold animation is held mid-flip for the cover so the continent is
// visibly folding with the Sun Temple upside down on the flap.

import { createGame, startGame, applyFold, placeById, say, WEATHERS } from './sim.js';

// 1 — COVER: mid-fold. The eastern third of the continent is flipping
// over the red crease, Sun Temple + volcano inverted on the flap,
// courier + truck waiting on the route line, task HUD up top.
function shotCover() {
  const s = createGame();
  startGame(s);
  s.taskIndex = 8; s.carrying = true; s.foldsUsed = 1; s.stars = 19; s.coins = 412;
  s.player.x = 20.5; s.player.y = 11.5; s.player.dir = 1; s.player.moving = true; s.player.walkPhase = 2.2;
  s.vehicle.x = 18.2; s.vehicle.y = 12.6; s.vehicle.dir = 1;
  s.route = [{ x: 23.5, y: 9.5 }, { x: 25.8, y: 7.5 }];
  s.foldPower = 64; s.fuel = 78; s.combo = 3; s.comboT = 9; s.bestCombo = 3;
  s.sideQuest = { from: 'capital', to: 'temple', cargo: 'three paper cranes', zh: '三只纸鹤', reward: 48, carrying: true };
  say(s, 'Folding the east over — the Sun Temple is coming to you!', 99);
  // held mid-flip with a tall lift: the eastern flap (temple, falls,
  // volcano inverted on it) is visibly rotating over the red crease
  return { state: s, ui: { foldAnim: { axis: 'v', line: 26, side: 'high', t: 0.34 } } };
}

// 2 — DRIVING: the truck crossing the folded river-bridge toward
// Crease City, route line ahead, tailwind weather.
function shotDriving() {
  const s = createGame();
  startGame(s);
  s.carrying = true; s.foldsUsed = 1; s.stars = 3; s.coins = 128;
  applyFold(s, 'v', 14, 'low'); // west flips east: river becomes bridge country
  s.mode = 'truck';
  s.player.x = 16.5; s.player.y = 13.5; s.player.dir = 1; s.player.moving = true;
  s.vehicle.x = s.player.x; s.vehicle.y = s.player.y; s.vehicle.dir = 1;
  s.route = [{ x: 18.5, y: 14.2 }];
  s.weather = WEATHERS[1]; s.weatherIndex = 1;
  s.foldPower = 58; s.fuel = 63;
  say(s, 'The river folded into a bridge. Drive it.', 99);
  return { state: s, ui: {} };
}

// 3 — FOLD MODE in the snow: crease preview with the ghost landing
// spot, courier on foot below Snowpeak, snowfall.
function shotFoldMode() {
  const s = createGame();
  startGame(s);
  s.taskIndex = 3; s.carrying = true; s.foldsUsed = 0; s.stars = 8; s.coins = 230;
  s.player.x = 12.5; s.player.y = 6.5; s.player.dir = 1; s.player.moving = true; s.player.walkPhase = 1.1;
  s.vehicle.x = 10.5; s.vehicle.y = 10.5; s.vehicle.dir = 1;
  s.weather = WEATHERS[3]; s.weatherIndex = 3;
  s.foldPower = 92; s.fuel = 44;
  say(s, 'Snowpeak is far. The crease is not.', 99);
  return { state: s, ui: { foldMode: true, hover: { x: 16.2, y: 6.5 } } };
}

// 4 — DELIVERED: settlement card over the folded continent, three
// stars, favour hearts on the temple.
function shotDelivered() {
  const s = createGame();
  startGame(s);
  s.taskIndex = 4; s.carrying = true; s.foldsUsed = 2; s.stars = 13; s.coins = 356;
  applyFold(s, 'v', 27, 'high'); // temple side folded west, next to snowpeak
  const temple = placeById(s, 'temple');
  temple.favor = 2;
  s.player.x = temple.x - 1.2; s.player.y = temple.y + 0.6; s.player.dir = 1;
  s.vehicle.x = temple.x - 3.4; s.vehicle.y = temple.y + 1.2; s.vehicle.dir = 1;
  s.lastDelivery = {
    task: 4, cargo: 'a block of glacier ice', to: 'Sun Temple', zh: '沙漠神庙',
    foldsUsed: 2, par: 2, limit: 4, stars: 3, earned: 135, time: 74, favor: 2, bestCombo: 2, season: 'Summer 夏',
  };
  s.phase = 'delivered';
  s.foldPower = 47; s.fuel = 71; s.sideDone = 1; s.bestCombo = 2;
  return { state: s, ui: {} };
}

export function shotPreset(n) {
  return [shotCover, shotDriving, shotFoldMode, shotDelivered][n - 1]?.() || null;
}
