import type { RunResult } from '../game/Game';
import { formatDistance, formatPercent, formatTime } from '../utils/format';
import { byId, setText } from './dom';

export interface ResultsHandlers {
  onRetry(): void;
  onMenu(): void;
  onLeaderboard(): void;
}

export class ResultsView {
  private readonly eyebrow = byId('res-eyebrow');
  private readonly time = byId('res-time');
  private readonly badge = byId('res-badge');
  private readonly rank = byId('res-rank');
  private readonly distance = byId('res-distance');
  private readonly explored = byId('res-explored');
  private readonly revisits = byId('res-revisits');
  private readonly efficiency = byId('res-efficiency');
  private readonly share = byId<HTMLButtonElement>('btn-res-share');
  private readonly leaderboard = byId<HTMLButtonElement>('btn-res-leaderboard');
  private shareText = '';

  constructor(handlers: ResultsHandlers) {
    byId('btn-res-retry').addEventListener('click', () => handlers.onRetry());
    byId('btn-res-menu').addEventListener('click', () => handlers.onMenu());
    this.leaderboard.addEventListener('click', () => handlers.onLeaderboard());
    this.share.addEventListener('click', () => void this.copyShare());
  }

  show(result: RunResult, personalBest: number | null, isNewBest: boolean): void {
    const d = result.descriptor;
    const daily = d.mode === 'daily';
    setText(
      this.eyebrow,
      daily ? `Daily #${d.dayNumber} complete` : `Practice · ${capitalise(d.sizeName ?? '')} maze`,
    );
    setText(this.time, formatTime(result.timeMs));
    this.badge.hidden = !daily;
    if (daily) {
      setText(
        this.badge,
        isNewBest ? 'New personal best' : `Personal best ${formatTime(personalBest ?? result.timeMs)}`,
      );
      this.badge.classList.toggle('is-best', isNewBest);
    }
    this.rank.hidden = !daily;
    setText(this.rank, 'Submitting time…');
    setText(this.distance, formatDistance(result.distance));
    setText(this.explored, formatPercent(result.cellsVisited / result.totalCells));
    setText(this.revisits, String(result.revisits));
    setText(this.efficiency, formatPercent(result.efficiency));
    this.share.hidden = !daily;
    this.leaderboard.hidden = !daily;
    setText(this.share, 'Share result');
    this.shareText = daily
      ? `MAZE RUN #${d.dayNumber} · ${formatTime(result.timeMs)}\nExplored ${formatPercent(result.cellsVisited / result.totalCells)} · Route efficiency ${formatPercent(result.efficiency)}\n${location.origin}${location.pathname}`
      : '';
  }

  setRank(rank: number | null, scope: 'device' | 'global'): void {
    if (rank === null) {
      setText(this.rank, 'Time submitted.');
      return;
    }
    setText(
      this.rank,
      scope === 'global' ? `Rank #${rank} worldwide today` : `Rank #${rank} on this device today`,
    );
  }

  setRankError(): void {
    setText(this.rank, 'Could not submit to the leaderboard. Your personal best is saved.');
  }

  private async copyShare(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.shareText);
      setText(this.share, 'Copied to clipboard');
    } catch {
      setText(this.share, 'Copy failed');
    }
  }
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
