# Aurora Ridge GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Trellisy/aurora-ridge-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Trellisy/aurora-ridge-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete, original top-down racing game that runs offline in a desktop browser from static files. Pick one of four cars, beat three AI rivals around the Aurora Ridge coastal circuit — a long start straight, a fast kink, a tight hairpin and an S-curve through the pines — over 3 laps. Brake early for the hairpin: the grass is slow, and drifting lays down tyre marks.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network requests, no dependencies.

## How to play

- **W / ↑** accelerate, **S / ↓** brake and reverse, **A D / ← →** steer
- Steer hard at speed to drift (tyre marks, extra slide, a little speed lost)
- **P** pause, **R** restart, **1–4** or click to pick a car on the title screen
- Off the asphalt you slow down hard; the lap only counts after you pass the quarter, half and three-quarter marks, so there is no shortcut across the grass
- The HUD shows lap, position, speed in km/h, race time, best lap and a live minimap; the finish line is the checkered band on the start straight

## What is inside

- `game/index.html` — the page; `game/src/main.js` — boot and the game loop
- `game/src/track.js` — the circuit (Catmull-Rom spline centreline)
- `game/src/physics.js` — arcade car physics, drift, collisions, lap counting
- `game/src/ai.js` — the three AI drivers, with a rubber band that keeps the field close
- `game/src/race.js` — grid, timing and race state
- `game/src/render.js` — canvas drawing, HUD, minimap, title and results screens
- `game/src/input.js` — keyboard and mouse; `game/src/audio.js` — synthesised engine, skid and countdown sounds (WebAudio, no files)
- `game/src/shots.js` — the four staged screenshot scenes (`?shot=start|race|overtake|finish&seed=N`)
- `main.ts` — the make.fun entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

Screenshots are real renders of the game's own code, staged deterministically with `?shot=…&seed=1` (see `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=2qf8b1fh&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
