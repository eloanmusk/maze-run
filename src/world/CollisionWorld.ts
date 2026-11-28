import { CELL_SIZE } from '../config/constants';
import type { Box } from './geometry';

export interface Point2 {
  x: number;
  z: number;
}

export interface Bounds {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
}

const RESOLVE_PASSES = 3;
const EPSILON = 1e-9;

/**
 * Static collision geometry with a uniform grid index. Queries visit only the
 * boxes near the area of interest and allocate nothing.
 */
export class CollisionWorld {
  private readonly cells: number[][];
  private readonly cols: number;
  private readonly rows: number;
  private readonly stamp: Uint32Array;
  private queryId = 0;
  private readonly candidates: number[] = [];

  constructor(
    readonly boxes: readonly Box[],
    private readonly bounds: Bounds,
  ) {
    this.cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / CELL_SIZE));
    this.rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / CELL_SIZE));
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    this.stamp = new Uint32Array(boxes.length);
    boxes.forEach((box, index) => {
      this.forEachCell(box.minX, box.minZ, box.maxX, box.maxZ, (cell) => cell.push(index));
    });
  }

  /**
   * Pushes a circle (the player's footprint) out of every wall it overlaps.
   * Pushing out along the nearest-point normal slides smoothly along walls and
   * around corners without snagging. Returns true on contact.
   */
  resolveCircle(p: Point2, radius: number): boolean {
    let touched = false;
    for (let pass = 0; pass < RESOLVE_PASSES; pass++) {
      let moved = false;
      this.gather(p.x - radius, p.z - radius, p.x + radius, p.z + radius);
      for (const index of this.candidates) {
        const box = this.boxes[index] as Box;
        const cx = p.x < box.minX ? box.minX : p.x > box.maxX ? box.maxX : p.x;
        const cz = p.z < box.minZ ? box.minZ : p.z > box.maxZ ? box.maxZ : p.z;
        const dx = p.x - cx;
        const dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        touched = true;
        moved = true;
        if (d2 > EPSILON) {
          const d = Math.sqrt(d2);
          const push = (radius - d) / d;
          p.x += dx * push;
          p.z += dz * push;
        } else {
          // Centre is inside the box: leave by the shallowest side.
          const left = p.x - box.minX + radius;
          const right = box.maxX - p.x + radius;
          const near = p.z - box.minZ + radius;
          const far = box.maxZ - p.z + radius;
          const min = Math.min(left, right, near, far);
          if (min === left) p.x -= left;
          else if (min === right) p.x += right;
          else if (min === near) p.z -= near;
          else p.z += far;
        }
      }
      if (!moved) break;
    }
    return touched;
  }

  /**
   * Distance along a normalised ray to the first box surface (boxes grown by
   * `inflate`), capped at `maxDistance`.
   */
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDistance: number,
    inflate = 0,
  ): number {
    const ex = ox + dx * maxDistance;
    const ez = oz + dz * maxDistance;
    this.gather(
      Math.min(ox, ex) - inflate,
      Math.min(oz, ez) - inflate,
      Math.max(ox, ex) + inflate,
      Math.max(oz, ez) + inflate,
    );
    let nearest = maxDistance;
    for (const index of this.candidates) {
      const b = this.boxes[index] as Box;
      const t = rayBox(ox, oy, oz, dx, dy, dz, b, inflate, nearest);
      if (t < nearest) nearest = t;
    }
    return nearest;
  }

  /** True if nothing solid lies between the two points. */
  segmentClear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const length = Math.hypot(dx, dy, dz);
    if (length < EPSILON) return true;
    return this.raycast(ax, ay, az, dx / length, dy / length, dz / length, length) >= length - 1e-6;
  }

  private gather(minX: number, minZ: number, maxX: number, maxZ: number): void {
    this.candidates.length = 0;
    this.queryId = (this.queryId + 1) >>> 0;
    if (this.queryId === 0) {
      this.stamp.fill(0);
      this.queryId = 1;
    }
    this.forEachCell(minX, minZ, maxX, maxZ, (cell) => {
      for (const index of cell) {
        if (this.stamp[index] === this.queryId) continue;
        this.stamp[index] = this.queryId;
        this.candidates.push(index);
      }
    });
  }

  private forEachCell(
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    visit: (cell: number[]) => void,
  ): void {
    const c0 = Math.max(0, Math.floor((minX - this.bounds.minX) / CELL_SIZE));
    const c1 = Math.min(this.cols - 1, Math.floor((maxX - this.bounds.minX) / CELL_SIZE));
    const r0 = Math.max(0, Math.floor((minZ - this.bounds.minZ) / CELL_SIZE));
    const r1 = Math.min(this.rows - 1, Math.floor((maxZ - this.bounds.minZ) / CELL_SIZE));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) visit(this.cells[r * this.cols + c] as number[]);
    }
  }
}

/** Slab test against an inflated box. Returns the entry distance, or Infinity on a miss. */
function rayBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  b: Box,
  inflate: number,
  maxT: number,
): number {
  let tMin = 0;
  let tMax = maxT;

  if (Math.abs(dx) < EPSILON) {
    if (ox < b.minX - inflate || ox > b.maxX + inflate) return Infinity;
  } else {
    let t1 = (b.minX - inflate - ox) / dx;
    let t2 = (b.maxX + inflate - ox) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return Infinity;
  }

  if (Math.abs(dy) < EPSILON) {
    if (oy < b.minY - inflate || oy > b.maxY + inflate) return Infinity;
  } else {
    let t1 = (b.minY - inflate - oy) / dy;
    let t2 = (b.maxY + inflate - oy) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return Infinity;
  }

  if (Math.abs(dz) < EPSILON) {
    if (oz < b.minZ - inflate || oz > b.maxZ + inflate) return Infinity;
  } else {
    let t1 = (b.minZ - inflate - oz) / dz;
    let t2 = (b.maxZ + inflate - oz) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return Infinity;
  }
  return tMin;
}
