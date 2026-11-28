import { STORAGE_KEYS } from '../config/constants';
import { readJson, writeJson, type KeyValueStorage } from '../core/storage';
import { previousDateKey } from '../maze/daily';
import { sanitizeName } from '../leaderboard/types';
import { clamp } from '../utils/math';

export type Quality = 'high' | 'medium' | 'low';

export interface Settings {
  sensitivity: number;
  invertY: boolean;
  fov: number;
  compass: boolean;
  quality: Quality;
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  invertY: false,
  fov: 62,
  compass: true,
  quality: 'high',
  volume: 0.7,
};

export function loadSettings(storage: KeyValueStorage): Settings {
  const raw = readJson<Partial<Settings>>(storage, STORAGE_KEYS.settings) ?? {};
  const quality: Quality = raw.quality === 'medium' || raw.quality === 'low' ? raw.quality : 'high';
  return {
    sensitivity: clamp(Number(raw.sensitivity ?? DEFAULT_SETTINGS.sensitivity) || 1, 0.2, 3),
    invertY: raw.invertY === true,
    fov: clamp(Number(raw.fov ?? DEFAULT_SETTINGS.fov) || 62, 50, 85),
    compass: raw.compass !== false,
    quality,
    volume: clamp(Number(raw.volume ?? DEFAULT_SETTINGS.volume), 0, 1),
  };
}

export const saveSettings = (storage: KeyValueStorage, settings: Settings): void =>
  writeJson(storage, STORAGE_KEYS.settings, settings);

export interface DayProgress {
  attempts: number;
  completions: number;
  bestMs: number | null;
}

interface ProgressData {
  days: Record<string, DayProgress>;
  name: string;
}

/** Per-day attempts, personal bests and the daily streak. */
export class ProgressStore {
  private data: ProgressData;

  constructor(private readonly storage: KeyValueStorage) {
    const raw = readJson<Partial<ProgressData>>(storage, STORAGE_KEYS.progress);
    this.data = {
      days: raw?.days && typeof raw.days === 'object' ? raw.days : {},
      name: typeof raw?.name === 'string' ? sanitizeName(raw.name) : '',
    };
  }

  get name(): string {
    return this.data.name;
  }

  set name(value: string) {
    this.data.name = sanitizeName(value);
    this.save();
  }

  day(dateKey: string): DayProgress {
    return this.data.days[dateKey] ?? { attempts: 0, completions: 0, bestMs: null };
  }

  recordAttempt(dateKey: string): void {
    const day = { ...this.day(dateKey) };
    day.attempts++;
    this.data.days[dateKey] = day;
    this.save();
  }

  /** Returns true when this is a new personal best for the day. */
  recordCompletion(dateKey: string, timeMs: number): boolean {
    const day = { ...this.day(dateKey) };
    day.completions++;
    const improved = day.bestMs === null || timeMs < day.bestMs;
    if (improved) day.bestMs = timeMs;
    this.data.days[dateKey] = day;
    this.save();
    return improved;
  }

  /** Consecutive days completed, ending today (or yesterday if today isn't done yet). */
  streak(todayKey: string): number {
    let key = this.day(todayKey).completions > 0 ? todayKey : previousDateKey(todayKey);
    let count = 0;
    while (this.day(key).completions > 0) {
      count++;
      key = previousDateKey(key);
    }
    return count;
  }

  private save(): void {
    writeJson(this.storage, STORAGE_KEYS.progress, this.data);
  }
}
