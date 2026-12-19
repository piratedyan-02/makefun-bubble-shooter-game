[![make.fun](https://make.fun/badge/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71.svg)](https://make.fun/bounty/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71)
[![Rank](https://make.fun/badge/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71/piratedyan-02/makefun-bubble-shooter-game/rank.svg)](https://make.fun/bounty/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71)
[![Reward](https://make.fun/badge/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71/piratedyan-02/makefun-bubble-shooter-game/reward.svg)](https://make.fun/bounty/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71)

# Prism Pop

Entry for the make.fun bounty **"Best Bubble-Shooter Arcade Game"**
($2, https://make.fun/bounty/u-doanhung-best-bubble-shooter-arcade-game-de3d8a71),
by @piratedyan-02.

A bubble-shooter with a bank-shot heart. The dotted aim line previews one
wall bounce, so the best play is rarely the straight one: thread a ball off
the side wall, match 3+ of a colour to pop them, and cut whole clusters off
from the ceiling so they drop for 100 points a ball. Combos multiply
consecutive pops — but every 6 shots the ceiling pushes a fresh row down,
so greedy setups die young. Clear the board to advance a level; let the
stack cross the danger line and the run is buried.

Special balls keep the risk-reward sharp: **prism** balls are wild and
match any colour, **bomb** balls blast everything within 2 hexes. Colours
also carry glyphs (◆ ▲ ● ■ ★) for colour-blind play. Synthesised Web Audio
feedback, aurora backdrop, particle bursts, screen shake on blasts — no
assets, no library, no network request, runs fully offline.

## Play

Serve the `game/` folder with any static server (ES modules need http) and
open it in a desktop browser:

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000/
```

- **Mouse** aim (dotted line = one wall bounce), **click** fire
- **← / →** fine aim, **Space** fire
- **C** swap loaded ball with the next one
- **P** pause, **M** mute, **R** restart

Scoring: 50 per popped ball × combo multiplier (×1, ×1.5, ×2, …),
100 per dropped ball, level-clear bonus 500 × level.

## Structure

- `game/index.html` + `game/style.css` — stage shell
- `game/src/board.js` — pure hex-board logic (seeded boards, match groups,
  floating-cluster detection, bomb blasts, ceiling pushes), unit-testable
  in Node
- `game/src/audio.js` — synthesised sound bank
- `game/src/game.js` — rendering, input, projectile physics, game states

## Screenshots

`screenshots/` holds four real renders from headless Chrome at 1280×480,
staged deterministically via `?shot=title|aim|pop|power`: title over the
cluster, a bank-shot aim line, a combo pop with a falling cluster, and a
bomb in flight on level 3.

## Entry program

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `MAKEFUN_OUTPUT_DIR` (default `/output`) and writes
`dossier.json` with the vendored `vendor/makefun-game.ts`, copied unchanged
from the bounty kit:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
