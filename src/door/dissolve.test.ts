/**
 * The cross-dissolve drawn inside the scene and the sealed door's own light (round 5, S07):
 * the stage holds still, only the door changes, and it passes through a darker value of
 * itself, never through black and never through a mix of two doors. Round 7: a sealed arrival
 * swaps no door at all: the sealed door stands from the first frame and its glaze tints up.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose } from '../contract';
import { POSES } from '../contract/samples.poses';
import { applyPose, buildDoorRig, shadowIntensityOf, tokenRiseOf, tokenTiltOf } from './assembly';
import { ARM, ARM_SWING_DEG } from './dims';
import { VIEWS } from './dims';
import { dissolveFrame, doorDipAt, lightingOf, sheenAt } from './dissolve';
import { LOOKING, PROCEED, SEALED_STOP, dissolve } from './fixture';
import { ENV_INTENSITY, ROUNDEL_LIGHT, SEALED_GLAZE, SHEEN, SUN, environmentOf } from './look';
import { DISSOLVE, MOVES } from './motion';
import { settledPose } from './plan';
import { poseAt } from './poses';

const sealedStop = dissolve(LOOKING, SEALED_STOP);
const looking = settledPose(LOOKING);
const at = (tMs: number): DoorPose => poseAt(sealedStop, tMs);

describe('the sealed repeat dissolve', () => {
  it('runs 150 ms and draws the stage of the end pose from its first frame to its last', () => {
    for (const t of [0, 20, 40, 60, 74, 76, 100, 120, 149]) {
      const pose = at(t);
      expect(pose.dissolve).toBeLessThan(1);
      const { pose: drawn, lighting } = dissolveFrame(pose, looking);
      expect([drawn.camera, drawn.ground, drawn.roundels, drawn.yawRad, drawn.visible]).toEqual([pose.camera, pose.ground, pose.roundels, pose.yawRad, pose.visible]);
      // The stage keeps the rest light it had: the sealed level lights the door alone.
      expect(lighting.stage).toEqual({ env: environmentOf(ENV_INTENSITY.rest), sun: SUN.intensity });
    }
    expect(at(150).dissolve).toBe(1);
  });

  // Round 16, lead decision: no tint; the glaze holds its set chroma, so the last frame is the first (r14 strip sealed).
  it('stands the sealed door from the first frame at its calmer hue and holds it, so the end frame is the start frame', () => {
    const end = settledPose(sealedStop);
    const chromas: number[] = [];
    for (const t of [0, 25, 50, 67, 75, 100, 125, 149]) {
      const { pose, lighting, chroma } = dissolveFrame(at(t), looking);
      // No part moves and no door is swapped: the earlier answer's door is there throughout.
      expect([pose.leafDeg, pose.boltDeg, pose.hue, pose.fire, pose.sealed]).toEqual([end.leafDeg, end.boltDeg, 'stop', 1, true]);
      // The door keeps its sealed light: nothing dims, nothing passes through black.
      expect(lighting.door).toEqual(lightingOf(end).door);
      chromas.push(chroma);
    }
    for (const chroma of chromas) expect(chroma).toBe(SEALED_GLAZE.chroma);
    // The first frame and the frame at rest draw the same door: the same glaze, the same light, no sheen on either.
    const [first, last] = [dissolveFrame(at(0), looking), dissolveFrame(at(150), looking)];
    expect([first.chroma, first.lighting.door, first.sheen?.strength ?? 0]).toEqual([last.chroma, last.lighting.door, 0]);
    // At rest the sealed glaze keeps less of its hue than the first answer, which keeps all of it.
    expect(dissolveFrame(at(400), looking).chroma).toBe(SEALED_GLAZE.chroma);
    expect(SEALED_GLAZE.chroma).toBeLessThan(1);
    expect(dissolveFrame(settledPose(PROCEED), null).chroma).toBe(1);
  });

  it('darkens the door through a darker value of itself and never near black on a reduced-motion arrival', () => {
    const shares = Array.from({ length: 151 }, (_, t) => doorDipAt(t / 150, true));
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(DISSOLVE.outFloor);
    expect(DISSOLVE.outFloor).toBeGreaterThan(0.05);
    expect(doorDipAt(0, true)).toBe(1);
    expect(doorDipAt(1, true)).toBe(1);
    // Down to the swap, then up.
    expect(doorDipAt(0.25, true)).toBeLessThan(1);
    expect(doorDipAt(0.49, true)).toBeLessThan(doorDipAt(0.25, true));
    expect(doorDipAt(0.75, true)).toBeGreaterThan(doorDipAt(0.5, true));
    for (const t of [0, 60, 80, 120]) {
      const { lighting } = dissolveFrame(poseAt(dissolve(LOOKING, PROCEED), t), looking);
      expect(lighting.door.env).toBeGreaterThan(0);
      expect(lighting.door.sun).toBeGreaterThan(0);
    }
  });

  it('starts the end door at the lightness the outgoing door reached, so no frame jumps (round 6)', () => {
    // L* of a luminance, and the two doors at the swap: Bisque under the rest light, the stop glaze under the sealed rig.
    const lightness = (y: number): number => 116 * Math.cbrt(y) - 16;
    const sealedShare = (environmentOf(ENV_INTENSITY.sealed) / environmentOf(ENV_INTENSITY.rest) + SUN.sealedIntensity / SUN.intensity) / 2;
    const outgoing = lightness(0.716 * doorDipAt(DISSOLVE.swap - 1e-9, true));
    const incoming = lightness(0.222 * sealedShare * doorDipAt(DISSOLVE.swap, true));
    expect(Math.abs(outgoing - incoming)).toBeLessThan(4);
    // They meet low, where the change of shape and hue is quiet (r05 met at about L* 29 and read as a cut), and well above Ink.
    expect(outgoing).toBeLessThan(25);
    expect(outgoing).toBeGreaterThan(15);
    // Each half runs evenly in lightness: the middle of each half is the middle of its lightness.
    const half = (lightness(0.716) + lightness(0.716 * DISSOLVE.outFloor)) / 2;
    expect(Math.abs(lightness(0.716 * doorDipAt(DISSOLVE.swap / 2, true)) - half)).toBeLessThan(2);
  });

  it('draws the end pose as it is once the dissolve has run', () => {
    const end = at(400);
    expect(dissolveFrame(end, looking).pose).toBe(end);
  });
});

describe('the sealed finish dims the door and not the stage', () => {
  it('lights the stage at rest and the door at the sealed level', () => {
    const { stage, door } = lightingOf(POSES.sealed);
    expect(stage).toEqual({ env: environmentOf(ENV_INTENSITY.rest), sun: SUN.intensity });
    expect(door).toEqual({ env: environmentOf(ENV_INTENSITY.sealed), sun: SUN.sealedIntensity });
    expect(lightingOf(POSES.stop).stage).toEqual(lightingOf(POSES.stop).door);
  });

  it('keeps the roundels and the Sun of a sealed door as they were, and dims the door uniform', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, POSES.stop, { tier: 'mid', cameraBehind: false, pressed: null });
    const roundel = rig.materials.roundels.food.material;
    const before = [roundel.roughness, roundel.clearcoat, rig.sun.intensity];
    applyPose(rig, POSES.sealed, { tier: 'mid', cameraBehind: false, pressed: null });
    expect([roundel.roughness, roundel.clearcoat]).toEqual(before.slice(0, 2));
    expect(rig.sun.intensity).toBe(SUN.intensity);
    const light = rig.materials.door.uniforms.uDoorLight.value;
    expect(light.x).toBeCloseTo(environmentOf(ENV_INTENSITY.sealed), 5);
    expect(light.y).toBeCloseTo(SUN.sealedIntensity / SUN.intensity, 5);
    // Round 15: the roundels step back on a verdict (look.ts ROUNDEL_LIGHT), on the sealed door as on the first stop.
    const roundelLight = (1 - ROUNDEL_LIGHT.verdict).toFixed(6);
    expect(rig.materials.roundels.food.uniforms.uDoorLight.value.toArray().map((v) => v.toFixed(6))).toEqual([roundelLight, roundelLight]);
  });
});

// Round 14, lead decision: something must answer a repeated tap, calmly: a light, not a moving part.
// Round 17, lead decision: the round 15 in-place pulse over the round 16 sheen, at the sheen's peak.
// Round 23, lead decision: the sheen again, not the pulse (r22 strip sealed: "the pulse reads as a flicker").
describe('the sealed sheen', () => {
  /** Where the bars lie across the view, in view-space world units (dims `BOLT`: hinges at 0.82, reaching the centre line). */
  const BARS = 0.82;

  it('sweeps one band across the bars once, left to right at an even pace, from nothing at the first frame to nothing at the last', () => {
    expect(sheenAt(0).strength).toBe(0);
    expect(sheenAt(1).strength).toBe(0);
    // It starts and ends clear of the bars, so nothing appears or vanishes on them.
    expect(SHEEN.from + 2 * SHEEN.halfWidth).toBeLessThan(-BARS);
    expect(SHEEN.to - 2 * SHEEN.halfWidth).toBeGreaterThan(BARS);
    const centres = Array.from({ length: 151 }, (_, t) => sheenAt(t / 150).centre);
    const steps = centres.slice(1).map((centre, i) => centre - (centres[i] ?? 0));
    for (const step of steps) expect(step).toBeCloseTo(steps[0] ?? 0, 12);
    expect(steps[0]).toBeGreaterThan(0);
    // Whole while its middle is over the bars.
    for (let t = 0; t <= 150; t += 1) {
      const { strength, centre } = sheenAt(t / 150);
      if (Math.abs(centre) <= BARS) expect(strength).toBe(1);
    }
    // A narrow band: a fifth of a bar's length or less across its half width, a lift in value on the glaze.
    expect(SHEEN.halfWidth).toBeLessThanOrEqual(BARS / 5);
    expect(SHEEN.lift).toBe(0.2);
  });

  it('rides on the sealed repeat, and on nothing else; no part moves', () => {
    const frame = dissolveFrame(at(75), looking);
    expect(frame.sheen?.strength).toBe(1);
    expect(frame.sheen?.centre).toBeCloseTo(0, 6);
    expect(frame.pose.boltDeg).toBe(at(0).boltDeg);
    expect(frame.pose.leafDeg).toBe(at(0).leafDeg);
    expect(dissolveFrame(at(400), looking).sheen).toBeUndefined();
    expect(dissolveFrame(settledPose(PROCEED), null).sheen).toBeUndefined();
  });
});

describe('the token rides up its arm as it lifts out of its seat (round 5)', () => {
  it('is seated at rest and on its stop, and highest at the lift', () => {
    expect(tokenRiseOf(0)).toBe(0);
    expect(tokenRiseOf(MOVES.armLift)).toBe(1);
    expect(tokenRiseOf(1)).toBe(0);
    expect(tokenRiseOf(0.85)).toBe(0);
  });

  // Round 14: past its stop the arm hangs nearly straight down, so the token runs on down its arm.
  it('runs the token on down its arm past the stop, keeping the offered plane', () => {
    expect(tokenRiseOf(1.06)).toBeCloseTo(0.06 * MOVES.armRunOn, 9);
    // Round 18: a little deeper than the round 16 and 17 drop below its place (0.096 at 1.06): 0.17 x 12 x 0.06,
    // so the quicker overshoot (motion.ts `SPRINGS.armDrop`, peak about 1.066) still drops it about as far.
    expect(ARM.rise * tokenRiseOf(1.06)).toBeCloseTo(0.1224, 9);
    const roll = (arm: number): number => tokenTiltOf(arm) - arm * ARM_SWING_DEG;
    expect(roll(1.06)).toBeCloseTo(roll(1), 9);
  });

  // Round 16: a small tip, so it stays a lit white disc (r14 strip food-ask). Round 19, lead decision: it leans
  // back face up toward the key as it lifts, a tip the strip reads, and rolls on to the offered tilt as it drops.
  it('leans the token back face up as it lifts, and on to the offered tilt as it drops', () => {
    expect(MOVES.liftTipDeg).toBe(-35);
    expect(tokenTiltOf(0)).toBeCloseTo(0, 12);
    expect(tokenTiltOf(MOVES.armLift)).toBeCloseTo(MOVES.liftTipDeg, 9);
    expect(tokenTiltOf(MOVES.armLift / 2)).toBeLessThan(0);
    expect(tokenTiltOf(1)).toBeCloseTo(ARM_SWING_DEG - 180, 9);
    // Face up all the way down: never tipped face down, away from the key.
    for (let arm = 0; arm <= 1; arm += 0.01) expect(tokenTiltOf(arm)).toBeLessThanOrEqual(1e-9);
  });

  it('moves the token along its arm and never scales it', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, { ...POSES.ask, arm: MOVES.armLift }, { tier: 'mid', cameraBehind: false, pressed: null });
    expect(rig.tokens.hollow.scale.toArray()).toEqual([1, 1, 1]);
    const lifted = rig.tokens.hollow.position.y;
    applyPose(rig, POSES.ask, { tier: 'mid', cameraBehind: false, pressed: null });
    expect(lifted).toBeGreaterThan(rig.tokens.hollow.position.y);
  });
});

describe('the thrown shadow in the dial view (round 5)', () => {
  it('keeps the full shadow in the standard view and a trace of it from above', () => {
    expect(shadowIntensityOf(VIEWS.standard)).toBeCloseTo(SUN.shadow.intensity, 5);
    expect(shadowIntensityOf(VIEWS.dial)).toBeLessThan(SUN.shadow.intensity * 0.5);
    expect(shadowIntensityOf(VIEWS.dial)).toBeGreaterThan(0);
  });
});
