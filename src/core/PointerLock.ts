/** Thin wrapper over the Pointer Lock API with change notifications. */
export class PointerLock {
  private listeners = new Set<(locked: boolean) => void>();

  constructor(private readonly element: HTMLElement) {
    document.addEventListener('pointerlockchange', () => {
      for (const listener of this.listeners) listener(this.isLocked);
    });
  }

  get isLocked(): boolean {
    return document.pointerLockElement === this.element;
  }

  get supported(): boolean {
    return 'requestPointerLock' in this.element;
  }

  request(): void {
    if (!this.supported || this.isLocked) return;
    try {
      // Newer browsers return a promise that rejects if the request comes too
      // soon after Esc; the user just clicks again.
      const result = this.element.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // Unsupported or blocked: mouse-drag look still works.
    }
  }

  release(): void {
    if (this.isLocked) document.exitPointerLock();
  }

  onChange(listener: (locked: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
