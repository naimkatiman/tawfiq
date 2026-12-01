/**
 * The detector against the installed ponyfill and its real WASM, in Node. The fakes in
 * detector.test.ts cover the switching. This file covers what a fake cannot: that the
 * formats this module asks for are ones ZXing accepts, and that what ZXing reports for a
 * retail barcode comes out of `detect` as the digits on the pack.
 *
 * The WASM is read from node_modules as bytes. Nothing is requested over the network.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GATE_START, reduceGate } from './barcode';
import { detectorSession, type DetectorEnv, type FoodDetector } from './detector';

/** The EAN/UPC module tables of the GS1 General Specifications: sets A (L), B (G) and C (R). */
const SET_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const SET_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const SET_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
/** Which of L and G each of the six left digits of an EAN-13 uses, by its first digit. */
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const GUARD = '101';
const CENTRE = '01010';

const pattern = (set: readonly string[], digit: string): string => set[Number(digit)] ?? '';

function ean13Modules(code: string): string {
  const parity = PARITY[Number(code.charAt(0))] ?? '';
  const left = [...code.slice(1, 7)].map((digit, index) => pattern(parity.charAt(index) === 'L' ? SET_L : SET_G, digit));
  const right = [...code.slice(7)].map((digit) => pattern(SET_R, digit));
  return GUARD + left.join('') + CENTRE + right.join('') + GUARD;
}

function ean8Modules(code: string): string {
  const left = [...code.slice(0, 4)].map((digit) => pattern(SET_L, digit));
  const right = [...code.slice(4)].map((digit) => pattern(SET_R, digit));
  return GUARD + left.join('') + CENTRE + right.join('') + GUARD;
}

class FakeImageData {
  readonly colorSpace = 'srgb';
  constructor(
    readonly data: Uint8ClampedArray,
    readonly width: number,
    readonly height: number,
  ) {}
}

class FakeRect {
  constructor(
    readonly x = 0,
    readonly y = 0,
    readonly width = 0,
    readonly height = 0,
  ) {}
}

const SCALE = 3;
const HEIGHT = 90;
const QUIET_MODULES = 12;
const WHITE = 255;

/** A flat black and white picture of the bars, with a quiet zone on every side. */
function picture(modules: string): ImageBitmapSource {
  const row = '0'.repeat(QUIET_MODULES) + modules + '0'.repeat(QUIET_MODULES);
  const width = row.length * SCALE;
  const data = new Uint8ClampedArray(width * HEIGHT * 4).fill(WHITE);
  for (let y = SCALE * 3; y < HEIGHT - SCALE * 3; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (row.charAt(Math.floor(x / SCALE)) !== '1') continue;
      data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  }
  return new FakeImageData(data, width, HEIGHT) as unknown as ImageBitmapSource;
}

function zxingWasm(): ArrayBuffer {
  const require = createRequire(import.meta.url);
  const ponyfill = realpathSync(require.resolve('barcode-detector/ponyfill'));
  // pnpm keeps zxing-wasm beside barcode-detector, which is what scripts/copy-assets.mjs relies on too.
  const siblings = ponyfill.slice(0, ponyfill.lastIndexOf('barcode-detector'));
  const bytes = readFileSync(join(siblings, 'zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm'));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

const REAL: DetectorEnv = {
  native: () => null,
  ponyfill: async () => {
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    await prepareZXingModule({ overrides: { wasmBinary: zxingWasm() }, fireImmediately: true });
    return BarcodeDetector;
  },
};

describe('the detector on the installed ponyfill', () => {
  let detector: FoodDetector;

  beforeAll(async () => {
    // Node has neither class. The ponyfill takes the first as input and builds the second.
    if (!('ImageData' in globalThis)) vi.stubGlobal('ImageData', FakeImageData);
    if (!('DOMRectReadOnly' in globalThis)) vi.stubGlobal('DOMRectReadOnly', FakeRect);
    detector = await detectorSession(REAL)();
  });

  it('runs on the ponyfill path', () => {
    expect(detector.path).toBe('ponyfill');
  });

  it('reads an EAN-13', async () => {
    for (const code of ['4006381333931', '5901234123457', '9556001123459']) {
      expect(await detector.detect(picture(ean13Modules(code))), code).toBe(code);
    }
  });

  it('reads an EAN-8', async () => {
    expect(await detector.detect(picture(ean8Modules('73513537')))).toBe('73513537');
  });

  it('reads a UPC-A to digits that are the same product as its 12 digit form', async () => {
    // A UPC-A is an EAN-13 with a leading zero. Which of the two forms ZXing prints is its choice.
    const read = await detector.detect(picture(ean13Modules('0036000291452')));
    const viaGate = reduceGate(GATE_START, read, 0).event;
    expect(viaGate).toEqual({ type: 'barcodeRead', gtin14: '00036000291452' });
  });

  it('gives null for a frame with no barcode in it', async () => {
    expect(await detector.detect(picture('0'.repeat(95)))).toBeNull();
  });

  it('gives null for bars whose check digit is wrong', async () => {
    expect(await detector.detect(picture(ean13Modules('4006381333932')))).toBeNull();
  });
});
