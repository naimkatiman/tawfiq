import { describe, expect, it } from 'vitest';
import type { CachedFact, PendingQuestion } from '../contract';
import { cacheFact, cachedFact, holdQuestion, lookupDigits } from './index';
import { FACTS_CACHE_MAX } from './limits';
import { shouldHandover } from './pattern';
import { seal } from './seal';
import { emptyStore } from './types';
import { CLEAN, DAY, HOUR, MINUTE, MORNING, deepFreeze, foodDoubt, foodSeal, gtinOf } from './fixtures';

const questionOf = (n: number, version?: string): PendingQuestion => ({
  doubt: foodDoubt(n, undefined, version),
  questionId: 'food.q.listed',
});

describe('lookupDigits', () => {
  it('knows nothing about digits it never saw, and on an unreadable store', () => {
    expect(lookupDigits(emptyStore(), gtinOf(1))).toEqual({});
  });

  it('returns the sealed key for a sealed pack', () => {
    const doubt = foodDoubt(1);
    expect(lookupDigits(seal(emptyStore(), foodSeal(doubt), MORNING), doubt.gtin14)).toEqual({ sealedKey: doubt.key });
  });

  it('returns the question a rescan comes back to, with its answers', () => {
    const pending = questionOf(1);
    expect(lookupDigits(holdQuestion(emptyStore(), pending, MORNING), pending.doubt.gtin14)).toEqual({ pendingQuestion: pending });
  });

  it('keeps other digits apart', () => {
    const store = seal(emptyStore(), foodSeal(foodDoubt(1)), MORNING);
    expect(lookupDigits(store, gtinOf(2))).toEqual({});
  });

  it('prefers the newest seal when a changed ruleset version left two keys for one pack', () => {
    const oldDoubt = foodDoubt(1, undefined, 'v1');
    const newDoubt = foodDoubt(1, undefined, 'v2');
    let store = seal(emptyStore(), foodSeal(oldDoubt), MORNING);
    store = seal(store, foodSeal(newDoubt), MORNING + DAY);
    expect(lookupDigits(store, gtinOf(1)).sealedKey).toBe(newDoubt.key);
  });

  it('does not read the prototype for a name such as constructor', () => {
    expect(lookupDigits(emptyStore(), 'constructor')).toEqual({});
  });
});

describe('cacheFact and cachedFact', () => {
  const cached: CachedFact = { gtin14: gtinOf(7), fact: CLEAN, name: 'Kaya spread' };

  it('returns what was cached, and nothing for other digits', () => {
    const store = cacheFact(emptyStore(), cached, MORNING);
    expect(cachedFact(store, cached.gtin14)).toEqual(cached);
    expect(cachedFact(store, gtinOf(8))).toBeUndefined();
  });

  it('replaces the entry for the same digits', () => {
    const changed: CachedFact = { ...cached, fact: { check: 'food', kind: 'mark_recorded' } };
    const store = cacheFact(cacheFact(emptyStore(), cached, MORNING), changed, MORNING + MINUTE);
    expect(cachedFact(store, cached.gtin14)).toEqual(changed);
    expect(Object.keys(store.food)).toHaveLength(1);
  });

  it('holds at most FACTS_CACHE_MAX entries and drops the oldest first', () => {
    let store = emptyStore();
    for (let n = 1; n <= FACTS_CACHE_MAX + 3; n += 1) {
      store = cacheFact(store, { gtin14: gtinOf(n), fact: CLEAN, name: null }, MORNING + n * MINUTE);
    }
    expect(Object.keys(store.food)).toHaveLength(FACTS_CACHE_MAX);
    expect(cachedFact(store, gtinOf(1))).toBeUndefined();
    expect(cachedFact(store, gtinOf(3))).toBeUndefined();
    expect(cachedFact(store, gtinOf(4))).toBeDefined();
    expect(cachedFact(store, gtinOf(FACTS_CACHE_MAX + 3))).toBeDefined();
  });

  it('never changes the store it is given', () => {
    const store = deepFreeze(emptyStore());
    expect(() => cacheFact(store, cached, MORNING)).not.toThrow();
    expect(Object.keys(store.food)).toHaveLength(0);
  });
});

describe('holdQuestion', () => {
  const repeatsOf = (store: ReturnType<typeof emptyStore>): number => store.repeat.food.repeats.length;

  it('counts three closings of one key in a day as one repeat, and not before', () => {
    const pending = questionOf(1);
    let store = holdQuestion(emptyStore(), pending, MORNING);
    store = holdQuestion(store, pending, MORNING + HOUR);
    expect(repeatsOf(store)).toBe(0);
    store = holdQuestion(store, pending, MORNING + 2 * HOUR);
    expect(repeatsOf(store)).toBe(1);
  });

  it('counts six closings as two repeats', () => {
    const pending = questionOf(1);
    let store = emptyStore();
    for (let closing = 0; closing < 6; closing += 1) store = holdQuestion(store, pending, MORNING + closing * MINUTE);
    expect(repeatsOf(store)).toBe(2);
  });

  it('does not add closings on different days or of different keys', () => {
    let store = emptyStore();
    for (let day = 0; day < 3; day += 1) store = holdQuestion(store, questionOf(1), MORNING + day * DAY);
    for (let n = 2; n <= 4; n += 1) store = holdQuestion(store, questionOf(n), MORNING);
    expect(repeatsOf(store)).toBe(0);
  });

  it('does not trigger a handover by itself at the first repeat', () => {
    let store = emptyStore();
    for (let closing = 0; closing < 3; closing += 1) store = holdQuestion(store, questionOf(1), MORNING + closing * MINUTE);
    expect(shouldHandover(store, MORNING + 5 * MINUTE)).toBeNull();
  });

  it('never changes the store it is given', () => {
    const store = deepFreeze(emptyStore());
    expect(() => holdQuestion(store, questionOf(1), MORNING)).not.toThrow();
    expect(Object.keys(store.pending)).toHaveLength(0);
  });
});
