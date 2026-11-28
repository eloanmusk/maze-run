import { CAMERA, CELL_SIZE, PHYSICS } from '../config/constants';
import type { ControlFrame } from '../core/controls';
import { Emitter } from '../core/Emitter';
import { rectContains } from '../world/exitGate';
import { createLevel, type Level, type LevelDescriptor } from '../world/Level';
import { CameraController, type LookSettings } from './CameraController';
import { PathMemory } from './PathMemory';
import { Player, interpolate, type MoveInput } from './Player';

/**
 * idle     no level loaded
 * ready    in the maze, clock not started (starts on the first move)
 * playing  clock running
 * paused   frozen; the view is hidden so pausing never helps
 * finished exit reached
 */
export type GameState = 'idle' | 'ready' | 'playing' | 'paused' | 'finished';

export interface RunResult {
  readonly descriptor: LevelDescriptor;
  readonly timeMs: number;
  readonly distance: number;
  readonly cellsVisited: number;
  readonly totalCells: number;
  readonly corridorsVisited: number;
  readonly totalCorridors: number;
  readonly revisits: number;
  /** Shortest possible route length / distance actually covered (0..1). */
  readonly efficiency: number;
}

export interface GameEvents {
  state: { readonly state: GameState; readonly previous: GameState };
  level: { readonly level: Level };
  footstep: { readonly sprinting: boolean };
  jump: Record<string, never>;
  land: Record<string, never>;
  landmark: { readonly symbol: number };
  finished: { readonly result: RunResult };
}

/**
 * Simulation and rules. Free of DOM, WebGL and audio: it can be driven
 * headlessly in tests, and the app wires its events to UI and sound.
 */
export class Game {
  readonly events = new Emitter<GameEvents>();
  readonly player = new Player();
  readonly camera = new CameraController();
  readonly memory = new PathMemory();
  /** Interpolation factor between the last two physics steps (for rendering). */
  alpha = 0;

  private levelRef: Level | null = null;
  private stateValue: GameState = 'idle';
  private resumeState: GameState = 'ready';
  private elapsed = 0;
  private accumulator = 0;
  private result: RunResult | null = null;
  private readonly move: MoveInput = { moveX: 0, moveY: 0, sprint: false, jump: false };

  get state(): GameState {
    return this.stateValue;
  }

  get level(): Level | null {
    return this.levelRef;
  }

  get elapsedMs(): number {
    return this.elapsed;
  }

  get lastResult(): RunResult | null {
    return this.result;
  }

  /** Interpolated player position for rendering. */
  get renderX(): number {
    return interpolate(this.player.prevX, this.player.x, this.alpha);
  }
  get renderY(): number {
    return interpolate(this.player.prevY, this.player.y, this.alpha);
  }
  get renderZ(): number {
    return interpolate(this.player.prevZ, this.player.z, this.alpha);
  }

  load(descriptor: LevelDescriptor): Level {
    const level = createLevel(descriptor);
    this.levelRef = level;
    this.events.emit('level', { level });
    this.restart();
    return level;
  }

  /** New attempt on the same maze: everything, including Path Memory, resets. */
  restart(): void {
    const level = this.levelRef;
    if (!level) return;
    const s = level.start;
    this.player.reset(s.x, s.z, s.facing);
    this.camera.reset(s.yaw, s.pitch, s.x, CAMERA.targetHeight, s.z, level.collision);
    this.memory.reset(level);
    this.memory.update(s.x, s.z);
    this.elapsed = 0;
    this.accumulator = 0;
    this.alpha = 0;
    this.result = null;
    this.setState('ready');
  }

  pause(): void {
    if (this.stateValue !== 'ready' && this.stateValue !== 'playing') return;
    this.resumeState = this.stateValue;
    this.setState('paused');
  }

  resume(): void {
    if (this.stateValue === 'paused') this.setState(this.resumeState);
  }

  unload(): void {
    this.levelRef = null;
    this.setState('idle');
  }

  /** Advances one rendered frame. `dt` is real elapsed time in seconds. */
  frame(dt: number, controls: ControlFrame, look: LookSettings): void {
    const level = this.levelRef;
    if (!level || (this.stateValue !== 'ready' && this.stateValue !== 'playing')) return;

    this.camera.look(controls.lookX, controls.lookY, look);

    const wantsToMove = controls.moveX !== 0 || controls.moveY !== 0 || controls.jump;
    if (this.stateValue === 'ready' && wantsToMove) this.setState('playing');
    // The race clock uses real time, so a slow device can't slow the clock.
    if (this.stateValue === 'playing') this.elapsed += dt * 1000;

    this.move.moveX = controls.moveX;
    this.move.moveY = controls.moveY;
    this.move.sprint = controls.sprint;
    this.move.jump = controls.jump;

    this.accumulator += Math.min(dt, PHYSICS.maxFrameTime);
    while (this.accumulator >= PHYSICS.fixedStep) {
      const ev = this.player.step(PHYSICS.fixedStep, this.move, this.camera.yaw, level.collision);
      this.move.jump = false;
      if (ev.footstep) this.events.emit('footstep', { sprinting: this.player.sprinting });
      if (ev.jumped) this.events.emit('jump', {});
      if (ev.landed) this.events.emit('land', {});
      this.accumulator -= PHYSICS.fixedStep;
    }
    this.alpha = this.accumulator / PHYSICS.fixedStep;

    const symbol = this.memory.update(this.player.x, this.player.z);
    if (symbol >= 0) this.events.emit('landmark', { symbol });

    if (this.stateValue === 'playing' && rectContains(level.exit.trigger, this.player.x, this.player.z)) {
      this.finish(level);
      return;
    }

    this.camera.update(dt, this.renderX, this.renderY + CAMERA.targetHeight, this.renderZ, level.collision);
  }

  private finish(level: Level): void {
    const optimal = (level.stats.solutionLength - 1) * CELL_SIZE;
    const distance = this.player.distance;
    this.result = {
      descriptor: level.descriptor,
      timeMs: Math.round(this.elapsed),
      distance,
      cellsVisited: this.memory.cellsVisited,
      totalCells: level.stats.cells,
      corridorsVisited: this.memory.corridorsVisited,
      totalCorridors: level.corridors.count,
      revisits: this.memory.revisits,
      efficiency: distance > 0 ? Math.min(1, optimal / distance) : 0,
    };
    this.setState('finished');
    this.events.emit('finished', { result: this.result });
  }

  private setState(next: GameState): void {
    const previous = this.stateValue;
    if (previous === next) return;
    this.stateValue = next;
    this.events.emit('state', { state: next, previous });
  }
}
