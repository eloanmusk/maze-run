import { describe, expect, it } from 'vitest';
import { MAZE } from '../src/config/constants';
import { analyzeMaze, shortestPath } from '../src/maze/analysis';
import { buildCorridorMap } from '../src/maze/corridors';
import { dailySeed, dayNumber, msUntilNextDay, previousDateKey, utcDateKey } from '../src/maze/daily';
import { generateMaze } from '../src/maze/generator';
import { degree, edgeState, isPassable } from '../src/maze/grid';
import { DX, DY, EDGE_OPEN, SYMBOL_COUNT, type Direction } from '../src/maze/types';

const SIZES = [MAZE.sizes.small, MAZE.dailySize, MAZE.sizes.large];
const SEEDS = Array.from({ length: 40 }, (_, i) => (i + 1) * 2654435761);

describe('daily seed', () => {
  it('uses the UTC calendar date', () => {
    expect(utcDateKey(new Date('2026-11-27T23:59:59Z'))).toBe('2026-11-27');
    expect(utcDateKey(new Date('2026-11-28T00:00:00Z'))).toBe('2026-11-28');
  });

  it('is stable per date and different between dates', () => {
    expect(dailySeed('2026-11-27')).toBe(dailySeed('2026-11-27'));
    expect(dailySeed('2026-11-27')).not.toBe(dailySeed('2026-11-28'));
  });

  it('numbers days from the epoch', () => {
    expect(dayNumber('2026-01-01')).toBe(1);
    expect(dayNumber('2026-01-31')).toBe(31);
    expect(previousDateKey('2026-03-01')).toBe('2026-02-28');
  });

  it('counts down to the next UTC midnight', () => {
    expect(msUntilNextDay(Date.parse('2026-11-27T23:00:00Z'))).toBe(3_600_000);
  });
});

describe('generateMaze', () => {
  it('is deterministic: the same seed gives the same maze', () => {
    const a = generateMaze({ width: 21, height: 21, seed: 12345 });
    const b = generateMaze({ width: 21, height: 21, seed: 12345 });
    expect(a).toEqual(b);
    const c = generateMaze({ width: 21, height: 21, seed: 12346 });
    expect(c.hEdges).not.toEqual(a.hEdges);
  });

  describe.each(SIZES)('size %i', (size) => {
    it.each(SEEDS)('is connected, solvable and varied (seed %i)', (seed) => {
      const maze = generateMaze({ width: size, height: size, seed });
      const stats = analyzeMaze(maze);

      expect(stats.reachable).toBe(stats.cells);
      expect(stats.solutionLength).toBeGreaterThanOrEqual(size * 2 - 1);
      expect(stats.loops).toBeGreaterThan(0);
      expect(stats.deadEnds).toBeGreaterThan(0);
      expect(stats.junctions).toBeGreaterThan(0);
      expect(stats.lowWalls).toBeGreaterThan(0);

      const path = shortestPath(maze, maze.start, maze.exit);
      expect(path[0]).toEqual(maze.start);
      expect(path.at(-1)).toEqual(maze.exit);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!;
        const b = path[i]!;
        const dir = [0, 1, 2, 3].find((d) => a.x + DX[d]! === b.x && a.y + DY[d]! === b.y) as Direction;
        expect(isPassable(maze, a.x, a.y, dir)).toBe(true);
      }
    });
  });

  it('opens a 2x2 plaza at the start and no other 2x2 room', () => {
    for (const seed of SEEDS) {
      const m = generateMaze({ width: 21, height: 21, seed });
      for (let y = 0; y + 1 < m.height; y++) {
        for (let x = 0; x + 1 < m.width; x++) {
          const open =
            edgeState(m, x, y, 1) === EDGE_OPEN &&
            edgeState(m, x, y + 1, 1) === EDGE_OPEN &&
            edgeState(m, x, y, 2) === EDGE_OPEN &&
            edgeState(m, x + 1, y, 2) === EDGE_OPEN;
          const isPlaza = x === m.plaza.x && y === m.plaza.y;
          expect(open).toBe(isPlaza);
        }
      }
    }
  });

  it('puts start and exit in opposite corners with the gate on an outer side', () => {
    for (const seed of SEEDS) {
      const m = generateMaze({ width: 21, height: 21, seed });
      expect(Math.abs(m.start.x - m.exit.x)).toBe(20);
      expect(Math.abs(m.start.y - m.exit.y)).toBe(20);
      const nx = m.exit.x + DX[m.exitSide]!;
      const ny = m.exit.y + DY[m.exitSide]!;
      expect(nx < 0 || ny < 0 || nx >= 21 || ny >= 21).toBe(true);
    }
  });

  it('places spread-out landmarks with unique symbols on junctions', () => {
    for (const seed of SEEDS) {
      const m = generateMaze({ width: 21, height: 21, seed });
      expect(m.landmarks.length).toBeGreaterThanOrEqual(4);
      const symbols = m.landmarks.map((l) => l.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
      for (const l of m.landmarks) {
        expect(l.symbol).toBeLessThan(SYMBOL_COUNT);
        expect(degree(m, l.cell.x, l.cell.y)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('buildCorridorMap', () => {
  it('groups two-way cells into corridors and gives nodes their own ids', () => {
    const maze = generateMaze({ width: 21, height: 21, seed: 99 });
    const map = buildCorridorMap(maze);
    expect(map.count).toBeGreaterThan(1);
    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        const index = y * maze.width + x;
        expect(map.ids[index]).toBeGreaterThanOrEqual(0);
        if (map.isNode[index]) continue;
        // A corridor cell shares its id with every corridor neighbour it opens onto.
        for (let d = 0; d < 4; d++) {
          if (!isPassable(maze, x, y, d as Direction)) continue;
          const n = (y + DY[d]!) * maze.width + x + DX[d]!;
          if (!map.isNode[n]) expect(map.ids[n]).toBe(map.ids[index]);
        }
      }
    }
  });
});
