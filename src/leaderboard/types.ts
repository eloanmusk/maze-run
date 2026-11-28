export interface ScoreEntry {
  readonly name: string;
  readonly timeMs: number;
  readonly dateKey: string;
  readonly submittedAt: number;
}

export interface SubmitResult {
  /** 1-based rank of the player's best time today, if known. */
  readonly rank: number | null;
  /** The player's best time for the day after this submission. */
  readonly bestMs: number;
  readonly improved: boolean;
}

/**
 * Daily leaderboard. Only a player's best valid time per day counts.
 * `scope` tells the UI whether it is showing this device or the world.
 */
export interface LeaderboardService {
  readonly scope: 'device' | 'global';
  submit(entry: ScoreEntry): Promise<SubmitResult>;
  top(dateKey: string, limit: number): Promise<ScoreEntry[]>;
}

export const MAX_NAME_LENGTH = 16;

/** Trims, collapses whitespace and strips control/markup characters. */
export function sanitizeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);
}
