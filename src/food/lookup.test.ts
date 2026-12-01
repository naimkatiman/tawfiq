import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CachedFact } from '../contract';
import type { LookupResult } from './classify';
import type { FoodRecord } from './normalize';

/** What the bundled snapshot holds in each test. `broken` makes its chunk fail to load. */
const bundled = { products: [] as unknown, broken: false };

const GTIN_EAN13 = '04006381333931';
const GTIN_UPC = '00036000291452';
const GTIN_EAN8 = '00000073513537';
const GTIN_CASE = '10614141000415';

function record(code: string, change: Partial<FoodRecord> = {}): FoodRecord {
  return {
    code,
    name: 'Example product',
    brands: null,
    ingredients: ['Sugar, salt'],
    labels: [],
    states: ['en:ingredients-completed'],
    ...change,
  };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Net = (input: string, init: RequestInit) => Promise<Response>;

/** Stands in for the network. Each test says what it answers. */
const net = vi.fn<Net>();

/** Never answers, and rejects the way the platform does when its signal aborts. */
const silent: Net = (_input, init) =>
  new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
  });

type Lookup = typeof import('./lookup');

/** A fresh module each time, so one test's loaded snapshot is not the next test's. */
async function load(): Promise<Lookup> {
  vi.resetModules();
  // Registered again on every load: a mock's factory result outlives resetModules.
  vi.doMock('../../data/off-snapshot/products.json', () => {
    if (bundled.broken) throw new Error('chunk failed to load');
    return { default: bundled.products };
  });
  return import('./lookup');
}

const live = (): AbortSignal => new AbortController().signal;

beforeEach(() => {
  bundled.products = [];
  bundled.broken = false;
  net.mockReset();
  vi.stubGlobal('fetch', net);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('lookup: what leaves the phone', () => {
  it('asks the app\'s own Worker for the digits and nothing else', async () => {
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    await lookup(GTIN_EAN13, live());

    expect(net).toHaveBeenCalledTimes(1);
    const [url, init] = net.mock.calls[0] ?? [];
    expect(url).toBe('/api/food/4006381333931');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.credentials).toBe('omit');
    expect(Object.keys(init?.headers ?? {})).toEqual(['Accept']);
  });

  it('sends the 13 digit form, the 8 digit form for a code that fits in it, and a case code whole', async () => {
    const { lookup } = await load();
    const sent: [string, string][] = [
      [GTIN_UPC, '/api/food/0036000291452'],
      [GTIN_EAN8, '/api/food/73513537'],
      [GTIN_CASE, '/api/food/10614141000415'],
    ];
    for (const [gtin14, url] of sent) {
      net.mockReset();
      net.mockImplementation(async () => json({ found: false }));
      await lookup(gtin14, live());
      expect(net.mock.calls[0]?.[0], gtin14).toBe(url);
    }
  });

  it('sends nothing for digits that are not the valid 14 digit form', async () => {
    const { lookup } = await load();
    for (const bad of ['4006381333931', '04006381333932', '', 'abc', '../../etc/passwd', '0400638133393?', '0'.repeat(14)]) {
      expect(await lookup(bad, live()), JSON.stringify(bad)).toEqual({ status: 'failed' });
    }
    expect(net).not.toHaveBeenCalled();
  });

  it('holds the only network call of the food leaf, and its address is /api/food/ plus digits', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const call = 'fetch' + '(';
    const sources = readdirSync(here).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'));
    const callers = sources.filter((file) => readFileSync(join(here, file), 'utf8').includes(call));
    expect(callers).toEqual(['lookup.ts']);
    const source = readFileSync(join(here, 'lookup.ts'), 'utf8');
    expect(source.split(call)).toHaveLength(2);
    expect(source).toContain(`${call}'/api/food/' + digits`);
    expect(source).not.toMatch(/https?:\/\//);
  });
});

describe('lookup: what the Worker answers', () => {
  it('gives found with the record', async () => {
    const product = record('4006381333931');
    net.mockResolvedValue(json({ found: true, record: product }));
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live())).toEqual({ status: 'found', record: product });
  });

  it('accepts a record whose code is another form of the same digits', async () => {
    const { lookup } = await load();
    for (const code of ['036000291452', '0036000291452', '00036000291452']) {
      net.mockResolvedValue(json({ found: true, record: record(code) }));
      expect((await lookup(GTIN_UPC, live())).status, code).toBe('found');
    }
  });

  it('gives missing when the Worker says the product is not on record', async () => {
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live())).toEqual({ status: 'missing' });
  });

  it('gives failed for every answer that is not one of those two', async () => {
    const { lookup } = await load();
    const answers: readonly (() => Promise<Response>)[] = [
      async () => json({ error: 'upstream' }, 502),
      async () => json({ error: 'bad digits' }, 400),
      async () => json({ found: false }, 404),
      async () => json({ found: false }, 500),
      // The single-page fallback answers an unknown path with the app shell.
      async () => new Response('<!doctype html><title>tawfiq</title>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
      async () => new Response('', { status: 200 }),
      async () => json(null),
      async () => json([]),
      async () => json({ found: true }),
      async () => json({ found: 'yes', record: record('4006381333931') }),
      async () => json({ found: true, record: { ...record('4006381333931'), ingredients: 'Sugar' } }),
      // A record for some other product.
      async () => json({ found: true, record: record('5901234123457') }),
      async () => json({ found: true, record: record('12345') }),
      async () => {
        throw new TypeError('Failed to fetch');
      },
    ];
    for (const [index, answer] of answers.entries()) {
      net.mockImplementation(answer);
      expect(await lookup(GTIN_EAN13, live()), `answer ${index}`).toEqual({ status: 'failed' });
    }
  });
});

describe('lookup: the 1500 ms abort and the caller\'s abort', () => {
  it('fails at the deadline and aborts the request', async () => {
    vi.useFakeTimers();
    net.mockImplementation(silent);
    const { lookup, LOOKUP_TIMEOUT_MS } = await load();
    expect(LOOKUP_TIMEOUT_MS).toBe(1500);

    let settled: LookupResult | null = null;
    const pending = lookup(GTIN_EAN13, live()).then((result) => (settled = result));
    await vi.advanceTimersByTimeAsync(1499);
    expect(settled).toBeNull();
    expect(net.mock.calls[0]?.[1].signal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(settled).toEqual({ status: 'failed' });
    expect(net.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  });

  it('keeps the deadline while the body is read', async () => {
    vi.useFakeTimers();
    net.mockImplementation(async () => {
      const response = json({ found: false });
      // Headers arrive at once. The body never does, and does not even notice the abort.
      response.json = () => new Promise<never>(() => {});
      return response;
    });
    const { lookup } = await load();
    let settled: LookupResult | null = null;
    void lookup(GTIN_EAN13, live()).then((result) => (settled = result));
    await vi.advanceTimersByTimeAsync(1499);
    expect(settled).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toEqual({ status: 'failed' });
  });

  it('fails when the caller aborts mid flight, and passes the abort on', async () => {
    net.mockImplementation(silent);
    const { lookup } = await load();
    const caller = new AbortController();
    const pending = lookup(GTIN_EAN13, caller.signal);
    await vi.waitFor(() => expect(net).toHaveBeenCalledTimes(1));
    caller.abort();
    expect(await pending).toEqual({ status: 'failed' });
    expect(net.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  });

  it('sends nothing when the caller has already aborted', async () => {
    const { lookup } = await load();
    const caller = new AbortController();
    caller.abort();
    expect(await lookup(GTIN_EAN13, caller.signal)).toEqual({ status: 'failed' });
    expect(net).not.toHaveBeenCalled();
  });

  it('leaves no timer and no listener behind', async () => {
    vi.useFakeTimers();
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    const caller = new AbortController();
    const added = vi.spyOn(caller.signal, 'addEventListener');
    const removed = vi.spyOn(caller.signal, 'removeEventListener');
    await lookup(GTIN_EAN13, caller.signal);
    expect(vi.getTimerCount()).toBe(0);
    expect(added).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(removed.mock.calls[0]?.[1]).toBe(added.mock.calls[0]?.[1]);
  });
});

describe('lookup: the bundled snapshot comes first', () => {
  it('answers from the snapshot without a request and without asking the cache', async () => {
    const product = record('4006381333931', { name: 'Compared with the pack' });
    bundled.products = [record('5901234123457'), product];
    const cached = vi.fn(() => null);
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live(), cached)).toEqual({ status: 'found', record: product });
    expect(net).not.toHaveBeenCalled();
    expect(cached).not.toHaveBeenCalled();
  });

  it('matches on the 14 digit form, so a 12 digit record answers a 13 digit read', async () => {
    bundled.products = [record('036000291452')];
    const { lookup } = await load();
    expect((await lookup(GTIN_UPC, live())).status).toBe('found');
    expect(net).not.toHaveBeenCalled();
  });

  it('ignores snapshot entries that are not records with a valid code', async () => {
    bundled.products = [null, 'x', { code: '4006381333931' }, record('4006381333932'), { ...record('4006381333931'), labels: 'en:halal' }];
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live())).toEqual({ status: 'missing' });
    expect(net).toHaveBeenCalledTimes(1);
  });

  it('treats a snapshot that is not a list as empty', async () => {
    bundled.products = { '04006381333931': record('4006381333931') };
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live())).toEqual({ status: 'missing' });
  });

  it('goes on without the snapshot when its chunk fails to load, and tries the chunk again next time', async () => {
    bundled.broken = true;
    bundled.products = [record('4006381333931')];
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live())).toEqual({ status: 'missing' });

    bundled.broken = false;
    expect((await lookup(GTIN_EAN13, live())).status).toBe('found');
    expect(net).toHaveBeenCalledTimes(1);
  });

  it('ships with an empty snapshot', () => {
    const file = join(dirname(fileURLToPath(import.meta.url)), '../../data/off-snapshot/products.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual([]);
  });
});

describe('lookup: the facts cache comes second', () => {
  const fact: CachedFact = { gtin14: GTIN_EAN13, fact: { check: 'food', kind: 'prohibited_listed', item: 'lard' }, name: 'Cached name' };

  it('answers from the cache without a request', async () => {
    const cached = vi.fn(() => fact);
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live(), cached)).toEqual({ status: 'cached', fact: fact.fact, name: 'Cached name' });
    expect(cached).toHaveBeenCalledWith(GTIN_EAN13);
    expect(net).not.toHaveBeenCalled();
  });

  it('asks the Worker when the cache has nothing', async () => {
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    expect(await lookup(GTIN_EAN13, live(), () => null)).toEqual({ status: 'missing' });
    expect(net).toHaveBeenCalledTimes(1);
  });

  it('does not trust a cache entry that is for other digits, is malformed or holds a failed lookup', async () => {
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    const entries: readonly unknown[] = [
      { ...fact, gtin14: GTIN_UPC },
      { ...fact, fact: { check: 'food', kind: 'lookup_failed' } },
      { ...fact, fact: { check: 'food', kind: 'prohibited_listed' } },
      { gtin14: GTIN_EAN13 },
      'lard',
      undefined,
    ];
    for (const entry of entries) {
      const reader = (() => entry) as () => CachedFact | null;
      expect(await lookup(GTIN_EAN13, live(), reader), JSON.stringify(entry)).toEqual({ status: 'missing' });
    }
    expect(net).toHaveBeenCalledTimes(entries.length);
  });

  it('asks the Worker when reading the cache throws, as storage does in a private window', async () => {
    net.mockImplementation(async () => json({ found: false }));
    const { lookup } = await load();
    const reader = (): CachedFact | null => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    expect(await lookup(GTIN_EAN13, live(), reader)).toEqual({ status: 'missing' });
  });
});
