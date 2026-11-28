import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Texture,
} from 'three';
import { CAP_HEIGHT, CELL_SIZE } from '../config/constants';
import type { Box, PieceKind } from '../world/geometry';
import type { Level } from '../world/Level';
import { COLORS } from './palette';
import { createFloorTexture, createWallTexture } from './textures';

const CAP_OVERHANG = 0.06;

/**
 * Static maze geometry. Every wall kind is one InstancedMesh (one draw call),
 * built from the same boxes the physics uses.
 */
export class MazeView extends Group {
  private readonly textures: Texture[] = [];

  constructor(level: Level) {
    super();
    this.name = 'maze';
    const wallTexture = createWallTexture();
    const floorTexture = createFloorTexture();
    this.textures.push(wallTexture, floorTexture);

    const material = (color: string, map?: Texture, roughness = 0.88) =>
      new MeshStandardMaterial({ color: new Color(color), map: map ?? null, roughness, metalness: 0 });

    const byKind = new Map<PieceKind, Box[]>();
    for (const piece of level.pieces) {
      const list = byKind.get(piece.kind) ?? [];
      list.push(piece.box);
      byKind.set(piece.kind, list);
    }

    const solids: [PieceKind, MeshStandardMaterial][] = [
      ['wall', material(COLORS.wall, wallTexture)],
      ['post', material(COLORS.post, wallTexture)],
      ['outer', material(COLORS.outer, wallTexture)],
      ['low', material(COLORS.low, wallTexture)],
      ['exit', material(COLORS.exitDark, wallTexture, 0.75)],
    ];
    for (const [kind, mat] of solids) {
      const boxes = byKind.get(kind);
      if (boxes?.length) this.add(this.instanced(boxes, mat, false));
    }

    // Caps: a lighter trim along every wall top gives the geometry a finished edge.
    const tallBoxes = [
      ...(byKind.get('wall') ?? []),
      ...(byKind.get('post') ?? []),
      ...(byKind.get('outer') ?? []),
    ];
    this.add(this.instanced(tallBoxes, material(COLORS.cap, undefined, 0.7), true));
    const lowBoxes = byKind.get('low') ?? [];
    if (lowBoxes.length) this.add(this.instanced(lowBoxes, material(COLORS.lowCap, undefined, 0.6), true));

    // Floor: one plane, one tile texture repeated per cell.
    const { width, height } = level.maze;
    floorTexture.repeat.set(width, height);
    const floor = new Mesh(
      new PlaneGeometry(width * CELL_SIZE, height * CELL_SIZE),
      material(COLORS.floor, floorTexture, 0.95),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((width * CELL_SIZE) / 2, 0, (height * CELL_SIZE) / 2);
    floor.receiveShadow = true;
    this.add(floor);

    // Surrounding ground (seen only through the exit gate and at the horizon).
    const ground = new Mesh(new PlaneGeometry(1200, 1200), material(COLORS.ground, undefined, 1));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((width * CELL_SIZE) / 2, -0.02, (height * CELL_SIZE) / 2);
    ground.receiveShadow = true;
    this.add(ground);
  }

  destroy(): void {
    this.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const m of materials) m.dispose();
      }
    });
    for (const t of this.textures) t.dispose();
  }

  private instanced(boxes: Box[], material: MeshStandardMaterial, caps: boolean): InstancedMesh {
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), material, boxes.length);
    const matrix = new Matrix4();
    const position = new Vector3();
    const scale = new Vector3();
    const rotation = new Quaternion();
    boxes.forEach((b, i) => {
      const sx = b.maxX - b.minX;
      const sz = b.maxZ - b.minZ;
      if (caps) {
        position.set((b.minX + b.maxX) / 2, b.maxY + CAP_HEIGHT / 2, (b.minZ + b.maxZ) / 2);
        scale.set(sx + CAP_OVERHANG, CAP_HEIGHT, sz + CAP_OVERHANG);
      } else {
        position.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
        scale.set(sx, b.maxY - b.minY, sz);
      }
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}
