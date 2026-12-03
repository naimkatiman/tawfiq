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
 * Round 7. That dip still read as a flash through black on a sealed repeat (r06 S07), so a
 * sealed arrival no longer swaps doors: the sealed door stands from the first frame and its
 * glaze tints up to its hue at one value (`chroma`); round 10, from a muted orange, not a grey. The dip stays for a reduced-motion
 * arrival at any other pose.
 *
 * The sealed finish dims the door and not the room. The state table asks for the environment
 * at 0.4 and the Sun at 0.5 on a sealed repeat; applied to the scene they greyed the roundels
 * and sank the plinth into the floor, so the repeat looked disabled (r04 S07). The same
 * levels now light the door alone, and the stage keeps the rest light it had a moment before.
 */
import type { DoorPose } from '../contract';
import { sourceShare } from './layout';
import { ENV_INTENSITY, SEALED_GLAZE, SHEEN, SUN, environmentOf } from './look';
import type { Sheen } from './materials';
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
  /**
   * How much of its hue the fired glaze shows, 0 to 1. Below 1 only while a sealed door tints:
   * at 0 the glaze is a grey of the hue's own luminance, so the value holds while the hue comes up.
   */
  readonly chroma: number;
  /** Round 23: the sheen across the bars of a sealed repeat, or none (round 17 to 22: an in-place pulse). */
  readonly sheen?: Sheen | undefined;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/**
 * Round 6: from one share of the door's value to another, evenly in lightness. Lightness goes
 * about as the cube root of luminance, so the dip runs at an even pace to the eye.
 */
const lightnessLerp = (from: number, to: number, t: number): number => lerp(Math.cbrt(from), Math.cbrt(to), t) ** 3;
const clamp01 = (value: number): number => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1);

/**
 * Round 6: the room level of a pose as its camera sees it. In the source view (S08) the door is
 * evidence one level down, at half size over the slab, and the dark stage of a stop left it a
 * dim thumbnail on an unlit plinth. There the room comes up to at least its rest level, so the
 * small door keeps the light the full-size door has. The verdict views are as they were.
 */
function liftedEnv(pose: DoorPose): number {
  if (pose.env >= ENV_INTENSITY.rest) return pose.env;
  return lerp(pose.env, ENV_INTENSITY.rest, sourceShare(pose.camera));
}

/** The stage at the pose's own level, or at rest light under a sealed door. */
export function stageLightOf(pose: DoorPose): Light {
  return pose.sealed ? { env: environmentOf(ENV_INTENSITY.rest), sun: SUN.intensity } : { env: environmentOf(liftedEnv(pose)), sun: pose.sun };
}

/** The door at the pose's own level: on a sealed door, the dimmed rig of the state table. */
export const doorLightOf = (pose: DoorPose): Light => ({ env: environmentOf(pose.sealed ? pose.env : liftedEnv(pose)), sun: pose.sun });

export const lightingOf = (pose: DoorPose): Lighting => ({ stage: stageLightOf(pose), door: doorLightOf(pose) });

/**
 * How bright the door is, as a share of its own value, at a point of the dissolve: down to
 * `outFloor` for the outgoing door, up from `inFloor` for the end door.
 */
export function doorDipAt(dissolve: number, hasFrom: boolean): number {
  const d = clamp01(dissolve);
  if (!hasFrom) return lightnessLerp(DISSOLVE.inFloor, 1, d);
  if (d < DISSOLVE.swap) return lightnessLerp(1, DISSOLVE.outFloor, d / DISSOLVE.swap);
  return lightnessLerp(DISSOLVE.inFloor, 1, (d - DISSOLVE.swap) / (1 - DISSOLVE.swap));
}

/**
 * Round 17, lead decision: the pulse of a sealed repeat `d` of the way through its 150 ms (look.ts
 * `PULSE`), the round 15 pulse at the round 16 sheen's peak. Both bars brighten in place and come
 * back once, on one ease in and out (`sin²`): nothing at either end, so the last frame is the first
 * exactly, the peak at the middle, and nothing travels. It is light on the glaze: no part moves.
 */
/*
 * Round 18, lead decision: brighter and shorter (r17 strip sealed: "very faint", "the brightening holds
 * for several frames"). Nothing over the first and last `PULSE_SHAPE.quiet` of the run, so the first
 * frame is the last exactly; from there it climbs on a square to its peak, holds it over `hold` either
 * side of the middle (one frame), and falls back the same way. Peak `PULSE.strength` (look.ts).
 */
/* Round 19, lead decision: quiet over the first and last third (50 ms each), so the pulse is the middle third only. */
/* Round 20 eased it on one cos-squared; round 21, lead decision: round 19's shape again, with its short held peak. */
/*
 * Round 23, lead decision: the sheen of a sealed repeat `d` of the way through its 150 ms (look.ts `SHEEN`), in place of
 * the pulse (r22 strip sealed: "reads as a flicker"). The band's middle runs at an even pace across the view from
 * `SHEEN.from` to `SHEEN.to`, both clear of the bars, so it crosses them once, left to right, between about 25 and 125
 * ms. Its strength is `2 sin(pi d)` held at 1: nothing on the first and the last frame, so the last frame is the first
 * exactly, and whole while the band is on the bars. Light moves; no part does.
 */
export function sheenAt(dissolve: number): Sheen {
  const d = clamp01(dissolve);
  const strength = d <= 0 || d >= 1 ? 0 : Math.min(1, 2 * Math.sin(Math.PI * d));
  return { strength, centre: lerp(SHEEN.from, SHEEN.to, d) };
}

const scaled = (light: Light, by: number): Light => ({ env: light.env * by, sun: light.sun * by });

/**
 * The frame to draw for `pose`. Out of a dissolve it is the pose as it is. In one, `from` is
 * the pose shown before it began, or null when nothing was.
 */
export function dissolveFrame(pose: DoorPose, from: DoorPose | null): DissolveFrame {
  // Round 10: a sealed door at rest keeps a calmer glaze than the first answer (look.ts SEALED_GLAZE).
  if (!(pose.dissolve < 1)) return { pose, lighting: lightingOf(pose), chroma: pose.sealed ? SEALED_GLAZE.chroma : 1 };
  const d = clamp01(pose.dissolve);
  const stageFrom = stageLightOf(from ?? pose);
  const stageTo = stageLightOf(pose);
  const stage = { env: lerp(stageFrom.env, stageTo.env, d), sun: lerp(stageFrom.sun, stageTo.sun, d) };
  /*
   * Round 7, the sealed repeat (S07): the earlier answer's door from the first frame, in its
   * sealed light, and only its glaze changes: from a grey of the hue's own value up to the hue,
   * evenly over the 150 ms. Nothing dims and nothing passes through black, which read as a
   * loading flash, and no frame shows two doors or a door changing shape. The mixed tones are
   * the hue at less chroma and the same value, dark, so never beige.
   */
  // Eased out, so the hue is most of the way up by the middle and few frames hold the greyed tones.
  // Round 9: a quartic, from a square. At 25 ms the square left the door at a third of its chroma,
  // a dark grey brown the critics read as muddy (r08 strip sealed); the quartic is past half by then.
  // Round 10: from `tintFrom` of its set chroma, not from grey: the first frame read as a disabled door (r09 strip sealed).
  // Round 16, lead decision: no tint at all. The glaze holds its set chroma from the first frame to the
  // last, so the end frame is the start frame exactly (r14 strip sealed: "the end frame comes back
  // dimmer"); the sheen is the one change, and it is gone at both ends. Round 17: the pulse. Round 23: the sheen again.
  if (pose.sealed) {
    return { pose, lighting: { stage, door: doorLightOf(pose) }, chroma: SEALED_GLAZE.chroma, sheen: sheenAt(d) };
  }
  const outgoing = from !== null && d < DISSOLVE.swap;
  const door = outgoing ? from : pose;
  const dip = doorDipAt(d, from !== null);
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
  return { pose: drawn, lighting: { stage, door: scaled(doorLightOf(door), dip) }, chroma: 1 };
}
