/**
 * `poseAt` against the state table (spec 4.3): where the door stands in each setting, how a
 * travel starts and ends, and the one cross-dissolve. The moves themselves are in
 * `motion.test.ts` and the live door in `live.test.ts`.
 *
 * Settled poses are compared with the contract's own sample rows, which carry the spec's numbers.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { POSES } from '../contract/samples.poses';
import { ASK, DIAL, ESTIMATE, FIRST_READ, HELD, HELD_ON_INK, LOOKING, OVER_CAMERA, PROCEED, REST, SEALED_STOP, STOP, dissolve, setting, standing, trace, travel } from './fixture';
import { VIEWS } from './dims';
import { dialLightOf } from './look';
import { LEAF_DEG, MOVES } from './motion';
import { frameAt, poseAt, settleMsOf } from './poses';

const overCamera = OVER_CAMERA;
const at = (state: DoorState, tMs: number): DoorPose => poseAt(state, tMs);
/** A row of the state table as this door stands it: the contract's sample, with the round 9 open angle. */
const rowOf = (name: keyof typeof POSES): DoorPose =>
  name === 'proceed' || name === 'estimate' ? { ...POSES[name], leafDeg: LEAF_DEG[name] } : POSES[name];

describe('settled poses: the state table', () => {
  it.each([
    ['rest', REST],
    ['looking', LOOKING],
    ['held', HELD],
    ['proceed', PROCEED],
    ['stop', STOP],
    ['ask', ASK],
    ['estimate', ESTIMATE],
    ['sealed', SEALED_STOP],
  ] as const)('stands in the %s row from the first frame when nothing was shown before', (name, to) => {
    expect(poseAt(standing(to), 0)).toEqual(rowOf(name));
    expect(poseAt(standing(to), 5000)).toEqual(rowOf(name));
  });

  /**
   * Round 9: the open rows depart from the contract's sample (leaves at 85) by lead decision.
   * The leaves of a proceed and an estimate stand at 72, so each shows its face and its stars
   * (motion.ts LEAF_DEG). Everything else is the row.
   */
  it('opens the proceed and estimate leaves to 72 degrees, not the sample 85', () => {
    expect(rowOf('proceed').leafDeg).toBe(72);
    expect(rowOf('estimate').leafDeg).toBe(72);
    expect(POSES.proceed.leafDeg).toBe(85);
  });

  /**
   * Round 7: the dial row departs from the contract's sample (leaves at 30, no light) by design.
   * The doorway is lit by how nearly the door faces the viewer, and the leaves open toward 62 as
   * it comes to face them (look.ts DIAL_LIGHT, motion.ts LEAF_DEG.dialFacing). Everything else is the row.
   */
  it('stands in the dial row from the first frame, lit and opened by how nearly it faces the viewer', () => {
    const light = dialLightOf(40);
    // Round 50: a door turned 40 degrees away stands shut (look.ts DIAL_LEAVES).
    const leafDeg = LEAF_DEG.shut;
    // Round 11: the dial camera is the door's own (dims VIEWS.dial), tuned from the contract's sample.
    expect(poseAt(standing(DIAL), 0)).toEqual({ ...POSES.dial, camera: VIEWS.dial, leafDeg, beyond: light, spill: light });
    expect(poseAt(standing(DIAL), 5000)).toEqual({ ...POSES.dial, camera: VIEWS.dial, leafDeg, beyond: light, spill: light });
    expect(leafDeg).toBeLessThan(32);
    const facing = poseAt(standing(setting({ pose: 'dial', deltaDeg: 3, hint: false })), 0);
    expect([facing.leafDeg, facing.beyond, facing.spill]).toEqual([LEAF_DEG.dialFacing, 1, 1]);
    // Before the first reading there is no direction: the door stands at 30 with no light.
    const unread = poseAt(standing(setting({ pose: 'dial', deltaDeg: null, hint: false })), 0);
    expect([unread.leafDeg, unread.beyond, unread.spill]).toEqual([LEAF_DEG.dial, 0, 0]);
  });

  it('holds the leaves at 40 degrees after a first read and shuts them for a camera that cannot start', () => {
    expect(poseAt(standing(FIRST_READ), 0).leafDeg).toBe(40);
    expect(poseAt(standing(setting(STANCES.shut)), 0).leafDeg).toBe(0);
    expect(poseAt(standing(setting(STANCES.shut)), 0).boltDeg).toBe(0);
  });

  it('closes the leaves from 88 degrees by the share of the progress', () => {
    const closing = (progress: number): number => poseAt(standing(setting({ pose: 'closing', progress, hint: false })), 0).leafDeg;
    expect(closing(0)).toBe(88);
    expect(closing(0.25)).toBeCloseTo(66, 9);
    expect(closing(0.5)).toBeCloseTo(44, 9);
    expect(closing(1)).toBe(0);
    expect(closing(7)).toBe(0);
    expect(closing(-3)).toBe(88);
    expect(closing(Number.NaN)).toBe(88);
  });

  it('turns the dial by the negative of the reading, clamped to 85 degrees either way', () => {
    const yawDeg = (deltaDeg: number | null): number =>
      (poseAt(standing(setting({ pose: 'dial', deltaDeg, hint: false })), 0).yawRad * 180) / Math.PI;
    expect(yawDeg(40)).toBeCloseTo(-40, 9);
    expect(yawDeg(-12)).toBeCloseTo(12, 9);
    expect(yawDeg(170)).toBeCloseTo(-85, 9);
    expect(yawDeg(-170)).toBeCloseTo(85, 9);
    expect(yawDeg(null)).toBe(0);
    expect(yawDeg(Number.NaN)).toBe(0);
  });

  it('keeps an unfired verdict pale: the pose without the hue (L21)', () => {
    const pale = poseAt(standing(setting({ pose: 'proceed', fired: false, light: false })), 0);
    expect([pale.leafDeg, pale.hue, pale.fire, pale.beyond, pale.spill]).toEqual([LEAF_DEG.proceed, null, 0, 0, 0]);
    expect(poseAt(standing(setting({ pose: 'stop', fired: false })), 0).hue).toBeNull();
    expect(poseAt(standing(setting({ pose: 'ask', fired: false })), 0).fire).toBe(0);
  });

  it('carries the roundel that was tapped flush on its socket, 0.03 down, and the others proud', () => {
    expect(poseAt(standing(setting(STANCES.rest, { roundel: 'prayer' })), 0).roundels).toEqual({ food: 0, prayer: -0.03, qibla: 0, daily: 0 });
  });

  it('passes the token, the steps, the ground and the visibility straight through', () => {
    const pose = poseAt(standing(setting(STANCES.rest, { token: 'solid', steps: { count: 3, hollow: true }, visible: false, backing: 'camera' })), 0);
    expect([pose.token, pose.steps, pose.visible, pose.ground]).toEqual(['solid', { count: 3, hollow: true }, false, false]);
  });

  it('shows the light of a sealed proceed at 40 percent, under the dimmed rig', () => {
    const sealed = poseAt(standing(setting(STANCES.proceed, { form: 'sealed' })), 0);
    expect([sealed.beyond, sealed.spill, sealed.env, sealed.sun, sealed.fire, sealed.sealed]).toEqual([0.4, 0.4, 0.4, 0.5, 1, true]);
  });

  it('stands the camera back for the source view', () => {
    const source = poseAt(standing(setting(STANCES.stop, { view: 'source' })), 0).camera;
    expect(source.position[2]).toBeGreaterThan(POSES.rest.camera.position[2] * 1.5);
  });
});

describe('travel: start, end and time', () => {
  it('starts every move from the end pose of the setting before it', () => {
    const before = poseAt(standing(HELD), 0);
    const first = poseAt(travel(HELD, STOP), 0);
    expect(first.settled).toBe(false);
    expect([first.leafDeg, first.boltDeg, first.arm, first.fire, first.env, first.recoil]).toEqual([
      before.leafDeg,
      before.boltDeg,
      before.arm,
      before.fire,
      before.env,
      before.recoil,
    ]);
    expect(first.dissolve).toBe(1);
  });

  it.each([
    ['rest to looking', REST, LOOKING],
    ['looking to first read', LOOKING, FIRST_READ],
    ['first read to held', FIRST_READ, HELD],
    ['read lost', FIRST_READ, LOOKING],
    ['held to proceed', HELD_ON_INK, PROCEED],
    ['held to stop', HELD, STOP],
    ['held to ask', HELD_ON_INK, ASK],
    ['dial to estimate', DIAL, ESTIMATE],
    ['stop back to rest', STOP, REST],
    ['ask back to rest', ASK, REST],
    ['proceed back to rest', PROCEED, REST],
    ['stop to its source view', STOP, setting(STANCES.stop, { ...overCamera, view: 'source' })],
  ] as const)('ends %s exactly on the settled pose of where it was going', (_name, from, to) => {
    const poses = trace(travel(from, to));
    expect(poses.at(-1)).toEqual(poseAt(standing(to), 0));
    expect(poses.length).toBeGreaterThan(2);
  });

  it('returns, for any time, the pose the stepped simulation has after that many steps', () => {
    for (const state of [travel(HELD, STOP), travel(HELD_ON_INK, PROCEED), travel(HELD_ON_INK, ASK), travel(DIAL, ESTIMATE), dissolve(HELD, SEALED_STOP)]) {
      const poses = trace(state);
      poses.forEach((pose, step) => {
        if (step % 7 === 0 || step === poses.length - 1) expect(poseAt(state, (step * 1000) / 120)).toEqual(pose);
      });
      // Between two steps the door holds the earlier one: time is counted in whole steps.
      expect(poseAt(state, 104)).toEqual(poses[12]);
    }
  });

  it('reads a negative or missing time as the first instant, and a late one as the end', () => {
    const state = travel(HELD, STOP);
    expect(poseAt(state, -40)).toEqual(poseAt(state, 0));
    expect(poseAt(state, Number.NaN)).toEqual(poseAt(state, 0));
    expect(poseAt(state, 60_000)).toEqual(poseAt(standing(STOP), 0));
    expect(poseAt(state, Number.POSITIVE_INFINITY)).toEqual(poseAt(state, 0));
  });

  it('is pure: the same state and time give the same pose, and the state is left as it was', () => {
    const state = Object.freeze(travel(Object.freeze(HELD), STOP));
    const snapshot = JSON.stringify(state);
    expect(poseAt(state, 300)).toEqual(poseAt(state, 300));
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('never opens a leaf past 90 degrees or shuts it past zero, between any two stances', () => {
    const settings = [...Object.values(STANCES).map((stance) => setting(stance)), FIRST_READ, LOOKING, SEALED_STOP];
    for (const from of settings) {
      for (const to of settings) {
        const poses = trace(travel(from, to));
        for (const pose of poses) {
          expect(pose.leafDeg).toBeLessThan(90);
          expect(pose.leafDeg).toBeGreaterThanOrEqual(0);
          // Round 4: on a stop the bolts kick back off the slam of the leaves before they drop.
          expect(pose.boltDeg).toBeGreaterThanOrEqual(MOVES.boltBraceDeg - 0.5);
          // Round 12: they drop past level and settle back onto the pins. Round 13: by about 20 degrees.
          // Round 16: a heavier first impact, by about 27 (motion.ts SPRINGS.boltDrop). Round 42: about 31.
          expect(pose.boltDeg).toBeLessThanOrEqual(122);
          expect(pose.fire).toBeGreaterThanOrEqual(0);
          expect(pose.fire).toBeLessThanOrEqual(1);
        }
        expect(poses.at(-1)?.settled).toBe(true);
      }
    }
  });
});

describe('dissolve: the sealed repeat and reduced motion', () => {
  const state = dissolve(HELD, SEALED_STOP);

  it('puts every part in its end pose from the first frame and only runs the dissolve', () => {
    const { dissolve: _d, settled: _s, ...end } = poseAt(standing(SEALED_STOP), 0);
    for (const pose of trace(state)) {
      const { dissolve: _dissolve, settled: _settled, ...parts } = pose;
      expect(parts).toEqual(end);
    }
  });

  it('runs linearly for 150 ms and no longer (L13)', () => {
    expect(at(state, 0).dissolve).toBe(0);
    expect(at(state, 75).dissolve).toBeCloseTo(0.5, 1);
    expect(at(state, 150).dissolve).toBe(1);
    expect(at(state, 150).settled).toBe(true);
    expect(settleMsOf(state)).toBe(150);
  });

  it('never lets a part travel into a sealed door, even when asked to travel', () => {
    for (const pose of trace(travel(HELD, SEALED_STOP))) {
      expect([pose.leafDeg, pose.boltDeg, pose.fire, pose.recoil]).toEqual([0, 90, 1, 0]);
    }
    expect(settleMsOf(travel(HELD, SEALED_STOP))).toBe(150);
  });

  it('lets the camera travel on a sealed door, to the source view and back, with no part moving', () => {
    const away = trace(travel(SEALED_STOP, setting(STANCES.stop, { form: 'sealed', view: 'source' })));
    expect(away.length).toBeGreaterThan(10);
    for (const pose of away) expect([pose.leafDeg, pose.boltDeg, pose.fire, pose.dissolve]).toEqual([0, 90, 1, 1]);
    expect(away.at(-1)?.camera.position[2]).toBeGreaterThan(POSES.rest.camera.position[2] * 1.5);
  });
});

// Round 26, lead decision: while a question is open the token stands proud of its seat, eased there in about 200 ms.
describe('the token standing proud on a question', () => {
  const question = travel(HELD_ON_INK, HELD_ON_INK);

  it('eases out over about 200 ms with no overshoot, then rests, and the pose is the held row throughout', () => {
    const shares = [0, 25, 50, 100, 150, 200, 300].map((t) => frameAt(question, t, true).proud);
    expect(shares[0]).toBe(0);
    shares.slice(1).forEach((share, i) => expect(share).toBeGreaterThan(shares[i] ?? 0));
    expect(frameAt(question, 100, true).proud).toBeLessThan(0.9);
    expect(frameAt(question, 200, true).proud).toBeGreaterThan(0.93);
    expect(Math.max(...[0, 100, 200, 300, 400, 600].map((t) => frameAt(question, t, true).proud))).toBeLessThanOrEqual(1);
    const rested = frameAt(question, 1200, true);
    expect(rested.proud).toBe(1);
    expect(rested.pose).toEqual(at(question, 1200));
    expect(rested.pose.settled).toBe(true);
  });

  it('stands proud from the first frame of a still and of a question met again, where nothing travels', () => {
    expect(frameAt(standing(HELD_ON_INK), 0, true).proud).toBe(1);
    expect(frameAt(dissolve(LOOKING, HELD), 0, true).proud).toBe(1);
  });

  it('stays seated when no question is open, and on a fired or offered door even when one is', () => {
    expect(frameAt(question, 1200).proud).toBe(0);
    expect(frameAt(standing(REST), 0).proud).toBe(0);
    expect(frameAt(travel(HELD, STOP), 1200, true).proud).toBe(0);
    expect(frameAt(travel(HELD_ON_INK, ASK), 1200, true).proud).toBe(0);
    expect(frameAt(standing(setting({ pose: 'ask', fired: false })), 0, true).proud).toBe(0);
  });
});

/**
 * Cook round 50. Round 49's S14 critics read the near leaf of a door turned 40 degrees, ajar at 31, as clipping past
 * the jamb. The leaves stand shut while the door is turned away and open as it comes round to face the viewer (look.ts
 * DIAL_LEAVES).
 */
const leafAt = (deltaDeg: number | null): number => poseAt(standing(setting({ pose: 'dial', deltaDeg, hint: false })), 0).leafDeg;

describe('the leaves on a turned dial (cook round 50)', () => {
  it('stands the leaves shut from 25 degrees away and open to 62 as the door faces the viewer', () => {
    for (const deltaDeg of [25, 40, -40, 85, 170]) expect(leafAt(deltaDeg)).toBe(LEAF_DEG.shut);
    for (const deltaDeg of [0, 5, -5]) expect(leafAt(deltaDeg)).toBe(LEAF_DEG.dialFacing);
    // Between, they open steadily as the door comes round.
    [24, 20, 15, 10, 6].map(leafAt).reduce((before, leaf) => {
      expect(leaf).toBeGreaterThan(before);
      return leaf;
    }, 0);
    // Before the first reading the door faces the viewer at the dial's own angle, as before.
    expect(leafAt(null)).toBe(LEAF_DEG.dial);
  });

  it('keeps the leaves in step with the turning door when the reading changes', () => {
    const poses = trace(travel(setting({ pose: 'dial', deltaDeg: 0, hint: false }), DIAL));
    expect(poses.at(-1)?.leafDeg).toBe(LEAF_DEG.shut);
    for (const pose of poses) {
      const turned = pose.yawRad / ((-40 * Math.PI) / 180);
      expect(Math.abs(1 - pose.leafDeg / LEAF_DEG.dialFacing - turned)).toBeLessThan(0.01);
    }
  });
});
