// Fold the Continent 《折叠大陆》 — make.fun best-open-world-game entry
// (Node 22, standard library only).
//
// You don't walk the map. You fold it. You are a courier with ten orders
// across one paper continent — port, lighthouse, elderwood, snowpeak,
// desert temple, volcano forge. The continent itself is the vehicle:
// enter fold mode, pick a crease, and flip one side of the world over
// it. Landmarks mirror across the line and terrain flips as it lands —
// mountains become valleys, rivers become paper bridges, lava becomes
// a basalt road — so the Sun Temple can arrive at your feet. Then walk
// or drive the folded route within the order's fold budget, spending
// fold-power and fuel, watching the weather turn and towns remember
// your favour.
//
// The game is game/ as plain static files (no build step, no network).
// This program preflights the entry, copies game/ and screenshots/ to
// /output (MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json
// with buildDossier from the vendored kit library, exactly as the gate
// rebuilds it.
//
// Play locally:  node serve.ts   then open http://localhost:8080
// Hand in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const ENTRY = {
  title: 'Fold the Continent',
  mechanism: "You don't walk the map. You fold it: flip one side of the paper continent over a crease so far landmarks land at your feet and terrain flips — mountains to valleys, rivers to bridges — then walk or drive the folded route.",
  landmarks: ['Port Azure', 'First Light lighthouse', 'Elderwood', 'Crease City', 'Snowpeak', 'Sun Temple', 'Ember Forge volcano', 'Mirror Falls'],
  controls: 'WASD/arrows walk or drive, E enter/exit truck, F fold mode then click a side of a crease to fold it over, R unfold, T rest in town, B quest board, click plots a route waypoint, P pause, M mute, Enter start/next order',
  systems: 'crease combo chains, town quest-board side parcels, four seasons, caravans and weather fronts with fold-price bands, escort dividends and a discovery log, crease folding with mirrored landmarks and flipped terrain, per-order fold budget + par stars, fold-power and fuel economies, five weathers, town favour discounts, ten-order delivery chain, route line + waypoints, minimap of the folded sheet, synthesized paper-rustle sound',
};

// The caravan/weather-front module is pure logic imported by sim.js;
// preflight verifies it shipped with the entry and still exports the
// surface sim and render depend on, so a half-copied game/ folder
// fails here instead of in the player's browser.
const TRADE_MODULE = {
  path: 'game/src/caravan.js',
  version: 'caravans-weather/1',
  exports: [
    'createCaravanSystem', 'advanceTrade', 'foldCaravans',
    'foldCostMultiplier', 'comboWindowBonus', 'serializeTrade',
    'restoreTrade', 'frontKind', 'frontStrengthAt', 'isEscorting',
  ],
};

function checkTradeModule(problems: string[]): void {
  const modulePath = join(here, TRADE_MODULE.path);
  if (!existsSync(modulePath)) {
    problems.push(`${TRADE_MODULE.path} is missing; caravans cannot depart`);
    return;
  }
  const source = readFileSync(modulePath, 'utf8');
  if (!source.includes(TRADE_MODULE.version)) {
    problems.push(`${TRADE_MODULE.path} does not declare ${TRADE_MODULE.version}`);
  }
  for (const name of TRADE_MODULE.exports) {
    if (!new RegExp(`export function ${name}\\b`).test(source)) {
      problems.push(`${TRADE_MODULE.path} no longer exports ${name}`);
    }
  }
  const simSource = readFileSync(join(here, 'game/src/sim.js'), 'utf8');
  if (!simSource.includes("from './caravan.js'")) {
    problems.push('game/src/sim.js does not import the caravan module');
  }
}

function listFiles(dir: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(dir, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found;
}

/** Fail loudly before copying if the entry would break the gate. */
function preflight(): void {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  const gameFiles = existsSync(gameDir) ? listFiles(gameDir) : [];
  if (gameFiles.length === 0) problems.push('game/ is empty');
  let gameBytes = 0;
  for (const rel of gameFiles) {
    const path = join(gameDir, rel);
    gameBytes += statSync(path).size;
    if (/\.(html|css|js)$/.test(rel)) {
      const text = readFileSync(path, 'utf8').replace(/data:[^"]+/g, 'data:');
      if (/fetch\(|XMLHttpRequest|WebSocket|https?:\/\//.test(text)) {
        problems.push(`game/${rel} reaches for the network; the continent folds offline`);
      }
    }
  }
  if (gameBytes > 48 * 1024 * 1024) problems.push(`game/ is ${gameBytes} bytes, over the 48 MiB cap`);
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name)).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} images; the gate wants 3 or 4`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes, over the 256 KiB cap`);
  }
  if (!existsSync(join(here, 'LICENSE'))) problems.push('LICENSE is missing');
  checkTradeModule(problems);
  if (problems.length) {
    console.error('main.ts: preflight refused this entry:');
    for (const problem of problems) console.error('  ' + problem);
    process.exit(1);
  }
  console.log(`Fold the Continent: ${ENTRY.mechanism}`);
  console.log(`landmarks: ${ENTRY.landmarks.join(' · ')}`);
  console.log(`controls: ${ENTRY.controls}`);
  console.log(`systems: ${ENTRY.systems}`);
  console.log(`preflight ok: ${gameFiles.length} game files, ${shots.length} screenshots (${shots.join(', ')})`);
  console.log(`trade system: ${TRADE_MODULE.version} (${TRADE_MODULE.path}, ${TRADE_MODULE.exports.length} exports verified)`);
}

preflight();
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written: ${Buffer.byteLength(dossier)} bytes`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
