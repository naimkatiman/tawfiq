/**
 * What a display sees of the door when its frames are not a whole number of the simulation's 1/120 s steps.
 *
 * The simulation only ever takes whole steps (live.test.ts pins that). A 90 Hz phone pays for one step, one step and
 * then two; a 60 Hz phone whose frames arrive a third of a millisecond early or late pays now and then for one step
 * or three. Drawn on whole steps, the free edge of a swinging leaf then moves one distance, the same again and then
 * twice that, a judder at a third of the frame rate. Drawn between steps (poses.ts `liveFrame`) it stands where the
 * door of `poseAt` stands at the instant of the frame, and what it travels from frame to frame is even.
 *
 * Everything here is measured where a person sees it: the free edge of a leaf, in CSS px on the reference canvas.
 */
import { describe, expect, it } from 'vitest';
import type { DoorState } from '../contract';
import { DOOR_BASE_Y, LEAF, LEAF_PIVOT, VIEWS } from './dims';
import { drive, startDriver, tick } from './driver';
import { HELD_ON_INK, LOOKING, PROCEED, REST, standing, travel } from './fixture';
import { makeCamera, projectPoint } from './layout';
import { poseAt } from './poses';
import { FIRST_FRAME_S } from './spring';

const STEP_MS = 1000 / 120;
const DEG_TO_RAD = Math.PI / 180;
const camera = makeCamera(VIEWS.standard);
/** The leaf's free edge from its hinge, and the height on the leaf the edge is watched at. */
const LEAF_REACH = LEAF_PIVOT.x - LEAF.inset / 2;
const WATCHED_Y = DOOR_BASE_Y + 1;

/** Where the free edge of the right leaf stands on the canvas with the leaves at `deg`, in px from its left side. */
function edgePx(deg: number): number {
  const angle = deg * DEG_TO_RAD;
  return projectPoint(camera, [LEAF_PIVOT.x - LEAF_REACH * Math.cos(angle), WATCHED_Y, LEAF_PIVOT.z - LEAF_REACH * Math.sin(angle)]).x;
}

/** The leaves of the door of `poseAt`, `ms` into a move: on its steps, and straight between two of them. */
function leafAt(state: DoorState, ms: number): number {
  const step = Math.floor(ms / STEP_MS + 1e-9);
  const [from, to] = [poseAt(state, step * STEP_MS).leafDeg, poseAt(state, (step + 1) * STEP_MS).leafDeg];
  return from + (to - from) * (ms / STEP_MS - step);
}

interface Drawn {
  /** How far into the move the frame stands. */
  readonly ms: number;
  readonly px: number;
}

/**
 * The edge on every frame of a move asked for at time zero and drawn at the times of `clock`, which begins after zero.
 * The first frame draws `FIRST_FRAME_S` of the move, and the move runs on from there on the display's time.
 */
function drawn(state: DoorState, clock: readonly number[]): readonly Drawn[] {
  const options = { reducedMotion: false };
  const idle = tick(startDriver({ kind: 'live', state: standing(state.from ?? state) }, options), 0).driver;
  let driver = drive(idle, { kind: 'live', state }, options);
  const first = clock[0] ?? 0;
  const lead = FIRST_FRAME_S * 1000 - first;
  return clock.map((at) => {
    const ticked = tick(driver, at);
    driver = ticked.driver;
    return { ms: at + lead, px: edgePx(ticked.pose.leafDeg) };
  });
}

/** A display at a steady rate. Its first frame comes one frame after the request. */
const steady = (hz: number, frames: number): readonly number[] => Array.from({ length: frames }, (_, i) => ((i + 1) * 1000) / hz);

/** A 60 Hz display whose frames after the first come up to `jitterMs` early or late, by a fixed sequence so the test is the same every run. */
function jittered(frames: number, jitterMs: number): readonly number[] {
  let seed = 7;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: frames }, (_, i) => ((i + 1) * 1000) / 60 + (i === 0 ? 0 : (next() * 2 - 1) * jitterMs));
}

/**
 * How unevenly the edge travels: the most that what it moved in one frame differs from what the door of `poseAt`
 * moved in that frame's own time, in px. Nothing for a door drawn on time. For a door drawn on whole steps it is what
 * the edge moves in the step a frame paid too much or too little for.
 */
function unevenness(state: DoorState, frames: readonly Drawn[]): number {
  let worst = 0;
  for (let i = 1; i < frames.length; i += 1) {
    const [before, now] = [frames[i - 1], frames[i]];
    if (before === undefined || now === undefined) continue;
    const due = edgePx(leafAt(state, now.ms)) - edgePx(leafAt(state, before.ms));
    worst = Math.max(worst, Math.abs(now.px - before.px - due));
  }
  return worst;
}

/** What whole steps give on a clock: the door of the last whole step before each frame. */
const onWholeSteps = (state: DoorState, frames: readonly Drawn[]): readonly Drawn[] =>
  frames.map(({ ms }) => ({ ms, px: edgePx(poseAt(state, Math.floor(ms / STEP_MS + 1e-9) * STEP_MS).leafDeg) }));

describe('the door between its steps', () => {
  const OPENING = travel(REST, LOOKING);
  const RESOLVING = travel(HELD_ON_INK, PROCEED);
  /** A hundredth of a px: the edge is where it is due to within rounding. */
  const ON_TIME_PX = 0.01;
  const CLOCKS = [
    ['90 Hz', steady(90, 70)],
    ['144 Hz', steady(144, 110)],
    ['60 Hz arriving up to 0.3 ms early or late', jittered(48, 0.3)],
  ] as const;

  it.each(CLOCKS)('stands on every frame where the door of poseAt stands at that instant: %s', (_name, clock) => {
    for (const state of [OPENING, RESOLVING]) {
      const frames = drawn(state, clock);
      // A move in full swing: the edge crosses more than 40 px of the canvas while it is watched.
      expect(Math.max(...frames.map((frame) => frame.px)) - Math.min(...frames.map((frame) => frame.px))).toBeGreaterThan(40);
      for (const frame of frames) expect(Math.abs(frame.px - edgePx(leafAt(state, frame.ms))), `${frame.ms.toFixed(2)} ms`).toBeLessThan(ON_TIME_PX);
    }
  });

  it.each(CLOCKS)('moves a leaf edge in every frame as far as the door moved in that frame, where whole steps were px out: %s', (_name, clock) => {
    for (const state of [OPENING, RESOLVING]) {
      const frames = drawn(state, clock);
      expect(unevenness(state, frames)).toBeLessThan(2 * ON_TIME_PX);
      // The same clock drawn on whole steps: one step, one step, two at 90 Hz, and one or three now and then at 60.
      expect(unevenness(state, onWholeSteps(state, frames))).toBeGreaterThan(1);
    }
  });

  it('draws a door at rest exactly on its step, with nothing blended in', () => {
    const frames = drawn(OPENING, steady(90, 140));
    expect(frames.at(-1)?.px).toBe(edgePx(poseAt(standing(LOOKING), 0).leafDeg));
  });
});
