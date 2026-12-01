/**
 * `lookup`: what is on record for a barcode (spec section 6.1). It tries the bundled
 * snapshot, then the facts cache, then the app's own Worker, and the whole call is over
 * inside LOOKUP_TIMEOUT_MS so the lookup screen never reads as a hang.
 *
 * This file holds the only network call in `src/` (law L18). What leaves the phone is the
 * barcode digits in the path, to the app's own origin, and nothing else: no cookie, no body,
 * no frame.
 *
 * A failed lookup is a status, never an exception: an abort, a timeout, a 502, a body that
 * is not the Worker's JSON. The caller must not cache, seal or count it.
 */
import { isCachedFact, type CachedFact } from '../contract';
import { toGtin14, toQueryDigits } from './barcode';
import type { LookupResult } from './classify';
import { isFoodAnswer, isFoodRecord, type FoodRecord } from './normalize';

/** The lock-to-answer budget of S24 (PROPOSAL of the spec, U23). */
export const LOOKUP_TIMEOUT_MS = 1500;

/**
 * Reads the facts cache (`tawfiq.food.v1`). The guard store owns that storage, so whoever
 * runs the lookup effect passes the reader in. Null means not cached.
 */
export type FactReader = (gtin14: string) => CachedFact | null;

const FAILED: LookupResult = { status: 'failed' };
const MISSING: LookupResult = { status: 'missing' };

type Snapshot = ReadonlyMap<string, FoodRecord>;
const NO_SNAPSHOT: Snapshot = new Map();

/** Loaded once per session. Reset when the chunk fails, so the next lookup tries it again. */
let snapshot: Promise<Snapshot> | null = null;

/** Keys the snapshot by the 14 digit form. An entry that is not a record with a valid code is left out. */
function indexSnapshot(products: unknown): Snapshot {
  const byGtin = new Map<string, FoodRecord>();
  if (!Array.isArray(products)) return byGtin;
  for (const product of products) {
    if (!isFoodRecord(product)) continue;
    const gtin14 = toGtin14(product.code);
    if (gtin14 !== null) byGtin.set(gtin14, product);
  }
  return byGtin;
}

/**
 * The snapshot is a JSON file brought in as its own precached chunk, because L18 allows no
 * second network call in the source. A chunk that fails to load must not stop a lookup: the
 * snapshot is a shortcut, and the Worker can still answer.
 */
function loadSnapshot(): Promise<Snapshot> {
  snapshot ??= import('../../data/off-snapshot/products.json').then(
    (module) => indexSnapshot(module.default),
    () => {
      snapshot = null;
      return NO_SNAPSHOT;
    },
  );
  return snapshot;
}

function readCache(cached: FactReader | undefined, gtin14: string): LookupResult | null {
  if (cached === undefined) return null;
  try {
    const entry: unknown = cached(gtin14);
    if (!isCachedFact(entry) || entry.gtin14 !== gtin14) return null;
    return { status: 'cached', fact: entry.fact, name: entry.name };
  } catch {
    // Storage throws in a private window. The cache only saves a request, so go on without it.
    return null;
  }
}

/** Settles with `work`, or rejects as soon as `signal` aborts, whichever comes first. */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abort = (): void => reject(new DOMException('The lookup was aborted.', 'AbortError'));
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject);
  });
}

async function askWorker(gtin14: string, digits: string, signal: AbortSignal): Promise<LookupResult> {
  const response = await fetch('/api/food/' + digits, {
    signal,
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return FAILED;
  const answer: unknown = await unlessAborted(response.json(), signal);
  if (!isFoodAnswer(answer)) return FAILED;
  if (!answer.found) return MISSING;
  // A record for other digits is not an answer about this pack.
  return toGtin14(answer.record.code) === gtin14 ? { status: 'found', record: answer.record } : FAILED;
}

async function resolve(gtin14: string, digits: string, signal: AbortSignal, cached: FactReader | undefined): Promise<LookupResult> {
  const bundled = (await unlessAborted(loadSnapshot(), signal)).get(gtin14);
  if (bundled !== undefined) return { status: 'found', record: bundled };
  return readCache(cached, gtin14) ?? (await askWorker(gtin14, digits, signal));
}

/**
 * `gtin14` is the 14 digit form from `toGtin14`. `signal` is the caller's abort (a hidden
 * tab, a closed screen). `cached` reads the facts cache when the caller has one.
 */
export async function lookup(gtin14: string, signal: AbortSignal, cached?: FactReader): Promise<LookupResult> {
  const digits = toQueryDigits(gtin14);
  if (digits === null || signal.aborted) return FAILED;

  const deadline = new AbortController();
  const stop = (): void => deadline.abort();
  signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, LOOKUP_TIMEOUT_MS);
  try {
    return await resolve(gtin14, digits, deadline.signal, cached);
  } catch {
    // Abort, timeout, no network, a body that is not JSON: each one is a failed lookup.
    return FAILED;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}
