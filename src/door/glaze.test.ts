/**
 * The glaze change (glaze.ts): every step a change shows at 120 frames a second, for every fired
 * part and hue, measured in Oklab. Round 13: the glaze deepens into the verdict. Each step is darker
 * than the one before and more saturated, in the verdict hue; no step is a low-chroma warm tone
 * (beige, tan), a pastel or white on the way. Round 19: one rule for every verdict, chroma leading and
 * lightness following linearly, every step inside sRGB.
 */
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import type { FireHue } from '../contract';
import { chromaOf, glazeAt, leadAt, lightnessOf, type Rgb } from './glaze';
import { FIRE_TONE, GLAZE_CHANGE, GLAZE_LEAD, PALETTE } from './look';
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

  // Round 18, lead decision: the colour lands with the physical event: the stop's over the bars' drop to the lock
  // (85 ms), the proceed's from the leaves passing 45 degrees to their overshoot peak (110). Round 19: one rule for
  // all three (look.ts `GLAZE_LEAD`). Round 20, lead decision: the ask's over the lift (70), so it drops in one colour.
  it('runs 110 ms on a proceed, 85 on a stop and 70 on an ask, on one rule', () => {
    expect(RUNS.fire).toEqual({ proceed: 110, stop: 85, ask: 70 });
    for (const hue of ['proceed', 'stop', 'ask'] as const) expect(GLAZE_CHANGE[hue].lead).toBe(GLAZE_LEAD.knots);
  });

  it('leads the chroma on a monotone curve through its knots, never past one and never falling', () => {
    for (const [u, share] of GLAZE_LEAD.knots) expect(leadAt(u, GLAZE_LEAD.knots)).toBeCloseTo(share, 12);
    let previous = 0;
    for (let i = 0; i <= 1000; i += 1) {
      const share = leadAt(i / 1000, GLAZE_LEAD.knots);
      expect(share).toBeGreaterThanOrEqual(previous - 1e-12);
      expect(share).toBeLessThanOrEqual(1 + 1e-12);
      previous = share;
    }
  });

  it.each(PARTS)('%s on %s: lightness straight from rest to fired, chroma leading and never falling, inside sRGB', (_part, hue, restHex, tone) => {
    const rest = linear(restHex);
    const fired = firedColorOf(hue, tone, 1);
    const path = GLAZE_CHANGE[hue];
    expect(glazeAt(rest, fired, 0, path)).toEqual(rest);
    expect(glazeAt(rest, fired, 1, path)).toEqual(fired);
    const [restL, firedL, firedC] = [lightnessOf(rest), lightnessOf(fired), chromaOf(fired)];
    let chroma = chromaOf(rest);
    const steps = stepsOf(hue);
    for (let i = 1; i < steps; i += 1) {
      const u = i / steps;
      const color = glazeAt(rest, fired, u, path);
      const [L, C] = [lightnessOf(color), chromaOf(color)];
      // Lightness follows linearly: never paler than the rest, never past the fired value.
      expect(L).toBeCloseTo(restL + (firedL - restL) * u, 3);
      // Every channel inside sRGB.
      for (const channel of color) {
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(1);
      }
      // Chroma never falls, but for the rest glaze's own faint cast leaving (Oklab C under 0.01).
      expect(C).toBeGreaterThanOrEqual(chroma - chromaOf(rest) - 1e-6);
      chroma = Math.max(chroma, C);
      // The hue is the verdict's, or leans from it by no more than the stated lead and the leaving cast.
      if (C >= 0.05) expect(turnOf(color, fired)).toBeLessThan(path.hueLead + 0.06 + Math.asin(Math.min(1, chromaOf(rest) / C)));
      // Chroma leads: never a tint duller than the share of the way the lightness has come.
      expect(C).toBeGreaterThanOrEqual(firedC * u - 1e-6);
    }
  });

  // Round 13: the round 11 pale peach and the round 12 one-frame cut both lost. Round 19: 0.85 of the chroma a third
  // of the way in, read as a one-frame pop (r19 strips). Round 20, lead decision: meet in the middle. On the strip
  // frames inside the run, about 0.6 of the fired chroma on the first (two fifths in), about 0.85 on the second
  // (seven tenths in), whole at the event; never pale: once the lightness has come a quarter of its way, at least
  // half the fired chroma.
  it('holds about 0.6 of the fired chroma two fifths in and 0.85 at seven tenths, and is never pale', () => {
    for (const hue of ['proceed', 'stop', 'ask'] as const) {
      const rest = linear(PALETTE.glaze);
      const fired = firedColorOf(hue, hue === 'ask' ? FIRE_TONE.askToken : 1, 1);
      const [restL, firedL, firedC] = [lightnessOf(rest), lightnessOf(fired), chromaOf(fired)];
      const shareAt = (u: number): number => chromaOf(glazeAt(rest, fired, u, GLAZE_CHANGE[hue])) / firedC;
      expect(shareAt(0.4)).toBeGreaterThanOrEqual(0.55);
      expect(shareAt(0.4)).toBeLessThanOrEqual(0.65);
      expect(shareAt(0.7)).toBeGreaterThanOrEqual(0.8);
      expect(shareAt(0.7)).toBeLessThanOrEqual(0.9);
      for (let u = 0.01; u < 1; u += 0.01) {
        const color = glazeAt(rest, fired, u, GLAZE_CHANGE[hue]);
        const moved = (restL - lightnessOf(color)) / (restL - firedL);
        if (moved > GLAZE_LEAD.pale.moved) expect(chromaOf(color)).toBeGreaterThanOrEqual(GLAZE_LEAD.pale.chroma * firedC - 1e-6);
        expect(lightnessOf(color)).toBeLessThan(restL);
        expect(lightnessOf(color)).toBeGreaterThan(firedL);
      }
    }
  });
});
