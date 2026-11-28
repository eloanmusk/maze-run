# MAZE RUN

**One maze. Everyone. Every day.**

MAZE RUN is a third-person 3D maze race that runs in the browser. Every player gets the same golden labyrinth each day. You can see the exit beacon from the very first frame; finding the way to it is the challenge. Your best time goes on the daily leaderboard.

Built with **TypeScript**, **three.js** and **Vite**. All art and audio are generated in code: there are no image, model or sound files.

![The MAZE RUN main menu, with the daily challenge, practice mode and the maze in the background](docs/screenshots/menu.jpg)

| The opening view: the exit beacon is always in sight                  | Sprinting along your own amber Path Memory trail                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![Opening view with the exit beacon](docs/screenshots/start-view.jpg) | ![Sprinting with the stamina bar and trail](docs/screenshots/sprint.jpg) |

---

## Features

- **Daily challenge.** A new maze every day at 00:00 UTC. The maze comes from a seed made from the date, so every player gets exactly the same layout.
- **Practice mode.** Unlimited random mazes in three sizes. Practice times don't go on the leaderboard.
- **Third-person camera.**
  - Free 360° mouse look and smooth follow.
  - The camera pulls in when a wall would block the view.
  - It never rises above the wall tops, so the maze stays hidden.
- **Visible destination.** An orange gate with a tall light beacon. For every maze, the game checks with line-of-sight tests that the beacon is in frame and unobstructed from the opening camera. If it isn't, the beacon is made taller.
- **Path Memory.** Subtle amber trails mark every passage you have already walked. Visited corridors are tracked for the results screen. Everything resets with each attempt.
- **Landmarks.** Key junctions get a unique symbol on the floor and a matching 3D emblem above the walls.
- **Wall height system.**
  - 3.6 m walls block your view.
  - 1.2 m low walls let you see over them, but you can't cross them.
  - A 4.8 m exit gate.
- **Movement.**
  - Smooth acceleration, sliding collision and jumping.
  - Sprinting uses stamina, which recovers while you walk.
  - The procedurally animated character has blended walk and run cycles.
- **Fair timing.** The clock starts on your first move and runs on real time. Pausing hides the maze completely.
- **Results.** Time, personal best, rank, distance, share of the maze explored, backtracks, route efficiency, and a shareable result.
- **Settings.** Mouse sensitivity, invert Y, field of view, compass, graphics quality, volume and player name. All are saved locally.

## Controls

| Input                   | Action                                             |
| ----------------------- | -------------------------------------------------- |
| W A S D (or arrow keys) | Move                                               |
| Mouse                   | Look around (click the view to capture the mouse)  |
| Shift                   | Sprint                                             |
| Space                   | Jump                                               |
| Esc / P                 | Pause                                              |
| R                       | Restart attempt (from the pause or results screen) |

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
```

| Script              | What it does                                |
| ------------------- | ------------------------------------------- |
| `npm run dev`       | Dev server with hot reload                  |
| `npm test`          | Unit and simulation tests (Vitest)          |
| `npm run typecheck` | Strict TypeScript check                     |
| `npm run build`     | Typecheck and production build into `dist/` |
| `npm run preview`   | Serve the production build                  |
| `npm run format`    | Format the code with Prettier               |

## Deploying

The build uses relative paths, so `dist/` works from any static host or sub-path.

**GitHub Pages:** push to `main`, then in the repository go to _Settings → Pages → Source_ and choose **GitHub Actions**. The included workflow (`.github/workflows/deploy.yml`) tests, builds and publishes the game on every push to `main`. A separate CI workflow runs typecheck, tests and build on every pull request.

## Global leaderboard

Out of the box, scores are stored **on the player's device**. A static site has no server for a shared leaderboard. To make it global, deploy any small API that implements:

```
GET  /scores?date=YYYY-MM-DD&limit=50
     -> [{ "name": "Ava", "timeMs": 83456, "dateKey": "2026-11-28", "submittedAt": 1764288000000 }, ...]

POST /scores
     { "name", "timeMs", "dateKey", "submittedAt", "seed", "version" }
     -> { "rank": 3, "bestMs": 83456, "improved": true }
```

The server should keep only each player's best time per day. Then build with its URL:

```bash
VITE_LEADERBOARD_URL=https://your-api.example.com npm run build
```

(See `.env.example`.) The client switches to the global leaderboard automatically and falls back gracefully if the API is unreachable.

> **Note on fairness:** times submitted by a browser can always be forged. A production leaderboard should validate submissions on the server, for example with rate limits, sanity bounds (a run can't be faster than the shortest route at sprint speed), and, ideally, server-side replay of recorded inputs.

## Architecture

```
src/
├── main.ts                 Entry: WebGL check, start the App
├── app/
│   ├── App.ts              Composition root and flow: menu → run → results
│   └── stores.ts           Settings, player name, daily progress and streaks
├── config/constants.ts     All tuning values (sizes, speeds, camera, heights)
├── core/                   Engine plumbing, no game rules
│   ├── GameLoop.ts         requestAnimationFrame loop, fully stoppable
│   ├── controls.ts         Device-independent ControlFrame / ControlSource
│   ├── KeyboardMouseSource.ts
│   ├── PointerLock.ts
│   ├── Emitter.ts          Typed events
│   └── storage.ts          Safe localStorage wrapper
├── maze/                   Pure maze logic: no DOM, no 3D
│   ├── generator.ts        Seeded DFS, start plaza, loops, low walls, landmarks
│   ├── analysis.ts         BFS, shortest path, maze statistics
│   ├── corridors.ts        Corridor segmentation for Path Memory
│   ├── daily.ts            UTC date key, puzzle number, daily seed
│   └── grid.ts, types.ts
├── world/                  Physical layout derived from a maze
│   ├── geometry.ts         Wall boxes: one source for physics AND rendering
│   ├── CollisionWorld.ts   Grid-indexed circle collision and raycasts
│   ├── cameraRig.ts        Camera distance solver (height band + occlusion)
│   ├── startView.ts        Proves the exit beacon is visible from the start
│   ├── exitGate.ts         Exit opening, alcove and finish trigger
│   └── Level.ts            Builds everything for one run
├── game/                   Simulation: headless and fully testable
│   ├── Game.ts             State machine, fixed-step physics, race clock
│   ├── Player.ts           Movement, stamina, jump, collision response
│   ├── CameraController.ts Third-person orbit camera
│   └── PathMemory.ts       Visited cells, corridors and passages
├── render/                 three.js: reads game state, never writes it
│   ├── GameRenderer.ts     Scene, lights, shadows, quality levels
│   ├── MazeView.ts         Instanced walls (one draw call per wall type)
│   ├── ExitView.ts         Gate, portal and beacon shader
│   ├── LandmarkView.ts     Floor glyphs and floating emblems
│   ├── PathMemoryView.ts   Instanced amber trail, updated incrementally
│   ├── CharacterView.ts    Procedural character and animation
│   ├── Sky.ts, textures.ts, palette.ts
├── leaderboard/            LeaderboardService interface + Local / HTTP backends
├── audio/AudioEngine.ts    Synthesised WebAudio sound
├── ui/                     DOM screens and HUD
└── styles/main.css
tests/                      Vitest suites
```

**Data flow:** `ControlSource` feeds a `ControlFrame` to `Game.frame()`. The `Game` steps the `Player` at a fixed 120 Hz against the `CollisionWorld`, updates `PathMemory` and the camera, and emits events. `App` routes those events to the UI, audio and storage. `GameRenderer` draws the state, interpolating between physics steps.

### Maze generation

1. **Randomized depth-first search** carves a perfect maze from a seeded PRNG (mulberry32). A penalty for long straight runs and occasional branching from older cells avoid long, repetitive corridors.
2. **Start plaza.** The start corner opens into a 2×2 plaza so the opening camera has room to frame the exit.
3. **Loops.** Extra openings add alternative routes. They never create another open 2×2 room.
4. **Low walls.** A share of the remaining walls become low blockades. They replace solid walls, so connectivity can't change and no route becomes impossible.
5. **Landmarks.** Junctions are chosen by farthest-point sampling so they spread across the maze. Each gets a unique symbol.
6. **Quality gate.** Every maze must be fully connected, have a long enough solution, enough dead ends and at least one loop. If not, it is regenerated deterministically.
7. **Visibility guarantee.** The opening camera is searched over pitch angles. The beacon is then sized so that it rises clearly into view over the walls. The test suite checks this for a full year of daily mazes.

### Performance

- **Instanced rendering:** walls, posts, caps, low walls and trail markers are a handful of draw calls.
- **Shadows follow the player:** the sun's shadow frustum covers only the player's surroundings.
- **Collision queries:**
  - A uniform grid means each query only visits nearby walls.
  - Query de-duplication by stamp means no allocation per frame.
- **Physics:**
  - Fixed-step at 120 Hz, with interpolation for smooth rendering at any refresh rate.
  - Movement is sub-stepped, so the player can't tunnel through walls.
- **Pausing stops the render loop** entirely.
- **Quality levels:** High, Medium and Low (no shadows, 1× resolution) for weaker GPUs.

## Testing

`npm test` runs:

- **Maze generation:**
  - The same seed gives the same maze.
  - Mazes are connected and solvable, with loops, dead ends, junctions and low walls.
  - Landmarks are unique.
  - There is no open 2×2 room apart from the start plaza.
- **Exit visibility** for **366 consecutive daily mazes** and many practice mazes.
- **Collision:**
  - Push-out, no tunnelling and sliding along walls.
  - The camera never goes above the wall tops and never clips into geometry.
- **Headless gameplay:**
  - An autopilot walks the shortest route with real physics and must finish.
  - The clock only starts on the first move.
  - Pausing freezes time.
  - Stamina drains and regenerates.
  - A chaotic input run never leaves the maze.
- **Leaderboard and progress:**
  - Only the best time counts.
  - Rankings and streaks are correct.
  - Bad saved data is handled safely.

## Roadmap

- Touch controls (the `ControlSource` interface is ready for a virtual joystick)
- A reference leaderboard server with input-replay validation
- Ghost replay of your best run
- Accessibility: colour-blind palette for landmarks, remappable keys
