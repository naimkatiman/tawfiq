import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { CONTACT_EMAIL, USER_AGENT, type Env } from './index';
import { OFF_FIELDS } from '../src/food/normalize';

const VALID = '4006381333931';
const BAD_CHECK = '4006381333932';
const ENV = {} as Env;

const FOUND_BODY = {
  code: VALID,
  result: { id: 'product_found' },
  product: { code: VALID, product_name: 'Pencil', brands: 'Stabilo', ingredients_text: 'wood, graphite', labels_tags: ['en:Halal'], states_tags: [] },
};
const MISSING_BODY = { code: VALID, result: { id: 'product_not_found' } };

let store: Map<string, Response>;
let waited: Promise<unknown>[];
let fetchMock: ReturnType<typeof vi.fn>;

const ctx = (): ExecutionContext =>
  ({ waitUntil: (p: Promise<unknown>) => void waited.push(p), passThroughOnException: () => undefined }) as unknown as ExecutionContext;

const call = (path: string, method = 'GET') => worker.fetch(new Request(`https://tawfiq.test${path}`, { method }), ENV, ctx());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  store = new Map();
  waited = [];
  vi.stubGlobal('caches', {
    default: {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => void store.set(req.url, res),
    },
  });
  fetchMock = vi.fn(async () => json(FOUND_BODY));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('validation', () => {
  it.each(['abc', '123', '12345678901', '4006381333931x', '0000000000000', '-1', '40063813339311'])('400 for %s', async (digits) => {
    const res = await call(`/api/food/${digits}`);
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('400 for a wrong check digit, without any upstream call', async () => {
    expect((await call(`/api/food/${BAD_CHECK}`)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts 8, 12, 13 and 14 digit codes', async () => {
    for (const digits of ['96385074', '036000291452', VALID, '04006381333931']) {
      expect((await call(`/api/food/${digits}`)).status).toBe(200);
    }
  });
});

describe('routes', () => {
  it.each(['/', '/api', '/api/food', '/api/food/', `/api/food/${VALID}/x`, '/api/other', '/index.html'])('404 for %s', async (path) => {
    expect((await call(path)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['POST', 'PUT', 'DELETE', 'PATCH'])('405 for %s', async (method) => {
    const res = await call(`/api/food/${VALID}`, method);
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('upstream', () => {
  it('sends the User-Agent and the field list to Open Food Facts', async () => {
    await call(`/api/food/${VALID}`);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://world.openfoodfacts.org/api/v3/product/${VALID}?fields=${OFF_FIELDS}`);
    const ua = (init.headers as Record<string, string>)['user-agent'];
    expect(ua).toBe(USER_AGENT);
    expect(ua).toMatch(/^tawfiq\/\S+ \(.+\)$/);
    expect(ua).toContain(CONTACT_EMAIL);
    expect(ua).not.toContain('.invalid');
  });

  it('answers a found product, normalised, with a day of cache', async () => {
    const res = await call(`/api/food/${VALID}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(await res.json()).toEqual({
      found: true,
      record: { code: VALID, name: 'Pencil', brands: 'Stabilo', ingredients: ['wood, graphite'], labels: ['en:halal'], states: [] },
    });
  });

  it('answers not found for a product the upstream says is missing, on 200 or 404', async () => {
    for (const status of [200, 404]) {
      fetchMock.mockResolvedValueOnce(json(MISSING_BODY, status));
      const res = await call(`/api/food/${VALID}`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ found: false });
      expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
      store.clear();
    }
  });

  it('502 with no-store for an HTML upstream answer, and nothing is cached', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>busy</html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    const res = await call(`/api/food/${VALID}`);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
    await Promise.all(waited);
    expect(store.size).toBe(0);
  });

  it.each([429, 500, 503])('502 for upstream status %i even with a JSON body', async (status) => {
    fetchMock.mockResolvedValueOnce(json(MISSING_BODY, status));
    const res = await call(`/api/food/${VALID}`);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(store.size).toBe(0);
  });

  it('502 for JSON that is neither found nor missing, such as an error object', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'rate limited' }));
    const res = await call(`/api/food/${VALID}`);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('502 when the network call throws', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network'));
    const res = await call(`/api/food/${VALID}`);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('cache', () => {
  it('stores through waitUntil and serves the second call without the upstream', async () => {
    const first = await call(`/api/food/${VALID}`);
    expect(waited).toHaveLength(1);
    await Promise.all(waited);
    expect(store.size).toBe(1);

    const second = await call(`/api/food/${VALID}`);
    expect(await second.json()).toEqual(await first.json());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keys on the path, so a query string does not split the entry', async () => {
    await call(`/api/food/${VALID}`);
    await Promise.all(waited);
    await call(`/api/food/${VALID}?x=1`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
