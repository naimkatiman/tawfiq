import { describe, expect, it } from 'vitest';
import type { Check } from '../contract';
import {
  handoverActive,
  markHandover,
  quiet,
  recordOpening,
  recordRepeat,
  recordScan,
  recordStop,
  shouldHandover,
} from './pattern';
import { emptyStore, type GuardStore } from './types';
import { DAY, HOUR, MINUTE, MORNING, at, deepFreeze, foodDoubt } from './fixtures';

const key = (n: number) => foodDoubt(n).key;

function times(store: GuardStore, count: number, step: (s: GuardStore, i: number) => GuardStore): GuardStore {
  let next = store;
  for (let i = 0; i < count; i += 1) next = step(next, i);
  return next;
}

describe('openings of prayer and qibla', () => {
  it('count the first opening of a day as an opening and not as a repeat', () => {
    const store = recordOpening(emptyStore(), 'prayer', MORNING);
    expect(store.repeat.prayer).toEqual({ openings: [MORNING], repeats: [] });
  });

  it('count a second opening the same day as a repeat, at minute 11 as at minute 2', () => {
    for (const minutes of [2, 11, 600]) {
      const store = recordOpening(recordOpening(emptyStore(), 'prayer', MORNING), 'prayer', MORNING + minutes * MINUTE);
      expect(store.repeat.prayer.repeats, `${minutes} min`).toEqual([MORNING + minutes * MINUTE]);
    }
  });

  it('do not count the first opening of the next local day as a repeat', () => {
    const store = recordOpening(recordOpening(emptyStore(), 'qibla', at(30, 23, 50)), 'qibla', at(31, 0, 10));
    expect(store.repeat.qibla.repeats).toEqual([]);
  });

  it('keep the two checks apart', () => {
    const store = recordOpening(recordOpening(emptyStore(), 'prayer', MORNING), 'qibla', MORNING + MINUTE);
    expect(store.repeat.qibla.repeats).toEqual([]);
  });

  it('are not turned into repeats for food, which counts a sealed opening by recordRepeat', () => {
    const store = times(emptyStore(), 3, (s, i) => recordOpening(s, 'food', MORNING + i * MINUTE));
    expect(store.repeat.food.repeats).toEqual([]);
  });
});

describe('handover by repeats', () => {
  it('fires at the 3rd repeat of one check in a local day and not at the 2nd', () => {
    const two = times(emptyStore(), 2, (s, i) => recordRepeat(s, 'food', MORNING + i * MINUTE));
    expect(shouldHandover(two, MORNING + 5 * MINUTE)).toBeNull();
    expect(shouldHandover(recordRepeat(two, 'food', MORNING + 3 * MINUTE), MORNING + 5 * MINUTE)).toBe('food');
  });

  it('counts qibla openings: the 4th opening of a day is its 3rd repeat', () => {
    const three = times(emptyStore(), 3, (s, i) => recordOpening(s, 'qibla', MORNING + i * HOUR));
    expect(shouldHandover(three, MORNING + 4 * HOUR)).toBeNull();
    expect(shouldHandover(recordOpening(three, 'qibla', MORNING + 3 * HOUR), MORNING + 4 * HOUR)).toBe('qibla');
  });

  it('does not add repeats of different checks together', () => {
    let store = recordRepeat(emptyStore(), 'food', MORNING);
    store = recordRepeat(recordRepeat(store, 'prayer', MORNING), 'qibla', MORNING);
    expect(shouldHandover(store, MORNING + MINUTE)).toBeNull();
  });

  it('fires on repeats on 5 of the last 7 days, not on 4', () => {
    const onDays = (days: readonly number[]) =>
      days.reduce((store, back) => recordRepeat(store, 'qibla', at(30 - back, 9)), emptyStore());
    expect(shouldHandover(onDays([0, 1, 2, 3]), at(30, 20))).toBeNull();
    expect(shouldHandover(onDays([0, 1, 2, 3, 6]), at(30, 20))).toBe('qibla');
  });

  it('does not count a repeat 7 days back, which is outside the last 7 days', () => {
    const store = [0, 1, 2, 3, 7].reduce((s, back) => recordRepeat(s, 'qibla', at(30 - back, 9)), emptyStore());
    expect(shouldHandover(store, at(30, 20))).toBeNull();
  });
});

describe('the prayer pattern', () => {
  it('fires on the 3rd opening of a local day, answered or not', () => {
    const two = times(emptyStore(), 2, (s, i) => recordOpening(s, 'prayer', MORNING + i * HOUR));
    expect(shouldHandover(two, MORNING + 3 * HOUR)).toBeNull();
    expect(shouldHandover(recordOpening(two, 'prayer', MORNING + 2 * HOUR), MORNING + 3 * HOUR)).toBe('prayer');
  });

  it('does not count openings of earlier days', () => {
    let store = times(emptyStore(), 2, (s, i) => recordOpening(s, 'prayer', at(29, 9 + i)));
    store = recordOpening(store, 'prayer', at(30, 9));
    expect(shouldHandover(store, at(30, 10))).toBeNull();
  });
});

describe('the stop pattern', () => {
  it('fires at stops on 5 distinct keys in a local day and not at 4', () => {
    const four = times(emptyStore(), 4, (s, i) => recordStop(s, key(i + 1), MORNING + i * MINUTE));
    expect(shouldHandover(four, MORNING + HOUR)).toBeNull();
    expect(shouldHandover(recordStop(four, key(5), MORNING + 5 * MINUTE), MORNING + HOUR)).toBe('food');
  });

  it('does not count the same key twice', () => {
    const store = times(emptyStore(), 6, (s, i) => recordStop(s, key(1), MORNING + i * MINUTE));
    expect(store.scans.stops).toHaveLength(1);
    expect(shouldHandover(store, MORNING + HOUR)).toBeNull();
  });

  it('does not add stops of different days together', () => {
    const store = times(emptyStore(), 5, (s, i) => recordStop(s, key(i + 1), at(26 + i, 12)));
    expect(shouldHandover(store, at(30, 13))).toBeNull();
  });
});

describe('after a handover', () => {
  const due = times(emptyStore(), 3, (s, i) => recordRepeat(s, 'food', MORNING + i * MINUTE));

  it('quiets only that check, for 7 days', () => {
    const marked = markHandover(due, 'food', MORNING + 10 * MINUTE);
    const checkAt = (check: Check, ms: number) => quiet(marked, check, ms);
    expect(checkAt('food', MORNING + 10 * MINUTE)).toBe(true);
    expect(checkAt('food', MORNING + 10 * MINUTE + 6 * DAY)).toBe(true);
    expect(checkAt('food', MORNING + 10 * MINUTE + 7 * DAY)).toBe(false);
    expect(checkAt('prayer', MORNING + 20 * MINUTE)).toBe(false);
    expect(checkAt('qibla', MORNING + 20 * MINUTE)).toBe(false);
  });

  it('does not offer the notice again for 7 days, then offers it if the pattern still stands', () => {
    const marked = markHandover(due, 'food', MORNING + 10 * MINUTE);
    expect(shouldHandover(marked, MORNING + 20 * MINUTE)).toBeNull();
    expect(handoverActive(marked, 'food', MORNING + 6 * DAY)).toBe(true);
    const again = times(marked, 3, (s, i) => recordRepeat(s, 'food', MORNING + 8 * DAY + i * MINUTE));
    expect(shouldHandover(again, MORNING + 8 * DAY + HOUR)).toBe('food');
  });
});

describe('the quiet cap on distinct scans', () => {
  const scan = (store: GuardStore, count: number, gap: number, start = MORNING) =>
    times(store, count, (s, i) => recordScan(s, key(i + 1), start + i * gap));

  it('lets ten packs in 30 minutes pass and quiets the 11th', () => {
    expect(quiet(scan(emptyStore(), 10, MINUTE), 'food', MORNING + 10 * MINUTE)).toBe(false);
    expect(quiet(scan(emptyStore(), 11, MINUTE), 'food', MORNING + 11 * MINUTE)).toBe(true);
  });

  it('does not count packs spread over more than 30 minutes', () => {
    expect(quiet(scan(emptyStore(), 11, 4 * MINUTE), 'food', MORNING + 44 * MINUTE)).toBe(false);
  });

  it('quiets past 30 distinct packs in a local day, and not at 30', () => {
    expect(quiet(scan(emptyStore(), 30, 20 * MINUTE), 'food', MORNING + 600 * MINUTE)).toBe(false);
    expect(quiet(scan(emptyStore(), 31, 20 * MINUTE), 'food', MORNING + 620 * MINUTE)).toBe(true);
  });

  it('counts one pack scanned again and again as one', () => {
    const store = times(emptyStore(), 40, (s, i) => recordScan(s, key(1), MORNING + i * 10_000));
    expect(quiet(store, 'food', MORNING + 10 * MINUTE)).toBe(false);
  });

  it('does not quiet prayer or qibla', () => {
    const store = scan(emptyStore(), 40, MINUTE);
    expect(quiet(store, 'prayer', MORNING + HOUR)).toBe(false);
    expect(quiet(store, 'qibla', MORNING + HOUR)).toBe(false);
  });
});

describe('storage unavailable', () => {
  it('quiets every check and never offers a handover', () => {
    const store = times(emptyStore(false), 5, (s, i) => recordRepeat(s, 'food', MORNING + i));
    for (const check of ['food', 'prayer', 'qibla'] as const) expect(quiet(store, check, MORNING)).toBe(true);
    expect(shouldHandover(store, MORNING)).toBeNull();
  });
});

describe('purity', () => {
  it('no recorder changes the store it is given', () => {
    const store = deepFreeze(emptyStore());
    expect(() => {
      recordRepeat(store, 'food', MORNING);
      recordOpening(store, 'prayer', MORNING);
      recordScan(store, key(1), MORNING);
      recordStop(store, key(1), MORNING);
      markHandover(store, 'food', MORNING);
    }).not.toThrow();
  });
});
