import { PLAYER } from '../config/constants';
import { dampAngle } from '../utils/math';
import type { CollisionWorld, Point2 } from '../world/CollisionWorld';

export interface MoveInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  jump: boolean;
}

export interface StepEvents {
  footstep: boolean;
  jumped: boolean;
  landed: boolean;
}

const MAX_SUBSTEP = 0.12;
const AIR_CONTROL = 0.35;

/**
 * Character physics: camera-relative movement with acceleration, stamina-
 * limited sprint, jump and gravity, and collision with sliding. Stepped at a
 * fixed rate; prev* fields allow smooth interpolated rendering.
 */
export class Player {
  x = 0;
  y = 0;
  z = 0;
  prevX = 0;
  prevY = 0;
  prevZ = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  grounded = true;
  facing = 0;
  prevFacing = 0;
  stamina: number = PLAYER.staminaMax;
  sprinting = false;
  exhausted = false;
  /** Walk-cycle phase in radians: advances with distance, read by the animator. */
  gait = 0;
  distance = 0;
  private regenTimer = 0;
  private readonly scratch: Point2 = { x: 0, z: 0 };
  private readonly events: StepEvents = { footstep: false, jumped: false, landed: false };

  get horizontalSpeed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  reset(x: number, z: number, facing: number): void {
    this.x = this.prevX = x;
    this.z = this.prevZ = z;
    this.y = this.prevY = 0;
    this.vx = this.vy = this.vz = 0;
    this.grounded = true;
    this.facing = this.prevFacing = facing;
    this.stamina = PLAYER.staminaMax;
    this.sprinting = false;
    this.exhausted = false;
    this.regenTimer = 0;
    this.gait = 0;
    this.distance = 0;
  }

  step(dt: number, input: MoveInput, cameraYaw: number, world: CollisionWorld): StepEvents {
    const ev = this.events;
    ev.footstep = ev.jumped = ev.landed = false;
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevZ = this.z;
    this.prevFacing = this.facing;

    // Camera-relative wish direction. The camera looks along (-sin yaw, -cos yaw).
    const fx = -Math.sin(cameraYaw);
    const fz = -Math.cos(cameraYaw);
    let wishX = fx * input.moveY + -fz * input.moveX;
    let wishZ = fz * input.moveY + fx * input.moveX;
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 1) {
      wishX /= wishLength;
      wishZ /= wishLength;
    }
    const moving = wishLength > 0.01;

    this.updateStamina(dt, input.sprint && moving);

    // Accelerate toward the wish velocity (decelerate when there is no input).
    const speed = this.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const control = this.grounded ? 1 : AIR_CONTROL;
    const rate = (moving ? PLAYER.acceleration : PLAYER.deceleration) * control * dt;
    const dvx = wishX * speed - this.vx;
    const dvz = wishZ * speed - this.vz;
    const dv = Math.hypot(dvx, dvz);
    if (dv <= rate) {
      this.vx += dvx;
      this.vz += dvz;
    } else {
      this.vx += (dvx / dv) * rate;
      this.vz += (dvz / dv) * rate;
    }

    // Jump and gravity.
    if (input.jump && this.grounded) {
      this.vy = PLAYER.jumpVelocity;
      this.grounded = false;
      ev.jumped = true;
    }
    if (!this.grounded) {
      this.vy -= PLAYER.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.grounded = true;
        ev.landed = true;
      }
    }

    // Move in small sub-steps so fast movement can never tunnel through a wall.
    const p = this.scratch;
    p.x = this.x;
    p.z = this.z;
    const travel = Math.hypot(this.vx, this.vz) * dt;
    const steps = Math.max(1, Math.ceil(travel / MAX_SUBSTEP));
    let touched = false;
    for (let i = 0; i < steps; i++) {
      p.x += (this.vx * dt) / steps;
      p.z += (this.vz * dt) / steps;
      if (world.resolveCircle(p, PLAYER.radius)) touched = true;
    }
    const movedX = p.x - this.x;
    const movedZ = p.z - this.z;
    this.x = p.x;
    this.z = p.z;
    if (touched) {
      // Keep only the motion the walls allowed: slide along them, never into them.
      this.vx = movedX / dt;
      this.vz = movedZ / dt;
    }

    const moved = Math.hypot(movedX, movedZ);
    this.distance += moved;
    const before = Math.floor(this.gait / Math.PI);
    this.gait += (moved / PLAYER.strideLength) * Math.PI;
    if (this.grounded && Math.floor(this.gait / Math.PI) > before) ev.footstep = true;

    const horizontal = Math.hypot(this.vx, this.vz);
    if (horizontal > 0.25) {
      this.facing = dampAngle(this.facing, Math.atan2(this.vx, this.vz), PLAYER.turnSharpness, dt);
    }
    return ev;
  }

  private updateStamina(dt: number, wantsSprint: boolean): void {
    if (this.exhausted && this.stamina >= PLAYER.sprintRecover) this.exhausted = false;
    this.sprinting = wantsSprint && !this.exhausted && this.stamina > 0;
    if (this.sprinting) {
      this.stamina -= PLAYER.sprintDrain * dt;
      this.regenTimer = PLAYER.regenDelay;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.exhausted = true;
        this.sprinting = false;
      }
    } else {
      this.regenTimer -= dt;
      if (this.regenTimer <= 0)
        this.stamina = Math.min(PLAYER.staminaMax, this.stamina + PLAYER.staminaRegen * dt);
    }
  }
}

/** Interpolates between the previous and current physics states for rendering. */
export function interpolate(prev: number, current: number, alpha: number): number {
  return prev + (current - prev) * alpha;
}
