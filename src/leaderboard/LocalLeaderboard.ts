import { STORAGE_KEYS } from '../config/constants';
import { readJson, writeJson, type KeyValueStorage } from '../core/storage';
import type { LeaderboardService, ScoreEntry, SubmitResult } from './types';

type Table = Record<string, ScoreEntry[]>;

const KEEP_DAYS = 45;

/** Leaderboard kept in this browser. Works offline with no server. */
export class LocalLeaderboard implements LeaderboardService {
  readonly scope = 'device' as const;

  constructor(private readonly storage: KeyValueStorage) {}

  async submit(entry: ScoreEntry): Promise<SubmitResult> {
    const table = this.load();
    const day = table[entry.dateKey] ?? [];
    const existing = day.find((e) => e.name === entry.name);
    const improved = !existing || entry.timeMs < existing.timeMs;
    const next = improved ? [...day.filter((e) => e.name !== entry.name), entry] : day;
    next.sort((a, b) => a.timeMs - b.timeMs || a.submittedAt - b.submittedAt);
    table[entry.dateKey] = next;
    this.save(table);
    const best = next.find((e) => e.name === entry.name) as ScoreEntry;
    return { rank: next.indexOf(best) + 1, bestMs: best.timeMs, improved };
  }

  async top(dateKey: string, limit: number): Promise<ScoreEntry[]> {
    return (this.load()[dateKey] ?? []).slice(0, limit);
  }

  private load(): Table {
    const table = readJson<Table>(this.storage, STORAGE_KEYS.scores);
    return table && typeof table === 'object' ? table : {};
  }

  private save(table: Table): void {
    // Drop old days so storage stays small.
    const keys = Object.keys(table).sort();
    for (const key of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete table[key];
    writeJson(this.storage, STORAGE_KEYS.scores, table);
  }
}
