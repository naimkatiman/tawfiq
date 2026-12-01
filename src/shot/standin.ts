/**
 * The stand-in for the camera image in shot mode (spec section 5, shot harness). Shot mode never
 * calls `getUserMedia`: this picture goes behind the doorway instead, so every round renders the
 * same frame and the scrim, the blur and the doorway window have something to act on.
 *
 * It is a shelf wall, a table and a pack with a label and a barcode, generated in code from
 * integer hashes (no random numbers, no files), then scaled in linear light until the mean
 * relative luminance of the quantized picture is `STANDIN_MEAN_LUMINANCE`. That number is what
 * the value gates of G17 and G18 assume, and it is the spec's own 0.18 (mid grey).
 */

/** Mean relative luminance (WCAG, linear light, 0 to 1) the picture is fixed at. */
export const STANDIN_MEAN_LUMINANCE = 0.18;

/** The reference frame of section 5. The image is drawn cover-fit, so any size works. */
export const STANDIN_SIZE = { width: 390, height: 844 } as const;

/** The bisection stops once the quantized mean is this close, far finer than the gates need. */
const CLOSE_ENOUGH = 0.0001;
const BISECTION_STEPS = 40;

export interface StandinImage {
  readonly width: number;
  readonly height: number;
  /** RGBA, 8 bits a channel, row by row from the top left. Alpha is 255 everywhere. */
  readonly data: Uint8ClampedArray;
}

type Linear = readonly [r: number, g: number, b: number];

const srgbToLinear = (value: number): number => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const linearToByte = (value: number): number => {
  const c = Math.min(1, Math.max(0, value));
  const encoded = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(encoded * 255);
};

/** Relative luminance of one 8-bit sRGB pixel. */
export function luminanceOf(r: number, g: number, b: number): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

/** Mean relative luminance of an image, alpha ignored. */
export function meanLuminance(image: StandinImage): number {
  const pixels = image.width * image.height;
  if (pixels === 0) return 0;
  let sum = 0;
  for (let i = 0; i < pixels * 4; i += 4) {
    sum += luminanceOf(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
  }
  return sum / pixels;
}

/** A fixed pseudo-random number in [0, 1) for a grid cell. */
function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374_761_393) ^ Math.imul(y | 0, 668_265_263);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

const scale = (color: Linear, factor: number): Linear => [color[0] * factor, color[1] * factor, color[2] * factor];

const WALL: Linear = [0.42, 0.45, 0.5];
const TABLE: Linear = [0.34, 0.27, 0.19];
const PACK: Linear = [0.62, 0.17, 0.12];
const LABEL: Linear = [0.82, 0.8, 0.74];
const BAR_DARK: Linear = [0.03, 0.03, 0.03];

/** The scene before the gain, in linear light with every channel at most 1. */
function scene(u: number, v: number, x: number, y: number): Linear {
  const grain = 0.94 + 0.12 * hash(x, y);
  const onPack = u >= 0.25 && u <= 0.75 && v >= 0.2 && v <= 0.68;
  if (onPack) {
    const onLabel = v >= 0.38 && v <= 0.56 && u >= 0.31 && u <= 0.69;
    if (!onLabel) return scale(PACK, grain * (1 - 0.18 * ((v - 0.2) / 0.48)));
    const inBars = v >= 0.44 && v <= 0.54 && u >= 0.35 && u <= 0.65;
    const bar = Math.floor((u - 0.35) * 70);
    return inBars && hash(bar, 7) < 0.55 ? scale(BAR_DARK, grain) : scale(LABEL, grain);
  }
  if (v >= 0.7) return scale(TABLE, grain * (1.08 - 0.5 * (v - 0.7)));
  // The wall falls off toward the bottom of the frame, like light from above.
  return scale(WALL, grain * (1.25 - 0.55 * v));
}

function render(width: number, height: number, base: Float64Array, gain: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = linearToByte((base[i * 3] ?? 0) * gain);
    data[i * 4 + 1] = linearToByte((base[i * 3 + 1] ?? 0) * gain);
    data[i * 4 + 2] = linearToByte((base[i * 3 + 2] ?? 0) * gain);
    data[i * 4 + 3] = 255;
  }
  return data;
}

/**
 * The stand-in picture at the given size, identical on every call. Throws a `RangeError` for a
 * size that is not a whole number of at least 1 pixel each way.
 */
export function buildStandin(width: number = STANDIN_SIZE.width, height: number = STANDIN_SIZE.height): StandinImage {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError(`Stand-in size must be whole pixels of at least 1, received ${width} x ${height}`);
  }
  const base = new Float64Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = scene((x + 0.5) / width, (y + 0.5) / height, x, y);
      const at = (y * width + x) * 3;
      base[at] = r;
      base[at + 1] = g;
      base[at + 2] = b;
    }
  }

  // The mean of the quantized picture rises with the gain, so bisect on it. Measuring after
  // quantization and clipping keeps the stated mean true of the pixels that are drawn.
  let low = 0;
  let high = 4;
  let data = render(width, height, base, 1);
  for (let step = 0; step < BISECTION_STEPS; step += 1) {
    const gain = (low + high) / 2;
    data = render(width, height, base, gain);
    const mean = meanLuminance({ width, height, data });
    if (Math.abs(mean - STANDIN_MEAN_LUMINANCE) <= CLOSE_ENOUGH) break;
    if (mean < STANDIN_MEAN_LUMINANCE) low = gain;
    else high = gain;
  }
  return { width, height, data };
}
