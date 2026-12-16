/**
 * The door the app starts with (`standingShut`): it is first drawn standing shut, where its outline stood on the
 * page, and from there it opens on its hinges and comes to rest as the S01 still. The drawing is the door's own;
 * these hold what the live stage is asked for and what those two requests do to the pose.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose } from '../contract';
import { drive, startDriver, tick, type Driver } from '../door/driver';
import { poseAt } from '../door/poses';
import { AT_REST, HELD, arrive, setting, standingShut } from './doors';
import { MOTION } from './motion';

/** The home door as `homeModel` asks for it: at rest, with nothing shown before it. */
const HOME = arrive(AT_REST, null);
/** The longest the first door may take to open and come to rest. Past it the arrival would read as a wait of its own. */
const OPENING_LIMIT_MS = 500;
const FRAME_MS = 1000 / 60;
const MOVING = { reducedMotion: false };

/** Everything of a pose but the hinge and the flag that says the hinge is still moving. */
const apartFromTheHinge = ({ leafDeg: _leafDeg, settled: _settled, ...rest }: DoorPose): Omit<DoorPose, 'leafDeg' | 'settled'> => rest;

describe('the door before it has arrived', () => {
  it('is the door it is about to be, shut, with nothing before it', () => {
    expect(standingShut(HOME)).toEqual({ ...HOME, stance: { pose: 'shut' } });
    const held = arrive(setting(HELD, 'hollow'), AT_REST);
    expect(standingShut(held)).toEqual({ ...held, stance: { pose: 'shut' }, from: null });
  });

  it('stands still with its leaves closed: nothing of it moves under the outline', () => {
    const first = poseAt(standingShut(HOME), 0);
    expect(first.leafDeg).toBe(0);
    expect(first.settled).toBe(true);
    expect(apartFromTheHinge(first)).toEqual(apartFromTheHinge(poseAt(HOME, 0)));
  });

  it('opens from there on the hinge and nothing else, never past its rest, and ends as the S01 still', () => {
    const still = poseAt(HOME, 0);
    let driver: Driver = startDriver({ kind: 'live', state: standingShut(HOME) }, MOVING);
    // The outline lifts over a door that does not move, and the stage asks for no further frame.
    for (let ms = 0; ms < MOTION.dissolveMs; ms += FRAME_MS) {
      const standing = tick(driver, ms);
      driver = standing.driver;
      expect(standing.pose.leafDeg).toBe(0);
      expect(standing.again).toBe(false);
    }
    driver = drive(driver, { kind: 'live', state: HOME }, MOVING);
    let before = 0;
    let restedMs: number | null = null;
    for (let ms = 0; restedMs === null && ms <= 2 * OPENING_LIMIT_MS; ms += FRAME_MS) {
      const opening = tick(driver, MOTION.dissolveMs + ms);
      driver = opening.driver;
      expect(apartFromTheHinge(opening.pose)).toEqual(apartFromTheHinge(still));
      expect(opening.pose.leafDeg).toBeGreaterThanOrEqual(before);
      expect(opening.pose.leafDeg).toBeLessThanOrEqual(still.leafDeg);
      before = opening.pose.leafDeg;
      if (!opening.again) restedMs = ms;
    }
    expect(restedMs).not.toBeNull();
    expect(restedMs).toBeLessThanOrEqual(OPENING_LIMIT_MS);
    expect(before).toBe(still.leafDeg);
  });
});
