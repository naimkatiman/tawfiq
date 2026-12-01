/**
 * The guard store: plain data, never mutated. Every guard function takes a store and returns
 * a new one, so `step` can stay pure and a test can replay an effect list on a store of its own.
 * `storage.ts` is the only file that turns it into `localStorage` and back.
 */
import { CHECKS, type CachedFact, type Check, type EntryId, type FoodKey, type Lang, type PendingQuestion, type SealRecord } from '../contract';

export interface SealedEntry {
  /** Epoch milliseconds of the first answer. */
  readonly at: number;
  readonly record: SealRecord;
}

export interface PendingEntry {
  readonly at: number;
  readonly pending: PendingQuestion;
  /** Closings of this question on one local day, for the abandon rule. */
  readonly abandons: { readonly day: string; readonly count: number };
}

export interface FactEntry {
  readonly at: number;
  readonly cached: CachedFact;
}

/** What one barcode is known by. Derived from `sealed` and `pending`, never stored. */
export interface DigitsEntry {
  readonly sealedKey: FoodKey | null;
  readonly pendingKey: FoodKey | null;
}

export interface CheckLog {
  /** Every opening of the check, abandoned ones included. */
  readonly openings: readonly number[];
  /** Openings that count as a repeat (section 8). */
  readonly repeats: readonly number[];
}

export interface KeyEvent {
  readonly key: FoodKey;
  readonly at: number;
}

export interface ScanLog {
  readonly scans: readonly KeyEvent[];
  readonly stops: readonly KeyEvent[];
}

export interface GuardStore {
  /** False when `localStorage` is missing or throws. Then every verdict is quiet and nothing is "already answered". */
  readonly available: boolean;
  readonly sealed: Readonly<Record<string, SealedEntry>>;
  readonly index: Readonly<Record<string, DigitsEntry>>;
  readonly pending: Readonly<Record<string, PendingEntry>>;
  readonly food: Readonly<Record<string, FactEntry>>;
  readonly repeat: Readonly<Record<Check, CheckLog>>;
  readonly scans: ScanLog;
  readonly handover: Readonly<Partial<Record<Check, number>>>;
  readonly maxims: readonly EntryId[];
  readonly consent: readonly Check[];
  readonly lang: Lang | null;
  readonly sound: boolean;
}

export const EMPTY_LOG: CheckLog = { openings: [], repeats: [] };

export function emptyRepeat(): Record<Check, CheckLog> {
  return Object.fromEntries(CHECKS.map((check) => [check, EMPTY_LOG])) as Record<Check, CheckLog>;
}

export function emptyStore(available = true): GuardStore {
  return {
    available,
    sealed: {},
    index: {},
    pending: {},
    food: {},
    repeat: emptyRepeat(),
    scans: { scans: [], stops: [] },
    handover: {},
    maxims: [],
    consent: [],
    lang: null,
    sound: false,
  };
}

export function markUnavailable(store: GuardStore): GuardStore {
  return store.available ? { ...store, available: false } : store;
}

/** A copy of `record` with `key` set. */
export function withEntry<V>(record: Readonly<Record<string, V>>, key: string, value: V): Record<string, V> {
  return { ...record, [key]: value };
}

/** A copy of `record` without `key`. */
export function withoutEntry<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

/** Own entry only: a key such as "constructor" must not read the prototype. */
export function entryOf<V>(record: Readonly<Record<string, V>>, key: string): V | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
