/**
 * What a frame draws while the 150 ms cross-dissolve runs (spec 3.4 and S07), and how the
 * light of a sealed door is split from the light of its stage.
 *
 * Round 5. The dissolve was a fade of the whole canvas through the stage, and it dipped to
 * near black at 60 ms: the door, the plinth and the roundels vanished together and the sealed
 * repeat read as a blink. Now the stage holds still. The plinth, the roundels, the floor and
 * the camera are the end pose's from the first frame. Only the door changes: the outgoing door
 * darkens, the end door takes its place at the swap and comes up to its own value. No part
 * travels: each door stands in its own pose throughout.
 *
 * The sealed finish dims the door and not the room. The state table asks for the environment
 * at 0.4 and the Sun at 0.5 on a sealed repeat; applied to the scene they greyed the roundels
 * and sank the plinth into the floor, so the repeat looked disabled (r04 S07). The same
 * levels now light the door alone, and the stage keeps the rest light it had a moment before.
 */
import type { DoorPose } from '../contract';
import { ENV_INTENSITY, SUN, environmentOf } from './look';
import { DISSOLVE } from './motion';

/** Rendered light: `scene.environmentIntensity` and the Sun's intensity. */
export interface Light {
  readonly env: number;
  readonly sun: number;
}

export interface Lighting {
  /** The plinth, the roundels, the steps and the floor. */
  readonly stage: Light;
  /** The frame, the leaves, the stars, the bolts, the token and the steel. */
  readonly door: Light;
}

export interface DissolveFrame {
  readonly pose: DoorPose;
  readonly lighting: Lighting;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (value: number): number => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1);

/** The stage at the pose's own level, or at rest light under a sealed door. */
export function stageLightOf(pose: DoorPose): Light {
  return pose.sealed ? { env: environmentOf(ENV_INTENSITY.rest), sun: SUN.intensity } : { env: environmentOf(pose.env), sun: pose.sun };
}

/** The door at the pose's own level: on a sealed door, the dimmed rig of the state table. */
export const doorLightOf = (pose: DoorPose): Light => ({ env: environmentOf(pose.env), sun: pose.sun });

export const lightingOf = (pose: DoorPose): Lighting => ({ stage: stageLightOf(pose), door: doorLightOf(pose) });

/**
 * How bright the door is, as a share of its own value, at a point of the dissolve: down to
 * `outFloor` for the outgoing door, up from `inFloor` for the end door.
 */
export function doorDipAt(dissolve: number, hasFrom: boolean): number {
  const d = clamp01(dissolve);
  if (!hasFrom) return lerp(DISSOLVE.inFloor, 1, d);
  if (d < DISSOLVE.swap) return lerp(1, DISSOLVE.outFloor, d / DISSOLVE.swap);
  return lerp(DISSOLVE.inFloor, 1, (d - DISSOLVE.swap) / (1 - DISSOLVE.swap));
}

const scaled = (light: Light, by: number): Light => ({ env: light.env * by, sun: light.sun * by });

/**
 * The frame to draw for `pose`. Out of a dissolve it is the pose as it is. In one, `from` is
 * the pose shown before it began, or null when nothing was.
 */
export function dissolveFrame(pose: DoorPose, from: DoorPose | null): DissolveFrame {
  if (!(pose.dissolve < 1)) return { pose, lighting: lightingOf(pose) };
  const d = clamp01(pose.dissolve);
  const outgoing = from !== null && d < DISSOLVE.swap;
  const door = outgoing ? from : pose;
  const dip = doorDipAt(d, from !== null);
  const stageFrom = stageLightOf(from ?? pose);
  const stageTo = stageLightOf(pose);
  const drawn: DoorPose = {
    ...pose,
    leafDeg: door.leafDeg,
    boltDeg: door.boltDeg,
    arm: door.arm,
    hue: door.hue,
    fire: door.fire,
    sealed: door.sealed,
    token: door.token,
    recoil: door.recoil,
    beyond: door.beyond * dip,
    spill: door.spill * dip,
  };
  return {
    pose: drawn,
    lighting: {
      stage: { env: lerp(stageFrom.env, stageTo.env, d), sun: lerp(stageFrom.sun, stageTo.sun, d) },
      door: scaled(doorLightOf(door), dip),
    },
  };
}
