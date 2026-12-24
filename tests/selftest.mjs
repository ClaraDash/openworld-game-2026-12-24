// selftest.mjs — node tests/selftest.mjs
// Exercises the pure sim: folding geometry + terrain flips, fold budget
// and power, unfold, walking/driving + fuel, pickup/delivery chain,
// town rest/favour, weather, route waypoints, win grading.
import {
  WORLD_W, WORLD_H, TERRAIN, TERRAIN_FLIP, PLACES, TASKS, WEATHERS,
  createGame, startGame, step, applyFold, unfold, foldCost, mirrorPoint,
  onFoldSide, tileAt, terrainAt, passable, speedFactor, placeById,
  currentTask, targetPlace, toggleVehicle, restAtTown, nextTask,
  addWaypoint, sheetBounds, grade, distance, acceptSideQuest, seasonOf, SEASONS, SIDE_CARGO,
} from '../game/src/sim.js';

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.error('FAIL:', name); }
}
function eq(a, b, name) { ok(a === b, `${name} (got ${a}, want ${b})`); }
function near(a, b, eps, name) { ok(Math.abs(a - b) <= eps, `${name} (got ${a}, want ~${b})`); }

// --- world shape -----------------------------------------------------
{
  const s = createGame();
  eq(s.tiles.length, WORLD_W * WORLD_H, 'tile count');
  eq(s.places.length, 8, 'eight landmarks');
  ok(s.places.filter((p) => p.town).length >= 6, 'at least six towns');
  for (const kind of ['lighthouse', 'snowpeak', 'port', 'temple', 'forest', 'volcano']) {
    ok(s.places.some((p) => p.kind === kind), `landmark kind ${kind} present`);
  }
  eq(TASKS.length, 10, 'ten-order task chain');
  for (const t of TASKS) {
    ok(PLACES.some((p) => p.id === t.from) && PLACES.some((p) => p.id === t.to), `task ${t.cargo} endpoints exist`);
    ok(t.par <= t.limit && t.limit >= 3, `task ${t.cargo} fold budget sane`);
    ok(t.reward > 0, `task ${t.cargo} pays`);
  }
  for (const [a, b] of Object.entries(TERRAIN_FLIP)) {
    eq(TERRAIN_FLIP[b], a, `terrain flip ${a}<->${b} is symmetric`);
    ok(TERRAIN[a] && TERRAIN[b], `terrain ${a}/${b} defined`);
  }
  // every place sits on passable ground
  for (const p of s.places) ok(passable(s, p.x, p.y, 'foot'), `${p.name} reachable on foot`);
  eq(s.phase, 'title', 'starts on title');
  startGame(s);
  eq(s.phase, 'playing', 'start enters playing');
  eq(targetPlace(s).id, 'port', 'first target is the pickup');
}

// --- fold geometry ---------------------------------------------------
{
  eq(mirrorPoint('v', 20, 33.5, 5.5).x, 6.5, 'mirror east point west');
  eq(mirrorPoint('v', 20, 6.5, 5.5).x, 33.5, 'mirror is an involution');
  eq(mirrorPoint('h', 14, 3.5, 21.5).y, 6.5, 'mirror south point north');
  ok(onFoldSide('v', 20, 'high', 20, 0) && !onFoldSide('v', 20, 'high', 19.9, 0), 'crease side test v');
  ok(onFoldSide('h', 14, 'low', 0, 13.9) && !onFoldSide('h', 14, 'low', 0, 14), 'crease side test h');

  const s = createGame(); startGame(s);
  const templeBefore = { ...placeById(s, 'temple') };
  const powerBefore = s.foldPower;
  const res = applyFold(s, 'v', 27, 'high');
  ok(res.ok, 'east fold succeeds');
  ok(res.moved > 200, 'fold moves a real flap of tiles');
  ok(res.cost > 0 && s.foldPower === powerBefore - res.cost, 'fold spends fold-power');
  eq(s.foldsUsed, 1, 'fold counts against the order budget');
  const temple = placeById(s, 'temple');
  near(temple.x, 2 * 27 - templeBefore.x, 0.001, 'temple mirrored across crease');
  eq(temple.y, templeBefore.y, 'vertical fold keeps y');
  ok(distance(s.player, temple) < distance(s.player, templeBefore), 'fold brings destination closer');
  ok(res.targetAfter <= res.targetBefore, 'reported target distance does not grow for pickup fold');
  // folded tiles flipped terrain and stack on top
  const folded = s.tiles.filter((t) => t.folds === 1);
  eq(folded.length, res.moved, 'every moved tile marked folded');
  ok(folded.every((t) => t.layer > 0), 'folded tiles land on top layer');
  const top = tileAt(s, temple.x, temple.y);
  ok(top && top.layer > 0, 'tileAt returns the folded layer on top');

  // unfold restores the flat sheet exactly
  const un = unfold(s);
  ok(un.ok, 'unfold succeeds');
  near(placeById(s, 'temple').x, templeBefore.x, 0.001, 'unfold puts the temple back');
  ok(s.tiles.every((t) => t.folds === 0), 'unfold flattens all tiles');
  eq(unfold(s).ok, false, 'second unfold on flat sheet refused');
}

// --- terrain flips change what is crossable --------------------------
{
  const s = createGame(); startGame(s);
  // find a river tile, fold it, it must become a bridge on top
  const river = s.tiles.find((t) => t.terrain === 'river' && t.x < 20);
  ok(river, 'world has a river');
  ok(!passable(s, river.x + 0.5, river.y + 0.5, 'foot'), 'river blocks walking');
  const res = applyFold(s, 'v', river.x + 1, 'low');
  ok(res.ok, 'fold containing the river succeeds');
  const flipped = s.tiles.find((t) => t.ox === river.ox && t.oy === river.oy);
  eq(flipped.terrain, 'bridge', 'river folds into a bridge');
  ok(passable(s, flipped.x + 0.5, flipped.y + 0.5, 'foot'), 'folded bridge is walkable');
  ok(passable(s, flipped.x + 0.5, flipped.y + 0.5, 'truck'), 'folded bridge is drivable');
  const mountain = createGame().tiles.find((t) => t.terrain === 'mountain');
  ok(mountain && TERRAIN_FLIP.mountain === 'valley', 'mountain folds into valley');
  ok(TERRAIN.valley.drive > 0 && TERRAIN.mountain.drive === 0, 'valley drivable, mountain not');
  eq(TERRAIN_FLIP.lava, 'basalt', 'lava folds into basalt road');
  ok(TERRAIN.basalt.drive > 0 && TERRAIN.lava.walk === 0, 'basalt drivable, lava deadly');
}

// --- fold refusals: power, budget, empty side ------------------------
{
  const s = createGame(); startGame(s);
  s.foldPower = 1;
  eq(applyFold(s, 'v', 20, 'high').ok, false, 'fold refused without fold-power');
  s.foldPower = 100;
  s.foldsUsed = currentTask(s).limit;
  eq(applyFold(s, 'v', 20, 'high').ok, false, 'fold refused when budget spent');
  s.foldsUsed = 0;
  eq(applyFold(s, 'v', 0, 'low').ok, false, 'folding an empty side refused');
  const c1 = foldCost(s, 'v', 38, 'high'), c2 = foldCost(s, 'v', 20, 'high');
  ok(c2.cost > c1.cost && c2.moved > c1.moved, 'bigger flap costs more fold-power');
}

// --- movement, vehicle, fuel -----------------------------------------
{
  const s = createGame(); startGame(s);
  const x0 = s.player.x;
  for (let i = 0; i < 30; i++) step(s, 1, 0, 1 / 30);
  ok(s.player.x > x0 + 0.5, 'courier walks east');
  ok(s.stats.walked > 0.5, 'walked distance tracked');
  // truck must be fetched
  s.player.x = 19.5; s.player.y = 14.5;
  eq(toggleVehicle(s).ok, false, 'cannot enter a truck that is elsewhere');
  s.player.x = s.vehicle.x + 0.5; s.player.y = s.vehicle.y;
  const enter = toggleVehicle(s);
  ok(enter.ok && s.mode === 'truck', 'enter truck beside it');
  const fuel0 = s.fuel, px0 = s.player.x;
  for (let i = 0; i < 60; i++) step(s, 1, 0, 1 / 30);
  ok(s.player.x > px0 + 2, 'truck drives faster than walking');
  ok(s.fuel < fuel0, 'driving burns fuel');
  ok(s.stats.driven > 2, 'driven distance tracked');
  eq(s.vehicle.x, s.player.x, 'truck carries the courier');
  const exit = toggleVehicle(s);
  ok(exit.ok && s.mode === 'foot', 'exit truck back to foot');
  ok(distance(s.player, s.vehicle) < 1.5, 'courier steps out beside the truck');
  // empty tank crawls
  toggleVehicle(s); s.fuel = 0;
  const cx = s.player.x;
  for (let i = 0; i < 30; i++) step(s, 1, 0, 1 / 30);
  ok(s.player.x - cx < 1.2, 'dry tank crawls');
  // impassable terrain blocks
  const s2 = createGame(); startGame(s2);
  const river = s2.tiles.find((t) => t.terrain === 'river');
  s2.player.x = river.x - 0.6; s2.player.y = river.y + 0.5;
  for (let i = 0; i < 60; i++) step(s2, 1, 0, 1 / 30);
  ok(s2.player.x < river.x + 0.2, 'river stops the courier');
  ok(speedFactor(s2, river.x + 0.5, river.y + 0.5) === 0, 'river speed factor zero');
}

// --- pickup / delivery / stars / favour / next order ------------------
{
  const s = createGame(); startGame(s);
  const task = currentTask(s);
  const from = placeById(s, task.from);
  s.player.x = from.x; s.player.y = from.y;
  eq(step(s, 0, 0, 0.016), 'pickup', 'standing at pickup collects cargo');
  ok(s.carrying, 'carrying after pickup');
  eq(targetPlace(s).id, task.to, 'target switches to delivery town');
  // fold once (within par) then teleport-deliver to check settlement
  applyFold(s, 'v', 27, 'high');
  const to = placeById(s, task.to);
  s.player.x = to.x; s.player.y = to.y;
  const coins0 = s.coins;
  eq(step(s, 0, 0, 0.016), 'delivered', 'standing at destination delivers');
  eq(s.phase, 'delivered', 'settlement phase after delivery');
  ok(s.lastDelivery.stars >= 1 && s.lastDelivery.stars <= 3, 'stars awarded 1-3');
  ok(s.coins > coins0, 'delivery pays coins');
  eq(to.favor, 1, 'delivery town favour rises');
  eq(s.deliveries, 1, 'delivery counted');
  const adv = nextTask(s);
  ok(adv.ok && s.taskIndex === 1 && s.phase === 'playing', 'next order starts');
  eq(s.foldsUsed, 0, 'fold budget resets per order');
  ok(!s.carrying, 'hands empty for next pickup');
  eq(nextTask(s).ok, false, 'cannot skip an undelivered order');
}

// --- full chain to finished + grade -----------------------------------
{
  const s = createGame(); startGame(s);
  for (let i = 0; i < TASKS.length; i++) {
    const t = currentTask(s);
    const from = placeById(s, t.from);
    s.player.x = from.x; s.player.y = from.y;
    step(s, 0, 0, 0.016);
    const to = placeById(s, t.to);
    s.player.x = to.x; s.player.y = to.y;
    step(s, 0, 0, 0.016);
    if (i < TASKS.length - 1) nextTask(s);
  }
  eq(s.phase, 'finished', 'ten deliveries finish the game');
  eq(s.deliveries, 10, 'all ten delivered');
  eq(s.stars, 30, 'zero folds every order = 30 stars');
  ok(grade(s).startsWith('S'), 'perfect run grades S');
  startGame(s);
  eq(s.phase, 'playing', 'restart from finished');
  eq(s.taskIndex, 0, 'restart resets the chain');
}

// --- town rest: refill, price, favour discount ------------------------
{
  const s = createGame(); startGame(s);
  s.foldPower = 10; s.fuel = 5; s.coins = 100;
  const port = placeById(s, 'port');
  s.player.x = port.x; s.player.y = port.y;
  const r1 = restAtTown(s);
  ok(r1.ok && s.foldPower === 100 && s.fuel === 100, 'town rest refills power + fuel');
  ok(s.coins === 100 - r1.price && r1.price > 0, 'rest costs coins');
  port.favor = 5; s.coins = 100;
  const r2 = restAtTown(s);
  ok(r2.price < r1.price, 'town favour discounts resting');
  s.player.x = 19.5; s.player.y = 20.5; // open country (capital is 19.5,14.5)
  const far = s.places.every((p) => !p.town || distance(s.player, p) >= 2.2);
  if (far) eq(restAtTown(s).ok, false, 'no rest away from towns');
  s.player.x = port.x; s.player.y = port.y; s.coins = 0; port.favor = 0;
  eq(restAtTown(s).ok, false, 'cannot rest without coins');
}

// --- weather, fold-power regen, waypoints, bounds ---------------------
{
  const s = createGame(); startGame(s);
  ok(WEATHERS.length >= 4, 'weather table has variety');
  s.foldPower = 50;
  const before = s.foldPower;
  for (let i = 0; i < 60; i++) step(s, 0, 0, 1 / 30);
  ok(s.foldPower > before, 'fold-power regrows over time');
  s.weatherT = 0.01;
  step(s, 0, 0, 0.05);
  ok(s.weatherT > 10, 'weather turns and resets its timer');
  eq(addWaypoint(s, 10, 10), 1, 'waypoint plotted');
  addWaypoint(s, 12, 10);
  s.player.x = 10.2; s.player.y = 10;
  step(s, 1, 0, 0.016);
  eq(s.route.length, 1, 'reached waypoint is consumed');
  const b = sheetBounds(s);
  eq(b.w, WORLD_W, 'flat sheet bounds width');
  eq(b.h, WORLD_H, 'flat sheet bounds height');
  applyFold(s, 'v', 30, 'high');
  const b2 = sheetBounds(s);
  ok(b2.w <= WORLD_W, 'folded sheet is no wider than flat');
  // pause freezes the sim
  s.phase = 'paused';
  const px = s.player.x, tm = s.time;
  step(s, 1, 0, 1);
  eq(s.player.x, px, 'paused courier does not move');
  eq(s.time, tm, 'paused clock does not run');
}

// --- upgrade: crease combo, quest board, seasons ---------------------
{
  const s = createGame(); startGame(s);
  s.taskIndex = 8; s.carrying = true; // port -> temple, far east
  const coins0 = s.coins;
  const r1 = applyFold(s, 'v', 27, 'high');
  ok(r1.ok && r1.targetAfter < r1.targetBefore - 2, 'combo: first fold closes on temple');
  eq(s.combo, 1, 'combo starts at 1');
  const r2 = applyFold(s, 'v', 14, 'high');
  ok(r2.ok, 'combo: second fold succeeds');
  if (r2.targetAfter < r2.targetBefore - 2) {
    eq(s.combo, 2, 'combo chains to 2');
    ok(r2.comboBonus > 0 && s.coins > coins0, 'combo pays coins');
    ok(s.bestCombo >= 2, 'best combo tracked');
  }
  // combo fuse expires
  s.combo = 2; s.comboT = 0.01;
  step(s, 0, 0, 0.05);
  eq(s.combo, 0, 'combo expires when the fuse runs out');
  // unfold breaks combo
  s.combo = 3; s.comboT = 10;
  unfold(s);
  eq(s.combo, 0, 'unfold breaks the combo');
}
{
  const s = createGame(); startGame(s);
  const port = placeById(s, 'port');
  s.player.x = 19.5; s.player.y = 20.5;
  eq(acceptSideQuest(s).ok, false, 'quest board needs a town');
  s.player.x = port.x; s.player.y = port.y;
  const q = acceptSideQuest(s);
  ok(q.ok && s.sideQuest && s.sideQuest.from === 'port', 'quest board accepts in town');
  ok(s.sideQuest.to !== 'port' && s.sideQuest.reward > 0, 'side parcel has a paying destination');
  ok(SIDE_CARGO.some((c) => c.cargo === s.sideQuest.cargo), 'side cargo from the board list');
  eq(acceptSideQuest(s).ok, false, 'one side parcel at a time');
  const dest = placeById(s, s.sideQuest.to);
  const coins0 = s.coins, favor0 = dest.favor;
  s.player.x = dest.x; s.player.y = dest.y;
  // avoid main-task pickup interference: step until side delivery fires
  let ev = step(s, 0, 0, 0.016);
  if (ev !== 'side-delivered') ev = step(s, 0, 0, 0.016);
  eq(ev, 'side-delivered', 'side parcel delivers at destination');
  ok(s.coins > coins0 && dest.favor === favor0 + 1, 'side delivery pays coins + favour');
  eq(s.sideDone, 1, 'side deliveries counted');
  eq(s.sideQuest, null, 'board clears after delivery');
}
{
  const s = createGame(); startGame(s);
  eq(SEASONS.length, 4, 'four seasons');
  eq(seasonOf(s).id, 'spring', 'route starts in spring');
  s.deliveries = 2; eq(seasonOf(s).id, 'summer', 'two orders turn to summer');
  s.deliveries = 4; eq(seasonOf(s).id, 'autumn', 'four orders turn to autumn');
  s.deliveries = 6; eq(seasonOf(s).id, 'winter', 'six orders turn to winter');
  s.deliveries = 8; eq(seasonOf(s).id, 'spring', 'seasons wrap');
  ok(SEASONS.every((x) => x.tint && x.regen > 0), 'every season tints + regens');
}

// --- caravans & weather fronts 驼队与天气锋面 -------------------------
{
  const {
    FRONT_KINDS, CARGO_KINDS, MAX_CARAVANS, createFront, frontKind,
    frontStrengthAt, foldCostMultiplier, comboWindowBonus,
    travelSpeedMultiplier, advanceFront, pickRoute, pickCargo,
    createCaravanSystem, spawnCaravan, noteDiscovery, routeYield,
    caravanEta, nearestCaravan, isEscorting, foldCaravans,
    advanceTrade, tradeSummary, serializeTrade, restoreTrade,
  } = await import('../game/src/caravan.js');

  // front geometry: strongest at the heart, clear air outside the band
  const front = createFront(7);
  front.x = 20; front.kindIndex = 0; // tailwind
  eq(frontKind(front).id, 'tailwind', 'front kind lookup');
  near(frontStrengthAt(front, 20), 1, 0.001, 'front heart is full strength');
  eq(frontStrengthAt(front, 30), 0, 'clear air outside the band');
  ok(frontStrengthAt(front, 21.5) < 1 && frontStrengthAt(front, 21.5) > 0, 'band edge is partial');
  ok(foldCostMultiplier(front, 20) < 1, 'tailwind front discounts folds');
  eq(foldCostMultiplier(front, 35), 1, 'folds far from the front pay full price');
  ok(comboWindowBonus(front, 20) > 0, 'tailwind stretches the combo fuse');
  eq(comboWindowBonus(front, 35), 0, 'no fuse bonus in clear air');
  ok(travelSpeedMultiplier(front, 20) > 1, 'tailwind speeds the road');
  front.kindIndex = 2; // snow
  ok(foldCostMultiplier(front, 20) > 1, 'snow front surcharges folds');
  ok(travelSpeedMultiplier(front, 20) < 1, 'snow front slows the road');
  ok(FRONT_KINDS.length >= 4 && CARGO_KINDS.length >= 6, 'front + cargo tables have variety');

  // front advance + wrap rolls a new kind
  const walker = createFront(3);
  const x0 = walker.x;
  eq(advanceFront(walker, 10), false, 'front does not wrap mid-sheet');
  ok(walker.x > x0, 'front slides east');
  walker.x = 60;
  eq(advanceFront(walker, 1), true, 'front wraps past the eastern edge');
  eq(walker.passes, 1, 'front passes counted');

  // deterministic routes + cargo
  const s = createGame(); startGame(s);
  const r1 = pickRoute(s.places, s.seed, 5);
  const r2 = pickRoute(s.places, s.seed, 5);
  eq(r1.from.id, r2.from.id, 'route pick is deterministic (from)');
  eq(r1.to.id, r2.to.id, 'route pick is deterministic (to)');
  ok(r1.from.id !== r1.to.id && r1.from.town && r1.to.town, 'caravans run town to town');
  eq(pickCargo(s.seed, 5).id, pickCargo(s.seed, 5).id, 'cargo pick is deterministic');

  // a fresh game already has camels on the road + a log entry
  ok(s.trade && s.trade.caravans.length === 2, 'two caravans start mid-haul');
  ok(s.trade.log.length >= 1, 'discovery log opens with the front');
  ok(tradeSummary(s).includes('caravans 2'), 'HUD summary counts caravans');
  const nearOne = nearestCaravan(s.trade, s.player);
  ok(nearOne && nearOne.distance >= 0, 'nearest caravan found');
  ok(Number.isFinite(caravanEta(nearOne.caravan, s.places, s.trade.front)), 'caravan ETA is finite');
  ok(!isEscorting(nearOne.caravan, { x: -50, y: -50 }), 'far courier is not escorting');
  ok(isEscorting(nearOne.caravan, nearOne.caravan), 'standing with the camels escorts');

  // spawn cap
  const sys = createCaravanSystem(s.seed, s.places);
  while (spawnCaravan(sys, s.places, s.seed)) { /* fill the road */ }
  eq(sys.caravans.length, MAX_CARAVANS, 'caravan spawn respects the cap');
  eq(spawnCaravan(sys, s.places, s.seed), null, 'full road spawns no more');

  // discovery log: once per milestone, capped
  const before = sys.log.length;
  ok(noteDiscovery(sys, 'test-milestone', 'A test discovery.'), 'new milestone logs');
  eq(noteDiscovery(sys, 'test-milestone', 'Again.'), null, 'milestone logs only once');
  eq(sys.log.length, before + 1, 'log grew by one');

  // route yield: shortcut bonus, escort premium, spoilage
  const plain = { value: 20, flatDistance: 20, travelled: 20, escortedFor: 0, perishLeft: 0 };
  eq(routeYield(plain).total, 20, 'plain haul pays cargo value');
  const short = { ...plain, travelled: 10 };
  ok(routeYield(short).shortcut > 0 && routeYield(short).total > 20, 'fold-shortened road pays a bonus');
  const escorted = { ...plain, escortedFor: 9 };
  ok(routeYield(escorted).total > 20, 'escorted caravan pays a premium');
  const spoiled = { ...plain, perishLeft: -1 };
  ok(routeYield(spoiled).spoiled && routeYield(spoiled).total < 20, 'spoiled cargo pays scrap');

  // caravans ride the fold and unfold puts them back
  const s2 = createGame(); startGame(s2);
  const east = s2.trade.caravans[0];
  east.x = 33.5; east.y = 5.5;
  const rode = foldCaravans(s2.trade, 'v', 27, 'high', onFoldSide, mirrorPoint);
  ok(rode >= 1, 'caravan on the flap rides the fold');
  near(east.x, 20.5, 0.001, 'caravan mirrored across the crease');
  eq(east.foldsRidden, 1, 'folds ridden counted');
  const s3 = createGame(); startGame(s3);
  const camel = s3.trade.caravans[0];
  camel.x = 33.5; camel.y = 5.5;
  const foldRes = applyFold(s3, 'v', 27, 'high');
  ok(foldRes.ok && foldRes.caravansRode >= 1, 'applyFold reports caravans carried');
  ok(unfold(s3).ok, 'unfold after caravan fold succeeds');
  near(s3.trade.caravans[0].x, 33.5, 0.001, 'unfold returns the caravan to its road');

  // fold pricing feels the front through sim.foldCost
  const s4 = createGame(); startGame(s4);
  s4.trade.front.x = 20; s4.trade.front.kindIndex = 0;
  const cheap = foldCost(s4, 'v', 20, 'high');
  ok(cheap.frontMult < 1 && cheap.cost < cheap.baseCost, 'sim fold cost uses the front discount');
  s4.trade.front.kindIndex = 2;
  const dear = foldCost(s4, 'v', 20, 'high');
  ok(dear.frontMult > 1 && dear.cost > cheap.cost, 'snow front makes the same crease dearer');

  // advance: arrival pays coins, counts, and logs
  const s5 = createGame(); startGame(s5);
  const arriving = s5.trade.caravans[0];
  const dest = placeById(s5, arriving.to);
  arriving.x = dest.x + 0.4; arriving.y = dest.y;
  arriving.travelled = arriving.flatDistance / 2; // folds halved the road
  const coins0 = s5.coins;
  const events = advanceTrade(s5, 0.1);
  ok(events.some((e) => e.type === 'arrived'), 'caravan arrival event fires');
  ok(s5.coins > coins0, 'arrival dividend lands in the purse');
  eq(s5.trade.arrivals, 1, 'arrivals counted');
  ok(s5.trade.dividends > 0, 'dividends totalled');
  ok(s5.trade.milestones['first-arrival'], 'first arrival milestone logged');
  ok(!s5.trade.caravans.includes(arriving), 'arrived caravan leaves the road');

  // escort accrues while the courier walks beside a caravan
  const s6 = createGame(); startGame(s6);
  const esc = s6.trade.caravans[0];
  s6.player.x = esc.x; s6.player.y = esc.y;
  advanceTrade(s6, 1);
  ok(esc.escortedFor >= 1, 'escort time accrues beside the camels');
  ok(s6.trade.milestones['first-escort'], 'first escort milestone logged');

  // step() drives the whole system without breaking the order loop
  const s7 = createGame(); startGame(s7);
  const frontX0 = s7.trade.front.x;
  for (let i = 0; i < 30; i++) step(s7, 0, 0, 1 / 30);
  ok(s7.trade.front.x > frontX0, 'step slides the weather front');
  ok(s7.trade.caravans.every((c) => c.age > 0), 'step ages the caravans');

  // serialization round-trip + tolerant restore of old/malformed saves
  const snap = serializeTrade(s7.trade);
  const restored = restoreTrade(snap, s7.seed, s7.places);
  eq(restored.caravans.length, s7.trade.caravans.length, 'serialize/restore keeps caravans');
  eq(restored.front.x, s7.trade.front.x, 'serialize/restore keeps the front');
  const legacy = restoreTrade(null, s7.seed, s7.places);
  ok(legacy.caravans.length === 2, 'pre-system save restores a fresh road');
  const mangled = restoreTrade({ caravans: [{ x: 'east' }, null], front: { x: 999 } }, s7.seed, s7.places);
  eq(mangled.caravans.length, 0, 'malformed caravans are dropped, not crashed on');
  ok(mangled.front.x <= 60, 'restored front is clamped to the sheet');
}

console.log(`selftest: ${pass}/${pass + fail} passed`);
if (fail) process.exit(1);
