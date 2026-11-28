import { cellIndex, degree, isPassable } from './grid';
import { DX, DY, EDGE_OPEN, type Cell, type Direction, type Maze } from './types';

/** Breadth-first distances (in cells) from `from`. Unreachable cells are -1. */
export function bfsDistances(maze: Maze, from: Cell): Int32Array {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = new Int32Array(maze.width * maze.height);
  let head = 0;
  let tail = 0;
  const startIndex = cellIndex(maze, from.x, from.y);
  dist[startIndex] = 0;
  queue[tail++] = startIndex;
  while (head < tail) {
    const index = queue[head++] as number;
    const x = index % maze.width;
    const y = (index - x) / maze.width;
    for (let d = 0; d < 4; d++) {
      if (!isPassable(maze, x, y, d as Direction)) continue;
      const next = cellIndex(maze, x + (DX[d] as number), y + (DY[d] as number));
      if (dist[next] !== -1) continue;
      dist[next] = (dist[index] as number) + 1;
      queue[tail++] = next;
    }
  }
  return dist;
}

/** One shortest route from `a` to `b` (inclusive), or an empty array if none exists. */
export function shortestPath(maze: Maze, a: Cell, b: Cell): Cell[] {
  const dist = bfsDistances(maze, b);
  if ((dist[cellIndex(maze, a.x, a.y)] as number) < 0) return [];
  const path: Cell[] = [a];
  let { x, y } = a;
  while (x !== b.x || y !== b.y) {
    const here = dist[cellIndex(maze, x, y)] as number;
    for (let d = 0; d < 4; d++) {
      if (!isPassable(maze, x, y, d as Direction)) continue;
      const nx = x + (DX[d] as number);
      const ny = y + (DY[d] as number);
      if (dist[cellIndex(maze, nx, ny)] === here - 1) {
        x = nx;
        y = ny;
        break;
      }
    }
    path.push({ x, y });
  }
  return path;
}

export interface MazeStats {
  readonly cells: number;
  readonly reachable: number;
  readonly openEdges: number;
  /** Independent cycles: openEdges - (cells - 1) for a connected maze. */
  readonly loops: number;
  readonly deadEnds: number;
  readonly junctions: number;
  readonly lowWalls: number;
  readonly solutionLength: number;
}

export function analyzeMaze(maze: Maze): MazeStats {
  const cells = maze.width * maze.height;
  const dist = bfsDistances(maze, maze.start);
  let reachable = 0;
  for (const d of dist) if (d >= 0) reachable++;

  let openEdges = 0;
  let lowWalls = 0;
  for (const edges of [maze.hEdges, maze.vEdges]) {
    for (const e of edges) {
      if (e === EDGE_OPEN) openEdges++;
      else if (e === 2) lowWalls++;
    }
  }

  let deadEnds = 0;
  let junctions = 0;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const deg = degree(maze, x, y);
      if (deg === 1) deadEnds++;
      else if (deg >= 3) junctions++;
    }
  }

  return {
    cells,
    reachable,
    openEdges,
    loops: openEdges - (cells - 1),
    deadEnds,
    junctions,
    lowWalls,
    solutionLength: (dist[cellIndex(maze, maze.exit.x, maze.exit.y)] as number) + 1,
  };
}
