/**
 * The door the app starts with (`shutBefore`): it arrives on its hinges from standing shut, where its outline stood
 * on the page, and comes to rest as the S01 still. The drawing is the door's own; these hold what the live stage is
 * asked for and what that request does to the pose.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose } from '../contract';
import { startDriver, tick } from '../door/driver';
import { poseAt, settleMsOf } from '../door/poses';
import { AT_REST, HELD, arrive, setting, shutBefore } from './doors';
import { MOTION } from './motion';

/** The home door as `homeModel` asks for it: at rest, with nothing shown before it. */
const HOME = arrive(AT_REST, null);
/** The longest the first door may take to come to rest. Past it the arrival would read as a wait of its own. */
const ARRIVAL_LIMIT_MS = 500;
const FRAME_MS = 1000 / 60;

/** Everything of a pose but the hinge and the flag that says the hinge is still moving. */
const apartFromTheHinge = ({ leafDeg: _leafDeg, settled: _settled, ...rest }: DoorPose): Omit<DoorPose, 'leafDeg' | 'settled'> => rest;

describe('the door before the first frame', () => {
  it('gives a door with nothing before it an origin: itself, standing shut', () => {
    expect(shutBefore(HOME)).toEqual({ ...HOME, from: { ...AT_REST, stance: { pose: 'shut' } } });
  });

  it('leaves a door that is already on its way from another as it is', () => {
    const held = arrive(setting(HELD, 'hollow'), AT_REST);
    expect(shutBefore(held)).toBe(held);
  });

  it('starts shut and still to open, so the first frame is the outline with its leaves closed', () => {
    const first = poseAt(shutBefore(HOME), 0);
    expect(first.leafDeg).toBe(0);
    expect(first.settled).toBe(false);
  });

  it('moves the hinge and nothing else, never past its rest, and ends as the S01 still', () => {
    const arriving = shutBefore(HOME);
    const still = poseAt(HOME, 0);
    let before = 0;
    for (let ms = 0; ms <= ARRIVAL_LIMIT_MS; ms += FRAME_MS) {
      const pose = poseAt(arriving, ms);
      expect(apartFromTheHinge(pose)).toEqual(apartFromTheHinge(still));
      expect(pose.leafDeg).toBeGreaterThanOrEqual(before);
      expect(pose.leafDeg).toBeLessThanOrEqual(still.leafDeg);
      before = pose.leafDeg;
    }
    expect(settleMsOf(arriving)).toBeLessThanOrEqual(ARRIVAL_LIMIT_MS);
    expect(poseAt(arriving, ARRIVAL_LIMIT_MS)).toEqual(still);
  });

  it('is the one cross-dissolve under reduced motion: the rest door comes up, and no leaf swings', () => {
    let driver = startDriver({ kind: 'live', state: shutBefore(HOME) }, { reducedMotion: true });
    let endedMs: number | null = null;
    for (let ms = 0; endedMs === null && ms <= ARRIVAL_LIMIT_MS; ms += FRAME_MS) {
      const ticked = tick(driver, ms);
      driver = ticked.driver;
      expect(ticked.pose.leafDeg).toBe(poseAt(HOME, 0).leafDeg);
      if (!ticked.again) endedMs = ms;
    }
    expect(endedMs).toBeCloseTo(MOTION.dissolveMs, 6);
  });
});
