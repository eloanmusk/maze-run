import { CELL_SIZE, EXIT, MAZE, type MazeSizeName } from '../config/constants';
import { analyzeMaze, type MazeStats } from '../maze/analysis';
import { buildCorridorMap, type CorridorMap } from '../maze/corridors';
import { dailySeed, dayNumber } from '../maze/daily';
import { generateMaze } from '../maze/generator';
import type { Maze } from '../maze/types';
import { CollisionWorld } from './CollisionWorld';
import { computeExitGate, type ExitGate } from './exitGate';
import { buildWallPieces, type WallPiece } from './geometry';
import { computeStartView, type StartView } from './startView';

export type GameMode = 'daily' | 'practice';

export interface LevelDescriptor {
  readonly mode: GameMode;
  readonly seed: number;
  readonly size: number;
  readonly dateKey?: string;
  readonly dayNumber?: number;
  readonly sizeName?: MazeSizeName;
}

/** Everything derived from one maze: built once per run, read by every system. */
export interface Level {
  readonly descriptor: LevelDescriptor;
  readonly maze: Maze;
  readonly stats: MazeStats;
  readonly corridors: CorridorMap;
  readonly exit: ExitGate;
  readonly pieces: readonly WallPiece[];
  readonly collision: CollisionWorld;
  readonly start: StartView;
}

export const dailyDescriptor = (dateKey: string): LevelDescriptor => ({
  mode: 'daily',
  seed: dailySeed(dateKey),
  size: MAZE.dailySize,
  dateKey,
  dayNumber: dayNumber(dateKey),
});

export const practiceDescriptor = (sizeName: MazeSizeName, seed: number): LevelDescriptor => ({
  mode: 'practice',
  seed,
  size: MAZE.sizes[sizeName],
  sizeName,
});

export function createLevel(descriptor: LevelDescriptor): Level {
  const maze = generateMaze({ width: descriptor.size, height: descriptor.size, seed: descriptor.seed });
  const exit = computeExitGate(maze);
  const pieces = buildWallPieces(maze, exit);
  const margin = EXIT.alcoveDepth + CELL_SIZE;
  const collision = new CollisionWorld(
    pieces.map((p) => p.box),
    {
      minX: -margin,
      minZ: -margin,
      maxX: maze.width * CELL_SIZE + margin,
      maxZ: maze.height * CELL_SIZE + margin,
    },
  );
  return {
    descriptor,
    maze,
    stats: analyzeMaze(maze),
    corridors: buildCorridorMap(maze),
    exit,
    pieces,
    collision,
    start: computeStartView(maze, collision, exit),
  };
}
