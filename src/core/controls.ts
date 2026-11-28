/**
 * Device-independent player intent for one frame. Keyboard and mouse fill it
 * today; touch controls can be added as another ControlSource without
 * touching game code.
 */
export interface ControlFrame {
  /** -1 (left) .. 1 (right) */
  moveX: number;
  /** -1 (back) .. 1 (forward) */
  moveY: number;
  sprint: boolean;
  /** True on the frame the jump was pressed. */
  jump: boolean;
  /** Look deltas in screen pixels. */
  lookX: number;
  lookY: number;
}

export const createControlFrame = (): ControlFrame => ({
  moveX: 0,
  moveY: 0,
  sprint: false,
  jump: false,
  lookX: 0,
  lookY: 0,
});

export interface ControlSource {
  /** Adds this source's input into `frame` and clears one-shot state. */
  poll(frame: ControlFrame): void;
  reset(): void;
}

export function resetControlFrame(frame: ControlFrame): void {
  frame.moveX = 0;
  frame.moveY = 0;
  frame.sprint = false;
  frame.jump = false;
  frame.lookX = 0;
  frame.lookY = 0;
}
