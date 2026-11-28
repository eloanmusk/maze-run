import { describe, expect, it } from 'vitest';
import { ProgressStore, loadSettings } from '../src/app/stores';
import { MemoryStorage } from '../src/core/storage';
import { LocalLeaderboard } from '../src/leaderboard/LocalLeaderboard';
import { sanitizeName } from '../src/leaderboard/types';

const entry = (name: string, timeMs: number, dateKey = '2026-11-28') => ({
  name,
  timeMs,
  dateKey,
  submittedAt: timeMs,
});

describe('LocalLeaderboard', () => {
  it('keeps only each player best time and ranks by time', async () => {
    const board = new LocalLeaderboard(new MemoryStorage());
    expect((await board.submit(entry('ava', 90_000))).rank).toBe(1);
    expect((await board.submit(entry('ben', 80_000))).rank).toBe(1);
    const worse = await board.submit(entry('ava', 95_000));
    expect(worse).toEqual({ rank: 2, bestMs: 90_000, improved: false });
    const better = await board.submit(entry('ava', 70_000));
    expect(better).toEqual({ rank: 1, bestMs: 70_000, improved: true });
    const top = await board.top('2026-11-28', 10);
    expect(top.map((e) => [e.name, e.timeMs])).toEqual([
      ['ava', 70_000],
      ['ben', 80_000],
    ]);
    expect(await board.top('2026-11-27', 10)).toEqual([]);
  });
});

describe('ProgressStore', () => {
  it('tracks attempts, personal bests and streaks', () => {
    const store = new ProgressStore(new MemoryStorage());
    store.recordAttempt('2026-11-26');
    store.recordCompletion('2026-11-26', 120_000);
    store.recordCompletion('2026-11-27', 100_000);
    expect(store.recordCompletion('2026-11-27', 110_000)).toBe(false);
    expect(store.recordCompletion('2026-11-27', 90_000)).toBe(true);
    expect(store.day('2026-11-27').bestMs).toBe(90_000);
    expect(store.streak('2026-11-28')).toBe(2);
    store.recordCompletion('2026-11-28', 1);
    expect(store.streak('2026-11-28')).toBe(3);
  });

  it('persists and sanitises the player name', () => {
    const storage = new MemoryStorage();
    new ProgressStore(storage).name = '  <b>Ava</b>   the   Swift and Bold ';
    expect(new ProgressStore(storage).name).toBe('bAva/b the Swift');
  });
});

describe('settings', () => {
  it('falls back to safe defaults for bad data', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      'maze-run/settings/v1',
      '{"sensitivity": 99, "fov": "x", "quality": "ultra", "volume": -1}',
    );
    const s = loadSettings(storage);
    expect(s.sensitivity).toBe(3);
    expect(s.fov).toBe(62);
    expect(s.quality).toBe('high');
    expect(s.volume).toBe(0);
  });

  it('sanitises names', () => {
    expect(sanitizeName('\u0000hi\nthere')).toBe('hi there');
  });
});
