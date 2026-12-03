/**
 * Round 11, lead decision: the glaze change of a verdict (spec section 3.4). Four rounds of a
 * front travelling across the door were read as a wipe band, a scan line or a progress bar.
 * Now each fired part changes as a whole, on the physical event, along one path of colour.
 *
 * The path runs in Oklab, straight from the rest glaze to the fired colour (round 15). Its hue is
 * the verdict's from the first step, its chroma never falls and its lightness never rises above
 * the rest, so no frame passes through a pale tint, a low-chroma warm tone (beige, tan), or
 * toward black.
 */
import { GLAZE_EASE } from './look';

export type Rgb = readonly [number, number, number];

interface Lab {
  readonly L: number;
  readonly a: number;
  readonly b: number;
}

const unit = (v: number): number => Math.min(1, Math.max(0, v));

function toLab([r, g, b]: Rgb): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Linear RGB of an Oklab colour, unclamped, so a caller can tell whether it is in gamut. */
function fromLab({ L, a, b }: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: Rgb): boolean => rgb.every((v) => v >= -1e-6 && v <= 1 + 1e-6);
const clampRgb = (rgb: Rgb): Rgb => [unit(rgb[0]), unit(rgb[1]), unit(rgb[2])];

/**
 * Round 7: a linear colour with its chroma scaled in Oklab, its lightness and hue kept: at 0 a
 * grey of the colour's own lightness. Scaled in linear RGB toward a grey of the same luminance
 * the stop hue swung toward pink on the way; in Oklab every step is the same orange, less of it.
 * Round 14: `turn` turns the hue by that many radians, toward red when negative (look.ts
 * `SEALED_GLAZE.turn`).
 */
export function withChroma(rgb: Rgb, chroma: number, turn = 0): Rgb {
  const c = unit(chroma);
  const lab = toLab(rgb);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return clampRgb(fromLab({ L: lab.L, a: (lab.a * cos - lab.b * sin) * c, b: (lab.a * sin + lab.b * cos) * c }));
}

/** Oklab chroma of a linear colour. */
export function chromaOf(rgb: Rgb): number {
  const { a, b } = toLab(rgb);
  return Math.hypot(a, b);
}

/** Oklab lightness of a linear colour. */
export function lightnessOf(rgb: Rgb): number {
  return toLab(rgb).L;
}

/** The most chroma a hue (a unit direction in a, b) holds at lightness L inside sRGB. */
function gamutChroma(L: number, dirA: number, dirB: number, wanted: number): number {
  if (inGamut(fromLab({ L, a: dirA * wanted, b: dirB * wanted }))) return wanted;
  let low = 0;
  let high = wanted;
  for (let i = 0; i < 24; i += 1) {
    const mid = (low + high) / 2;
    if (inGamut(fromLab({ L, a: dirA * mid, b: dirB * mid }))) low = mid;
    else high = mid;
  }
  return low;
}

/**
 * Round 15, lead decision: the one curve of every glaze change (look.ts `GLAZE_EASE`), fast at
 * first and slow to settle, struck by the event and then settling onto the fired colour.
 */
export const glazeEase = (t: number): number => 1 - (1 - unit(t)) ** GLAZE_EASE;

/**
 * The colour of a fired part `t` of the way through its change, 0 at rest and 1 fired, in
 * linear RGB. `rest` is the part's unfired albedo, `fired` its fired one.
 *
 * Round 15, lead decision: one rule for stop, proceed and ask (r14 strips: a washed grey-green
 * proceed mid-frame, a stop that popped from a light amber). Lightness and chroma move together
 * along the same ease (`glazeEase`), in the verdict hue from the first step: the colour runs on a
 * straight line in Oklab from the rest glaze to the fired colour, so a step `k` of the way has `k`
 * of the fired chroma at `k` of the fall of lightness. No step is paler or greyer than the one
 * before it, none leans toward another hue, and a third of the way through the run the glaze is
 * already about 70% of the way there: a vivid mid tone of the verdict, never a washed one. The
 * rest glaze's own faint cast leaves along the same line. Chroma is held inside sRGB at each
 * lightness.
 */
export function glazeAt(rest: Rgb, fired: Rgb, t: number): Rgb {
  const u = unit(t);
  if (u <= 0) return rest;
  if (u >= 1) return fired;
  const from = toLab(rest);
  const to = toLab(fired);
  const k = glazeEase(u);
  const L = from.L + (to.L - from.L) * k;
  const firedChroma = Math.hypot(to.a, to.b);
  const cast = { a: from.a * (1 - k), b: from.b * (1 - k) };
  if (firedChroma < 1e-6) return clampRgb(fromLab({ L, ...cast }));
  const dirA = to.a / firedChroma;
  const dirB = to.b / firedChroma;
  const C = gamutChroma(L, dirA, dirB, firedChroma * k);
  return clampRgb(fromLab({ L, a: cast.a + dirA * C, b: cast.b + dirB * C }));
}

/** How far the fired finish (roughness, clearcoat, the fired fall of value) has come at `t`: the same ease. */
export function finishAt(t: number): number {
  return glazeEase(t);
}
