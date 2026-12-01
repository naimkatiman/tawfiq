/**
 * The digits index and what hangs off a barcode: the facts cache and the question a rescan
 * returns to. Read on the first valid barcode read, before any leaf moves, so the lock travel
 * and its vibration never play for a sealed pack (spec section 8, L13).
 *
 * The index is derived: `reindex` rebuilds it from `sealed` and `pending` after every write
 * that touches either, so it cannot drift from them and is not persisted on its own.
 */
import type { CachedFact, FoodKey, PendingQuestion } from '../contract';
import { localDayKey } from './day';
import { ABANDONS_PER_REPEAT, FACTS_CACHE_MAX } from './limits';
import { recordRepeat } from './pattern';
import { entryOf, withEntry, type DigitsEntry, type GuardStore } from './types';

export interface DigitsHit {
  /** The food key last sealed for these digits. The machine still recomputes the key from the cached fact and checks the seal. */
  readonly sealedKey?: FoodKey;
  readonly pendingQuestion?: PendingQuestion;
}

/** Newest entry per barcode wins when a changed fact or version left two keys behind it. */
function newestPerDigits<K extends string>(
  entries: readonly { readonly gtin14: string; readonly key: K; readonly at: number }[],
): Map<string, { readonly key: K; readonly at: number }> {
  const best = new Map<string, { readonly key: K; readonly at: number }>();
  for (const { gtin14, key, at } of entries) {
    const held = best.get(gtin14);
    if (held === undefined || at > held.at) best.set(gtin14, { key, at });
  }
  return best;
}

export function reindex(store: GuardStore): GuardStore {
  const sealed = newestPerDigits(
    Object.values(store.sealed).flatMap(({ at, record }) =>
      record.doubt.check === 'food' ? [{ gtin14: record.doubt.gtin14, key: record.doubt.key, at }] : [],
    ),
  );
  const pending = newestPerDigits(
    Object.values(store.pending).map(({ at, pending: held }) => ({ gtin14: held.doubt.gtin14, key: held.doubt.key, at })),
  );
  const index: Record<string, DigitsEntry> = {};
  for (const gtin14 of new Set([...sealed.keys(), ...pending.keys()])) {
    index[gtin14] = { sealedKey: sealed.get(gtin14)?.key ?? null, pendingKey: pending.get(gtin14)?.key ?? null };
  }
  return { ...store, index };
}

export function lookupDigits(store: GuardStore, gtin14: string): DigitsHit {
  const entry = entryOf(store.index, gtin14);
  if (entry === undefined) return {};
  const held = entry.pendingKey === null ? undefined : entryOf(store.pending, entry.pendingKey);
  return {
    ...(entry.sealedKey === null ? {} : { sealedKey: entry.sealedKey }),
    ...(held === undefined ? {} : { pendingQuestion: held.pending }),
  };
}

export function cachedFact(store: GuardStore, gtin14: string): CachedFact | undefined {
  return entryOf(store.food, gtin14)?.cached;
}

/** The oldest entries go first once the cache is past its size. */
export function cacheFact(store: GuardStore, cached: CachedFact, now: number): GuardStore {
  const food = withEntry(store.food, cached.gtin14, { at: now, cached });
  const overflow = Object.entries(food).length - FACTS_CACHE_MAX;
  if (overflow <= 0) return { ...store, food };
  const oldestFirst = Object.entries(food)
    .filter(([gtin14]) => gtin14 !== cached.gtin14)
    .sort(([, a], [, b]) => a.at - b.at);
  const evicted = new Set(oldestFirst.slice(0, overflow).map(([gtin14]) => gtin14));
  return { ...store, food: Object.fromEntries(Object.entries(food).filter(([gtin14]) => !evicted.has(gtin14))) };
}

/**
 * S03 was closed unanswered. A rescan returns to this question. Every
 * ABANDONS_PER_REPEAT-th closing of one key on one local day counts as one repeat.
 */
export function holdQuestion(store: GuardStore, pending: PendingQuestion, now: number): GuardStore {
  const key = pending.doubt.key;
  const day = localDayKey(now);
  const before = entryOf(store.pending, key)?.abandons;
  const count = before !== undefined && before.day === day ? before.count + 1 : 1;
  const held = reindex({
    ...store,
    pending: withEntry(store.pending, key, { at: now, pending, abandons: { day, count } }),
  });
  return count % ABANDONS_PER_REPEAT === 0 ? recordRepeat(held, 'food', now) : held;
}
