/**
 * The door as the rest of the app sees it (spec section 4).
 *
 * `DoorState` is what a screen asks for: a stance from the state table of 4.3, how it is
 * finished, the setting it comes from and whether it travels there or dissolves into it.
 * `DoorPose` is what the canvas draws at one instant. `poseAt(doorState, tMs): DoorPose` in
 * `src/door/poses.ts` is the only way from one to the other, for the live door and for shot
 * mode alike.
 *
 * No angle, spring or world position lives here. Those are the door leaf's own tables. This
 * file fixes the vocabulary, so that the screen model can say "stop, fired" without knowing
 * that the leaves shut and the bolts drop.
 */
import type { PlinthDoor } from './ids';
import { assertNever } from './never';
import type { RakaatCount } from './observation';

/** Green and vermilion mean a ruling was applied. Blue means the app declined (section 3.1). */
export const FIRE_HUES = ['proceed', 'stop', 'ask'] as const;
export type FireHue = (typeof FIRE_HUES)[number];

export const DOOR_POSES = [
  'rest',
  'looking',
  'closing',
  'held',
  'shut',
  'dial',
  'proceed',
  'stop',
  'ask',
  'estimate',
] as const;
export type DoorPoseName = (typeof DOOR_POSES)[number];

export type DoorStance =
  /** Leaves ajar: not yet answered. */
  | { readonly pose: 'rest' }
  /** The open doorway is the viewfinder. `first` is one valid barcode read, before the lock. */
  | { readonly pose: 'looking'; readonly read: 'none' | 'first' }
  /**
   * The open leaves close as a real quantity grows: framing conditions met (S10), bytes
   * arrived (S23). `progress` runs from 0, fully open, to 1, shut. `hint` has the door act out
   * "Turn sideways".
   */
  | { readonly pose: 'closing'; readonly progress: number; readonly hint: boolean }
  /** Nearly closed on what it saw, while a question or a lookup is open. */
  | { readonly pose: 'held' }
  /** Shut with no bolt and the token seated: camera unavailable (S17). */
  | { readonly pose: 'shut' }
  /**
   * Qibla finding (S14), seen through the dial view. `deltaDeg` is
   * `angularDifference(bearing, heading)` of `src/qibla/bearing.ts`, in degrees from -180 to
   * 180: positive when the qibla lies clockwise of where the top of the phone points. It is
   * null before a first reading. The door leaf clamps it to 85 either way and turns the door
   * and plinth together by its negative. `hint` tips the plinth through a figure of eight.
   */
  | { readonly pose: 'dial'; readonly deltaDeg: number | null; readonly hint: boolean }
  /**
   * Open. `fired` is false for an entry that may not carry a ruling's color (L21). `light` is
   * the Beyond plane and the spill: off on a still preview and on a qibla ruling. Cook round 56: on
   * over a scanned still too, as the corridor of `DoorSetting.corridor`.
   */
  | { readonly pose: 'proceed'; readonly fired: boolean; readonly light: boolean }
  /** Shut and bolted. */
  | { readonly pose: 'stop'; readonly fired: boolean }
  /** Shut, the token held out on its arm. */
  | { readonly pose: 'ask'; readonly fired: boolean }
  /** Open and pale, with light through: a reading, not a ruling. It has no fired form. */
  | { readonly pose: 'estimate' };

export type StanceOf<P extends DoorPoseName> = Extract<DoorStance, { readonly pose: P }>;

/**
 * The verdict color a stance shows, or null. One function, so the screen laws and the door
 * materials cannot disagree on which stances carry color.
 */
export function hueOf(stance: DoorStance): FireHue | null {
  switch (stance.pose) {
    case 'proceed':
    case 'stop':
    case 'ask':
      return stance.fired ? stance.pose : null;
    case 'rest':
    case 'looking':
    case 'closing':
    case 'held':
    case 'shut':
    case 'dial':
    case 'estimate':
      return null;
    default:
      return assertNever(stance);
  }
}

/**
 * The only count a screen may carry (L15): the intended rak'ahs as hollow steps on the
 * plinth, on S09 and S10. `hollow` has one value so a filled step cannot be expressed.
 */
export interface DoorSteps {
  readonly count: RakaatCount;
  readonly hollow: true;
}

export interface DoorSetting {
  readonly stance: DoorStance;
  /**
   * `sealed` is the matte finish under the dimmed rig: a repeat, a handover, a verdict shown
   * quietly. A sealed door keeps its hue and no part of it moves: only the camera may travel
   * on it, back to the source view and home again.
   */
  readonly form: 'live' | 'sealed';
  /** The draft mark: a hollow washer until the entry on screen is signed (L11). */
  readonly token: 'hollow' | 'solid';
  /** `source` stands the door at about half size above the slab (S08, S16). */
  readonly view: 'standard' | 'source';
  /**
   * Whether the door stands where the camera is: on `camera` the ground disc is hidden. Usually the camera image is
   * behind the canvas too; a proceed with `corridor` keeps this backing on the plain Ink stage.
   */
  readonly backing: 'ink' | 'camera';
  /**
   * Cook round 56: a proceed reached over a scanned still. Its open doorway shows the lit corridor at a proceed's
   * whole light, fired or not, with no spill on the threshold and the roundels not stepped back for it. The door keeps
   * its camera backing, so it stands on no floor, the room stays the plain Ink the still's scrim left, and the still
   * goes in the frame the verdict comes, with no fade. True only there: the screen model sets it, and the door, the lift
   * and the backdrop read it.
   */
  readonly corridor: boolean;
  readonly steps: DoorSteps | null;
  /** The roundel sitting flush on its socket: the check that was tapped. */
  readonly roundel: PlinthDoor | null;
  /** False on S11, where the canvas is hidden and renders nothing. */
  readonly visible: boolean;
}

/**
 * How the door gets from the setting it showed before to the one a screen asks for.
 *
 * `travel`: the hinge-and-seat moves of the motion table (section 3.4).
 * `dissolve`: no part moves. The picture of the earlier setting cross-dissolves into the end
 * pose in 150 ms. This is the sealed repeat, a verdict shown in the sealed form, the handover
 * and a question met again on a rescan (L13), and it is what reduced motion turns every
 * arrival into.
 */
export const DOOR_ARRIVALS = ['travel', 'dissolve'] as const;
export type DoorArrival = (typeof DOOR_ARRIVALS)[number];

export interface DoorState extends DoorSetting {
  /**
   * The setting the door showed before this one. `poseAt` starts from its end pose: the
   * springs leave from it on a `travel`, and it is the picture that fades out on a
   * `dissolve`. `null` means nothing was shown before (the first frame of the app, or a
   * shot of a still), and the end pose then stands from the first frame either way.
   *
   * `describeScreen` fills in the usual origin of each screen, which is what a shot needs.
   * The live stage may replace it with the setting it really showed last, since a person can
   * arrive at a screen from more than one place.
   */
  readonly from: DoorSetting | null;
  /**
   * `describeScreen` decides this, because not travelling is a guard and not a taste. The
   * live stage may turn a `travel` into a `dissolve` (reduced motion). It never turns a
   * `dissolve` into a `travel`.
   */
  readonly arrival: DoorArrival;
}

export type Vec3 = readonly [x: number, y: number, z: number];

/** Everything the canvas needs for one frame. Hinge angles are in degrees, turns of the whole object in radians. */
export interface DoorPose {
  /** Both leaves, from 0 shut. They never pass 90. */
  readonly leafDeg: number;
  /** Both bolts, from 0 stowed upright to 90 down on their stop pins. */
  readonly boltDeg: number;
  /** The token arm, from 0 seated in the frame to 1 landed on its stop. An overshoot may pass 1. */
  readonly arm: number;
  /**
   * Which color is on the door, or null on an unfired one. The hue also says which parts
   * carry it and where the front starts (sections 3.4 and 4.2): `proceed` fires the door
   * from the threshold to the apex, `stop` fires the door and both bolts outward from the
   * bolt seat, `ask` fires the token alone from its hinge and leaves the door at rest.
   */
  readonly hue: FireHue | null;
  /** The fire front, from 0 unfired to 1 across the whole part. 1 from the first frame on a sealed door. */
  readonly fire: number;
  /** The matte sealed finish. It is set, never tweened. */
  readonly sealed: boolean;
  /** Opacity of the Beyond plane and of the spill decal, 0 to 1. */
  readonly beyond: number;
  readonly spill: number;
  /**
   * The share of `beyond` that is the corridor of a setting with `corridor` (cook round 56), 0 to `beyond`: it is
   * drawn whole, lays no spill and does not step the roundels back. It moves with the light, so a door that leaves
   * or reaches that setting changes over the light's own run and never in one frame.
   */
  readonly corridor: number;
  /** `scene.environmentIntensity` and the Sun's intensity. */
  readonly env: number;
  readonly sun: number;
  /** Rigid recoil of the door group along z, world units. */
  readonly recoil: number;
  /** Turn of the door and plinth about the vertical. */
  readonly yawRad: number;
  /** Tip of the plinth about x and z, for the figure-of-eight hint. */
  readonly tipRad: readonly [x: number, z: number];
  readonly camera: { readonly position: Vec3; readonly lookAt: Vec3 };
  /** Travel of each roundel along its socket axis, world units, 0 standing proud. */
  readonly roundels: Readonly<Record<PlinthDoor, number>>;
  readonly steps: DoorSteps | null;
  readonly token: 'hollow' | 'solid';
  /** False on a camera backing, the corridor's plain Ink stage included. */
  readonly ground: boolean;
  readonly visible: boolean;
  /**
   * How far the 150 ms cross-dissolve has run: 0 shows only the picture of `from`, 1 only
   * this pose. It is 1 on every frame of a `travel`. Every other field is the end pose while
   * it runs, so the dissolve lives in `poseAt` like any other move and a shot can freeze it.
   */
  readonly dissolve: number;
  /** True once every spring is at rest and no dissolve is running, which is when the canvas stops drawing. */
  readonly settled: boolean;
}

/**
 * The door moves of the motion table (section 3.4) that an `animate` effect can announce.
 * `dissolve` is the 150 ms swap to a sealed or reduced-motion end pose, the only one that
 * moves no part.
 */
export const DOOR_MOTIONS = [
  'look',
  'read',
  'lock',
  'lost',
  'close',
  'proceed',
  'stop',
  'ask',
  'estimate',
  'source',
  'hint',
  'rest',
  'dissolve',
] as const;
export type DoorMotion = (typeof DOOR_MOTIONS)[number];
