/**
 * Round 11, lead decision: the glaze change of a verdict (spec section 3.4). Four rounds of a
 * front travelling across the door were read as a wipe band, a scan line or a progress bar.
 * Now each fired part changes as a whole, on the physical event, along one path of colour.
 *
 * The path runs in Oklab, straight from the rest glaze toward the fired colour (round 12). Its
 * hue is the verdict's from the first step, its chroma never falls and its lightness never rises
 * above the rest, so no frame passes through a pale tint, a low-chroma warm tone (beige, tan)
 * after the first step, or toward black.
 */
import { GLAZE_PATH, type GlazePath } from './look';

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
 * Round 20: the share of the fired chroma `u` of the way through the run, on a monotone cubic through
 * the path's knots (Fritsch and Carlson): it passes through every knot, never overshoots one and never falls.
 */
export function leadAt(u: number, knots: GlazePath['lead']): number {
  const t = unit(u);
  const n = knots.length;
  if (n < 2) return t;
  const xs = knots.map(([x]) => x);
  const ys = knots.map(([, y]) => y);
  const slopes = xs.slice(1).map((x, i) => ((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / Math.max(x - (xs[i] ?? 0), 1e-9));
  const widths = xs.slice(1).map((x, i) => Math.max(x - (xs[i] ?? 0), 1e-9));
  const tangents = xs.map((_, i) => {
    if (i === 0) return slopes[0] ?? 0;
    if (i === n - 1) return slopes[n - 2] ?? 0;
    const [left, right] = [slopes[i - 1] ?? 0, slopes[i] ?? 0];
    if (left * right <= 0) return 0;
    // The weighted harmonic mean of the two slopes: monotone for knots at any spacing.
    const [before, after] = [widths[i - 1] ?? 1, widths[i] ?? 1];
    const [w1, w2] = [2 * after + before, after + 2 * before];
    return (w1 + w2) / (w1 / left + w2 / right);
  });
  let k = 0;
  while (k < n - 2 && t > (xs[k + 1] ?? 1)) k += 1;
  const [x0, x1, y0, y1] = [xs[k] ?? 0, xs[k + 1] ?? 1, ys[k] ?? 0, ys[k + 1] ?? 1];
  const h = Math.max(x1 - x0, 1e-9);
  const s = (t - x0) / h;
  const [m0, m1] = [(tangents[k] ?? 0) * h, (tangents[k + 1] ?? 0) * h];
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * m1;
}

/**
 * The colour of a fired part `t` of the way through its change, 0 at rest and 1 fired, in
 * linear RGB. `rest` is the part's unfired albedo, `fired` its fired one.
 *
 * Round 12, lead decision: straight from rest toward the fired colour, with no light tint
 * between (r11 strip food-stop: "the door goes pale before it goes orange"). Round 13: the glaze
 * deepening, chroma leading the fall of value, over a run the strip can see.
 *
 * Round 19, lead decision: one rule for every verdict (r18 strips: "pale peach", "pale washed
 * mint" on the mid-frame). Chroma leads and lightness follows linearly: the lightness runs straight
 * from the rest value to the fired one over the run, and the chroma, in the verdict hue, comes in
 * ahead of it. Round 20, lead decision: on the knots of `GLAZE_LEAD` (`leadAt`), about 0.6 of the
 * fired chroma on the first strip frame inside the run and about 0.85 on the second, so the change
 * reads over the frames and is no one-frame pop; never pale. Each step is held inside sRGB
 * at its lightness. `hueLead`, in radians, turns the light end of the path toward yellow and comes
 * back to the verdict hue as the lightness falls: a light vermilion is a salmon, a light amber is a
 * glaze going orange.
 */
export function glazeAt(rest: Rgb, fired: Rgb, t: number, path: GlazePath = GLAZE_PATH): Rgb {
  const u = unit(t);
  if (u <= 0) return rest;
  if (u >= 1) return fired;
  const from = toLab(rest);
  const to = toLab(fired);
  const { lead, hueLead } = path;
  const L = from.L + (to.L - from.L) * u;
  const kc = Math.min(1, Math.max(0, leadAt(u, lead)));
  const firedChroma = Math.hypot(to.a, to.b);
  if (firedChroma < 1e-6) return clampRgb(fromLab({ L, a: from.a * (1 - kc), b: from.b * (1 - kc) }));
  const turn = Math.atan2(to.b, to.a) + hueLead * (1 - u);
  const dirA = Math.cos(turn);
  const dirB = Math.sin(turn);
  const C = gamutChroma(L, dirA, dirB, firedChroma * kc);
  // The rest glaze's own faint cast goes as the verdict hue comes in.
  const cast = 1 - kc;
  return clampRgb(fromLab({ L, a: from.a * cast + dirA * C, b: from.b * cast + dirB * C }));
}

/** Round 19: the fired finish (roughness, clearcoat, the fired fall of value) follows the lightness, linearly. */
export function finishAt(t: number): number {
  return unit(t);
}
