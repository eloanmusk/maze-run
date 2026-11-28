import type { ControlFrame, ControlSource } from './controls';

const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const SPRINT = ['ShiftLeft', 'ShiftRight'];
const GAME_KEYS = new Set([...FORWARD, ...BACK, ...LEFT, ...RIGHT, 'Space']);

/**
 * WASD + mouse. Uses physical key codes, so the layout works on AZERTY and
 * other keyboards. The mouse looks around while the pointer is locked, or
 * while a button is held as a fallback.
 */
export class KeyboardMouseSource implements ControlSource {
  private readonly held = new Set<string>();
  private jumpQueued = false;
  private lookX = 0;
  private lookY = 0;
  private dragging = false;
  enabled = false;

  constructor(
    private readonly surface: HTMLElement,
    private readonly isPointerLocked: () => boolean,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    surface.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  poll(frame: ControlFrame): void {
    const any = (codes: string[]) => codes.some((c) => this.held.has(c));
    frame.moveY += (any(FORWARD) ? 1 : 0) - (any(BACK) ? 1 : 0);
    frame.moveX += (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
    frame.sprint ||= any(SPRINT);
    frame.jump ||= this.jumpQueued;
    frame.lookX += this.lookX;
    frame.lookY += this.lookY;
    this.jumpQueued = false;
    this.lookX = 0;
    this.lookY = 0;
  }

  reset(): void {
    this.held.clear();
    this.jumpQueued = false;
    this.lookX = 0;
    this.lookY = 0;
    this.dragging = false;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.surface.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (e.target instanceof HTMLInputElement) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    this.held.add(e.code);
    if (e.code === 'Space' && !e.repeat) this.jumpQueued = true;
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private readonly onBlur = (): void => this.reset();

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0 || e.button === 2) this.dragging = true;
  };

  private readonly onMouseUp = (): void => {
    this.dragging = false;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (!this.isPointerLocked() && !this.dragging) return;
    this.lookX += e.movementX;
    this.lookY += e.movementY;
  };
}
