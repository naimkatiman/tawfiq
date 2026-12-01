import { describe, expect, it } from 'vitest';
import type { Posture } from './counter';
import { JOINT_INDEX, type Landmarks } from './landmarks';
import { classifyPosture, type Calibration } from './posture';
import {
  AVERAGE,
  FRONT_VIEW,
  LONG_LEGGED,
  LONG_TRUNK,
  SIDE_VIEW,
  THREE_QUARTER_VIEW,
  bowing,
  calibrationFor,
  kneeling,
  kneelingUp,
  onChair,
  project,
  prostrating,
  sitting,
  standing,
  upright,
  type Proportions,
  type Skeleton,
  type View,
} from './stick.testkit';

const VIEWS: ReadonlyArray<readonly [string, View]> = [
  ['side-on, facing right', SIDE_VIEW],
  ['side-on, facing left', { ...SIDE_VIEW, facing: -1, x: 0.5 }],
  ['turned 60 degrees', { ...SIDE_VIEW, yaw: 60 }],
  ['three-quarter', THREE_QUARTER_VIEW],
  ['three-quarter, facing left', { ...THREE_QUARTER_VIEW, facing: -1, x: 0.5 }],
  ['near and large', { ...SIDE_VIEW, scale: 0.62, floorY: 0.92, x: 0.2 }],
  ['far and small', { ...THREE_QUARTER_VIEW, scale: 0.3, floorY: 0.7 }],
];

const BUILDS: ReadonlyArray<readonly [string, Proportions]> = [
  ['average build', AVERAGE],
  ['long legs', LONG_LEGGED],
  ['long trunk', LONG_TRUNK],
];

function postureOf(skeleton: Skeleton, view: View, calibration: Calibration = calibrationFor(view, skeleton.proportions)): Posture {
  return classifyPosture(project(skeleton, view), calibration, 0).posture;
}

/** Every posture a person holds in a prayer, over the range a real body holds it in. */
function held(proportions: Proportions): ReadonlyArray<readonly [Posture, string, Skeleton]> {
  return [
    ['standing', 'straight', standing(0, proportions)],
    ['standing', 'leaning 12 degrees', standing(12, proportions)],
    ['bowing', 'back level', bowing(90, proportions)],
    ['bowing', 'back at 75 degrees', bowing(75, proportions)],
    ['bowing', 'back past level', bowing(100, proportions)],
    ['prostrating', 'hips over knees', prostrating(120, 0, proportions)],
    ['prostrating', 'hips back toward the heels', prostrating(112, -15, proportions)],
    ['prostrating', 'hips ahead of the knees', prostrating(128, 8, proportions)],
    ['sitting', 'upright', sitting(3, proportions)],
    ['sitting', 'leaning 18 degrees', sitting(18, proportions)],
  ];
}

describe('classifyPosture on synthetic figures', () => {
  for (const [viewName, view] of VIEWS) {
    for (const [buildName, proportions] of BUILDS) {
      it(`names every held posture: ${viewName}, ${buildName}`, () => {
        for (const [expected, detail, skeleton] of held(proportions)) {
          expect(postureOf(skeleton, view), `${expected}, ${detail}`).toBe(expected);
        }
      });
    }
  }

  it('gives no posture to the movements between two postures', () => {
    const between: ReadonlyArray<readonly [string, Skeleton]> = [
      ['half way down to the bow', bowing(40)],
      ['up on the knees', kneelingUp()],
      ['a squat on the way down', upright({ torso: 30, thigh: -60, shank: 35 })],
      ['folding forward from sitting', kneeling({ torso: 60, thigh: -75, footLift: 5 })],
    ];
    for (const [, view] of VIEWS) {
      for (const [detail, skeleton] of between) {
        expect(postureOf(skeleton, view), detail).toBe('unknown');
      }
    }
  });

  it('does not take a deep forward fold on straight legs for a prostration', () => {
    const fold = upright({ torso: 150, thigh: -10 });
    for (const [, view] of VIEWS) expect(postureOf(fold, view)).not.toBe('prostrating');
  });

  it('does not take a body lying flat on its front for a prostration', () => {
    // Hips and shoulders are both on the floor, as in a prostration. The straight legs tell them apart.
    const prone = kneeling({ torso: 95, thigh: 85, footLift: 0 });
    for (const [, view] of VIEWS) expect(postureOf(prone, view)).toBe('unknown');
  });

  it('does not take a person seated on a chair for the sitting of the prayer', () => {
    for (const [, view] of VIEWS) expect(postureOf(onChair(), view)).not.toBe('sitting');
  });
});

describe('classifyPosture in the failure cases of research T A.9', () => {
  it('never reads a bow seen from the front as standing', () => {
    // Face-on, a level back shortens to nothing and the shoulders sit over the hips in the image.
    for (const bow of [75, 85, 90]) {
      const seen = postureOf(bowing(bow), FRONT_VIEW);
      expect(seen, `bow of ${bow}`).not.toBe('standing');
      expect(seen, `bow of ${bow}`).toBe('bowing');
    }
  });

  it('still reads a bow from a view turned well past three-quarter, where its drawn lean is too small', () => {
    const turned: View = { ...SIDE_VIEW, yaw: 30 };
    expect(postureOf(bowing(72), turned)).toBe('bowing');
  });

  it('does not read a forward fold from sitting as sitting when the front view draws the back upright', () => {
    const folding = kneeling({ torso: 60, thigh: -75, footLift: 5 });
    expect(postureOf(folding, FRONT_VIEW)).not.toBe('sitting');
  });

  it('still tells standing, prostrating and sitting apart from the front', () => {
    expect(postureOf(standing(), FRONT_VIEW)).toBe('standing');
    expect(postureOf(prostrating(), FRONT_VIEW)).toBe('prostrating');
    expect(postureOf(sitting(), FRONT_VIEW)).toBe('sitting');
  });

  it('works from the near side alone when the far side of the body is hidden', () => {
    const farSideHidden = { side: { right: 0.2 } } as const;
    for (const [expected, detail, skeleton] of held(AVERAGE)) {
      const sample = classifyPosture(project(skeleton, SIDE_VIEW, farSideHidden), calibrationFor(SIDE_VIEW), 0);
      expect(sample.posture, detail).toBe(expected);
    }
  });

  it('names the low postures from the heights alone when cloth hides the knees and ankles', () => {
    const covered = { part: { knee: 0.2, ankle: 0.2 } } as const;
    for (const view of [SIDE_VIEW, THREE_QUARTER_VIEW]) {
      const calibration = calibrationFor(view);
      expect(classifyPosture(project(prostrating(), view, covered), calibration, 0).posture).toBe('prostrating');
      expect(classifyPosture(project(sitting(), view, covered), calibration, 0).posture).toBe('sitting');
      expect(classifyPosture(project(standing(), view, covered), calibration, 0).posture).toBe('standing');
      expect(classifyPosture(project(bowing(), view, covered), calibration, 0).posture).toBe('bowing');
    }
  });

  it('answers unknown, never a wrong posture, when cloth drags the knee landmark off the leg', () => {
    const drifted = (skeleton: Skeleton, expected: Posture): void => {
      const landmarks = project(skeleton, SIDE_VIEW);
      const points = landmarks.points.map((point, index) =>
        index === JOINT_INDEX.knee.left || index === JOINT_INDEX.knee.right ? { ...point, x: point.x + 0.06 } : point,
      );
      const seen = classifyPosture({ ...landmarks, points }, calibrationFor(SIDE_VIEW), 0).posture;
      expect([expected, 'unknown']).toContain(seen);
    };
    drifted(standing(), 'standing');
    drifted(bowing(), 'bowing');
    drifted(prostrating(), 'prostrating');
    drifted(sitting(), 'sitting');
  });

  it('answers unknown in poor light, when no landmark is visible enough to use', () => {
    const dim = classifyPosture(project(standing(), SIDE_VIEW, { base: 0.4 }), calibrationFor(SIDE_VIEW), 0);
    expect(dim.posture).toBe('unknown');
  });

  it('answers unknown when the landmarks can be used but are not trusted on average', () => {
    const faint = classifyPosture(project(standing(), SIDE_VIEW, { base: 0.55 }), calibrationFor(SIDE_VIEW), 0);
    expect(faint.posture).toBe('unknown');
    expect(faint.confidence).toBeCloseTo(0.55, 6);
  });

  it('answers unknown when furniture hides the hips', () => {
    const hidden = classifyPosture(project(standing(), SIDE_VIEW, { part: { hip: 0.1 } }), calibrationFor(SIDE_VIEW), 0);
    expect(hidden.posture).toBe('unknown');
    expect(hidden.confidence).toBe(0);
  });

  it('answers unknown with no confidence when the model found nobody', () => {
    expect(classifyPosture(null, calibrationFor(SIDE_VIEW), 40)).toEqual({ posture: 'unknown', confidence: 0, timeMs: 40 });
  });

  it('answers unknown when the model returns fewer landmarks than a body has', () => {
    const cut: Landmarks = { points: project(standing(), SIDE_VIEW).points.slice(0, 12), width: SIDE_VIEW.width };
    expect(classifyPosture(cut, calibrationFor(SIDE_VIEW), 0).posture).toBe('unknown');
  });

  it('treats a landmark with a coordinate that is not a number as hidden', () => {
    const landmarks = project(standing(), SIDE_VIEW);
    const broken = landmarks.points.map((point, index) =>
      index === JOINT_INDEX.shoulder.left || index === JOINT_INDEX.shoulder.right ? { ...point, y: Number.NaN } : point,
    );
    expect(classifyPosture({ ...landmarks, points: broken }, calibrationFor(SIDE_VIEW), 0).posture).toBe('unknown');
  });
});

describe('classifyPosture as a sample for the counter', () => {
  it('carries the time it was given', () => {
    expect(classifyPosture(project(standing(), SIDE_VIEW), calibrationFor(SIDE_VIEW), 1234.5).timeMs).toBe(1234.5);
  });

  it('reports the mean visibility of the torso landmarks as its confidence', () => {
    const both = classifyPosture(project(standing(), SIDE_VIEW, { base: 0.8 }), calibrationFor(SIDE_VIEW), 0);
    expect(both.confidence).toBeCloseTo(0.8, 6);

    const nearSideOnly = classifyPosture(
      project(standing(), SIDE_VIEW, { base: 0.9, side: { right: 0.1 } }),
      calibrationFor(SIDE_VIEW),
      0,
    );
    expect(nearSideOnly.confidence).toBeCloseTo(0.9, 6);

    const shouldersClearer = classifyPosture(
      project(standing(), SIDE_VIEW, { base: 0.9, part: { hip: 0.7 } }),
      calibrationFor(SIDE_VIEW),
      0,
    );
    expect(shouldersClearer.confidence).toBeCloseTo(0.8, 6);
  });

  it('keeps its confidence inside 0 to 1 whatever the model reports', () => {
    const over = classifyPosture(project(standing(), SIDE_VIEW, { base: 1.4 }), calibrationFor(SIDE_VIEW), 0);
    expect(over.confidence).toBe(1);
  });

  it('does not change the landmarks or the calibration it reads', () => {
    const landmarks = project(prostrating(), THREE_QUARTER_VIEW);
    const calibration = calibrationFor(THREE_QUARTER_VIEW);
    const before = JSON.stringify([landmarks, calibration]);
    classifyPosture(landmarks, calibration, 0);
    expect(JSON.stringify([landmarks, calibration])).toBe(before);
  });

  it('rejects a calibration that does not describe a standing body', () => {
    const good = calibrationFor(SIDE_VIEW);
    const landmarks = project(standing(), SIDE_VIEW);
    for (const bad of [
      { ...good, bodyLen: 0 },
      { ...good, bodyLen: -0.3 },
      { ...good, torsoLen: 0 },
      { ...good, torsoLen: Number.NaN },
      { ...good, floorY: Number.POSITIVE_INFINITY },
      { ...good, torsoLen: good.bodyLen * 1.2 },
    ]) {
      expect(() => classifyPosture(landmarks, bad, 0), JSON.stringify(bad)).toThrow(RangeError);
    }
  });

  it('rejects a time that is not a number', () => {
    expect(() => classifyPosture(null, calibrationFor(SIDE_VIEW), Number.NaN)).toThrow(RangeError);
  });
});
