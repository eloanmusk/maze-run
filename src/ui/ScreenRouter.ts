import { all, byId } from './dom';

export type ScreenName =
  'menu' | 'howto' | 'settings' | 'leaderboard' | 'name' | 'pause' | 'results' | 'error';

/**
 * Shows one full-screen panel at a time. `open` stacks a panel (Back returns
 * to the previous one); `show` replaces the whole stack.
 */
export class ScreenRouter {
  private stack: ScreenName[] = [];
  private readonly listeners = new Set<(top: ScreenName | null) => void>();

  constructor() {
    for (const button of all('[data-back]')) button.addEventListener('click', () => this.back());
  }

  get current(): ScreenName | null {
    return this.stack.at(-1) ?? null;
  }

  show(name: ScreenName | null): void {
    this.stack = name ? [name] : [];
    this.apply();
  }

  open(name: ScreenName): void {
    if (this.current === name) return;
    this.stack.push(name);
    this.apply();
  }

  back(): void {
    if (this.stack.length <= 1) return;
    this.stack.pop();
    this.apply();
  }

  onChange(listener: (top: ScreenName | null) => void): void {
    this.listeners.add(listener);
  }

  private apply(): void {
    const top = this.current;
    for (const screen of all<HTMLElement>('[data-screen]')) {
      screen.hidden = screen.dataset.screen !== top;
    }
    if (top) {
      const target = byId(`screen-${top}`).querySelector<HTMLElement>('[data-autofocus]');
      target?.focus({ preventScroll: true });
    } else {
      (document.activeElement as HTMLElement | null)?.blur();
    }
    for (const listener of this.listeners) listener(top);
  }
}
