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
/**
 * The first frame after rest draws this much of a move: one step. A first frame with no time behind it would draw the
 * pose the door already stands in, a dead frame between a thumb and the first movement. The true time since the move
 * was asked for is not what is drawn: the styles know nothing of it, their transitions begin at nothing on this same
 * frame, and one step is as far as the door may lead them before a scan corner shows over a closing leaf (screens
 * place.projection.test.ts). However long the page hung before this frame, the move starts without a jump.
 */
export const FIRST_FRAME_S = SPRING_STEP_S;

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

/**
 * How far a frame stands past the last whole step it paid for, as a share of one step, 0 to 1. The simulation only
 * ever takes whole steps; what is drawn is blended by this share toward the step after, so a display that is not a
 * whole number of steps to a frame (90 Hz, or 60 Hz arriving a little late) still shows even motion.
 */
export function stepShare(remainderS: number): number {
  const share = remainderS * STEPS_PER_SECOND;
  return Number.isFinite(share) && share > STEP_ROUNDING ? Math.min(1, share) : 0;
}

/**
 * The frame clock of something the canvas steps by itself, beside the door's simulation: a roundel under a thumb, the
 * door under a hand. It is started when the thing is set going and run once for every frame drawn until it rests.
 */
export interface StepClock {
  /** When the last frame was drawn, or null when none has been since the thing was set going. */
  readonly lastMs: number | null;
  readonly remainderS: number;
}

/** The clock of a thing just set going: its first frame draws `FIRST_FRAME_S` of it. */
export const CLOCK_AT_START: StepClock = { lastMs: null, remainderS: 0 };

/** The whole steps a frame at `nowMs` pays for, and the clock for the frame after it. */
export function runClock(clock: StepClock, nowMs: number): { readonly steps: number; readonly clock: StepClock } {
  const frameS = clock.lastMs === null ? FIRST_FRAME_S : (nowMs - clock.lastMs) / MS_PER_SECOND;
  const taken = takeSteps(clock.remainderS, frameS);
  return { steps: taken.steps, clock: { lastMs: nowMs, remainderS: taken.remainderS } };
}

/**
 * The time each canvas frame is stepped on. The loop hands every frame the display's own time for it before the frame
 * is drawn, and motion stepped on that time loses no evenness to a callback that runs late (`stepShare`). A frame
 * drawn with no time handed out for it is stepped on the page's clock, the only one there is then. A time handed out
 * is spent on one frame: a later frame never steps on it again.
 */
export interface FrameClock {
  /** The display's time for the frame about to be drawn. */
  hand(displayMs: number): void;
  /** The time to step the frame now being drawn on, given the page's clock. */
  take(pageMs: number): number;
}

export function startFrameClock(): FrameClock {
  let handed: number | null = null;
  return {
    hand: (displayMs) => {
      handed = displayMs;
    },
    take: (pageMs) => {
      const drawnAt = handed ?? pageMs;
      handed = null;
      return drawnAt;
    },
  };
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
