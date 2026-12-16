/**
 * The DOM's share of the motion table (spec 3.4): text in and out, the swap to a sealed
 * screen, the press of a ring or a disc, and the slab of the source view.
 *
 * The door moves on springs described by response and damping, never by duration, and the DOM
 * follows the same law: a spring is sampled here into a CSS `linear()` curve, so the slab and
 * the press return are the door's own motion and not an easing picked by eye.
 */
import { QUIET_MOTION_MS, assertNever, type ScreenModel } from '../contract';

export const MOTION = {
  /** Text in: opacity and a rise of 6 px, `cubic-bezier(0.2, 0, 0, 1)`. Text out: linear. */
  textInMs: 120,
  textOutMs: 80,
  textRisePx: 6,
  /** The one cross-dissolve of a sealed repeat, and what reduced motion turns every arrival into (L13). */
  dissolveMs: QUIET_MOTION_MS,
  /** The stage backdrop and the rig change over 240 ms on a verdict (section 3.3). */
  stageMs: 240,
  /** A ring or a disc goes to this scale in one frame and springs back on release. */
  pressScale: 0.96,
  press: { response: 0.2, zeta: 1 },
  /**
   * A released control keeps its pressed look this long after the lift, nearly five frames at 60 Hz, so a tap of
   * two frames is still seen. The control that sent its screen away stands that long while the rest leaves, then goes itself.
   */
  pressHoldMs: 80,
  /** The slab of the source view rises with the camera's travel. */
  source: { response: 0.45, zeta: 0.8 },
} as const;

/** Close enough to rest that the last step of a CSS curve cannot be seen. */
const REST_TOLERANCE = 0.002;
const EASING_STOPS = 20;
const STEP_S = 1 / 120;

/**
 * Where a spring released at 0 toward 1 stands after `t` seconds: the closed form of
 * x'' + c x' + k x = k with k = (2π/response)² and c = 4πζ/response, for damping up to critical.
 */
export function springAt(response: number, zeta: number, t: number): number {
  if (!(response > 0) || !(zeta > 0) || zeta > 1 || !(t >= 0)) {
    throw new RangeError(`Not a spring this file can solve: response ${response}, damping ${zeta}, time ${t}`);
  }
  const omega = (2 * Math.PI) / response;
  if (zeta === 1) return 1 - Math.exp(-omega * t) * (1 + omega * t);
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * t) * (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t));
}

/** How far from rest the spring can still be at `t`: the decaying envelope of its motion. */
function envelope(response: number, zeta: number, t: number): number {
  const omega = (2 * Math.PI) / response;
  if (zeta === 1) return Math.exp(-omega * t) * (1 + omega * t);
  return Math.exp(-zeta * omega * t) / Math.sqrt(1 - zeta * zeta);
}

/** The time after which the spring stays within `tolerance` of rest, in milliseconds, to the nearest 1/120 s. */
export function settleMs(response: number, zeta: number, tolerance: number): number {
  springAt(response, zeta, 0);
  if (!(tolerance > 0) || tolerance >= 1) throw new RangeError(`A settle tolerance lies between 0 and 1, received ${tolerance}`);
  let steps = 0;
  while (envelope(response, zeta, steps * STEP_S) > tolerance) steps += 1;
  return steps * STEP_S * 1000;
}

const round = (value: number): number => Math.round(value * 10000) / 10000;

/** The spring as a CSS easing and the duration that goes with it. */
export function springEasing(response: number, zeta: number): { readonly easing: string; readonly ms: number } {
  const ms = settleMs(response, zeta, REST_TOLERANCE);
  const inner = Array.from({ length: EASING_STOPS - 1 }, (_, i) => round(springAt(response, zeta, ((i + 1) / EASING_STOPS) * (ms / 1000))));
  return { easing: `linear(${[0, ...inner, 1].join(', ')})`, ms };
}

/**
 * What a screen is, for the purpose of swapping its text: a new key fades the old words out
 * and the new ones in. A word that comes and goes inside one screen (the privacy note, a hint,
 * the dimming of a verdict) is not part of the key, so the screen around it does not blink.
 */
export function swapKey(model: ScreenModel): string {
  const scope = `${model.lang}|${model.screen}`;
  switch (model.layout) {
    case 'verdict':
      return `${scope}|${model.entryId}|${model.rest ?? ''}`;
    case 'question':
      return `${scope}|${model.questionId}`;
    case 'sealed':
      return `${scope}|${model.time}|${model.chip?.text ?? ''}`;
    case 'source':
      return `${scope}|${model.topic}|${model.governing?.text ?? ''}|${model.evidence.map((row) => row.url).join(' ')}|${model.routes.length}`;
    case 'gate':
      return `${scope}|${model.title}`;
    case 'home':
    case 'sense':
    case 'start':
    case 'watch':
    case 'handover':
    case 'type':
      return scope;
    default:
      return assertNever(model);
  }
}
