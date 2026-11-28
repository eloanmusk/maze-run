/**
 * requestAnimationFrame loop. Passes the real elapsed time (seconds) so the
 * simulation can step at a fixed rate and the race clock measures real time.
 * Stopping it (pause, menus) uses no CPU.
 */
export class GameLoop {
  private rafId = 0;
  private last = 0;
  private running = false;

  constructor(private readonly frame: (dt: number, now: number) => void) {}

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    const dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt, now);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
