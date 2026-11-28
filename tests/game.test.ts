import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config/constants';
import { createControlFrame, type ControlFrame } from '../src/core/controls';
import { Game } from '../src/game/Game';
import { shortestPath } from '../src/maze/analysis';
import { dailyDescriptor, practiceDescriptor } from '../src/world/Level';
import { cellCenterX, cellCenterZ } from '../src/world/geometry';

const LOOK = { sensitivity: 1, invertY: false };
const DT = 1 / 60;

/** Drives the player along the shortest route using real physics and collision. */
function autopilot(game: Game, sprint: boolean, maxSeconds = 600): void {
  const level = game.level!;
  const here = game.memory.currentCell;
  const from = { x: here % level.maze.width, y: Math.floor(here / level.maze.width) };
  const path = shortestPath(level.maze, from, level.maze.exit);
  const waypoints = path.map((c) => ({ x: cellCenterX(c.x), z: cellCenterZ(c.y) }));
  waypoints.push({ x: level.exit.beaconX, z: level.exit.beaconZ });
  let next = 1;
  const controls: ControlFrame = createControlFrame();

  for (let frame = 0; frame < maxSeconds * 60 && game.state !== 'finished'; frame++) {
    const p = game.player;
    const wp = waypoints[Math.min(next, waypoints.length - 1)]!;
    const dx = wp.x - p.x;
    const dz = wp.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.6 && next < waypoints.length - 1) next++;
    const yaw = game.camera.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    controls.moveY = (dx * fx + dz * fz) / (dist || 1);
    controls.moveX = (dx * -fz + dz * fx) / (dist || 1);
    controls.sprint = sprint;
    controls.jump = false;
    controls.lookX = 0;
    controls.lookY = 0;
    game.frame(DT, controls, LOOK);
  }
}

describe('Game (headless)', () => {
  it.each(['2026-11-27', '2026-11-28', '2027-02-14'])(
    'the daily maze %s can be walked to the exit',
    (dateKey) => {
      const game = new Game();
      let finished = 0;
      game.events.on('finished', () => finished++);
      game.load(dailyDescriptor(dateKey));
      expect(game.state).toBe('ready');

      autopilot(game, true);

      expect(game.state).toBe('finished');
      expect(finished).toBe(1);
      const result = game.lastResult!;
      expect(result.timeMs).toBeGreaterThan(0);
      expect(result.efficiency).toBeGreaterThan(0.6);
      expect(result.revisits).toBe(0);
      // Every passage walked is recorded exactly once, and the trail reaches the exit cell.
      expect(game.memory.edges.length).toBe(game.memory.cellsVisited - 1);
      const exit = game.level!.maze.exit;
      expect(game.memory.isVisited(exit.y * game.level!.maze.width + exit.x)).toBe(true);
    },
  );

  it('starts the clock only on the first move', () => {
    const game = new Game();
    game.load(practiceDescriptor('small', 42));
    const idle = createControlFrame();
    idle.lookX = 40;
    for (let i = 0; i < 60; i++) game.frame(DT, idle, LOOK);
    expect(game.state).toBe('ready');
    expect(game.elapsedMs).toBe(0);

    const go = createControlFrame();
    go.moveY = 1;
    game.frame(DT, go, LOOK);
    expect(game.state).toBe('playing');
    expect(game.elapsedMs).toBeGreaterThan(0);
  });

  it('freezes while paused and resets Path Memory on restart', () => {
    const game = new Game();
    game.load(practiceDescriptor('small', 7));
    autopilot(game, false, 3);
    const visited = game.memory.cellsVisited;
    expect(visited).toBeGreaterThan(1);

    game.pause();
    const before = game.elapsedMs;
    const go = createControlFrame();
    go.moveY = 1;
    game.frame(1, go, LOOK);
    expect(game.elapsedMs).toBe(before);

    game.resume();
    game.restart();
    expect(game.memory.cellsVisited).toBe(1);
    expect(game.memory.edges).toHaveLength(0);
    expect(game.state).toBe('ready');
  });

  it('drains stamina while sprinting and regenerates it while walking', () => {
    const game = new Game();
    game.load(practiceDescriptor('large', 3));
    const sprint = createControlFrame();
    sprint.moveY = 1;
    sprint.sprint = true;
    for (let i = 0; i < 60 * 6; i++) game.frame(DT, sprint, LOOK);
    expect(game.player.stamina).toBeLessThan(PLAYER.staminaMax);
    const drained = game.player.stamina;

    const walk = createControlFrame();
    walk.moveY = 1;
    for (let i = 0; i < 60 * 3; i++) game.frame(DT, walk, LOOK);
    expect(game.player.stamina).toBeGreaterThan(drained);
  });

  it('never lets the player leave the maze through a wall', () => {
    const game = new Game();
    game.load(practiceDescriptor('medium', 11));
    const level = game.level!;
    const controls = createControlFrame();
    // Hammer in every direction, sprinting and jumping, for a while.
    for (let i = 0; i < 60 * 40; i++) {
      controls.moveY = Math.sin(i * 0.013) > 0 ? 1 : -1;
      controls.moveX = Math.cos(i * 0.007);
      controls.sprint = i % 300 < 200;
      controls.jump = i % 47 === 0;
      controls.lookX = 3;
      game.frame(DT, controls, LOOK);
      const p = game.player;
      expect(p.x).toBeGreaterThan(0);
      expect(p.z).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(level.maze.width * 4);
      expect(p.z).toBeLessThan(level.maze.height * 4);
      const probe = { x: p.x, z: p.z };
      expect(level.collision.resolveCircle(probe, PLAYER.radius - 0.01)).toBe(false);
    }
  });
});
