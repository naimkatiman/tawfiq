import { describe, expect, it } from 'vitest';
import type { FailedFoodDoubt, SealRecord } from '../contract';
import { cacheFact, holdQuestion, lookupDigits } from './index';
import { markHandover, recordRepeat, recordScan } from './pattern';
import { SEALED_MAX } from './limits';
import { checkSeal, prune, seal, type SealWindows } from './seal';
import { emptyStore } from './types';
import { CLEAN, DAY, MINUTE, MORNING, VERSION, deepFreeze, filmedPrayerSeal, foodDoubt, foodSeal, gtinOf, prayerSeal, qiblaSeal } from './fixtures';
import { foodKey } from './key';

/** Written out here, not read from the module under test. */
const WINDOWS: SealWindows = { prayer: 10 * MINUTE, qibla: 20 * MINUTE };

describe('food seals', () => {
  const doubt = foodDoubt(1);
  const record = foodSeal(doubt);

  it('hold nothing before a verdict, then hold the record and its instant', () => {
    expect(checkSeal(emptyStore(), doubt.key, MORNING, WINDOWS)).toBeNull();
    const sealed = seal(emptyStore(), record, MORNING);
    expect(checkSeal(sealed, doubt.key, MORNING + 5 * MINUTE, WINDOWS)).toEqual({ at: MORNING, record });
  });

  it('stay sealed for 29 days and open at 30', () => {
    const sealed = seal(emptyStore(), record, MORNING);
    expect(checkSeal(sealed, doubt.key, MORNING + 29 * DAY, WINDOWS)).not.toBeNull();
    expect(checkSeal(sealed, doubt.key, MORNING + 30 * DAY, WINDOWS)).toBeNull();
  });

  it('keep the first answer: a second verdict does not reseal or move the instant', () => {
    const first = seal(emptyStore(), record, MORNING);
    const later: SealRecord = {
      doubt: { ...doubt, answers: ['hollow', 'solid'] },
      decision: { type: 'verdict', entryId: 'food.real-doubt', preview: true },
    };
    const again = seal(first, later, MORNING + DAY);
    expect(checkSeal(again, doubt.key, MORNING + DAY, WINDOWS)).toEqual({ at: MORNING, record });
  });

  it('open again when the fact changes or the ruleset version changes, because the key changes', () => {
    const sealed = seal(emptyStore(), record, MORNING);
    const changedFact = foodKey(doubt.gtin14, CLEAN, VERSION);
    const changedVersion = foodKey(doubt.gtin14, doubt.observation, '2026.12.01-draft3');
    expect(checkSeal(sealed, changedFact, MORNING, WINDOWS)).toBeNull();
    expect(checkSeal(sealed, changedVersion, MORNING, WINDOWS)).toBeNull();
  });

  it('are reseal-able after they expire', () => {
    const sealed = seal(emptyStore(), record, MORNING);
    const later = MORNING + 31 * DAY;
    const resealed = seal(sealed, record, later);
    expect(checkSeal(resealed, doubt.key, later, WINDOWS)?.at).toBe(later);
  });

  it('clear the question held for the same key', () => {
    const held = holdQuestion(emptyStore(), { doubt: { ...doubt, answers: [] }, questionId: 'food.q.listed' }, MORNING);
    expect(lookupDigits(held, doubt.gtin14).pendingQuestion).toBeDefined();
    const sealed = seal(held, record, MORNING + MINUTE);
    expect(lookupDigits(sealed, doubt.gtin14)).toEqual({ sealedKey: doubt.key });
  });

  it('never hold a failed lookup', () => {
    const failed: FailedFoodDoubt = {
      check: 'food',
      gtin14: gtinOf(1),
      via: 'scan',
      name: null,
      observation: { check: 'food', kind: 'lookup_failed' },
      key: null,
      answers: [],
    };
    const bad = { doubt: failed, decision: record.decision } as unknown as SealRecord;
    const store = emptyStore();
    expect(seal(store, bad, MORNING)).toBe(store);
  });

  it('refuse a verdict that belongs to another check', () => {
    const bad = { doubt: foodSeal(doubt).doubt, decision: prayerSeal.decision } as unknown as SealRecord;
    const store = emptyStore();
    expect(seal(store, bad, MORNING)).toBe(store);
  });
});

describe('window seals', () => {
  it('hold a prayer for 10 minutes and let go at the 10th', () => {
    const sealed = seal(emptyStore(), prayerSeal, MORNING);
    expect(checkSeal(sealed, 'prayer:window', MORNING + 9 * MINUTE, WINDOWS)).not.toBeNull();
    expect(checkSeal(sealed, 'prayer:window', MORNING + 10 * MINUTE, WINDOWS)).toBeNull();
    expect(checkSeal(sealed, 'prayer:window', MORNING + 11 * MINUTE, WINDOWS)).toBeNull();
  });

  it('hold a qibla for 20 minutes and keep the two windows apart', () => {
    const sealed = seal(emptyStore(), qiblaSeal, MORNING);
    expect(checkSeal(sealed, 'qibla:window', MORNING + 19 * MINUTE, WINDOWS)).not.toBeNull();
    expect(checkSeal(sealed, 'qibla:window', MORNING + 20 * MINUTE, WINDOWS)).toBeNull();
    expect(checkSeal(sealed, 'prayer:window', MORNING, WINDOWS)).toBeNull();
  });

  it('restart the window at the newest verdict', () => {
    const first = seal(emptyStore(), prayerSeal, MORNING);
    const second = seal(first, prayerSeal, MORNING + 11 * MINUTE);
    expect(checkSeal(second, 'prayer:window', MORNING + 15 * MINUTE, WINDOWS)?.at).toBe(MORNING + 11 * MINUTE);
  });

  it('start the prayer window from a filmed session that gave no verdict', () => {
    const sealed = seal(emptyStore(), filmedPrayerSeal, MORNING);
    expect(checkSeal(sealed, 'prayer:window', MORNING + MINUTE, WINDOWS)?.record.decision).toBeNull();
  });

  it('use the windows it is given', () => {
    const sealed = seal(emptyStore(), prayerSeal, MORNING);
    expect(checkSeal(sealed, 'prayer:window', MORNING + 15 * MINUTE, { prayer: 30 * MINUTE, qibla: 30 * MINUTE })).not.toBeNull();
  });
});

describe('seals and the clock and storage', () => {
  it('hold nothing when storage is unavailable, so nothing is ever called already answered', () => {
    const sealed = seal(emptyStore(false), foodSeal(foodDoubt(1)), MORNING);
    expect(checkSeal(sealed, foodDoubt(1).key, MORNING, WINDOWS)).toBeNull();
    expect(checkSeal(seal(emptyStore(false), prayerSeal, MORNING), 'prayer:window', MORNING, WINDOWS)).toBeNull();
  });

  it('do not live a year on a clock that was set forward and back', () => {
    const sealed = seal(emptyStore(), foodSeal(foodDoubt(1)), MORNING + 365 * DAY);
    expect(checkSeal(sealed, foodDoubt(1).key, MORNING, WINDOWS)).toBeNull();
  });

  it('never change the store they are given', () => {
    const store = deepFreeze(emptyStore());
    expect(() => seal(store, foodSeal(foodDoubt(1)), MORNING)).not.toThrow();
    expect(Object.keys(store.sealed)).toHaveLength(0);
  });

  it('keep at most SEALED_MAX seals and drop the oldest first', () => {
    let store = emptyStore();
    for (let n = 1; n <= SEALED_MAX + 5; n += 1) store = seal(store, foodSeal(foodDoubt(n)), MORNING + n * MINUTE);
    expect(Object.keys(store.sealed)).toHaveLength(SEALED_MAX);
    expect(checkSeal(store, foodDoubt(1).key, MORNING + 400 * MINUTE, WINDOWS)).toBeNull();
    expect(checkSeal(store, foodDoubt(SEALED_MAX + 5).key, MORNING + 400 * MINUTE, WINDOWS)).not.toBeNull();
    expect(lookupDigits(store, foodDoubt(1).gtin14)).toEqual({});
  });
});

describe('prune', () => {
  it('drops seals, questions and cached facts older than 30 days and keeps newer ones', () => {
    const oldDoubt = foodDoubt(1);
    const newDoubt = foodDoubt(2);
    let store = seal(emptyStore(), foodSeal(oldDoubt), MORNING);
    store = seal(store, foodSeal(newDoubt), MORNING + 20 * DAY);
    store = holdQuestion(store, { doubt: { ...foodDoubt(3), answers: [] }, questionId: 'food.q.listed' }, MORNING);
    store = cacheFact(store, { gtin14: gtinOf(4), fact: CLEAN, name: null }, MORNING);
    store = cacheFact(store, { gtin14: gtinOf(5), fact: CLEAN, name: null }, MORNING + 20 * DAY);
    const pruned = prune(store, MORNING + 31 * DAY);
    expect(Object.keys(pruned.sealed)).toEqual([newDoubt.key]);
    expect(Object.keys(pruned.pending)).toEqual([]);
    expect(Object.keys(pruned.food)).toEqual([gtinOf(5)]);
    expect(lookupDigits(pruned, oldDoubt.gtin14)).toEqual({});
    expect(lookupDigits(pruned, newDoubt.gtin14)).toEqual({ sealedKey: newDoubt.key });
  });

  it('drops pattern events that can no longer count and keeps the ones that can', () => {
    let store = recordRepeat(emptyStore(), 'prayer', MORNING);
    store = recordRepeat(store, 'prayer', MORNING + 8 * DAY);
    store = recordScan(store, foodDoubt(1).key, MORNING);
    store = recordScan(store, foodDoubt(2).key, MORNING + 8 * DAY + 1);
    store = markHandover(store, 'food', MORNING);
    store = markHandover(store, 'qibla', MORNING + 5 * DAY);
    const pruned = prune(store, MORNING + 10 * DAY);
    expect(pruned.repeat.prayer.repeats).toEqual([MORNING + 8 * DAY]);
    expect(pruned.scans.scans).toEqual([{ key: foodDoubt(2).key, at: MORNING + 8 * DAY + 1 }]);
    expect(pruned.handover).toEqual({ qibla: MORNING + 5 * DAY });
  });

  it('never change the store it is given', () => {
    const store = deepFreeze(seal(emptyStore(), foodSeal(foodDoubt(1)), MORNING));
    expect(() => prune(store, MORNING + 31 * DAY)).not.toThrow();
    expect(Object.keys(store.sealed)).toHaveLength(1);
  });
});
