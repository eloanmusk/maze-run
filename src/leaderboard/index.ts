import { DAILY } from '../config/constants';
import type { KeyValueStorage } from '../core/storage';
import { dailySeed } from '../maze/daily';
import { HttpLeaderboard } from './HttpLeaderboard';
import { LocalLeaderboard } from './LocalLeaderboard';
import type { LeaderboardService } from './types';

/** Global leaderboard when VITE_LEADERBOARD_URL is set at build time, otherwise this device. */
export function createLeaderboard(storage: KeyValueStorage): LeaderboardService {
  const url = import.meta.env.VITE_LEADERBOARD_URL as string | undefined;
  if (url && url.trim()) {
    return new HttpLeaderboard(url.trim(), { seedFor: dailySeed, version: DAILY.version });
  }
  return new LocalLeaderboard(storage);
}

export type { LeaderboardService, ScoreEntry, SubmitResult } from './types';
