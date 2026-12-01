/**
 * The live door against `poseAt` (spec 9.2): it keeps one simulation between frames and
 * takes the same fixed steps, so on every frame it shows what a shot of that instant shows.
 * It can also be redirected in mid-flight, which a shot never needs.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose } from '../contract';
import { ASK, DIAL, ESTIMATE, HELD, HELD_ON_INK, LOOKING, PROCEED, REST, STOP, setting, standing, travel } from './fixture';
import { advanceLive, poseAt, poseOf, retarget, startLive, type Live } from './poses';

const livePose = (live: Live): DoorPose => poseOf(live.sim);

describe('the live door takes the same steps', () => {
  /** Frame times a phone hands out: some at 60 Hz, some late, one long enough to be clamped. */
  const FRAMES_S = [0.0167, 0.0167, 0.0102, 0.0331, 0.0048, 0.0167, 0.0211, 0.0083, 0.2, 0.0167];

  it.each([
    ['stop', travel(HELD, STOP)],
    ['proceed', travel(HELD_ON_INK, PROCEED)],
    ['ask', travel(HELD_ON_INK, ASK)],
    ['estimate', travel(DIAL, ESTIMATE)],
  ] as const)('matches poseAt for %s on every frame, through 100, 220 and 400 ms and at settle', (_name, state) => {
    let live = startLive(state);
    const checkpoints = [100, 220, 400];
    let passed = 0;
    for (let frame = 0; frame < 4000; frame += 1) {
      live = advanceLive(live, FRAMES_S[frame % FRAMES_S.length] ?? 0);
      const simulatedMs = (live.sim.step * 1000) / 120;
      const shot = poseAt(state, simulatedMs);
      expect(livePose(live)).toEqual(shot);
      const due = checkpoints[passed];
      if (due !== undefined && simulatedMs >= due) {
        // Still in motion at each checkpoint, so the comparison above was of a moving door.
        expect(shot.settled).toBe(false);
        passed += 1;
      }
      if (shot.settled) break;
    }
    expect(passed).toBe(3);
    expect(livePose(live)).toEqual(poseAt(standing(state), 0));
  });

  it('gives a door that came to rest and was then sent on the same motion as a shot of that move', () => {
    let live = startLive(standing(HELD));
    live = advanceLive(live, 0.0167);
    live = retarget(live, travel(HELD, STOP));
    for (let frame = 0; frame < 30; frame += 1) live = advanceLive(live, 1 / 120);
    expect(livePose(live)).toEqual(poseAt(travel(HELD, STOP), 250));
  });

  it('redirects a move in mid-flight with no jump', () => {
    let live = startLive(travel(REST, LOOKING));
    for (let frame = 0; frame < 12; frame += 1) live = advanceLive(live, 1 / 120);
    const before = livePose(live);
    expect(before.leafDeg).toBeGreaterThan(30);
    expect(before.leafDeg).toBeLessThan(88);
    const turned = retarget(live, travel(LOOKING, REST));
    expect(livePose(turned).leafDeg).toBe(before.leafDeg);
    const next = livePose(advanceLive(turned, 1 / 120));
    // It was opening at speed, so it still opens for a step before the spring turns it round.
    expect(next.leafDeg).toBeGreaterThan(before.leafDeg);
    let resting = turned;
    for (let frame = 0; frame < 400; frame += 1) resting = advanceLive(resting, 1 / 60);
    expect(livePose(resting)).toEqual(poseAt(standing(REST), 0));
  });

  it('lets a hint finish while the leaves are redirected', () => {
    const hinting = setting({ pose: 'closing', progress: 0.25, hint: true });
    let live = startLive(travel(setting({ pose: 'closing', progress: 0.25, hint: false }), hinting));
    for (let frame = 0; frame < 30; frame += 1) live = advanceLive(live, 1 / 120);
    const turning = livePose(live).yawRad;
    expect(turning).toBeGreaterThan(0.3);
    live = retarget(live, travel(hinting, setting({ pose: 'closing', progress: 0.5, hint: true })));
    for (let frame = 0; frame < 20; frame += 1) live = advanceLive(live, 1 / 120);
    expect(livePose(live).yawRad).toBeGreaterThan(turning);
    expect(livePose(live).leafDeg).toBeLessThan(66);
  });

  it('does not move at all on a frame time that is not a number', () => {
    const live = startLive(travel(HELD, STOP));
    expect(advanceLive(live, Number.NaN).sim.step).toBe(0);
  });
});
