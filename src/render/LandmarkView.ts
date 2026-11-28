import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  BoxGeometry,
  type Texture,
} from 'three';
import { CELL_SIZE, WALL_HEIGHT } from '../config/constants';
import type { Level } from '../world/Level';
import { cellCenterX, cellCenterZ } from '../world/geometry';
import { COLORS, SYMBOL_COLORS } from './palette';
import { createGlyphTexture } from './textures';

function polygonShape(points: [number, number][]): Shape {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return shape;
}

function emblemGeometry(symbol: number): BufferGeometry {
  const extrude = (shape: Shape) => {
    const geometry = new ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    });
    geometry.center();
    return geometry;
  };
  switch (symbol) {
    case 0:
      return new SphereGeometry(0.42, 24, 16);
    case 1:
      return new ConeGeometry(0.5, 0.85, 3);
    case 2:
      return new BoxGeometry(0.62, 0.62, 0.62);
    case 3:
      return new OctahedronGeometry(0.52);
    case 4:
      return new TorusGeometry(0.36, 0.12, 12, 32);
    case 5:
      return new CylinderGeometry(0.42, 0.42, 0.5, 6);
    case 6: {
      const t = 0.15;
      const r = 0.45;
      return extrude(
        polygonShape([
          [-t, r],
          [t, r],
          [t, t],
          [r, t],
          [r, -t],
          [t, -t],
          [t, -r],
          [-t, -r],
          [-t, -t],
          [-r, -t],
          [-r, t],
          [-t, t],
        ]),
      );
    }
    default: {
      const points: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 0.5 : 0.22;
        points.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return extrude(polygonShape(points));
    }
  }
}

/**
 * Landmark junctions: a coloured symbol on the floor, and the matching 3D
 * emblem floating above a nearby wall post. The emblems rise above the wall
 * tops, so they double as distant points of reference.
 */
export class LandmarkView extends Group {
  private readonly emblems: Mesh[] = [];
  private readonly textures: Texture[] = [];

  constructor(level: Level) {
    super();
    this.name = 'landmarks';
    const pedestalGeometry = new CylinderGeometry(0.34, 0.42, 0.3, 16);
    const pedestalMaterial = new MeshStandardMaterial({ color: COLORS.cap, roughness: 0.6 });
    const glyphGeometry = new PlaneGeometry(1.7, 1.7);

    for (const landmark of level.maze.landmarks) {
      const color = SYMBOL_COLORS[landmark.symbol] ?? '#333333';

      const texture = createGlyphTexture(landmark.symbol, color);
      this.textures.push(texture);
      const glyph = new Mesh(
        glyphGeometry,
        new MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      glyph.rotation.x = -Math.PI / 2;
      glyph.position.set(cellCenterX(landmark.cell.x), 0.012, cellCenterZ(landmark.cell.y));
      glyph.renderOrder = 1;
      this.add(glyph);

      const px = landmark.vertex.x * CELL_SIZE;
      const pz = landmark.vertex.y * CELL_SIZE;
      const pedestal = new Mesh(pedestalGeometry, pedestalMaterial);
      pedestal.position.set(px, WALL_HEIGHT + 0.08 + 0.15, pz);
      pedestal.castShadow = true;
      this.add(pedestal);

      const emblem = new Mesh(
        emblemGeometry(landmark.symbol),
        new MeshStandardMaterial({
          color,
          roughness: 0.35,
          metalness: 0.15,
          emissive: color,
          emissiveIntensity: 0.12,
        }),
      );
      emblem.position.set(px, WALL_HEIGHT + 1.15, pz);
      emblem.castShadow = true;
      emblem.userData.phase = landmark.symbol * 0.8;
      this.emblems.push(emblem);
      this.add(emblem);
    }
  }

  update(time: number): void {
    for (const emblem of this.emblems) {
      const phase = emblem.userData.phase as number;
      emblem.rotation.y = time * 0.6 + phase;
      emblem.position.y = WALL_HEIGHT + 1.15 + Math.sin(time * 1.4 + phase) * 0.08;
    }
  }

  destroy(): void {
    const seen = new Set<object>();
    this.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      for (const item of [object.geometry, object.material]) {
        if (seen.has(item)) continue;
        seen.add(item);
        (item as { dispose(): void }).dispose();
      }
    });
    for (const t of this.textures) t.dispose();
  }
}
