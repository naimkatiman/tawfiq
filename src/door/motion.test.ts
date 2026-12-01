/**
 * The motion table (spec 3.4) through `poseAt`: the phase offsets, runs and limits of each
 * move. Every literal below is one the spec states, or a bound that follows from one. Times
 * are counted in steps of 1/120 s, so an offset lands on the nearest step.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { POSES } from '../contract/samples.poses';
import { ASK, DIAL, ESTIMATE, FIRST_READ, HELD, HELD_ON_INK, LOOKING, OVER_CAMERA, PROCEED, REST, STEP_MS, STOP, setting, trace, travel } from './fixture';
import { PHASES, poseAt, settleMsOf } from './poses';

const overCamera = OVER_CAMERA;
const at = (state: DoorState, tMs: number): DoorPose => poseAt(state, tMs);

describe('stop: open, slam, bolt, fire, recoil', () => {
  const state = travel(HELD, STOP);

  it('lists the phase offsets of the motion table', () => {
    expect(PHASES.stop).toEqual({ open: 0, slam: 60, bolts: 220, fire: 220, recoil: 380 });
    expect(PHASES.proceed).toMatchObject({ pullBack: 0, swing: 80, fire: 80 });
    expect(PHASES.ask).toEqual({ shut: 0, arm: 160, fire: 160 });
  });

  it('opens up to 4 degrees first, then slams shut', () => {
    const held = POSES.held.leafDeg;
    expect(at(state, 40).leafDeg).toBeGreaterThan(held + 1);
    for (const pose of trace(state)) expect(pose.leafDeg).toBeLessThanOrEqual(held + 4);
    expect(at(state, 140).leafDeg).toBeLessThan(held);
    expect(at(state, 220).leafDeg).toBeLessThan(4);
    expect(at(state, 320).leafDeg).toBeLessThan(0.3);
  });

  it('keeps the bolts stowed until 220 ms, then drops both to 90 degrees', () => {
    expect(at(state, 219).boltDeg).toBe(0);
    expect(at(state, 320).boltDeg).toBeGreaterThan(30);
    expect(at(state, 320).boltDeg).toBeLessThan(90);
    expect(at(state, 600).boltDeg).toBe(90);
  });

  it('runs the fire front from 220 ms for 160 ms, as a front and never as a jump', () => {
    expect(at(state, 219).fire).toBe(0);
    expect(at(state, 300).fire).toBeCloseTo(0.5, 1);
    expect(at(state, 380).fire).toBe(1);
    expect(at(state, 300).hue).toBe('stop');
    const fires = trace(state).map((pose) => pose.fire);
    fires.reduce((before, fire) => {
      expect(fire).toBeGreaterThanOrEqual(before);
      // 160 ms is about 19 steps, so no step may move the front by more than a tenth.
      expect(fire - before).toBeLessThan(0.1);
      return fire;
    }, 0);
  });

  it('knocks the door back 0.025 at 380 ms, over 30 ms, and returns it over 60 ms', () => {
    expect(at(state, 379).recoil).toBe(0);
    const recoils = trace(state).map((pose) => pose.recoil);
    expect(Math.min(...recoils)).toBe(-0.025);
    // Out by 380 + 30 and back by 380 + 30 + 60, each to the nearest step of 8.3 ms.
    const deepestMs = recoils.indexOf(-0.025) * STEP_MS;
    expect(Math.abs(deepestMs - 410)).toBeLessThanOrEqual(STEP_MS);
    expect(at(state, 440).recoil).toBeGreaterThan(-0.025);
    expect(at(state, 440).recoil).toBeLessThan(0);
    expect(at(state, 470 + STEP_MS).recoil).toBe(0);
  });

  it('darkens the stage to 0.75 and has every part within 2 percent of its travel by 510 ms', () => {
    expect(at(state, 600).env).toBe(0.75);
    // "Settles" in the spec is the 2 percent mark. 510 is the last frame of its stop strip.
    const last = at(state, 510);
    expect(last.boltDeg).toBeGreaterThan(90 * 0.98);
    expect(last.leafDeg).toBeLessThan(POSES.held.leafDeg * 0.02);
    expect([last.fire, last.recoil]).toEqual([1, 0]);
    // The canvas stops drawing a little later, once the bolts are within a third of a pixel.
    const settle = settleMsOf(state);
    expect(settle).toBeGreaterThanOrEqual(470);
    expect(settle).toBeLessThanOrEqual(600);
  });

  it('does not slam again, or recoil, when only the view changes', () => {
    const toSource = travel(STOP, setting(STANCES.stop, { ...overCamera, view: 'source' }));
    for (const pose of trace(toSource)) {
      expect([pose.leafDeg, pose.boltDeg, pose.recoil, pose.fire]).toEqual([0, 90, 0, 1]);
    }
  });
});

describe('proceed: pull back, swing, fire from the threshold', () => {
  const state = travel(HELD_ON_INK, PROCEED);

  it('pulls the leaves back by at most 2 degrees before the swing starts at 80 ms', () => {
    const held = POSES.held.leafDeg;
    expect(at(state, 75).leafDeg).toBeLessThan(held);
    for (const pose of trace(state)) expect(pose.leafDeg).toBeGreaterThanOrEqual(held - 2);
    expect(at(state, 400).leafDeg).toBeGreaterThan(60);
  });

  it('overshoots 85 degrees once, to at most 88, and settles on 85', () => {
    const peak = Math.max(...trace(state).map((pose) => pose.leafDeg));
    expect(peak).toBeGreaterThan(85);
    expect(peak).toBeLessThanOrEqual(88);
    expect(trace(state).at(-1)?.leafDeg).toBe(85);
  });

  it('runs the front, the Beyond plane and the spill from 80 ms for 240 ms', () => {
    const before = at(state, 79);
    expect([before.fire, before.beyond, before.spill]).toEqual([0, 0, 0]);
    const half = at(state, 200);
    for (const value of [half.fire, half.beyond, half.spill]) expect(value).toBeCloseTo(0.5, 1);
    const after = at(state, 320 + STEP_MS);
    expect([after.fire, after.beyond, after.spill, after.env]).toEqual([1, 1, 1, 1.15]);
  });

  it('leaves the light off when the stance says so, as over a camera image', () => {
    const noLight = travel(HELD, setting({ pose: 'proceed', fired: true, light: false }, overCamera));
    for (const pose of trace(noLight)) expect([pose.beyond, pose.spill]).toEqual([0, 0]);
  });
});

describe('ask: shut, then the arm lands the token on its stop', () => {
  const state = travel(HELD_ON_INK, ASK);

  it('shuts the leaves and keeps the arm seated until 160 ms', () => {
    expect(at(state, 159).arm).toBe(0);
    expect(at(state, 159).leafDeg).toBeLessThan(POSES.held.leafDeg);
    expect(at(state, 600).leafDeg).toBe(0);
  });

  it('swings the arm out to its stop and never through it', () => {
    const arms = trace(state).map((pose) => pose.arm);
    expect(Math.max(...arms)).toBeLessThanOrEqual(1);
    expect(arms.at(-1)).toBe(1);
    // It lands with speed left, comes a little way off the stop and settles back on it.
    const rebound = arms.findIndex((arm, i) => i > 0 && arm < (arms[i - 1] ?? 0));
    expect(rebound).toBeGreaterThan(0);
    expect(arms[rebound - 1]).toBeGreaterThan(0.95);
    expect(Math.min(...arms.slice(rebound))).toBeGreaterThan(0.9);
  });

  it('fires the token alone, from 160 ms for 300 ms, and leaves the door, bolts and rig at rest', () => {
    expect(at(state, 159).fire).toBe(0);
    expect(at(state, 310).fire).toBeCloseTo(0.5, 1);
    expect(at(state, 460).fire).toBe(1);
    for (const pose of trace(state)) {
      expect(pose.hue).toBe('ask');
      expect([pose.boltDeg, pose.env, pose.recoil, pose.beyond]).toEqual([0, 1, 0, 0]);
    }
  });
});

describe('estimate: the camera comes down while the leaves open, unfired', () => {
  const state = travel(DIAL, ESTIMATE);

  it('travels on an arc from the dial view to the standard view', () => {
    const poses = trace(state);
    expect(poses[0]?.camera).toEqual(POSES.dial.camera);
    expect(poses.at(-1)?.camera).toEqual(POSES.estimate.camera);
    const heights = poses.map((pose) => pose.camera.position[1]);
    heights.reduce((before, height) => {
      expect(height).toBeLessThanOrEqual(before + 1e-9);
      return height;
    });
    const distances = poses.map((pose) => Math.hypot(...pose.camera.position.map((value, i) => value - (pose.camera.lookAt[i] ?? 0))));
    // An arc: the camera never comes closer to the door than its nearer resting place.
    for (const distance of distances) expect(distance).toBeGreaterThan(8.39);
  });

  it('opens to 85 degrees with no overshoot and never fires', () => {
    for (const pose of trace(state)) {
      expect(pose.leafDeg).toBeLessThanOrEqual(85);
      expect([pose.hue, pose.fire, pose.env]).toEqual([null, 0, 1]);
    }
  });

  it('turns back to face the viewer, and brings the light up only once the camera is on its way down', () => {
    expect(at(state, 0).yawRad).toBeCloseTo((-40 * Math.PI) / 180, 9);
    expect(at(state, 100).beyond).toBe(0);
    const end = trace(state).at(-1);
    expect([end?.yawRad, end?.beyond, end?.spill]).toEqual([0, 1, 1]);
  });
});

describe('the smaller moves of the table', () => {
  it('opens from rest to looking on the 0.38 s spring: within 2 percent by about 353 ms', () => {
    const state = travel(REST, LOOKING);
    expect(Math.abs(at(state, 380).leafDeg - 88)).toBeLessThan(0.02 * 58);
    expect(Math.abs(at(state, 200).leafDeg - 88)).toBeGreaterThan(0.02 * 58);
  });

  it('closes on a first read and locks on the 0.22 s spring: within 2 percent by about 204 ms', () => {
    expect(Math.abs(at(travel(LOOKING, FIRST_READ), 230).leafDeg - 40)).toBeLessThan(0.02 * 48);
    expect(Math.abs(at(travel(LOOKING, FIRST_READ), 100).leafDeg - 40)).toBeGreaterThan(0.02 * 48);
    expect(Math.abs(at(travel(FIRST_READ, HELD), 230).leafDeg - 24)).toBeLessThan(0.02 * 16);
  });

  it('presses a roundel onto its socket in 50 ms, where it stops dead, and springs it back on release', () => {
    const down = travel(REST, setting(STANCES.rest, { roundel: 'food' }));
    expect(at(down, 25).roundels.food).toBeCloseTo(-0.015, 3);
    expect(at(down, 50).roundels.food).toBe(-0.03);
    for (const pose of trace(down)) expect(pose.roundels.food).toBeGreaterThanOrEqual(-0.03);
    expect(settleMsOf(down)).toBeCloseTo(50, 0);
    const up = trace(travel(setting(STANCES.rest, { roundel: 'food' }), REST));
    expect(up.at(-1)?.roundels.food).toBe(0);
    for (const pose of up) expect(pose.roundels.food).toBeLessThanOrEqual(0);
  });

  it('follows the qibla reading on the 0.12 s spring', () => {
    const turned = travel(DIAL, setting({ pose: 'dial', deltaDeg: 10, hint: false }));
    const target = (-10 * Math.PI) / 180;
    const span = (30 * Math.PI) / 180;
    expect(Math.abs(at(turned, 150).yawRad - target)).toBeLessThan(0.02 * span);
    expect(Math.abs(at(turned, 50).yawRad - target)).toBeGreaterThan(0.02 * span);
    expect(at(turned, 150).camera).toEqual(POSES.dial.camera);
  });

  it('acts out "turn sideways" a quarter turn and back, at most three times, only when the hint appears', () => {
    const plain = setting({ pose: 'closing', progress: 0.5, hint: false });
    const hinting = setting({ pose: 'closing', progress: 0.5, hint: true });
    const poses = trace(travel(plain, hinting));
    const yaws = poses.map((pose) => pose.yawRad);
    expect(Math.max(...yaws)).toBeGreaterThan(Math.PI / 2 - 0.05);
    expect(Math.max(...yaws)).toBeLessThanOrEqual(Math.PI / 2);
    expect(at(travel(plain, hinting), 590).yawRad).toBeGreaterThan(Math.PI / 2 - 0.1);
    const turns = yaws.filter((yaw, i) => i > 0 && (yaws[i - 1] ?? 0) < Math.PI / 4 && yaw >= Math.PI / 4).length;
    expect(turns).toBe(3);
    expect(poses.at(-1)?.yawRad).toBe(0);
    // A change of progress under a hint that is already showing does not act it out again.
    for (const pose of trace(travel(hinting, setting({ pose: 'closing', progress: 0.75, hint: true })))) expect(pose.yawRad).toBe(0);
  });

  it('tips the plinth through a figure of eight, at most three times, and brings it level', () => {
    const hinting = setting({ pose: 'dial', deltaDeg: 40, hint: true });
    const poses = trace(travel(DIAL, hinting));
    const tips = poses.map((pose) => pose.tipRad);
    expect(Math.max(...tips.map(([x]) => Math.abs(x)))).toBeGreaterThan(0.02);
    expect(Math.max(...tips.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z))))).toBeLessThan(0.15);
    const swings = (values: readonly number[]): number => values.filter((value, i) => i > 0 && (values[i - 1] ?? 0) <= 0 && value > 0).length;
    // One axis rocks once a loop and the other twice: that is what closes the eight.
    expect(swings(tips.map(([x]) => x))).toBe(3);
    expect(swings(tips.map(([, z]) => z))).toBe(6);
    expect(poses.at(-1)?.tipRad).toEqual([0, 0]);
  });

  it('lifts the bolts before the leaves open again', () => {
    const state = travel(STOP, REST);
    expect(at(state, 150).boltDeg).toBeLessThan(90);
    expect(at(state, 150).leafDeg).toBe(0);
    const poses = trace(state);
    expect(poses.at(-1)?.hue).toBeNull();
    // The hue leaves as a front running back, and is reported until it has gone.
    const fading = poses.filter((pose) => pose.fire > 0 && pose.fire < 1);
    expect(fading.length).toBeGreaterThan(5);
    for (const pose of fading) expect(pose.hue).toBe('stop');
  });
});
