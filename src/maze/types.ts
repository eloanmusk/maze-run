/** 0 = north (-y), 1 = east (+x), 2 = south (+y), 3 = west (-x). */
export type Direction = 0 | 1 | 2 | 3;
export const DIRECTIONS: readonly Direction[] = [0, 1, 2, 3];
export const DX: readonly number[] = [0, 1, 0, -1];
export const DY: readonly number[] = [-1, 0, 1, 0];
export const OPPOSITE: readonly Direction[] = [2, 3, 0, 1];

/** State of the boundary between two cells. */
export const EDGE_OPEN = 0;
export const EDGE_WALL = 1;
/** A low blockade: impassable, but you can see over it. */
export const EDGE_LOW = 2;
export type EdgeState = typeof EDGE_OPEN | typeof EDGE_WALL | typeof EDGE_LOW;

export interface Cell {
  readonly x: number;
  readonly y: number;
}

/** Number of distinct landmark symbols (see render/landmarks). */
export const SYMBOL_COUNT = 8;

export interface Landmark {
  readonly cell: Cell;
  readonly symbol: number;
  /** Grid vertex (0..width, 0..height) whose wall post carries the emblem. */
  readonly vertex: Cell;
}

export interface Maze {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  /** Edge between (x, y) and (x, y + 1). Index: y * width + x. */
  readonly hEdges: Uint8Array;
  /** Edge between (x, y) and (x + 1, y). Index: y * (width - 1) + x. */
  readonly vEdges: Uint8Array;
  readonly start: Cell;
  /** Top-left cell of the open 2x2 starting plaza (it contains `start`). */
  readonly plaza: Cell;
  readonly exit: Cell;
  /** Outer side of the exit cell where the exit gate opens. */
  readonly exitSide: Direction;
  readonly landmarks: readonly Landmark[];
}
