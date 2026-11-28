import type { LeaderboardService } from '../leaderboard';
import { formatTime } from '../utils/format';
import { byId } from './dom';

const LIMIT = 50;

export class LeaderboardView {
  private readonly list = byId<HTMLOListElement>('lb-list');
  private readonly status = byId('lb-status');
  private readonly scope = byId('lb-scope');
  private readonly title = byId('lb-title');
  private request = 0;

  constructor(private readonly service: LeaderboardService) {
    this.scope.textContent =
      service.scope === 'global'
        ? 'Global ranking: best time per player.'
        : 'Times recorded on this device. Best time per player.';
  }

  async load(dateKey: string, dayNumber: number, you: string): Promise<void> {
    const request = ++this.request;
    this.title.textContent = `Daily #${dayNumber}`;
    this.list.replaceChildren();
    this.status.textContent = 'Loading…';
    this.status.hidden = false;
    try {
      const entries = await this.service.top(dateKey, LIMIT);
      if (request !== this.request) return;
      if (entries.length === 0) {
        this.status.textContent = 'No times yet today. Be the first.';
        return;
      }
      this.status.hidden = true;
      entries.forEach((entry, index) => {
        const item = document.createElement('li');
        item.className = 'lb-row';
        if (entry.name === you) item.classList.add('is-you');
        const rank = document.createElement('span');
        rank.className = 'lb-row__rank';
        rank.textContent = String(index + 1);
        const name = document.createElement('span');
        name.className = 'lb-row__name';
        name.textContent = entry.name; // textContent: names are never parsed as HTML
        const time = document.createElement('span');
        time.className = 'lb-row__time';
        time.textContent = formatTime(entry.timeMs);
        item.append(rank, name, time);
        this.list.append(item);
      });
    } catch {
      if (request !== this.request) return;
      this.status.textContent = 'Could not load the leaderboard. Check your connection and try again.';
    }
  }
}
