/**
 * The cross-dissolve drawn inside the scene and the sealed door's own light (round 5, S07):
 * the stage holds still, only the door changes, and it passes through a darker value of
 * itself, never through black and never through a mix of two doors. Round 7: a sealed arrival
 * swaps no door at all: the sealed door stands from the first frame and its glaze tints up.
 */
import { describe, expect, it } from 'vitest';
import type { DoorPose } from '../contract';
import { POSES } from '../contract/samples.poses';
import { applyPose, buildDoorRig, shadowIntensityOf, tokenReachOf, tokenTiltOf } from './assembly';
import { ARM, ARM_REACH, ARM_SWING_DEG, FRAME, FRAME_FRONT_Z, LEAF, TOKEN, archHeightAt } from './dims';
import { worldVertices } from './layout';
import { VIEWS } from './dims';
import { dissolveFrame, doorDipAt, lightingOf, pulseAt } from './dissolve';
import { LOOKING, PROCEED, SEALED_STOP, dissolve } from './fixture';
import { ENV_INTENSITY, PULSE, ROUNDEL_LIGHT, SEALED_GLAZE, SUN, environmentOf } from './look';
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
    // The first frame and the frame at rest draw the same door: the same glaze, the same light, no pulse on either.
    const [first, last] = [dissolveFrame(at(0), looking), dissolveFrame(at(150), looking)];
    expect([first.chroma, first.lighting.door, first.pulse?.strength ?? 0]).toEqual([last.chroma, last.lighting.door, 0]);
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

  it('keeps the outgoing camera view until the dark midpoint on a non-sealed view dissolve (source close and open under reduced motion)', () => {
    const stop = { ...PROCEED, view: 'standard' as const };
    const source = { ...PROCEED, view: 'source' as const };
    const fromSource = settledPose(source);
    const closing = dissolve(source, stop);
    for (const t of [0, 20, 40, 60, 74]) {
      const { pose } = dissolveFrame(poseAt(closing, t), fromSource);
      expect(pose.camera, `closing at ${t} ms`).toEqual(VIEWS.source);
    }
    for (const t of [75, 100, 125, 149]) {
      const { pose } = dissolveFrame(poseAt(closing, t), fromSource);
      expect(pose.camera, `closing at ${t} ms`).toEqual(VIEWS.standard);
    }

    const fromStandard = settledPose(stop);
    const opening = dissolve(stop, source);
    for (const t of [0, 40, 74]) {
      const { pose } = dissolveFrame(poseAt(opening, t), fromStandard);
      expect(pose.camera, `opening at ${t} ms`).toEqual(VIEWS.standard);
    }
    for (const t of [75, 120, 149]) {
      const { pose } = dissolveFrame(poseAt(opening, t), fromStandard);
      expect(pose.camera, `opening at ${t} ms`).toEqual(VIEWS.source);
    }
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
describe('the sealed pulse', () => {
  // Round 18, lead decision: brighter and shorter, a one-frame hold at the peak, inside the 150 ms (r17 strip sealed).
  // Round 19, lead decision: in the middle third only, and the first frame equals the last.
  it('brightens both bars in place over the middle third only, up to a short held peak and back', () => {
    expect(pulseAt(0).strength).toBe(0);
    expect(pulseAt(1).strength).toBe(0);
    // Nothing over the first and last third (50 ms each), so the first frame is the last exactly.
    for (const d of [0.1, 0.2, 0.3, 1 / 3, 2 / 3, 0.7, 0.8, 0.9]) expect(pulseAt(d).strength).toBe(0);
    // Held at its peak over about 9 ms either side of the middle, one frame.
    for (const d of [0.475, 0.5, 0.525]) expect(pulseAt(d).strength).toBeCloseTo(1, 12);
    expect(pulseAt(0.42).strength).toBeLessThan(0.9);
    expect(pulseAt(0.58).strength).toBeLessThan(0.9);
    // Rises to the peak and falls after it, with no second peak.
    const strengths = Array.from({ length: 13 }, (_, i) => pulseAt(0.34 + (i * 0.13) / 12).strength);
    for (let i = 1; i < strengths.length; i += 1) expect(strengths[i]).toBeGreaterThan(strengths[i - 1] ?? Infinity);
    for (let i = 0; i <= 20; i += 1) expect(pulseAt(0.5 + i / 40).strength).toBeCloseTo(pulseAt(0.5 - i / 40).strength, 12);
    // Round 19: a lift in value on the glaze (look.ts `PULSE`), no light added over it.
    expect(PULSE.lift).toBe(0.25);
  });

  it('rides on the sealed repeat, and on nothing else', () => {
    const frame = dissolveFrame(at(75), looking);
    expect(frame.pulse?.strength).toBeGreaterThan(0.9);
    expect(frame.pose.boltDeg).toBe(at(0).boltDeg);
    expect(dissolveFrame(at(400), looking).pulse).toBeUndefined();
    expect(dissolveFrame(settledPose(PROCEED), null).pulse).toBeUndefined();
  });
});

describe('the token rides out its arm as it lifts out of its seat (round 5, cook round 57)', () => {
  it('is seated at 0.27 as the spec has it and offered at the 0.45 reach, carried out over the lift', () => {
    expect(ARM_REACH).toBe(0.45);
    expect(tokenReachOf(0)).toBe(ARM.length);
    expect(tokenReachOf(MOVES.armLift)).toBeCloseTo(ARM_REACH, 12);
    expect(tokenReachOf(1)).toBeCloseTo(ARM_REACH, 12);
    for (let arm = 0; arm < MOVES.armLift; arm += 0.01) expect(tokenReachOf(arm + 0.01)).toBeGreaterThanOrEqual(tokenReachOf(arm));
  });

  // Round 14: past its stop the arm hangs nearly straight down, so the token runs on down its arm.
  it('runs the token on down its arm past the stop, keeping the offered plane', () => {
    // Round 18: a little deeper than the round 16 and 17 drop below its place (0.096 at 1.06): 0.17 x 12 x 0.06,
    // so the quicker overshoot (motion.ts `SPRINGS.armDrop`, peak about 1.066) still drops it about as far.
    expect(tokenReachOf(1.06) - ARM_REACH).toBeCloseTo(0.06 * MOVES.armRunOn * ARM.rise, 9);
    expect(tokenReachOf(1.06) - ARM_REACH).toBeCloseTo(0.1224, 9);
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
    // Cook round 57: the token rides out to the arm's reach as it lifts and stays there.
    expect(rig.tokens.hollow.position.y).toBeCloseTo(lifted, 9);
  });
});

/** How far from its hinge the arm's bar reaches, read from its geometry. */
const barReach = (rig: ReturnType<typeof buildDoorRig>): number => {
  const position = rig.arm.geometry.getAttribute('position');
  return Math.max(...Array.from({ length: position.count }, (_, i) => position.getY(i)));
};
const askAt = (arm: number): DoorPose => ({ ...POSES.ask, arm });

describe('the arm grows to 0.45 (cook round 57)', () => {
  it('keeps the seated arm as built and runs its bar into the rim of the token wherever it rides', () => {
    const rig = buildDoorRig('mid');
    const seated = barReach(rig);
    applyPose(rig, POSES.rest, { tier: 'mid', cameraBehind: false, pressed: null });
    expect(barReach(rig)).toBe(seated);
    expect(seated).toBeCloseTo(ARM.length - TOKEN.radius + ARM.bar.embed, 6);
    for (const arm of [0.05, MOVES.armLift, 0.3, 0.37, 0.45, 0.6, 0.8, 1, 1.06]) {
      applyPose(rig, askAt(arm), { tier: 'mid', cameraBehind: false, pressed: null });
      const token = rig.tokens.hollow.position.y;
      // The bar's end stands inside the token, on the arm's side of the web in its bore, so it never shows through.
      const roll = rig.tokens.hollow.rotation.x;
      const short = token - barReach(rig);
      expect(short).toBeGreaterThan(0);
      expect(short * Math.abs(Math.sin(roll))).toBeLessThanOrEqual(TOKEN.thickness / 2 + 1e-6);
      if (Math.abs(Math.sin(roll)) > 0.2) expect(short * Math.abs(Math.sin(roll))).toBeGreaterThan(TOKEN.web / 2);
      expect(short * Math.abs(Math.cos(roll))).toBeLessThanOrEqual(TOKEN.radius + 1e-6);
    }
    applyPose(rig, POSES.rest, { tier: 'mid', cameraBehind: false, pressed: null });
    expect(barReach(rig)).toBeCloseTo(seated, 12);
    expect(rig.tokens.hollow.scale.toArray()).toEqual([1, 1, 1]);
  });

  it('never carries the token into the shut leaves or out past the frame through the landing overshoot', () => {
    const rig = buildDoorRig('mid');
    const leafFace = FRAME_FRONT_Z - LEAF.setBack + LEAF.border.proud;
    for (let arm = 0.6; arm <= 1.08; arm += 0.01) {
      applyPose(rig, askAt(arm), { tier: 'mid', cameraBehind: false, pressed: null });
      const points = worldVertices(rig.tokens.hollow);
      const base = rig.door.position.y;
      expect(Math.min(...points.map((point) => point[2]))).toBeGreaterThan(leafFace + 0.1);
      for (const [x, y] of points) {
        expect(Math.abs(x)).toBeLessThan(FRAME.arch.halfWidth);
        expect(y - base).toBeLessThan(archHeightAt(FRAME.arch, x));
      }
    }
  });
});

describe('the thrown shadow in the dial view (round 5)', () => {
  it('keeps the full shadow in the standard view and a trace of it from above', () => {
    expect(shadowIntensityOf(VIEWS.standard)).toBeCloseTo(SUN.shadow.intensity, 5);
    expect(shadowIntensityOf(VIEWS.dial)).toBeLessThan(SUN.shadow.intensity * 0.5);
    expect(shadowIntensityOf(VIEWS.dial)).toBeGreaterThan(0);
  });
});
