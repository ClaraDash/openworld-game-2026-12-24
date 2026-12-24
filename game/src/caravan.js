// caravan.js — Caravans & Weather Fronts 驼队与天气锋面 for Fold the
// Continent 《折叠大陆》. Pure logic, no DOM, no import of sim.js (sim
// imports this file, so every helper here takes the slice of state it
// needs as plain data and stays trivially unit-testable under Node).
//
// The idea, in one breath: the continent is paper, so its weather is a
// crease of air. A weather front — a soft band of wind, rain, snow or
// dust — sweeps slowly across the sheet and wraps around. Folding
// inside the band is cheaper or dearer depending on what the front
// carries, and a tailwind front stretches the Crease Combo fuse.
// Meanwhile paper caravans trundle between the towns along whatever
// shape the sheet currently has: they aim at the destination town's
// live position, they ride the fold when the ground under them flips,
// and when they arrive the towns pay a trade dividend. A route your
// folds have shortened pays a shortcut bonus on top, and walking
// beside a caravan escorts it — safer, faster, and remembered in the
// discovery log alongside the system's other little milestones.

export const CARAVAN_VERSION = 'caravans-weather/1';

export const FRONT_KINDS = [
  { id: 'tailwind', name: 'Tailwind front 顺风锋', foldCost: 0.82, comboBonus: 5, speed: 1.3, tint: 'rgba(255,214,100,0.20)' },
  { id: 'rain', name: 'Rain front 雨锋', foldCost: 1.12, comboBonus: 0, speed: 0.78, tint: 'rgba(90,150,220,0.22)' },
  { id: 'snow', name: 'Snow front 雪锋', foldCost: 1.22, comboBonus: 0, speed: 0.62, tint: 'rgba(220,238,255,0.26)' },
  { id: 'dust', name: 'Dust front 尘锋', foldCost: 1.08, comboBonus: 2, speed: 0.88, tint: 'rgba(232,180,96,0.24)' },
  { id: 'calm', name: 'Calm front 静锋', foldCost: 0.94, comboBonus: 1, speed: 1.05, tint: 'rgba(170,230,190,0.18)' },
];

export const CARGO_KINDS = [
  { id: 'oranges', cargo: 'crates of oranges', zh: '橙子箱', value: 14, perish: 0 },
  { id: 'lamp-oil', cargo: 'lamp oil', zh: '灯油', value: 18, perish: 0 },
  { id: 'glacier-ice', cargo: 'glacier ice', zh: '冰川冰', value: 30, perish: 95 },
  { id: 'pine-nuts', cargo: 'pine nuts', zh: '松子', value: 12, perish: 0 },
  { id: 'sun-bricks', cargo: 'sun-baked bricks', zh: '日晒砖', value: 16, perish: 0 },
  { id: 'kite-string', cargo: 'kite string', zh: '风筝线', value: 10, perish: 0 },
  { id: 'wool', cargo: 'wool blankets', zh: '羊毛毯', value: 15, perish: 0 },
  { id: 'mist', cargo: 'bottled waterfall mist', zh: '瀑布雾', value: 24, perish: 70 },
];

export const FRONT_WIDTH = 7;        // tiles; the band's soft full width
export const FRONT_SPEED = 0.32;     // tiles per second across the sheet
export const CARAVAN_SPEED = 0.52;   // tiles per second, before modifiers
export const MAX_CARAVANS = 3;       // the sheet only feeds so many camels
export const SPAWN_INTERVAL = 26;    // seconds between departures
export const ESCORT_RADIUS = 2.6;    // tiles; walk this close to escort
export const LOG_LIMIT = 24;         // discovery-log entries kept

const SHEET_MIN = -8;                // front wraps a little past the edges
const SHEET_MAX = 48;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function seeded(seed, n) {
  let h = (seed ^ Math.imul(n + 1, 2654435761)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function townsOf(places) { return places.filter((p) => p.town); }

/** A fresh weather front parked just off the western edge. */
export function createFront(seed = 0) {
  const kindIndex = Math.floor(seeded(seed, 41) * FRONT_KINDS.length);
  return {
    x: -4,
    width: FRONT_WIDTH,
    kindIndex,
    passes: 0,
    speed: FRONT_SPEED,
  };
}

export function frontKind(front) {
  return FRONT_KINDS[((front.kindIndex % FRONT_KINDS.length) + FRONT_KINDS.length) % FRONT_KINDS.length];
}

/**
 * How strongly the front touches a point, 0 (clear air) to 1 (the band's
 * heart). A cosine falloff keeps fold prices from jumping as the band
 * slides over a crease.
 */
export function frontStrengthAt(front, x) {
  const half = front.width / 2;
  const d = Math.abs(x - front.x);
  if (d >= half) return 0;
  return 0.5 + 0.5 * Math.cos((d / half) * Math.PI);
}

/** Fold-price multiplier for a crease at world coordinate `x`. */
export function foldCostMultiplier(front, x) {
  const kind = frontKind(front);
  const s = frontStrengthAt(front, x);
  return 1 + (kind.foldCost - 1) * s;
}

/** Extra seconds a combo fuse gains when the fold lands in the band. */
export function comboWindowBonus(front, x) {
  return Math.round(frontKind(front).comboBonus * frontStrengthAt(front, x));
}

/** Speed multiplier for anything travelling at world coordinate `x`. */
export function travelSpeedMultiplier(front, x) {
  const kind = frontKind(front);
  const s = frontStrengthAt(front, x);
  return 1 + (kind.speed - 1) * s;
}

/** Slide the front east; wrap it and roll the next kind each pass. */
export function advanceFront(front, dt) {
  front.x += front.speed * dt;
  let wrapped = false;
  if (front.x - front.width / 2 > SHEET_MAX) {
    front.x = SHEET_MIN;
    front.passes += 1;
    front.kindIndex = (front.kindIndex + 1 + (front.passes % 2)) % FRONT_KINDS.length;
    wrapped = true;
  }
  return wrapped;
}

/**
 * Pick a caravan route deterministically from the departure counter, so
 * a given seed always sends the same camels and tests can rely on it.
 * Routes favour longer hauls: a caravan crossing half the sheet is the
 * one your folds can meaningfully shorten.
 */
export function pickRoute(places, seed, counter) {
  const towns = townsOf(places);
  if (towns.length < 2) return null;
  const from = towns[Math.floor(seeded(seed, counter * 3 + 7) * towns.length)];
  let best = null;
  let bestScore = -Infinity;
  for (const to of towns) {
    if (to.id === from.id) continue;
    const haul = dist(from, to);
    const jitter = seeded(seed, counter * 5 + to.id.length * 11) * 6;
    const score = haul + jitter;
    if (score > bestScore) { bestScore = score; best = to; }
  }
  return best ? { from, to: best } : null;
}

export function pickCargo(seed, counter) {
  const idx = Math.floor(seeded(seed, counter * 7 + 3) * CARGO_KINDS.length);
  return CARGO_KINDS[idx];
}

/**
 * One caravan. `flatDistance` remembers how far apart its towns were on
 * the unfolded sheet at departure; `travelled` counts the road actually
 * walked, so settlement can tell whether your folds shortened the haul.
 */
export function createCaravan(places, seed, counter) {
  const route = pickRoute(places, seed, counter);
  if (!route) return null;
  const goods = pickCargo(seed, counter);
  return {
    id: counter,
    from: route.from.id,
    to: route.to.id,
    x: route.from.x,
    y: route.from.y,
    cargo: goods.cargo,
    zh: goods.zh,
    value: goods.value,
    perishLeft: goods.perish,
    flatDistance: dist(route.from, route.to),
    travelled: 0,
    escortedFor: 0,
    foldsRidden: 0,
    age: 0,
    arrived: false,
  };
}

/**
 * The whole subsystem state, hung off the game state as `state.trade`.
 * Two caravans start mid-haul so the sheet feels lived-in from the
 * first order; the third departs once the spawn timer runs down.
 */
export function createCaravanSystem(seed, places) {
  const system = {
    version: CARAVAN_VERSION,
    front: createFront(seed),
    caravans: [],
    counter: 0,
    spawnT: SPAWN_INTERVAL,
    arrivals: 0,
    dividends: 0,
    escortedArrivals: 0,
    log: [],
    milestones: {},
  };
  for (let i = 0; i < 2; i++) {
    const caravan = spawnCaravan(system, places, seed);
    if (caravan) {
      // Nudge the opening caravans along their road a little.
      const dest = places.find((p) => p.id === caravan.to);
      const t = 0.18 + i * 0.14;
      caravan.x += (dest.x - caravan.x) * t;
      caravan.y += (dest.y - caravan.y) * t;
      caravan.travelled = caravan.flatDistance * t;
    }
  }
  noteDiscovery(system, 'first-front', `A ${frontKind(system.front).name} is crossing the sheet.`);
  return system;
}

export function spawnCaravan(system, places, seed) {
  if (system.caravans.length >= MAX_CARAVANS) return null;
  const caravan = createCaravan(places, seed, system.counter);
  if (!caravan) return null;
  system.counter += 1;
  system.caravans.push(caravan);
  return caravan;
}

/** Record a discovery once per milestone; returns the entry or null. */
export function noteDiscovery(system, id, text) {
  if (system.milestones[id]) return null;
  system.milestones[id] = true;
  const entry = { id, text };
  system.log.push(entry);
  if (system.log.length > LOG_LIMIT) system.log.splice(0, system.log.length - LOG_LIMIT);
  return entry;
}

/**
 * What an arriving caravan pays. The base dividend is the cargo value;
 * a haul your folds shortened earns a shortcut bonus proportional to
 * the tiles saved, an escorted caravan pays half again, and melted ice
 * (perish timer spent) pays only scrap value.
 */
export function routeYield(caravan) {
  const saved = Math.max(0, caravan.flatDistance - caravan.travelled);
  const shortcut = Math.round(saved * 1.4);
  const spoiled = caravan.perishLeft !== 0 && caravan.perishLeft <= 0;
  let total = caravan.value + shortcut;
  if (caravan.escortedFor >= 4) total = Math.round(total * 1.5);
  if (spoiled) total = Math.max(2, Math.round(total * 0.3));
  return { base: caravan.value, shortcut, saved, spoiled, total };
}

/** Seconds until arrival at the current modifiers; Infinity if stalled. */
export function caravanEta(caravan, places, front) {
  const dest = places.find((p) => p.id === caravan.to);
  if (!dest) return Infinity;
  const speed = CARAVAN_SPEED * travelSpeedMultiplier(front, caravan.x);
  if (speed <= 0.001) return Infinity;
  return dist(caravan, dest) / speed;
}

/** The caravan nearest a point, or null when the road is empty. */
export function nearestCaravan(system, point) {
  let best = null;
  let bestD = Infinity;
  for (const caravan of system.caravans) {
    const d = dist(caravan, point);
    if (d < bestD) { bestD = d; best = caravan; }
  }
  return best ? { caravan: best, distance: bestD } : null;
}

/** Is the courier close enough to count as this caravan's escort? */
export function isEscorting(caravan, player) {
  return dist(caravan, player) <= ESCORT_RADIUS;
}

/**
 * Mirror caravans (and only caravans) across a crease, exactly as sim
 * mirrors towns: camels standing on the folding flap ride it over.
 * `onSide`/`mirror` are sim's own geometry helpers, passed in so this
 * module never re-derives the fold maths. Returns how many rode.
 */
export function foldCaravans(system, axis, line, side, onSide, mirror) {
  let rode = 0;
  for (const caravan of system.caravans) {
    if (!onSide(axis, line, side, caravan.x, caravan.y)) continue;
    const m = mirror(axis, line, caravan.x, caravan.y);
    caravan.x = m.x;
    caravan.y = m.y;
    caravan.foldsRidden += 1;
    rode += 1;
  }
  if (rode > 0) {
    noteDiscovery(system, 'caravan-folded', 'A caravan rode the fold and kept walking on the other side.');
  }
  return rode;
}

/**
 * Advance front + caravans by dt seconds against the live game state.
 * Mutates state.coins / state.score and town favour on arrivals, and
 * returns a list of event objects the caller may announce:
 *   {type:'departed'|'arrived'|'front-wrapped', ...}
 */
export function advanceTrade(state, dt) {
  const system = state.trade;
  const events = [];
  if (!system || dt <= 0) return events;
  if (advanceFront(system.front, dt)) {
    events.push({ type: 'front-wrapped', kind: frontKind(system.front) });
    noteDiscovery(system, 'front-returned', 'The weather front wrapped around the sheet and came back changed.');
  }
  system.spawnT -= dt;
  if (system.spawnT <= 0) {
    system.spawnT = SPAWN_INTERVAL;
    const caravan = spawnCaravan(system, state.places, state.seed);
    if (caravan) events.push({ type: 'departed', caravan });
  }
  const arrived = [];
  for (const caravan of system.caravans) {
    caravan.age += dt;
    if (caravan.perishLeft > 0) caravan.perishLeft -= dt;
    const dest = state.places.find((p) => p.id === caravan.to);
    if (!dest) continue;
    const escorted = isEscorting(caravan, state.player);
    if (escorted) {
      caravan.escortedFor += dt;
      noteDiscovery(system, 'first-escort', 'You walked beside a caravan; the camels approve of company.');
    }
    const speed = CARAVAN_SPEED
      * travelSpeedMultiplier(system.front, caravan.x)
      * (escorted ? 1.18 : 1);
    const remaining = dist(caravan, dest);
    const stepLen = Math.min(remaining, speed * dt);
    if (remaining > 0.001) {
      caravan.x += ((dest.x - caravan.x) / remaining) * stepLen;
      caravan.y += ((dest.y - caravan.y) / remaining) * stepLen;
      caravan.travelled += stepLen;
    }
    if (remaining - stepLen <= 0.65) {
      caravan.arrived = true;
      arrived.push(caravan);
    }
  }
  for (const caravan of arrived) {
    system.caravans = system.caravans.filter((c) => c !== caravan);
    const dest = state.places.find((p) => p.id === caravan.to);
    const payout = routeYield(caravan);
    state.coins += payout.total;
    state.score += payout.total;
    if (dest) dest.favor += payout.shortcut >= 8 ? 1 : 0;
    system.arrivals += 1;
    system.dividends += payout.total;
    if (caravan.escortedFor >= 4) system.escortedArrivals += 1;
    noteDiscovery(system, 'first-arrival', 'A caravan arrived and the towns shared the dividend with you.');
    if (payout.shortcut >= 8) {
      noteDiscovery(system, 'shortcut-paid', 'Your folds shortened a trade route, and the shortcut paid out.');
    }
    if (caravan.foldsRidden >= 2) {
      noteDiscovery(system, 'twice-folded', 'One caravan survived two folds and still delivered.');
    }
    events.push({ type: 'arrived', caravan, dest, payout });
  }
  return events;
}

/** One-line HUD summary: front kind, caravan count, next arrival. */
export function tradeSummary(state) {
  const system = state.trade;
  if (!system) return '';
  const kind = frontKind(system.front);
  const near = nearestCaravan(system, state.player);
  const eta = near ? caravanEta(near.caravan, state.places, system.front) : Infinity;
  const etaText = Number.isFinite(eta) ? `next arrival ~${Math.ceil(eta)}s` : 'roads quiet';
  return `${kind.name} · 驼队 caravans ${system.caravans.length} · ${etaText} · dividends ${system.dividends}`;
}

/** Plain-data snapshot for unfold history and any future save file. */
export function serializeTrade(system) {
  return JSON.parse(JSON.stringify({
    version: system.version,
    front: system.front,
    caravans: system.caravans,
    counter: system.counter,
    spawnT: system.spawnT,
    arrivals: system.arrivals,
    dividends: system.dividends,
    escortedArrivals: system.escortedArrivals,
    log: system.log,
    milestones: system.milestones,
  }));
}

/**
 * Restore a snapshot, tolerating older saves that predate the system:
 * anything missing falls back to a fresh system's value, and malformed
 * caravans are dropped rather than crashing the sheet.
 */
export function restoreTrade(data, seed, places) {
  const fresh = createCaravanSystem(seed, places);
  if (!data || typeof data !== 'object') return fresh;
  const system = { ...fresh, ...data };
  system.front = { ...fresh.front, ...(data.front || {}) };
  system.front.x = clamp(Number(system.front.x) || 0, SHEET_MIN, SHEET_MAX + FRONT_WIDTH);
  system.caravans = Array.isArray(data.caravans)
    ? data.caravans.filter((c) => c && Number.isFinite(c.x) && Number.isFinite(c.y)
      && places.some((p) => p.id === c.to) && places.some((p) => p.id === c.from))
    : fresh.caravans;
  system.log = Array.isArray(data.log) ? data.log.slice(-LOG_LIMIT) : fresh.log;
  system.milestones = data.milestones && typeof data.milestones === 'object' ? data.milestones : {};
  system.counter = Math.max(0, Math.floor(Number(data.counter) || 0));
  system.spawnT = clamp(Number(data.spawnT) || SPAWN_INTERVAL, 0, SPAWN_INTERVAL * 2);
  return system;
}
