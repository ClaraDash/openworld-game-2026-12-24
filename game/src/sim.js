// sim.js — pure game logic for Fold the Continent 《折叠大陆》.
// You don't walk the map. You fold it. The continent is a sheet of paper
// tiles; folding one side over a crease mirrors every tile, town and
// landmark on that side across the line and flips its terrain
// (mountain<->valley, river<->bridge, lava<->basalt road...), so a
// destination a continent away can land at your feet. No DOM here: the
// self-test imports this file directly under Node.
//
// Upgrade systems (open-world depth, second layer):
//  - Crease Combo 连折: folds that pull your target closer in quick
//    succession chain a combo — each link pays coins and refunds
//    fold-power, so one clever crease begs the next.
//  - Town quest board 城镇任务板: every town posts a side parcel to
//    another town (press B in town). Side deliveries pay coins and
//    favour without touching the main order's fold budget.
//  - Seasons 四季: the sheet turns spring→summer→autumn→winter as
//    orders complete, tinting the paper and shifting fold regen.
//  - Caravans & Weather 驼队与天气锋面 (caravan.js): a weather front
//    sweeps the sheet pricing folds up or down and stretching combo
//    fuses, while paper caravans haul cargo town to town along the
//    sheet's current shape — shorten their road with a fold and the
//    arrival dividend grows; walk beside one to escort it.

import {
  createCaravanSystem, advanceTrade, foldCaravans, foldCostMultiplier,
  comboWindowBonus, serializeTrade, restoreTrade, noteDiscovery,
  frontStrengthAt, frontKind, tradeSummary,
} from './caravan.js';

export { tradeSummary };

export const WORLD_W = 40;
export const WORLD_H = 28;

export const TERRAIN_FLIP = {
  grass: 'meadow', meadow: 'grass',
  forest: 'clearing', clearing: 'forest',
  mountain: 'valley', valley: 'mountain',
  river: 'bridge', bridge: 'river',
  desert: 'oasis', oasis: 'desert',
  snow: 'pinewood', pinewood: 'snow',
  lava: 'basalt', basalt: 'lava',
  town: 'town', road: 'road', coast: 'coast',
};

// Walking can go almost anywhere slowly; the little truck is fast but
// refuses forest, mountain, river and lava. Speeds are multipliers.
export const TERRAIN = {
  grass:    { walk: 1.0,  drive: 1.0,  label: 'grassland' },
  meadow:   { walk: 1.15, drive: 1.15, label: 'flower meadow' },
  forest:   { walk: 0.55, drive: 0,    label: 'forest' },
  clearing: { walk: 1.1,  drive: 1.05, label: 'clearing' },
  mountain: { walk: 0.38, drive: 0,    label: 'mountain' },
  valley:   { walk: 1.05, drive: 1.1,  label: 'valley' },
  river:    { walk: 0,    drive: 0,    label: 'river' },
  bridge:   { walk: 1.1,  drive: 1.25, label: 'paper bridge' },
  desert:   { walk: 0.7,  drive: 0.85, label: 'desert' },
  oasis:    { walk: 1.0,  drive: 0.95, label: 'oasis' },
  snow:     { walk: 0.6,  drive: 0.7,  label: 'snowfield' },
  pinewood: { walk: 0.8,  drive: 0,    label: 'pinewood' },
  lava:     { walk: 0,    drive: 0,    label: 'lava' },
  basalt:   { walk: 1.0,  drive: 1.2,  label: 'basalt road' },
  town:     { walk: 1.1,  drive: 1.1,  label: 'town' },
  road:     { walk: 1.2,  drive: 1.35, label: 'road' },
  coast:    { walk: 0.85, drive: 0.8,  label: 'coast' },
};

export const WEATHERS = [
  { id: 'sun',   name: 'Sunny 晴',      walk: 1.0,  drive: 1.0,  foldRegen: 1.0, fuel: 1.0 },
  { id: 'wind',  name: 'Tailwind 顺风', walk: 1.08, drive: 1.12, foldRegen: 1.9, fuel: 0.8 },
  { id: 'rain',  name: 'Rain 雨',       walk: 0.82, drive: 0.85, foldRegen: 1.2, fuel: 1.1 },
  { id: 'snow',  name: 'Snowfall 雪',   walk: 0.75, drive: 0.72, foldRegen: 0.8, fuel: 1.25 },
  { id: 'dust',  name: 'Dust wind 尘风', walk: 0.9, drive: 0.9,  foldRegen: 1.5, fuel: 1.0 },
];

// Seasons turn every two completed orders. `tint` washes the paper,
// `regen` scales fold-power regrowth (spring paper is supple).
export const SEASONS = [
  { id: 'spring', name: 'Spring 春', tint: 'rgba(140,230,160,0.10)', regen: 1.25 },
  { id: 'summer', name: 'Summer 夏', tint: 'rgba(255,214,100,0.10)', regen: 1.0 },
  { id: 'autumn', name: 'Autumn 秋', tint: 'rgba(240,140,60,0.14)',  regen: 0.9 },
  { id: 'winter', name: 'Winter 冬', tint: 'rgba(190,220,255,0.16)', regen: 0.75 },
];
export function seasonOf(state) {
  return SEASONS[Math.floor(state.deliveries / 2) % SEASONS.length];
}

// Eight big landmarks; six of them are also towns that refuel you and
// remember your favour. Positions are tile coordinates on the flat sheet.
export const PLACES = [
  { id: 'port',      name: 'Port Azure',    zh: '蔚蓝港',   kind: 'port',      x: 3.5,  y: 21.5, town: true },
  { id: 'lighthouse',name: 'First Light',   zh: '初光灯塔', kind: 'lighthouse',x: 3.5,  y: 4.5,  town: true },
  { id: 'forest',    name: 'Elderwood',     zh: '长老森林', kind: 'forest',    x: 12.5, y: 8.5,  town: true },
  { id: 'capital',   name: 'Crease City',   zh: '折痕城',   kind: 'capital',   x: 19.5, y: 14.5, town: true },
  { id: 'snowpeak',  name: 'Snowpeak',      zh: '雪峰镇',   kind: 'snowpeak',  x: 21.5, y: 3.5,  town: true },
  { id: 'temple',    name: 'Sun Temple',    zh: '沙漠神庙', kind: 'temple',    x: 33.5, y: 5.5,  town: true },
  { id: 'volcano',   name: 'Ember Forge',   zh: '火山锻坊', kind: 'volcano',   x: 35.5, y: 21.5, town: true },
  { id: 'falls',     name: 'Mirror Falls',  zh: '镜面瀑布', kind: 'falls',     x: 27.5, y: 17.5, town: false },
];

// Ten deliveries, each further / tighter on folds than the last. `par`
// folds earns 3 stars, `limit` is the hard fold budget for the order.
export const TASKS = [
  { from: 'port',       to: 'capital',    cargo: 'a crate of oranges',   zh: '一箱橙子',   par: 1, limit: 4, reward: 40 },
  { from: 'capital',    to: 'forest',     cargo: 'seed letters',         zh: '种子信',     par: 1, limit: 4, reward: 45 },
  { from: 'forest',     to: 'lighthouse', cargo: 'lamp oil',             zh: '灯油',       par: 1, limit: 3, reward: 55 },
  { from: 'lighthouse', to: 'snowpeak',   cargo: 'wool blankets',        zh: '羊毛毯',     par: 2, limit: 4, reward: 70 },
  { from: 'snowpeak',   to: 'temple',     cargo: 'a block of glacier ice', zh: '冰川冰块', par: 2, limit: 4, reward: 85 },
  { from: 'temple',     to: 'volcano',    cargo: 'sun-baked bricks',     zh: '日晒砖',     par: 2, limit: 3, reward: 95 },
  { from: 'volcano',    to: 'falls',      cargo: 'a still-warm horseshoe', zh: '温热马蹄铁', par: 1, limit: 3, reward: 105 },
  { from: 'falls',      to: 'port',       cargo: 'bottled waterfall mist', zh: '瀑布雾瓶', par: 2, limit: 3, reward: 120 },
  { from: 'port',       to: 'temple',     cargo: 'the harbour bell',     zh: '港口铜钟',   par: 2, limit: 3, reward: 150 },
  { from: 'temple',     to: 'lighthouse', cargo: 'the first map ever folded', zh: '第一张折叠地图', par: 2, limit: 3, reward: 200 },
];

// Side parcels on the town quest boards — small, fold-free money.
export const SIDE_CARGO = [
  { cargo: 'a jar of fireflies', zh: '萤火虫罐' },
  { cargo: 'three paper cranes', zh: '三只纸鹤' },
  { cargo: 'a sack of pine nuts', zh: '松子袋' },
  { cargo: 'a birthday cake', zh: '生日蛋糕' },
  { cargo: 'a lost umbrella', zh: '遗失的伞' },
  { cargo: 'a bundle of kite string', zh: '风筝线团' },
];

function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function baseTerrain(x, y, seed) {
  // A river running north-south with a bend, a mountain spine, desert
  // in the north-east, snow in the north, lava around the volcano.
  const riverX = 16 + Math.round(Math.sin(y / 4.2) * 2);
  if (x === riverX && y > 1 && y < WORLD_H - 2) return (y === 13 || y === 14) ? 'bridge' : 'river';
  if (y <= 2 || (y <= 5 && x >= 18 && x <= 25)) return hash(x, y, seed) < 0.25 ? 'pinewood' : 'snow';
  if (x >= 29 && y <= 11) return hash(x, y, seed) < 0.12 ? 'oasis' : 'desert';
  const dv = Math.hypot(x - 35, y - 21);
  if (dv < 2.6) return 'lava';
  if (dv < 4.2) return 'basalt';
  const spine = Math.abs(x - (24 + Math.sin(y / 3.1) * 1.6));
  if (spine < 1.1 && y > 6 && y < 24) return 'mountain';
  if (spine < 2.0 && y > 6 && y < 24 && hash(x, y, seed) < 0.6) return 'valley';
  const n = hash(x >> 1, y >> 1, seed) * 0.65 + hash(x, y, seed) * 0.35;
  if (x < 17 && y < 15 && n > 0.62) return 'forest';
  if (n > 0.86) return 'forest';
  if (x <= 1 || y >= WORLD_H - 2) return 'coast';
  if (n < 0.14) return 'meadow';
  return 'grass';
}

export function createGame(seed = 20261224) {
  const tiles = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      tiles.push({ x, y, ox: x, oy: y, terrain: baseTerrain(x, y, seed), folds: 0, layer: 0 });
    }
  }
  const places = PLACES.map((p) => ({ ...p, favor: 0, visits: 0 }));
  // Clear a town apron around every place so deliveries are reachable.
  for (const p of places) {
    for (const t of tiles) {
      const d = Math.hypot(t.x + 0.5 - p.x, t.y + 0.5 - p.y);
      if (d < 1.6) t.terrain = p.town ? 'town' : 'clearing';
      else if (d < 2.6 && (t.terrain === 'river' || t.terrain === 'lava' || t.terrain === 'mountain')) t.terrain = 'grass';
    }
  }
  const start = places[0];
  const state = {
    seed, tiles, places,
    phase: 'title',           // title | playing | paused | delivered | finished | failed
    time: 0, taskTime: 0,
    player: { x: start.x + 1.6, y: start.y, dir: 1, moving: false, walkPhase: 0 },
    vehicle: { x: start.x + 2.8, y: start.y + 0.4, dir: 1 },
    mode: 'foot',             // foot | truck
    taskIndex: 0, carrying: false, foldsUsed: 0, totalFolds: 0,
    foldPower: 100, maxFoldPower: 100, fuel: 100, maxFuel: 100,
    coins: 60, score: 0, stars: 0, deliveries: 0,
    weather: WEATHERS[0], weatherT: 55, weatherIndex: 0,
    history: [],              // fold snapshots for unfold
    route: [],                // player-plotted waypoints [{x,y}]
    message: '', messageT: 0,
    lastDelivery: null, failReason: '',
    // Crease Combo: chain of target-closing folds inside the window.
    combo: 0, comboT: 0, bestCombo: 0, comboCoins: 0,
    // Town quest board: one side parcel at a time.
    sideQuest: null,          // {from,to,cargo,zh,reward,carrying}
    sideDone: 0,
    stats: { walked: 0, driven: 0, refuels: 0, unfolds: 0 },
    // Caravans & weather front: two camels already on the road.
    trade: createCaravanSystem(seed, places),
  };
  return state;
}

export function placeById(state, id) { return state.places.find((p) => p.id === id); }
export function currentTask(state) { return TASKS[Math.min(state.taskIndex, TASKS.length - 1)]; }
export function targetPlace(state) {
  const t = currentTask(state);
  return placeById(state, state.carrying ? t.to : t.from);
}
export function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

/** Topmost tile at a world point (folded layers stack; highest wins). */
export function tileAt(state, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  let best = null;
  for (const t of state.tiles) {
    if (t.x === tx && t.y === ty && (!best || t.layer > best.layer)) best = t;
  }
  return best;
}
export function terrainAt(state, x, y) {
  const t = tileAt(state, x, y);
  return t ? t.terrain : null;
}
export function passable(state, x, y, mode = state.mode) {
  const ter = terrainAt(state, x, y);
  if (!ter) return false;
  return TERRAIN[ter][mode === 'truck' ? 'drive' : 'walk'] > 0;
}
export function speedFactor(state, x, y, mode = state.mode) {
  const ter = terrainAt(state, x, y);
  if (!ter) return 0;
  const w = state.weather[mode === 'truck' ? 'drive' : 'walk'];
  return TERRAIN[ter][mode === 'truck' ? 'drive' : 'walk'] * w;
}

/** Which side of a crease is a point on? Crease `line` sits between
 *  tile line-1 and tile line on the given axis. */
export function onFoldSide(axis, line, side, x, y) {
  const c = axis === 'v' ? x : y;
  return side === 'high' ? c >= line : c < line;
}
export function mirrorPoint(axis, line, x, y) {
  // Tile centres mirror to tile centres: c -> 2*line - c for points,
  // which maps tile index i to 2*line-1-i.
  return axis === 'v' ? { x: 2 * line - x, y } : { x, y: 2 * line - y };
}

export function foldCost(state, axis, line, side) {
  let moved = 0;
  for (const t of state.tiles) if (onFoldSide(axis, line, side, t.x + 0.5, t.y + 0.5)) moved++;
  // Folding a whole half-continent costs more paper-power than a corner.
  const base = 8 + moved / 14;
  // The weather front prices the crease it currently sits on: folding
  // with a tailwind is cheap paper, folding into snowfall is not.
  // Horizontal creases feel the front at the courier's longitude,
  // since the band itself runs north-south across the sheet.
  const front = state.trade ? state.trade.front : null;
  const at = axis === 'v' ? line : state.player.x;
  const mult = front ? foldCostMultiplier(front, at) : 1;
  const cost = Math.max(1, Math.round(base * mult));
  return { moved, cost, baseCost: Math.round(base), frontMult: mult };
}

function snapshot(state) {
  return JSON.stringify({
    tiles: state.tiles, places: state.places,
    player: state.player, vehicle: state.vehicle,
    // Caravans ride the fold too, so unfolding must put them back on
    // the road they were walking before the crease flipped.
    trade: state.trade ? serializeTrade(state.trade) : null,
  });
}

export const COMBO_WINDOW = 14; // seconds to land the next closing fold

/**
 * Fold one side of the continent over a crease. Every tile / place /
 * the courier / the truck on that side mirrors across the line, terrain
 * flips, and folded tiles land on top of whatever they cover.
 * A fold that pulls the target ≥2 tiles closer extends the Crease
 * Combo: link N pays 6*N coins and refunds 4*N fold-power.
 * Returns {ok, reason?, cost, moved, targetBefore, targetAfter, combo}.
 */
export function applyFold(state, axis, line, side) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not playing' };
  const { moved, cost } = foldCost(state, axis, line, side);
  if (moved === 0) return { ok: false, reason: 'nothing on that side of the crease' };
  if (moved === state.tiles.length) return { ok: false, reason: 'that folds the whole continent' };
  if (cost > state.foldPower) return { ok: false, reason: 'not enough fold-power 折纸力不足', cost, moved };
  const task = currentTask(state);
  if (state.foldsUsed >= task.limit) {
    return { ok: false, reason: `fold budget spent (${task.limit}) — walk, drive, or unfold`, cost, moved };
  }
  const target = targetPlace(state);
  const targetBefore = distance(state.player, target);
  state.history.push(snapshot(state));
  if (state.history.length > 24) state.history.shift();
  const topLayer = Math.max(...state.tiles.map((t) => t.layer)) + 1;
  for (const t of state.tiles) {
    if (!onFoldSide(axis, line, side, t.x + 0.5, t.y + 0.5)) continue;
    const m = mirrorPoint(axis, line, t.x + 0.5, t.y + 0.5);
    t.x = Math.floor(m.x); t.y = Math.floor(m.y);
    t.terrain = TERRAIN_FLIP[t.terrain] || t.terrain;
    t.folds++; t.layer = topLayer;
  }
  for (const p of state.places) {
    if (onFoldSide(axis, line, side, p.x, p.y)) {
      const m = mirrorPoint(axis, line, p.x, p.y); p.x = m.x; p.y = m.y;
    }
  }
  for (const who of [state.player, state.vehicle]) {
    if (onFoldSide(axis, line, side, who.x, who.y)) {
      const m = mirrorPoint(axis, line, who.x, who.y); who.x = m.x; who.y = m.y;
    }
  }
  state.route = state.route.map((w) =>
    onFoldSide(axis, line, side, w.x, w.y) ? mirrorPoint(axis, line, w.x, w.y) : w);
  // Camels standing on the flap ride it over and keep hauling.
  const caravansRode = state.trade
    ? foldCaravans(state.trade, axis, line, side, onFoldSide, mirrorPoint)
    : 0;
  if (state.trade && frontStrengthAt(state.trade.front, axis === 'v' ? line : state.player.x) > 0.6) {
    noteDiscovery(state.trade, 'fold-in-front',
      `You folded inside a ${frontKind(state.trade.front).name}; the paper practically helped.`);
  }
  state.foldPower -= cost;
  state.foldsUsed++; state.totalFolds++;
  const targetAfter = distance(state.player, targetPlace(state));
  // Crease Combo bookkeeping.
  let comboBonus = 0;
  if (targetAfter < targetBefore - 2) {
    state.combo = state.comboT > 0 ? state.combo + 1 : 1;
    // A tailwind front under the crease stretches the combo fuse.
    const fuseBonus = state.trade
      ? comboWindowBonus(state.trade.front, axis === 'v' ? line : state.player.x)
      : 0;
    state.comboT = COMBO_WINDOW + fuseBonus;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    if (state.combo >= 2) {
      comboBonus = state.combo * 6;
      state.coins += comboBonus;
      state.comboCoins += comboBonus;
      state.foldPower = Math.min(state.maxFoldPower, state.foldPower + state.combo * 4);
    }
  } else {
    state.combo = 0; state.comboT = 0;
  }
  say(state, state.combo >= 2
    ? `CREASE COMBO ×${state.combo} 连折! +${comboBonus} coins, fold-power refunded. ${target.name} is ${targetAfter.toFixed(0)} tiles away.`
    : targetAfter < targetBefore - 2
      ? `Folded! ${target.name} is now ${targetAfter.toFixed(0)} tiles away. Fold again fast to chain a combo.`
      : 'Folded. The continent rustles like a page.');
  return { ok: true, cost, moved, targetBefore, targetAfter, combo: state.combo, comboBonus, caravansRode };
}

/** Unfold the last fold (paper remembers). Small power cost, does not
 *  refund the fold budget — plan your creases. Breaks any combo. */
export function unfold(state) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not playing' };
  const snap = state.history.pop();
  if (!snap) return { ok: false, reason: 'the continent is already flat' };
  if (state.foldPower < 5) return { ok: false, reason: 'not enough fold-power to unfold' };
  const data = JSON.parse(snap);
  const earned = new Map(state.places.map((p) => [p.id, { favor: p.favor, visits: p.visits }]));
  state.tiles = data.tiles; state.places = data.places;
  for (const p of state.places) {
    const e = earned.get(p.id);
    if (e) { p.favor = Math.max(p.favor, e.favor); p.visits = Math.max(p.visits, e.visits); }
  }
  state.player = data.player; state.vehicle = data.vehicle;
  // Older snapshots have no trade block; restoreTrade rebuilds a fresh
  // road rather than leaving the sheet camel-less.
  state.trade = restoreTrade(data.trade, state.seed, state.places);
  state.foldPower -= 5; state.stats.unfolds++;
  state.combo = 0; state.comboT = 0;
  say(state, 'Unfolded — mountains stand back up, bridges sink to rivers.');
  return { ok: true, cost: 5 };
}

export function say(state, text, seconds = 3.2) {
  state.message = text; state.messageT = seconds;
}

export function startGame(state) {
  if (state.phase === 'title' || state.phase === 'finished' || state.phase === 'failed') {
    const fresh = createGame(state.seed);
    Object.assign(state, fresh);
  }
  state.phase = 'playing';
  const t = currentTask(state);
  say(state, `Order 1/${TASKS.length}: pick up ${t.cargo} at ${placeById(state, t.from).name}. Press F to fold the map.`, 5);
  return state;
}

export function toggleVehicle(state) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not playing' };
  if (state.mode === 'truck') {
    state.mode = 'foot';
    state.player.x = state.vehicle.x + 0.7; state.player.y = state.vehicle.y;
    say(state, 'On foot. Forest and mountains are walkable, slowly.');
    return { ok: true, mode: 'foot' };
  }
  if (distance(state.player, state.vehicle) > 1.8) {
    return { ok: false, reason: 'your truck is not here — it stays where you parked it' };
  }
  if (!passable(state, state.vehicle.x, state.vehicle.y, 'truck')) {
    return { ok: false, reason: 'the truck cannot drive on this terrain' };
  }
  state.mode = 'truck';
  state.player.x = state.vehicle.x; state.player.y = state.vehicle.y;
  say(state, state.fuel > 0 ? 'Driving. Fast, but thirsty — towns refuel.' : 'The tank is dry. Walk to a town.');
  return { ok: true, mode: 'truck' };
}

/** Rest at a town: fold-power and fuel refill, priced by town favour. */
export function restAtTown(state) {
  const town = state.places.find((p) => p.town && distance(state.player, p) < 2.2);
  if (!town) return { ok: false, reason: 'no town here' };
  const discount = Math.min(0.6, town.favor * 0.12);
  // A caravan watering in town shares its supplies: resting is cheaper
  // while the camels are in, which rewards timing a rest to the road.
  const caravanInTown = state.trade
    && state.trade.caravans.some((c) => distance(c, town) < 2.4);
  const price = Math.max(0, Math.round(18 * (1 - discount)) - (caravanInTown ? 4 : 0));
  if (state.coins < price) return { ok: false, reason: `resting costs ${price} coins` };
  state.coins -= price;
  state.foldPower = state.maxFoldPower;
  state.fuel = state.maxFuel;
  state.stats.refuels++;
  say(state, `${town.name} refills your fold-power and tank (${price} coins, favour ${town.favor}).`);
  return { ok: true, price, town: town.id };
}

/**
 * Town quest board (B in a town): accept a side parcel to another
 * town. Deterministic per town + completions, so the board is stable
 * until you finish one. One side parcel at a time; it never touches
 * the main order's fold budget.
 */
export function acceptSideQuest(state) {
  if (state.phase !== 'playing') return { ok: false, reason: 'not playing' };
  if (state.sideQuest) {
    const q = state.sideQuest;
    return { ok: false, reason: `already carrying the board parcel: ${q.cargo} → ${placeById(state, q.to).name}` };
  }
  const town = state.places.find((p) => p.town && distance(state.player, p) < 2.2);
  if (!town) return { ok: false, reason: 'quest boards hang in towns — stand in one and press B' };
  const towns = state.places.filter((p) => p.town && p.id !== town.id);
  const home = PLACES.find((p) => p.id === town.id);
  const pick = Math.floor(hash(home.x * 10, state.sideDone * 7, state.seed) * towns.length);
  const dest = towns[pick % towns.length];
  const cargo = SIDE_CARGO[Math.floor(hash(home.y * 10, state.sideDone, state.seed) * SIDE_CARGO.length)];
  const reward = 25 + Math.round(distance(town, dest) * 1.6);
  state.sideQuest = { from: town.id, to: dest.id, cargo: cargo.cargo, zh: cargo.zh, reward, carrying: true };
  say(state, `Quest board: ${cargo.cargo} ${cargo.zh} → ${dest.name} ${dest.zh} for ${reward} coins. Blue beacon marks it.`, 4.5);
  return { ok: true, quest: state.sideQuest };
}

function trySideDelivery(state) {
  const q = state.sideQuest;
  if (!q || !q.carrying) return null;
  const dest = placeById(state, q.to);
  if (distance(state.player, dest) > 1.7) return null;
  state.coins += q.reward;
  state.score += q.reward;
  dest.favor++; dest.visits++;
  state.sideDone++;
  state.sideQuest = null;
  say(state, `Side parcel delivered to ${dest.name}: +${q.reward} coins, favour ♥${dest.favor}. Boards post a new one.`, 4);
  return 'side-delivered';
}

function tryPickupDeliver(state) {
  const task = currentTask(state);
  const target = targetPlace(state);
  if (distance(state.player, target) > 1.7) return null;
  if (!state.carrying) {
    state.carrying = true;
    target.visits++;
    say(state, `Picked up ${task.cargo}. Deliver to ${placeById(state, task.to).name} — fold budget ${task.limit}, par ${task.par}.`, 4.5);
    return 'pickup';
  }
  // Delivery! Combo links earned on the way sweeten the settlement.
  const stars = state.foldsUsed <= task.par ? 3 : state.foldsUsed <= task.par + 1 ? 2 : 1;
  const timeBonus = Math.max(0, Math.round(30 - state.taskTime / 6));
  const earned = task.reward + timeBonus + stars * 10;
  state.coins += earned;
  state.score += earned * stars;
  state.stars += stars;
  const seasonDuring = seasonOf(state).name;
  state.deliveries++;
  target.favor++; target.visits++;
  state.lastDelivery = {
    task: state.taskIndex, cargo: task.cargo, to: target.name, zh: target.zh,
    foldsUsed: state.foldsUsed, par: task.par, limit: task.limit,
    stars, earned, time: state.taskTime, favor: target.favor,
    bestCombo: state.bestCombo, season: seasonDuring,
  };
  state.carrying = false;
  state.combo = 0; state.comboT = 0;
  state.phase = state.taskIndex >= TASKS.length - 1 ? 'finished' : 'delivered';
  return 'delivered';
}

export function nextTask(state) {
  if (state.phase !== 'delivered') return { ok: false, reason: 'no delivery to advance from' };
  const seasonBefore = SEASONS[Math.floor((state.deliveries - 1) / 2) % SEASONS.length].id;
  state.taskIndex++;
  state.foldsUsed = 0; state.taskTime = 0; state.route = [];
  state.foldPower = Math.min(state.maxFoldPower, state.foldPower + 35);
  state.phase = 'playing';
  const t = currentTask(state);
  const seasonNote = seasonOf(state).id !== seasonBefore
    ? ` The sheet turns to ${seasonOf(state).name}.` : '';
  say(state, `Order ${state.taskIndex + 1}/${TASKS.length}: ${t.cargo} — ${placeById(state, t.from).name} → ${placeById(state, t.to).name}.${seasonNote}`, 5);
  return { ok: true, taskIndex: state.taskIndex };
}

/**
 * Advance the courier. dx/dy is a desired direction (any magnitude).
 * Returns an event string ('pickup' | 'delivered' | 'side-delivered').
 */
export function step(state, dx, dy, dt) {
  if (state.messageT > 0) state.messageT -= dt;
  if (state.phase !== 'playing') return null;
  state.time += dt; state.taskTime += dt;
  if (state.comboT > 0) {
    state.comboT -= dt;
    if (state.comboT <= 0) state.combo = 0;
  }
  // Weather turns; fold-power regrows (tailwind + spring paper fastest).
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    state.weatherIndex = (state.weatherIndex + 1 + Math.floor(hash(state.weatherIndex, state.deliveries, state.seed) * 2)) % WEATHERS.length;
    state.weather = WEATHERS[state.weatherIndex];
    state.weatherT = 55;
    say(state, `Weather turns: ${state.weather.name}.`);
  }
  state.foldPower = Math.min(state.maxFoldPower,
    state.foldPower + dt * 0.55 * state.weather.foldRegen * seasonOf(state).regen);
  // The front slides and the camels walk, whatever the courier does.
  // Arrivals pay their dividend straight into the purse and say so;
  // departures and front wraps stay quiet unless nothing else speaks.
  for (const event of advanceTrade(state, dt)) {
    if (event.type === 'arrived') {
      const shortcut = event.payout.shortcut > 0
        ? ` (shortcut bonus +${event.payout.shortcut} — your folds shortened the road)` : '';
      const spoiled = event.payout.spoiled ? ' The cargo spoiled on the way.' : '';
      say(state, `驼队 Caravan of ${event.caravan.cargo} ${event.caravan.zh} reached ${event.dest.name}: dividend +${event.payout.total} coins${shortcut}.${spoiled}`, 4);
    } else if (event.type === 'front-wrapped' && state.messageT <= 0) {
      say(state, `天气锋面 Weather front returns as a ${event.kind.name} — watch what it does to fold prices.`);
    }
  }
  const len = Math.hypot(dx, dy);
  state.player.moving = len > 0.01;
  if (len > 0.01) {
    const base = state.mode === 'truck' ? 7.2 : 3.6;
    const fuelFactor = state.mode === 'truck' && state.fuel <= 0 ? 0.22 : 1;
    const nx = dx / len, ny = dy / len;
    const here = speedFactor(state, state.player.x, state.player.y);
    const dist = base * Math.max(here, 0.001) * fuelFactor * dt;
    // Axis-separated collision so you slide along rivers and ridges.
    const tryX = state.player.x + nx * dist;
    const tryY = state.player.y + ny * dist;
    let movedDist = 0;
    if (passable(state, tryX, state.player.y)) { movedDist += Math.abs(tryX - state.player.x); state.player.x = tryX; }
    if (passable(state, state.player.x, tryY)) { movedDist += Math.abs(tryY - state.player.y); state.player.y = tryY; }
    if (nx !== 0) state.player.dir = nx > 0 ? 1 : -1;
    state.player.walkPhase += movedDist * 2.4;
    if (state.mode === 'truck') {
      state.vehicle.x = state.player.x; state.vehicle.y = state.player.y;
      state.vehicle.dir = state.player.dir;
      state.fuel = Math.max(0, state.fuel - movedDist * 0.85 * state.weather.fuel);
      state.stats.driven += movedDist;
    } else {
      state.stats.walked += movedDist;
    }
    // Consume route waypoints as we pass them.
    while (state.route.length && distance(state.player, state.route[0]) < 0.9) state.route.shift();
  }
  return tryPickupDeliver(state) || trySideDelivery(state);
}

export function addWaypoint(state, x, y) {
  if (state.route.length >= 8) state.route.shift();
  state.route.push({ x, y });
  return state.route.length;
}

/** Bounds of the (possibly folded) sheet, for camera + minimap. */
export function sheetBounds(state) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const t of state.tiles) {
    if (t.x < minX) minX = t.x; if (t.y < minY) minY = t.y;
    if (t.x + 1 > maxX) maxX = t.x + 1; if (t.y + 1 > maxY) maxY = t.y + 1;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

export function grade(state) {
  const max = TASKS.length * 3;
  const r = state.stars / max;
  return r >= 0.9 ? 'S — Master Folder 折纸大师'
    : r >= 0.72 ? 'A — Crease Captain'
    : r >= 0.5 ? 'B — Route Folder'
    : r >= 0.3 ? 'C — Paper Courier'
    : 'D — The map folded you';
}
