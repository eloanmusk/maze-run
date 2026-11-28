import { CELL_SIZE, EXIT, POST_SIZE } from '../config/constants';
import { DX, DY, type Direction, type Maze } from '../maze/types';
import { cellCenterX, cellCenterZ } from './geometry';

export interface Rect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The exit: an opening in the outer wall leading into a small alcove under the beacon. */
export interface ExitGate {
  readonly side: Direction;
  /** Centre of the opening, on the boundary line. */
  readonly openingX: number;
  readonly openingZ: number;
  /** Unit vector pointing out of the maze. */
  readonly outX: number;
  readonly outZ: number;
  /** Unit vector along the opening. */
  readonly tanX: number;
  readonly tanZ: number;
  readonly beaconX: number;
  readonly beaconZ: number;
  /** Reaching this area finishes the run. */
  readonly trigger: Rect;
}

export function computeExitGate(maze: Maze): ExitGate {
  const side = maze.exitSide;
  const outX = DX[side] as number;
  const outZ = DY[side] as number;
  const tanX = Math.abs(outZ);
  const tanZ = Math.abs(outX);
  const openingX = cellCenterX(maze.exit.x) + outX * (CELL_SIZE / 2);
  const openingZ = cellCenterZ(maze.exit.y) + outZ * (CELL_SIZE / 2);

  const halfWidth = CELL_SIZE / 2 - POST_SIZE / 2;
  const nearX = openingX + outX * 0.4;
  const nearZ = openingZ + outZ * 0.4;
  const farX = openingX + outX * (EXIT.alcoveDepth - 0.3);
  const farZ = openingZ + outZ * (EXIT.alcoveDepth - 0.3);
  const trigger: Rect = {
    minX: Math.min(nearX, farX) - tanX * halfWidth,
    maxX: Math.max(nearX, farX) + tanX * halfWidth,
    minZ: Math.min(nearZ, farZ) - tanZ * halfWidth,
    maxZ: Math.max(nearZ, farZ) + tanZ * halfWidth,
  };

  return {
    side,
    openingX,
    openingZ,
    outX,
    outZ,
    tanX,
    tanZ,
    beaconX: openingX + outX * (EXIT.alcoveDepth / 2),
    beaconZ: openingZ + outZ * (EXIT.alcoveDepth / 2),
    trigger,
  };
}

export const rectContains = (rect: Rect, x: number, z: number): boolean =>
  x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
