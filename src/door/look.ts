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
  /** The roundels and the steps: pale controls on the dark plinth, behind the 12:1 inlays. */
  bisque: 0xd8dddf,
  /**
   * The unfired door, bolts and token: a cool mid-value glaze, not the near-white Bisque.
   * Lead decision, round 2: a pale door put the held doorway at 0.45 and left no room for the
   * proceed/held relation of G17, and a pale body read flat because only its bevels had value.
   */
  glaze: 0x8a9499,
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
  /** A satin glaze: enough clearcoat that the vertical faces carry the front light, well short of the fired gloss. */
  rest: { roughness: 0.62, clearcoat: 0.55, clearcoatRoughness: 0.22 },
  fired: { roughness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  sealed: { roughness: 0.7, clearcoat: 0.06, clearcoatRoughness: 0.5 },
  /** A roundel under the thumb, and the one left flush on its socket. */
  pressed: { roughness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  /** The grain moves the roughness by this much either way. */
  grainRoughness: 0.06,
  clearcoatNormalScale: 0.04,
} as const satisfies Readonly<Record<string, Finish | number>>;

export const MIN_CLEARCOAT = 0.06;

/** Rough enough to stay dark, smooth enough that its rounded edges catch the strip and part it from the ground. */
export const PLINTH_FINISH = { roughness: 0.48, metalness: 0 } as const;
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
 * Value of each fired part as a share of its hue, in linear albedo, so the hue angle is kept
 * and only the value moves (no channel passes 1 for the three hues). The door carries the hue
 * in full. On a proceed and a stop the bolts and the token fire too, each a step off the door
 * so it parts from the face behind it: the bolts a step deeper, the token a step lighter. The
 * token is the lighter one because its draft hole must read at 3:1 against its face even on a
 * sealed repeat (G18), where the stage is darkest. On an ask the token is the only fired part
 * and carries the hue in full.
 */
export const FIRE_TONE = {
  door: 1,
  bolts: 0.6,
  token: 1.5,
  askToken: 1,
} as const;

/**
 * Variation inside the glaze, so a flat face is never one value. All of it multiplies the
 * albedo, fired or not, so the hue keeps its hue.
 */
export const GLAZE = {
  /**
   * The leaves stand 0.22 back inside a deep reveal and see far less of the room than the
   * frame face: they take this share of the albedo, which also parts them from the frame.
   */
  leafTone: 0.64,
  /**
   * Share of the room light a shut leaf receives: it is ambient occlusion on the environment
   * alone, so the Sun still models the leaf and its shadow still reads. A leaf swung open
   * stands out in the doorway light and gets all of it back, between these angles.
   */
  leafOcclusion: { shut: 0.32, open: 1, fromDeg: 40, toDeg: 85 },
  /**
   * Inlays and the deep ends of cuts are told by their vertex tint: matte from a tint of
   * `from` down, fully matte at `full` and below, and they lose this share of the room light.
   * The walls of a recess (tint above 0.8) stay glaze.
   */
  cut: { from: 0.5, full: 0.15, roomLight: 0.9 },
  /** The door is darker at its foot than at its crown, where the key reaches it first. Door space, world units. */
  ramp: { foot: 0.8, crown: 1.06, height: 3.2 },
  /** Albedo mottling from the grain field, either way at its strongest. */
  mottle: 0.12,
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
  /** Round 2: 0.42 left the band at 0.81 of the leaf once the leaves sat in the reveal's shade (G18 asks 0.75). */
  bolt: { strength: 0.7, full: 0.2, fade: 0.34 },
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
 * Section 3.3: the environment is emissive planes, rendered once through
 * `PMREMGenerator.fromScene`. Everything else stays dark, which is what gives the highlights
 * their contrast.
 *
 * Round 2: the key moved to the upper left, so top faces and the left flank lead and the
 * right flank falls off. A fifth plane, `front`, sits low in front of the door and to the
 * left: from the 4.3 camera the vertical faces reflect directions 2 to 20 degrees below the
 * horizon, and with nothing there the glaze showed no reflection at all. The plane spans
 * about 0 to 12 degrees down and ends 4 degrees right of centre, so the sheen lies on the
 * upper left of each face and fades toward the foot and the right.
 */
export const ENV_LIGHTS = {
  key: { position: [-3, 4.6, 3.2], size: [5, 3.5], intensity: 3 },
  front: { position: [-1.6, 1, 7], size: [4.4, 1.4], intensity: 12 },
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
  /**
   * Round 2: raised from [3, 5, 4]. A steeper Sun lights the top faces (crown, threshold,
   * bolt tops, plinth top) and grazes the faces turned to the camera, so it models the form
   * and the soft key from the upper left leads on the face. It stays right of the door: the
   * jamb shade of G16 falls on the right leaf, now wider, 3 / 3.2 of the depth instead of 3 / 4.
   */
  position: [3, 7, 3.2] as Vec3,
  target: [0, 0, 0] as Vec3,
  intensity: 1.2,
  sealedIntensity: 0.5,
  /**
   * A 2048 map keeps the penumbra of the offered token and its arm tight, where 1024 smeared
   * a soft ring across the shut leaves. The shadow takes this share of the Sun, so a shadow on
   * the glaze stays a shade and not a hole.
   */
  shadow: { mapSize: 2048, intensity: 0.8, left: -2.2, right: 2.2, bottom: -0.4, top: 4.2, near: 1, far: 14, bias: -0.0004, normalBias: 0.02 },
} as const;

/** The environment level of each state (section 3.3), carried by the pose as `env`. */
export const ENV_INTENSITY = { rest: 1.0, proceed: 1.15, stop: 0.75, sealed: 0.4 } as const;

/**
 * How the stage renders a pose's environment level: `scene.environmentIntensity` follows
 * this curve through the levels of the state table, straight between its points. Linear, a
 * stop at 0.75 lit its glazed door nearly as bright as the ask door at 1.0 and failed G17's
 * 0.6 stage relation, so the curve drops steeply below rest and rises above it. Under the
 * stop it is nearly flat: a sealed repeat (0.4, with its Sun at 0.5) keeps enough light for
 * its roundel inlays and the washer hole to read at 3:1 (G18). The order of the state table
 * is kept, only its spread grows (lead decision, round 2: darker stop stage).
 */
export const ENV_RESPONSE: readonly (readonly [level: number, intensity: number])[] = [
  [0, 0],
  [0.4, 0.32],
  [0.75, 0.42],
  [1, 1],
  [1.15, 1.5],
];

export function environmentOf(level: number): number {
  const points = ENV_RESPONSE;
  const first = points[0] ?? [0, 0];
  const last = points[points.length - 1] ?? first;
  if (!(level > first[0])) return first[1];
  if (level >= last[0]) return last[1] * (level / last[0]);
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i] ?? last;
    const [x0, y0] = points[i - 1] ?? first;
    if (level <= x1) return y0 + ((y1 - y0) * (level - x0)) / (x1 - x0);
  }
  return last[1];
}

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
