# TUMBLEWORKS — Gravity Workshop

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![make.fun · rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/smrfkeenam-hue/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![make.fun · reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/smrfkeenam-hue/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox you play in a browser: build structures out of
planks, balls, wheels, stone blocks and ropes, then knock them down,
blow them over, flip gravity, or watch them tumble. No libraries, no
network — a custom engine written for this game, served as static
files from `game/`.

[Competition page](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any
static server). Mouse and keyboard:

- **Grab [G]** — drag any piece around, fling it.
- **Plank [1], Steel Ball [2], Wheel [3], Stone Block [4]** — click to
  place a piece, drag to aim.
- **Rope [5]** — click two pieces (or a piece and empty space) to tie
  them together; ropes snap when overstretched.
- **Blast [B]** — click to detonate a shockwave that throws pieces.
- **Wind [W]** — hold and drag to blow a gust.
- **Eraser [E]** — click a piece to remove it.
- **Space** pauses, **G** grabs, **↑/↓ Gravity** flips the world,
  **Reset scene** reloads the current challenge, **Clear all** empties
  the workshop.

## Challenges

- **Bridge the Gap** — span the canyon so the golden ball rolls into
  the basket.
- **Topple the Tower** — knock the crown jewel off its perch with a
  blast, wind, or weight.
- **Free Build** — no goal. Build something tall, fast, or gloriously
  doomed. Includes a cart ramp and a crate pyramid with a wrecking
  ball.

## The engine

`game/src/physicsEngine.js` is a custom rigid-body engine: circles
and boxes, SAT collision, sequential impulses with rotation (effective
mass includes the lever arm, so a plank hit at its end spins instead
of gaining energy), friction, restitution, and fixed-timestep
substeps. `ropeConstraints.js` adds distance-joint ropes with a break
force. Everything else is split by job: `buildTools.js` (the toolbar
and placement), `challengeGoals.js` (win conditions and scoring),
`scenePresets.js` (the four staged scenes), `particleEffects.js`
(impact dust, trails, screen shake), `audioBlips.js` (WebAudio
thuds and pops), `materialPalette.js` (wood, steel, rubber, stone,
gold), and `gameMain.js` (input, the frame loop, rendering).

## Screenshots

Real renders of the game's own code running in headless Chrome:

1. `1-cover-bridge-gap.png` — the rope bridge, ball rolling across.
2. `2-tower-collapse.png` — the plank tower mid-collapse.
3. `3-cart-jump.png` — the wheeled sled mid-flight off the ramp.
4. `4-pyramid-smash.png` — the wrecking ball smashing the pyramid.

## License

MIT — see [LICENSE](LICENSE).
