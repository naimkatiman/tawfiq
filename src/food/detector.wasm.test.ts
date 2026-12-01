/**
 * The detector exactly as the page gets it, `createDetector` with nothing injected, with the
 * network replaced by a recorder. It proves the one thing the header policy depends on: the
 * ponyfill asks this origin for its WASM, and asks nobody else for anything.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SELF_HOSTED = '/zxing/3.1.8/zxing_reader.wasm';

function wasmBytes(): Buffer {
  const require = createRequire(import.meta.url);
  const ponyfill = realpathSync(require.resolve('barcode-detector/ponyfill'));
  const siblings = ponyfill.slice(0, ponyfill.lastIndexOf('barcode-detector'));
  return readFileSync(join(siblings, 'zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm'));
}

const asked: string[] = [];
let serve: (url: string) => Response | null = () => null;

const net = vi.fn(async (input: unknown) => {
  const url = String(input);
  asked.push(url);
  const response = serve(url);
  if (response === null) throw new TypeError('Failed to load');
  return response;
});

/** A fresh detector module, so each test starts a session of its own. */
async function freshCreateDetector() {
  vi.resetModules();
  return (await import('./detector')).createDetector;
}

beforeEach(() => {
  asked.length = 0;
  serve = () => null;
  vi.stubGlobal('fetch', net);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createDetector with nothing injected, where the browser has no detector', () => {
  it('rejects when the WASM cannot be loaded, having asked only this origin for it', async () => {
    const createDetector = await freshCreateDetector();
    await expect(createDetector()).rejects.toThrow();
    expect(asked.length).toBeGreaterThan(0);
    expect(new Set(asked)).toEqual(new Set([SELF_HOSTED]));
  });

  it('starts on the ponyfill once the WASM is served from the self-hosted path', async () => {
    const bytes = wasmBytes();
    serve = (url) => (url === SELF_HOSTED ? new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/wasm' } }) : null);
    const createDetector = await freshCreateDetector();
    const detector = await createDetector();
    expect(detector.path).toBe('ponyfill');
    expect(new Set(asked)).toEqual(new Set([SELF_HOSTED]));
  });

  it('serves the file the build copies: the bytes are the reader WASM of spec section 9.5', () => {
    // 946,307 bytes is the size the spec records for zxing_reader.wasm 3.1.8 (T B.2).
    expect(wasmBytes().byteLength).toBe(946_307);
  });
});
