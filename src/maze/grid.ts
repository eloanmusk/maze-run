import { DX, DY, EDGE_OPEN, EDGE_WALL, type Direction, type EdgeState, type Maze } from './types';

type EdgeGrid = Pick<Maze, 'width' | 'height' | 'hEdges' | 'vEdges'>;

export const inBounds = (m: EdgeGrid, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < m.width && y < m.height;

export const cellIndex = (m: EdgeGrid, x: number, y: number): number => y * m.width + x;

/** Locates the storage slot for the edge leaving (x, y) in `dir`, or null on the boundary. */
export function edgeSlot(
  m: EdgeGrid,
  x: number,
  y: number,
  dir: Direction,
): { array: Uint8Array; index: number } | null {
  const nx = x + (DX[dir] as number);
  const ny = y + (DY[dir] as number);
  if (!inBounds(m, x, y) || !inBounds(m, nx, ny)) return null;
  if (dir === 1 || dir === 3) {
    const left = Math.min(x, nx);
    return { array: m.vEdges, index: y * (m.width - 1) + left };
  }
  const top = Math.min(y, ny);
  return { array: m.hEdges, index: top * m.width + x };
}

/** State of the edge leaving (x, y) in `dir`. The boundary counts as a wall. */
export function edgeState(m: EdgeGrid, x: number, y: number, dir: Direction): EdgeState {
  const slot = edgeSlot(m, x, y, dir);
  return slot ? (slot.array[slot.index] as EdgeState) : EDGE_WALL;
}

export function setEdge(m: EdgeGrid, x: number, y: number, dir: Direction, state: EdgeState): void {
  const slot = edgeSlot(m, x, y, dir);
  if (slot) slot.array[slot.index] = state;
}

export const isPassable = (m: EdgeGrid, x: number, y: number, dir: Direction): boolean =>
  edgeState(m, x, y, dir) === EDGE_OPEN;

export function degree(m: EdgeGrid, x: number, y: number): number {
  let count = 0;
  for (let d = 0 as Direction; d < 4; d++) if (isPassable(m, x, y, d as Direction)) count++;
  return count;
}

/**
 * Edges that meet at grid vertex (vx, vy), as [state, isBoundary] pairs.
 * A vertex has a wall post when any of them is solid.
 */
export function vertexEdges(m: EdgeGrid, vx: number, vy: number): EdgeState[] {
  const states: EdgeState[] = [];
  // Horizontal edges on line y = vy, to the left and right of the vertex.
  for (const cx of [vx - 1, vx]) {
    if (cx < 0 || cx >= m.width) continue;
    if (vy === 0 || vy === m.height) states.push(EDGE_WALL);
    else states.push(edgeState(m, cx, vy - 1, 2));
  }
  // Vertical edges on line x = vx, above and below the vertex.
  for (const cy of [vy - 1, vy]) {
    if (cy < 0 || cy >= m.height) continue;
    if (vx === 0 || vx === m.width) states.push(EDGE_WALL);
    else states.push(edgeState(m, vx - 1, cy, 1));
  }
  return states;
}

export const vertexHasWall = (m: EdgeGrid, vx: number, vy: number): boolean =>
  vertexEdges(m, vx, vy).some((s) => s !== EDGE_OPEN);
