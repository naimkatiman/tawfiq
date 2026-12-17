/**
 * The one integrator of the door (spec section 3.4). Expected values come from the spec and
 * from the closed-form solution of a damped spring, never from the code under test:
 * the k and c columns are the table of `cook/research/3d-interaction.md` section 7, and the
 * settle times are the two the spec states as computed (204 ms and 353 ms).
 */
import { describe, expect, it } from 'vitest';
import {
  CLOCK_AT_START,
  FIRST_FRAME_S,
  MAX_FRAME_S,
  SPRING_STEP_S,
  STEPS_PER_SECOND,
  runClock,
  springConstants,
  startFrameClock,
  stepShare,
  stepSpring,
  stepsAt,
  takeSteps,
  type SpringState,
} from './spring';

const TWO_PERCENT = 0.02;

/** Runs a spring from 0 toward 1 and returns the position after every step. */
function run(response: number, zeta: number, seconds: number): readonly number[] {
  const steps = Math.round(seconds * STEPS_PER_SECOND);
  const trace: number[] = [];
  let state: SpringState = { x: 0, v: 0 };
  for (let i = 0; i < steps; i += 1) {
    state = stepSpring(state, 1, response, zeta, SPRING_STEP_S);
    trace.push(state.x);
  }
  return trace;
}

/** Milliseconds until the trace stays within the band around 1 for good. */
function settleMs(trace: readonly number[], band: number): number {
  let last = -1;
  trace.forEach((x, i) => {
    if (Math.abs(x - 1) > band) last = i;
  });
  return ((last + 2) * 1000) / STEPS_PER_SECOND;
}

describe('springConstants', () => {
  it.each([
    [0.12, 1.0, 2742, 104.7],
    [0.2, 1.0, 987, 62.8],
    [0.38, 1.0, 273, 33.1],
    [0.45, 0.8, 195, 22.3],
    [0.22, 1.0, 816, 57.1],
    [0.6, 0.7, 110, 14.7],
  ])('gives the research table row for response %s and damping %s', (response, zeta, k, c) => {
    const constants = springConstants(response, zeta);
    expect(Math.abs(constants.k - k)).toBeLessThan(1);
    expect(Math.abs(constants.c - c)).toBeLessThan(0.06);
  });

  it.each([
    [0, 1],
    [-0.2, 1],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
    [0.3, -0.1],
    [0.3, Number.NaN],
  ])('refuses response %s with damping %s', (response, zeta) => {
    expect(() => springConstants(response, zeta)).toThrow(RangeError);
  });
});

describe('stepSpring', () => {
  it('steps at one hundred and twentieth of a second', () => {
    expect(SPRING_STEP_S).toBe(1 / 120);
    expect(STEPS_PER_SECOND).toBe(120);
    expect(MAX_FRAME_S).toBe(1 / 30);
  });

  it.each([0.22, 0.38, 0.45])('stays within one step of the closed form of a critically damped spring, response %s', (response) => {
    const omega = (2 * Math.PI) / response;
    // The closed form is steepest at t = 1 / omega, where it climbs omega / e per second.
    const oneStepOfTravel = (omega / Math.E) * SPRING_STEP_S;
    run(response, 1, 0.8).forEach((x, i) => {
      const t = (i + 1) * SPRING_STEP_S;
      const exact = 1 - (1 + omega * t) * Math.exp(-omega * t);
      expect(Math.abs(x - exact)).toBeLessThan(oneStepOfTravel);
    });
  });

  it('settles a 0.22 s response in about 204 ms and a 0.38 s response in about 353 ms', () => {
    // "About": the spec computed these from the closed form, and the fixed step lags it by up to three steps.
    const threeSteps = 3 * SPRING_STEP_S * 1000;
    expect(Math.abs(settleMs(run(0.22, 1, 1), TWO_PERCENT) - 204)).toBeLessThanOrEqual(threeSteps);
    expect(Math.abs(settleMs(run(0.38, 1, 1), TWO_PERCENT) - 353)).toBeLessThanOrEqual(threeSteps);
  });

  it.each([0.12, 0.2, 0.22, 0.38, 0.45])('never passes its target at full damping, response %s', (response) => {
    const trace = run(response, 1, 1.5);
    expect(Math.max(...trace)).toBeLessThanOrEqual(1);
    trace.reduce((before, x) => {
      expect(x).toBeGreaterThanOrEqual(before);
      return x;
    }, 0);
  });

  it.each([
    [0.45, 0.8],
    [0.6, 0.7],
  ])('overshoots once, by no more than the closed-form fraction, at response %s, damping %s', (response, zeta) => {
    const trace = run(response, zeta, 2);
    // The fixed step adds a little damping of its own, so the closed form is the ceiling.
    const closedForm = Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta));
    const overshoot = Math.max(...trace) - 1;
    expect(overshoot).toBeGreaterThan(closedForm * 0.4);
    expect(overshoot).toBeLessThanOrEqual(closedForm);
    // One visible overshoot: what follows the peak never dips a tenth as far below the target.
    const afterPeak = trace.slice(trace.indexOf(Math.max(...trace)));
    expect(1 - Math.min(...afterPeak)).toBeLessThan(overshoot / 10);
    expect(Math.abs((trace.at(-1) ?? 0) - 1)).toBeLessThan(1e-4);
  });

  it('holds a spring that is already on its target', () => {
    expect(stepSpring({ x: 24, v: 0 }, 24, 0.22, 1, SPRING_STEP_S)).toEqual({ x: 24, v: 0 });
  });

  it('carries velocity, so a change of target mid-flight has no jump', () => {
    const moving = stepSpring({ x: 10, v: 300 }, 88, 0.38, 1, SPRING_STEP_S);
    const turned = stepSpring(moving, 0, 0.38, 1, SPRING_STEP_S);
    expect(turned.v).toBeGreaterThan(0);
    expect(Math.abs(turned.x - moving.x)).toBeLessThan(300 * SPRING_STEP_S);
  });

  it('returns a new state and leaves its input alone', () => {
    const before = Object.freeze({ x: 0, v: 0 });
    const after = stepSpring(before, 1, 0.22, 1, SPRING_STEP_S);
    expect(after).not.toBe(before);
    expect(before).toEqual({ x: 0, v: 0 });
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('refuses a time step of %s', (dt) => {
    expect(() => stepSpring({ x: 0, v: 0 }, 1, 0.22, 1, dt)).toThrow(RangeError);
  });

  it('refuses a state or a target that is not a number', () => {
    expect(() => stepSpring({ x: Number.NaN, v: 0 }, 1, 0.22, 1, SPRING_STEP_S)).toThrow(RangeError);
    expect(() => stepSpring({ x: 0, v: 0 }, Number.NaN, 0.22, 1, SPRING_STEP_S)).toThrow(RangeError);
  });
});

describe('takeSteps', () => {
  it('turns a sixtieth of a second into two steps with nothing left over', () => {
    const taken = takeSteps(0, 1 / 60);
    expect(taken.steps).toBe(2);
    expect(taken.remainderS).toBeCloseTo(0, 9);
  });

  it('clamps a long frame to a thirtieth of a second', () => {
    expect(takeSteps(0, 0.5).steps).toBe(4);
  });

  it('keeps the part of a step it could not take', () => {
    const first = takeSteps(0, 0.005);
    expect(first.steps).toBe(0);
    const second = takeSteps(first.remainderS, 0.005);
    expect(second.steps).toBe(1);
    expect(second.remainderS).toBeCloseTo(0.01 - SPRING_STEP_S, 9);
  });

  it('takes as many steps over irregular frames as over the same time in one piece', () => {
    const frames = [0.0167, 0.0102, 0.0331, 0.0048, 0.0167, 0.0211, 0.0083];
    let remainder = 0;
    let steps = 0;
    for (const frame of frames) {
      const taken = takeSteps(remainder, frame);
      remainder = taken.remainderS;
      steps += taken.steps;
    }
    const total = frames.reduce((sum, frame) => sum + frame, 0);
    expect(steps).toBe(Math.floor(total * STEPS_PER_SECOND + 1e-9));
  });

  it('treats a frame time that is not a positive number as no time at all', () => {
    expect(takeSteps(0.004, Number.NaN)).toEqual({ steps: 0, remainderS: 0.004 });
    expect(takeSteps(0.004, -1)).toEqual({ steps: 0, remainderS: 0.004 });
  });
});

describe('the first frame after rest', () => {
  it('draws one step of the move: never the unmoved pose, and never a jump', () => {
    expect(FIRST_FRAME_S).toBe(SPRING_STEP_S);
    expect(takeSteps(0, FIRST_FRAME_S)).toEqual({ steps: 1, remainderS: 0 });
  });
});

describe('stepShare', () => {
  it('is the part of a step a frame stands past its last whole one', () => {
    expect(stepShare(0)).toBe(0);
    expect(stepShare(SPRING_STEP_S / 4)).toBeCloseTo(0.25, 12);
    expect(stepShare(takeSteps(0, 1 / 90).remainderS)).toBeCloseTo(1 / 3, 9);
  });

  it('is nothing for the rounding a whole number of steps leaves behind, and for a remainder that is not a number', () => {
    expect(stepShare(1e-15)).toBe(0);
    expect(stepShare(Number.NaN)).toBe(0);
    expect(stepShare(-0.001)).toBe(0);
  });
});

describe('a step clock', () => {
  it('pays the first frame for one step, and each frame after for the time since the last', () => {
    const first = runClock(CLOCK_AT_START, 510);
    expect(first.steps).toBe(1);
    expect(first.clock.remainderS).toBe(0);
    // 90 Hz: a frame is a step and a third, so every third frame pays for two.
    const second = runClock(first.clock, 510 + 1000 / 90);
    expect(second.steps).toBe(1);
    expect(stepShare(second.clock.remainderS)).toBeCloseTo(1 / 3, 6);
    const third = runClock(second.clock, 510 + 2000 / 90);
    expect(third.steps).toBe(1);
    expect(stepShare(third.clock.remainderS)).toBeCloseTo(2 / 3, 6);
    expect(runClock(third.clock, 510 + 3000 / 90).steps).toBe(2);
  });

  it('starts with one step however late its first frame comes', () => {
    expect(runClock(CLOCK_AT_START, 0).steps).toBe(1);
    expect(runClock(CLOCK_AT_START, 5000).steps).toBe(1);
    // Only the first frame is paid that way: a later long frame is clamped as any frame is.
    expect(runClock(runClock(CLOCK_AT_START, 0).clock, 5000).steps).toBe(4);
  });
});

describe('the frame clock', () => {
  it('steps a frame on the display time handed out for it, not on the moment the frame happens to run', () => {
    const clock = startFrameClock();
    clock.hand(1000);
    expect(clock.take(1007.3)).toBe(1000);
    clock.hand(1016.7);
    expect(clock.take(1016.9)).toBe(1016.7);
  });

  it('steps a frame with no time handed out on the page clock, and never on the time of a frame before it', () => {
    const clock = startFrameClock();
    expect(clock.take(250)).toBe(250);
    clock.hand(1000);
    expect(clock.take(1001)).toBe(1000);
    expect(clock.take(1400)).toBe(1400);
  });

  it('takes the display time of zero for what it is', () => {
    const clock = startFrameClock();
    clock.hand(0);
    expect(clock.take(12)).toBe(0);
  });
});

describe('stepsAt', () => {
  it('counts whole steps up to a time in milliseconds', () => {
    expect(stepsAt(0)).toBe(0);
    expect(stepsAt(1000)).toBe(120);
    expect(stepsAt(100)).toBe(12);
    expect(stepsAt(8)).toBe(0);
    expect(stepsAt(9)).toBe(1);
  });

  it('reads a negative or missing time as zero', () => {
    expect(stepsAt(-50)).toBe(0);
    expect(stepsAt(Number.NaN)).toBe(0);
  });
});
