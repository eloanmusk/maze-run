import { MAZE } from '../config/constants';
import { createRng, hashString, shuffle, type Rng } from '../utils/random';
import { analyzeMaze } from './analysis';
import { cellIndex, degree, edgeState, inBounds, setEdge, vertexHasWall } from './grid';
import {
  DX,
  DY,
  EDGE_LOW,
  EDGE_OPEN,
  EDGE_WALL,
  SYMBOL_COUNT,
  type Cell,
  type Direction,
  type Landmark,
  type Maze,
} from './types';

export interface MazeOptions {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly loopFactor?: number;
  readonly lowWallFactor?: number;
  readonly landmarkCount?: number;
}

interface Draft {
  width: number;
  height: number;
  hEdges: Uint8Array;
  vEdges: Uint8Array;
}

interface EdgeRef {
  x: number;
  y: number;
  dir: Direction;
}

const MAX_ATTEMPTS = 8;

/**
 * Deterministic maze generation.
 *
 * 1. Randomized depth-first search carves a perfect maze (one route between
 *    any two cells). A straight-line penalty and occasional branching from
 *    older cells avoid long, repetitive corridors.
 * 2. The start corner opens into a 2x2 plaza, giving the camera room for the
 *    opening view of the exit. Extra openings then add loops and alternative
 *    routes, never creating any other open 2x2 room.
 * 3. Some remaining solid walls become low blockades: impassable but see-over,
 *    so connectivity cannot change.
 * 4. Junctions far apart from each other get unique landmark symbols.
 * 5. The result is checked for quality and regenerated (deterministically)
 *    if it falls short.
 */
export function generateMaze(options: MazeOptions): Maze {
  let fallback: Maze | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const variantSeed = attempt === 0 ? options.seed : hashString(`${options.seed}:${attempt}`);
    const maze = buildMaze(options, variantSeed);
    if (meetsQuality(maze)) return maze;
    fallback ??= maze;
  }
  return fallback as Maze;
}

function meetsQuality(maze: Maze): boolean {
  const stats = analyzeMaze(maze);
  return (
    stats.reachable === stats.cells &&
    stats.solutionLength >= (maze.width + maze.height) * 1.3 &&
    stats.deadEnds >= Math.max(maze.width, maze.height) &&
    stats.loops >= 1
  );
}

function buildMaze(options: MazeOptions, seed: number): Maze {
  const rng = createRng(seed);
  const { width, height } = options;
  const draft: Draft = {
    width,
    height,
    hEdges: new Uint8Array(width * (height - 1)).fill(EDGE_WALL),
    vEdges: new Uint8Array((width - 1) * height).fill(EDGE_WALL),
  };

  const corners: Cell[] = [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: width - 1, y: height - 1 },
    { x: 0, y: height - 1 },
  ];
  const cornerIndex = Math.floor(rng() * 4);
  const start = corners[cornerIndex] as Cell;
  const exit = corners[(cornerIndex + 2) % 4] as Cell;

  // Plaza first: carving outward from it can never close another 2x2 room.
  const plaza = openPlaza(draft, start);
  carvePassages(draft, rng, plaza);
  addLoops(draft, rng, Math.round(width * height * (options.loopFactor ?? MAZE.loopFactor)));
  addLowWalls(draft, rng, options.lowWallFactor ?? MAZE.lowWallFactor);

  const exitSides: Direction[] = [exit.y === 0 ? 0 : 2, exit.x === 0 ? 3 : 1];
  const exitSide = exitSides[Math.floor(rng() * 2)] as Direction;
  const landmarks = placeLandmarks(draft, rng, start, exit, options.landmarkCount ?? MAZE.landmarkCount);

  return { ...draft, seed: options.seed, start, plaza, exit, exitSide, landmarks };
}

/** Carves outward from the (already open) 2x2 plaza whose top-left cell is `plaza`. */
function carvePassages(draft: Draft, rng: Rng, plaza: Cell): void {
  const { width, height } = draft;
  const visited = new Uint8Array(width * height);
  const runDir = new Int8Array(width * height).fill(-1);
  const runLength = new Uint8Array(width * height);
  const stack: number[] = [];

  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ] as const) {
    const index = cellIndex(draft, plaza.x + dx, plaza.y + dy);
    visited[index] = 1;
    stack.push(index);
  }

  const options: Direction[] = [];
  const weights: number[] = [];
  while (stack.length > 0) {
    const pick = rng() < MAZE.branchChance ? Math.floor(rng() * stack.length) : stack.length - 1;
    const current = stack[pick] as number;
    const x = current % width;
    const y = (current - x) / width;

    options.length = 0;
    weights.length = 0;
    let totalWeight = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + (DX[d] as number);
      const ny = y + (DY[d] as number);
      if (!inBounds(draft, nx, ny) || visited[cellIndex(draft, nx, ny)]) continue;
      const straight = runDir[current] === d && (runLength[current] as number) >= 2;
      const weight = straight ? MAZE.straightWeight : 1;
      options.push(d as Direction);
      weights.push(weight);
      totalWeight += weight;
    }

    if (options.length === 0) {
      stack.splice(pick, 1);
      continue;
    }

    let roll = rng() * totalWeight;
    let chosen = options[options.length - 1] as Direction;
    for (let i = 0; i < options.length; i++) {
      roll -= weights[i] as number;
      if (roll < 0) {
        chosen = options[i] as Direction;
        break;
      }
    }

    setEdge(draft, x, y, chosen, EDGE_OPEN);
    const next = cellIndex(draft, x + (DX[chosen] as number), y + (DY[chosen] as number));
    visited[next] = 1;
    runDir[next] = chosen;
    runLength[next] = runDir[current] === chosen ? Math.min(255, (runLength[current] as number) + 1) : 1;
    stack.push(next);
  }
}

/** Opens the 2x2 square in the start corner. Returns its top-left cell. */
function openPlaza(draft: Draft, start: Cell): Cell {
  const x = start.x === 0 ? 0 : start.x - 1;
  const y = start.y === 0 ? 0 : start.y - 1;
  setEdge(draft, x, y, 1, EDGE_OPEN);
  setEdge(draft, x, y + 1, 1, EDGE_OPEN);
  setEdge(draft, x, y, 2, EDGE_OPEN);
  setEdge(draft, x + 1, y, 2, EDGE_OPEN);
  return { x, y };
}

function internalEdges(draft: Draft, state: number): EdgeRef[] {
  const edges: EdgeRef[] = [];
  for (let y = 0; y < draft.height; y++) {
    for (let x = 0; x < draft.width; x++) {
      if (x + 1 < draft.width && edgeState(draft, x, y, 1) === state) edges.push({ x, y, dir: 1 });
      if (y + 1 < draft.height && edgeState(draft, x, y, 2) === state) edges.push({ x, y, dir: 2 });
    }
  }
  return edges;
}

function squareIsOpen(draft: Draft, sx: number, sy: number): boolean {
  if (sx < 0 || sy < 0 || sx + 1 >= draft.width || sy + 1 >= draft.height) return false;
  return (
    edgeState(draft, sx, sy, 1) === EDGE_OPEN &&
    edgeState(draft, sx, sy + 1, 1) === EDGE_OPEN &&
    edgeState(draft, sx, sy, 2) === EDGE_OPEN &&
    edgeState(draft, sx + 1, sy, 2) === EDGE_OPEN
  );
}

function opensRoom(draft: Draft, edge: EdgeRef): boolean {
  setEdge(draft, edge.x, edge.y, edge.dir, EDGE_OPEN);
  const squares: [number, number][] =
    edge.dir === 1
      ? [
          [edge.x, edge.y - 1],
          [edge.x, edge.y],
        ]
      : [
          [edge.x - 1, edge.y],
          [edge.x, edge.y],
        ];
  const open = squares.some(([sx, sy]) => squareIsOpen(draft, sx, sy));
  setEdge(draft, edge.x, edge.y, edge.dir, EDGE_WALL);
  return open;
}

function addLoops(draft: Draft, rng: Rng, target: number): void {
  let added = 0;
  for (const edge of shuffle(rng, internalEdges(draft, EDGE_WALL))) {
    if (added >= target) break;
    if (opensRoom(draft, edge)) continue;
    setEdge(draft, edge.x, edge.y, edge.dir, EDGE_OPEN);
    added++;
  }
}

function addLowWalls(draft: Draft, rng: Rng, factor: number): void {
  const candidates = shuffle(rng, internalEdges(draft, EDGE_WALL));
  const count = Math.round(candidates.length * factor);
  for (let i = 0; i < count; i++) {
    const edge = candidates[i] as EdgeRef;
    setEdge(draft, edge.x, edge.y, edge.dir, EDGE_LOW);
  }
}

function placeLandmarks(draft: Draft, rng: Rng, start: Cell, exit: Cell, wanted: number): Landmark[] {
  const count = Math.min(wanted, SYMBOL_COUNT);
  const junctions: Cell[] = [];
  for (let y = 0; y < draft.height; y++) {
    for (let x = 0; x < draft.width; x++) {
      if (degree(draft, x, y) < 3) continue;
      const nearStart = Math.max(Math.abs(x - start.x), Math.abs(y - start.y)) <= 2;
      const nearExit = Math.max(Math.abs(x - exit.x), Math.abs(y - exit.y)) <= 1;
      if (!nearStart && !nearExit) junctions.push({ x, y });
    }
  }

  // Farthest-point sampling spreads landmarks across the whole maze.
  const minSpacing = Math.max(3, Math.floor(Math.min(draft.width, draft.height) / 5));
  const chosen: Cell[] = [];
  const distanceTo = (a: Cell, b: Cell) => Math.hypot(a.x - b.x, a.y - b.y);
  while (chosen.length < count && junctions.length > 0) {
    let bestIndex = -1;
    let bestScore = -1;
    for (let i = 0; i < junctions.length; i++) {
      const cell = junctions[i] as Cell;
      const nearest =
        chosen.length === 0 ? distanceTo(cell, start) : Math.min(...chosen.map((c) => distanceTo(cell, c)));
      // Tiny seeded jitter breaks ties without bias toward the scan order.
      const score = nearest + rng() * 0.01;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    if (bestIndex < 0 || (chosen.length > 0 && bestScore < minSpacing)) break;
    chosen.push(junctions.splice(bestIndex, 1)[0] as Cell);
  }

  const symbols = shuffle(
    rng,
    Array.from({ length: SYMBOL_COUNT }, (_, i) => i),
  );
  const landmarks: Landmark[] = [];
  for (const cell of chosen) {
    const vertices: Cell[] = [
      { x: cell.x, y: cell.y },
      { x: cell.x + 1, y: cell.y },
      { x: cell.x, y: cell.y + 1 },
      { x: cell.x + 1, y: cell.y + 1 },
    ].filter((v) => vertexHasWall(draft, v.x, v.y));
    if (vertices.length === 0) continue;
    landmarks.push({
      cell,
      symbol: symbols[landmarks.length] as number,
      vertex: vertices[Math.floor(rng() * vertices.length)] as Cell,
    });
  }
  return landmarks;
}
