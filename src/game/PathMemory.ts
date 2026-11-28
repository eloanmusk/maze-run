import { isPassable } from '../maze/grid';
import { DX, DY, type Direction } from '../maze/types';
import { cellAt } from '../world/geometry';
import type { Level } from '../world/Level';

/**
 * PATH MEMORY: records every cell and corridor the player has entered during
 * the current attempt, plus the exact passages walked. The renderer turns the
 * passages into subtle amber trail markings.
 */
export class PathMemory {
  /** Passages walked, in order. Edge id = lowerCell * 2 + (vertical ? 1 : 0). */
  readonly edges: number[] = [];
  /** Cells entered, in order of first visit. */
  readonly cells: number[] = [];
  cellsVisited = 0;
  corridorsVisited = 0;
  revisits = 0;
  /** Changes whenever the memory is cleared, so views know to rebuild. */
  version = 0;

  private level: Level | null = null;
  private visitedCells = new Uint8Array(0);
  private visitedCorridors = new Uint8Array(0);
  private walkedEdges = new Uint8Array(0);
  private landmarkAt = new Int8Array(0);
  private current = -1;

  reset(level: Level): void {
    const { maze, corridors } = level;
    const total = maze.width * maze.height;
    this.level = level;
    this.visitedCells = new Uint8Array(total);
    this.visitedCorridors = new Uint8Array(corridors.count);
    this.walkedEdges = new Uint8Array(total * 2);
    this.landmarkAt = new Int8Array(total).fill(-1);
    for (const l of maze.landmarks) this.landmarkAt[l.cell.y * maze.width + l.cell.x] = l.symbol;
    this.edges.length = 0;
    this.cells.length = 0;
    this.cellsVisited = 0;
    this.corridorsVisited = 0;
    this.revisits = 0;
    this.current = -1;
    this.version++;
  }

  get currentCell(): number {
    return this.current;
  }

  /**
   * Call with the player's position. Returns the landmark symbol when the
   * player has just stepped into a landmark junction, otherwise -1.
   */
  update(worldX: number, worldZ: number): number {
    const level = this.level;
    if (!level) return -1;
    const { maze, corridors } = level;
    const cx = cellAt(worldX);
    const cy = cellAt(worldZ);
    if (cx < 0 || cy < 0 || cx >= maze.width || cy >= maze.height) return -1;
    const index = cy * maze.width + cx;
    if (index === this.current) return -1;

    if (this.current >= 0) this.recordPassage(this.current, index);
    this.current = index;

    if (this.visitedCells[index]) {
      this.revisits++;
    } else {
      this.visitedCells[index] = 1;
      this.cells.push(index);
      this.cellsVisited++;
    }
    const corridor = corridors.ids[index] as number;
    if (!this.visitedCorridors[corridor]) {
      this.visitedCorridors[corridor] = 1;
      this.corridorsVisited++;
    }
    return this.landmarkAt[index] as number;
  }

  isVisited(cellIndex: number): boolean {
    return this.visitedCells[cellIndex] === 1;
  }

  private recordPassage(from: number, to: number): void {
    const maze = (this.level as Level).maze;
    const fx = from % maze.width;
    const fy = (from - fx) / maze.width;
    for (let d = 0; d < 4; d++) {
      if (fx + (DX[d] as number) + (fy + (DY[d] as number)) * maze.width !== to) continue;
      if (!isPassable(maze, fx, fy, d as Direction)) return;
      const low = Math.min(from, to);
      const id = low * 2 + (Math.abs(to - from) === 1 ? 0 : 1);
      if (!this.walkedEdges[id]) {
        this.walkedEdges[id] = 1;
        this.edges.push(id);
      }
      return;
    }
  }
}
