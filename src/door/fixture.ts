/**
 * Test support: the settings and states the door tests share, and a way to walk a motion
 * step by step. The stances come from the contract's samples. Nothing outside a test imports
 * this file.
 */
import type { DoorPose, DoorSetting, DoorStance, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { advance, frameOf, poseOf, startSim, type DoorFrame } from './poses';

export const setting = (stance: DoorStance, patch: Partial<DoorSetting> = {}): DoorSetting => ({
  stance,
  form: 'live',
  token: 'hollow',
  view: 'standard',
  backing: 'ink',
  corridor: false,
  steps: null,
  roundel: null,
  visible: true,
  ...patch,
});

/** A setting with nothing shown before it: it stands from the first frame. */
export const standing = (to: DoorSetting): DoorState => ({ ...to, from: null, arrival: 'travel' });
export const travel = (from: DoorSetting, to: DoorSetting): DoorState => ({ ...to, from, arrival: 'travel' });
export const dissolve = (from: DoorSetting, to: DoorSetting): DoorState => ({ ...to, from, arrival: 'dissolve' });

export const OVER_CAMERA = { backing: 'camera' } as const;
export const REST = setting(STANCES.rest);
export const HELD = setting(STANCES.held, OVER_CAMERA);
export const HELD_ON_INK = setting(STANCES.held);
export const LOOKING = setting({ pose: 'looking', read: 'none' }, OVER_CAMERA);
export const FIRST_READ = setting({ pose: 'looking', read: 'first' }, OVER_CAMERA);
export const PROCEED = setting(STANCES.proceed);
export const STOP = setting(STANCES.stop, OVER_CAMERA);
export const ASK = setting(STANCES.ask);
export const ESTIMATE = setting(STANCES.estimate);
export const DIAL = setting({ pose: 'dial', deltaDeg: 40, hint: false });
export const SEALED_STOP = setting(STANCES.stop, { form: 'sealed' });

export const STEP_MS = 1000 / 120;
const LONGEST_STEPS = 12 * 120;

/**
 * A motion step by step until it has come to rest: entry `i` is the pose after `i` steps.
 * It walks the simulation once. `poses.test.ts` checks that `poseAt` returns these same poses.
 */
/** Round 19: every step's pose with the trailing bar's angle (poses.ts `DoorFrame`). */
export function traceFrames(state: DoorState): readonly DoorFrame[] {
  let sim = startSim(state);
  const frames: DoorFrame[] = [frameOf(sim)];
  for (let step = 0; step < LONGEST_STEPS && frames.at(-1)?.pose.settled !== true; step += 1) {
    sim = advance(sim);
    frames.push(frameOf(sim));
  }
  return frames;
}

export function trace(state: DoorState): readonly DoorPose[] {
  let sim = startSim(state);
  const poses: DoorPose[] = [poseOf(sim)];
  for (let step = 0; step < LONGEST_STEPS && poses.at(-1)?.settled !== true; step += 1) {
    sim = advance(sim);
    poses.push(poseOf(sim));
  }
  return poses;
}
