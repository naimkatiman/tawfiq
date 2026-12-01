/**
 * What the stand-in's phone camera sees: the back of a carton on a stone kitchen counter, held
 * close enough to scan, with the tiled wall behind it. Every surface is a function of a point in
 * the 390 x 844 reference frame, in linear light, before exposure, vignetting and sensor noise.
 *
 * The counter and the wall are out of focus by an amount that grows with distance from the
 * carton, drawn analytically: every edge behind the carton is a smooth step as wide as the blur
 * there, and every texture loses contrast as the blur grows past its grain. The carton is drawn
 * sharp and supersampled by the caller, which then defocuses the whole frame by `defocusAt`:
 * the phone focuses close on the barcode, the carton leans back from it, and so only the label
 * stays crisp.
 *
 * The light is a window to the upper left: it falls off across the frame to the right and
 * toward the camera, lights the carton's top and leaves its right side in shade. The pack is a
 * cool pale grey board with a slate band and grey print, so it carries no certification mark of
 * any kind, none of the three ruling hues, and no warm cast for a scrim to turn olive or beige.
 */
import { STANDIN_DIGITS, STANDIN_MODULES, UPC_MODULES, glyphInk } from './standin.barcode';

export type Linear = readonly [r: number, g: number, b: number];
type Point = readonly [x: number, y: number];
type Box = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

// ---------------------------------------------------------------- small maths

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (edge0: number, edge1: number, value: number): number => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
/** 0 well below `edge`, 1 well above it, over a soft width of `width` either side. */
const soft = (value: number, edge: number, width: number): number => smooth(edge - width, edge + width, value);
const mix = (a: Linear, b: Linear, t: number): Linear => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const times = (color: Linear, factor: number): Linear => [color[0] * factor, color[1] * factor, color[2] * factor];

/** A fixed pseudo-random number in [0, 1) for an integer lattice point and a channel. */
export function hash(x: number, y: number, z = 0): number {
  let h = Math.imul(x | 0, 374_761_393) ^ Math.imul(y | 0, 668_265_263) ^ Math.imul(z | 0, 1_440_662_683);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

/** Smooth value noise in [0, 1), one lattice cell per unit. */
function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(xi, yi, seed) + (hash(xi + 1, yi, seed) - hash(xi, yi, seed)) * sx;
  const bottom = hash(xi, yi + 1, seed) + (hash(xi + 1, yi + 1, seed) - hash(xi, yi + 1, seed)) * sx;
  return top + (bottom - top) * sy;
}

/**
 * The projective map from the unit square onto a quad (Heckbert), inverted: image point to
 * (u, v) on the face. Corners run p0 (0,0), p1 (1,0), p2 (1,1), p3 (0,1).
 */
type Inverse = readonly [number, number, number, number, number, number, number, number, number];
function inverseOf(p0: Point, p1: Point, p2: Point, p3: Point): Inverse {
  const [x0, y0] = p0;
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const [x3, y3] = p3;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  return [e - y0 * h, x0 * h - b, b * y0 - x0 * e, y0 * g - d, a - x0 * g, x0 * d - a * y0, d * h - e * g, b * g - a * h, a * e - b * d];
}
function faceAt(m: Inverse, x: number, y: number): Point | null {
  const w = m[6] * x + m[7] * y + m[8];
  const u = (m[0] * x + m[1] * y + m[2]) / w;
  const v = (m[3] * x + m[4] * y + m[5]) / w;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [u, v] : null;
}

// ---------------------------------------------------------------- the carton

/**
 * The carton is held close, as a scan is: its back panel fills most of the frame and its edges
 * stand well clear of the door's outline (reference x 63 to 327, y 200 to 660), so the proceed
 * still's blur outside the doorway reads as a box behind the door and never as a rim that
 * follows the arch. It is seen a little from above and from the right, so its top and right
 * side show.
 */
const FRONT_TL: Point = [22, 110];
const FRONT_TR: Point = [356, 100];
const FRONT_BR: Point = [376, 774];
const FRONT_BL: Point = [6, 770];
const BACK_TL: Point = [32, 80];
const BACK_TR: Point = [368, 68];
const BACK_BR: Point = [388, 742];

const FRONT = inverseOf(FRONT_TL, FRONT_TR, FRONT_BR, FRONT_BL);
const TOP = inverseOf(BACK_TL, BACK_TR, FRONT_TR, FRONT_TL);
const SIDE = inverseOf(FRONT_TR, BACK_TR, BACK_BR, FRONT_BR);

/** The box the carton fits in, for the caller to know where to supersample. */
export const PACK_BOUNDS = { left: 4, right: 390, top: 66, bottom: 776 } as const;

/**
 * The barcode label's box in the image. Its bars are about 1.5 px a module, finer than any test
 * of four samples can tell flat from edged, so the caller samples every pixel in it in full.
 */
export const LABEL_BOUNDS = { left: 100, right: 292, top: 398, bottom: 550 } as const;

/** The back panel's size in its own px, about the reference px it covers around the barcode. */
const PANEL = { width: 354, height: 668 } as const;

/** A cool pale grey board: HSV saturation under 0.1, well clear of any ruling hue. */
const BOARD: Linear = [0.47, 0.51, 0.56];
/** The deep slate band across the top and along the foot of the panel. */
const SLATE: Linear = [0.085, 0.1, 0.12];
const PAPER: Linear = [0.82, 0.83, 0.835];
const INK: Linear = [0.028, 0.029, 0.032];
/** How far print darkens the board toward ink: grey type, not black, so it stays quiet under a scrim. */
const PRINT = 0.5;

/**
 * The barcode in panel px, placed so it sits in the doorway window (reference x 116 to 274,
 * below the arch at y 400) and between the leaves of the looking pose (about x 122 to 266).
 * 148 px across is 1.56 px a module: ZXing reads it, and stops reading it below about 1.45.
 */
const BARS = { left: 108, right: 256, top: 316, bottom: 405, longBottom: 419 } as const;
const LABEL: Box = { left: 93, right: 271, top: 301, bottom: 436 };
const DIGITS = { top: 409, bottom: 419, width: 7.4 } as const;
const MODULE = (BARS.right - BARS.left) / UPC_MODULES;

function insideRounded(x: number, y: number, box: Box, radius: number): boolean {
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return false;
  const dx = Math.max(box.left + radius - x, x - (box.right - radius), 0);
  const dy = Math.max(box.top + radius - y, y - (box.bottom - radius), 0);
  return dx * dx + dy * dy <= radius * radius;
}

/** Whether a digit under the bars is inked at panel (x, y): 0 left of the bars, 12345, 67890, then 5. */
function digitInk(x: number, y: number): boolean {
  if (y < DIGITS.top || y > DIGITS.bottom) return false;
  const gy = (y - DIGITS.top) / (DIGITS.bottom - DIGITS.top);
  const glyph = (index: number, centre: number): boolean => glyphInk(Number(STANDIN_DIGITS.charAt(index)), (x - centre) / DIGITS.width + 0.5, gy);
  if (x < BARS.left) return glyph(0, BARS.left - 4.5 * MODULE);
  if (x > BARS.right) return glyph(11, BARS.right + 4.5 * MODULE);
  // Five digits under each half, centred on the five data digits they name.
  const k = (x - BARS.left) / MODULE;
  const half = k < 47.5 ? 0 : 1;
  const start = half === 0 ? 3 + 7 : 50;
  const slot = Math.floor((k - start) / 7);
  if (slot < 0 || slot > 4) return false;
  return glyph(1 + half * 5 + slot, BARS.left + (start + slot * 7 + 3.5) * MODULE);
}

interface Row {
  readonly top: number;
  readonly height: number;
  readonly start: number;
  readonly end: number;
  /** Mean word length and word gap, in panel px. */
  readonly word: number;
  readonly seed: number;
}

/**
 * How much ink one row of print lays down at (x, y), 0 to 1. No letters are drawn: each word is
 * a rounded bar an x-height tall, of hashed length and density, so the lens's defocus leaves a
 * line of print that cannot be read as words of any language, fake or real.
 */
function rowInk(x: number, y: number, row: Row): number {
  if (y < row.top || y > row.top + row.height || x < row.start || x > row.end) return 0;
  const half = row.height / 2;
  let at = row.start;
  for (let word = 0; at < row.end; word += 1) {
    const wordEnd = Math.min(at + row.word * (0.45 + 1.3 * hash(row.seed, word, 11)), row.end);
    if (x < wordEnd) {
      if (x < at) return 0;
      const dx = Math.max(at + half - x, x - (wordEnd - half), 0);
      const dy = y - row.top - half;
      return dx * dx + dy * dy <= half * half ? 0.7 + 0.3 * hash(row.seed, word, 13) : 0;
    }
    at = wordEnd + row.word * 0.32;
  }
  return 0;
}

interface Paragraph extends Box {
  readonly pitch: number;
  readonly word: number;
  readonly seed: number;
}

/** A paragraph of print, ragged at the right and its last row short. */
function paragraphInk(x: number, y: number, block: Paragraph): number {
  const rows = Math.floor((block.bottom - block.top) / block.pitch);
  const row = Math.floor((y - block.top) / block.pitch);
  if (row < 0 || row >= rows || x < block.left) return 0;
  const width = block.right - block.left;
  const end = block.left + width * (row === rows - 1 ? 0.45 : 0.86 + 0.14 * hash(row, 3, block.seed));
  return rowInk(x, y, { top: block.top + row * block.pitch, height: block.pitch * 0.42, start: block.left, end, word: block.word, seed: block.seed + row });
}

const INGREDIENTS: Paragraph = { left: 28, right: 330, top: 146, bottom: 258, pitch: 14, word: 24, seed: 40 };
const STORAGE: Paragraph = { left: 172, right: 332, top: 472, bottom: 542, pitch: 14, word: 20, seed: 60 };

/** The facts block: a faintly tinted panel, no rules, with a short label and a value on each row. */
const FACTS: Box = { left: 24, right: 150, top: 468, bottom: 600 };
const FACTS_TINT = 0.08;
function factsInk(x: number, y: number): number {
  const pitch = (FACTS.bottom - FACTS.top) / 6;
  const row = Math.floor((y - FACTS.top) / pitch);
  const top = FACTS.top + row * pitch + pitch * 0.32;
  const height = pitch * 0.36;
  const label = rowInk(x, y, { top, height, start: FACTS.left + 8, end: FACTS.left + 34 + 34 * hash(row, 5), word: 18, seed: row + 70 });
  const value = row > 0 ? rowInk(x, y, { top, height, start: FACTS.right - 20 - 10 * hash(row, 6), end: FACTS.right - 8, word: 30, seed: row + 90 }) : 0;
  return Math.max(label, value);
}

/** The back panel at panel (u, v), each 0 to 1. */
function panel(u: number, v: number): Linear {
  const x = u * PANEL.width;
  const y = v * PANEL.height;
  // The key comes from the upper left, and the laminate catches a broad soft reflection of the window.
  const sheen = 0.05 * Math.exp(-(((u + 0.55 * v - 0.42) / 0.2) ** 2));
  const light = 0.84 - 0.16 * u - 0.12 * v + sheen;
  let albedo: Linear = BOARD;
  if (y >= 8 && y <= 118) {
    albedo = SLATE;
  } else if (y >= PANEL.height - 40) {
    albedo = SLATE;
  } else if (insideRounded(x, y, LABEL, 6.5)) {
    albedo = PAPER;
    const bar = x >= BARS.left && x < BARS.right ? (STANDIN_MODULES[Math.floor((x - BARS.left) / MODULE)] ?? 0) : 0;
    const bottom = bar === 2 ? BARS.longBottom : BARS.bottom;
    if ((bar > 0 && y >= BARS.top && y <= bottom) || digitInk(x, y)) albedo = INK;
  } else if (insideRounded(x, y, FACTS, 4)) {
    albedo = mix(mix(BOARD, SLATE, FACTS_TINT), INK, PRINT * factsInk(x, y));
  } else {
    const ink = Math.max(paragraphInk(x, y, INGREDIENTS), paragraphInk(x, y, STORAGE));
    if (ink > 0) albedo = mix(BOARD, INK, PRINT * ink);
  }
  // The folded board along the top and the left edge catches the window; the right edge turns away.
  const crease = (1 + 0.16 * (1 - smooth(0, 3, y)) + 0.12 * (1 - smooth(0, 3, x))) * (1 - 0.12 * smooth(PANEL.width - 5, PANEL.width, x));
  return times(albedo, light * crease);
}

/** The carton at an image point, or null where the lens sees past it. */
export function packAt(x: number, y: number): Linear | null {
  const front = faceAt(FRONT, x, y);
  if (front !== null) return panel(front[0], front[1]);
  const top = faceAt(TOP, x, y);
  if (top !== null) return times(BOARD, 1.02 - 0.12 * top[0] - 0.06 * (1 - top[1]));
  // The right side faces away from the window.
  const side = faceAt(SIDE, x, y);
  if (side !== null) return times(BOARD, 0.46 - 0.16 * side[1] - 0.08 * side[0]);
  return null;
}

/** Defocus spread per reference px of distance from the label, down the panel and across it. */
const DEFOCUS_DOWN = 0.04;
const DEFOCUS_ACROSS = 0.024;
const DEFOCUS_MAX = 11;

/**
 * How far out of focus the lens has an image point, as a Gaussian spread in reference px. The
 * phone focuses close on the barcode label, which is sharp; the carton leans back from it, so
 * the print above, the facts below and the carton's edges soften with distance from the label,
 * faster up and down than across. The room is already drawn soft and only softens further.
 */
export function defocusAt(x: number, y: number): number {
  const dx = Math.max(LABEL_BOUNDS.left - x, x - LABEL_BOUNDS.right, 0);
  const dy = Math.max(LABEL_BOUNDS.top - y, y - LABEL_BOUNDS.bottom, 0);
  return Math.min(DEFOCUS_MAX, Math.hypot(DEFOCUS_ACROSS * dx, DEFOCUS_DOWN * dy));
}

// ---------------------------------------------------------------- the room behind it

/** The counter meets the wall here; the phone is rolled a little, as a hand holds it. */
const seamAt = (x: number): number => 236 + 0.03 * (x - 195);
const CABINET = 44;
/** The focus plane crosses the counter along the carton's front edge. */
const FOCUS_Y = 772;
/** Blur radius in reference px on the counter: it grows with distance from the focus line, faster toward the lens. */
const counterBlur = (y: number): number => 0.8 + (y < FOCUS_Y ? 0.026 : 0.07) * Math.abs(y - FOCUS_Y);
const WALL_BLUR = counterBlur(seamAt(195)) + 1.5;
/** The counter's vanishing line, far above the frame: the camera looks down at it. */
const HORIZON = -560;

const TILE: Linear = [0.7, 0.71, 0.72];
const GROUT: Linear = [0.42, 0.42, 0.41];
const UNDERSIDE: Linear = [0.06, 0.056, 0.052];
const STONE: Linear = [0.2, 0.205, 0.215];
const TIN: Linear = [0.045, 0.045, 0.048];
const MUG: Linear = [0.62, 0.62, 0.6];

/** A soft rectangle, its edges as wide as the blur. */
const box = (x: number, y: number, left: number, right: number, top: number, bottom: number, blur: number): number =>
  soft(x, left, blur) * (1 - soft(x, right, blur)) * soft(y, top, blur) * (1 - soft(y, bottom, blur));

function wall(x: number, y: number): Linear {
  const u = x / 390;
  const rowH = 25;
  const tileW = 50;
  const row = Math.floor((y - CABINET) / rowH);
  const fy = (y - CABINET) / rowH - row;
  const fx = ((x + (row % 2) * tileW * 0.5) / tileW) % 1;
  const sigma = Math.hypot(1.2, WALL_BLUR * 0.55);
  const dy = Math.min(fy, 1 - fy) * rowH;
  const dx = Math.min(fx, 1 - fx) * tileW;
  // A defocused grout line spreads and fades: its peak drops as its width grows.
  const grout = Math.max(Math.exp(-((dy / sigma) ** 2)), Math.exp(-((dx / sigma) ** 2))) * Math.min(1, 3.2 / sigma);
  let color = mix(TILE, GROUT, grout);
  const light = (0.42 + 0.62 * (1 - u) ** 1.4) * (0.62 + 0.38 * smooth(CABINET, 130, y));
  color = times(color, light);
  color = mix(color, UNDERSIDE, 1 - soft(y, CABINET + 0.02 * (x - 195), WALL_BLUR));
  // A dark tin at the back right and a white mug at the back left, both well out of focus.
  const tin = box(x, y, 372, 430, 96, 262, WALL_BLUR);
  color = mix(color, times(TIN, 1 + 2.6 * Math.exp(-(((x - 384) / 6) ** 2))), tin);
  const mug = box(x, y, -30, 30, 172, 256, WALL_BLUR);
  return mix(color, times(MUG, 0.95 - 0.006 * (x + 30)), mug);
}

/** How much of the window the carton hides at a counter point: its swept right edge, penumbra widening with distance. */
function shadowAt(x: number, y: number): number {
  const direction: Point = [150, -62];
  const ex = FRONT_BR[0] - BACK_BR[0];
  const ey = FRONT_BR[1] - BACK_BR[1];
  const det = ex * direction[1] - ey * direction[0];
  const px = x - BACK_BR[0];
  const py = y - BACK_BR[1];
  const a = (px * direction[1] - py * direction[0]) / det;
  const b = (ex * py - ey * px) / det;
  const penumbra = (1.5 + 0.22 * Math.max(b, 0) * Math.hypot(...direction) + counterBlur(y) * 0.5) / Math.hypot(ex, ey);
  const across = soft(a, 0, penumbra) * (1 - soft(a, 1, penumbra));
  const along = soft(b, 0, 0.02) * (1 - soft(b, 1, 0.35));
  return across * along * (1 - 0.45 * clamp01(b));
}

/** Distance from a point to a segment, in px. */
function toSegment(x: number, y: number, from: Point, to: Point): number {
  const ex = to[0] - from[0];
  const ey = to[1] - from[1];
  const t = clamp01(((x - from[0]) * ex + (y - from[1]) * ey) / (ex * ex + ey * ey));
  return Math.hypot(x - from[0] - t * ex, y - from[1] - t * ey);
}

function counter(x: number, y: number): Linear {
  const u = x / 390;
  const depth = (y - seamAt(x)) / (844 - seamAt(x));
  const w = y - HORIZON;
  const blur = counterBlur(y);
  // Stone in plane coordinates: mottling and fine fleck, each fading once the blur outgrows it.
  const px = ((x - 195) / w) * 1000;
  const pz = 1.6e6 / w;
  const cellPx = w / 1000;
  const fade = (cell: number): number => Math.exp(-((blur / (cell * cellPx)) ** 2));
  const mottle = (valueNoise(px / 34, pz / 34, 21) - 0.5) * 0.16 * fade(34);
  const fleck = (valueNoise(px / 2.6, pz / 2.6, 22) - 0.5) * 0.42 * fade(2.6);
  let color = times(STONE, 1 + mottle + fleck);
  const light = 0.6 + 0.52 * (1 - u) ** 1.3 - 0.3 * depth;
  // The window's reflection on the polished top: a soft streak running toward the camera.
  const sheen = 0.2 * Math.exp(-(((x - 62) / 70) ** 2)) * (1 - smooth(0.05, 0.7, depth)) * smooth(-0.02, 0.06, depth);
  color = times(color, light + sheen);
  const shade = shadowAt(x, y);
  // Occlusion where the carton meets the stone, and light bounced off its pale panel.
  const front = toSegment(x, y, FRONT_BL, FRONT_BR);
  const base = Math.min(front, toSegment(x, y, BACK_BR, FRONT_BR));
  const contact = 0.62 * Math.exp(-base / 2.6) + 0.26 * Math.exp(-base / 20);
  color = times(color, (1 - 0.62 * shade) * (1 - contact));
  const bounce = 0.05 * Math.exp(-front / 24) * (1 - shade);
  return [color[0] + BOARD[0] * bounce, color[1] + BOARD[1] * bounce, color[2] + BOARD[2] * bounce];
}

/** Everything behind the carton at an image point. */
export function roomAt(x: number, y: number): Linear {
  const seam = seamAt(x);
  const t = soft(y, seam, counterBlur(seam) * 0.8);
  if (t <= 0) return wall(x, y);
  if (t >= 1) return counter(x, y);
  return mix(wall(x, y), counter(x, y), t);
}
