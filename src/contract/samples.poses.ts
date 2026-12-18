/**
 * Test data: the rows of the state table of spec section 4.3 as `DoorPose` values, plus three
 * frames in motion. They show that one pose type can hold every row: the leaves, the bolts,
 * the token arm, the fire front, the light through the doorway, the rig, both cameras and the
 * cross-dissolve. See `samples.ts` for who may import this.
 *
 * The settled rows carry the spec's own numbers. They are starting values the door leaf may
 * tune from stills, so a door test should compare with these only where the spec states the
 * number. The frames in motion are examples of a shape, not targets.
 */
import type { DoorPose } from './door';

/** Section 4.3: the standard view and the dial view of S14. */
const STANDARD_VIEW = { position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] } as const;
/** Round 6: the dial camera of `src/door/dims.ts`, at 36 degrees of elevation (the spec's was 50). */
const DIAL_VIEW = { position: [0, 6.66, 6.96], lookAt: [0, 1.6, 0] } as const;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

const REST: DoorPose = {
  leafDeg: 30,
  boltDeg: 0,
  arm: 0,
  hue: null,
  fire: 0,
  sealed: false,
  beyond: 0,
  spill: 0,
  corridor: 0,
  env: 1,
  sun: 1.2,
  recoil: 0,
  yawRad: 0,
  tipRad: [0, 0],
  camera: STANDARD_VIEW,
  roundels: { food: 0, prayer: 0, qibla: 0, daily: 0 },
  steps: null,
  token: 'hollow',
  ground: true,
  visible: true,
  dissolve: 1,
  settled: true,
};

const STOP: DoorPose = { ...REST, leafDeg: 0, boltDeg: 90, hue: 'stop', fire: 1, env: 0.75, ground: false };
const ESTIMATE: DoorPose = { ...REST, leafDeg: 85, beyond: 1, spill: 1 };
const SEALED_STOP: DoorPose = { ...STOP, sealed: true, env: 0.4, sun: 0.5, ground: true };

/** One settled pose per row of the 4.3 table. The food rows stand over a camera image. */
export const POSES = {
  rest: REST,
  looking: { ...REST, leafDeg: 88, ground: false },
  held: { ...REST, leafDeg: 24, ground: false },
  /** On the Ink stage (S13), so the Beyond plane and the spill are on. */
  proceed: { ...REST, leafDeg: 85, hue: 'proceed', fire: 1, beyond: 1, spill: 1, env: 1.15 },
  stop: STOP,
  /** The door stays at rest finish: `ask` fires the token alone. */
  ask: { ...REST, leafDeg: 0, arm: 1, hue: 'ask', fire: 1 },
  estimate: ESTIMATE,
  /** S14 through the dial view, turned by a reading of 40 degrees. */
  dial: { ...REST, camera: DIAL_VIEW, yawRad: -toRad(40) },
  /** The stop of S05 met again on S07: hue kept, matte, under the dimmed rig. */
  sealed: SEALED_STOP,
} as const satisfies Readonly<Record<string, DoorPose>>;

/** Three frames that are not at rest. */
export const POSES_IN_MOTION = {
  /** The stop front part of the way out from the bolt seat, bolts already down. */
  stopFiring: { ...STOP, fire: 0.5, settled: false },
  /** The qibla estimate: the camera on its way down from the dial view while the leaves open. */
  estimateArc: {
    ...ESTIMATE,
    leafDeg: 60,
    beyond: 0.5,
    spill: 0.5,
    camera: { position: [0, 6.4, 7.5], lookAt: [0, 1.45, 0] },
    settled: false,
  },
  /** Halfway through the 150 ms swap to the sealed screen. Every other field is already the end pose. */
  dissolving: { ...SEALED_STOP, dissolve: 0.5, settled: false },
} as const satisfies Readonly<Record<string, DoorPose>>;
