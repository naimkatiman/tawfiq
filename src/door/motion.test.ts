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
import { VIEWS } from './dims';
import { LEAF_DEG, MOVES, PROCEED_STOP_DEG, RUNS } from './motion';
import { PHASES, poseAt, settleMsOf } from './poses';

const overCamera = OVER_CAMERA;
const at = (state: DoorState, tMs: number): DoorPose => poseAt(state, tMs);

/** The step on which a channel first strikes its stop: it reaches the stop, or turns back just short of it. */
function strikeMs(values: readonly number[], stop: number, near: number): number {
  const step = values.findIndex((value, i) => i > 0 && (value === stop || (value > near && value < (values[i - 1] ?? 0))));
  return step * STEP_MS;
}

describe('stop: brace, slam, draw in and wind up, bolts drop past level and settle, fire on the crossing, recoil', () => {
  const state = travel(HELD, STOP);

  it('lists the phase offsets of the motion table, with the fire and recoil where the bolts pass level', () => {
    expect(PHASES.stop).toEqual({ open: 0, slam: 70, pull: 200, brace: 200, bolts: 290, seat: 320, fire: 400, recoil: 400 });
    expect(PHASES.proceed).toMatchObject({ pullBack: 0, swing: 130, fire: 230, light: 180 });
    expect(PHASES.ask).toEqual({ shut: 0, lift: 200, arm: 420, fire: 520, land: 634 });
  });

  // Round 13: up to 5 degrees, from 12, so the slate stays dark and the seam stays shut (r12 strip food-stop).
  it('opens up to 5 degrees first, then slams shut at full speed and rings off the jambs', () => {
    const held = POSES.held.leafDeg;
    const leaves = trace(state).map((pose) => pose.leafDeg);
    expect(MOVES.openDeg).toBe(5);
    expect(at(state, 50).leafDeg).toBeGreaterThan(held + 0.7 * MOVES.openDeg);
    for (const leaf of leaves) expect(leaf).toBeLessThanOrEqual(held + MOVES.openDeg);
    for (const leaf of leaves) expect(leaf).toBeGreaterThanOrEqual(0);
    // A fall, not a spring: it is still gathering speed when it lands.
    const lastStep = (ms: number): number => (at(state, ms).leafDeg - at(state, ms + STEP_MS).leafDeg);
    expect(lastStep(130)).toBeGreaterThan(lastStep(100));
    // It comes off the jambs once, visibly, and seats before the lock begins.
    const landed = leaves.findIndex((leaf, i) => i > 8 && leaf > (leaves[i - 1] ?? 0));
    expect(landed * STEP_MS).toBeGreaterThan(120);
    expect(landed * STEP_MS).toBeLessThan(170);
    expect(Math.max(...leaves.slice(landed, landed + 12))).toBeGreaterThan(1.5);
    expect(at(state, PHASES.stop.pull).leafDeg).toBe(0);
  });

  // Round 12, lead decision: one beat of anticipation before the bars move (r11 strip food-stop).
  it('draws the leaves in a touch and winds the bolts up before the drop, then shuts the leaves under the bars', () => {
    const wound = at(state, PHASES.stop.bolts);
    expect(wound.leafDeg).toBeGreaterThan(MOVES.pullInDeg * 0.85);
    expect(wound.boltDeg).toBeLessThan(MOVES.boltBraceDeg * 0.85);
    expect(at(state, PHASES.stop.pull - STEP_MS).boltDeg).toBe(0);
    for (const pose of trace(state)) expect(pose.leafDeg).toBeLessThanOrEqual(POSES.held.leafDeg + MOVES.openDeg);
    expect(at(state, PHASES.stop.fire + 40).leafDeg).toBeLessThan(0.5);
  });

  // Round 13: about 20 degrees past level, from 10, and back about 4 short of it, each held for more than a strip frame.
  it('drops the bolts past level, about 20 degrees, back short of it and onto the pins', () => {
    const bolts = trace(state).map((pose) => pose.boltDeg);
    const cross = bolts.findIndex((bolt) => bolt >= 90);
    // The fire and the recoil start on the step the bolts pass level.
    expect(Math.abs(cross * STEP_MS - PHASES.stop.fire)).toBeLessThanOrEqual(STEP_MS);
    const peak = Math.max(...bolts);
    expect(peak).toBeGreaterThan(106);
    expect(peak).toBeLessThan(112);
    // Readable on frames 50 ms apart: past 95 degrees for at least 100 ms.
    expect(bolts.filter((bolt) => bolt > 95).length * STEP_MS).toBeGreaterThan(100);
    const after = bolts.slice(bolts.indexOf(peak));
    expect(Math.min(...after)).toBeLessThan(88);
    expect(Math.min(...after)).toBeGreaterThan(84);
    // Short of level for at least 100 ms, then back up onto the pins.
    expect(after.filter((bolt) => bolt < 88.5).length * STEP_MS).toBeGreaterThan(100);
    expect(bolts.at(-1)).toBe(90);
  });

  it('runs the glaze change from the crossing for 240 ms, in steps and never as a jump', () => {
    expect(RUNS.fire.stop).toBe(240);
    expect(at(state, PHASES.stop.fire - STEP_MS).fire).toBe(0);
    expect(at(state, PHASES.stop.fire + 120).fire).toBeCloseTo(0.5, 1);
    expect(at(state, PHASES.stop.fire + 240 + STEP_MS).fire).toBe(1);
    expect(at(state, 450).hue).toBe('stop');
    const fires = trace(state).map((pose) => pose.fire);
    fires.reduce((before, fire) => {
      expect(fire).toBeGreaterThanOrEqual(before);
      expect(fire - before).toBeLessThan(0.1);
      return fire;
    }, 0);
  });

  it('knocks the door back 0.025 on the crossing, over 30 ms, and returns it over 60 ms', () => {
    expect(at(state, PHASES.stop.recoil - STEP_MS).recoil).toBe(0);
    const recoils = trace(state).map((pose) => pose.recoil);
    expect(Math.min(...recoils)).toBe(-0.025);
    const deepestMs = recoils.indexOf(-0.025) * STEP_MS;
    expect(Math.abs(deepestMs - (PHASES.stop.recoil + 30))).toBeLessThanOrEqual(STEP_MS);
    expect(at(state, PHASES.stop.recoil + 90 + STEP_MS).recoil).toBe(0);
  });

  // Round 12: at rest by about 700 ms, from 510, for the anticipation beat and the bolts' settle.
  // Round 13: by about 890 ms, for the larger overshoot and its settle.
  it('darkens the stage to 0.75 and has every part at rest by 900 ms', () => {
    expect(at(state, 800).env).toBe(0.75);
    const last = at(state, 900);
    expect([last.boltDeg, last.leafDeg, last.fire, last.recoil]).toEqual([90, 0, 1, 0]);
    const settle = settleMsOf(state);
    expect(settle).toBeGreaterThanOrEqual(800);
    expect(settle).toBeLessThanOrEqual(900);
  });

  it('does not slam again, or recoil, when only the view changes', () => {
    const toSource = travel(STOP, setting(STANCES.stop, { ...overCamera, view: 'source' }));
    for (const pose of trace(toSource)) {
      expect([pose.leafDeg, pose.boltDeg, pose.recoil, pose.fire]).toEqual([0, 90, 0, 1]);
    }
  });
});

describe('proceed: pull back, swing onto the stop and ring down, fire along the glaze', () => {
  const state = travel(HELD_ON_INK, PROCEED);

  // Round 13: 13 degrees, from 7, held until the swing at 130 ms, so a strip frame finds the pull.
  it('pulls the leaves in by at most 13 degrees and holds them there until the swing starts at 130 ms', () => {
    const held = POSES.held.leafDeg;
    expect(at(state, 85).leafDeg).toBeLessThan(held - 0.85 * MOVES.pullBackDeg);
    expect(at(state, 125).leafDeg).toBeLessThan(held - 0.85 * MOVES.pullBackDeg);
    for (const pose of trace(state)) expect(pose.leafDeg).toBeGreaterThanOrEqual(held - MOVES.pullBackDeg);
    expect(at(state, 290).leafDeg).toBeGreaterThan(60);
  });

  // Round 9: open at 72, onto a stop at 76, from 85 onto 88 (motion.ts LEAF_DEG, PROCEED_STOP_DEG).
  it('overshoots 72 degrees onto the stop at 76, never past it, rings down and settles on 72', () => {
    const leaves = trace(state).map((pose) => pose.leafDeg);
    const peak = Math.max(...leaves);
    expect(peak).toBeGreaterThan(PROCEED_STOP_DEG - 1);
    expect(peak).toBeLessThanOrEqual(PROCEED_STOP_DEG);
    // After the peak it falls back below 72 at least once: a rebound, then the settle.
    expect(Math.min(...leaves.slice(leaves.indexOf(peak)))).toBeLessThan(LEAF_DEG.proceed - 0.1);
    expect(leaves.at(-1)).toBe(LEAF_DEG.proceed);
  });

  // Round 13: the glaze change runs 240 ms from the leaves passing about 45 degrees; the light leads it
  // by 50 ms on a spring that eases onto its level and settles, from a straight 300 ms run.
  it('changes the glaze from 230 ms for 240 ms, as the leaves pass about 45 degrees, after the light has come up', () => {
    const before = at(state, 179);
    expect([before.fire, before.beyond, before.spill]).toEqual([0, 0, 0]);
    expect(at(state, 229).fire).toBe(0);
    expect(at(state, 229).beyond).toBeGreaterThan(0.2);
    expect(at(state, 235).leafDeg).toBeGreaterThan(45);
    expect(at(state, 230 - 2 * STEP_MS).leafDeg).toBeLessThan(60);
    expect(at(state, 350).fire).toBeCloseTo(0.5, 1);
    expect(at(state, 470 + STEP_MS).fire).toBe(1);
    // Eased: most of the way up by the middle of the glaze change, and still settling after it.
    expect(at(state, 330).beyond).toBeGreaterThan(0.75);
    expect(at(state, 480).beyond).toBeGreaterThan(0.95);
    const end = trace(state).at(-1);
    expect([end?.fire, end?.beyond, end?.spill, end?.env]).toEqual([1, 1, 1, 1.15]);
    const lights = trace(state).map((pose) => pose.beyond);
    lights.reduce((previous, light) => {
      expect(light).toBeGreaterThanOrEqual(previous);
      expect(light).toBeLessThanOrEqual(1);
      return light;
    }, 0);
  });

  it('leaves the light off when the stance says so, as over a camera image', () => {
    const noLight = travel(HELD, setting({ pose: 'proceed', fired: true, light: false }, overCamera));
    for (const pose of trace(noLight)) expect([pose.beyond, pose.spill]).toEqual([0, 0]);
  });
});

describe('ask: shut, lift the token off its seat, drop it out onto its stop, fire it', () => {
  const state = travel(HELD_ON_INK, ASK);

  it('shuts the leaves first and keeps the token seated until 200 ms', () => {
    expect(at(state, 199).arm).toBe(0);
    expect(at(state, 199).leafDeg).toBeLessThan(1);
    expect(at(state, 600).leafDeg).toBe(0);
  });

  it('lifts the token off its seat before the arm swings it out', () => {
    // Round 5: a beat of its own, held long enough for a strip frame 100 ms apart to find it.
    for (const ms of [330, 380, 419]) {
      const lifted = at(state, ms).arm;
      expect(lifted).toBeGreaterThan(MOVES.armLift * 0.9);
      expect(lifted).toBeLessThanOrEqual(MOVES.armLift + 0.005);
    }
    expect(at(state, 500).arm).toBeGreaterThan(0.25);
    expect(at(state, 500).arm).toBeLessThan(0.9);
  });

  it('drops the arm onto its stop and never through it, comes off it once and settles', () => {
    const arms = trace(state).map((pose) => pose.arm);
    expect(Math.max(...arms)).toBeLessThanOrEqual(1);
    expect(arms.at(-1)).toBe(1);
    const landed = strikeMs(arms, 1, 0.9);
    expect(Math.abs(landed - PHASES.ask.land)).toBeLessThanOrEqual(STEP_MS);
    const rebound = Math.min(...arms.slice(Math.round(landed / STEP_MS)));
    expect(rebound).toBeLessThan(0.95);
    expect(rebound).toBeGreaterThan(0.8);
  });

  // Round 13: from the middle of the drop for 240 ms, half way on the landing, so the token goes from its grey seat to blue.
  it('fires the token alone, from the middle of its drop for 240 ms, and leaves the door, bolts and rig at rest', () => {
    expect(at(state, PHASES.ask.fire - STEP_MS).fire).toBe(0);
    expect(at(state, PHASES.ask.fire).arm).toBeGreaterThan(0.25);
    expect(at(state, PHASES.ask.fire).arm).toBeLessThan(0.5);
    expect(at(state, PHASES.ask.land).fire).toBeGreaterThan(0.4);
    expect(at(state, PHASES.ask.land).fire).toBeLessThan(0.6);
    expect(at(state, PHASES.ask.fire + 240 + STEP_MS).fire).toBe(1);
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
    expect(poses[0]?.camera).toEqual(VIEWS.dial);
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

  it('opens to 72 degrees with no overshoot and never fires', () => {
    for (const pose of trace(state)) {
      expect(pose.leafDeg).toBeLessThanOrEqual(LEAF_DEG.estimate);
      expect([pose.hue, pose.fire, pose.env]).toEqual([null, 0, 1]);
    }
  });

  it('turns back to face the viewer, and brings the light up only once the camera is on its way down', () => {
    expect(at(state, 0).yawRad).toBeCloseTo((-40 * Math.PI) / 180, 9);
    // Round 7: the dial's own light through the doorway (look.ts DIAL_LIGHT) holds until then.
    expect(at(state, 100).beyond).toBe(at(state, 0).beyond);
    expect(at(state, 199).beyond).toBe(at(state, 0).beyond);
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
    expect(at(turned, 150).camera).toEqual(VIEWS.dial);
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
    // The hue leaves along the glaze change run back, and is reported until it has gone.
    const fading = poses.filter((pose) => pose.fire > 0 && pose.fire < 1);
    expect(fading.length).toBeGreaterThan(5);
    for (const pose of fading) expect(pose.hue).toBe('stop');
  });
});
