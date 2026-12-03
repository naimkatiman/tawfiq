/**
 * The glaze change (glaze.ts): every step a change shows at 120 frames a second, for every fired
 * part and hue, measured in Oklab. Round 15: one rule for every verdict. Lightness and chroma ride
 * one ease-out curve in the verdict hue: each step is darker and more saturated than the one before,
 * none is a pastel, a beige or white on the way, and a quarter of the way in the glaze is over 60%
 * of the way there.
 */
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import type { FireHue } from '../contract';
import { chromaOf, glazeAt, glazeEase, lightnessOf, type Rgb } from './glaze';
import { FIRE_TONE, GLAZE_EASE, PALETTE } from './look';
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
  const stepsOf = (hue: FireHue): number => Math.round((RUNS.fire[hue] / 1000) * 120);

  // Round 15: the stop runs through the bars' drop; the proceed and the ask over 240 ms; one curve for all.
  it('runs 240 ms on a proceed, 180 on a stop and 240 on an ask, on one ease-out curve', () => {
    expect(RUNS.fire).toEqual({ proceed: 240, stop: 180, ask: 240 });
    expect(GLAZE_EASE).toBe(3);
    expect(glazeEase(0.25)).toBeCloseTo(0.578, 3);
    expect(glazeEase(1 / 3)).toBeCloseTo(0.704, 3);
  });

  it.each(PARTS)('%s on %s: from the rest albedo to the exact fired colour, each step deeper and more saturated, in the verdict hue', (_part, hue, restHex, tone) => {
    const rest = linear(restHex);
    const fired = firedColorOf(hue, tone, 1);
    expect(glazeAt(rest, fired, 0)).toEqual(rest);
    expect(glazeAt(rest, fired, 1)).toEqual(fired);
    const [restL, firedL, firedC] = [lightnessOf(rest), lightnessOf(fired), chromaOf(fired)];
    let [lightness, chroma] = [restL, chromaOf(rest)];
    const steps = stepsOf(hue);
    for (let i = 1; i < steps; i += 1) {
      const color = glazeAt(rest, fired, i / steps);
      const [L, C] = [lightnessOf(color), chromaOf(color)];
      // No frame paler or greyer than the frame before it.
      expect(L).toBeLessThanOrEqual(lightness + 1e-9);
      expect(C).toBeGreaterThanOrEqual(chroma - 1e-4);
      // Never past the fired value toward black.
      expect(L).toBeGreaterThanOrEqual(firedL - 0.005);
      [lightness, chroma] = [L, C];
      // Lightness and chroma ride the same curve: a step k of the way has k of the fired chroma.
      const k = glazeEase(i / steps);
      expect((restL - L) / (restL - firedL)).toBeCloseTo(k, 2);
      expect(C).toBeGreaterThanOrEqual(firedC * k - 0.01);
      // The verdict hue, but for the rest glaze's own faint cast as it leaves (Oklab C under 0.012).
      if (C >= 0.03) expect(turnOf(color, fired)).toBeLessThan(Math.asin(Math.min(1, chromaOf(rest) / C)) + 0.03);
    }
  });

  // Round 15, lead decision: from a quarter of the run on, every frame is a vivid mid tone of the verdict.
  it('is past 60% of the fired chroma from 28% of its run, and no mid-frame is lighter than the rest glaze', () => {
    for (const hue of ['proceed', 'stop', 'ask'] as const) {
      const rest = linear(PALETTE.glaze);
      const fired = firedColorOf(hue, hue === 'ask' ? FIRE_TONE.askToken : 1, 1);
      const firedC = chromaOf(fired);
      expect(chromaOf(glazeAt(rest, fired, 0.28)) / firedC).toBeGreaterThan(0.6);
      for (let i = 1; i < stepsOf(hue); i += 1) expect(lightnessOf(glazeAt(rest, fired, i / stepsOf(hue)))).toBeLessThanOrEqual(lightnessOf(rest) + 1e-9);
    }
  });
});
