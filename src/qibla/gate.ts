/**
 * The qibla gate (spec section 6.3): turns location and compass readings into the one
 * observation `decide` sees, `aligned` or `unsettled`.
 *
 * Pure. The caller owns the clock and passes `now` in, and every call returns a new state.
 * Every threshold is a PROPOSAL of the spec built on T C.4, named once below.
 *
 * What is trusted is the phone's own claim and its steadiness, never its accuracy: iOS says how
 * far its heading may be off (`webkitCompassAccuracy`), Android says nothing, so there the gate
 * can only measure how still the heading is. `accuracy` in the result records which of the two
 * the gate could use, because the source view has to say so after an estimate.
 */
import type { CompassAccuracy, QiblaObservation } from '../contract';
import { angularDifference, qiblaBearing, type Coordinates } from './bearing';
import { headingFromOrientation, type OrientationReading } from './heading';

/** Aligned means the qibla lies within this many degrees of where the phone points. */
const ALIGN_BAND_DEG = 5;
/** Once a hold has started it survives drift up to here and breaks above it. */
const BREAK_DEG = 8;
/** How long the phone must stay inside the band. */
const HOLD_MS = 800;
/** Readings must cover at least this long before the heading counts as evidence. */
const MIN_READING_MS = 500;
/** The window the steadiness of an Android heading is measured over. */
const STEADY_WINDOW_MS = 1000;
/** Largest circular standard deviation of heading over that window, degrees. */
const MAX_STEADY_DEG = 3;
/** The phone counts as flat only while beta and gamma are inside this many degrees. */
const FLAT_LIMIT_DEG = 30;
/** Without an aligned hold by then, the person gets the question instead. */
const GIVE_UP_MS = 12_000;
/** A reading older than this is no longer evidence that the phone is still where it was. */
const STALE_MS = 500;

/** Malaysia, where v1 ships no declination model (T C.4 found the correction ignorable there). */
const REGION = { latitude: { min: 0.5, max: 7.5 }, longitude: { min: 99, max: 120 } } as const;

export type QiblaInput =
  | { readonly kind: 'location'; readonly position: Coordinates }
  /** `compassAccuracy` is iOS `webkitCompassAccuracy` in degrees, null where the phone has none. */
  | { readonly kind: 'orientation'; readonly reading: OrientationReading; readonly compassAccuracy: number | null }
  /** Time passing with no new reading: lets the gate give up and notice a stalled sensor. */
  | { readonly kind: 'tick' };

interface HeadingSample {
  readonly at: number;
  readonly heading: number;
}

export interface QiblaGateState {
  readonly startedAt: number;
  /** Degrees clockwise from north, once a position inside the region is known. */
  readonly bearing: number | null;
  /** Headings of the last STEADY_WINDOW_MS, oldest first. */
  readonly samples: readonly HeadingSample[];
  readonly lastReadingAt: number | null;
  readonly lastHeading: number | null;
  /** Whether the last reading was flat enough. */
  readonly flat: boolean;
  /** The last reading carried an iOS compass heading, so the phone's declared accuracy applies. */
  readonly declares: boolean;
  readonly compassAccuracy: number | null;
  readonly sawAccuracy: boolean;
  readonly alignedSince: number | null;
  /** Once set the gate is finished and never changes again. */
  readonly settled: QiblaObservation | null;
}

export interface QiblaGateResult {
  readonly state: QiblaGateState;
  /** Null until the gate settles either way, then the same observation on every call. */
  readonly observation: QiblaObservation | null;
  /** `angularDifference(bearing, heading)`, null while there is no bearing or no heading. */
  readonly deltaDeg: number | null;
  /** False once there is evidence against the compass: shows the figure-of-eight hint. */
  readonly trusted: boolean;
  readonly accuracy: CompassAccuracy;
}

export function initialQiblaGate(now: number): QiblaGateState {
  return {
    startedAt: now,
    bearing: null,
    samples: [],
    lastReadingAt: null,
    lastHeading: null,
    flat: false,
    declares: false,
    compassAccuracy: null,
    sawAccuracy: false,
    alignedSince: null,
    settled: null,
  };
}

const UNSETTLED: QiblaObservation = { check: 'qibla', kind: 'unsettled' };
const ALIGNED: QiblaObservation = { check: 'qibla', kind: 'aligned' };

/** A mean vector shorter than this points nowhere: the headings are spread all round the circle. */
const NO_DIRECTION = 1e-9;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

/**
 * Circular standard deviation in degrees, sqrt(-2 ln R) with R the length of the mean unit
 * vector. It does not care where the 0 to 360 seam falls. Matches the ordinary standard
 * deviation for a tight spread.
 */
export function circularStdDeg(headings: readonly number[]): number {
  if (headings.length === 0) return Number.POSITIVE_INFINITY;
  const sin = headings.reduce((sum, h) => sum + Math.sin(toRadians(h)), 0) / headings.length;
  const cos = headings.reduce((sum, h) => sum + Math.cos(toRadians(h)), 0) / headings.length;
  const resultant = Math.min(1, Math.hypot(sin, cos));
  if (resultant < NO_DIRECTION) return Number.POSITIVE_INFINITY;
  // Math.abs: a resultant of exactly 1 would otherwise give -0.
  return Math.abs(toDegrees(Math.sqrt(-2 * Math.log(resultant))));
}

function inRegion({ latitude, longitude }: Coordinates): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= REGION.latitude.min &&
    latitude <= REGION.latitude.max &&
    longitude >= REGION.longitude.min &&
    longitude <= REGION.longitude.max
  );
}

function isFlat({ beta, gamma }: OrientationReading): boolean {
  return beta !== null && gamma !== null && Math.abs(beta) <= FLAT_LIMIT_DEG && Math.abs(gamma) <= FLAT_LIMIT_DEG;
}

function takeLocation(state: QiblaGateState, position: Coordinates): QiblaGateState {
  if (!inRegion(position)) return { ...state, settled: UNSETTLED };
  return { ...state, bearing: qiblaBearing(position) };
}

function takeOrientation(
  state: QiblaGateState,
  reading: OrientationReading,
  compassAccuracy: number | null,
  now: number,
): QiblaGateState {
  const { heading, posture } = headingFromOrientation(reading);
  // No earth-referenced heading is no evidence: the phone is not telling us where it points.
  if (heading === null) return state;
  const declares = typeof reading.webkitCompassHeading === 'number' && Number.isFinite(reading.webkitCompassHeading);
  const fresh = state.lastReadingAt !== null && now - state.lastReadingAt <= STALE_MS;
  const kept = fresh ? state.samples.filter((sample) => now - sample.at <= STEADY_WINDOW_MS) : [];
  const declared = declares && compassAccuracy !== null && Number.isFinite(compassAccuracy) && compassAccuracy >= 0;
  return {
    ...state,
    samples: [...kept, { at: now, heading }],
    lastReadingAt: now,
    lastHeading: heading,
    flat: posture === 'flat' && isFlat(reading),
    declares,
    compassAccuracy,
    sawAccuracy: state.sawAccuracy || declared,
  };
}

interface Judgement {
  readonly trusted: boolean;
  /** Trusted, flat and read for long enough: only then does a hold count. */
  readonly ok: boolean;
}

function judge(state: QiblaGateState, fresh: boolean): Judgement {
  const first = state.samples[0];
  const last = state.samples[state.samples.length - 1];
  if (!fresh || first === undefined || last === undefined) return { trusted: true, ok: false };
  const enough = last.at - first.at >= MIN_READING_MS;
  if (state.declares) {
    const accuracy = state.compassAccuracy;
    const trusted = accuracy !== null && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= ALIGN_BAND_DEG;
    return { trusted, ok: trusted && enough && state.flat };
  }
  const trusted = !enough || circularStdDeg(state.samples.map((sample) => sample.heading)) <= MAX_STEADY_DEG;
  return { trusted, ok: trusted && enough && state.flat };
}

function accuracyOf(state: QiblaGateState): CompassAccuracy {
  if (state.sawAccuracy) return 'declared';
  return state.lastHeading === null ? 'unread' : 'undeclared';
}

function resultOf(state: QiblaGateState, trusted: boolean): QiblaGateResult {
  const deltaDeg =
    state.bearing !== null && state.lastHeading !== null ? angularDifference(state.bearing, state.lastHeading) : null;
  return { state, observation: state.settled, deltaDeg, trusted, accuracy: accuracyOf(state) };
}

/** The hold starts inside the band, survives to the break angle, and ends the moment the gate stops being ok. */
function holdOf(since: number | null, deltaDeg: number | null, ok: boolean, now: number): number | null {
  if (!ok || deltaDeg === null) return null;
  const off = Math.abs(deltaDeg);
  if (since !== null) return off <= BREAK_DEG ? since : null;
  return off <= ALIGN_BAND_DEG ? now : null;
}

export function reduceQibla(state: QiblaGateState, input: QiblaInput, now: number): QiblaGateResult {
  if (state.settled !== null) return resultOf(state, true);

  let next: QiblaGateState = state;
  if (input.kind === 'location') next = takeLocation(next, input.position);
  else if (input.kind === 'orientation') next = takeOrientation(next, input.reading, input.compassAccuracy, now);
  if (next.settled !== null) return resultOf(next, true);

  const fresh = next.lastReadingAt !== null && now - next.lastReadingAt <= STALE_MS;
  const stale: QiblaGateState = fresh ? next : { ...next, samples: [] };
  const { trusted, ok } = judge(stale, fresh);
  const withDelta = resultOf(stale, trusted);
  const alignedSince = holdOf(stale.alignedSince, withDelta.deltaDeg, ok, now);
  const held: QiblaGateState = { ...stale, alignedSince };

  if (alignedSince !== null && now - alignedSince >= HOLD_MS) {
    return resultOf({ ...held, settled: ALIGNED }, trusted);
  }
  if (now - held.startedAt >= GIVE_UP_MS) return resultOf({ ...held, settled: UNSETTLED }, trusted);
  return resultOf(held, trusted);
}
