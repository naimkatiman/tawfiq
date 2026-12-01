/**
 * `createDetector`: reads the barcode in a camera frame, on the phone (spec section 9.2).
 *
 * Two paths. The browser's own `BarcodeDetector` when it lists `ean_13` (Android Chrome).
 * Otherwise the ponyfill, which runs ZXing as WASM (every iPhone). The native one can be
 * present and still not work: its formats come back empty or `detect()` rejects when the
 * phone's barcode service is unavailable (U2). In that case the detector switches to the
 * ponyfill, once, and stays there for the rest of the session.
 *
 * The frame never leaves the page on either path. The ponyfill arrives through a dynamic
 * import, so it is not in the first load, and its WASM comes from this origin: the library's
 * default is a CDN, which the `connect-src 'self'` policy forbids.
 */
import { toGtin14 } from './barcode';

export type DetectorPath = 'native' | 'ponyfill';

export interface FoodDetector {
  /**
   * The digits of the barcode in this frame, null when no valid one is in view. Rejects only
   * when the detector itself is broken, not when a frame holds nothing.
   */
  detect(frame: ImageBitmapSource): Promise<string | null>;
  /** Which path decodes now. Perf mode prints it (G12b, G14). */
  readonly path: DetectorPath;
}

/**
 * The symbologies printed on a retail pack. UPC-E is cut from v1 (spec section 2). A 14 digit
 * code is the number of a shipping case, printed in another symbology that is not asked for
 * here: it reaches the app through the typed number (S26).
 */
const FORMATS = ['ean_13', 'ean_8', 'upc_a'] as const;
type RetailFormat = (typeof FORMATS)[number];
const RETAIL: ReadonlySet<string> = new Set(FORMATS);
const REQUIRED_FORMAT: RetailFormat = 'ean_13';

interface DetectedCode {
  readonly rawValue: string;
  readonly format: string;
  readonly boundingBox: { readonly width: number; readonly height: number };
}

interface BarcodeReader {
  detect(frame: ImageBitmapSource): Promise<readonly DetectedCode[]>;
}

/** The part of the Barcode Detection API this module uses. Both paths have this shape. */
export interface BarcodeReaderClass {
  new (options?: { formats?: RetailFormat[] }): BarcodeReader;
  getSupportedFormats(): Promise<readonly string[]>;
}

/** Where the two detector classes come from. Tests pass their own. */
export interface DetectorEnv {
  /** The browser's class, null where there is none. */
  readonly native: () => BarcodeReaderClass | null;
  /** Loads the ponyfill and readies its WASM. */
  readonly ponyfill: () => Promise<BarcodeReaderClass>;
}

/** `HTMLMediaElement.HAVE_CURRENT_DATA`: the first state in which a video has a frame. */
const HAVE_CURRENT_DATA = 2;
/** What `detect()` raises for a frame it cannot use. It says nothing about the detector. */
const FRAME_FAULT = 'InvalidStateError';

/** Must match the folder scripts/copy-assets.mjs writes. A test holds it to the installed package. */
const ZXING_VERSION = '3.1.8';
const ZXING_DIR = `${import.meta.env.BASE_URL}zxing/${ZXING_VERSION}/`;
const WASM_SUFFIX = '.wasm';

/** Emscripten's `locateFile`: the WASM from this origin, anything else where the library expects it. */
export function locateZxing(file: string, prefix: string): string {
  return file.endsWith(WASM_SUFFIX) ? ZXING_DIR + file : prefix + file;
}

function isReaderClass(value: unknown): value is BarcodeReaderClass {
  return typeof value === 'function' && typeof Reflect.get(value, 'getSupportedFormats') === 'function';
}

const BROWSER: DetectorEnv = {
  native: () => {
    const candidate: unknown = Reflect.get(globalThis, 'BarcodeDetector');
    return isReaderClass(candidate) ? candidate : null;
  },
  ponyfill: async () => {
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    // Instantiated here and not at the first frame, so a missing WASM fails the start, where
    // the caller can still offer the typed number, and the first tick is not the slow one.
    await prepareZXingModule({ overrides: { locateFile: locateZxing }, fireImmediately: true });
    return BarcodeDetector;
  },
};

/** A video that has no frame yet makes `detect()` reject, which must not read as a fault. */
function hasNoFrame(frame: ImageBitmapSource): boolean {
  if (!('readyState' in frame) || !('videoWidth' in frame)) return false;
  return frame.readyState < HAVE_CURRENT_DATA || frame.videoWidth === 0;
}

function isFrameFault(error: unknown): boolean {
  return error instanceof Error && error.name === FRAME_FAULT;
}

/**
 * The valid retail code in view. With several, the largest: the pack held closest. A read
 * that fails the check digit is dropped here, so it cannot hide a good read beside it.
 */
function pick(codes: readonly DetectedCode[]): string | null {
  let best: DetectedCode | null = null;
  let bestArea = -1;
  for (const code of codes) {
    if (!RETAIL.has(code.format) || toGtin14(code.rawValue) === null) continue;
    const area = code.boundingBox.width * code.boundingBox.height;
    if (area > bestArea) {
      best = code;
      bestArea = area;
    }
  }
  return best?.rawValue ?? null;
}

async function read(reader: BarcodeReader, frame: ImageBitmapSource): Promise<string | null> {
  return pick(await reader.detect(frame));
}

/**
 * One session's worth of detectors over one environment. What the session learns about the
 * native path it keeps: a detector made later starts on the ponyfill.
 */
export function detectorSession(env: DetectorEnv): () => Promise<FoodDetector> {
  let nativeRuledOut = false;
  let ponyfill: Promise<BarcodeReader> | null = null;

  /** One load for the session. A failed load is forgotten, so the next frame tries again. */
  function loadPonyfill(): Promise<BarcodeReader> {
    if (ponyfill !== null) return ponyfill;
    const loading = env.ponyfill().then((Reader) => new Reader({ formats: [...FORMATS] }));
    ponyfill = loading;
    loading.catch(() => {
      if (ponyfill === loading) ponyfill = null;
    });
    return loading;
  }

  async function openNative(): Promise<BarcodeReader | null> {
    const Reader = nativeRuledOut ? null : env.native();
    if (Reader === null) return null;
    try {
      const supported = await Reader.getSupportedFormats();
      if (!supported.includes(REQUIRED_FORMAT)) return null;
      return new Reader({ formats: FORMATS.filter((format) => supported.includes(format)) });
    } catch {
      // A native detector that cannot list its formats or be built is one that does not work here.
      return null;
    }
  }

  return async function createDetector(): Promise<FoodDetector> {
    let native = await openNative();
    if (native === null) {
      nativeRuledOut = true;
      await loadPonyfill();
    }

    async function detect(frame: ImageBitmapSource): Promise<string | null> {
      if (hasNoFrame(frame)) return null;
      try {
        if (native !== null) return await read(native, frame);
      } catch (error) {
        if (isFrameFault(error)) return null;
        // The one switch. The same frame goes to the ponyfill below, so this tick is not lost.
        native = null;
        nativeRuledOut = true;
      }
      try {
        return await read(await loadPonyfill(), frame);
      } catch (error) {
        if (isFrameFault(error)) return null;
        throw error;
      }
    }

    return {
      detect,
      get path(): DetectorPath {
        return native === null ? 'ponyfill' : 'native';
      },
    };
  };
}

/** The detector of this page. Resolves once its path can decode. */
export const createDetector = detectorSession(BROWSER);
