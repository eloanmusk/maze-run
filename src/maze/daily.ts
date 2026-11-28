import { DAILY } from '../config/constants';
import { hashString } from '../utils/random';

const DAY_MS = 86_400_000;

/** Calendar date in UTC ("2026-11-27"): every player worldwide shares the same day. */
export const utcDateKey = (date: Date = new Date()): string => date.toISOString().slice(0, 10);

const parseKey = (dateKey: string): number => Date.parse(`${dateKey}T00:00:00Z`);

/** Puzzle number: #1 on the epoch date. */
export const dayNumber = (dateKey: string): number =>
  Math.floor((parseKey(dateKey) - parseKey(DAILY.epoch)) / DAY_MS) + 1;

export const dailySeed = (dateKey: string): number => hashString(`maze-run/v${DAILY.version}/${dateKey}`);

export function msUntilNextDay(now: number = Date.now()): number {
  return DAY_MS - (now % DAY_MS);
}

export function previousDateKey(dateKey: string): string {
  return new Date(parseKey(dateKey) - DAY_MS).toISOString().slice(0, 10);
}
