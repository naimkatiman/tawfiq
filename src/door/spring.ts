/**
 * The one integrator every moving part of the door uses (spec section 3.4).
 *
 * A spring is described by its response and its damping ratio, never by a duration. It is
 * stepped with semi-implicit Euler at a fixed 1/120 s, so the live door and `poseAt` take the
 * same steps and a frozen shot cannot differ from the motion it was cut from.
 */

export interface SpringState {
  readonly x: number;
  readonly v: number;
}

export const STEPS_PER_SECOND = 120;
export const SPRING_STEP_S = 1 / STEPS_PER_SECOND;
/** A frame longer than this is treated as this long: a stalled tab must not fling a hinge. */
export const MAX_FRAME_S = 1 / 30;

const MS_PER_SECOND = 1000;
/** Keeps a time that is a whole number of steps from landing one step short in floating point. */
const STEP_ROUNDING = 1e-9;

export interface SpringConstants {
  readonly k: number;
  readonly c: number;
}

/** Stiffness and damping for unit mass: `k = (2π / response)²`, `c = 4πζ / response`. */
export function springConstants(response: number, zeta: number): SpringConstants {
  if (!Number.isFinite(response) || response <= 0) {
    throw new RangeError(`Spring response must be a positive number of seconds, got ${response}`);
  }
  if (!Number.isFinite(zeta) || zeta < 0) {
    throw new RangeError(`Spring damping ratio must be zero or more, got ${zeta}`);
  }
  const omega = (2 * Math.PI) / response;
  return { k: omega * omega, c: 2 * zeta * omega };
}

/**
 * One semi-implicit Euler step: the velocity takes the force first and the position then
 * moves with the new velocity, which keeps a stiff spring stable at this step size.
 */
export function stepSpring(state: SpringState, target: number, response: number, zeta: number, dt: number): SpringState {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError(`Spring time step must be a positive number of seconds, got ${dt}`);
  }
  if (!Number.isFinite(state.x) || !Number.isFinite(state.v) || !Number.isFinite(target)) {
    throw new RangeError(`Spring state and target must be numbers, got x=${state.x} v=${state.v} target=${target}`);
  }
  const { k, c } = springConstants(response, zeta);
  const v = state.v + (-k * (state.x - target) - c * state.v) * dt;
  return { x: state.x + v * dt, v };
}

export interface StepsTaken {
  readonly steps: number;
  /** Time not yet simulated, carried to the next frame. Always less than one step. */
  readonly remainderS: number;
}

/**
 * How many fixed steps a frame of `frameS` seconds pays for, given what the frame before
 * left over. The frame is clamped to `MAX_FRAME_S` first.
 */
export function takeSteps(remainderS: number, frameS: number): StepsTaken {
  if (!Number.isFinite(frameS) || frameS <= 0) return { steps: 0, remainderS };
  const available = remainderS + Math.min(frameS, MAX_FRAME_S);
  const steps = Math.floor(available * STEPS_PER_SECOND + STEP_ROUNDING);
  return { steps, remainderS: Math.max(0, available - steps * SPRING_STEP_S) };
}

/** Whole steps simulated by `tMs` milliseconds. A time that is negative or not a number counts as zero. */
export function stepsAt(tMs: number): number {
  if (!Number.isFinite(tMs) || tMs <= 0) return 0;
  return Math.floor((tMs * STEPS_PER_SECOND) / MS_PER_SECOND + STEP_ROUNDING);
}

/** The time a number of steps stands for, in milliseconds. */
export function msOfSteps(steps: number): number {
  return (steps * MS_PER_SECOND) / STEPS_PER_SECOND;
}

/** Steps nearest to a duration in milliseconds, for phase offsets and ramp lengths. */
export function stepsOfMs(ms: number): number {
  return Math.max(0, Math.round((ms * STEPS_PER_SECOND) / MS_PER_SECOND));
}
