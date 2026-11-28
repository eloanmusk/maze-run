import { CAMERA } from '../config/constants';
import { TAU, clamp, damp } from '../utils/math';
import { orbitDirection, solveCameraDistance, type Vec3 } from '../world/cameraRig';
import type { CollisionWorld } from '../world/CollisionWorld';

export interface LookSettings {
  sensitivity: number;
  invertY: boolean;
}

/**
 * Third-person orbit camera: free 360-degree yaw, clamped pitch. It pulls in
 * at once when a wall gets in the way (no clipping) and eases back out
 * smoothly when the view clears.
 */
export class CameraController {
  yaw = 0;
  pitch = 0.15;
  distance: number = CAMERA.distance;
  readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  readonly position: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly dir: Vec3 = { x: 0, y: 0, z: 0 };

  reset(yaw: number, pitch: number, tx: number, ty: number, tz: number, world: CollisionWorld): void {
    this.yaw = yaw;
    this.pitch = pitch;
    this.target.x = tx;
    this.target.y = ty;
    this.target.z = tz;
    this.distance = solveCameraDistance(world, this.target, yaw, pitch);
    this.place();
  }

  look(dx: number, dy: number, settings: LookSettings): void {
    const k = CAMERA.lookScale * settings.sensitivity;
    this.yaw = (this.yaw - dx * k) % TAU;
    this.pitch = clamp(this.pitch + dy * k * (settings.invertY ? -1 : 1), CAMERA.minPitch, CAMERA.maxPitch);
  }

  update(dt: number, tx: number, ty: number, tz: number, world: CollisionWorld): void {
    // Horizontal follow is exact (player motion is already smooth); vertical is
    // eased so jumps don't jolt the view.
    this.target.x = tx;
    this.target.z = tz;
    this.target.y = damp(this.target.y, ty, CAMERA.followSharpness, dt);

    const desired = solveCameraDistance(world, this.target, this.yaw, this.pitch);
    this.distance =
      desired < this.distance ? desired : damp(this.distance, desired, CAMERA.zoomOutSharpness, dt);
    this.place();
  }

  private place(): void {
    const dir = orbitDirection(this.yaw, this.pitch, this.dir);
    this.position.x = this.target.x + dir.x * this.distance;
    this.position.y = this.target.y + dir.y * this.distance;
    this.position.z = this.target.z + dir.z * this.distance;
  }
}
