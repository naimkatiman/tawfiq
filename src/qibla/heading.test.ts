import { describe, expect, it } from 'vitest';
import { angularDifference } from './bearing';
import { headingFromOrientation } from './heading';

type Vec = readonly [number, number, number];
const rad = (d: number) => (d * Math.PI) / 180;

/** Independent reference: full device-to-earth rotation R = Rz(alpha) Rx(beta) Ry(gamma), earth axes east, north, up. */
function rotate(alpha: number, beta: number, gamma: number, v: Vec): Vec {
  const [a, b, g] = [rad(alpha), rad(beta), rad(gamma)];
  const ry: Vec = [v[0] * Math.cos(g) + v[2] * Math.sin(g), v[1], -v[0] * Math.sin(g) + v[2] * Math.cos(g)];
  const rx: Vec = [ry[0], ry[1] * Math.cos(b) - ry[2] * Math.sin(b), ry[1] * Math.sin(b) + ry[2] * Math.cos(b)];
  return [rx[0] * Math.cos(a) - rx[1] * Math.sin(a), rx[0] * Math.sin(a) + rx[1] * Math.cos(a), rx[2]];
}
const headingOf = (v: Vec) => ((Math.atan2(v[0], v[1]) * 180) / Math.PI + 360) % 360;

describe('headingFromOrientation', () => {
  it('reads the top of the screen when the phone lies flat', () => {
    expect(headingFromOrientation({ alpha: 0, beta: 0, gamma: 0 })).toEqual({
      heading: 0,
      reference: 'screen-top',
      posture: 'flat',
    });
    expect(headingFromOrientation({ alpha: 90, beta: 0, gamma: 0 }).heading).toBeCloseTo(270, 6);
    expect(headingFromOrientation({ alpha: 270, beta: 10, gamma: -5 }).reference).toBe('screen-top');
  });

  it('reads the rear camera direction when the phone is held up', () => {
    const upright = headingFromOrientation({ alpha: 0, beta: 90, gamma: 0 });
    expect(upright.reference).toBe('rear-camera');
    expect(upright.heading).toBeCloseTo(0, 6);
    expect(headingFromOrientation({ alpha: 90, beta: 90, gamma: 0 }).heading).toBeCloseTo(270, 6);
  });

  it('agrees with the rotation matrix across tilts', () => {
    for (const alpha of [0, 37, 141, 200, 333]) {
      for (const beta of [-20, 5, 30, 60, 85, 120]) {
        for (const gamma of [-40, 0, 25]) {
          const result = headingFromOrientation({ alpha, beta, gamma });
          const axis: Vec = result.reference === 'screen-top' ? [0, 1, 0] : [0, 0, -1];
          const expected = headingOf(rotate(alpha, beta, gamma, axis));
          expect(result.heading).not.toBeNull();
          expect(Math.abs(angularDifference(result.heading ?? 0, expected))).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('adds the screen rotation so landscape does not skew the reading', () => {
    const portrait = headingFromOrientation({ alpha: 100, beta: 0, gamma: 0 });
    const landscape = headingFromOrientation({ alpha: 100, beta: 0, gamma: 0, screenAngle: 90 });
    expect(angularDifference(landscape.heading ?? 0, portrait.heading ?? 0)).toBeCloseTo(90, 6);
  });

  it('prefers the iOS compass value when present', () => {
    const result = headingFromOrientation({ alpha: 10, beta: 0, gamma: 0, webkitCompassHeading: 123.4 });
    expect(result.heading).toBeCloseTo(123.4, 6);
  });

  it('never labels the iOS compass value as the rear camera direction', () => {
    // webkitCompassHeading always describes the top of the screen, whatever the tilt.
    const heldUp = headingFromOrientation({ alpha: 10, beta: 80, gamma: 0, webkitCompassHeading: 123.4 });
    expect(heldUp.reference).toBe('screen-top');
    expect(heldUp.posture).toBe('held-up');
  });

  it('reports the posture so callers can require the phone to lie flat', () => {
    expect(headingFromOrientation({ alpha: 0, beta: 5, gamma: 0 }).posture).toBe('flat');
    expect(headingFromOrientation({ alpha: 0, beta: 70, gamma: 0 }).posture).toBe('held-up');
    expect(headingFromOrientation({ alpha: null, beta: null, gamma: null }).posture).toBe('unknown');
  });

  it('returns a null heading when the sensor gives no angles', () => {
    expect(headingFromOrientation({ alpha: null, beta: null, gamma: null }).heading).toBeNull();
  });
});
