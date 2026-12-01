/**
 * The framing check of screen S10: is this view good enough to watch a prayer from?
 *
 * Four conditions, each of which closes the door leaves by a quarter: the whole body is in
 * view, the body is side-on, the frame is bright enough, and the person holds still. When all
 * four have held for a second the check is passed, for good, and the standing body of that
 * second becomes the measure every later posture is read against.
 *
 * Every threshold here is a PROPOSAL. None was tuned on a phone or on a recording.
 */
import type { FramingCount, FramingHint } from '../contract';
import {
  JOINT_INDEX,
  MIN_LANDMARK_VISIBILITY,
  NOSE_INDEX,
  SIDES,
  angleAt,
  distance,
  jointOf,
  landmarkAt,
  legOf,
  tiltFromVertical,
  torsoOf,
  type Landmarks,
  type Point,
  type Torso,
} from './landmarks';
import { POSTURE_THRESHOLDS, type Calibration } from './posture';

/** A switch with two thresholds: harder to turn on than to keep on, so a value near the line does not flicker. */
interface Band {
  readonly enter: number;
  readonly keep: number;
}

export interface FramingConfig {
  /** All four conditions must hold this long (spec S10). */
  readonly holdMs: number;
  /** The hold must be seen in at least this many samples, so two far-apart glimpses do not pass. */
  readonly minHoldSamples: number;
  /**
   * A gap between samples longer than this is blind time and starts the hold again. It has to
   * outlast the pause inference takes while the leaves travel, about 350 ms (spec 3.4, S10).
   */
  readonly maxSampleGapMs: number;
  /** Landmark visibility needed to start seeing the body (research T A.7), and to go on seeing it. */
  readonly visibility: Band;
  /** Clear space between the body and every edge of the frame, in image heights. */
  readonly frameMargin: number;
  /** A standing body shorter than this, shoulder to ankle in image heights, is too far away to measure. */
  readonly minBodyLen: number;
  /**
   * Clear frame needed ahead of the ankles for the prostration, in standing shoulder-to-ankle
   * lengths. A shank, a trunk and a head laid end to end come to about 0.75 of one.
   */
  readonly prostrationReach: number;
  /** Shoulder width over torso length as drawn: about 0.9 face-on, 0 in profile. 0.5 is some 56 degrees from face-on. */
  readonly sideOn: Band;
  /** Mean luma of the frame, 0 to 1. */
  readonly luma: Band;
  /** The torso may drift this far, in torso lengths, and must have stayed inside that for `dwellMs`. */
  readonly still: { readonly tolerance: number; readonly dwellMs: number };
  /** A condition must have failed this long before its hint shows, so a person walking into place sees none. */
  readonly hintDwellMs: number;
}

export const DEFAULT_FRAMING_CONFIG: FramingConfig = {
  holdMs: 1000,
  minHoldSamples: 4,
  maxSampleGapMs: 600,
  visibility: { enter: 0.6, keep: MIN_LANDMARK_VISIBILITY },
  frameMargin: 0.04,
  minBodyLen: 0.25,
  prostrationReach: 0.8,
  sideOn: { enter: 0.5, keep: 0.6 },
  luma: { enter: 0.25, keep: 0.2 },
  still: { tolerance: 0.15, dwellMs: 400 },
  hintDwellMs: 1200,
};

export interface FramingConditions {
  /** The whole standing body is in the frame, large enough, with room ahead of it to prostrate. */
  readonly visible: boolean;
  readonly sideOn: boolean;
  readonly bright: boolean;
  readonly still: boolean;
}

/** Running sums of the standing body over the hold. Their means become the calibration. */
interface Tally {
  readonly samples: number;
  readonly floorY: number;
  readonly shoulderY: number;
  readonly hipY: number;
}

export interface FramingState {
  readonly conditions: FramingConditions;
  /** How many of the four hold now. */
  readonly met: FramingCount;
  /** The one hint to show, or none. */
  readonly hint: FramingHint | null;
  /** True once all four held for the full second. It never turns false again. */
  readonly ready: boolean;
  /** The standing body of the second that passed. Null until `ready`. */
  readonly calibration: Calibration | null;
  /** Time of the last sample. Null before the first. */
  readonly lastMs: number | null;
  /** The last brightness sample. Null before the first. */
  readonly luma: number | null;
  /** Since when all four have held without a break. */
  readonly heldSinceMs: number | null;
  readonly tally: Tally;
  /** Where the torso was when it last moved, and when that was. */
  readonly anchor: Point | null;
  readonly anchorSinceMs: number | null;
  /** Since when the frame has been dark, and the stance face-on, for the hint dwell. */
  readonly darkSinceMs: number | null;
  readonly frontalSinceMs: number | null;
}

const EMPTY_TALLY: Tally = { samples: 0, floorY: 0, shoulderY: 0, hipY: 0 };

export function initialFramingState(): FramingState {
  return {
    conditions: { visible: false, sideOn: false, bright: false, still: false },
    met: 0,
    hint: null,
    ready: false,
    calibration: null,
    lastMs: null,
    luma: null,
    heldSinceMs: null,
    tally: EMPTY_TALLY,
    anchor: null,
    anchorSinceMs: null,
    darkSinceMs: null,
    frontalSinceMs: null,
  };
}

const staysAbove = (was: boolean, value: number, band: Band): boolean => value >= (was ? band.keep : band.enter);
const staysBelow = (was: boolean, value: number, band: Band): boolean => value <= (was ? band.keep : band.enter);

interface StandingBody {
  readonly floorY: number;
  readonly shoulderY: number;
  readonly hipY: number;
}

/**
 * The first condition: a whole body, standing, inside the frame, large enough, with room for
 * the prostration. A joint counts as seen when its better side is; side-on, the far side is
 * hidden behind the near one and asking for both would never pass.
 */
function standingBody(landmarks: Landmarks, minVisibility: number, config: FramingConfig): StandingBody | null {
  const nose = landmarkAt(landmarks, NOSE_INDEX, minVisibility);
  const torso = torsoOf(landmarks, minVisibility);
  const leg = legOf(landmarks, minVisibility);
  const ankle = jointOf(landmarks, 'ankle', minVisibility);
  if (nose === null || torso === null || leg === null || ankle === null) return null;

  // The check is also the calibration, so the body has to be upright on straight legs.
  const tilt = tiltFromVertical(torso.hip, torso.shoulder);
  const knee = angleAt(leg.knee, leg.hip, leg.ankle);
  const { standing } = POSTURE_THRESHOLDS;
  if (tilt === null || tilt >= standing.maxTilt || knee === null || knee <= standing.minKnee) return null;

  const bodyLen = ankle.y - torso.shoulder.y;
  if (bodyLen < config.minBodyLen) return null;

  const parts: readonly Point[] = [nose, torso.shoulder, torso.hip, leg.knee, ankle];
  const inFrame = parts.every(
    (part) =>
      part.x >= config.frameMargin &&
      part.x <= landmarks.width - config.frameMargin &&
      part.y >= config.frameMargin &&
      part.y <= 1 - config.frameMargin,
  );
  if (!inFrame) return null;

  // The nose leads the shoulders toward wherever the person faces, and the prostration goes that way.
  const facesRight = nose.x >= torso.shoulder.x;
  const roomAhead = facesRight ? landmarks.width - ankle.x : ankle.x;
  if (roomAhead < config.prostrationReach * bodyLen) return null;

  return { floorY: ankle.y, shoulderY: torso.shoulder.y, hipY: torso.hip.y };
}

/**
 * Shoulder width over torso length, both as drawn (research T A.9). The far shoulder is read
 * wherever the model puts it, seen or not: in profile it lands behind the near one, and that
 * is the signal. Null when the model gives it no position at all.
 */
function shoulderSpread(landmarks: Landmarks, torso: Torso): number | null {
  const shoulders = SIDES.flatMap((side) => {
    const shoulder = landmarkAt(landmarks, JOINT_INDEX.shoulder[side], 0);
    return shoulder === null ? [] : [shoulder];
  });
  const [first, second] = shoulders;
  const length = distance(torso.hip, torso.shoulder);
  if (first === undefined || second === undefined || length === 0) return null;
  return distance(first, second) / length;
}

const COUNTS: readonly FramingCount[] = [0, 1, 2, 3, 4];
const ALL_MET: FramingCount = 4;

function countOf(conditions: FramingConditions): FramingCount {
  const held = [conditions.visible, conditions.sideOn, conditions.bright, conditions.still].filter(Boolean).length;
  return COUNTS[held] ?? 0;
}

function calibrationOf(tally: Tally): Calibration {
  const floorY = tally.floorY / tally.samples;
  const shoulderY = tally.shoulderY / tally.samples;
  const hipY = tally.hipY / tally.samples;
  return { floorY, bodyLen: floorY - shoulderY, torsoLen: hipY - shoulderY };
}

function assertInputs(state: FramingState, luma: number | null, now: number): void {
  if (!Number.isFinite(now) || (state.lastMs !== null && now < state.lastMs)) {
    throw new RangeError(`Sample time ${now} is earlier than the previous sample ${state.lastMs}`);
  }
  if (luma !== null && !(luma >= 0 && luma <= 1)) throw new RangeError(`Luma ${luma} is outside 0 to 1`);
}

/**
 * One tick of the framing check. `landmarks` is null when the model found nobody. `luma` is
 * the mean luma of the frame, or null on a tick that did not sample it, and the last sample
 * then stands. `now` is the clock of the frame, in milliseconds.
 */
export function reduceFraming(
  state: FramingState,
  landmarks: Landmarks | null,
  luma: number | null,
  now: number,
  config: FramingConfig = DEFAULT_FRAMING_CONFIG,
): FramingState {
  assertInputs(state, luma, now);
  if (state.ready) return state;
  const was = state.conditions;

  const lastLuma = luma ?? state.luma;
  const bright = lastLuma !== null && staysAbove(was.bright, lastLuma, config.luma);

  const body =
    landmarks === null ? null : standingBody(landmarks, was.visible ? config.visibility.keep : config.visibility.enter, config);

  // Stance and stillness are read off the torso alone, so they can be judged, and hinted at,
  // while the feet or the head are still out of the frame.
  const torso = landmarks === null ? null : torsoOf(landmarks);
  const spread = landmarks === null || torso === null ? null : shoulderSpread(landmarks, torso);
  const sideOn = torso !== null && (spread === null || staysBelow(was.sideOn, spread, config.sideOn));

  const centre: Point | null =
    torso === null ? null : { x: (torso.shoulder.x + torso.hip.x) / 2, y: (torso.shoulder.y + torso.hip.y) / 2 };
  const moved =
    torso === null ||
    centre === null ||
    state.anchor === null ||
    distance(state.anchor, centre) > config.still.tolerance * distance(torso.hip, torso.shoulder);
  const anchor = moved ? centre : state.anchor;
  const anchorSinceMs = moved ? (centre === null ? null : now) : state.anchorSinceMs;
  const still = anchorSinceMs !== null && now - anchorSinceMs >= config.still.dwellMs;

  const conditions: FramingConditions = { visible: body !== null, sideOn, bright, still };
  const met = countOf(conditions);

  const blind = state.lastMs !== null && now - state.lastMs > config.maxSampleGapMs;
  const holding = met === ALL_MET && body !== null;
  const carriedOn = holding && !blind && state.heldSinceMs !== null;
  const heldSinceMs = holding ? (carriedOn ? state.heldSinceMs : now) : null;
  const before = carriedOn ? state.tally : EMPTY_TALLY;
  const tally: Tally =
    holding && body !== null
      ? {
          samples: before.samples + 1,
          floorY: before.floorY + body.floorY,
          shoulderY: before.shoulderY + body.shoulderY,
          hipY: before.hipY + body.hipY,
        }
      : EMPTY_TALLY;
  const ready = heldSinceMs !== null && now - heldSinceMs >= config.holdMs && tally.samples >= config.minHoldSamples;

  const darkSinceMs = lastLuma !== null && !bright ? (state.darkSinceMs ?? now) : null;
  const frontalSinceMs = torso !== null && !sideOn ? (state.frontalSinceMs ?? now) : null;
  const overdue = (sinceMs: number | null): boolean => sinceMs !== null && now - sinceMs >= config.hintDwellMs;
  // In the dark the landmarks are not to be trusted, so nothing is said about the stance until there is light.
  const hint: FramingHint | null = ready ? null : overdue(darkSinceMs) ? 'light' : bright && overdue(frontalSinceMs) ? 'sideways' : null;

  return {
    conditions,
    met,
    hint,
    ready,
    calibration: ready ? calibrationOf(tally) : null,
    lastMs: now,
    luma: lastLuma,
    heldSinceMs,
    tally,
    anchor,
    anchorSinceMs,
    darkSinceMs,
    frontalSinceMs,
  };
}
