/**
 * The motion table (spec 3.4) through `poseAt`: the phase offsets, runs and limits of each
 * move. Every literal below is one the spec states, or a bound that follows from one. Times
 * are counted in steps of 1/120 s, so an offset lands on the nearest step.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { POSES } from '../contract/samples.poses';
import { ASK, DIAL, ESTIMATE, FIRST_READ, HELD, HELD_ON_INK, LOOKING, OVER_CAMERA, PROCEED, REST, STEP_MS, STOP, setting, trace, traceFrames, travel } from './fixture';
import { VIEWS } from './dims';
import { LEAF_DEG, MOVES, PROCEED_STOP_DEG, RUNS } from './motion';
import { PHASES, poseAt, settleMsOf } from './poses';

const overCamera = OVER_CAMERA;
const at = (state: DoorState, tMs: number): DoorPose => poseAt(state, tMs);

describe('stop: open in an arc, slam and seat, wind up, bolts drop past level once and settle, one a beat behind the other, glaze over the whole drop to the lock, the door dips on the lock', () => {
  const state = travel(HELD, STOP);

  it('lists the phase offsets of the motion table, with the recoil where the bolts pass level', () => {
    // Round 42: the stop's slam from 130 and its slower drop (release 417, lock 550, deepest 633). The proceed keeps round 20's
    // timing (round 42's single overshoot and longer glaze lost its strip with all three critics).
    expect(PHASES.stop).toEqual({ open: 0, slam: 130, brace: 317, bolts: 417, fire: 417, recoil: 550, bounce: 633, trail: 25 });
    expect(PHASES.proceed).toEqual({ pullBack: 0, swing: 130, fire: 205, light: 250, back: 317, settle: 459 });
    // Round 21, lead decision: round 19's ask colour timing again, the glaze over the drop.
    expect(PHASES.ask).toEqual({ shut: 0, lift: 200, arm: 420, fire: 420, land: 550 });
  });

  // Round 14: an arc to 44 degrees held a beat. Round 15 cut it; round 16, lead decision: restored, to 48 (r15 strip food-stop: five frames of one closed door).
  // Round 18, lead decision: a committed wind-up to 60 (r17 strip food-stop: "barely legible").
  // Round 23 cut it to a shudder of about 11; round 25, lead decision: round 22's wide opening again (r24 strip food-stop lost to it).
  it('swings open 36 degrees in an arc and holds there, then slams shut at full speed and rings off the jambs', () => {
    const held = POSES.held.leafDeg;
    const leaves = trace(state).map((pose) => pose.leafDeg);
    expect(MOVES.openDeg).toBe(36);
    expect(at(state, 25).leafDeg).toBeGreaterThan(held + 0.4 * MOVES.openDeg);
    expect(at(state, 100).leafDeg).toBeGreaterThan(held + 0.9 * MOVES.openDeg);
    expect(at(state, PHASES.stop.slam).leafDeg).toBeGreaterThan(held + 0.97 * MOVES.openDeg);
    for (const leaf of leaves) expect(leaf).toBeLessThanOrEqual(held + MOVES.openDeg);
    for (const leaf of leaves) expect(leaf).toBeGreaterThanOrEqual(0);
    // A fall, not a spring: it is still gathering speed when it lands.
    const lastStep = (ms: number): number => at(state, ms).leafDeg - at(state, ms + STEP_MS).leafDeg;
    expect(lastStep(230)).toBeGreaterThan(lastStep(190));
    // It comes off the jambs once, visibly, and seats before the lock begins.
    const slam = Math.round(PHASES.stop.slam / STEP_MS);
    const landed = leaves.findIndex((leaf, i) => i > slam + 2 && leaf > (leaves[i - 1] ?? 0));
    // Round 18: from 60 degrees it lands near 267, from about 250 at 48. Round 23: from about 34, near 150. Round 25: near 267 again.
    // Round 42: the slam starts at 130, so it lands near 242.
    expect(landed * STEP_MS).toBeGreaterThan(240);
    expect(landed * STEP_MS).toBeLessThan(280);
    expect(Math.max(...leaves.slice(landed, landed + 12))).toBeGreaterThan(3);
    expect(at(state, PHASES.stop.brace).leafDeg).toBeLessThan(1);
    // Round 25: the shut white door, bars upright, stands still over at least one strip frame (25 ms) before the wind-up.
    const seated = leaves.findIndex((leaf, i) => i > landed && leaf === 0);
    expect(PHASES.stop.brace - seated * STEP_MS).toBeGreaterThanOrEqual(25);
    expect(at(state, PHASES.stop.brace - STEP_MS).boltDeg).toBe(0);
  });

  // Round 14: the parting seam never shows the camera (dims BACKING, assembly.test.ts).
  // Round 19, lead decision: the leaves seat before the colour starts (r18 strip food-stop: "doors close and colour arrive
  // in the same frame"); the draw-in under the bars is gone.
  it('seats the leaves before the bolts wind up and holds them shut, so no colour lands on the slam', () => {
    const wound = at(state, PHASES.stop.bolts);
    expect(wound.boltDeg).toBeLessThan(MOVES.boltBraceDeg * 0.85);
    expect(at(state, PHASES.stop.brace - STEP_MS).boltDeg).toBe(0);
    const poses = trace(state);
    const seated = poses.findIndex((pose, i) => i * STEP_MS > PHASES.stop.slam && pose.leafDeg === 0);
    expect(seated * STEP_MS).toBeLessThan(PHASES.stop.brace + 30);
    for (const pose of poses.slice(seated)) expect(pose.leafDeg).toBe(0);
    for (const pose of poses.slice(0, seated + 1)) expect(pose.fire).toBe(0);
  });

  // Round 22, lead decision: the shut white door stands at rest for a strip frame before anything else moves
  // (r21 strip food-stop: "the colour change overlaps the doors' movement").
  it('holds the shut white door at rest, bars upright, for more than a strip frame between the seat and the wind-up', () => {
    const poses = trace(state);
    const seated = poses.findIndex((pose, i) => i * STEP_MS > PHASES.stop.slam && pose.leafDeg === 0);
    const still = poses.slice(seated, Math.round(PHASES.stop.brace / STEP_MS));
    expect(still.length * STEP_MS).toBeGreaterThan(20);
    for (const pose of still) expect([pose.leafDeg, pose.boltDeg, pose.fire]).toEqual([0, 0, 0]);
  });

  // Round 22, lead decision: the wind-up has settled before the drop, and the colour starts only once the bars fall.
  // Round 23, lead decision: the colour starts on the release of the wind-up and floods over the whole drop.
  // Round 42: the slower drop (SPRINGS.boltDrop) has the bar 5 degrees on its way three steps after the release, from two.
  it('settles the wind-up before the drop and starts the glaze on its release, as the leading bar falls', () => {
    expect(at(state, PHASES.stop.bolts).boltDeg).toBeLessThan(MOVES.boltBraceDeg * 0.94);
    expect(PHASES.stop.fire).toBe(PHASES.stop.bolts);
    const onset = at(state, PHASES.stop.fire + 3 * STEP_MS);
    expect(onset.fire).toBeGreaterThan(0);
    expect(onset.boltDeg).toBeGreaterThan(at(state, PHASES.stop.bolts).boltDeg + 5);
    expect(at(state, PHASES.stop.fire).fire).toBe(0);
  });

  // Round 14: an impact, a dip, a bounce. Round 15: a second, smaller dip. Round 16: a heavier first impact.
  // Round 19, lead decision: one overshoot past level and a settle over two strip frames, the pair landing a beat apart.
  // Round 42: about 31 degrees past level, from 27, and a quicker seat (SPRINGS.boltSettle), so the deepest frame and both
  // settle frames read at strip scale and every part is still at rest by 900.
  it('drops the leading bar about 31 degrees past level once and settles it onto the pins over two strip frames', () => {
    const bolts = trace(state).map((pose) => pose.boltDeg);
    const cross = bolts.findIndex((bolt) => bolt >= 90);
    // The recoil starts on the step the bolts pass level.
    expect(Math.abs(cross * STEP_MS - PHASES.stop.recoil)).toBeLessThanOrEqual(STEP_MS);
    const peak = Math.max(...bolts);
    expect(peak).toBeGreaterThan(119);
    expect(peak).toBeLessThan(123);
    expect(Math.abs(bolts.indexOf(peak) * STEP_MS - PHASES.stop.bounce)).toBeLessThanOrEqual(STEP_MS);
    // From the bottom of the dip they rise onto the pins and never pass level again: no bounce.
    const peakAt = bolts.indexOf(peak);
    bolts.slice(peakAt).reduce((before, bolt) => {
      expect(bolt).toBeLessThanOrEqual(before + 1e-9);
      expect(bolt).toBeGreaterThanOrEqual(90);
      return bolt;
    }, peak);
    // A settle the strip reads: still clearly past level 50 ms on, nearly level 100 ms on.
    expect(at(state, PHASES.stop.bounce + 50).boltDeg).toBeGreaterThan(100);
    expect(at(state, PHASES.stop.bounce + 100).boltDeg).toBeLessThan(97);
    expect(at(state, PHASES.stop.bounce + 100).boltDeg).toBeGreaterThan(92);
    expect(bolts.at(-1)).toBe(90);
  });

  it('lands the other bar a beat behind on the same moves', () => {
    const frames = traceFrames(state);
    const trailMs = PHASES.stop.trail;
    expect(trailMs).toBe(25);
    for (let i = Math.round(trailMs / STEP_MS); i < frames.length; i += 1) {
      const lead = frames[i - Math.round(trailMs / STEP_MS)]?.pose.boltDeg ?? 0;
      expect(frames[i]?.trailDeg).toBeCloseTo(lead, 6);
    }
    expect(frames.at(-1)?.trailDeg).toBe(90);
  });

  // Round 14: the glaze runs 360 ms from the start of the drop, through the dip and the bounce. Round 16: restored.
  // Round 18, lead decision: it lands with the lock: over the drop, whole on the step the bars first reach level,
  // and the room darkens with it, so nothing darkens after the lock (r17 strip food-stop).
  // Round 42: 133 ms, the slower drop from the release (417) to the lock (550).
  it('runs the glaze change over the drop and lands it on the lock, with the room light, and nothing changes after it', () => {
    expect(RUNS.fire.stop).toBe(133);
    expect(PHASES.stop.fire + RUNS.fire.stop).toBe(PHASES.stop.recoil);
    expect(at(state, PHASES.stop.fire - STEP_MS).fire).toBe(0);
    const poses = trace(state);
    const midDrop = poses.find((pose) => pose.boltDeg >= 45);
    expect(midDrop?.fire).toBeGreaterThan(0.3);
    expect(midDrop?.fire).toBeLessThan(0.8);
    // The bars first reach level on the step the glaze and the room are whole.
    const lock = poses.findIndex((pose) => pose.boltDeg >= 90);
    expect(Math.abs(lock * STEP_MS - PHASES.stop.recoil)).toBeLessThanOrEqual(STEP_MS);
    const locked = poses[lock + 1];
    expect([locked?.fire, locked?.env, locked?.sun]).toEqual([1, POSES.stop.env, POSES.stop.sun]);
    for (const pose of poses.slice(lock + 1)) expect([pose.fire, pose.env, pose.sun]).toEqual([1, POSES.stop.env, POSES.stop.sun]);
    // Round 22: in steps over three strip frames (467, 500, 525), never as a jump. Round 23: over four (375, 392, 417, 442). Round 25: 492, 509, 534, 559.
    // Round 42: 475, 500, 525 (0.44, 0.63, 0.81 of the run) and the lock at 550.
    poses
      .map((pose) => pose.fire)
      .reduce((before, fire) => {
        expect(fire).toBeGreaterThanOrEqual(before);
        expect(fire - before).toBeLessThan(0.13);
        return fire;
      }, 0);
  });

  // Round 23, lead decision: weight landing (r22 strip food-stop: "the door body shows no reaction to the bars' impact").
  it('dips the door 0.015 on the lock, deepest on the step the bars first reach level, and brings it back up over 100 ms', () => {
    expect(MOVES.recoil).toBe(-0.015);
    expect(at(state, PHASES.stop.recoil - RUNS.recoilOut - STEP_MS).recoil).toBe(0);
    const poses = trace(state);
    const recoils = poses.map((pose) => pose.recoil);
    expect(Math.min(...recoils)).toBe(MOVES.recoil);
    const lock = poses.findIndex((pose) => pose.boltDeg >= 90);
    expect(recoils[lock]).toBe(MOVES.recoil);
    // Up again over the next two or three strip frames, never past where it stood.
    expect(at(state, PHASES.stop.bounce).recoil).toBeLessThan(0);
    expect(at(state, PHASES.stop.recoil + RUNS.recoilBack + STEP_MS).recoil).toBe(0);
    for (const recoil of recoils) expect(recoil).toBeLessThanOrEqual(0);
  });

  // Round 13: by about 890 ms. Round 14: by about 750. Round 15: by about 670. Round 16: by about 842, the arc back and a second dip after a deeper first.
  // Round 19: by about 808, one dip and its settle. Round 22: by about 860, after the held beat and the settled wind-up.
  // Round 23: by about 783, the shudder in place of the open. Round 25: by 900, the wide opening again with the round 23 drop.
  // Round 42: by 875, the earlier slam paying for the slower drop and the deeper dip.
  it('darkens the stage to 0.75 and has every part at rest by 900 ms', () => {
    expect(at(state, 900).env).toBe(0.75);
    const last = at(state, 900);
    expect([last.boltDeg, last.leafDeg, last.fire, last.recoil]).toEqual([90, 0, 1, 0]);
    const settle = settleMsOf(state);
    expect(settle).toBeGreaterThanOrEqual(750);
    expect(settle).toBeLessThanOrEqual(900);
  });

  it('does not slam again, or recoil, when only the view changes', () => {
    const toSource = travel(STOP, setting(STANCES.stop, { ...overCamera, view: 'source' }));
    for (const pose of trace(toSource)) {
      expect([pose.leafDeg, pose.boltDeg, pose.recoil, pose.fire]).toEqual([0, 90, 0, 1]);
    }
  });
});

describe('proceed: pull back, swing out past the open angle and settle, fire along the glaze', () => {
  const state = travel(HELD_ON_INK, PROCEED);

  // Round 13: 13 degrees, from 7, held until the swing at 130 ms, so a strip frame finds the pull.
  it('pulls the leaves in by at most 13 degrees and holds them there until the swing starts at 130 ms', () => {
    const held = POSES.held.leafDeg;
    expect(at(state, 85).leafDeg).toBeLessThan(held - 0.85 * MOVES.pullBackDeg);
    expect(at(state, 125).leafDeg).toBeLessThan(held - 0.85 * MOVES.pullBackDeg);
    for (const pose of trace(state)) expect(pose.leafDeg).toBeGreaterThanOrEqual(held - MOVES.pullBackDeg);
    expect(at(state, 290).leafDeg).toBeGreaterThan(60);
  });

  // Round 14, lead decision: an ease-out overshoot of about 9 degrees and a settle (r13 strip prayer-result).
  // Round 19, lead decision: about 15 past 72 and back about 3.5 short of it, an overshoot and settle the strip reads.
  it('leaves fast, eases out about 15 degrees past 72 under the stop at 88, swings back short of 72 and settles on it', () => {
    const leaves = trace(state).map((pose) => pose.leafDeg);
    const peak = Math.max(...leaves);
    expect(PROCEED_STOP_DEG).toBe(88);
    expect(peak).toBeGreaterThan(LEAF_DEG.proceed + 13);
    expect(peak).toBeLessThanOrEqual(PROCEED_STOP_DEG);
    expect(Math.abs(leaves.indexOf(peak) * STEP_MS - 317)).toBeLessThanOrEqual(15);
    // Fast out, eased in: the 80 ms after the leaves pass 45 degrees cover more than the 80 after those.
    const swing = PHASES.proceed.fire;
    expect(at(state, swing + 80).leafDeg - at(state, swing).leafDeg).toBeGreaterThan(at(state, swing + 160).leafDeg - at(state, swing + 80).leafDeg);
    // Round 20, lead decision: after the peak it swings back at least 10 degrees past 72 once (r19 strip prayer-result:
    // "the last four frames look the same"), lowest near `PHASES.proceed.settle`, and seats onto 72 from there.
    const after = leaves.slice(leaves.indexOf(peak));
    const low = Math.min(...after);
    expect(low).toBeLessThanOrEqual(LEAF_DEG.proceed - 10);
    expect(low).toBeGreaterThan(LEAF_DEG.proceed - 14);
    expect(Math.abs(leaves.indexOf(low) * STEP_MS - PHASES.proceed.settle)).toBeLessThanOrEqual(15);
    // One swing back: from its lowest it rises onto 72 and never passes it again.
    const rising = leaves.slice(leaves.indexOf(low));
    for (let i = 1; i < rising.length; i += 1) expect(rising[i]).toBeGreaterThanOrEqual((rising[i - 1] ?? 0) - 1e-9);
    expect(Math.max(...rising)).toBeLessThanOrEqual(LEAF_DEG.proceed);
    expect(leaves.at(-1)).toBe(LEAF_DEG.proceed);
    expect(settleMsOf(state)).toBeLessThanOrEqual(1000);
  });

  // Round 20: the strip beats are distinct poses, each at least 3 degrees from the next.
  it('shows a distinct pose on each strip beat', () => {
    const beats = [0, 84, 175, 209, 250, 284, 317, 375, 430, 459, 530, 800];
    const angles = beats.map((ms) => at(state, ms).leafDeg);
    for (let i = 1; i < angles.length; i += 1) expect(Math.abs((angles[i] ?? 0) - (angles[i - 1] ?? 0)) + Math.abs(at(state, beats[i] ?? 0).fire - at(state, beats[i - 1] ?? 0).fire)).toBeGreaterThan(2);
  });

  // Round 16, lead decision: the glaze runs from the leaves passing about 45 degrees and the light waits until they are near
  // 70. Round 18: the glaze in 110 ms. Round 19, lead decision: the light, the spill and the room rise in one straight run,
  // whole by 410 (the ninth strip frame) and held, with no overshoot (r18 strip prayer-result: "flicker").
  it('changes the glaze from 205 ms for 110 ms, whole at the overshoot peak, and brings the light up straight to 410 and holds it', () => {
    const before = at(state, 204);
    expect([before.fire, before.beyond, before.spill]).toEqual([0, 0, 0]);
    expect(RUNS.fire.proceed).toBe(110);
    // Round 19: the looser swing passes 45 degrees at about 204, on the glaze's first step.
    expect(at(state, 195).leafDeg).toBeLessThan(45);
    expect(at(state, 212).leafDeg).toBeGreaterThan(45);
    expect(at(state, PHASES.proceed.light - 1).beyond).toBe(0);
    expect(at(state, PHASES.proceed.light).leafDeg).toBeGreaterThan(65);
    expect(at(state, 250).fire).toBeGreaterThan(0.3);
    expect(at(state, 250).fire).toBeLessThan(0.6);
    expect(at(state, 275).fire).toBeGreaterThan(0.55);
    expect(at(state, 275).fire).toBeLessThan(0.85);
    expect(at(state, 315 + STEP_MS).fire).toBe(1);
    expect(RUNS.lightUp).toBe(160);
    const poses = trace(state);
    for (const channel of ['beyond', 'spill', 'env'] as const) {
      poses.reduce((previous, pose) => {
        expect(pose[channel]).toBeGreaterThanOrEqual(previous);
        return pose[channel];
      }, 0);
    }
    for (const pose of poses) expect(pose.beyond).toBeLessThanOrEqual(1);
    const whole = at(state, 410);
    expect([whole.beyond, whole.spill, whole.env]).toEqual([1, 1, 1.15]);
    expect(at(state, 400).beyond).toBeLessThan(1);
    // Nothing changes value after it.
    for (const pose of poses.slice(Math.ceil(410 / STEP_MS))) expect([pose.fire, pose.beyond, pose.spill, pose.env, pose.sun]).toEqual([1, 1, 1, 1.15, whole.sun]);
  });

  it('leaves the light off when the stance says so, as over a camera image', () => {
    const noLight = travel(HELD, setting({ pose: 'proceed', fired: true, light: false }, overCamera));
    for (const pose of trace(noLight)) expect([pose.beyond, pose.spill]).toEqual([0, 0]);
  });
});

describe('ask: shut, lift the token off its seat, drop it out past its stop and settle, fire it', () => {
  const state = travel(HELD_ON_INK, ASK);

  it('shuts the leaves first and keeps the token seated until 200 ms', () => {
    expect(at(state, 199).arm).toBe(0);
    expect(at(state, 199).leafDeg).toBeLessThan(1);
    expect(at(state, 600).leafDeg).toBe(0);
  });

  it('lifts the token off its seat before the arm swings it out', () => {
    // Round 5: a beat of its own, held long enough for a strip frame 100 ms apart to find it.
    // Round 17: the lift is slower (SPRINGS.lift), so it is up from 380 and still rising at 250 and 300.
    for (const ms of [380, 400, 419]) {
      const lifted = at(state, ms).arm;
      expect(lifted).toBeGreaterThan(MOVES.armLift * 0.9);
      expect(lifted).toBeLessThanOrEqual(MOVES.armLift + 0.005);
    }
    // Every strip frame of the lift is its own pose: seated at 200, part way at 250, most of the way at 300.
    const rise = (ms: number): number => at(state, ms).arm / MOVES.armLift;
    expect(rise(200)).toBeLessThan(0.05);
    expect(rise(250)).toBeGreaterThan(0.2);
    expect(rise(250)).toBeLessThan(0.5);
    expect(rise(300)).toBeGreaterThan(0.6);
    expect(rise(300)).toBeLessThan(0.85);
    expect(at(state, 500).arm).toBeGreaterThan(0.25);
    expect(at(state, 500).arm).toBeLessThan(0.9);
  });

  // Round 14, lead decision: a visible overshoot and settle on landing (r13 strip food-ask), the token riding on down its arm.
  it('carries the arm past its stop by about 9 percent of its swing once, and settles it back onto the stop', () => {
    const arms = trace(state).map((pose) => pose.arm);
    const landed = arms.findIndex((arm) => arm >= 1);
    expect(Math.abs(landed * STEP_MS - PHASES.ask.land)).toBeLessThanOrEqual(STEP_MS);
    const peak = Math.max(...arms);
    // Round 15: about 13 percent. Round 16: about 9, on damping 0.55, the run past read on one strip frame (armRunOn 16).
    // Round 18, lead decision: a quicker one-frame dip, about 6.6 percent near 592, back within half a pixel by about 709.
    expect(peak).toBeGreaterThan(1.05);
    expect(peak).toBeLessThan(1.08);
    expect(Math.abs(arms.indexOf(peak) * STEP_MS - 592)).toBeLessThanOrEqual(10);
    expect(at(state, 709).arm).toBeLessThan(1.01);
    // No rebound up off the stop: it comes back onto it from past it and stays near it.
    expect(Math.min(...arms.slice(landed))).toBeGreaterThan(0.97);
    expect(arms.at(-1)).toBe(1);
    expect(settleMsOf(state)).toBeLessThanOrEqual(1000);
  });

  // Round 16, lead decision: the token drops white and takes its blue as it lands (r15 strip food-ask: "it changes
  // colour at the top and then slides down"). Round 18, lead decision: the blue runs over the drop, from the arm
  // leaving the lift, and is whole on the step it first meets its stop (r17 strip food-ask).
  it('fires the token alone over the drop, whole on contact, and leaves the door, bolts and rig at rest', () => {
    expect(RUNS.fire.ask).toBe(130);
    expect(PHASES.ask.fire).toBe(PHASES.ask.arm);
    expect(PHASES.ask.fire + RUNS.fire.ask).toBe(PHASES.ask.land);
    // White through the lift.
    expect(at(state, PHASES.ask.fire - STEP_MS).fire).toBe(0);
    // Part way at the middle of the drop, whole on contact.
    expect(at(state, 475).fire).toBeGreaterThan(0.3);
    expect(at(state, 475).fire).toBeLessThan(0.6);
    const arms = trace(state).map((pose) => pose.arm);
    const landed = arms.findIndex((arm) => arm >= 1);
    expect(trace(state)[landed]?.fire).toBe(1);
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

  it('approaches each figure-of-eight apex smoothly without snapping early onto REST.rad mid-rock', () => {
    const hinting = setting({ pose: 'dial', deltaDeg: 40, hint: true });
    const state = travel(DIAL, hinting);
    // Sample every 1/60 s across the first loop (0..1600 ms); while approaching an apex (same sign as previous step and slowing),
    // the step size must not suddenly jump more than 2x from an intermediate rest-band snap.
    const frames = Array.from({ length: 96 }, (_, i) => at(state, (i * 1000) / 60).tipRad);
    for (const axis of [0, 1] as const) {
      let maxSnapRatio = 0;
      for (let i = 2; i < frames.length; i += 1) {
        const prev = (frames[i - 1]?.[axis] ?? 0) - (frames[i - 2]?.[axis] ?? 0);
        const curr = (frames[i]?.[axis] ?? 0) - (frames[i - 1]?.[axis] ?? 0);
        // Same direction and small tail approach (|prev| < 0.002 rad): a snap-to-target spikes curr well above prev.
        if (prev * curr > 0 && Math.abs(prev) > 1e-6 && Math.abs(prev) < 0.002) {
          maxSnapRatio = Math.max(maxSnapRatio, Math.abs(curr / prev));
        }
      }
      expect(maxSnapRatio, `axis ${axis}`).toBeLessThan(2);
    }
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
