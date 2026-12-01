/**
 * The body as the pose model reports it, and the plane geometry the prayer modules share.
 *
 * Coordinates are in units of the image height, x to the right and y downward, so a distance
 * or an angle measured here is true whatever the shape of the video. The model's own output
 * is normalised per axis, which bends every angle in a portrait frame; `src/prayer/pose.ts`
 * converts once, at the edge.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Landmark extends Point {
  /** The model's likelihood that the landmark is visible in the image, 0 to 1. */
  readonly visibility: number;
}

/** One inference of the pose model. */
export interface Landmarks {
  /** The 33 landmarks, in the model's order. */
  readonly points: readonly Landmark[];
  /** Image width over image height: x runs from 0 to this, y from 0 to 1. */
  readonly width: number;
}

export const LANDMARK_COUNT = 33;
export const NOSE_INDEX = 0;

export const SIDES = ['left', 'right'] as const;
export type Side = (typeof SIDES)[number];

export const JOINTS = ['shoulder', 'hip', 'knee', 'ankle'] as const;
export type JointName = (typeof JOINTS)[number];

/** Landmark indices of the pose model (research T A.1). */
export const JOINT_INDEX: Readonly<Record<JointName, Readonly<Record<Side, number>>>> = {
  shoulder: { left: 11, right: 12 },
  hip: { left: 23, right: 24 },
  knee: { left: 25, right: 26 },
  ankle: { left: 27, right: 28 },
};

/** A landmark under this visibility is not used for any measurement (research T A.7). */
export const MIN_LANDMARK_VISIBILITY = 0.5;

const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The landmark at `index` when it is usable: present, finite and visible enough. */
export function landmarkAt(landmarks: Landmarks, index: number, minVisibility = MIN_LANDMARK_VISIBILITY): Landmark | null {
  const point = landmarks.points[index];
  if (point === undefined) return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.visibility)) return null;
  return point.visibility >= minVisibility ? point : null;
}

export function jointOnSide(
  landmarks: Landmarks,
  joint: JointName,
  side: Side,
  minVisibility = MIN_LANDMARK_VISIBILITY,
): Landmark | null {
  return landmarkAt(landmarks, JOINT_INDEX[joint][side], minVisibility);
}

/** The midpoint of several landmarks, carrying their mean visibility. */
export function midpoint(points: readonly Landmark[]): Landmark | null {
  if (points.length === 0) return null;
  return {
    x: mean(points.map((point) => point.x)),
    y: mean(points.map((point) => point.y)),
    visibility: mean(points.map((point) => point.visibility)),
  };
}

/** A joint as one point: the midpoint of both sides, or the one side that can be seen. */
export function jointOf(landmarks: Landmarks, joint: JointName, minVisibility = MIN_LANDMARK_VISIBILITY): Landmark | null {
  const seen = SIDES.map((side) => jointOnSide(landmarks, joint, side, minVisibility)).filter((point) => point !== null);
  return midpoint(seen);
}

export interface Torso {
  readonly shoulder: Point;
  readonly hip: Point;
  /** Mean visibility of the landmarks the two points were made from. */
  readonly visibility: number;
}

/**
 * The torso as a line from hip to shoulder. Both ends come from the same side or from both
 * sides, never one end from each: mixing them would lean the line by half a shoulder width
 * in any view that is not a pure profile.
 */
export function torsoOf(landmarks: Landmarks, minVisibility = MIN_LANDMARK_VISIBILITY): Torso | null {
  const sides = SIDES.flatMap((side) => {
    const shoulder = jointOnSide(landmarks, 'shoulder', side, minVisibility);
    const hip = jointOnSide(landmarks, 'hip', side, minVisibility);
    return shoulder !== null && hip !== null ? [{ shoulder, hip }] : [];
  });
  const shoulder = midpoint(sides.map((side) => side.shoulder));
  const hip = midpoint(sides.map((side) => side.hip));
  if (shoulder === null || hip === null) return null;
  return { shoulder, hip, visibility: (shoulder.visibility + hip.visibility) / 2 };
}

export interface Leg {
  readonly hip: Point;
  readonly knee: Point;
  readonly ankle: Point;
}

/**
 * One whole leg, taken from the side whose worst landmark is the most visible. The knee
 * angle is measured on a single leg because the two legs do different things when sitting.
 */
export function legOf(landmarks: Landmarks, minVisibility = MIN_LANDMARK_VISIBILITY): Leg | null {
  let best: { readonly leg: Leg; readonly worst: number } | null = null;
  for (const side of SIDES) {
    const hip = jointOnSide(landmarks, 'hip', side, minVisibility);
    const knee = jointOnSide(landmarks, 'knee', side, minVisibility);
    const ankle = jointOnSide(landmarks, 'ankle', side, minVisibility);
    if (hip === null || knee === null || ankle === null) continue;
    const worst = Math.min(hip.visibility, knee.visibility, ankle.visibility);
    if (best === null || worst > best.worst) best = { leg: { hip, knee, ankle }, worst };
  }
  return best === null ? null : best.leg;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * How far the line from `from` to `to` leans away from straight up, in degrees: 0 when `to`
 * is directly above `from` in the image, 90 when level with it, 180 when directly below.
 * Null when the two points coincide and the line has no direction.
 */
export function tiltFromVertical(from: Point, to: Point): number | null {
  const across = Math.abs(to.x - from.x);
  const up = from.y - to.y;
  if (across === 0 && up === 0) return null;
  return toDegrees(Math.atan2(across, up));
}

/** The angle at `vertex` between the lines to `a` and to `b`, in degrees. 180 is a straight limb. */
export function angleAt(vertex: Point, a: Point, b: Point): number | null {
  const toA = { x: a.x - vertex.x, y: a.y - vertex.y };
  const toB = { x: b.x - vertex.x, y: b.y - vertex.y };
  const lengths = Math.hypot(toA.x, toA.y) * Math.hypot(toB.x, toB.y);
  if (lengths === 0) return null;
  const cosine = (toA.x * toB.x + toA.y * toB.y) / lengths;
  return toDegrees(Math.acos(Math.min(1, Math.max(-1, cosine))));
}
