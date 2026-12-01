/**
 * The one Worker (spec 9.6): static assets are served by the platform, this code answers
 * GET /api/food/:digits and nothing else. It exists because Open Food Facts wants a
 * User-Agent a page cannot be relied on to send, and because a direct call from the page
 * would break connect-src 'self'.
 *
 * Nothing is logged: no digits, no bodies.
 */
import { checkDigitOk } from '../src/food/barcode';
import { OFF_FIELDS, readOff, type FoodAnswer } from '../src/food/normalize';

export interface Env {
  readonly ASSETS: Fetcher;
}

const APP_NAME = 'tawfiq';
const APP_VERSION = '1.0';
/**
 * PLACEHOLDER, pending the owner's decision N4. Open Food Facts asks for a real mailbox
 * here. The .invalid TLD can never resolve, so this value cannot be mistaken for one.
 * Replace it before the first deploy.
 */
export const CONTACT_PENDING_N4 = 'contact-pending-n4@tawfiq.invalid';
export const USER_AGENT = `${APP_NAME}/${APP_VERSION} (${CONTACT_PENDING_N4})`;

const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v3/product/';
const ROUTE = /^\/api\/food\/([^/]+)$/;
const ONE_DAY_SECONDS = 86400;
const UPSTREAM_TIMEOUT_MS = 8000;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;

const CACHEABLE = `public, max-age=${ONE_DAY_SECONDS}`;
const NO_STORE = 'no-store';

function reply(status: number, body: unknown, cacheControl: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });
}

const failure = (status: number, error: string, extra?: Record<string, string>): Response =>
  reply(status, { error }, NO_STORE, extra);

/** Asks Open Food Facts. Returns the answer, or null for anything that must not be cached. */
async function askUpstream(digits: string): Promise<FoodAnswer | null> {
  let response: Response;
  try {
    response = await fetch(`${OFF_PRODUCT_URL}${digits}?fields=${OFF_FIELDS}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  // v3 answers a missing product with 404 and a JSON body that says so. Any other status is a failure.
  if (response.status !== HTTP_OK && response.status !== HTTP_NOT_FOUND) return null;
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return null;
  }
  const reading = readOff(json);
  if (reading.kind === 'found') {
    return response.status === HTTP_OK ? { found: true, record: reading.record } : null;
  }
  return reading.kind === 'missing' ? { found: false } : null;
}

async function food(request: Request, digits: string, ctx: ExecutionContext): Promise<Response> {
  if (!checkDigitOk(digits)) return failure(400, 'invalid barcode');

  // Keyed on the path alone, so a query string cannot split or poison the entry.
  const url = new URL(request.url);
  const key = new Request(`${url.origin}/api/food/${digits}`, { method: 'GET' });
  const cache = caches.default;

  const hit = await cache.match(key);
  if (hit) return hit;

  const answer = await askUpstream(digits);
  if (answer === null) return failure(502, 'upstream unavailable');

  const response = reply(HTTP_OK, answer, CACHEABLE);
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

export default {
  async fetch(request: Request, _env: Env, ctx: ExecutionContext): Promise<Response> {
    const match = ROUTE.exec(new URL(request.url).pathname);
    if (match === null) return failure(404, 'not found');
    if (request.method !== 'GET') return failure(405, 'method not allowed', { allow: 'GET' });
    return food(request, match[1] ?? '', ctx);
  },
};
