/**
 * `DoorPose` against the state table of spec section 4.3. The sample poses are checked against
 * what the table says about each row relative to the others (which row has the bolts down,
 * which lets light through, which stage is the darkest), and against the stance of the same
 * name, so the pose vocabulary and the stance vocabulary cannot drift apart.
 */
import { describe, expect, it } from 'vitest';
import { FIRE_HUES, hueOf, type DoorPose } from './door';
import { STANCES } from './samples';
import { POSES, POSES_IN_MOTION } from './samples.poses';

const settled: readonly (readonly [string, DoorPose])[] = Object.entries(POSES);
const names = (pick: (pose: DoorPose) => boolean): readonly string[] => settled.filter(([, pose]) => pick(pose)).map(([name]) => name);
const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((value, i) => value - (b[i] ?? 0)));

describe('the settled poses of section 4.3', () => {
  it('cover the rows of the table: rest, looking, held, proceed, stop, ask, estimate, sealed, and the dial view', () => {
    expect(Object.keys(POSES).sort()).toEqual(['ask', 'dial', 'estimate', 'held', 'looking', 'proceed', 'rest', 'sealed', 'stop']);
    for (const [name, pose] of settled) {
      expect(pose.settled, name).toBe(true);
      expect(pose.dissolve, name).toBe(1);
    }
  });

  it('carry the hue the stance of the same name carries, and none anywhere else (L21)', () => {
    for (const hue of FIRE_HUES) expect(POSES[hue].hue).toBe(hueOf(STANCES[hue]));
    for (const name of ['rest', 'looking', 'held', 'estimate'] as const) {
      expect(POSES[name].hue).toBe(hueOf(STANCES[name]));
      expect(POSES[name].hue).toBeNull();
      expect(POSES[name].fire).toBe(0);
    }
    expect(POSES.dial.hue).toBe(hueOf(STANCES.dial));
  });

  it('shut the leaves on stop and ask, and open them widest while looking', () => {
    expect(names((pose) => pose.leafDeg === 0)).toEqual(['stop', 'ask', 'sealed']);
    const widest = Math.max(...settled.map(([, pose]) => pose.leafDeg));
    expect(names((pose) => pose.leafDeg === widest)).toEqual(['looking']);
    // The leaves never pass 90, and proceed stops short of the viewfinder angle so a fired blade stays in the doorway.
    expect(widest).toBeLessThan(90);
    expect(POSES.proceed.leafDeg).toBeLessThan(POSES.looking.leafDeg);
    expect(POSES.estimate.leafDeg).toBe(POSES.proceed.leafDeg);
    expect(POSES.held.leafDeg).toBeLessThan(POSES.rest.leafDeg);
    expect(POSES.held.leafDeg).toBeGreaterThan(0);
  });

  it('drop the bolts only on stop, and hold the token out only on ask', () => {
    expect(names((pose) => pose.boltDeg > 0)).toEqual(['stop', 'sealed']);
    expect(names((pose) => pose.arm > 0)).toEqual(['ask']);
  });

  it('let light through only on a proceed and on the estimate', () => {
    expect(names((pose) => pose.beyond > 0 || pose.spill > 0)).toEqual(['proceed', 'estimate']);
  });

  it('make stop the darkest live stage, proceed the brightest, and the sealed repeat darker than both', () => {
    const live = settled.filter(([name]) => name !== 'sealed');
    const env = (name: keyof typeof POSES): number => POSES[name].env;
    for (const [name, pose] of live) {
      if (name !== 'stop') expect(pose.env, name).toBeGreaterThan(env('stop'));
      if (name !== 'proceed') expect(pose.env, name).toBeLessThan(env('proceed'));
    }
    expect(env('sealed')).toBeLessThan(env('stop'));
    expect(POSES.sealed.sun).toBeLessThan(POSES.stop.sun);
    expect(names((pose) => pose.sealed)).toEqual(['sealed']);
  });

  it('keep the sealed repeat in its earlier pose, with its hue', () => {
    const { stop, sealed } = POSES;
    expect([sealed.leafDeg, sealed.boltDeg, sealed.arm, sealed.hue, sealed.fire]).toEqual([stop.leafDeg, stop.boltDeg, stop.arm, stop.hue, stop.fire]);
    // S07 stands on the Ink stage with no camera still, so the ground disc is back.
    expect([stop.ground, sealed.ground]).toEqual([false, true]);
  });

  it('look down on the dial from above and turn the object, where every other row uses the standard view unturned', () => {
    const standard = POSES.rest.camera;
    expect(names((pose) => distance(pose.camera.position, standard.position) > 0)).toEqual(['dial']);
    expect(names((pose) => pose.yawRad !== 0)).toEqual(['dial']);
    expect(POSES.dial.camera.position[1]).toBeGreaterThan(standard.position[1]);
    // The view is turned by the negative of the reading, clamped inside a quarter turn.
    expect(POSES.dial.yawRad).toBeLessThan(0);
    expect(Math.abs(POSES.dial.yawRad)).toBeLessThan(Math.PI / 2);
  });
});

describe('frames in motion', () => {
  it('are not settled, so the canvas keeps drawing', () => {
    for (const [name, pose] of Object.entries(POSES_IN_MOTION)) expect(pose.settled, name).toBe(false);
  });

  it('hold a fire front part of the way across with the bolts already down', () => {
    const { stopFiring } = POSES_IN_MOTION;
    expect(stopFiring.hue).toBe('stop');
    expect(stopFiring.fire).toBeGreaterThan(0);
    expect(stopFiring.fire).toBeLessThan(1);
    expect(stopFiring.boltDeg).toBe(POSES.stop.boltDeg);
  });

  it('hold the camera between the dial view and the standard view while the leaves open', () => {
    const { camera, leafDeg, hue } = POSES_IN_MOTION.estimateArc;
    const height = camera.position[1];
    expect(height).toBeLessThan(POSES.dial.camera.position[1]);
    expect(height).toBeGreaterThan(POSES.estimate.camera.position[1]);
    expect(leafDeg).toBeGreaterThan(POSES.rest.leafDeg);
    expect(leafDeg).toBeLessThan(POSES.estimate.leafDeg);
    expect(hue).toBeNull();
  });

  it('hold a cross-dissolve part of the way, with every part already in its end pose', () => {
    const { dissolve, settled: done, ...parts } = POSES_IN_MOTION.dissolving;
    const { dissolve: end, settled: rested, ...endParts } = POSES.sealed;
    expect(dissolve).toBeGreaterThan(0);
    expect(dissolve).toBeLessThan(end);
    expect([done, rested]).toEqual([false, true]);
    expect(parts).toEqual(endParts);
  });
});
