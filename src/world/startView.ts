import { CAMERA, CELL_SIZE, EXIT } from '../config/constants';
import type { Maze } from '../maze/types';
import { orbitDirection, solveCameraDistance, type Vec3 } from './cameraRig';
import type { CollisionWorld } from './CollisionWorld';
import type { ExitGate } from './exitGate';

export interface StartView {
  readonly x: number;
  readonly z: number;
  /** Player facing (model rotation about +y; 0 faces +z). */
  readonly facing: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly beaconHeight: number;
  /** True when the beacon is proven visible from the opening camera. */
  readonly verified: boolean;
}

const DEG = Math.PI / 180;
/**
 * Conservative view cone: well inside a 4:3 frame at the default FOV, clear
 * of the HUD along the top edge, so the beacon is plainly on screen.
 */
const V_HALF = (CAMERA.fov / 2 - 10) * DEG;
const H_HALF = Math.atan(Math.tan((CAMERA.fov / 2) * DEG) * (4 / 3)) - 10 * DEG;

/**
 * Finds an opening camera from which the exit beacon is in frame and has a
 * clear line of sight over the walls. For each candidate pitch it finds the
 * lowest visible point on the beacon's axis, keeps the pitch that needs the
 * shortest beacon, and sizes the beacon to tower above that point. This is how
 * every generated maze satisfies "the exit is visible from the start".
 */
export function computeStartView(maze: Maze, world: CollisionWorld, gate: ExitGate): StartView {
  // Stand in the middle of the 2x2 start plaza.
  const sx = (maze.plaza.x + 1) * CELL_SIZE;
  const sz = (maze.plaza.y + 1) * CELL_SIZE;
  const facing = Math.atan2(gate.beaconX - sx, gate.beaconZ - sz);
  const yaw = facing + Math.PI;
  const target: Vec3 = { x: sx, y: CAMERA.targetHeight, z: sz };
  const dir: Vec3 = { x: 0, y: 0, z: 0 };
  const cam: Vec3 = { x: 0, y: 0, z: 0 };

  let bestPitch = 0.05;
  let bestHeight = Infinity;
  for (let pitch = 0.25; pitch >= CAMERA.minPitch - 1e-9; pitch -= 0.05) {
    const distance = solveCameraDistance(world, target, yaw, pitch);
    orbitDirection(yaw, pitch, dir);
    cam.x = sx + dir.x * distance;
    cam.y = target.y + dir.y * distance;
    cam.z = sz + dir.z * distance;
    const lowest = lowestVisibleHeight(
      world,
      gate,
      cam,
      dir,
      Math.min(bestHeight, EXIT.beaconMaxHeight - VISIBLE_MARGIN),
    );
    if (lowest < bestHeight) {
      bestHeight = lowest;
      bestPitch = pitch;
    }
  }

  if (!Number.isFinite(bestHeight)) {
    return { x: sx, z: sz, facing, yaw, pitch: 0.05, beaconHeight: EXIT.beaconMaxHeight, verified: false };
  }
  const step = EXIT.beaconHeightStep;
  const needed =
    Math.ceil((bestHeight + VISIBLE_MARGIN - EXIT.beaconHeight) / step) * step + EXIT.beaconHeight;
  const beaconHeight = Math.min(EXIT.beaconMaxHeight, Math.max(EXIT.beaconHeight, needed));
  return { x: sx, z: sz, facing, yaw, pitch: bestPitch, beaconHeight, verified: true };
}

/** At least this much of the beacon must show above the lowest visible point. */
const VISIBLE_MARGIN = 6;

/** Lowest point on the beacon's axis that is both in frame and in clear view, or Infinity. */
function lowestVisibleHeight(
  world: CollisionWorld,
  gate: ExitGate,
  cam: Vec3,
  toCamera: Vec3,
  limit: number,
): number {
  // Camera basis: forward looks from the camera toward the target.
  const fx = -toCamera.x;
  const fy = -toCamera.y;
  const fz = -toCamera.z;
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const tanV = Math.tan(V_HALF);
  const tanH = Math.tan(H_HALF);

  for (let h = EXIT.gateHeight + 0.5; h <= limit; h += 1) {
    const vx = gate.beaconX - cam.x;
    const vy = h - cam.y;
    const vz = gate.beaconZ - cam.z;
    const depth = vx * fx + vy * fy + vz * fz;
    if (depth <= 0) continue;
    const across = vx * rx + vz * rz;
    const up = vx * ux + vy * uy + vz * uz;
    if (Math.abs(up / depth) > tanV || Math.abs(across / depth) > tanH) continue;
    if (world.segmentClear(cam.x, cam.y, cam.z, gate.beaconX, h, gate.beaconZ)) return h;
  }
  return Infinity;
}
