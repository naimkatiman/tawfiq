/**
 * Every dimension of the door, the plinth and the stage around them (spec section 4.1), in
 * world units. One file, so a visual round tunes a number here and the geometry, the pixel
 * gate (G16) and the shader all move together.
 *
 * World axes: x to the right, y up, z toward the viewer. The ground is y 0. The plinth stands
 * on it and the door stands on the plinth top. "Local" heights are measured from that top.
 * The door plane is z 0: the frame extrusion is centred on it.
 */
import type { Check, Vec3 } from '../contract';

/** A pointed arch: two arcs of one radius, each centred `centre` across the axis, above a spring line. */
export interface Arch {
  readonly halfWidth: number;
  readonly spring: number;
  readonly radius: number;
  readonly centre: number;
}

/** The same arch moved outward (positive) or inward (negative) by a constant distance. */
export const offsetArch = (arch: Arch, by: number): Arch => ({
  halfWidth: arch.halfWidth + by,
  spring: arch.spring,
  radius: arch.radius + by,
  centre: arch.centre,
});

/** Height of the point of an arch above its own base line. */
export const archApex = (arch: Arch): number => arch.spring + Math.sqrt(arch.radius ** 2 - arch.centre ** 2);

/** Height of the arch above its base line at a distance `x` from the centre line. */
export function archHeightAt(arch: Arch, x: number): number {
  const across = Math.abs(x) + arch.centre;
  if (across >= arch.radius) return arch.spring;
  return arch.spring + Math.sqrt(arch.radius ** 2 - across ** 2);
}

export const PLINTH = {
  width: 2.6,
  height: 0.56,
  depth: 1.2,
  cornerRadius: 0.08,
  cornerSegments: 5,
  topBevel: 0.03,
  topBevelSegments: 3,
  bottomBevel: 0.012,
} as const;

/** The plinth top, where every local height starts. */
export const DOOR_BASE_Y = PLINTH.height;
export const PLINTH_FRONT_Z = PLINTH.depth / 2;

/** Outer order of the frame. */
export const FRAME = {
  arch: { halfWidth: 1.1, spring: 1.95, radius: 1.2602, centre: 0.1602 } satisfies Arch,
  depth: 0.35,
  bevel: 0.03,
  bevelSegments: 3,
  backBevel: 0.012,
  arcSegments: 24,
} as const;

export const FRAME_FRONT_Z = FRAME.depth / 2;
export const FRAME_BACK_Z = -FRAME.depth / 2;

export const DOORWAY: Arch = { halfWidth: 0.7, spring: 1.55, radius: 0.9946, centre: 0.2946 };

/** How far the opening of the outer order stands outside the doorway: the width of the inner order. */
export const REVEAL = 0.1;

/** Inner order: the ring between the doorway and its offset, set back to make the stepped reveal. */
export const INNER_ORDER = {
  depth: 0.23,
  setBack: 0.12,
  bevel: 0.016,
  bevelSegments: 2,
  arcSegments: 20,
} as const;

export const INNER_FRONT_Z = FRAME_FRONT_Z - INNER_ORDER.setBack;

/** The hole in the frame head that the token covers, and that a hollow token shows the stage through. */
export const TOKEN_SEAT = { x: 0, y: 2.88, radius: 0.11, segments: 28, bevel: 0.012, bevelSegments: 2 } as const;

export const BASE_BLOCK = { height: 0.12, proud: 0.02, cornerRadius: 0.02, cornerSegments: 2, bevel: 0.012 } as const;

/**
 * The threshold lies in the plinth top with its face `proud` above it, so the leaves, which
 * start `LEAF.inset` above the base, swing clear of it.
 */
export const THRESHOLD = { width: 1.4, height: 0.06, depth: 0.35, proud: 0.006, bevel: 0.005 } as const;

export const LEAF = {
  /** Gap between a leaf and the doorway all round, and between the two leaves at the centre line. */
  inset: 0.01,
  /** The leaf face behind the frame front. */
  setBack: 0.22,
  thickness: 0.08,
  bevel: 0.012,
  arcSegments: 14,
  border: { width: 0.05, proud: 0.012, bevel: 0.005, bevelSegments: 2 },
  /** The pierced field between the rails sits this far below the leaf face. */
  fieldSunk: 0.012,
  /** Edge finish of the step from the rails down to the field. */
  fieldBevel: 0.004,
  /**
   * Solid band the bolts close over. The raised step stops `stepInset` short of each end,
   * because the star tips of the rows above and below reach exactly to 0.93 and 1.31.
   */
  lockRail: { from: 0.93, to: 1.31, stepInset: 0.02 },
  star: {
    outer: 0.11,
    inner: 0.063,
    points: 8,
    /** Distance of each column from the centre line. */
    columns: [0.2, 0.5],
    rows: [0.22, 0.52, 0.82, 1.42, 1.72],
    /**
     * One flat chamfer round each piercing, carried at full miter into every point. A rounded
     * bevel clamped at the points broke each star into askew facets that read as a torn hole.
     * At the points the chamfer reaches 0.014 out, which leaves 0.052 of the 0.08 ligament flat.
     */
    bevel: 0.006,
    bevelSegments: 1,
    miterLimit: 2.6,
  },
} as const;

export const LEAF_FRONT_Z = FRAME_FRONT_Z - LEAF.setBack;
/**
 * Each leaf turns about the outer edge of its face. Its thickness then folds away into the
 * jamb as it opens, out of sight, and the doorway stays clear: at 88 degrees the leaf shows
 * the viewer only the edge of its face. A pivot on the back edge would stand the full
 * thickness of each leaf in the opening and cost the viewfinder about 20 px.
 */
export const LEAF_PIVOT = { x: DOORWAY.halfWidth - LEAF.inset, z: LEAF_FRONT_Z } as const;

export const BOLT = {
  /** From the hinge to the centre line. */
  length: 0.82,
  width: 0.2,
  depth: 0.16,
  hinge: { x: 0.82, y: 1.12 },
  cornerRadius: 0.035,
  cornerSegments: 3,
  bevel: 0.02,
  bevelSegments: 2,
  /**
   * The lap: each bolt carries a tenon this much past the centre line and a mortise as deep
   * behind it, in the two middle quarters of its depth. Front and back quarters butt on the
   * centre line, so a stowed pair shows the same face, bevel and tenon on both sides.
   */
  lap: 0.08,
  /** Half the width of the tenon, and the rounding of its corners. */
  tenonHalf: 0.05,
  tenonRadius: 0.012,
} as const;

export const PINS = {
  hinge: { radius: 0.025, height: 0.18, segments: 8, heights: [0.42, 1.36] },
  /** One under each bolt, standing out of the inner order, for the bolt to land on. */
  stop: { radius: 0.03, segments: 10, x: 0.76, length: 0.2 },
  /** The two ears that carry the arm hinge. */
  ear: { radius: 0.032, length: 0.03, segments: 10, x: 0.075 },
} as const;

export const TOKEN = {
  radius: 0.25,
  thickness: 0.06,
  holeRadius: 0.11,
  segments: 32,
  fillet: 0.018,
  filletSegments: 2,
  holeFillet: 0.012,
  /** The face rises this much toward its centre, so the key light slides across it. */
  dome: 0.004,
  domeSegments: 2,
  /** The middle plane of the seated token in front of the frame face: its back lies on the frame. */
  proud: 0.03,
  /**
   * A thin Inlay web across the middle of the draft's bore, so its hole reads dark from either
   * face whatever lies behind it: offered, the token hangs in front of the shut leaves and an
   * open bore showed their glaze at 1.36:1 against the token face (G18 asks 3:1).
   */
  web: 0.006,
} as const;

export const ARM = {
  /** Hinge to token centre. If people cannot name the ask pose this grows to 0.45 before anything else changes (G19). */
  length: 0.27,
  hingeY: 2.61,
  /** Where the arm lands: this far proud of the leaves, measured from hanging straight down. */
  offeredDeg: 20,
  bar: { width: 0.06, thickness: 0.022, embed: 0.03 },
  knuckle: { radius: 0.028, length: 0.11, segments: 12 },
} as const;

/** The swing from seated to landed on the stop. */
export const ARM_SWING_DEG = 180 - ARM.offeredDeg;

export const ROUNDEL = {
  radius: 0.224,
  thickness: 0.05,
  /** Gap between the back of a standing roundel and the plinth front. */
  proud: 0.04,
  /** A pressed roundel travels this far and stops on its socket. */
  travel: 0.03,
  y: PLINTH.height / 2,
  x: { food: -0.86, prayer: 0, qibla: 0.86 } satisfies Readonly<Record<Check, number>>,
  segments: 32,
  bevel: 0.012,
  bevelSegments: 2,
  /** The glyph cut: a chamfer wide enough to catch the key, then a wall that falls into the Inlay floor. */
  inlay: { depth: 0.03, minStroke: 0.035, bevel: 0.005 },
  stem: { radius: 0.09, length: 0.06, segments: 8 },
} as const;

/** The boss a pressed roundel lands on. Its height is what the travel leaves of the gap. */
export const SOCKET = { radius: 0.25, height: ROUNDEL.proud - ROUNDEL.travel, bevel: 0.005, segments: 20 } as const;

/** Hollow steps on the plinth top (filmed build only), bottom step first. */
export const STEPS = {
  riser: 0.14,
  tread: 0.09,
  widths: [1.2, 1.1, 1.0, 0.9],
  wall: 0.04,
  /** How far the dark face sits behind the outline. */
  recess: 0.02,
  bevel: 0.008,
  /** Clear of the base blocks. */
  backZ: FRAME_FRONT_Z + BASE_BLOCK.proud + 0.005,
} as const;

/** Light through the doorway when no camera image is behind it. */
export const BEYOND = {
  width: 1.9,
  height: 2.9,
  z: -0.9,
  /** Local height of its lower edge: below the plinth top, where the view through the doorway ends. */
  bottom: -0.2,
  /** Where its sides end and its pointed head begins, as a share of the height. */
  springShare: 0.6,
  arcSegments: 12,
  alphaBottom: 1,
  alphaTop: 0.35,
} as const;

export const SPILL = { nearWidth: 1.4, farWidth: 1.9, alphaNear: 0.85, alphaFar: 0, lift: 0.002 } as const;

export const GROUND = { radius: 1.9, solidRadius: 1.2, segments: 48, falloffRings: 4, y: 0 } as const;

/** The contact shadow under the plinth. */
export const BLOB = { width: 3.7, depth: 2.3, y: 0.004, z: 0.06, opacity: 0.55, textureSize: 64 } as const;

/** Grain tiles once per this many world units. */
export const GRAIN_TILE = 0.8;

export interface View {
  readonly position: Vec3;
  readonly lookAt: Vec3;
}

export const CAMERA = { fovDeg: 30, near: 1, far: 60 } as const;

/**
 * The three places the camera rests (section 4.3). It moves between them on arcs and goes
 * nowhere else. `source` is the travel back and up that stands the door at about half size
 * in the top of the canvas, above the slab (S08, S16).
 */
export const VIEWS = {
  standard: { position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] },
  dial: { position: [0, 8.4, 6.04], lookAt: [0, 1.2, 0] },
  source: { position: [0, 4.16, 17.74], lookAt: [0, -0.93, 0] },
} as const satisfies Readonly<Record<string, View>>;
export type ViewName = keyof typeof VIEWS;

/** The qibla reading turns the door by at most this, either way (S14). */
export const DIAL_CLAMP_DEG = 85;
