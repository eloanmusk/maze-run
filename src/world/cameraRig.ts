import { CAMERA } from '../config/constants';
import type { CollisionWorld } from './CollisionWorld';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Unit vector from the look target toward the camera for a yaw/pitch pair. */
export function orbitDirection(yaw: number, pitch: number, out: Vec3): Vec3 {
  const cp = Math.cos(pitch);
  out.x = Math.sin(yaw) * cp;
  out.y = Math.sin(pitch);
  out.z = Math.cos(yaw) * cp;
  return out;
}

const scratch: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * How far the camera may sit from the target: limited by the height band
 * (never above the wall tops, never below the floor) and by the first wall
 * in the way, so it never clips through geometry.
 */
export function solveCameraDistance(
  world: CollisionWorld,
  target: Vec3,
  yaw: number,
  pitch: number,
  desired: number = CAMERA.distance,
): number {
  const dir = orbitDirection(yaw, pitch, scratch);
  let distance = desired;
  if (dir.y > 1e-4) distance = Math.min(distance, (CAMERA.maxHeight - target.y) / dir.y);
  else if (dir.y < -1e-4) distance = Math.min(distance, (target.y - CAMERA.minHeight) / -dir.y);
  const hit = world.raycast(
    target.x,
    target.y,
    target.z,
    dir.x,
    dir.y,
    dir.z,
    distance,
    CAMERA.collisionRadius,
  );
  return Math.max(0.12, Math.min(distance, hit));
}
