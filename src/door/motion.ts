/**
 * The motion table of spec section 3.4 as data: where each stance rests, which spring carries
 * each move, and the one table of phase start offsets. Hinge and seat: every part turns on a
 * hinge or slides on a rail and ends against a stop. Nothing fades in, nothing changes scale.
 */
import type { DoorPoseName } from '../contract';
import { QUIET_MOTION_MS } from '../contract';

export interface Spring {
  readonly response: number;
  readonly zeta: number;
}

/** Where the leaves rest in each stance, in degrees from shut (section 4.3). */
export const LEAF_DEG = {
  rest: 30,
  /** The open doorway is the viewfinder. */
  looking: 88,
  /** After one valid barcode read, before the lock. */
  firstRead: 40,
  held: 24,
  shut: 0,
  dial: 30,
  proceed: 85,
  stop: 0,
  ask: 0,
  estimate: 85,
} as const;

/** The leaves stop here and can never pass 90, whatever a spring asks for. */
export const LEAF_MAX_DEG = 89.5;
export const BOLT_DOWN_DEG = 90;
export const ARM_LANDED = 1;

/** Springs of the motion table, by the move they carry. */
export const SPRINGS = {
  /** Rest to looking, read lost, any plain change of leaf angle, the acted hint. */
  swing: { response: 0.38, zeta: 1 },
  /** First read, lock, the slam of a stop and its bolts. A hard seat. */
  seat: { response: 0.22, zeta: 1 },
  /** Proceed: the one move of the leaves that may overshoot. */
  proceed: { response: 0.45, zeta: 0.8 },
  /** Ask: the arm swinging the token out. */
  ask: { response: 0.6, zeta: 0.7 },
  /** The qibla estimate, leaves and camera together. */
  estimate: { response: 0.45, zeta: 1 },
  /** The camera travelling to the source view and back. */
  source: { response: 0.45, zeta: 0.8 },
  /** The door turning with the qibla reading. */
  follow: { response: 0.12, zeta: 1 },
  /** A released roundel coming back up. */
  release: { response: 0.2, zeta: 1 },
  /** The small move against the direction of travel before a verdict. */
  anticipate: { response: 0.12, zeta: 1 },
  /** The plinth tipping through the figure of eight. */
  tip: { response: 0.3, zeta: 1 },
} as const satisfies Readonly<Record<string, Spring>>;

/**
 * Phase start offsets in milliseconds: the only times in the motion table. Everything else
 * is a spring, described by response and damping, or a front with a stated run.
 */
export const PHASES = {
  proceed: { pullBack: 0, swing: 80, fire: 80, light: 80 },
  stop: { open: 0, slam: 60, bolts: 220, fire: 220, recoil: 380 },
  ask: { shut: 0, arm: 160, fire: 160 },
  /** The light waits until the camera is most of the way down from the dial view. */
  estimate: { camera: 0, leaves: 0, light: 200 },
  /** The acted "turn sideways": out, then back. */
  hint: { out: 0, back: 600 },
  /** When bolts are down they lift first, and the leaves wait for them. */
  unbolt: { bolts: 0, leaves: 200 },
} as const;

/** How long each front or ramp runs, in milliseconds. */
export const RUNS = {
  fire: { proceed: 240, stop: 160, ask: 300 },
  /** A hue leaving the door when it returns to rest: the front runs back. */
  fireRetreat: 240,
  /** Beyond plane and spill, and the environment and Sun between states. */
  light: 240,
  recoilOut: 30,
  recoilBack: 60,
  /** A pressed roundel reaches its socket in this time and stops dead. */
  press: 50,
  /** The one cross-dissolve of a sealed or reduced-motion arrival. */
  dissolve: QUIET_MOTION_MS,
} as const;

/** Sizes of the small moves. */
export const MOVES = {
  /** Proceed pulls the leaves back this far before they swing. */
  pullBackDeg: 2,
  /** Stop opens them this far before the slam. */
  openDeg: 4,
  /** Rigid recoil of the door group along z when the bolts have met. */
  recoil: -0.025,
  /** How much of its speed the arm keeps when it lands on its stop. The leaves and bolts keep none. */
  armBounce: 0.3,
  /** The acted hint turns the door a quarter. */
  hintTurnRad: Math.PI / 2,
} as const;

/** Hints repeat at most this often, then stop for good. */
export const HINTS = {
  repeats: 3,
  actedPeriodMs: 2000,
  /** One figure of eight. */
  tipPeriodMs: 1600,
  tipRad: 0.07,
} as const;

/**
 * When a spring counts as at rest. Below these it is put exactly on its target, a move of
 * less than a third of a pixel, and the canvas can stop drawing. The speed bands are what
 * lets a stop come to rest by the 510 ms of the spec's strip.
 */
export const REST = {
  deg: { x: 0.2, v: 6 },
  arm: { x: 0.002, v: 0.02 },
  rad: { x: 0.003, v: 0.03 },
  unit: { x: 0.002, v: 0.02 },
  travel: { x: 0.0003, v: 0.003 },
} as const;

/** The stances that are a verdict: arriving at one is "the first resolve" the tier rule times. */
export const VERDICT_POSES: readonly DoorPoseName[] = ['proceed', 'stop', 'ask', 'estimate'];
