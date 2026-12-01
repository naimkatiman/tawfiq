/**
 * Seals (spec section 8, law 4): a doubt answered once stays answered. A food key is sealed
 * until its fact or the ruleset version changes (the key changes with them) and is pruned
 * after FOOD_SEAL_MS. A window key is sealed only inside its time window.
 */
import { WINDOW_KEY, isFoodKey, isSealRecord, keyOfDoubt, type DoubtKey, type SealRecord } from '../contract';
import { reindex } from './index';
import {
  EVENT_RETAIN_MS,
  FOOD_SEAL_MS,
  PRAYER_WINDOW_MS,
  QIBLA_WINDOW_MS,
  SCAN_RETAIN_MS,
  SEALED_MAX,
  HANDOVER_QUIET_MS,
} from './limits';
import { entryOf, withEntry, withoutEntry, type CheckLog, type GuardStore, type SealedEntry } from './types';

export interface SealWindows {
  readonly prayer: number;
  readonly qibla: number;
}

/** Both are PROPOSALS awaiting a clinician (see limits.ts). */
export const SEAL_WINDOWS: SealWindows = { prayer: PRAYER_WINDOW_MS, qibla: QIBLA_WINDOW_MS };

export interface SealHit {
  readonly at: number;
  readonly record: SealRecord;
}

function lifetimeOf(key: DoubtKey, windows: SealWindows): number {
  if (isFoodKey(key)) return FOOD_SEAL_MS;
  return key === WINDOW_KEY.prayer ? windows.prayer : windows.qibla;
}

/**
 * A clock that moved back leaves a seal in the future. It still counts as live for one
 * lifetime in either direction, so a wrong clock keeps the app quiet and cannot hold a seal
 * for a year.
 */
const isLive = (entry: SealedEntry, key: DoubtKey, now: number, windows: SealWindows): boolean =>
  Math.abs(now - entry.at) < lifetimeOf(key, windows);

/** The seal the key holds right now, or null. Storage that cannot be read holds none, so nothing is ever "already answered" on a guess. */
export function checkSeal(store: GuardStore, key: DoubtKey, now: number, windows: SealWindows = SEAL_WINDOWS): SealHit | null {
  if (!store.available) return null;
  const entry = entryOf(store.sealed, key);
  return entry !== undefined && isLive(entry, key, now, windows) ? { at: entry.at, record: entry.record } : null;
}

function evictOldest(sealed: Readonly<Record<string, SealedEntry>>, keep: string): Record<string, SealedEntry> {
  const entries = Object.entries(sealed);
  if (entries.length <= SEALED_MAX) return { ...sealed };
  const oldestFirst = entries.filter(([key]) => key !== keep).sort(([, a], [, b]) => a.at - b.at);
  const evicted = new Set(oldestFirst.slice(0, entries.length - SEALED_MAX).map(([key]) => key));
  return Object.fromEntries(entries.filter(([key]) => !evicted.has(key)));
}

/**
 * Files a doubt with the verdict it got. A food key keeps its first answer while that answer
 * is live (law 4, L13): a repeat never reseals it. A window key restarts its window at the
 * newest verdict. A failed lookup has no key and is refused here as well as by the types.
 */
export function seal(store: GuardStore, record: SealRecord, now: number): GuardStore {
  if (!isSealRecord(record)) return store;
  const key = keyOfDoubt(record.doubt);
  const held = entryOf(store.sealed, key);
  const keepFirst = isFoodKey(key) && held !== undefined && isLive(held, key, now, SEAL_WINDOWS);
  const sealed = keepFirst ? store.sealed : evictOldest(withEntry(store.sealed, key, { at: now, record }), key);
  return reindex({ ...store, sealed, pending: withoutEntry(store.pending, key) });
}

function recentOnly(log: CheckLog, now: number): CheckLog {
  const recent = (at: number): boolean => Math.abs(now - at) < EVENT_RETAIN_MS;
  return { openings: log.openings.filter(recent), repeats: log.repeats.filter(recent) };
}

/** Drops everything that can no longer change an answer. Run once at startup, after `loadStore`. */
export function prune(store: GuardStore, now: number): GuardStore {
  const fresh = (at: number): boolean => Math.abs(now - at) < FOOD_SEAL_MS;
  const keepEntries = <V extends { readonly at: number }>(record: Readonly<Record<string, V>>) =>
    Object.fromEntries(Object.entries(record).filter(([, entry]) => fresh(entry.at)));
  const scanFresh = ({ at }: { readonly at: number }): boolean => Math.abs(now - at) < SCAN_RETAIN_MS;
  return reindex({
    ...store,
    sealed: keepEntries(store.sealed),
    pending: keepEntries(store.pending),
    food: keepEntries(store.food),
    repeat: {
      food: recentOnly(store.repeat.food, now),
      prayer: recentOnly(store.repeat.prayer, now),
      qibla: recentOnly(store.repeat.qibla, now),
    },
    scans: { scans: store.scans.scans.filter(scanFresh), stops: store.scans.stops.filter(scanFresh) },
    handover: Object.fromEntries(
      Object.entries(store.handover).filter(([, at]) => at !== undefined && Math.abs(now - at) < HANDOVER_QUIET_MS),
    ),
  });
}
