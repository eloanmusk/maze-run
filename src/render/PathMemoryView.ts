import {
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { CELL_SIZE } from '../config/constants';
import type { PathMemory } from '../game/PathMemory';
import type { Level } from '../world/Level';
import { cellCenterX, cellCenterZ } from '../world/geometry';
import { COLORS } from './palette';

const TRAIL_WIDTH = 0.28;
const DOT_RADIUS = 0.22;
const TRAIL_Y = 0.018;

/**
 * Amber trail along every passage already walked, with a dot at each visited
 * cell. Explored corridors read at a glance; unexplored ones stay clean.
 * Only new segments are uploaded each frame.
 */
export class PathMemoryView extends Group {
  private readonly strips: InstancedMesh;
  private readonly dots: InstancedMesh;
  private readonly width: number;
  private version = -1;
  private renderedEdges = 0;
  private renderedCells = 0;
  private readonly tmpMatrix = new Matrix4();
  private readonly tmpPosition = new Vector3();
  private readonly tmpScale = new Vector3();
  private readonly flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  private readonly turned = new Quaternion()
    .setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
    .multiply(this.flat);

  constructor(level: Level) {
    super();
    this.name = 'path-memory';
    const { width, height } = level.maze;
    this.width = width;
    const material = new MeshBasicMaterial({
      color: new Color(COLORS.trail),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.strips = new InstancedMesh(new PlaneGeometry(1, 1), material, width * height * 2);
    this.dots = new InstancedMesh(new CircleGeometry(DOT_RADIUS, 16), material, width * height);
    for (const mesh of [this.strips, this.dots]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      this.add(mesh);
    }
  }

  sync(memory: PathMemory): void {
    if (memory.version !== this.version) {
      this.version = memory.version;
      this.renderedEdges = 0;
      this.renderedCells = 0;
      this.strips.count = 0;
      this.dots.count = 0;
    }

    if (memory.edges.length > this.renderedEdges) {
      for (let i = this.renderedEdges; i < memory.edges.length; i++)
        this.placeStrip(i, memory.edges[i] as number);
      this.renderedEdges = memory.edges.length;
      this.strips.count = this.renderedEdges;
      this.strips.instanceMatrix.needsUpdate = true;
    }

    if (memory.cells.length > this.renderedCells) {
      for (let i = this.renderedCells; i < memory.cells.length; i++) {
        const cell = memory.cells[i] as number;
        const x = cell % this.width;
        const y = (cell - x) / this.width;
        this.tmpPosition.set(cellCenterX(x), TRAIL_Y, cellCenterZ(y));
        this.tmpScale.set(1, 1, 1);
        this.dots.setMatrixAt(i, this.tmpMatrix.compose(this.tmpPosition, this.flat, this.tmpScale));
      }
      this.renderedCells = memory.cells.length;
      this.dots.count = this.renderedCells;
      this.dots.instanceMatrix.needsUpdate = true;
    }
  }

  destroy(): void {
    this.strips.geometry.dispose();
    this.dots.geometry.dispose();
    (this.strips.material as MeshBasicMaterial).dispose();
  }

  private placeStrip(slot: number, edgeId: number): void {
    const cell = edgeId >> 1;
    const vertical = (edgeId & 1) === 1;
    const x = cell % this.width;
    const y = (cell - x) / this.width;
    const cx = cellCenterX(x) + (vertical ? 0 : CELL_SIZE / 2);
    const cz = cellCenterZ(y) + (vertical ? CELL_SIZE / 2 : 0);
    this.tmpPosition.set(cx, TRAIL_Y, cz);
    // The plane is 1 x 1; stretch it along the passage.
    this.tmpScale.set(CELL_SIZE, TRAIL_WIDTH, 1);
    this.strips.setMatrixAt(
      slot,
      this.tmpMatrix.compose(this.tmpPosition, vertical ? this.turned : this.flat, this.tmpScale),
    );
  }
}
