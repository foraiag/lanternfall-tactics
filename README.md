# LANTERNFALL — Carry the last light through a country of ash

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/foraiag/lanternfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/foraiag/lanternfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

A complete, original turn-based tactics game. Five lantern keepers — a
shieldbearer, a waywatcher, a firecaller, a dawnmender and a kniferunner —
cross a country of ash in three connected battles and break the Cinder
Regent's crown before the last dawn. Squad health carries between battles;
the campaign map shows the road ending at the Regent.

Serve `game/` with any static server and open it in desktop Chrome
(`node serve.ts`, then http://localhost:8080). No build step, no
dependencies, no downloaded assets, no network requests: every sprite is
Canvas 2D, every sound is procedural WebAudio, and the game plays offline.
Designed at 1280 × 800 and scaled to fit smaller windows.

## How a turn works

Initiative mixes keepers and enemies in one order strip across the top;
the gold chip is acting now. On a keeper's activation: move once (cyan
tiles, path previewed, undoable until you act), then attack, use the class
ability, or wait. Gold corner brackets mark weapon range; enemies inside
it wash red. Hovering any enemy paints its full move-and-attack threat
area and opens a damage forecast — hit chance, damage range, why (forest
cover, height, flank, mark, ward), counterattack, and a FINISHER flag when
the shot kills. Misses explain themselves in the field journal.

## The five keepers combine

- **Bram, Shieldbearer** — Shieldbreak: heavy strike, push, stun.
- **Iris, Waywatcher** — Signal arrow: piercing shot that marks (+2 damage
  taken from everyone).
- **Sol, Firecaller** — Sunburst: 13-tile blast, burn for 3 activations,
  allies protected.
- **Mara, Dawnmender** — Kindle ward: restore 10 HP, absorb 5 more.
- **Nyx, Kniferunner** — Slipknife: dash beside a distant enemy, strike +3
  with the flank bonus.

Mark a mauler, then burn the cluster around it. Stun the bulwark, then
walk Nyx behind it. Ward Bram and let him hold the gate.

## Terrain changes the plan

Forest gives cover (−18% hit taken, +1 armor) but costs 2 movement.
Heights extend ranged reach (+1 range, +2 damage, +10% hit). Basalt walls
block movement and line of sight. Deep water and cinder fissures are
impassable. Lantern shrines heal whoever starts an activation on them.
The Regent telegraphs Crown of Ruin eruptions a full activation ahead —
red crossed tiles are a positioning test, and he enrages at half health.

Win by defeating the enemy force; in Crown of Cinders, killing the Regent
ends it. Between battles living keepers recover 9 HP and fallen keepers
return with 6. Defeat retries the same battle with its starting squad.

## Controls

- **Mouse** — hover to inspect threat/forecast, click to move, attack, or
  target an ability.
- **WASD / arrows** — board cursor. **Enter** — confirm.
- **1** attack mode · **2** ability · **3** move mode.
- **Space** wait · **Backspace** undo move · **Tab** inspect keepers.
- **Esc** cancel / help · **H** or **P** help-pause · **M** mute.

## Reproducible states

`?seed=123` seeds every roll. Screenshot staging uses the real engine:
`?shot=cover&seed=7` (mid-battle, ranges + forecast), `?shot=map&seed=7`
(campaign chain + squad), `?shot=ability&seed=7` (Sunburst targeting),
`?shot=victory&seed=7` (battle won, stats + survivors).

## Source guide

One job per file: `config.js` constants and balance, `rng.js` seeded
random, `units.js` class/status tables, `maps.js` ASCII battlefields,
`engine.js` pure rules (moves, forecasts, abilities, turn order, outcome),
`ai.js` enemy plans, `art.js` terrain and class silhouettes, `render.js`
board and tactical overlays, `hud.js` DOM panels and screens, `fx.js`
motion and feedback, `audio.js` procedural sound, `input.js` mouse and
keyboard, `shots.js` screenshot staging, `main.js` the conducting shell.

`node tests/run.mjs` audits the engine: a greedy keeper bot plays 60 full
campaigns against the real enemy AI (battle 1 always winnable, the Regent
genuinely threatening), with seed determinism asserted.

## A short field guide

Mosswake Gate teaches the basics under pine cover: hold Bram at the wall
gap, let Iris shoot over him, and spend Sunburst only when two maulers
stand inside one diamond. The shrine in the middle is worth a detour —
3 HP a turn compounds across a long fight.

The Drowned Steps is a river crossing. Spitters on the far bank punish a
slow ford, so send Nyx across first to threaten them, keep Mara on the
bridge heights, and do not cluster on the crossing tiles: the stalker
arrives from the north faster than it looks.

Crown of Cinders is a boss fight with a clock. The Regent's eruption is
telegraphed a full activation ahead, so the correct play is almost always
to move out and lose the shot rather than eat 8 damage and burn. Mark him
early — every keeper's damage rises — save Shieldbreak's stun for the
turn he would erupt on your healer, and expect the enrage at half health:
+3 damage and hotter eruptions. Killing him ends the battle on the spot,
so focus fire beats clearing his court when the squad runs low.

Three habits win most fights. First, read the threat paint before ending
an activation: a keeper who finishes inside three red zones is a keeper
the ash focus-fires. Second, attack from forest or height whenever the
forecast offers it; the hit-chance swing decides more fights than raw
damage. Third, spend abilities on cooldown — a saved Sunburst is just a
smaller health bar on your own squad.
