import type { MazeSizeName } from '../config/constants';
import { formatCountdown, formatTime } from '../utils/format';
import { all, byId, setText } from './dom';

export interface MenuInfo {
  readonly dateKey: string;
  readonly dayNumber: number;
  readonly bestMs: number | null;
  readonly attempts: number;
  readonly streak: number;
}

export interface MenuHandlers {
  onPlayDaily(): void;
  onPlayPractice(size: MazeSizeName): void;
  onOpen(screen: 'leaderboard' | 'howto' | 'settings'): void;
}

export class MenuView {
  private readonly number = byId('menu-daily-number');
  private readonly date = byId('menu-daily-date');
  private readonly best = byId('menu-best');
  private readonly attempts = byId('menu-attempts');
  private readonly streak = byId('menu-streak');
  private readonly countdown = byId('menu-countdown');
  private readonly playDaily = byId<HTMLButtonElement>('btn-play-daily');
  private readonly sizeButtons = all<HTMLButtonElement>('[data-size]');
  private size: MazeSizeName = 'medium';

  constructor(handlers: MenuHandlers) {
    this.playDaily.addEventListener('click', () => handlers.onPlayDaily());
    byId('btn-play-practice').addEventListener('click', () => handlers.onPlayPractice(this.size));
    for (const button of this.sizeButtons) {
      button.addEventListener('click', () => this.selectSize(button.dataset.size as MazeSizeName));
    }
    for (const button of all<HTMLButtonElement>('[data-open]')) {
      button.addEventListener('click', () =>
        handlers.onOpen(button.dataset.open as 'leaderboard' | 'howto' | 'settings'),
      );
    }
    this.selectSize(this.size);
  }

  update(info: MenuInfo): void {
    setText(this.number, `#${info.dayNumber}`);
    const date = new Date(`${info.dateKey}T00:00:00Z`).toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    setText(this.date, date);
    setText(this.best, info.bestMs === null ? '—' : formatTime(info.bestMs));
    setText(this.attempts, String(info.attempts));
    setText(this.streak, info.streak === 1 ? '1 day' : `${info.streak} days`);
    setText(this.playDaily, info.bestMs === null ? "Play today's maze" : 'Beat your time');
  }

  setCountdown(ms: number): void {
    setText(this.countdown, formatCountdown(ms));
  }

  private selectSize(size: MazeSizeName): void {
    this.size = size;
    for (const button of this.sizeButtons)
      button.setAttribute('aria-checked', String(button.dataset.size === size));
  }
}
