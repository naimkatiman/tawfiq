/**
 * Synthetic stick figures for the prayer tests: a body built from joint angles, turned to a
 * view and projected to the 33 landmarks the pose model would report.
 *
 * The figures are an independent statement of what each posture looks like, so the tests do
 * not derive their expectations from the classifier's thresholds. They are not recordings.
 * A test that passes on them says the geometry is coherent; it says nothing about how often
 * the model finds a real person, which nobody has measured (spec U11).
 *
 * Segment lengths are fractions of stature after Drillis and Contini (1966) as tabulated in
 * Winter, "Biomechanics and Motor Control of Human Movement". Recalled by the builder, not
 * opened in this run.
 */
import { JOINT_INDEX, LANDMARK_COUNT, NOSE_INDEX, type JointName, type Landmark, type Landmarks, type Side } from './landmarks';
import type { Calibration } from './posture';

/** Fractions of stature. */
export interface Proportions {
  readonly ankleHeight: number;
  readonly shank: number;
  readonly thigh: number;
  readonly trunk: number;
  readonly shoulderWidth: number;
  readonly hipWidth: number;
}

export const AVERAGE: Proportions = {
  ankleHeight: 0.039,
  shank: 0.246,
  thigh: 0.245,
  trunk: 0.288,
  shoulderWidth: 0.259,
  hipWidth: 0.191,
};

/** Legs a twelfth longer and the trunk a twelfth shorter than average. */
export const LONG_LEGGED: Proportions = { ...AVERAGE, shank: 0.266, thigh: 0.265, trunk: 0.264 };
/** The reverse build. */
export const LONG_TRUNK: Proportions = { ...AVERAGE, shank: 0.226, thigh: 0.225, trunk: 0.312 };

/** From the shoulder joint to the nose, along the spine and ahead of it. */
const NOSE_ALONG_SPINE = 0.1;
const NOSE_AHEAD_OF_SPINE = 0.05;
/** Height of the knee joint above the floor when kneeling: half the thickness of the knee. */
const KNEE_ON_FLOOR = 0.05;

/** A point in the body's own vertical plane: `ahead` toward where the person faces, `up` from the floor. */
interface Sagittal {
  readonly ahead: number;
  readonly up: number;
}

export interface Skeleton {
  readonly nose: Sagittal;
  readonly shoulder: Sagittal;
  readonly hip: Sagittal;
  readonly knee: Sagittal;
  readonly ankle: Sagittal;
  readonly proportions: Proportions;
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Steps `length` from `from` along a direction `degrees` forward of straight up. */
function step(from: Sagittal, length: number, degrees: number): Sagittal {
  return {
    ahead: from.ahead + length * Math.sin(toRadians(degrees)),
    up: from.up + length * Math.cos(toRadians(degrees)),
  };
}

function headOn(shoulder: Sagittal, torso: number): Sagittal {
  return step(step(shoulder, NOSE_ALONG_SPINE, torso), NOSE_AHEAD_OF_SPINE, torso + 90);
}

export interface UprightAngles {
  /** Forward lean of the trunk from vertical, degrees. 90 is a level back. */
  readonly torso?: number;
  /** Lean of the thigh from vertical. Negative puts the hips behind the knees. */
  readonly thigh?: number;
  /** Lean of the shank from vertical. Positive puts the knees ahead of the ankles. */
  readonly shank?: number;
}

/** A posture with the feet planted: standing, bowing, a squat. */
export function upright(angles: UprightAngles = {}, proportions: Proportions = AVERAGE): Skeleton {
  const { torso = 0, thigh = 0, shank = 0 } = angles;
  const ankle: Sagittal = { ahead: 0, up: proportions.ankleHeight };
  const knee = step(ankle, proportions.shank, shank);
  const hip = step(knee, proportions.thigh, thigh);
  const shoulder = step(hip, proportions.trunk, torso);
  return { nose: headOn(shoulder, torso), shoulder, hip, knee, ankle, proportions };
}

export interface KneelingAngles {
  /** Forward lean of the trunk from vertical, degrees. Past 90 the shoulders are below the hips. */
  readonly torso?: number;
  /** Lean of the thigh from vertical. About -75 sits the hips back on the heels. */
  readonly thigh?: number;
  /** How far the shank rises from the floor toward the ankle, degrees. Tucked toes lift the heel. */
  readonly footLift?: number;
}

/** A posture with the knees planted and the feet where they stood: prostrating, sitting, kneeling up. */
export function kneeling(angles: KneelingAngles = {}, proportions: Proportions = AVERAGE): Skeleton {
  const { torso = 0, thigh = 0, footLift = 10 } = angles;
  const ankle: Sagittal = {
    ahead: 0,
    up: KNEE_ON_FLOOR + proportions.shank * Math.sin(toRadians(footLift)),
  };
  const knee: Sagittal = { ahead: proportions.shank * Math.cos(toRadians(footLift)), up: KNEE_ON_FLOOR };
  const hip = step(knee, proportions.thigh, thigh);
  const shoulder = step(hip, proportions.trunk, torso);
  return { nose: headOn(shoulder, torso), shoulder, hip, knee, ankle, proportions };
}

export const standing = (lean = 0, proportions: Proportions = AVERAGE): Skeleton => upright({ torso: lean }, proportions);

/** The hips move back a little as the trunk comes down, which keeps the weight over the feet. */
export const bowing = (bow = 90, proportions: Proportions = AVERAGE): Skeleton =>
  upright({ torso: bow, thigh: -8, shank: 0 }, proportions);

export const prostrating = (torso = 120, thigh = 0, proportions: Proportions = AVERAGE): Skeleton =>
  kneeling({ torso, thigh }, proportions);

export const sitting = (lean = 5, proportions: Proportions = AVERAGE): Skeleton =>
  kneeling({ torso: lean, thigh: -75, footLift: 5 }, proportions);

/** Up on the knees with the trunk upright: the moment between sitting and standing. */
export const kneelingUp = (proportions: Proportions = AVERAGE): Skeleton => kneeling({ torso: 0, thigh: 0 }, proportions);

/** Seated on a chair: thighs level, shanks upright. */
export const onChair = (proportions: Proportions = AVERAGE): Skeleton => upright({ torso: 0, thigh: -90, shank: 0 }, proportions);

export interface View {
  /** Angle between the camera axis and where the person faces, degrees. 90 is side-on, 0 is face-on. */
  readonly yaw: number;
  /** 1 when the person faces the right edge of the image, -1 for the left. */
  readonly facing: 1 | -1;
  /** Stature in image heights. */
  readonly scale: number;
  /** Image x of the ankles. */
  readonly x: number;
  /** Image y of the floor under the feet. */
  readonly floorY: number;
  /** Image width in image heights. */
  readonly width: number;
}

/** A portrait phone frame, 3 wide by 4 high, the person standing 0.42 of the frame tall near its middle. */
export const SIDE_VIEW: View = { yaw: 90, facing: 1, scale: 0.42, x: 0.26, floorY: 0.8, width: 0.75 };
export const THREE_QUARTER_VIEW: View = { ...SIDE_VIEW, yaw: 45 };
export const FRONT_VIEW: View = { ...SIDE_VIEW, yaw: 0, x: 0.375 };

export type Part = 'nose' | JointName;

export interface Visibility {
  /** Visibility given to every landmark not named below. */
  readonly base?: number;
  /** Visibility of every landmark on one side of the body, as when the far side is hidden. */
  readonly side?: Partial<Readonly<Record<Side, number>>>;
  /** Visibility of one part on both sides, as when cloth covers the knees. It wins over `side`. */
  readonly part?: Partial<Readonly<Record<Part, number>>>;
}

const HIDDEN: Landmark = { x: 0, y: 0, visibility: 0 };
const DEFAULT_VISIBILITY = 0.95;
/** The person's left side is the nearer one when they face image right, and it sits half a width off the midline. */
const SIDE_SIGN: Readonly<Record<Side, number>> = { left: 1, right: -1 };

/**
 * Projects a skeleton to landmarks, orthographically. A point `ahead` of the body moves
 * across the image by the sine of the yaw, a point to the side by its cosine, and height is
 * unchanged. Perspective and a tilted camera are not modelled.
 */
export function project(skeleton: Skeleton, view: View, visibility: Visibility = {}): Landmarks {
  const { proportions } = skeleton;
  const yaw = toRadians(view.yaw);
  const place = (point: Sagittal, aside: number, seen: number): Landmark => ({
    x: view.x + view.facing * view.scale * (point.ahead * Math.sin(yaw) + aside * Math.cos(yaw)),
    y: view.floorY - view.scale * point.up,
    visibility: seen,
  });
  const seenAt = (part: Part, side: Side | null): number =>
    visibility.part?.[part] ?? (side === null ? undefined : visibility.side?.[side]) ?? visibility.base ?? DEFAULT_VISIBILITY;

  const halfWidth: Readonly<Record<JointName, number>> = {
    shoulder: proportions.shoulderWidth / 2,
    hip: proportions.hipWidth / 2,
    knee: proportions.hipWidth / 2,
    ankle: proportions.hipWidth / 2,
  };
  const points: Landmark[] = Array.from({ length: LANDMARK_COUNT }, () => HIDDEN);
  points[NOSE_INDEX] = place(skeleton.nose, 0, seenAt('nose', null));
  for (const joint of ['shoulder', 'hip', 'knee', 'ankle'] as const) {
    for (const side of ['left', 'right'] as const) {
      points[JOINT_INDEX[joint][side]] = place(skeleton[joint], SIDE_SIGN[side] * halfWidth[joint], seenAt(joint, side));
    }
  }
  return { points, width: view.width };
}

/** What a standing calibration of this person in this view measures, straight from the anatomy. */
export function calibrationFor(view: View, proportions: Proportions = AVERAGE): Calibration {
  const legs = proportions.shank + proportions.thigh;
  return {
    floorY: view.floorY - view.scale * proportions.ankleHeight,
    bodyLen: view.scale * (legs + proportions.trunk),
    torsoLen: view.scale * proportions.trunk,
  };
}

/** A skeleton part of the way from one to another of the same kind, for a movement between two postures. */
export function blend(from: Skeleton, to: Skeleton, share: number): Skeleton {
  const mix = (a: Sagittal, b: Sagittal): Sagittal => ({
    ahead: a.ahead + (b.ahead - a.ahead) * share,
    up: a.up + (b.up - a.up) * share,
  });
  return {
    nose: mix(from.nose, to.nose),
    shoulder: mix(from.shoulder, to.shoulder),
    hip: mix(from.hip, to.hip),
    knee: mix(from.knee, to.knee),
    ankle: mix(from.ankle, to.ankle),
    proportions: from.proportions,
  };
}
