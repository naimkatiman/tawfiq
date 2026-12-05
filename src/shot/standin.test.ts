import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DOOR } from '../contract/stage';
import { GATE_START, reduceGate, toGtin14 } from '../food/barcode';
import { detectorSession, type DetectorEnv, type FoodDetector } from '../food/detector';
import { stateForSlug } from './fixtures';
import { STANDIN_DIGITS, STANDIN_MEAN_LUMINANCE, STANDIN_SIZE, buildStandin, luminanceOf, meanLuminance, type StandinImage } from './standin';

/** One 8-bit sRGB channel in linear light, by the WCAG formula. */
const lin = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance, written out here and not shared with the module. */
function wcag(r: number, g: number, b: number): number {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function mean(image: { width: number; height: number; data: Uint8ClampedArray }): number {
  let sum = 0;
  for (let i = 0; i < image.data.length; i += 4) sum += wcag(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
  return sum / (image.width * image.height);
}

const rgbAt = (image: StandinImage, x: number, y: number): readonly [number, number, number] => {
  const i = (y * image.width + x) * 4;
  return [image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0];
};

/** Mean luminance over a rect of the image, right and bottom exclusive. */
function rectMean(image: StandinImage, left: number, right: number, top: number, bottom: number): number {
  let sum = 0;
  for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) sum += wcag(...rgbAt(image, x, y));
  return sum / ((right - left) * (bottom - top));
}

/** Mean absolute step between horizontal neighbours over a rect, in 8-bit green code values. */
function texture(image: StandinImage, left: number, right: number, top: number, bottom: number): number {
  let sum = 0;
  for (let y = top; y < bottom; y += 1) for (let x = left; x < right - 1; x += 1) sum += Math.abs(rgbAt(image, x + 1, y)[1] - rgbAt(image, x, y)[1]);
  return sum / ((right - left - 1) * (bottom - top));
}

/** Hue in degrees and HSV saturation of an 8-bit pixel. */
function hueOf(r: number, g: number, b: number): { hue: number; saturation: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (chroma === 0) return { hue: 0, saturation: 0 };
  const sector = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return { hue: sector * 60, saturation: chroma / max };
}

// ---------------------------------------------------------------- a real decoder, as detector.real.test.ts runs it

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

function zxingWasm(): ArrayBuffer {
  const require = createRequire(import.meta.url);
  const ponyfill = realpathSync(require.resolve('barcode-detector/ponyfill'));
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

const asSource = (image: StandinImage): ImageBitmapSource =>
  new FakeImageData(new Uint8ClampedArray(image.data), image.width, image.height) as unknown as ImageBitmapSource;

/** A crop of the image, as the doorway window shows it. */
function crop(image: StandinImage, left: number, right: number, top: number, bottom: number): StandinImage {
  const width = right - left;
  const height = bottom - top;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) data.set(image.data.subarray(((top + y) * image.width + left) * 4, ((top + y) * image.width + right) * 4), y * width * 4);
  return { width, height, data };
}

/** The GTIN-14 the food shots carry, read from the fixtures and not copied here. */
function fixtureGtin14(): string {
  const { phase } = stateForSlug('food-lookup');
  return phase.at === 'foodLookup' ? phase.gtin14 : '';
}

// ---------------------------------------------------------------- tests

describe('luminanceOf', () => {
  it('knows black, white and the WCAG primaries', () => {
    expect(luminanceOf(0, 0, 0)).toBe(0);
    expect(luminanceOf(255, 255, 255)).toBeCloseTo(1, 10);
    expect(luminanceOf(255, 0, 0)).toBeCloseTo(0.2126, 10);
    expect(luminanceOf(0, 255, 0)).toBeCloseTo(0.7152, 10);
    expect(luminanceOf(0, 0, 255)).toBeCloseTo(0.0722, 10);
  });

  it('puts mid grey (sRGB 119) at 18 percent, the number the stand-in is fixed at', () => {
    expect(luminanceOf(119, 119, 119)).toBeCloseTo(0.184, 2);
  });
});

describe('buildStandin', () => {
  const image = buildStandin();

  it('is the 390 x 844 frame by default, opaque RGBA', () => {
    expect(STANDIN_SIZE).toEqual({ width: 390, height: 844 });
    expect(image.width).toBe(390);
    expect(image.height).toBe(844);
    expect(image.data).toHaveLength(390 * 844 * 4);
    for (let i = 3; i < image.data.length; i += 4 * 997) expect(image.data[i]).toBe(255);
  });

  it('is fixed at a mean luminance of 0.18, measured on the pixels it draws', () => {
    expect(STANDIN_MEAN_LUMINANCE).toBe(0.18);
    expect(mean(image)).toBeCloseTo(0.18, 3);
    expect(Math.abs(mean(image) - 0.18)).toBeLessThan(0.0005);
    expect(meanLuminance(image)).toBeCloseTo(mean(image), 6);
  });

  it('holds the mean at any size, not only the default', () => {
    for (const [width, height] of [[64, 128], [195, 422], [100, 37]] as const) {
      const small = buildStandin(width, height);
      expect(Math.abs(mean(small) - 0.18)).toBeLessThan(0.002);
    }
  });

  it('is the same picture on every call', () => {
    const again = buildStandin(64, 128);
    const first = buildStandin(64, 128);
    expect(again.data).toEqual(first.data);
  });

  it('has structure for the scrim, the blur and the doorway window to act on', () => {
    // A flat grey would make every one of those invisible in a still.
    let min = 1;
    let max = 0;
    for (let i = 0; i < image.data.length; i += 4 * 53) {
      const l = wcag(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
      min = Math.min(min, l);
      max = Math.max(max, l);
    }
    expect(max / (min + 0.05)).toBeGreaterThan(4);
  });

  it('keeps clear of clipping, so a blur or a scrim has detail to work on', () => {
    let clipped = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i] === 255 || image.data[i + 1] === 255 || image.data[i + 2] === 255) clipped += 1;
    }
    expect(clipped / (image.width * image.height)).toBeLessThan(0.01);
  });

  it('rejects a size that is not whole pixels', () => {
    for (const [width, height] of [[0, 10], [10, 0], [-3, 10], [1.5, 10], [10, Number.NaN], [Number.POSITIVE_INFINITY, 4]] as const) {
      expect(() => buildStandin(width, height)).toThrow(RangeError);
    }
  });

  it('is brighter in the doorway than over the frame, where the looking doorway shows it', () => {
    // The doorway is this rect over the stand-in. S04 measured it for G17 (2.81 at a mean of 0.203) until cook round 56,
    // when its doorway came to show the lit corridor instead of the still; the margin is kept.
    const inset = 4;
    const { left, right, top, bottom } = DOOR.doorway;
    expect(rectMean(image, left + inset, right - inset, top + inset, bottom - inset)).toBeGreaterThan(0.21);
  });

  it('fills the frame with a cool pale grey carton held up to scan, the wall above it and the counter below neutral', () => {
    // Plain board between the print and the label, averaged so the grain does not decide it.
    const board = [0, 1, 2].map((channel) => {
      let sum = 0;
      for (let y = 374; y < 392; y += 1) for (let x = 30; x < 90; x += 1) sum += rgbAt(image, x, y)[channel] ?? 0;
      return sum / (18 * 60);
    });
    const [br = 0, bg = 0, bb = 0] = board;
    expect(bb).toBeGreaterThan(br);
    expect(hueOf(br, bg, bb).saturation).toBeLessThan(0.15);
    for (const [x, y] of [[200, 30], [300, 830]] as const) {
      const { saturation } = hueOf(...rgbAt(image, x, y));
      expect(saturation).toBeLessThan(0.25);
    }
  });

  it('has no warm cast for a scrim or a wash to turn olive, mustard or beige', () => {
    // Hue 20 to 75 degrees is the band beige, tan, mustard and olive live in. Grain alone may
    // tip a dark pixel into it; a lit pixel there with any saturation is a warm surface.
    let warm = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      const r = image.data[i] ?? 0;
      const g = image.data[i + 1] ?? 0;
      const b = image.data[i + 2] ?? 0;
      const { hue, saturation } = hueOf(r, g, b);
      if (Math.max(r, g, b) > 70 && saturation > 0.12 && hue >= 20 && hue <= 75) warm += 1;
    }
    expect(warm / (image.width * image.height)).toBeLessThan(0.002);
  });

  it('keeps only the label crisp: the print above it and the facts below it are soft', () => {
    const bars = texture(image, 140, 250, 440, 500);
    // The ingredients print above the doorway's label and the facts block at the lower left.
    expect(texture(image, 40, 340, 262, 340)).toBeLessThan(bars / 8);
    expect(texture(image, 30, 150, 580, 700)).toBeLessThan(bars / 8);
  });

  it('keeps the top band behind the titles gentle: its edge is a soft ramp, not a cut', () => {
    // Under the band's lower edge the green code may only move a little between neighbouring rows.
    let worst = 0;
    for (let y = 200; y < 280; y += 1) {
      let step = 0;
      for (let x = 60; x < 330; x += 1) step += Math.abs((rgbAt(image, x, y + 1)[1] ?? 0) - (rgbAt(image, x, y)[1] ?? 0));
      worst = Math.max(worst, step / 270);
    }
    expect(worst).toBeLessThan(8);
  });

  it('carries none of the three ruling hues, so the picture never reads as a verdict', () => {
    // Okabe-Ito proceed #009E73 (164 deg), stop #D55E00 (26 deg), ask #0072B2 (202 deg). A hue
    // only reads as one of them at some brightness: dark print with sensor noise in it is brown.
    const rulings = [164, 26, 202];
    let near = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      const r = image.data[i] ?? 0;
      const g = image.data[i + 1] ?? 0;
      const b = image.data[i + 2] ?? 0;
      const { hue, saturation } = hueOf(r, g, b);
      const bright = Math.max(r, g, b) > 115;
      if (bright && saturation > 0.35 && rulings.some((ruling) => Math.abs(((hue - ruling + 540) % 360) - 180) < 12)) near += 1;
    }
    expect(near / (image.width * image.height)).toBeLessThan(0.005);
  });

  it('is lit from the upper left: the board and the counter fall off to the right and down', () => {
    // Plain board at the left of the label and at the panel's lower right.
    expect(rectMean(image, 30, 90, 372, 394)).toBeGreaterThan(rectMean(image, 240, 330, 655, 700) * 2);
    expect(rectMean(image, 0, 80, 800, 844)).toBeGreaterThan(rectMean(image, 300, 380, 800, 844) * 1.3);
  });

  it('shows the window side beside the door: the room at the left is lit, the carton shades the room at the right', () => {
    // The strips of room either side of the carton, which the scanner still shows outside the door.
    const left = rectMean(image, 0, 8, 340, 700);
    const right = rectMean(image, 380, 390, 340, 700);
    expect(left).toBeGreaterThan(right * 3);
    // The carton's right side faces away from the window: darker than the board beside it.
    expect(rectMean(image, 330, 345, 400, 600)).toBeGreaterThan(rectMean(image, 364, 370, 400, 600) * 1.5);
  });

  it('focuses on the pack: the bars are sharp, the wall behind is soft, and the sensor adds grain', () => {
    const bars = texture(image, 140, 250, 440, 500);
    const wall = texture(image, 20, 370, 4, 60);
    expect(bars).toBeGreaterThan(wall * 6);
    // Grain: even the out-of-focus wall moves by a code value or more between neighbours, but not by many.
    expect(wall).toBeGreaterThan(0.8);
    expect(wall).toBeLessThan(6);
  });
});

describe('the barcode on the pack', () => {
  let detector: FoodDetector;
  const image = buildStandin();

  beforeAll(async () => {
    // Node has neither class. The ponyfill takes the first as input and builds the second.
    if (!('ImageData' in globalThis)) vi.stubGlobal('ImageData', FakeImageData);
    if (!('DOMRectReadOnly' in globalThis)) vi.stubGlobal('DOMRectReadOnly', FakeRect);
    detector = await detectorSession(REAL)();
  });

  it('prints the digits of the fixtures, check digit and all', () => {
    expect(toGtin14(STANDIN_DIGITS)).toBe(fixtureGtin14());
    expect(fixtureGtin14()).toMatch(/^[0-9]{14}$/);
  });

  it('is an EAN-13 under the GS1 Malaysia prefix, not a run of counting digits', () => {
    expect(STANDIN_DIGITS).toMatch(/^955[0-9]{10}$/);
    expect(STANDIN_DIGITS).not.toMatch(/12345|67890/);
  });

  it('reads through a real decoder as the fixtures product, over the whole frame', async () => {
    const read = await detector.detect(asSource(image));
    expect(reduceGate(GATE_START, read, 0).event).toEqual({ type: 'barcodeRead', gtin14: fixtureGtin14() });
  });

  it('reads from what the doorway window shows alone, below the arch', async () => {
    const { left, right, bottom } = DOOR.doorway;
    const read = await detector.detect(asSource(crop(image, left, right, DOOR.doorwaySpring, bottom)));
    expect(reduceGate(GATE_START, read, 0).event).toEqual({ type: 'barcodeRead', gtin14: fixtureGtin14() });
  });
});
