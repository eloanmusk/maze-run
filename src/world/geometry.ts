import {
  CELL_SIZE,
  EXIT,
  LOW_WALL_HEIGHT,
  OUTER_WALL_HEIGHT,
  POST_SIZE,
  WALL_HEIGHT,
  WALL_THICKNESS,
} from '../config/constants';
import { edgeState, vertexEdges } from '../maze/grid';
import { EDGE_LOW, EDGE_OPEN, EDGE_WALL, type EdgeState, type Maze } from '../maze/types';
import type { ExitGate } from './exitGate';

export interface Box {
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
}

export type PieceKind = 'wall' | 'low' | 'outer' | 'post' | 'exit';

export interface WallPiece {
  readonly kind: PieceKind;
  readonly box: Box;
}

export const cellCenterX = (x: number): number => (x + 0.5) * CELL_SIZE;
export const cellCenterZ = (y: number): number => (y + 0.5) * CELL_SIZE;
export const cellAt = (worldCoordinate: number): number => Math.floor(worldCoordinate / CELL_SIZE);

const heightFor = (state: EdgeState): number => (state === EDGE_LOW ? LOW_WALL_HEIGHT : WALL_HEIGHT);

function makeBox(cx: number, cz: number, sizeX: number, sizeZ: number, height: number): Box {
  return {
    minX: cx - sizeX / 2,
    maxX: cx + sizeX / 2,
    minY: 0,
    maxY: height,
    minZ: cz - sizeZ / 2,
    maxZ: cz + sizeZ / 2,
  };
}

/**
 * Turns the edge grid into solid boxes. The same list drives collision,
 * camera occlusion, visibility checks and rendering, so what you see is
 * exactly what blocks you.
 */
export function buildWallPieces(maze: Maze, gate: ExitGate): WallPiece[] {
  const pieces: WallPiece[] = [];
  const C = CELL_SIZE;
  const T = WALL_THICKNESS;
  const span = C - POST_SIZE;
  const { width, height } = maze;

  // Internal walls and low blockades (posts fill the corners).
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x + 1 < width) {
        const state = edgeState(maze, x, y, 1);
        if (state !== EDGE_OPEN) {
          pieces.push({
            kind: state === EDGE_LOW ? 'low' : 'wall',
            box: makeBox((x + 1) * C, cellCenterZ(y), T, span, heightFor(state)),
          });
        }
      }
      if (y + 1 < height) {
        const state = edgeState(maze, x, y, 2);
        if (state !== EDGE_OPEN) {
          pieces.push({
            kind: state === EDGE_LOW ? 'low' : 'wall',
            box: makeBox(cellCenterX(x), (y + 1) * C, span, T, heightFor(state)),
          });
        }
      }
    }
  }

  // Outer boundary, with an opening at the exit gate.
  const isExitEdge = (x: number, y: number, side: number) =>
    x === maze.exit.x && y === maze.exit.y && side === maze.exitSide;
  for (let x = 0; x < width; x++) {
    if (!isExitEdge(x, 0, 0))
      pieces.push({ kind: 'outer', box: makeBox(cellCenterX(x), 0, span, T, OUTER_WALL_HEIGHT) });
    if (!isExitEdge(x, height - 1, 2))
      pieces.push({ kind: 'outer', box: makeBox(cellCenterX(x), height * C, span, T, OUTER_WALL_HEIGHT) });
  }
  for (let y = 0; y < height; y++) {
    if (!isExitEdge(0, y, 3))
      pieces.push({ kind: 'outer', box: makeBox(0, cellCenterZ(y), T, span, OUTER_WALL_HEIGHT) });
    if (!isExitEdge(width - 1, y, 1))
      pieces.push({ kind: 'outer', box: makeBox(width * C, cellCenterZ(y), T, span, OUTER_WALL_HEIGHT) });
  }

  // Posts at every grid vertex that touches a wall.
  for (let vy = 0; vy <= height; vy++) {
    for (let vx = 0; vx <= width; vx++) {
      const states = vertexEdges(maze, vx, vy);
      if (!states.some((s) => s !== EDGE_OPEN)) continue;
      const boundary = vx === 0 || vy === 0 || vx === width || vy === height;
      const postHeight = boundary
        ? OUTER_WALL_HEIGHT
        : states.includes(EDGE_WALL)
          ? WALL_HEIGHT
          : LOW_WALL_HEIGHT;
      pieces.push({ kind: 'post', box: makeBox(vx * C, vy * C, POST_SIZE, POST_SIZE, postHeight) });
    }
  }

  // Exit alcove: two side walls and a back wall beyond the opening.
  const depth = EXIT.alcoveDepth;
  const half = C / 2;
  for (const sign of [-1, 1]) {
    const cx = gate.openingX + gate.tanX * sign * half + gate.outX * (depth / 2);
    const cz = gate.openingZ + gate.tanZ * sign * half + gate.outZ * (depth / 2);
    const sizeAlongOut = depth + T;
    pieces.push({
      kind: 'exit',
      box: makeBox(
        cx,
        cz,
        gate.outX !== 0 ? sizeAlongOut : T,
        gate.outZ !== 0 ? sizeAlongOut : T,
        OUTER_WALL_HEIGHT,
      ),
    });
  }
  const backX = gate.openingX + gate.outX * depth;
  const backZ = gate.openingZ + gate.outZ * depth;
  pieces.push({
    kind: 'exit',
    box: makeBox(backX, backZ, gate.outX !== 0 ? T : C + T, gate.outZ !== 0 ? T : C + T, OUTER_WALL_HEIGHT),
  });

  return pieces;
}
