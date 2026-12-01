import { describe, expect, it } from 'vitest';
import { initialFramingState, reduceFraming, type FramingState } from './framing';
import type { Landmarks } from './landmarks';
import {
  FRONT_VIEW,
  LONG_LEGGED,
  SIDE_VIEW,
  bowing,
  calibrationFor,
  project,
  prostrating,
  sitting,
  standing,
  upright,
  type View,
  type Visibility,
} from './stick.testkit';

/** Twelve inferences a second, the rate of the filmed path (spec 6.2). */
const STEP_MS = 1000 / 12;
/** The hold of screen S10. */
const HOLD_MS = 1000;
const BRIGHT = 0.5;
const DARK = 0.05;

type Frame = (timeMs: number) => Landmarks | null;

const still = (view: View = SIDE_VIEW, visibility: Visibility = {}): Frame => () => project(standing(), view, visibility);

interface Run {
  readonly states: ReadonlyArray<{ readonly timeMs: number; readonly state: FramingState }>;
  readonly last: FramingState;
  readonly endMs: number;
}

/** Feeds `frame` at the inference rate for `durationMs`, starting one step after `startMs`. */
function run(frame: Frame, luma: number | null, durationMs: number, start: FramingState = initialFramingState(), startMs = 0): Run {
  const states: Array<{ timeMs: number; state: FramingState }> = [];
  let state = start;
  let timeMs = startMs;
  const steps = Math.round(durationMs / STEP_MS);
  for (let index = 0; index < steps; index += 1) {
    timeMs = startMs + (index + 1) * STEP_MS;
    state = reduceFraming(state, frame(timeMs), luma, timeMs);
    states.push({ timeMs, state });
  }
  return { states, last: state, endMs: timeMs };
}

const firstTime = (states: Run['states'], test: (state: FramingState) => boolean): number => {
  const hit = states.find((entry) => test(entry.state));
  if (hit === undefined) throw new Error('The condition never held in this run');
  return hit.timeMs;
};

describe('reduceFraming: the four conditions', () => {
  it('starts with nothing met, no hint and no calibration', () => {
    const state = initialFramingState();
    expect(state.met).toBe(0);
    expect(state.hint).toBeNull();
    expect(state.ready).toBe(false);
    expect(state.calibration).toBeNull();
  });

  it('meets all four for a person standing side-on, in light, holding still', () => {
    const { last } = run(still(), BRIGHT, 800);
    expect(last.conditions).toEqual({ visible: true, sideOn: true, bright: true, still: true });
    expect(last.met).toBe(4);
    expect(last.hint).toBeNull();
  });

  it('counts brightness alone when nobody is in the frame', () => {
    const { last } = run(() => null, BRIGHT, 800);
    expect(last.conditions).toEqual({ visible: false, sideOn: false, bright: true, still: false });
    expect(last.met).toBe(1);
  });

  it('counts one condition less for each one that fails', () => {
    expect(run(still(), DARK, 800).last.met).toBe(3);
    expect(run(still(FRONT_VIEW), BRIGHT, 800).last.met).toBe(3);
    expect(run(still(FRONT_VIEW), DARK, 800).last.met).toBe(2);
  });

  it('is side-on at 60 degrees from face-on and not at 30 degrees or face-on', () => {
    expect(run(still({ ...SIDE_VIEW, yaw: 60 }), BRIGHT, 800).last.conditions.sideOn).toBe(true);
    expect(run(still({ ...SIDE_VIEW, yaw: 30, x: 0.3 }), BRIGHT, 800).last.conditions.sideOn).toBe(false);
    expect(run(still(FRONT_VIEW), BRIGHT, 800).last.conditions.sideOn).toBe(false);
  });

  it('is side-on when the far shoulder is hidden behind the near one', () => {
    const { last } = run(still(SIDE_VIEW, { side: { right: 0.2 } }), BRIGHT, 800);
    expect(last.conditions).toEqual({ visible: true, sideOn: true, bright: true, still: true });
  });

  it('is side-on facing either edge of the image', () => {
    const { last } = run(still({ ...SIDE_VIEW, facing: -1, x: 0.5 }), BRIGHT, 800);
    expect(last.met).toBe(4);
  });

  it('does not see a body whose feet are below the frame', () => {
    expect(run(still({ ...SIDE_VIEW, floorY: 1.02 }), BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('does not see a body whose head is above the frame', () => {
    expect(run(still({ ...SIDE_VIEW, scale: 0.9, floorY: 0.8 }), BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('does not see a body too small to measure', () => {
    expect(run(still({ ...SIDE_VIEW, scale: 0.2 }), BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('does not see a body whose ankles are hidden', () => {
    expect(run(still(SIDE_VIEW, { part: { ankle: 0.3 } }), BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('does not see a body with no head', () => {
    expect(run(still(SIDE_VIEW, { part: { nose: 0.3 } }), BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('asks for a standing body: a bow or a sitting does not start the check', () => {
    const large: View = { ...SIDE_VIEW, x: 0.2 };
    expect(run(() => project(bowing(), large), BRIGHT, 800).last.conditions.visible).toBe(false);
    expect(run(() => project(sitting(), large), BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('does not calibrate on a body that leans or stands on bent knees, tall as it still is in the frame', () => {
    const leaning = () => project(standing(35), SIDE_VIEW);
    const kneesBent = () => project(upright({ thigh: -22, shank: 22 }), SIDE_VIEW);
    expect(run(leaning, BRIGHT, 800).last.conditions.visible).toBe(false);
    expect(run(kneesBent, BRIGHT, 800).last.conditions.visible).toBe(false);
  });

  it('wants room in the frame for the prostration to come', () => {
    const atTheEdge: View = { ...SIDE_VIEW, x: 0.62 };
    expect(run(still(atTheEdge), BRIGHT, 800).last.conditions.visible).toBe(false);
    // The same spot is fine for a person who faces the other way, into the frame.
    expect(run(still({ ...atTheEdge, facing: -1 }), BRIGHT, 800).last.conditions.visible).toBe(true);
  });

  it('keeps the whole prostration inside the frame for every placement it accepts', () => {
    for (const facing of [1, -1] as const) {
      for (const proportions of [undefined, LONG_LEGGED]) {
        for (let x = 0.02; x < SIDE_VIEW.width; x += 0.02) {
          const view: View = { ...SIDE_VIEW, facing, x };
          const accepted = run(() => project(standing(0, proportions), view), BRIGHT, 800).last.conditions.visible;
          if (!accepted) continue;
          for (const point of project(prostrating(125, 5, proportions), view).points.filter((p) => p.visibility > 0)) {
            expect(point.x, `facing ${facing}, standing at ${x.toFixed(2)}`).toBeGreaterThanOrEqual(0);
            expect(point.x, `facing ${facing}, standing at ${x.toFixed(2)}`).toBeLessThanOrEqual(view.width);
          }
        }
      }
    }
  });

  it('is not still while the person walks, and is once they stop', () => {
    const walking: Frame = (timeMs) => project(standing(), { ...SIDE_VIEW, x: 0.1 + (0.3 * timeMs) / 1000 });
    const moving = run(walking, BRIGHT, 800);
    expect(moving.states.every((entry) => !entry.state.conditions.still)).toBe(true);

    const stopped = run(still({ ...SIDE_VIEW, x: 0.34 }), BRIGHT, 800, moving.last, moving.endMs);
    expect(stopped.last.conditions.still).toBe(true);
  });

  it('stays still through the small shake of the landmarks themselves', () => {
    const shaking: Frame = (timeMs) => project(standing(), { ...SIDE_VIEW, x: SIDE_VIEW.x + 0.003 * Math.sin(timeMs / 40) });
    const { states } = run(shaking, BRIGHT, 3000);
    const settled = firstTime(states, (state) => state.conditions.still);
    expect(states.filter((entry) => entry.timeMs >= settled).every((entry) => entry.state.conditions.still)).toBe(true);
  });

  it('is not still when the pose jumps to another body', () => {
    const settled = run(still(), BRIGHT, 800);
    const jumped = reduceFraming(settled.last, project(standing(), { ...SIDE_VIEW, x: 0.45 }), BRIGHT, settled.endMs + STEP_MS);
    expect(jumped.conditions.still).toBe(false);
  });
});

describe('reduceFraming: brightness', () => {
  it('keeps the last brightness when a tick brings no sample of it', () => {
    const lit = run(still(), BRIGHT, 400);
    const unsampled = run(still(), null, 400, lit.last, lit.endMs);
    expect(unsampled.last.conditions.bright).toBe(true);
  });

  it('is not bright before any sample of the frame arrived, and gives no hint for it', () => {
    const { last } = run(still(), null, 4000);
    expect(last.conditions.bright).toBe(false);
    expect(last.hint).toBeNull();
  });

  it('does not flicker when the light sits between dark and bright', () => {
    const lit = run(still(), BRIGHT, 400);
    const dusk = run(still(), 0.22, 400, lit.last, lit.endMs);
    expect(dusk.last.conditions.bright).toBe(true);

    const dark = run(still(), DARK, 400);
    const dawn = run(still(), 0.22, 400, dark.last, dark.endMs);
    expect(dawn.last.conditions.bright).toBe(false);
  });

  it('rejects a brightness outside 0 to 1', () => {
    for (const luma of [-0.1, 1.2, Number.NaN]) {
      expect(() => reduceFraming(initialFramingState(), null, luma, 10), String(luma)).toThrow(RangeError);
    }
  });
});

describe('reduceFraming: hints', () => {
  it('gives no hint in the first moment of a failing condition', () => {
    expect(run(still(FRONT_VIEW), BRIGHT, 300).last.hint).toBeNull();
    expect(run(still(), DARK, 300).last.hint).toBeNull();
  });

  it('hints to turn sideways when a face-on stance lasts', () => {
    expect(run(still(FRONT_VIEW), BRIGHT, 3000).last.hint).toBe('sideways');
  });

  it('hints for more light when the dark lasts', () => {
    expect(run(still(), DARK, 3000).last.hint).toBe('light');
  });

  it('gives one hint at a time, and light comes first: in the dark the stance cannot be judged', () => {
    expect(run(still(FRONT_VIEW), DARK, 3000).last.hint).toBe('light');
  });

  it('gives no hint while nobody is in the frame', () => {
    expect(run(() => null, BRIGHT, 3000).last.hint).toBeNull();
  });

  it('drops the hint as soon as its condition is met', () => {
    const frontal = run(still(FRONT_VIEW), BRIGHT, 3000);
    const turned = reduceFraming(frontal.last, project(standing(), SIDE_VIEW), BRIGHT, frontal.endMs + STEP_MS);
    expect(turned.hint).toBeNull();
  });
});

describe('reduceFraming: the hold and the calibration', () => {
  it('is ready once all four have held for the full second, and not before', () => {
    const { states } = run(still(), BRIGHT, 4000);
    const allMet = firstTime(states, (state) => state.met === 4);
    for (const { timeMs, state } of states) {
      if (timeMs < allMet + HOLD_MS - 1e-6) expect(state.ready, `at ${Math.round(timeMs)} ms`).toBe(false);
      else expect(state.ready, `at ${Math.round(timeMs)} ms`).toBe(true);
    }
  });

  it('has no calibration until it is ready', () => {
    const { states } = run(still(), BRIGHT, 4000);
    for (const { state } of states) expect(state.calibration === null).toBe(!state.ready);
  });

  it('measures the standing body: floor line, shoulder to ankle, hip to shoulder', () => {
    for (const view of [SIDE_VIEW, { ...SIDE_VIEW, yaw: 60, scale: 0.36, floorY: 0.75 }]) {
      const { calibration } = run(still(view), BRIGHT, 4000).last;
      const expected = calibrationFor(view);
      expect(calibration?.floorY).toBeCloseTo(expected.floorY, 9);
      expect(calibration?.bodyLen).toBeCloseTo(expected.bodyLen, 9);
      expect(calibration?.torsoLen).toBeCloseTo(expected.torsoLen, 9);
    }
  });

  it('starts the second again when a condition drops out', () => {
    const { states, last, endMs } = run(still(), BRIGHT, 1100);
    expect(last.met).toBe(4);
    expect(last.ready).toBe(false);
    const allMet = firstTime(states, (state) => state.met === 4);

    const blink = reduceFraming(last, null, BRIGHT, endMs + STEP_MS);
    expect(blink.met).toBeLessThan(4);

    const again = run(still(), BRIGHT, 3000, blink, endMs + STEP_MS);
    const metAgain = firstTime(again.states, (state) => state.met === 4);
    const readyAt = firstTime(again.states, (state) => state.ready);
    expect(metAgain).toBeGreaterThan(allMet);
    expect(readyAt).toBeGreaterThanOrEqual(metAgain + HOLD_MS - 1e-6);
  });

  it('holds through the short pause of a leaf move', () => {
    const before = run(still(), BRIGHT, 900);
    expect(before.last.met).toBe(4);
    // Inference stops while the leaves travel, about 350 ms (spec 3.4), then picks up.
    const after = run(still(), BRIGHT, 700, before.last, before.endMs + 350);
    expect(after.last.ready).toBe(true);
  });

  it('does not count a long blind gap as holding', () => {
    const before = run(still(), BRIGHT, 900);
    const allMet = firstTime(before.states, (state) => state.met === 4);
    const resumeMs = before.endMs + 2000;
    const resumed = reduceFraming(before.last, project(standing(), SIDE_VIEW), BRIGHT, resumeMs);
    expect(resumeMs - allMet).toBeGreaterThan(HOLD_MS);
    expect(resumed.ready).toBe(false);
    expect(run(still(), BRIGHT, 1500, resumed, resumeMs).last.ready).toBe(true);
  });

  it('is not ready on two samples a second apart', () => {
    const settled = run(still(), BRIGHT, 500);
    const sparse = reduceFraming(settled.last, project(standing(), SIDE_VIEW), BRIGHT, settled.endMs + 550);
    const sparser = reduceFraming(sparse, project(standing(), SIDE_VIEW), BRIGHT, settled.endMs + 1100);
    expect(sparser.ready).toBe(false);
  });

  it('stays ready, with the same calibration, whatever comes after', () => {
    const ready = run(still(), BRIGHT, 4000);
    expect(ready.last.ready).toBe(true);
    const later = run(() => null, DARK, 2000, ready.last, ready.endMs);
    expect(later.last).toBe(ready.last);
  });

  it('keeps a condition met through a dip in landmark visibility that would not have met it', () => {
    expect(run(still(SIDE_VIEW, { base: 0.55 }), BRIGHT, 800).last.conditions.visible).toBe(false);
    const met = run(still(), BRIGHT, 800);
    const dipped = run(still(SIDE_VIEW, { base: 0.55 }), BRIGHT, 400, met.last, met.endMs);
    expect(dipped.last.conditions.visible).toBe(true);
  });
});

describe('reduceFraming: inputs', () => {
  it('rejects a time that goes backwards or is not a number', () => {
    const { last, endMs } = run(still(), BRIGHT, 300);
    expect(() => reduceFraming(last, null, BRIGHT, endMs - 1)).toThrow(RangeError);
    expect(() => reduceFraming(last, null, BRIGHT, Number.NaN)).toThrow(RangeError);
  });

  it('accepts two samples with the same time', () => {
    const { last, endMs } = run(still(), BRIGHT, 300);
    expect(() => reduceFraming(last, project(standing(), SIDE_VIEW), BRIGHT, endMs)).not.toThrow();
  });

  it('does not change the state or the landmarks it reads', () => {
    const { last, endMs } = run(still(), BRIGHT, 600);
    const landmarks = project(standing(), SIDE_VIEW);
    const before = JSON.stringify([last, landmarks]);
    reduceFraming(last, landmarks, BRIGHT, endMs + STEP_MS);
    expect(JSON.stringify([last, landmarks])).toBe(before);
  });
});
