/**
 * The fixed-step engine under `poseAt` and under the live door: a set of named channels,
 * each a number that a plan moves with springs and ramps. One call to `advance` is one step
 * of 1/120 s. Both callers step through this file, which is why a frozen shot and the live
 * motion cannot differ.
 */
import { SPRING_STEP_S, stepSpring, stepsOfMs } from './spring';
import type { Spring } from './motion';

export const CHANNELS = [
  'leaf',
  'bolt',
  /** Round 19: the second bar, which on a stop makes the bolt's moves a beat behind it (motion.ts `PHASES.stop.trail`). */
  'boltTrail',
  'arm',
  'fire',
  'beyond',
  'spill',
  /** Cook round 56: the share of the light beyond that is a scanned proceed's corridor (contract `DoorPose.corridor`). */
  'corridor',
  'env',
  'sun',
  'recoil',
  'yaw',
  'tipX',
  'tipZ',
  'view',
  'food',
  'prayer',
  'qibla',
  'daily',
  'dissolve',
  /** Round 26: the token standing proud of its seat while a question is open, 0 seated to 1 (poses.ts `DoorFrame.proud`). */
  'proud',
] as const;
export type Channel = (typeof CHANNELS)[number];

/** A stop a part ends against. `bounce` is the share of its speed it keeps: 0 stops it dead. */
export interface Limit {
  readonly min?: number;
  readonly max?: number;
  readonly bounce: number;
}

export interface RestBand {
  readonly x: number;
  readonly v: number;
}

export type Move =
  | { readonly kind: 'spring'; readonly target: number; readonly spring: Spring; readonly rest: RestBand; readonly limit?: Limit }
  /** A straight run from wherever the channel is to `to`, over a number of steps. Zero steps sets it at once. */
  | { readonly kind: 'ramp'; readonly to: number; readonly steps: number }
  /**
   * A part dropping onto its stop under a steady pull: it gathers speed all the way, strikes
   * `target`, comes off it with `bounce` of its speed and drops back, until a rebound is too
   * small to see. This is what gives a slam and a seat their weight; a spring arrives slowest.
   */
  | { readonly kind: 'fall'; readonly target: number; readonly accel: number; readonly bounce: number; readonly rest: RestBand };

export interface Segment {
  /** The step at which this move takes over the channel. */
  readonly at: number;
  readonly move: Move;
}

export interface Track {
  readonly x: number;
  readonly v: number;
  /** Where the channel was when its active segment took over: the start of a ramp. */
  readonly from: number;
  /** Index of the segment in charge, or -1 before the first one starts. */
  readonly active: number;
}

export type Tracks = Readonly<Record<Channel, Track>>;
export type Plan = Readonly<Record<Channel, readonly Segment[]>>;
export type Values = Readonly<Record<Channel, number>>;

export const springTo = (atMs: number, target: number, spring: Spring, rest: RestBand, limit?: Limit): Segment => ({
  at: stepsOfMs(atMs),
  move: limit === undefined ? { kind: 'spring', target, spring, rest } : { kind: 'spring', target, spring, rest, limit },
});

export const rampTo = (atMs: number, to: number, runMs: number): Segment => ({
  at: stepsOfMs(atMs),
  move: { kind: 'ramp', to, steps: stepsOfMs(runMs) },
});

/** A fall: `accel` in units per second squared toward `target`, which is also the stop it lands on. */
export const fallTo = (atMs: number, target: number, accel: number, bounce: number, rest: RestBand): Segment => ({
  at: stepsOfMs(atMs),
  move: { kind: 'fall', target, accel, bounce, rest },
});

/**
 * A ramp that starts on the step the ramp before it ends. Two offsets rounded to steps on
 * their own could overlap by a step, and the second would cut the first short of its stop.
 */
export function rampAfter(previous: Segment, to: number, runMs: number): Segment {
  const run = previous.move.kind === 'ramp' ? previous.move.steps : 0;
  return { at: previous.at + run, move: { kind: 'ramp', to, steps: stepsOfMs(runMs) } };
}

export const trackAt = (x: number): Track => ({ x, v: 0, from: x, active: -1 });

function fromEntries<T>(value: (channel: Channel) => T): Readonly<Record<Channel, T>> {
  return Object.fromEntries(CHANNELS.map((channel) => [channel, value(channel)])) as Record<Channel, T>;
}

export const tracksAt = (values: Values): Tracks => fromEntries((channel) => trackAt(values[channel]));
export const valuesOf = (tracks: Tracks): Values => fromEntries((channel) => tracks[channel].x);
export const emptyPlan = (): Plan => fromEntries(() => []);
export const planOf = (segments: Partial<Record<Channel, readonly Segment[]>>): Plan => fromEntries((channel) => segments[channel] ?? []);

/** Moves every segment of a plan later by a number of steps. */
export const delayPlan = (plan: Plan, steps: number): Plan =>
  fromEntries((channel) => plan[channel].map((segment) => ({ ...segment, at: segment.at + steps })));

/** The segment in charge at a step: the last one that has started. */
function activeAt(segments: readonly Segment[], step: number): number {
  let active = -1;
  segments.forEach((segment, i) => {
    if (segment.at <= step) active = i;
  });
  return active;
}

function against(limit: Limit | undefined, x: number, v: number): { readonly x: number; readonly v: number } {
  if (limit === undefined) return { x, v };
  if (limit.max !== undefined && x > limit.max) return { x: limit.max - (x - limit.max) * limit.bounce, v: -v * limit.bounce };
  if (limit.min !== undefined && x < limit.min) return { x: limit.min + (limit.min - x) * limit.bounce, v: -v * limit.bounce };
  return { x, v };
}

/** One channel, one step: the step that covers the time from `step` to `step + 1`. */
export function advanceTrack(track: Track, segments: readonly Segment[], step: number): Track {
  const active = activeAt(segments, step);
  const segment = segments[active];
  if (segment === undefined) return track;
  const from = active === track.active ? track.from : track.x;
  const { move } = segment;
  if (move.kind === 'ramp') {
    const done = step + 1 - segment.at;
    const share = move.steps <= 0 ? 1 : Math.min(1, done / move.steps);
    return { x: share >= 1 ? move.to : from + (move.to - from) * share, v: 0, from, active };
  }
  if (move.kind === 'fall') return fallStep(track, move, from, active);
  const stepped = stepSpring({ x: track.x, v: track.v }, move.target, move.spring.response, move.spring.zeta, SPRING_STEP_S);
  const held = against(move.limit, stepped.x, stepped.v);
  const resting = Math.abs(held.x - move.target) < move.rest.x && Math.abs(held.v) < move.rest.v;
  return resting ? { x: move.target, v: 0, from, active } : { x: held.x, v: held.v, from, active };
}

/** One fixed step of a fall. The pull is toward the stop from the side the part started on. */
function fallStep(track: Track, move: Extract<Move, { kind: 'fall' }>, from: number, active: number): Track {
  const side = move.target >= from ? 1 : -1;
  const v = track.v + side * move.accel * SPRING_STEP_S;
  const x = track.x + v * SPRING_STEP_S;
  const struck = (x - move.target) * side > 0;
  const held = struck ? { x: move.target - (x - move.target) * move.bounce, v: -v * move.bounce } : { x, v };
  // A rebound the pull takes back within two steps is no rebound: the part has seated.
  const seated = struck && Math.abs(held.v) < 2 * move.accel * SPRING_STEP_S;
  const resting = seated || (Math.abs(held.x - move.target) < move.rest.x && Math.abs(held.v) < move.rest.v);
  return resting ? { x: move.target, v: 0, from, active } : { x: held.x, v: held.v, from, active };
}

/** True once the last move of a channel has finished and nothing waits behind it. */
export function trackSettled(track: Track, segments: readonly Segment[], step: number): boolean {
  const last = segments.length - 1;
  const segment = segments[last];
  if (segment === undefined) return true;
  if (track.active !== last) return false;
  if (segment.move.kind === 'ramp') return step >= segment.at + segment.move.steps;
  return track.x === segment.move.target && track.v === 0;
}

export function advanceTracks(tracks: Tracks, plan: Plan, step: number): Tracks {
  return fromEntries((channel) => advanceTrack(tracks[channel], plan[channel], step));
}

export function tracksSettled(tracks: Tracks, plan: Plan, step: number): boolean {
  return CHANNELS.every((channel) => trackSettled(tracks[channel], plan[channel], step));
}

/**
 * Every channel a share of the way from one step to the next, for drawing between steps. Only the value drawn is
 * blended: the tracks a simulation keeps and steps on from are always whole steps.
 */
export function blendTracks(from: Tracks, to: Tracks, share: number): Tracks {
  return fromEntries((channel) => ({ ...from[channel], x: from[channel].x + (to[channel].x - from[channel].x) * share }));
}

/**
 * A new plan laid over a running one. A channel the new plan moves starts afresh from where
 * it is, keeping its speed. A channel the new plan leaves alone carries on with what it was
 * doing, which is what lets a hint finish while another part is redirected.
 */
export function overlay(tracks: Tracks, running: Plan, next: Plan): { readonly tracks: Tracks; readonly plan: Plan } {
  return {
    tracks: fromEntries((channel) => (next[channel].length > 0 ? { ...tracks[channel], active: -1 } : tracks[channel])),
    plan: fromEntries((channel) => (next[channel].length > 0 ? next[channel] : running[channel])),
  };
}
