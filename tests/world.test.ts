import { describe, expect, it } from 'vitest';
import { CAMERA, CELL_SIZE, PLAYER, WALL_HEIGHT } from '../src/config/constants';
import { dailyDescriptor, practiceDescriptor } from '../src/world/Level';
import { createLevel } from '../src/world/Level';
import { CollisionWorld } from '../src/world/CollisionWorld';
import { solveCameraDistance, orbitDirection } from '../src/world/cameraRig';
import { rectContains } from '../src/world/exitGate';

const DAY = 86_400_000;
const dateKeys = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.parse('2026-11-27T00:00:00Z') + i * DAY).toISOString().slice(0, 10),
  );

describe('exit visibility guarantee', () => {
  it.each(dateKeys(366))('the beacon is visible from the start on %s', (dateKey) => {
    const level = createLevel(dailyDescriptor(dateKey));
    expect(level.start.verified).toBe(true);
  });

  it.each(['small', 'medium', 'large'] as const)('holds for practice size %s', (size) => {
    for (let seed = 1; seed <= 40; seed++) {
      expect(createLevel(practiceDescriptor(size, seed * 7919)).start.verified).toBe(true);
    }
  });
});

describe('level layout', () => {
  it('starts the player in open space facing the beacon', () => {
    const level = createLevel(dailyDescriptor('2026-11-27'));
    const p = { x: level.start.x, z: level.start.z };
    expect(level.collision.resolveCircle(p, PLAYER.radius)).toBe(false);
  });

  it('has a reachable exit trigger just beyond the outer wall', () => {
    const level = createLevel(dailyDescriptor('2026-11-27'));
    const { exit } = level;
    const x = exit.openingX + exit.outX * 1.5;
    const z = exit.openingZ + exit.outZ * 1.5;
    expect(rectContains(exit.trigger, x, z)).toBe(true);
    const p = { x, z };
    expect(level.collision.resolveCircle(p, PLAYER.radius)).toBe(false);
  });
});

describe('CollisionWorld', () => {
  const wall = { minX: 0, maxX: 0.4, minY: 0, maxY: 3.6, minZ: -4, maxZ: 4 };
  const world = new CollisionWorld([wall], { minX: -10, minZ: -10, maxX: 10, maxZ: 10 });

  it('pushes a circle out of a wall', () => {
    const p = { x: 0.3, z: 0 };
    expect(world.resolveCircle(p, 0.35)).toBe(true);
    expect(p.x).toBeCloseTo(0.75, 5);
  });

  it('cannot be tunnelled through when moving in small steps', () => {
    const p = { x: -1, z: 0 };
    for (let i = 0; i < 100; i++) {
      p.x += 0.06;
      world.resolveCircle(p, 0.35);
    }
    expect(p.x).toBeLessThanOrEqual(-0.35 + 1e-6);
  });

  it('slides along a wall instead of sticking', () => {
    const p = { x: -0.35, z: 0 };
    for (let i = 0; i < 20; i++) {
      p.x += 0.05;
      p.z += 0.05;
      world.resolveCircle(p, 0.35);
    }
    expect(p.z).toBeCloseTo(1, 5);
    expect(p.x).toBeCloseTo(-0.35, 5);
  });

  it('raycasts and tests line of sight', () => {
    expect(world.raycast(-2, 1, 0, 1, 0, 0, 10)).toBeCloseTo(2, 5);
    expect(world.segmentClear(-2, 1, 0, 2, 1, 0)).toBe(false);
    expect(world.segmentClear(-2, 5, 0, 2, 5, 0)).toBe(true);
  });
});

describe('camera rig', () => {
  const level = createLevel(dailyDescriptor('2026-11-27'));

  it('never rises above the wall tops (the maze stays hidden)', () => {
    const target = { x: level.start.x, y: CAMERA.targetHeight, z: level.start.z };
    const dir = { x: 0, y: 0, z: 0 };
    for (let pitch = CAMERA.minPitch; pitch <= CAMERA.maxPitch; pitch += 0.05) {
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.3) {
        const d = solveCameraDistance(level.collision, target, yaw, pitch);
        orbitDirection(yaw, pitch, dir);
        const y = target.y + dir.y * d;
        expect(y).toBeLessThanOrEqual(CAMERA.maxHeight + 1e-6);
        expect(y).toBeLessThan(WALL_HEIGHT);
        expect(y).toBeGreaterThanOrEqual(CAMERA.minHeight - 1e-6);
      }
    }
  });

  it('stops in front of walls instead of clipping through them', () => {
    const target = { x: level.start.x, y: CAMERA.targetHeight, z: level.start.z };
    const dir = { x: 0, y: 0, z: 0 };
    for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.2) {
      const d = solveCameraDistance(level.collision, target, yaw, 0.1);
      orbitDirection(yaw, 0.1, dir);
      const steps = 20;
      for (let i = 1; i <= steps; i++) {
        const t = (d * i) / steps;
        const p = { x: target.x + dir.x * t, z: target.z + dir.z * t };
        expect(level.collision.resolveCircle(p, CAMERA.collisionRadius * 0.9)).toBe(false);
      }
      expect(d).toBeLessThanOrEqual(CELL_SIZE * 2);
    }
  });
});
