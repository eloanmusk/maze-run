import type { LeaderboardService, ScoreEntry, SubmitResult } from './types';

const TIMEOUT_MS = 8000;

/**
 * Talks to a small REST API (documented in the README):
 *   GET  {base}/scores?date=YYYY-MM-DD&limit=N  -> ScoreEntry[]
 *   POST {base}/scores  { name, timeMs, dateKey, seed, version } -> SubmitResult
 * The server is responsible for keeping only each player's best time.
 */
export class HttpLeaderboard implements LeaderboardService {
  readonly scope = 'global' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly meta: { seedFor: (dateKey: string) => number; version: number },
  ) {}

  async submit(entry: ScoreEntry): Promise<SubmitResult> {
    const body = JSON.stringify({
      ...entry,
      seed: this.meta.seedFor(entry.dateKey),
      version: this.meta.version,
    });
    const data = await this.request('/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const result = data as Partial<SubmitResult>;
    return {
      rank: typeof result.rank === 'number' ? result.rank : null,
      bestMs: typeof result.bestMs === 'number' ? result.bestMs : entry.timeMs,
      improved: result.improved === true,
    };
  }

  async top(dateKey: string, limit: number): Promise<ScoreEntry[]> {
    const params = new URLSearchParams({ date: dateKey, limit: String(limit) });
    const data = await this.request(`/scores?${params}`, { method: 'GET' });
    return Array.isArray(data) ? (data as ScoreEntry[]) : [];
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
        ...init,
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Leaderboard request failed (${response.status})`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }
}
