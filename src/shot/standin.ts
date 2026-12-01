/**
 * The stand-in for the camera image in shot mode (spec section 5, shot harness). Shot mode never
 * calls `getUserMedia`: this picture goes behind the doorway instead, so every round renders the
 * same frame and the scrim, the blur and the doorway window have something to act on.
 *
 * It is what a phone camera sees when held up to scan a pack on a kitchen counter
 * (`standin.scene.ts`): the pack's back panel in focus with the fixtures' barcode on it
 * (`standin.barcode.ts`), the counter and wall falling out of focus behind, window light from
 * the upper left. Here the lens and the sensor are added: the pack is supersampled, the corners
 * fall off as a phone lens does, and the sensor adds noise that is strongest in the shadows.
 * Everything comes from integer hashes (no random numbers, no files), and the result is scaled
 * in linear light until the mean relative luminance of the quantized picture is
 * `STANDIN_MEAN_LUMINANCE`. That number is what the value gates of G17 and G18 assume, and it is
 * the spec's own 0.18 (mid grey).
 */
import { LABEL_BOUNDS, PACK_BOUNDS, hash, packAt, roomAt, type Linear } from './standin.scene';

export { STANDIN_DIGITS } from './standin.barcode';

/** Mean relative luminance (WCAG, linear light, 0 to 1) the picture is fixed at. */
export const STANDIN_MEAN_LUMINANCE = 0.18;

/** The reference frame of section 5. The image is drawn cover-fit, so any size works. */
export const STANDIN_SIZE = { width: 390, height: 844 } as const;

/** The exposure search stops once the quantized mean is this close, far finer than the gates need. */
const CLOSE_ENOUGH = 0.0001;
const EXPOSURE_STEPS = 40;
/** Samples a side for each pixel of the pack, whose bars and print are finer than a pixel. */
const PACK_SAMPLES = 4;
/** Summed channel difference under which four samples of the pack count as one plain colour. */
const FLAT_ENOUGH = 0.01;
/** Darkening of the frame corners, as a phone lens shows at full aperture. */
const VIGNETTE = 0.24;
/** Sensor noise in linear light before exposure: a floor, and a part that grows with the signal. */
const NOISE_FLOOR = 0.003;
const NOISE_SHOT = 0.016;
const NOISE_CHROMA = 0.45;
/** A phone's auto white balance indoors leaves daylight a touch warm. */
const WHITE_BALANCE = [1, 0.985, 0.955] as const;

export interface StandinImage {
  readonly width: number;
  readonly height: number;
  /** RGBA, 8 bits a channel, row by row from the top left. Alpha is 255 everywhere. */
  readonly data: Uint8ClampedArray;
}

const srgbToLinear = (value: number): number => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Linear value at which each 8-bit code begins: code k covers [THRESHOLDS[k], THRESHOLDS[k + 1]). */
const THRESHOLDS = Float64Array.from({ length: 256 }, (_, k) => (k === 0 ? Number.NEGATIVE_INFINITY : srgbToLinear(k - 0.5)));
const LINEAR_OF = Float64Array.from({ length: 256 }, (_, k) => srgbToLinear(k));

/** The 8-bit sRGB code a linear value rounds to, clipped to 0 and 255. */
function byteOf(value: number): number {
  let low = 0;
  let high = 255;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if ((THRESHOLDS[mid] ?? 0) <= value) low = mid;
    else high = mid - 1;
  }
  return low;
}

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

/** Roughly normal noise with unit spread, fixed for a pixel and a channel. */
const gauss = (x: number, y: number, channel: number): number =>
  (hash(x, y, channel * 3 + 101) + hash(x, y, channel * 3 + 102) + hash(x, y, channel * 3 + 103) - 1.5) * 2;

/** The mean of `samples` x `samples` points of the pack over one pixel, the room wherever the pack is not. */
function packMean(x: number, y: number, sx: number, sy: number, room: Linear, samples: number): Linear {
  let r = 0;
  let g = 0;
  let b = 0;
  for (let j = 0; j < samples; j += 1) {
    for (let i = 0; i < samples; i += 1) {
      const pack = packAt((x + (i + 0.5) / samples) * sx, (y + (j + 0.5) / samples) * sy) ?? room;
      r += pack[0];
      g += pack[1];
      b += pack[2];
    }
  }
  const n = samples * samples;
  return [r / n, g / n, b / n];
}

/**
 * One pixel of the pack. Four samples settle a pixel of plain board; a pixel they disagree on
 * holds an edge of a letter or the carton, and is sampled `PACK_SAMPLES` a side, as is every
 * pixel of the barcode label.
 */
function packPixel(x: number, y: number, sx: number, sy: number, room: Linear): Linear {
  const cx = (x + 0.5) * sx;
  const cy = (y + 0.5) * sy;
  if (cx >= LABEL_BOUNDS.left && cx <= LABEL_BOUNDS.right && cy >= LABEL_BOUNDS.top && cy <= LABEL_BOUNDS.bottom) {
    return packMean(x, y, sx, sy, room, PACK_SAMPLES);
  }
  const quarter: Linear[] = [];
  for (const j of [0.25, 0.75]) {
    for (const i of [0.25, 0.75]) {
      const pack = packAt((x + i) * sx, (y + j) * sy);
      if (pack === null) return packMean(x, y, sx, sy, room, PACK_SAMPLES);
      quarter.push(pack);
    }
  }
  const [first] = quarter;
  const flat = first !== undefined && quarter.every((c) => Math.abs(c[0] - first[0]) + Math.abs(c[1] - first[1]) + Math.abs(c[2] - first[2]) < FLAT_ENOUGH);
  if (!flat) return packMean(x, y, sx, sy, room, PACK_SAMPLES);
  const sum = quarter.reduce<Linear>((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0]);
  return [sum[0] / 4, sum[1] / 4, sum[2] / 4];
}

/** The scene through the lens at one pixel, in linear light, before exposure. */
function pixelAt(x: number, y: number, width: number, height: number): readonly [number, number, number] {
  const sx = STANDIN_SIZE.width / width;
  const sy = STANDIN_SIZE.height / height;
  const cx = (x + 0.5) * sx;
  const cy = (y + 0.5) * sy;
  const room = roomAt(cx, cy);
  let [r, g, b] = room;
  const nearPack = cx >= PACK_BOUNDS.left - sx && cx <= PACK_BOUNDS.right + sx && cy >= PACK_BOUNDS.top - sy && cy <= PACK_BOUNDS.bottom + sy;
  if (nearPack) [r, g, b] = packPixel(x, y, sx, sy, room);
  const dx = cx - STANDIN_SIZE.width / 2;
  const dy = cy - STANDIN_SIZE.height / 2;
  const fall = 1 - VIGNETTE * ((dx * dx + dy * dy) / ((STANDIN_SIZE.width / 2) ** 2 + (STANDIN_SIZE.height / 2) ** 2));
  r *= fall * WHITE_BALANCE[0];
  g *= fall * WHITE_BALANCE[1];
  b *= fall * WHITE_BALANCE[2];
  const signal = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const spread = NOISE_FLOOR + NOISE_SHOT * Math.sqrt(Math.max(signal, 0));
  const grain = spread * gauss(x, y, 0);
  const chroma = spread * NOISE_CHROMA;
  return [
    Math.max(0, r + grain + chroma * gauss(x, y, 1)),
    Math.max(0, g + grain + chroma * gauss(x, y, 2)),
    Math.max(0, b + grain + chroma * gauss(x, y, 3)),
  ];
}

/** Mean relative luminance of the picture `base` makes at `gain`, after quantization and clipping. */
function meanAt(base: Float64Array, gain: number): number {
  let sum = 0;
  for (let i = 0; i < base.length; i += 3) {
    sum +=
      0.2126 * (LINEAR_OF[byteOf((base[i] ?? 0) * gain)] ?? 0) +
      0.7152 * (LINEAR_OF[byteOf((base[i + 1] ?? 0) * gain)] ?? 0) +
      0.0722 * (LINEAR_OF[byteOf((base[i + 2] ?? 0) * gain)] ?? 0);
  }
  return sum / (base.length / 3);
}

function render(width: number, height: number, base: Float64Array, gain: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = byteOf((base[i * 3] ?? 0) * gain);
    data[i * 4 + 1] = byteOf((base[i * 3 + 1] ?? 0) * gain);
    data[i * 4 + 2] = byteOf((base[i * 3 + 2] ?? 0) * gain);
    data[i * 4 + 3] = 255;
  }
  return data;
}

/**
 * The exposure that puts the quantized mean at the target. The mean rises with the gain, so a
 * bracket is kept and each step tries the proportional guess, falling back to the bracket's
 * middle when the guess leaves it.
 */
function exposureOf(base: Float64Array): number {
  let low = 0;
  let high = Number.POSITIVE_INFINITY;
  let gain = 1;
  for (let step = 0; step < EXPOSURE_STEPS; step += 1) {
    const mean = meanAt(base, gain);
    if (Math.abs(mean - STANDIN_MEAN_LUMINANCE) <= CLOSE_ENOUGH) return gain;
    if (mean < STANDIN_MEAN_LUMINANCE) low = gain;
    else high = gain;
    const guess = mean > 0 ? (gain * STANDIN_MEAN_LUMINANCE) / mean : gain * 2;
    gain = guess > low && guess < high ? guess : Number.isFinite(high) ? (low + high) / 2 : low * 2;
  }
  return gain;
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
      const [r, g, b] = pixelAt(x, y, width, height);
      const at = (y * width + x) * 3;
      base[at] = r;
      base[at + 1] = g;
      base[at + 2] = b;
    }
  }
  return { width, height, data: render(width, height, base, exposureOf(base)) };
}
