/**
 * Every value that decides how the door looks and not where it is: palette, finishes, the
 * fire front, the baked shade, the light rig and the quality tiers (spec sections 3.1, 3.3,
 * 3.4, 4.2 and 4.3). They are starting values to tune from stills, kept in one file.
 */
import { Color } from 'three';
import type { FireHue, Vec3 } from '../contract';

/** Section 3.1. The 3D tokens only: text colors live with the DOM. */
export const PALETTE = {
  ink: 0x0b0f12,
  porcelain: 0xf3f5f4,
  bisque: 0xd8dddf,
  plinth: 0x3a454c,
  ground: 0x232c33,
  inlay: 0x161d22,
  steel: 0xc9ced3,
  pressed: 0xeef1f1,
} as const;

/** Green and vermilion mean a ruling was applied. Blue means the app declined (L21). */
export const HUE_HEX: Readonly<Record<FireHue, number>> = {
  proceed: 0x009e73,
  stop: 0xd55e00,
  ask: 0x0072b2,
};

export interface Finish {
  readonly roughness: number;
  readonly clearcoat: number;
  readonly clearcoatRoughness: number;
}

/**
 * Section 4.2. Clearcoat moves between 0.06 and 1.0 and never touches zero: three r187
 * compiles a different program when it crosses zero, and G15 allows none after startup.
 */
export const FINISH = {
  rest: { roughness: 0.62, clearcoat: 0.06, clearcoatRoughness: 0.5 },
  fired: { roughness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  sealed: { roughness: 0.7, clearcoat: 0.06, clearcoatRoughness: 0.5 },
  /** A roundel under the thumb, and the one left flush on its socket. */
  pressed: { roughness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  /** The grain moves the roughness by this much either way. */
  grainRoughness: 0.06,
  clearcoatNormalScale: 0.04,
} as const satisfies Readonly<Record<string, Finish | number>>;

export const MIN_CLEARCOAT = 0.06;

export const PLINTH_FINISH = { roughness: 0.72, metalness: 0 } as const;
export const STEEL_FINISH = { roughness: 0.32, metalness: 1 } as const;
export const GROUND_FINISH = { roughness: 0.9, metalness: 0 } as const;

/**
 * The fire front (section 3.4): a soft edge that travels across a part, with a narrow wet
 * band riding on it. Widths are in world units. The token is a quarter the size of the
 * door, so its edge and band are scaled to it.
 */
export const FIRE = {
  door: { edge: 0.25, band: 0.08 },
  token: { edge: 0.1, band: 0.04 },
  bandRoughness: 0.15,
} as const;

/**
 * Shade painted into the door shader. On Mid and Low it stands in for the shadow map: the
 * jamb's shadow down the hinge edge of the leaf the Sun reaches last, and the arch head's
 * shadow under the point. The band under the dropped bolts is on every tier, because the
 * mapped shadow of a bolt falls well below it (G18).
 */
export const SHADE = {
  /** How much of the albedo the baked shadow takes. A real shadow removes the Sun and keeps the environment. */
  strength: 0.42,
  jambWidth: 0.14,
  headDepth: 0.275,
  /** The shade is full up to this share of its width, then fades out. */
  core: 0.6,
  bolt: { strength: 0.42, full: 0.12, fade: 0.3 },
} as const;

/**
 * One color as a vertex tint on a surface of another: the linear ratio of the two, so the
 * tinted surface renders as the first color. Channels are capped at 1, a tint only darkens.
 */
export function tintOn(hex: number, baseHex: number): readonly [number, number, number] {
  const color = new Color(hex);
  const base = new Color(baseHex);
  return [Math.min(1, color.r / base.r), Math.min(1, color.g / base.g), Math.min(1, color.b / base.b)];
}

/** Inlay on a Bisque part: the glyphs of the roundels and the inside of the hollow steps. */
export const INLAY_TINT = tintOn(PALETTE.inlay, PALETTE.bisque);

/** How dark a recess is painted, as a multiplier on the albedo. */
export const OCCLUSION = {
  starWall: 0.82,
  field: 0.94,
  /** The face of the inner order, set back in the reveal. */
  reveal: 0.9,
  /** The walls of the reveal and of the doorway: side faces read darker than the face they step back from. */
  revealWall: 0.84,
} as const;

export interface EnvLight {
  readonly position: Vec3;
  readonly size: readonly [width: number, height: number];
  readonly intensity: number;
}

/**
 * Section 3.3: the environment is four emissive planes, rendered once through
 * `PMREMGenerator.fromScene`. Everything else stays dark, which is what gives the highlights
 * their contrast.
 */
export const ENV_LIGHTS = {
  key: { position: [0, 4, 3], size: [6, 3], intensity: 3 },
  strip: { position: [-4, 1, 1], size: [0.4, 6], intensity: 6 },
  rim: { position: [3, 2, -4], size: [3, 3], intensity: 2 },
  bounce: { position: [0, -3, 1], size: [5, 5], intensity: 0.6 },
} as const satisfies Readonly<Record<string, EnvLight>>;

export const ENV = {
  /** Blur passed to `fromScene`, in radians. */
  sigma: 0.035,
  near: 0.1,
  far: 40,
  /** Radiance of the surround. Zero is the spec's "leave dark". */
  surround: 0,
  /** Where the planes aim: the middle of the door. */
  target: [0, 1.75, 0] as Vec3,
} as const;

/**
 * The only scene light. The spec starts it at x 2 and expects a jamb shadow 0.11 wide from
 * the frame face, 0.22 proud of the leaf. But that edge stands 0.10 outside the doorway, and
 * the edge that does shade the leaf, the inner order's, is only 0.10 proud. At x 2 it shades
 * about 6 px of the right leaf in S03 on the High tier, under the 10 px G16 asks for. x 3
 * gives the 10 px with the same height and distance.
 */
export const SUN = {
  position: [3, 5, 4] as Vec3,
  target: [0, 0, 0] as Vec3,
  intensity: 1.2,
  sealedIntensity: 0.5,
  shadow: { mapSize: 1024, left: -2.2, right: 2.2, bottom: -0.4, top: 4.2, near: 1, far: 14, bias: -0.0006, normalBias: 0.02 },
} as const;

/** `scene.environmentIntensity` per state (section 3.3). */
export const ENV_INTENSITY = { rest: 1.0, proceed: 1.15, stop: 0.75, sealed: 0.4 } as const;

/** Light through the doorway on a sealed repeat: "as before at 40%". */
export const SEALED_LIGHT = 0.4;

export const TIERS = {
  high: { dpr: 2, shadowMap: true },
  mid: { dpr: 1.5, shadowMap: false },
  low: { dpr: 1, shadowMap: false },
} as const;
export type Tier = keyof typeof TIERS;

export const TIER_RULES = {
  /** High when the hidden first frame with the shadow map on takes less than this. */
  highFirstFrameMs: 10,
  /** The DPR steps down once if the first resolve averages more than this per frame. */
  slowFrameMs: 20,
  dprSteps: [2, 1.5, 1],
  /** Shot mode renders at the device pixel ratio up to this. */
  shotMaxDpr: 3,
} as const;
