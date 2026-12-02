/**
 * The glaze change (glaze.ts): every step a 240 ms change shows at 120 frames a second, for every
 * fired part and hue, measured in Oklab. Round 13: the glaze deepens into the verdict. Each step is
 * darker than the one before and more saturated, in the verdict hue; no step is a low-chroma warm
 * tone (beige, tan), a pastel, a grey or white on the way.
 */
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import type { FireHue } from '../contract';
import { chromaOf, glazeAt, lightnessOf, type Rgb } from './glaze';
import { FIRE_TONE, GLAZE_CHANGE, PALETTE } from './look';
import { RUNS } from './motion';
import { firedColorOf } from './materials';

const linear = (hex: number): Rgb => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

/** Each fired part, its rest albedo and its tone for each hue (materials.ts FIRED_PARTS). */
const PARTS: readonly (readonly [string, FireHue, number, number])[] = [
  ['frame', 'proceed', PALETTE.glaze, FIRE_TONE.door],
  ['frame', 'stop', PALETTE.glaze, FIRE_TONE.door],
  ['stars', 'proceed', PALETTE.star, FIRE_TONE.stars],
  ['stars', 'stop', PALETTE.star, FIRE_TONE.stars],
  ['bolts', 'proceed', PALETTE.glaze, FIRE_TONE.bolts],
  ['bolts', 'stop', PALETTE.glaze, FIRE_TONE.stopBolts],
  ['token', 'stop', PALETTE.glaze, FIRE_TONE.token],
  ['token', 'ask', PALETTE.glaze, FIRE_TONE.askToken],
];

const hueOf = (rgb: Rgb): number => {
  const c = new Color(...rgb);
  const l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b);
  const m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b);
  const s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s);
};

const turnOf = (a: Rgb, b: Rgb): number => Math.abs(Math.atan2(Math.sin(hueOf(a) - hueOf(b)), Math.cos(hueOf(a) - hueOf(b))));

describe('the glaze change', () => {
  const steps = Math.round((RUNS.fire.stop / 1000) * 120);

  it('runs about 240 ms on every verdict, timed to its physical event', () => {
    expect(RUNS.fire).toEqual({ proceed: 240, stop: 240, ask: 240 });
  });

  it.each(PARTS)('%s on %s: from the rest albedo to the exact fired colour, each step deeper and more saturated', (_part, hue, restHex, tone) => {
    const rest = linear(restHex);
    const fired = firedColorOf(hue, tone, 1);
    const path = GLAZE_CHANGE[hue];
    expect(glazeAt(rest, fired, 0, path)).toEqual(rest);
    expect(glazeAt(rest, fired, 1, path)).toEqual(fired);
    const firedL = lightnessOf(fired);
    const firedC = chromaOf(fired);
    let [lightness, chroma] = [lightnessOf(rest), chromaOf(rest)];
    for (let i = 1; i < steps; i += 1) {
      const color = glazeAt(rest, fired, i / steps, path);
      const C = chromaOf(color);
      const L = lightnessOf(color);
      // No frame paler or greyer than the frame before it.
      expect(L).toBeLessThanOrEqual(lightness + 1e-9);
      expect(C).toBeGreaterThanOrEqual(chroma - 1e-4);
      // Never past the fired value toward black.
      expect(L).toBeGreaterThanOrEqual(firedL - 0.005);
      [lightness, chroma] = [L, C];
      // The hue is the verdict's from the first step, or leans from it by no more than the stated lead.
      expect(turnOf(color, fired)).toBeLessThan(path.hueLead + 0.06);
      // Chroma leads the fall of lightness: never a tint duller than the share of the way it has come.
      const done = (lightnessOf(rest) - L) / (lightnessOf(rest) - firedL);
      expect(C).toBeGreaterThanOrEqual(firedC * done - 1e-6);
    }
  });

  // Round 13, lead decision: the round 11 pale peach and the round 12 one-frame cut both lost.
  it('shows the change in progress at strip frames 50 ms apart, and no mid-frame is beige, tan, a pastel pink or white', () => {
    for (const hue of ['proceed', 'stop', 'ask'] as const) {
      const rest = linear(PALETTE.glaze);
      const fired = firedColorOf(hue, hue === 'ask' ? FIRE_TONE.askToken : 1, 1);
      const [restL, firedL] = [lightnessOf(rest), lightnessOf(fired)];
      for (let i = 1; i < steps; i += 1) {
        const color = glazeAt(rest, fired, i / steps, GLAZE_CHANGE[hue]);
        const [L, C] = [lightnessOf(color), chromaOf(color)];
        // Beige or tan on a stop, a washed mint on a proceed: a low chroma under the rest lightness.
        // Never once the glaze has left the rest value. The ask goes from grey to a pale blue.
        if (L < 0.85) expect(C).toBeGreaterThanOrEqual(hue === 'ask' ? 0.045 : 0.06);
        // Never toward white: no step lighter than the rest glaze.
        expect(L).toBeLessThanOrEqual(restL + 1e-9);
      }
      // Frames 50 and 100 ms in are each part way: past a fifth and short of nine tenths of the fall.
      for (const ms of [50, 100]) {
        const done = (restL - lightnessOf(glazeAt(rest, fired, ms / RUNS.fire[hue], GLAZE_CHANGE[hue]))) / (restL - firedL);
        expect(done).toBeGreaterThan(0.2);
        expect(done).toBeLessThan(0.9);
      }
    }
  });
});
