import { cellIndex, degree, isPassable } from './grid';
import { DX, DY, type Direction, type Maze } from './types';

/**
 * Splits the maze into corridors (chains of cells with exactly two openings)
 * and nodes (junctions and dead ends, one id each). Path Memory tracks these.
 */
export interface CorridorMap {
  /** Segment id for every cell. */
  readonly ids: Int32Array;
  readonly count: number;
  /** 1 for junction / dead-end cells. */
  readonly isNode: Uint8Array;
}

export function buildCorridorMap(maze: Maze): CorridorMap {
  const total = maze.width * maze.height;
  const ids = new Int32Array(total).fill(-1);
  const isNode = new Uint8Array(total);
  let count = 0;

  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (degree(maze, x, y) !== 2) isNode[cellIndex(maze, x, y)] = 1;
    }
  }

  const stack: number[] = [];
  for (let start = 0; start < total; start++) {
    if (ids[start] !== -1) continue;
    const id = count++;
    ids[start] = id;
    if (isNode[start]) continue;
    // Flood through connected corridor cells only.
    stack.push(start);
    while (stack.length > 0) {
      const index = stack.pop() as number;
      const x = index % maze.width;
      const y = (index - x) / maze.width;
      for (let d = 0; d < 4; d++) {
        if (!isPassable(maze, x, y, d as Direction)) continue;
        const next = cellIndex(maze, x + (DX[d] as number), y + (DY[d] as number));
        if (ids[next] !== -1 || isNode[next]) continue;
        ids[next] = id;
        stack.push(next);
      }
    }
  }
  return { ids, count, isNode };
}
