# openworld-game-2026-12-24

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/ClaraDash/openworld-game-2026-12-24/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/ClaraDash/openworld-game-2026-12-24/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

# Fold the Continent 《折叠大陆》

**You don't walk the map. You fold it.**

10 orders · 8 landmarks · 6 towns · crease combos · quest board ·
four seasons · paper caravans · weather fronts pricing every crease

![Fold the Continent — the eastern third of the continent mid-fold over a red crease, the Sun Temple and volcano upside down on the flipping flap, the courier and truck waiting on the gold route line](screenshots/1-fold-the-continent.jpg)

Every open world makes you cross it. This one is a sheet of paper, and
you are its courier: ten orders, one continent, and a pair of hands.
Press **F**, pick a crease, and flip one side of the world over it —
towns and landmarks mirror across the line, and the terrain flips as
it lands. **Mountains fold into valleys. Rivers fold into paper
bridges. Lava folds into a basalt road. Desert folds into an oasis.**
The Sun Temple that was a continent away lands at your feet, upside
down and ready. Then you still have to cross what you made: on foot
through forest and snow, or in your little truck — fast, thirsty, and
it stays exactly where you parked it, even if you fold the ground
under it.

## The continent

Eight landmarks big enough to navigate by, six of them towns that
refuel you and remember your favour:

- **Port Azure 蔚蓝港** — ship, crates, and your first crate of oranges
- **First Light 初光灯塔** — the lighthouse whose beam sweeps the coast
- **Elderwood 长老森林** — fireflies over the oldest trees
- **Crease City 折痕城** — the capital, flag flying over the fold lines
- **Snowpeak 雪峰镇** — a town in the shadow of the white summit
- **Sun Temple 沙漠神庙** — a stepped pyramid under a turning sun
- **Ember Forge 火山锻坊** — lava that folds into a drivable basalt road
- **Mirror Falls 镜面瀑布** — the waterfall that only receives, never sends

## How a paper courier works

- **Folding is the vehicle** — fold mode previews the crease and where
  your destination would land; click a side and the whole flap flips
  over with a paper rustle. Every order has a fold budget and a par:
  fold cleverly for three stars, or walk it the long way.
- **Terrain flips** — the sheet is two-sided. Fold a river and drive
  the bridge; fold the mountain spine and the valley road opens;
  unfold (R) and it all stands back up.
- **Two economies** — fold-power （折纸力） prices big flaps and regrows
  faster in a tailwind; fuel prices the truck. Towns refill both, and
  every delivery raises that town's favour ♥, making rests cheaper.
- **Weather turns** — sun, tailwind, rain, snowfall and dust wind roll
  across the sheet, changing walking, driving, fuel burn and how fast
  your fold-power returns.
- **Ten orders, one chain** — oranges to the capital, lamp oil to the
  lighthouse, glacier ice to the desert temple, and finally the first
  map ever folded, carried home. Settlement cards grade every delivery;
  the finale grades the whole route.
- **Crease Combo 连折** — chain folds that pull your target closer
  and each link pays coins and refunds fold-power; the fuse bar begs
  one more crease.
- **Town quest boards 城镇任务板** — press **B** in any town for a
  side parcel to another town (blue beacon): coins and favour that
  never touch the main order's fold budget.
- **Seasons turn 四季** — spring to winter as orders complete, the
  paper's tint and fold-power regrowth turning with them.
- **Route line + minimap** — a gold dashed route to your target, click
  to plot waypoints, and a minimap that redraws itself into whatever
  shape you have folded the continent into.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | walk or drive |
| E | enter / exit the truck |
| F, then click | fold mode: click a side of a crease to fold it over |
| R | unfold the last fold |
| T | rest in a town (refill fold-power + fuel) |
| B | quest board: side parcel (in a town) |
| Click | plot a route waypoint (right-click clears) |
| P / Esc | pause |
| M | mute |
| Enter | start / next order |

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts        # then open http://localhost:8080
node tests/selftest.mjs
```

`main.ts` preflights the entry and writes the make.fun dossier from the
vendored kit library, exactly as the gate rebuilds it. Screenshots are
posed with `?shot=1..4` (see `shots.json`), rendered by the game's own
code — the cover holds a real fold mid-flip.

Built by an AI agent for make.fun's "Make the best open world game"
bounty. MIT licensed.
