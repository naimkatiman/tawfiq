/**
 * Names the posture in one inference of the pose model.
 *
 * The decision rests on two heights, the hips and the shoulders above the floor line, measured
 * against the person's own standing size. Heights survive a turned view and loose clothing,
 * where the knee angle does not (research T A.9), so the knee is only ever a veto, used when a
 * whole leg can be seen. The bands leave gaps between them on purpose: a body between two
 * postures is `unknown`, and the counter keeps the last posture that held.
 *
 * Nothing here has been run against a recording of a prayer. Every threshold is a PROPOSAL
 * from research T A.7 and no accuracy figure exists (spec U11).
 */
import type { PostureSample } from './counter';
import { angleAt, legOf, tiltFromVertical, torsoOf, type Landmarks } from './landmarks';

/**
 * The person's own measure, taken while they stand still at the framing check. All three are
 * in image heights and hold only while the camera stays where it was.
 */
export interface Calibration {
  /**
   * Image y of the ankles while standing: the floor line under the person. Heights are taken
   * from this line and not from the ankles of the moment, because a kneeling body hides its
   * ankles and the model then guesses them.
   */
  readonly floorY: number;
  /** Shoulder to ankle while standing. One unit of height. */
  readonly bodyLen: number;
  /** Hip to shoulder while standing. */
  readonly torsoLen: number;
}

/**
 * Starting values of research T A.7, tilts and knee angles in degrees, heights as a share of
 * `bodyLen`. One value differs from the research: see `prostrating.maxHipHeight`.
 */
export const POSTURE_THRESHOLDS = {
  /** Under this mean visibility of the torso landmarks no posture is named. */
  minMeanVisibility: 0.6,
  standing: { maxTilt: 25, minKnee: 155, minHipHeight: 0.45 },
  bowing: { minTilt: 55, maxTilt: 115, minKnee: 145, minHipHeight: 0.4 },
  prostrating: {
    /**
     * The research has 0.35, measured up from the ankles of the moment, which lie some way off
     * the floor when the toes are tucked under. Measured from the standing floor line the same
     * hips read up to 0.08 higher, and a long-legged body on its knees reaches 0.35.
     */
    maxHipHeight: 0.4,
    maxShoulderHeight: 0.25,
    maxKnee: 110,
  },
  sitting: { maxHipHeight: 0.3, maxTilt: 35, minShoulderHeight: 0.3 },
} as const;

const toDegrees = (radians: number): number => (radians * 180) / Math.PI;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

function assertCalibration(calibration: Calibration): void {
  const { floorY, bodyLen, torsoLen } = calibration;
  const usable = Number.isFinite(floorY) && Number.isFinite(bodyLen) && Number.isFinite(torsoLen);
  if (!usable || bodyLen <= 0 || torsoLen <= 0 || torsoLen >= bodyLen) {
    throw new RangeError(`Calibration is not a standing body: ${JSON.stringify(calibration)}`);
  }
}

interface Features {
  /** Hips above the floor line, as a share of standing shoulder height. About 0.6 standing. */
  readonly hipHeight: number;
  /** Shoulders above the floor line. 1 standing. */
  readonly shoulderHeight: number;
  /** Lean of the torso as drawn in the image. Null when the shoulders sit exactly on the hips. */
  readonly drawnTilt: number | null;
  /**
   * Lean of the torso worked out from how much of its standing length still shows as height.
   * A view from the front or the back flattens a bow in the image and leaves this unchanged.
   */
  readonly heightTilt: number;
  /** Angle at the knee, when one whole leg can be seen. */
  readonly knee: number | null;
}

function measure(landmarks: Landmarks, calibration: Calibration): { readonly features: Features; readonly visibility: number } | null {
  const torso = torsoOf(landmarks);
  if (torso === null) return null;
  const leg = legOf(landmarks);
  const rise = torso.hip.y - torso.shoulder.y;
  return {
    visibility: torso.visibility,
    features: {
      hipHeight: (calibration.floorY - torso.hip.y) / calibration.bodyLen,
      shoulderHeight: (calibration.floorY - torso.shoulder.y) / calibration.bodyLen,
      drawnTilt: tiltFromVertical(torso.hip, torso.shoulder),
      heightTilt: toDegrees(Math.acos(clamp(rise / calibration.torsoLen, -1, 1))),
      knee: leg === null ? null : angleAt(leg.knee, leg.hip, leg.ankle),
    },
  };
}

/** A knee that cannot be measured passes: cloth over the legs must not stop a posture being named. */
const kneeAtLeast = (knee: number | null, degrees: number): boolean => knee === null || knee > degrees;
const kneeAtMost = (knee: number | null, degrees: number): boolean => knee === null || knee < degrees;

function nameOf(features: Features): PostureSample['posture'] {
  const { hipHeight, shoulderHeight, drawnTilt, heightTilt, knee } = features;
  const { standing, bowing, prostrating, sitting } = POSTURE_THRESHOLDS;
  // The larger of the two leans is the true one: turning the body can only flatten the drawn lean.
  const lean = Math.max(drawnTilt ?? 0, heightTilt);

  const drawnUpright = drawnTilt !== null && drawnTilt < standing.maxTilt;
  // A bow seen from the front is drawn upright too. Its lost height gives it away.
  if (drawnUpright && heightTilt < bowing.minTilt && kneeAtLeast(knee, standing.minKnee) && hipHeight > standing.minHipHeight) {
    return 'standing';
  }
  if (lean > bowing.minTilt && lean < bowing.maxTilt && kneeAtLeast(knee, bowing.minKnee) && hipHeight > bowing.minHipHeight) {
    return 'bowing';
  }
  if (
    hipHeight < prostrating.maxHipHeight &&
    shoulderHeight < prostrating.maxShoulderHeight &&
    kneeAtMost(knee, prostrating.maxKnee)
  ) {
    return 'prostrating';
  }
  if (
    hipHeight < sitting.maxHipHeight &&
    drawnTilt !== null &&
    drawnTilt < sitting.maxTilt &&
    shoulderHeight > sitting.minShoulderHeight
  ) {
    return 'sitting';
  }
  return 'unknown';
}

/**
 * `landmarks` is null when the model found nobody. `timeMs` is the clock of the frame, the
 * one `reducePrayer` orders its samples by.
 */
export function classifyPosture(landmarks: Landmarks | null, calibration: Calibration, timeMs: number): PostureSample {
  assertCalibration(calibration);
  if (!Number.isFinite(timeMs)) throw new RangeError(`Sample time ${timeMs} is not a number`);

  const measured = landmarks === null ? null : measure(landmarks, calibration);
  if (measured === null) return { posture: 'unknown', confidence: 0, timeMs };

  const confidence = clamp(measured.visibility, 0, 1);
  if (confidence < POSTURE_THRESHOLDS.minMeanVisibility) return { posture: 'unknown', confidence, timeMs };
  return { posture: nameOf(measured.features), confidence, timeMs };
}
