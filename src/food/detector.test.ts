import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ZXING_WASM_VERSION } from 'barcode-detector/ponyfill';
import { detectorSession, locateZxing, type BarcodeReaderClass, type DetectorEnv } from './detector';

const EAN13 = '4006381333931';
const EAN13_OTHER = '5901234123457';
const EAN8 = '73513537';

interface Code {
  readonly rawValue: string;
  readonly format: string;
  readonly boundingBox: { readonly width: number; readonly height: number };
}

const code = (rawValue: string, format = 'ean_13', width = 200, height = 80): Code => ({
  rawValue,
  format,
  boundingBox: { width, height },
});

/** A frame with pixels in it. The detector only passes it on. */
const FRAME = { readyState: 4, videoWidth: 1280, videoHeight: 720 } as unknown as ImageBitmapSource;

const named = (name: string): Error => new DOMException(`${name} raised by the fake`, name);

/** One fake detector class, with a log of everything that was asked of it. */
function fakeReader(options: {
  readonly supported?: readonly string[] | Error;
  readonly construct?: Error;
  readonly detect?: (frame: ImageBitmapSource) => Promise<readonly Code[]>;
}) {
  const log = { built: [] as (readonly string[] | undefined)[], frames: [] as ImageBitmapSource[], asked: 0 };
  const supported = options.supported ?? ['ean_13', 'ean_8', 'upc_a', 'qr_code'];
  class Reader {
    constructor(init?: { formats?: string[] }) {
      if (options.construct) throw options.construct;
      log.built.push(init?.formats);
    }
    static async getSupportedFormats(): Promise<readonly string[]> {
      log.asked += 1;
      if (supported instanceof Error) throw supported;
      return supported;
    }
    async detect(frame: ImageBitmapSource): Promise<readonly Code[]> {
      log.frames.push(frame);
      return options.detect ? options.detect(frame) : [];
    }
  }
  return { Reader: Reader as BarcodeReaderClass, log };
}

function fakeEnv(native: ReturnType<typeof fakeReader> | null, ponyfill: ReturnType<typeof fakeReader> | Error) {
  const loads = { count: 0 };
  const env: DetectorEnv = {
    native: () => native?.Reader ?? null,
    ponyfill: async () => {
      loads.count += 1;
      if (ponyfill instanceof Error) throw ponyfill;
      return ponyfill.Reader;
    },
  };
  return { env, loads };
}

describe('createDetector: choosing the path', () => {
  it('uses the native detector when it lists ean_13, and does not load the ponyfill', async () => {
    const native = fakeReader({ detect: async () => [code(EAN13)] });
    const ponyfill = fakeReader({});
    const { env, loads } = fakeEnv(native, ponyfill);
    const detector = await detectorSession(env)();
    expect(detector.path).toBe('native');
    expect(await detector.detect(FRAME)).toBe(EAN13);
    expect(loads.count).toBe(0);
  });

  it('asks the native detector only for the retail formats it supports', async () => {
    const native = fakeReader({ supported: ['qr_code', 'ean_13', 'upc_a', 'code_128'] });
    const { env } = fakeEnv(native, fakeReader({}));
    await detectorSession(env)();
    expect(native.log.built).toEqual([['ean_13', 'upc_a']]);
  });

  it('asks the ponyfill for EAN-13, EAN-8 and UPC-A and for nothing else', async () => {
    const ponyfill = fakeReader({});
    const { env } = fakeEnv(null, ponyfill);
    await detectorSession(env)();
    expect(ponyfill.log.built).toEqual([['ean_13', 'ean_8', 'upc_a']]);
  });

  it('uses the ponyfill when there is no native detector', async () => {
    const ponyfill = fakeReader({ detect: async () => [code(EAN13)] });
    const { env, loads } = fakeEnv(null, ponyfill);
    const detector = await detectorSession(env)();
    expect(detector.path).toBe('ponyfill');
    expect(await detector.detect(FRAME)).toBe(EAN13);
    expect(loads.count).toBe(1);
  });

  it('uses the ponyfill when the native detector lists no formats, lacks ean_13, or cannot say', async () => {
    for (const supported of [[], ['qr_code', 'ean_8'], named('NotSupportedError')]) {
      const native = fakeReader({ supported, detect: async () => [code(EAN13_OTHER)] });
      const ponyfill = fakeReader({ detect: async () => [code(EAN13)] });
      const { env } = fakeEnv(native, ponyfill);
      const detector = await detectorSession(env)();
      expect(detector.path, String(supported)).toBe('ponyfill');
      expect(await detector.detect(FRAME)).toBe(EAN13);
      expect(native.log.frames).toHaveLength(0);
    }
  });

  it('uses the ponyfill when the native detector cannot be constructed', async () => {
    const native = fakeReader({ construct: named('NotSupportedError') });
    const { env } = fakeEnv(native, fakeReader({}));
    expect((await detectorSession(env)()).path).toBe('ponyfill');
  });

  it('rejects when neither path can start, so the caller can offer the typed number', async () => {
    const { env } = fakeEnv(null, new TypeError('Failed to load the module'));
    await expect(detectorSession(env)()).rejects.toThrow('Failed to load the module');
  });
});

describe('createDetector: switching once', () => {
  it('switches to the ponyfill when the native detect rejects, and reads the same frame with it', async () => {
    const native = fakeReader({ detect: async () => Promise.reject(named('NotSupportedError')) });
    const ponyfill = fakeReader({ detect: async () => [code(EAN13)] });
    const { env, loads } = fakeEnv(native, ponyfill);
    const detector = await detectorSession(env)();
    expect(detector.path).toBe('native');

    expect(await detector.detect(FRAME)).toBe(EAN13);
    expect(detector.path).toBe('ponyfill');
    expect(ponyfill.log.frames).toEqual([FRAME]);

    await detector.detect(FRAME);
    await detector.detect(FRAME);
    expect(native.log.frames).toHaveLength(1);
    expect(ponyfill.log.frames).toHaveLength(3);
    expect(loads.count).toBe(1);
  });

  it('stays on the ponyfill for the rest of the session, for later detectors too', async () => {
    const native = fakeReader({ detect: async () => Promise.reject(named('UnknownError')) });
    const ponyfill = fakeReader({ detect: async () => [code(EAN13)] });
    const { env, loads } = fakeEnv(native, ponyfill);
    const create = detectorSession(env);
    await (await create()).detect(FRAME);

    const later = await create();
    expect(later.path).toBe('ponyfill');
    expect(await later.detect(FRAME)).toBe(EAN13);
    expect(native.log.asked).toBe(1);
    expect(native.log.frames).toHaveLength(1);
    expect(loads.count).toBe(1);
  });

  it('keeps separate sessions apart', async () => {
    const broken = fakeReader({ detect: async () => Promise.reject(named('UnknownError')) });
    const first = fakeEnv(broken, fakeReader({}));
    await (await detectorSession(first.env)()).detect(FRAME);

    const working = fakeReader({ detect: async () => [code(EAN13)] });
    const second = fakeEnv(working, fakeReader({}));
    expect((await detectorSession(second.env)()).path).toBe('native');
  });

  it('does not take a frame that was not ready for a broken detector', async () => {
    const native = fakeReader({ detect: async () => Promise.reject(named('InvalidStateError')) });
    const { env, loads } = fakeEnv(native, fakeReader({}));
    const detector = await detectorSession(env)();
    expect(await detector.detect(FRAME)).toBeNull();
    expect(detector.path).toBe('native');
    expect(loads.count).toBe(0);
  });

  it('rejects when the ponyfill itself fails on a frame, and tries the frame after it', async () => {
    let fail = true;
    const ponyfill = fakeReader({
      detect: async () => {
        if (fail) throw new Error('decode failed');
        return [code(EAN13)];
      },
    });
    const { env } = fakeEnv(null, ponyfill);
    const detector = await detectorSession(env)();
    await expect(detector.detect(FRAME)).rejects.toThrow('decode failed');
    fail = false;
    expect(await detector.detect(FRAME)).toBe(EAN13);
  });

  it('rejects when the switch cannot load the ponyfill, and tries the load again on the next frame', async () => {
    const native = fakeReader({ detect: async () => Promise.reject(named('NotSupportedError')) });
    const ponyfill = fakeReader({ detect: async () => [code(EAN13)] });
    let offline = true;
    const loads = { count: 0 };
    const env: DetectorEnv = {
      native: () => native.Reader,
      ponyfill: async () => {
        loads.count += 1;
        if (offline) throw new TypeError('Failed to load the module');
        return ponyfill.Reader;
      },
    };
    const detector = await detectorSession(env)();
    await expect(detector.detect(FRAME)).rejects.toThrow('Failed to load the module');
    expect(detector.path).toBe('ponyfill');

    offline = false;
    expect(await detector.detect(FRAME)).toBe(EAN13);
    expect(loads.count).toBe(2);
    expect(native.log.frames).toHaveLength(1);
  });

  it('loads the ponyfill once when two frames arrive during the switch', async () => {
    const native = fakeReader({ detect: async () => Promise.reject(named('NotSupportedError')) });
    const ponyfill = fakeReader({ detect: async () => [code(EAN13)] });
    const { env, loads } = fakeEnv(native, ponyfill);
    const detector = await detectorSession(env)();
    expect(await Promise.all([detector.detect(FRAME), detector.detect(FRAME)])).toEqual([EAN13, EAN13]);
    expect(loads.count).toBe(1);
    expect(ponyfill.log.built).toHaveLength(1);
  });
});

describe('createDetector: what a tick reads', () => {
  const reading = async (codes: readonly Code[]): Promise<string | null> => {
    const { env } = fakeEnv(fakeReader({ detect: async () => codes }), fakeReader({}));
    return (await detectorSession(env)()).detect(FRAME);
  };

  it('gives null when nothing is in view', async () => {
    expect(await reading([])).toBeNull();
  });

  it('gives the digits as the code prints them', async () => {
    expect(await reading([code(EAN13)])).toBe(EAN13);
    expect(await reading([code(EAN8, 'ean_8')])).toBe(EAN8);
    expect(await reading([code('036000291452', 'upc_a')])).toBe('036000291452');
  });

  it('skips a read that fails the check digit, is not digits, or is another symbology', async () => {
    expect(await reading([code('4006381333932')])).toBeNull();
    expect(await reading([code('https://example.org', 'qr_code')])).toBeNull();
    expect(await reading([code(EAN8, 'upc_e')])).toBeNull();
    expect(await reading([code(EAN13, 'code_128')])).toBeNull();
    expect(await reading([code('4006381333932', 'ean_13', 900, 300), code(EAN13_OTHER, 'ean_13', 50, 20)])).toBe(EAN13_OTHER);
  });

  it('takes the largest of several codes: the pack held closest', async () => {
    expect(await reading([code(EAN13, 'ean_13', 100, 40), code(EAN13_OTHER, 'ean_13', 300, 120), code(EAN8, 'ean_8', 90, 40)])).toBe(EAN13_OTHER);
    expect(await reading([code(EAN13_OTHER, 'ean_13', 300, 120), code(EAN13, 'ean_13', 100, 40)])).toBe(EAN13_OTHER);
  });

  it('does not ask for a read while the video has no frame', async () => {
    const native = fakeReader({ detect: async () => [code(EAN13)] });
    const { env } = fakeEnv(native, fakeReader({}));
    const detector = await detectorSession(env)();
    const notReady = [
      { readyState: 0, videoWidth: 0, videoHeight: 0 },
      { readyState: 1, videoWidth: 1280, videoHeight: 720 },
      { readyState: 4, videoWidth: 0, videoHeight: 0 },
    ];
    for (const frame of notReady) {
      expect(await detector.detect(frame as unknown as ImageBitmapSource)).toBeNull();
    }
    expect(native.log.frames).toHaveLength(0);
    expect(detector.path).toBe('native');
  });
});

describe('the self-hosted WASM', () => {
  it('is located under the path the build copies it to, at the installed ZXing version', () => {
    // The version comes from the installed package, not from this module's constant.
    expect(locateZxing('zxing_reader.wasm', 'https://cdn.example/npm/zxing-wasm/dist/reader/')).toBe(`/zxing/${ZXING_WASM_VERSION}/zxing_reader.wasm`);
  });

  it('never resolves a WASM file against the prefix the library offers, which may be a CDN', () => {
    const located = locateZxing('zxing_reader.wasm', 'https://fastly.jsdelivr.net/npm/zxing-wasm@3/dist/reader/');
    expect(located.startsWith('/')).toBe(true);
    expect(located).not.toContain('//');
  });

  it('leaves other files where the library looks for them', () => {
    expect(locateZxing('zxing_reader.js', '/assets/')).toBe('/assets/zxing_reader.js');
  });
});

describe('the ponyfill stays out of the first load', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const sources = readdirSync(here).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'));

  it('is imported only through a dynamic import in detector.ts', () => {
    const importers = sources.filter((file) => readFileSync(join(here, file), 'utf8').includes('barcode-detector'));
    expect(importers).toEqual(['detector.ts']);
    const source = readFileSync(join(here, 'detector.ts'), 'utf8');
    expect(source).toContain("import('barcode-detector/ponyfill')");
    expect(source).not.toMatch(/^import[^(\n]*['"]barcode-detector/m);
    expect(source).not.toMatch(/from 'barcode-detector/);
  });
});
