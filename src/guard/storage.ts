/**
 * The only impure file of the guard: the store to and from `localStorage` (spec section 8).
 * Nothing from the web storage API is trusted. The object may be missing, its accessor may
 * throw (blocked site data), a write may throw (a private window, a full quota), and a value
 * may come from an older build or from nothing of ours. Every read is checked and a value
 * that fails is dropped, not repaired. No frame, location or free text is ever written.
 */
import {
  CHECKS,
  isCheck,
  isDoubtKey,
  isEntryId,
  isFoodKey,
  isLang,
  isPendingQuestion,
  isSealRecord,
  isCachedFact,
  keyOfDoubt,
  type Check,
  type EntryId,
} from '../contract';
import { reindex } from './index';
import { emptyRepeat, emptyStore, type CheckLog, type GuardStore, type KeyEvent } from './types';

/** The part of `Storage` the guard uses, so a test can pass a fake. */
export interface StorageArea {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEYS = {
  sealed: 'tawfiq.sealed.v1',
  repeat: 'tawfiq.repeat.v1',
  scans: 'tawfiq.scans.v1',
  maxims: 'tawfiq.maxims.v1',
  handover: 'tawfiq.handover.v1',
  pending: 'tawfiq.pending.v1',
  food: 'tawfiq.food.v1',
  consent: 'tawfiq.consent.v1',
  lang: 'tawfiq.lang.v1',
  sound: 'tawfiq.sound.v1',
} as const;

const PROBE_KEY = 'tawfiq.probe';

/** `localStorage` itself can throw on access, and does not exist outside a browser. */
export function defaultArea(): StorageArea | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

type Fields = Readonly<Record<string, unknown>>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const timesOf = (value: unknown): readonly number[] => (Array.isArray(value) ? value.filter(isTime) : []);

function read(area: StorageArea, key: string): unknown {
  const raw = area.getItem(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** Entries that pass `accept`; `accept` returns the value to keep or undefined to drop it. */
function entriesOf<V>(value: unknown, accept: (key: string, entry: Fields) => V | undefined): Record<string, V> {
  if (!isFields(value)) return {};
  const kept: Record<string, V> = {};
  for (const [key, entry] of Object.entries(value)) {
    const accepted = isFields(entry) ? accept(key, entry) : undefined;
    if (accepted !== undefined) kept[key] = accepted;
  }
  return kept;
}

function sealedOf(value: unknown): GuardStore['sealed'] {
  return entriesOf(value, (key, entry) =>
    isDoubtKey(key) && isTime(entry.at) && isSealRecord(entry.record) && keyOfDoubt(entry.record.doubt) === key
      ? { at: entry.at, record: entry.record }
      : undefined,
  );
}

function pendingOf(value: unknown): GuardStore['pending'] {
  return entriesOf(value, (key, entry) => {
    const { abandons, pending } = entry;
    const countOk = isFields(abandons) && typeof abandons.day === 'string' && Number.isInteger(abandons.count) && Number(abandons.count) > 0;
    if (!isTime(entry.at) || !isPendingQuestion(pending) || pending.doubt.key !== key || !countOk || !isFields(abandons)) return undefined;
    return { at: entry.at, pending, abandons: { day: String(abandons.day), count: Number(abandons.count) } };
  });
}

function factsOf(value: unknown): GuardStore['food'] {
  return entriesOf(value, (key, entry) =>
    isTime(entry.at) && isCachedFact(entry.cached) && entry.cached.gtin14 === key ? { at: entry.at, cached: entry.cached } : undefined,
  );
}

function repeatOf(value: unknown): Record<Check, CheckLog> {
  const log = emptyRepeat();
  if (!isFields(value)) return log;
  for (const check of CHECKS) {
    const held = value[check];
    if (isFields(held)) log[check] = { openings: timesOf(held.openings), repeats: timesOf(held.repeats) };
  }
  return log;
}

function eventsOf(value: unknown): readonly KeyEvent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((event): KeyEvent[] =>
    isFields(event) && isFoodKey(event.key) && isTime(event.at) ? [{ key: event.key, at: event.at }] : [],
  );
}

function handoverOf(value: unknown): GuardStore['handover'] {
  if (!isFields(value)) return {};
  return Object.fromEntries(CHECKS.flatMap((check) => (isTime(value[check]) ? [[check, value[check]]] : [])));
}

const listOf = <T extends string>(value: unknown, accept: (item: unknown) => item is T): readonly T[] =>
  Array.isArray(value) ? [...new Set(value.filter(accept))] : [];

/** Writes and removes one probe key: some private windows read fine and throw only on a write. */
function probe(area: StorageArea): void {
  area.setItem(PROBE_KEY, '1');
  area.removeItem(PROBE_KEY);
}

/**
 * Reads the whole store. When storage is missing or throws, returns an empty store with
 * `available: false`: the guards then fail quiet (every verdict sealed, nothing "already answered").
 */
export function loadStore(area: StorageArea | null = defaultArea()): GuardStore {
  if (area === null) return emptyStore(false);
  try {
    probe(area);
    const scans = read(area, STORAGE_KEYS.scans);
    const lang = read(area, STORAGE_KEYS.lang);
    return reindex({
      ...emptyStore(true),
      sealed: sealedOf(read(area, STORAGE_KEYS.sealed)),
      pending: pendingOf(read(area, STORAGE_KEYS.pending)),
      food: factsOf(read(area, STORAGE_KEYS.food)),
      repeat: repeatOf(read(area, STORAGE_KEYS.repeat)),
      scans: isFields(scans) ? { scans: eventsOf(scans.scans), stops: eventsOf(scans.stops) } : { scans: [], stops: [] },
      handover: handoverOf(read(area, STORAGE_KEYS.handover)),
      maxims: listOf<EntryId>(read(area, STORAGE_KEYS.maxims), isEntryId),
      consent: listOf<Check>(read(area, STORAGE_KEYS.consent), isCheck),
      lang: isLang(lang) ? lang : null,
      sound: read(area, STORAGE_KEYS.sound) === true,
    });
  } catch {
    return emptyStore(false);
  }
}

/** Writes the whole store. `available: false` when any write throws; the caller then marks the store quiet. */
export function saveStore(store: GuardStore, area: StorageArea | null = defaultArea()): { readonly available: boolean } {
  if (area === null) return { available: false };
  const values: Readonly<Record<keyof typeof STORAGE_KEYS, unknown>> = {
    sealed: store.sealed,
    repeat: store.repeat,
    scans: store.scans,
    maxims: store.maxims,
    handover: store.handover,
    pending: store.pending,
    food: store.food,
    consent: store.consent,
    lang: store.lang,
    sound: store.sound,
  };
  try {
    for (const name of Object.keys(STORAGE_KEYS) as (keyof typeof STORAGE_KEYS)[]) {
      area.setItem(STORAGE_KEYS[name], JSON.stringify(values[name]));
    }
    return { available: true };
  } catch {
    return { available: false };
  }
}
