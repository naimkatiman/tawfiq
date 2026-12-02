/**
 * The glaze change of round 11 (glaze.ts): every step a 160 ms change shows at 120 frames a
 * second, for every fired part and hue, stays on a high-chroma path. Never a low-chroma warm
 * tone (beige, tan) past the first frames, never toward black, the hue held, chroma never lost.
 */
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import type { FireHue } from '../contract';
import { chromaOf, glazeAt, lightnessOf, type Rgb } from './glaze';
import { FIRE_TONE, HUE_HEX, PALETTE } from './look';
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

describe('the glaze change', () => {
  const steps = Math.round((RUNS.fire.stop / 1000) * 120);

  it('runs about 160 ms on every verdict, timed to its physical event', () => {
    expect(RUNS.fire).toEqual({ proceed: 160, stop: 160, ask: 160 });
  });

  it.each(PARTS)('%s on %s: from the rest albedo to the exact fired colour, on a high-chroma path', (_part, hue, restHex, tone) => {
    const rest = linear(restHex);
    const fired = firedColorOf(hue, tone, 1);
    expect(glazeAt(rest, fired, 0)).toEqual(rest);
    expect(glazeAt(rest, fired, 1)).toEqual(fired);
    const firedL = lightnessOf(fired);
    const firedC = chromaOf(fired);
    const restL = lightnessOf(rest);
    let chroma = 0;
    for (let i = 1; i < steps; i += 1) {
      const color = glazeAt(rest, fired, i / steps);
      const C = chromaOf(color);
      const L = lightnessOf(color);
      // Chroma only ever grows: no frame passes back through a greyer tone.
      expect(C).toBeGreaterThanOrEqual(chroma - 0.002);
      chroma = C;
      // Never toward black: no frame is darker than the darker of the rest and fired glazes.
      expect(L).toBeGreaterThanOrEqual(Math.min(restL, firedL) - 0.005);
      // From the second step on, the hue is the verdict's and the chroma is a tint's, never a beige's.
      if (i >= 2) {
        expect(C).toBeGreaterThan(Math.min(0.06, firedC * 0.45));
        const turn = Math.abs(Math.atan2(Math.sin(hueOf(color) - hueOf(fired)), Math.cos(hueOf(color) - hueOf(fired))));
        expect(turn).toBeLessThan(0.2);
      }
    }
  });

  // Round 12: no pale tint on the way. Lightness only falls, from the rest value toward the fired
  // one, and by the third step the part already carries most of the fired chroma.
  it('goes straight from rest toward the fired colour: never lighter than rest, never a pale mid-frame', () => {
    for (const hue of ['proceed', 'stop', 'ask'] as const) {
      const rest = linear(PALETTE.glaze);
      const fired = firedColorOf(hue, hue === 'ask' ? FIRE_TONE.askToken : 1, 1);
      const restL = lightnessOf(rest);
      let lightness = restL;
      for (let i = 1; i < steps; i += 1) {
        const L = lightnessOf(glazeAt(rest, fired, i / steps));
        expect(L).toBeLessThanOrEqual(lightness + 1e-9);
        lightness = L;
      }
      const third = glazeAt(rest, fired, 3 / steps);
      expect(chromaOf(third)).toBeGreaterThan(0.75 * chromaOf(fired));
      // The fall of lightness is under way with the chroma, so the third step is no pastel.
      expect(lightnessOf(third)).toBeLessThan(restL - 0.4 * (restL - lightnessOf(fired)));
      expect(HUE_HEX[hue]).toBeGreaterThan(0);
    }
  });
});
