import { describe, expect, it } from 'vitest';
import {
  JOINT_INDEX,
  LANDMARK_COUNT,
  angleAt,
  distance,
  jointOf,
  jointOnSide,
  landmarkAt,
  legOf,
  midpoint,
  tiltFromVertical,
  torsoOf,
  type Landmark,
  type Landmarks,
} from './landmarks';

const HIDDEN: Landmark = { x: 0, y: 0, visibility: 0 };

/** A body with only the named landmarks set. */
function bodyWith(set: Readonly<Record<number, Landmark>>): Landmarks {
  const points = Array.from({ length: LANDMARK_COUNT }, (_, index) => set[index] ?? HIDDEN);
  return { points, width: 0.75 };
}

const at = (x: number, y: number, visibility = 0.9): Landmark => ({ x, y, visibility });

describe('landmarkAt', () => {
  const body = bodyWith({ 5: at(0.2, 0.3, 0.7) });

  it('returns a landmark that is visible enough', () => {
    expect(landmarkAt(body, 5)).toEqual(at(0.2, 0.3, 0.7));
    expect(landmarkAt(body, 5, 0.7)).toEqual(at(0.2, 0.3, 0.7));
  });

  it('returns nothing for one that is not', () => {
    expect(landmarkAt(body, 5, 0.71)).toBeNull();
    expect(landmarkAt(body, 6)).toBeNull();
  });

  it('returns nothing past the end of the list', () => {
    expect(landmarkAt(body, LANDMARK_COUNT)).toBeNull();
    expect(landmarkAt({ points: [], width: 1 }, 0)).toBeNull();
  });

  it('returns nothing for a landmark with a value that is not a number', () => {
    expect(landmarkAt(bodyWith({ 5: at(Number.NaN, 0.3) }), 5)).toBeNull();
    expect(landmarkAt(bodyWith({ 5: at(0.2, Number.POSITIVE_INFINITY) }), 5)).toBeNull();
    expect(landmarkAt(bodyWith({ 5: at(0.2, 0.3, Number.NaN) }), 5, 0)).toBeNull();
  });
});

describe('jointOf and jointOnSide', () => {
  it('reads each side at the index the pose model uses for it', () => {
    const body = bodyWith({ 11: at(0.1, 0.1), 12: at(0.2, 0.1), 23: at(0.1, 0.5), 28: at(0.3, 0.9) });
    expect(jointOnSide(body, 'shoulder', 'left')?.x).toBe(0.1);
    expect(jointOnSide(body, 'shoulder', 'right')?.x).toBe(0.2);
    expect(jointOnSide(body, 'hip', 'left')?.y).toBe(0.5);
    expect(jointOnSide(body, 'ankle', 'right')?.y).toBe(0.9);
    expect(jointOnSide(body, 'knee', 'left')).toBeNull();
  });

  it('is the midpoint of both sides, with their mean visibility', () => {
    const body = bodyWith({ [JOINT_INDEX.hip.left]: at(0.2, 0.4, 0.8), [JOINT_INDEX.hip.right]: at(0.4, 0.6, 0.6) });
    const hip = jointOf(body, 'hip');
    expect(hip?.x).toBeCloseTo(0.3, 9);
    expect(hip?.y).toBeCloseTo(0.5, 9);
    expect(hip?.visibility).toBeCloseTo(0.7, 9);
  });

  it('is the one side that can be seen when the other cannot', () => {
    const body = bodyWith({ [JOINT_INDEX.hip.left]: at(0.2, 0.4, 0.8), [JOINT_INDEX.hip.right]: at(0.4, 0.6, 0.3) });
    expect(jointOf(body, 'hip')).toEqual(at(0.2, 0.4, 0.8));
  });

  it('is nothing when neither side can be seen', () => {
    expect(jointOf(bodyWith({}), 'hip')).toBeNull();
  });
});

describe('midpoint', () => {
  it('has no answer for no points', () => {
    expect(midpoint([])).toBeNull();
  });
});

describe('torsoOf', () => {
  const left = { [JOINT_INDEX.shoulder.left]: at(0.3, 0.2, 0.9), [JOINT_INDEX.hip.left]: at(0.3, 0.5, 0.7) };
  const right = { [JOINT_INDEX.shoulder.right]: at(0.5, 0.2, 0.8), [JOINT_INDEX.hip.right]: at(0.4, 0.5, 0.6) };

  it('runs between the midpoints when both sides are seen', () => {
    const torso = torsoOf(bodyWith({ ...left, ...right }));
    expect(torso?.shoulder.x).toBeCloseTo(0.4, 9);
    expect(torso?.hip.x).toBeCloseTo(0.35, 9);
    expect(torso?.visibility).toBeCloseTo(0.75, 9);
  });

  it('runs along the one side that is wholly seen', () => {
    const farHipHidden = { ...right, [JOINT_INDEX.hip.right]: at(0.4, 0.5, 0.2) };
    const torso = torsoOf(bodyWith({ ...left, ...farHipHidden }));
    expect(torso?.shoulder.x).toBeCloseTo(0.3, 9);
    expect(torso?.hip.x).toBeCloseTo(0.3, 9);
    expect(torso?.visibility).toBeCloseTo(0.8, 9);
  });

  it('never joins the shoulder of one side to the hip of the other', () => {
    const crossed = bodyWith({ [JOINT_INDEX.shoulder.left]: at(0.3, 0.2), [JOINT_INDEX.hip.right]: at(0.4, 0.5) });
    expect(torsoOf(crossed)).toBeNull();
  });

  it('honours the visibility it is asked for', () => {
    expect(torsoOf(bodyWith({ ...left, ...right }), 0.75)).toBeNull();
    expect(torsoOf(bodyWith({ ...left, ...right }), 0.65)?.hip.x).toBeCloseTo(0.3, 9);
  });
});

describe('legOf', () => {
  const leg = (side: 'left' | 'right', x: number, visibility: number) => ({
    [JOINT_INDEX.hip[side]]: at(x, 0.5, visibility),
    [JOINT_INDEX.knee[side]]: at(x, 0.7, visibility),
    [JOINT_INDEX.ankle[side]]: at(x, 0.9, visibility),
  });

  it('takes the leg whose worst landmark is the clearest', () => {
    const body = bodyWith({ ...leg('left', 0.2, 0.9), ...leg('right', 0.4, 0.95), [JOINT_INDEX.knee.right]: at(0.4, 0.7, 0.6) });
    expect(legOf(body)?.knee.x).toBe(0.2);
  });

  it('takes the only whole leg', () => {
    const body = bodyWith({ ...leg('left', 0.2, 0.9), ...leg('right', 0.4, 0.9), [JOINT_INDEX.ankle.left]: at(0.2, 0.9, 0.1) });
    expect(legOf(body)?.knee.x).toBe(0.4);
  });

  it('is nothing when no leg is whole', () => {
    const body = bodyWith({ ...leg('left', 0.2, 0.9), [JOINT_INDEX.knee.left]: at(0.2, 0.7, 0.1) });
    expect(legOf(body)).toBeNull();
  });
});

describe('plane geometry', () => {
  it('measures distance', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it('measures lean from straight up, the same to either side', () => {
    const hip = { x: 0.5, y: 0.5 };
    expect(tiltFromVertical(hip, { x: 0.5, y: 0.2 })).toBeCloseTo(0, 9);
    expect(tiltFromVertical(hip, { x: 0.8, y: 0.2 })).toBeCloseTo(45, 9);
    expect(tiltFromVertical(hip, { x: 0.2, y: 0.2 })).toBeCloseTo(45, 9);
    expect(tiltFromVertical(hip, { x: 0.9, y: 0.5 })).toBeCloseTo(90, 9);
    expect(tiltFromVertical(hip, { x: 0.8, y: 0.8 })).toBeCloseTo(135, 9);
    expect(tiltFromVertical(hip, { x: 0.5, y: 0.9 })).toBeCloseTo(180, 9);
  });

  it('has no lean for a line with no length', () => {
    expect(tiltFromVertical({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })).toBeNull();
  });

  it('measures the angle at a joint', () => {
    const knee = { x: 0, y: 0 };
    expect(angleAt(knee, { x: 0, y: -1 }, { x: 0, y: 1 })).toBeCloseTo(180, 9);
    expect(angleAt(knee, { x: 0, y: -1 }, { x: 1, y: 0 })).toBeCloseTo(90, 9);
    expect(angleAt(knee, { x: 1, y: -1 }, { x: 1, y: 0 })).toBeCloseTo(45, 9);
    expect(angleAt(knee, { x: 0, y: -2 }, { x: 0, y: -1 })).toBeCloseTo(0, 9);
  });

  it('has no angle when a limb has no length', () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNull();
  });
});
