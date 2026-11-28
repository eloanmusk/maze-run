import { MAX_NAME_LENGTH, sanitizeName } from '../leaderboard/types';
import { byId } from './dom';

/** Asks for a display name before the first daily run. */
export class NameView {
  private readonly form = byId<HTMLFormElement>('name-form');
  private readonly input = byId<HTMLInputElement>('name-input');
  private resolve: ((name: string) => void) | null = null;

  constructor() {
    this.input.maxLength = MAX_NAME_LENGTH;
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = sanitizeName(this.input.value) || this.input.placeholder;
      this.resolve?.(name);
      this.resolve = null;
    });
  }

  /** Resolves with the chosen name; `show` must display the screen. */
  ask(show: () => void): Promise<string> {
    this.input.value = '';
    this.input.placeholder = `Runner ${Math.floor(1000 + Math.random() * 9000)}`;
    show();
    this.input.focus();
    return new Promise((resolve) => (this.resolve = resolve));
  }
}
