/**
 * The roundel under a thumb (spec section 3.4): it travels 0.03 onto its socket in 50 ms and
 * stops dead, and comes back on the 0.20 s spring when released. This is the immediate
 * response of the 3D control, before the app state has changed.
 */
import { describe, expect, it } from 'vitest';
import { CHECKS } from '../contract';
import { advancePress, pressDown, pressForPose, pressStart, pressUp, pressedNow, roundelsLive, type HeldPress, type Press } from './press';
import { CLOCK_AT_START, runClock } from './spring';

const run = (press: Press, steps: number): Press => {
  let current = press;
  for (let i = 0; i < steps; i += 1) current = advancePress(current, 1);
  return current;
};

describe('press', () => {
  it('starts with no roundel pressed and nothing to draw', () => {
    expect(pressedNow(null)).toBeNull();
  });

  it('travels 0.03 in 50 ms, six steps, and stops dead on the socket', () => {
    const down = pressDown(null, 'food');
    expect(pressedNow(down)).toEqual({ check: 'food', travel: 0 });
    expect(pressedNow(run(down, 3))?.travel).toBeCloseTo(-0.015, 9);
    const seated = run(down, 6);
    expect(pressedNow(seated)).toEqual({ check: 'food', travel: -0.03 });
    expect(seated.settled).toBe(true);
    expect(pressedNow(run(seated, 30))?.travel).toBe(-0.03);
  });

  it('returns on release without ever rising past its rest, then lets go of the roundel', () => {
    const released = pressUp(run(pressDown(null, 'qibla'), 6));
    expect(released.settled).toBe(false);
    let current = released;
    for (let i = 0; i < 120 && !current.settled; i += 1) {
      current = advancePress(current, 1);
      const travel = pressedNow(current)?.travel ?? 0;
      expect(travel).toBeLessThanOrEqual(0);
      expect(travel).toBeGreaterThanOrEqual(-0.03);
    }
    expect(current.settled).toBe(true);
    expect(pressedNow(current)).toBeNull();
    // Within 2 percent by about 204 ms on the 0.22 s spring, so sooner on this 0.20 s one.
    expect(Math.abs(pressedNow(run(released, 26))?.travel ?? 0)).toBeLessThan(0.03 * 0.02);
  });

  it('can be released half way down and carries on from where it was', () => {
    const half = run(pressDown(null, 'prayer'), 3);
    const released = pressUp(half);
    expect(pressedNow(released)?.travel).toBeCloseTo(-0.015, 9);
    expect(pressedNow(advancePress(released, 1))?.travel).toBeGreaterThan(-0.015);
  });

  it('moves to another roundel when a second one is pressed', () => {
    const second = pressDown(run(pressDown(null, 'food'), 6), 'prayer');
    expect(pressedNow(second)).toEqual({ check: 'prayer', travel: 0 });
  });

  it('is caught where it is when the same roundel is pressed again on its way back up', () => {
    const rising = run(pressUp(run(pressDown(null, 'food'), 6)), 8);
    const caught = pressedNow(rising)?.travel ?? 0;
    expect(caught).toBeLessThan(-0.003);
    expect(caught).toBeGreaterThan(-0.027);
    const again = pressDown(rising, 'food');
    // It starts down from there, not from its rest, and is on its socket in the same 50 ms.
    expect(pressedNow(again)?.travel).toBe(caught);
    expect(pressedNow(run(again, 3))?.travel).toBeCloseTo((caught - 0.03) / 2, 9);
    expect(pressedNow(run(again, 6))).toEqual({ check: 'food', travel: -0.03 });
  });

  it('is drawn between its steps by the share of a step the frame stands past the last one', () => {
    const down = run(pressDown(null, 'food'), 2);
    expect(pressedNow(down, 0.5)?.travel).toBeCloseTo(-0.0125, 9);
    // A seated roundel has no next step to be drawn toward.
    expect(pressedNow(run(down, 4), 0.5)?.travel).toBe(-0.03);
  });

  it('ignores a release when nothing is pressed, and takes no step on a count that is not positive', () => {
    const down = pressDown(null, 'food');
    expect(advancePress(down, 0)).toBe(down);
    expect(advancePress(down, Number.NaN)).toBe(down);
    const released = pressUp(pressUp(run(down, 6)));
    expect(released.held).toBe(false);
  });

  it('leaves the press it was given untouched', () => {
    const down = Object.freeze(pressDown(null, 'food'));
    advancePress(down, 3);
    expect(pressedNow(down)).toEqual({ check: 'food', travel: 0 });
  });
});

describe('the roundels as buttons', () => {
  it('are buttons on a door that belongs to no check, and its marks on a door that does', () => {
    expect(roundelsLive(null)).toBe(true);
    for (const check of CHECKS) expect(roundelsLive(check), check).toBe(false);
  });
});

describe('a pointer that goes down on a roundel', () => {
  const atHome = { mode: null, primary: true } as const;

  it('seats it at Home, on a clock that starts with the press', () => {
    const begun = pressStart(null, 'food', atHome);
    expect(begun?.press.held).toBe(true);
    expect(begun?.press.check).toBe('food');
    expect(begun?.clock).toBe(CLOCK_AT_START);
  });

  it('seats nothing on a door that belongs to a check: the same press comes back, and none where there was none', () => {
    const seated: HeldPress = { press: run(pressDown(null, 'food'), 6), clock: CLOCK_AT_START };
    for (const check of CHECKS) {
      expect(pressStart(null, 'prayer', { mode: check, primary: true }), check).toBeNull();
      expect(pressStart(seated, 'prayer', { mode: check, primary: true }), check).toBe(seated);
    }
  });

  it('seats nothing for a second finger, whose release opens nothing', () => {
    expect(pressStart(null, 'qibla', { mode: null, primary: false })).toBeNull();
    const rising: HeldPress = { press: run(pressUp(run(pressDown(null, 'qibla'), 6)), 8), clock: CLOCK_AT_START };
    expect(pressStart(rising, 'qibla', { mode: null, primary: false })).toBe(rising);
  });

  it('keeps the clock of a roundel caught on its way back up, and starts a new one for a roundel that lay still', () => {
    const clock = runClock(runClock(CLOCK_AT_START, 100).clock, 111).clock;
    const rising: HeldPress = { press: run(pressUp(run(pressDown(null, 'food'), 6)), 8), clock };
    const again = pressStart(rising, 'food', atHome);
    expect(again?.clock).toBe(clock);
    expect(pressedNow(again?.press ?? null)?.travel).toBe(pressedNow(rising.press)?.travel);
    const seated: HeldPress = { press: run(pressDown(null, 'food'), 6), clock };
    expect(seated.press.settled).toBe(true);
    expect(pressStart(seated, 'food', atHome)?.clock).toBe(CLOCK_AT_START);
  });

  it('drops a running release spring when a dissolve or sealed pose arrives (L13)', () => {
    const rising: HeldPress = { press: pressUp(run(pressDown(null, 'prayer'), 6)), clock: CLOCK_AT_START };
    expect(pressForPose(rising, false)).toBe(rising);
    expect(pressForPose(rising, true)).toBeNull();
    expect(pressForPose(null, true)).toBeNull();
  });
});
