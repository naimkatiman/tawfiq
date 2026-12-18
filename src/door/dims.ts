/**
 * Every dimension of the door, the plinth and the stage around them (spec section 4.1), in
 * world units. One file, so a visual round tunes a number here and the geometry, the pixel
 * gate (G16) and the shader all move together.
 *
 * World axes: x to the right, y up, z toward the viewer. The ground is y 0. The plinth stands
 * on it and the door stands on the plinth top. "Local" heights are measured from that top.
 * The door plane is z 0: the frame extrusion is centred on it.
 */
import type { PlinthDoor, Vec3 } from '../contract';
import { STANDARD_DROP } from '../contract/stage';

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
  /**
   * Round 4: a rounded edge twice the spec's 0.03, so the key and the strip lay one long soft
   * highlight down each pilaster and round the arch instead of a hairline.
   */
  bevel: 0.055,
  bevelSegments: 4,
  backBevel: 0.012,
  arcSegments: 24,
} as const;

export const FRAME_FRONT_Z = FRAME.depth / 2;
export const FRAME_BACK_Z = -FRAME.depth / 2;

export const DOORWAY: Arch = { halfWidth: 0.7, spring: 1.55, radius: 0.9946, centre: 0.2946 };

/** How far the opening of the outer order stands outside the doorway: the width of the inner order. */
export const REVEAL = 0.1;

/**
 * Round 4: a bead moulded on the outer order's face, following the opening up the jambs and
 * over the arch, a little inside its edge: the third order a ceramic maker would throw on the
 * arch, and the level of detail between silhouette and stars. Distances from the doorway.
 */
export const BEAD = { inner: 0.145, outer: 0.175, proud: 0.014, sunk: 0.01, segments: 20 } as const;

/** Inner order: the ring between the doorway and its offset, set back to make the stepped reveal. */
export const INNER_ORDER = {
  depth: 0.23,
  setBack: 0.12,
  bevel: 0.016,
  bevelSegments: 2,
  arcSegments: 20,
} as const;

export const INNER_FRONT_Z = FRAME_FRONT_Z - INNER_ORDER.setBack;

/**
 * The hole in the frame head that the token covers. Round 11, lead decision: it is a shallow
 * socket behind the frame face. Once the token had left it on an ask, the open hole read as a
 * second ring above the token (r10 S06, strip food-ask). Seated, the token covers it whole, so no
 * pose but the ask shows it. Rounds 12 to 21 tried a dark recess, flush glaze, a lit recess, a
 * darker recess, a concave dish and round 19's flush lid; cook round 53 made it a porcelain cup (`SOCKET`).
 */
export const TOKEN_SEAT = {
  x: 0,
  y: 2.88,
  radius: 0.11,
  segments: 28,
  bevel: 0.012,
} as const;

/*
 * Cook round 53, split test, variant A, promoted (spec departure from section 4.1's seat, the flush lid of round 19):
 * the seat the token leaves on an ask is a finished porcelain cup, not a hole and not a missing part (r52 S06, all
 * three critics: the flush lid "is a pale blank disc that reads as an unfinished cap", "an empty grey ghost socket";
 * round 52's dark cavity lost as "a second dark hole, two eyes"). It shapes the seat's own rings and vertex values
 * with no mesh, draw call, program or triangle beyond the lid's (geometry.ts `openSocket`): a crisp shaded groove
 * where the cup meets the arch face, a short inner wall shaded where it turns from the soft key on the upper left,
 * and a porcelain floor a step under the face (L* about 65 to 80 against the face's 90, never under 55 anywhere
 * inside), about a third of round 52's depth. Seated, the token covers all of it, so no occupied pose changed. The
 * offered token keeps round 52's seated contact shade, black only, down and right of it (look.ts
 * `TOKEN_OFFERED_SHADE`), and its fillets catch the key (look.ts `TOKEN_BEVEL`); its face, and so its blue in hue
 * and value, is untouched.
 */

/**
 * The porcelain cup of the token's seat, in shares of `TOKEN_SEAT.radius` and in door units of depth behind the face. Each ring is
 * `[share, depth, normal tilt from the face normal in degrees]`, the tilt toward the cup's axis. `tint` is the vertex
 * value (porcelain, grey alone), each pair running from `away`, where the ring's surface turns from the key (the cup's
 * upper left), to `toward`, where it faces the key (lower right): the lip in the crown's own porcelain; the groove
 * darker where it faces the key than where it turns from it; the wall's foot full porcelain all round, the same either
 * way; the floor's edge a step darker under the wall turned from the key, where that wall's shade falls; the floor's
 * centre.
 */
export const SOCKET = {
  lip: [1, 0, 30],
  groove: [0.88, 0.008, 24],
  foot: [0.74, 0.017, 30],
  tint: {
    lip: 1,
    groove: { away: 0.95, toward: 0.7 },
    foot: { away: 1, toward: 1 },
    floorEdge: { away: 0.64, toward: 0.7 },
    floorCentre: 0.66,
  },
  /** The way to the soft key across the face, upper left (fire.ts `firedToKey`). */
  key: [-0.57, 0.82],
} as const;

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
  /**
   * Round 11, lead decision: a rail 0.024 proud and 0.06 wide, with a rounded inner edge, from 0.012
   * and 0.05. Opened to 72 degrees a leaf is seen nearly edge on, and its flat face read as a pale
   * card with no thickness (r10 S13, S15, S04). The taller rail stands up round the face: its lit
   * rounded edge and the wall it drops into the star field give the leaf an edge with depth.
   */
  border: { width: 0.06, proud: 0.024, bevel: 0.012, bevelSegments: 2 },
  /** The star field between the rails sits this far below the leaf face. */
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
     * Round 3, lead decision: the stars are porcelain inlays standing on the slate field, not
     * piercings. Each is set `seat` into the field and stands `raise` proud of it, still under
     * the rails, with one flat chamfer carried at full miter into every point so each point
     * catches the light as a crisp facet. A rounded bevel clamped at the points read as torn.
     */
    seat: 0.003,
    raise: 0.008,
    /**
     * Round 12: 0.008, from 0.005, a chamfer wide enough to carry a lit rim round each point, and
     * the wall below it falls to `wallDeep` where the inlay is set into the slate, so each star
     * reads as inlaid with a dark seam and not as a flat sticker (r11 S03, S12).
     */
    bevel: 0.008,
    wallDeep: 0.4,
    bevelSegments: 1,
    miterLimit: 2.6,
  },
  /**
   * A strip on the back of the left leaf along its meeting edge, reaching across the 0.02 gap
   * between the shut leaves and under the right one. Without it the camera, which stands on
   * the centre line, saw straight through the gap: a bright sliver down the seam (S06).
   */
  /**
   * Round 4: reach 0.16, up from 0.03. The leaves turn about their outer edges, so at the
   * held 24 degrees their meeting edges part by about 0.12 and the camera image showed through
   * as a bright strip down the seam (S03). The strip now stands behind that gap at every angle
   * up to the held one, and turns away edge on with its leaf when the doors open.
   */
  /* Round 13: reach 0.22, from 0.16, so the seam stays closed up to the 29 degrees a stop opened to before its slam (round 14: 44, with the doorway dark behind it, `BACKING`). */
  astragal: { reach: 0.22, under: 0.05, thickness: 0.012, gap: 0.002, headClear: 0.015, headSegments: 8 },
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
  /*
   * Round 23, lead decision: 0.23, 15% over the spec's 0.2, so "barred" reads before "orange" (r22 S05: "the crossbars
   * are thin relative to the door mass"). Their hinge, pins and the shade under them follow from it.
   */
  width: 0.23,
  depth: 0.16,
  /**
   * Round 3: y 1.155, up from the spec's 1.12. The bolts stand 0.16 proud, so seen from above
   * their front face reached 5 px below the box of their backs, into the band G18 measures
   * under them, and a lit bolt edge outweighed the shade there. Raised 4 px, the backs still
   * land on their box within the 6 px of G16 and the bolts still lie over the lock rail.
   */
  hinge: { x: 0.82, y: 1.155 },
  cornerRadius: 0.035,
  cornerSegments: 3,
  /** Round 12: 0.032, from 0.02, so each long edge carries a rounded highlight (r11 S05, S07: "flat plastic slabs"). */
  bevel: 0.032,
  bevelSegments: 2,
  /**
   * Round 12, lead decision: a pivot pin on each face near the hinge end, `along` from the hinge,
   * `radius` across, its domed head standing `proud` of the face, its root sunk `root` into it and
   * shaded to `rootTint`, so it reads as a pin seated through the bar. The bar is the same seen
   * from either face, so the turned right bolt shows its own.
   */
  pin: { along: 0.11, radius: 0.042, proud: 0.014, root: 0.004, edge: 0.008, rootTint: 0.32, segments: 10 },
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
  /** Round 12: 24, from 32: under a third of a pixel off round at 62 px, and the triangles go to the bolt pins and the dial ticks. */
  segments: 24,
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

/**
 * Round 26, lead decision: while a question is open (S03, S12, S12b, S19) the token stands proud of its seat, as if
 * ready to be held out: it slides `forward` along the door's facing, out from the frame face, and nothing else changes
 * (no lift, no tilt, no colour, no scale, no glow). Seen from the standard view, about level with the crown, the move
 * reads by its contact shade on the crown (look.ts `TOKEN_PROUD_SHADE`) and by the key on its rim.
 */
export const TOKEN_PROUD = { forward: 0.09 } as const;

/**
 * Round 26, lead decision: the sealed repeat (S07 and every sealed stop) carries one static porcelain pin through the
 * meeting point of the two bars, so a repeat reads as already locked at a glance. Porcelain with no hue; the bars keep
 * the exact stop colour.
 *
 * Cook round 66 (S07 and strip-sealed, seven critic notes over rounds 63 to 65: "a small grey sphere", "a larger metal
 * boss with a keyhole or rivet ring and a sharp specular", "enlarge the bolt and give it a lit metal rim"): the pin is a
 * boss across the bars' meeting point, `radius` across (1.73 times round 33's head; its ink box measured 34 x 34 CSS px
 * on S07, from 20 x 20.3). A rim, a bead from `inner` out to `radius`, its top `proud` of the bars: it runs up from the
 * field in one band to the top of its outer edge, rounded over `outerEdge` toward its wall in `edgeSegments`; inside it
 * a flat field `field` proud of the bars, a step under the rim all round, at the pin's full albedo (round 33's face). A
 * keyhole cut `keyhole.depth` into the field: a round `head` centred `headY` over the centre, over a slot whose half
 * width grows from `slotTop` to `slotFoot` down to `footY`, its walls falling from `wall` to `deep` of the albedo with
 * depth onto a floor at `floor`, a recess in shade. The rim is lit where it turns to the key on the upper left (the
 * direction of the frame's bevel lift, fire.ts `firedToKey`), by `keyLift` on the albedo and `innerLift` on the side
 * that turns in to the field, and falls `keyShade` deeper where it turns away, as round 32's edge was, so it reads by
 * relief, and its lit side by a lighter value as well (up to about 4 times the albedo); the field keeps round 33's
 * albedo. Its root is sunk `root` into the bars and shaded to `rootTint`. At 0.28 across the boss is wider than the
 * bars (`BOLT.width` 0.23) and overhangs both of their long edges by 0.025 (about 3 CSS px on S07), so its root is in
 * them only at the sides, to about 44 degrees either side of level, and stands open over their bevel and past their
 * edges above and below; every root vertex is shaded all the same. `segments` 30 keeps it at 320 triangles, under the
 * dial ring's 329, so the frame budget (geometry.test.ts) is unchanged. G18's sealed ratio is 0.5422 against its 0.55
 * limit with this boss (r105-cvd; 0.5163 without it), so a change to these numbers, to `PALETTE.pin` or to look.ts
 * `SEAL_PIN_LOOK` needs the achromatopsia stills rendered and G18 measured again (scripts/value-check.mjs --cvd):
 * `pnpm test` does not run it.
 */
export const SEAL_PIN = {
  radius: 0.14,
  inner: 0.1,
  proud: 0.075,
  outerEdge: 0.03,
  edgeSegments: 2,
  field: 0.062,
  keyhole: { head: 0.036, headY: 0.02, slotTop: 0.017, slotFoot: 0.028, footY: -0.07, depth: 0.025, headSegments: 10, wall: 1, deep: 0.1, floor: 0.08 },
  root: 0.006,
  rootTint: 0.35,
  segments: 30,
  keyLift: 3,
  innerLift: 1,
  keyShade: 0.5,
} as const;

export const ARM = {
  /** Hinge to seated token centre. Offered, the token rides out to `ARM_REACH` (G19, cook round 57). */
  length: 0.27,
  hingeY: 2.61,
  /** Where the arm lands: this far proud of the leaves, measured from hanging straight down. */
  offeredDeg: 20,
  /**
   * Round 5: as it tips out of its seat the token rides this far up its arm, out of the seat's
   * rim, and slides back down as the arm swings it over. A move along a rail: it never scales.
   * Round 14, lead decision: 0.1, from 0.06 (about 11 px, from 7), so the lift before the drop
   * reads on a strip frame (r13 strip food-ask: "no anticipation").
   * Round 17, lead decision: 0.16, from 0.1, so the token clearly rises out of its seat and stands above
   * the crown's point, about 17 px over its seat at the top of the lift, from about 10 (r16 strip
   * food-ask: "the lift is tiny"), its top about 6 px under the draft line. It still never scales.
   */
  /*
   * Round 18: 0.17, from 0.16. The lead asked for at least double round 16's 0.1; at 0.19 and 0.21 the
   * lifted token's top ran into the draft line over the canvas (rendered), so the lift stops about 2 px
   * under it. The vacated seat, now a darker recess (`TOKEN_SEAT`), shows the gap the token leaves.
   */
  /* Cook round 57: the token rides out to `ARM_REACH` and stays there, so `rise` now scales only the run-on past its stop. */
  rise: 0.17,
  bar: { width: 0.06, thickness: 0.022, embed: 0.03 },
  knuckle: { radius: 0.028, length: 0.11, segments: 12 },
} as const;

/** The swing from seated to landed on the stop. */
export const ARM_SWING_DEG = 180 - ARM.offeredDeg;

/*
 * Cook round 57 (spec section 4.3, G19: "If ask fails, the arm grows to 0.45 before anything else changes"). Round 56
 * critics on S06: the offered token "hangs half over the arch top and half over the doors, so it reads as a misplaced
 * decal". At 0.27 the arm's bar sat wholly under the knuckle, so nothing carried the token on the screen, and its top
 * landed 11 px over the doorway's point, across the inner order and the leaves' top seam. Since round 57 the token
 * rides out along its arm from 0.27, where it sits in its seat, to `ARM_REACH` as it tips out, and the bar grows with
 * it (geometry.ts `stretchArm`), so every seated pose keeps its pixels and the offered token hangs on visible steel,
 * its top about 12 px under the doorway's point, wholly in front of the shut leaves and inside the frame. It throws a
 * soft shadow down and right on the leaves (look.ts `TOKEN_OFFERED_SHADE`). The token never scales.
 */

/** How far out along its arm the offered token rides, hinge to centre (G19: "the arm grows to 0.45"). */
export const ARM_REACH = 0.45;

/** Where the offered token's centre lands, in door space: the arm hinge and its swing. */
export const TOKEN_LANDED = {
  x: 0,
  y: ARM.hingeY + ARM_REACH * Math.cos((ARM_SWING_DEG * Math.PI) / 180),
} as const;

/* Round 19 to 20: `LANDING_SEAT`, a cradle on the shut leaves under the landed token. Round 20, lead decision: removed (r19 S01, S03, S05, S08, S09: "a crescent seam" on every shut door); the token's contact shade (look.ts `TOKEN_OFFERED_SHADE`) seats it. */


export const ROUNDEL = {
  radius: 0.224,
  thickness: 0.05,
  /** Gap between the back of a standing roundel and the plinth front. */
  proud: 0.04,
  /** A pressed roundel travels this far into its bezel and stops dead. */
  travel: 0.03,
  y: PLINTH.height / 2,
  x: { food: -0.945, prayer: -0.315, qibla: 0.315, daily: 0.945 } satisfies Readonly<Record<PlinthDoor, number>>,
  /** Round 12: 24, from 32; 18 with four plinth roundels keeps the full scene under the 12,075-triangle budget. */
  segments: 18,
  /** Round 9: 0.02, from 0.012, so the rim carries a small highlight of the top light and the key. */
  bevel: 0.02,
  bevelSegments: 1,
  /**
   * The glyph cut: a chamfer wide enough to catch the key, then a wall that falls into the Inlay
   * floor. Round 12: a chamfer of 0.008, from 0.005, so each glyph carries a lit edge and reads as
   * engraved, not printed (r11 S01, S05: "crude flat glyphs on white discs").
   */
  /*
   * Round 21, lead decision: an inlay with relief, not a sticker (r20 S01, S02, S09, S14: "crude flat glyphs").
   * One chamfer of 0.01 round every glyph across all four roundels: the side of each cut that faces the key
   * catches it and the side under the face's lip falls into shade.
   */
  inlay: { depth: 0.03, minStroke: 0.035, bevel: 0.01, bevelSegments: 1 },
  stem: { radius: 0.09, length: 0.06, segments: 6 },
  /**
   * Round 15, lead decision: the face is shaded as a shallow dome (geometry.stage.ts `domed`).
   * `tilt`: how far its normal leans out at the rim, as the length of the lean added to a unit
   * normal (about 27 degrees); `seat`: the share of its value the face loses at the rim, the inner
   * shadow of its seat, coming in from `seatFrom` of the radius.
   */
  /* Round 16: seat 0.12, from 0.22, so the rim of the dome keeps its glyphs at 7:1 (r15 S05: 4.1:1). */
  dome: { tilt: 0.5, seat: 0.12, seatFrom: 0.55 },
  /**
   * Round 15, lead decision: the roundel of the active mode stands this much further out of its
   * bezel than the other two (assembly.ts), a raised control; never by colour.
   */
  /* Round 18: 0.028, from 0.012, so the active roundel reads raised at a glance (r17 S02, S09). */
  /*
   * Round 22, lead decision: 0.06, from 0.028 (r21 S02, S09, S14: "the active mode is only slightly whiter"). Its
   * face now stands 0.042 proud of its bezel's lip (its back still inside it), so a band of its side wall shows
   * over the lip, and with its lit lip and that wall's contact line (look.ts `ROUNDEL_RIM`) it reads as a raised
   * control by relief.
   */
  raised: 0.06,
} as const;

/**
 * Round 9: a collar of plinth slate round each roundel, standing `height` out of the plinth
 * front, a little past the roundel's face, so the disc sits inlaid in a recess and not stuck
 * on (r08 S01, S14b: "flat white circles with no bevel, rim or inset shadow"). Its inner wall
 * is darkened by `wallTint`, a dark ring round the disc; its rounded lip catches the top light.
 * Round 47 (won 27 to 14 against round 43): `wallTint` 0.1 from 0.3, and the lip's inner edge takes it too, so the
 * recess the disc sits in reads a step darker and wider; the crest is lit toward the key (look.ts `BEZEL_CREST`).
 * The outer radius keeps it on the plinth front, above the plinth's foot.
 */
export const BEZEL = { inner: 0.238, outer: 0.262, height: ROUNDEL.proud + ROUNDEL.thickness + 0.018, lip: 0.012, lipSegments: 1, wallTint: 0.1, segments: 14 } as const;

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

/**
 * Light through the doorway when no camera image is behind it, in door space. Round 3: not a
 * card behind the leaves but a place. The floor runs on behind the door, lit more the farther
 * it goes, to a far light that stands on it: through the open doorway the eye reads a floor
 * receding to a bright opening. From the 4.3 camera the doorway sees the floor from about 1.5
 * behind the door to the far light, and the far light up to about 1.95 local; the frame hides
 * everything wider than the doorway's own view, so neither surface shows past it. Cook round
 * 49: the fall of its light from the far opening, on the floor, the walls and the opening itself, is `CORRIDOR`; cook
 * round 58 lays it at the standard view as `CORRIDOR_FALL_LIGHT`.
 */
export const BEYOND = {
  floor: {
    /** Just behind the plinth, whose back edge is at -0.6. */
    near: -0.62,
    far: -9,
    /**
     * Round 9: a path of one width, 0.95 to 0.85, from 0.95 to 1.75. Wider at its far end, its
     * edges ran parallel on the screen and were hidden by the jambs, so the floor filled the
     * doorway as one flat card (r08 S13, S15). A path that stays one width narrows on the screen
     * as it goes: its soft edges come out from behind the jambs and draw in toward the far light,
     * and the dark floor of the stage shows either side of it.
     */
    nearHalfWidth: 0.95,
    /** Round 11: 0.75, from 0.85, the half width of the far opening, so the path ends at it and nowhere else. */
    /* Round 17, lead decision: 0.5, from 0.75, with the far opening: the path and its walls draw in toward it, so the corridor reads deep. */
    farHalfWidth: 0.5,
    /*
     * Cook round 49, lead decision: the path's light along its depth (cook round 58: `CORRIDOR_FALL_LIGHT.floor`), dark at the threshold and rising
     * up the screen to the far opening (round 58: gathering steeply toward it), from round 38's ramp (0.12 at the threshold, 0.26 at 0.45 of the depth,
     * 0.68 at the opening's foot). It is laid with flagstones (textures.ts `FLAGS`), `stone` long across and deep.
     */
    /**
     * Round 17: `length` is the width of a row of stones across the corridor, 0.48 from 1.1, so four
     * long joints run down the path (textures.ts `FLAGS`); `depth` the length of a stone along it.
     */
    stone: { length: 0.48, depth: 0.9 },
    /**
     * Round 9: the share of the path's half width over which each side falls to the floor beside it, from the standard view.
     * Round 11: 0.55, from 0.35, so the sides fall away into shade.
     */
    /* Round 38: 0.3, from 0.55: lit out toward the walls and falling to them over a narrow band, the contact shade along each wall foot. */
    softEdge: 0.3,
    /**
     * Round 17: the share its sides fall over at the far end, eased in from `softEdge` with depth, so
     * the floor is lit out to the walls where it meets the far opening's foot and no corner of the
     * opening stands over a darker floor.
     */
    /* Round 38: 0.12, from 0.14, the same contact band, narrower in world units where the path is narrower. */
    softEdgeFar: 0.12,
    /**
     * Round 18, lead decision: a lit runner down the middle of the floor to the far opening (r17 S13,
     * S15: "no clear perspective line pointing the way"). `alpha` is added to the floor's own light on
     * its centre line and falls straight to nothing at `edge` of the path's half width either side
     * (three columns). It comes in from `from` of the depth, past the contact shadow, so it leads the
     * eye from the sill to the far arch. From the dial view it lies along the heading (S14b).
     */
    runner: { alpha: 0.16, edge: 0.34, from: 0.2 },
    /**
     * Round 18, lead decision: the floor runs on under the plinth's back edge, so the tiles do not
     * stop at the sill (r17 S13). Where it comes out from behind the plinth, from the standard view
     * about `from` of the depth, it lies in the plinth's shade, `floor` of its light, and is lit
     * again by `to`: a contact shadow, not a cut.
     */
    sill: { from: 0.2, to: 0.32, floor: 0.3 },
    /**
     * Round 9: the floor runs on either side of the path, out to these half widths, wider than
     * the doorway's view of it, at `besides` of the path's light. Beside a path over black the
     * doorway read as a stage set; over a dim floor the path reads as lit ground going away.
     * From the dial view the floor beside the path is not drawn.
     */
    wideNear: 1.0,
    wideFar: 2.0,
    /** Round 11: 0.14 at the door, from 0.32, and none at the far end, so the floor beside the path goes into shade and its far edge is never a horizon. */
    /* Round 13: 0.05, from 0.14: the walls now stand on the path's edges and the floor past them is out of the corridor. */
    /* Round 38: 0.02, from 0.05, so the corner where floor meets wall is dark. */
    besides: 0.02,
    /**
     * Rows across its depth, so the ramp of its alpha is smooth. Round 7: 24, from 8, so the dial's
     * short fade below is smooth too. Round 9: 14, spaced by `rowPower`, closer near the door: as
     * many rows lie in the dial's fade as before, and the floor beside the path fits the budget.
     */
    rows: 14,
    rowPower: 1.7,
    /**
     * Round 7, seen from the dial view (S14): from above the door the floor beyond is not a room
     * seen through a doorway but the far half of the path of light through the door. It fades
     * out by `reach` behind the plinth and its sides fall off over `softEdge` of its half width,
     * so it reads as light lying on the floor and never as a long slab or a line. The far light
     * is not drawn there: it stood over the door's head as a pale card.
     *
     * Round 8: turned away from the viewer it reaches only `turnedReach` behind the plinth.
     * At 2.6 the floor beyond showed past the plinth's back corner as a glare (r07 S14); this
     * short it stays behind the door and the plinth, and the light reads as coming through.
     */
    /*
     * Round 12, lead decision: seen from above through a door that faces you, the floor has the
     * falloff of the standard view and a far light (r11 S14b: "a white wash, no far wall or floor").
     * It is lit at the threshold (`alphaNear`), falls into shade by `midAt` of depth (`alphaMid`),
     * comes up again toward a far light lying on the floor at `farAt` (`alphaFar`), seen just under
     * the head of the arch, and is gone over the last `fade` of its reach, hidden behind the door.
     * Turned away, the reach still falls to `turnedReach`, now by the cube of how nearly the door
     * faces you, so a half-turned door shows no long path past the plinth.
     */
    /* Round 15, lead decision: alphaNear 0.6, alphaMid 0.16 and alphaFar 0.5, from 0.85, 0.3 and 0.8, under the frame's value (r14 S14b). */
    /*
     * Round 38: alphaMid 0.2 and alphaFar 0.72, from 0.16 and 0.5, so the aligned dial (S14b) is lit from its far end too (r37
     * S14b: "strengthen the far light"). A turned dial reaches `turnedReach` and never sees either, so S14 is as it was.
     */
    /* Cook round 49: a door that faces you takes `CORRIDOR.dial` instead, by the cube of how nearly it does; these lay a turned one. */
    dial: { reach: 4.6, softEdge: 0.14, turnedReach: 0.15, alphaNear: 0.6, alphaMid: 0.2, midAt: 1.4, alphaFar: 0.72, farAt: 3.6, fade: 1 },
  },
  far: {
    /** Where the floor ends, so the two meet with no seam. */
    z: -9,
    /**
     * Round 11, lead decision: the far opening, 1.5 wide and 1.7 tall, from a far light 4.2 by 2.9
     * that filled the doorway's whole view as a lit back wall. A pointed opening in the dark at the
     * end of the floor, the door's own shape far off: the space has an end and the light a source.
     */
    /* Round 17, lead decision: 1 by 1.35, from 1.5 by 1.7, a modest bright shape at the end of the corridor with its walls showing either side of it. */
    width: 1,
    height: 1.35,
    /** Where its sides end and its pointed head begins, as a share of the height. */
    springShare: 0.55,
    arcSegments: 12,
    /* Cook round 49, lead decision: its light, brightest at its foot, and its rim's are `CORRIDOR.far`, from round 38's 0.68, 0.5 and 0.92. Cook round 59: that holds at the dial view only; the standard view lays `CORRIDOR_FALL_LIGHT.far`. */
    /**
     * Round 18, lead decision: a crisp arch edge, a thin lit rim round its sides and head, value only
     * (r17 S13, S15: "a soft grey blob with no edges, it reads as fog"). The light rises from the
     * inside of the opening to its rim's (`CORRIDOR.far.rim`) over the last `width` of it, in world units.
     * Cook round 59: at the standard view the band dims to `CORRIDOR_FALL_LIGHT.far.rimShare` at this ring and the lit
     * reveal rises from it to the feather line (`CORRIDOR_FALL_LIGHT.far.revealEdge`).
     */
    rim: { width: 0.035 },
    /** Round 17: the soft edge round its sides and head, in world units, falling from its own value to nothing. Round 18: 0.012, from 0.1, a crisp edge. Cook round 59: at the standard view its outer line is the reveal's hard lit edge. */
    feather: 0.012,
  },
  /**
   * Round 13, lead decision: the corridor's side walls (geometry.stage.ts `corridorWalls`), one on
   * each edge of the path, `height` tall, so the two converge on the far opening. Up each wall the
   * light is `footShare` of its own where the wall meets the floor, a shaded corner, full at `knee`
   * of its height and nothing at its top.
   */
  /*
   * Round 38, lead decision: up each wall the light is `footShare` 0.1 of its own at the floor, from 0.45, and full by
   * `knee` 0.1 of its height, from 0.22: a soft contact band along each wall foot that meets the floor's own dark band
   * (`floor.softEdge`). They start at the floor's row `fromRow` (z -1.23), from 0: nearer the door a wall stands behind
   * the jambs (the doorway sees the floor from about 1.5 behind the door) and its light is under 0.02 there, so those
   * rows were never seen; their 24 triangles pay for the spill's runner (`SPILL.runner`).
   */
  /* Cook round 49, lead decision: the light along each wall is the floor's own fall a step under it (cook round 58: `CORRIDOR_FALL_LIGHT.walls`). */
  walls: { height: 2.8, fromRow: 3, knee: 0.1, footShare: 0.1 },
} as const;

/**
 * Cook round 49, lead decision: the corridor through the open doorway reads as a lit space with depth, lit from the far
 * opening and falling toward the viewer (r47 S13: "flat grey with a cut-out end arch; add a light source at the end and
 * falloff along the floor"; S14b: "fades to black with no end shape, unlike S15's lit arch"). Vertex values only, neutral
 * only. Judged alone against round 47 it won on S14b by 1.1 to 1.6 with all three critics, every other shot the same.
 * The floor's and the walls' light is `CORRIDOR_FALL_LIGHT` since cook round 58.
 * `far`: the opening, `alphaBottom` at its foot to `alphaTop` at its head, its rim at `rim`, the brightest thing in the
 * corridor and well under the white frame (round 14). Seen from the dial view it keeps `dial` of that, a faint end shape,
 * drawn in to `dialScale` of its size about the middle of its foot (geometry.stage.ts `setBeyondRise`): at full size its
 * pointed head stands above the doorway's own head from that camera and only a grey card of its lower part showed.
 * `dial`: from the dial view an aligned door (its facing cubed, as `BEYOND.floor.dial.turnedReach` takes it) sees the floor
 * run on to the opening's foot, `alphaNear` at the threshold rising as `u ** power` of the way to `alphaFar` there, its
 * lit width drawn in to `narrow` of the path's at the far end so it meets the smaller opening; a turned dial keeps
 * `BEYOND.floor.dial`.
 */
export const CORRIDOR = {
  far: { alphaBottom: 0.8, alphaTop: 0.58, rim: 0.96, dial: 0.55, dialScale: 0.55 },
  dial: { alphaNear: 0.14, alphaFar: 0.4, power: 1.5, narrow: 0.6 },
} as const;

/**
 * Cook round 58 (r66, r67 S04, S13, S15: "the corridor is lit evenly and ends in a flat white arch, so the depth reads
 * painted rather than receding"). Round 49's floor rose as `u ** 2.2` in alpha, which the eye's cube root turns into an
 * even climb up the screen, and its opening was a near flat 0.8 to 0.58 card inside a brighter 0.96 rim. Now the light
 * gathers toward the opening: `floor` dark over the near half and rising steeply (`power`) to `alphaFar` at the
 * opening's foot, its runner with it; `walls` the floor's own fall at `share`, so the walls nearest the opening catch
 * its light; `far` the opening brightest at its foot (`alphaBottom`), dimming to `alphaTop` at its point, with a lit
 * reveal round its edge (round 59, below), so it reads as light coming through an opening and not as a card. Value only, neutral only. From the dial view the
 * opening goes back to round 49's (`CORRIDOR.far`) as the camera rises (geometry.stage.ts `setBeyondRise`), so S14b keeps
 * its end shape. The floor's light is laid by `u` of the way up the screen as the standard view sees it (geometry.stage.ts
 * `corridorScreenShare`), as `u ** power`, and the runner down its middle (`BEYOND.floor.runner`) takes the same fall,
 * `runner` of its light; each wall is `share` of the floor's light at the same depth, its foot and top as `BEYOND.walls` lays them.
 */
/*
 * Cook round 59 (r72 S04, S13, S15, all three critics: "the far arch's glow dissolves its top edge into the dark, so the
 * pointed arch shape is lost"): the opening's whole outline, sides and point, is a lit reveal again, the doorway's lit
 * edge and no glow: the band dims from the inside to `rimShare` of its light `BEYOND.far.rim.width` short of the edge
 * (round 49's rim width), and from there the reveal rises to `revealEdge` at its outer edge, round 49's feather line,
 * which is hard: nothing lies past it (geometry.stage.ts `buildBeyond`, the same triangles as round 58). `revealEdge` 0.975,
 * over round 49's 0.96 rim, because with no feather outside it the edge pixels lose some of it to antialiasing (S04
 * apex 88.8 L* at 0.96, 89.9 at 0.975; the sides 93.6 and 94.3, round 49's 90.9 and 92.0), and under 0.98 so the
 * corridor's brightest light steps no more in a frame than round 49's (beyond.test.ts). `alphaBottom` 0.92, from 0.97,
 * so the foot stays the brightest of the inside without clipping toward white (r72 S04 foot L* 93.2, now 89.2).
 */
export const CORRIDOR_FALL_LIGHT = {
  floor: { alphaNear: 0.01, alphaFar: 0.8, power: 4, runner: 1 },
  walls: { share: 0.74 },
  far: { alphaBottom: 0.92, alphaTop: 0.36, rimShare: 0.62, rimWidth: 0.12, revealEdge: 0.975 },
} as const;

/**
 * The spill: light on the threshold and the plinth top in front of it. Full from the back of
 * the plinth top to the frame front, then falling off to the plinth front edge. Round 5: it
 * starts at the plinth's back edge, not the threshold's, so the strip of plinth top behind the
 * leaves is lit too and no dark band lies across the foot of the doorway.
 */
/* Round 13, lead decision: alphaNear 0.58, from 0.85, so the slate sill at the foot of an open door is lit stone and not a pale slab (r12 S13: "lime glow on the threshold", strip prayer-result: "bright floor slab"). */
/*
 * Round 14, lead decision: `alphaMid` 0.42 at `midAt` 0.5 of the way from the frame front to the
 * plinth front, from a straight fall from 0.58 to nothing. G17's plinth spill stood at 3.29 against
 * its floor of 3 (r13). The light now holds further out over the band in front of the threshold and
 * falls over the front half, so the sill itself is no brighter than round 13 and nothing lies past
 * the plinth's edge (no halo).
 */
/*
 * Round 38, lead decision: the corridor's light reaches the object (r30 to r37 S13, S15, strip prayer-result: "the floor
 * glow stops at the threshold and does not spill onto the plinth"). The corridor's runner (`BEYOND.floor.runner`) runs on
 * over the sill and the plinth top inside the doorway, `runner.alpha` on the centre line falling straight to nothing at
 * `runner.edge` of the sill's half width either side, from the plinth's back edge to the frame front, and gone by
 * `midAt`, so the band in front of the threshold is as it was. Value only.
 */
export const SPILL = { nearWidth: 1.4, farWidth: 1.9, alphaNear: 0.58, alphaMid: 0.42, midAt: 0.5, alphaFar: 0, lift: 0.008, softSide: 0.12, runner: { alpha: 0.1, edge: 0.46 } } as const;

/**
 * Round 7: the light out of the doorway does not stop at the plinth's edge. It carries on over
 * it and lies on the floor in front, a broad path that widens and fades as it leaves the door.
 * It turns with the plinth, so from the dial view the way the door faces is a lit path on the
 * floor: straight down the screen toward the viewer when the door faces them, slanting off
 * when it is turned (S14, S14b). It is drawn with the spill's material, so it compiles nothing.
 * Distances from the plinth's front edge, half widths, in world units.
 */
export const FLOOR_SPILL = {
  /**
   * Round 10, lead decision: a soft wash ahead of the threshold, not a pool at the plinth's
   * foot. From 0.03 at 0.5 strength, it lay against the plinth front as a flat bright patch and
   * read as a glow from under the plinth (r09 S14b). Now it lands `gap` out, where the contact
   * shadow has thinned, rises over `rise` of its length from nothing, so it has no near edge
   * and the shadow keeps the plinth's foot dark, and is fainter.
   */
  gap: 0.12,
  length: 0.95,
  nearHalfWidth: 0.7,
  farHalfWidth: 1.05,
  alphaNear: 0.2,
  /** Round 10: the share of the length over which it rises from nothing to its strength. */
  rise: 0.3,
  /** The share of the length it holds its strength before it fades. */
  hold: 0.32,
  /** The share of the length by which it is gone: the last rows are empty, so the tail of the fade never lies at the canvas foot. */
  gone: 0.85,
  alphaFar: 0,
  rows: 12,
  lift: 0.006,
  /**
   * The share of each half width over which the side falls to nothing, so the path has no hard
   * edge. Round 8: 0.55, from 0.14, eased over 12 columns: at 0.14 the side of the path showed
   * past the plinth's corner as a hard-edged streak on the turned dial (r07 S14), and the
   * aligned path read as a projector beam (r07 S14b).
   */
  softEdge: 0.55,
  columns: 12,
  /**
   * Round 8: turned away from the viewer the path is short and narrow, a pool at the plinth's
   * foot in front of the threshold and not a streak slanting off past its corner (r07 S14).
   * Shares of the aligned length, width and strength, reached at `DIAL_LIGHT.goneByDeg`.
   */
  turned: { length: 0.62, width: 0.85, strength: 0.4 },
} as const;

/**
 * The floor the plinth stands on. Round 3: it runs far past the plinth and fades into the Ink
 * backdrop, so the door stands somewhere and the edges of the stage fall to Ink. The fade is
 * measured from a point a little behind the door, so the floor reaches far back to a soft
 * horizon. Toward the viewer it is gone by the foot of the standard view (z about 1.35),
 * so the canvas meets the Ink of the page below it with no edge.
 */
export const GROUND = {
  y: 0,
  /**
   * Round 10, lead decision: the floor is a pool lit round the plinth that falls into the dark
   * on every side, with no edge. It was opaque out to 1.8 from a point behind the door and fell
   * to nothing by 6.5: from the standard view a lit strip ran the width of the canvas behind the
   * plinth, between the far fall and the canvas foot, and read as a backdrop seam (r09 S07, S09).
   * Now it is opaque over the plinth footprint, `footprint` half sizes about the plinth's centre,
   * and falls to nothing `side` beyond it across and `back` beyond it behind, eased the whole
   * way: beside the plinth it is gone before the canvas sides, behind it before the far floor
   * gathers into a line.
   */
  footprint: { halfX: 1.35, halfZ: 0.65 },
  fall: { side: 1.6, back: 3.4 },
  /*
   * Round 21, lead decision: a place, not a pool (r20, nearly every shot: "the plinth floats on a soft haze", "the
   * black void around the door has no place"). From the standard view the floor is a plane that runs back toward
   * a horizon: opaque over the footprint, it falls to nothing `plane.side` beside it and `plane.back` behind it,
   * so far off it has gone into the Ink with no edge and reads as distance, not as a lit pool round the plinth.
   * Seen past the door's sides it is the back field's faint fall from the floor up into the Ink. As the camera
   * rises to the dial view the fall comes in to `fall`, the round 10 pool.
   */
  /*
   * Round 30, lead decision: a floor the plinth stands on (r21 to r29, S01, S05, S07, S13, S15: "the plinth floats on
   * a flat near-black void"). Laid over the Ink at 0.22, the round 21 plane was a step of about L* 4 spread evenly to
   * the canvas sides and went unseen. Now it is opaque and darker (look.ts `FLOOR_TONE`), and falls to the Ink 1.4
   * beside the footprint and 3.2 behind it, from 4.6 and 11: a step lighter round the plinth's foot that has gone to
   * the Ink about half way up the door, with no line where it ends.
   * Round 31: kept only behind the door, where the doorway alone sees the floor (`throughDoorway`); elsewhere `pool`.
   */
  plane: { side: 1.4, back: 3.2 },
  /**
   * Round 30: behind the door, where only the doorway sees it, the floor keeps the light the round 21 plane had there, so
   * the corridor of a proceed shows the same floor through its far end and the doorway's value (G17) does not move: the
   * round 21 plane's fall (`side`, `back`) at `share` of the floor's opacity, in a band `halfX` either side of the centre
   * line that eases out over `edge`, from `from` behind. The door frame hides it from the standard view everywhere else.
   */
  throughDoorway: { side: 4.6, back: 11, share: 0.26, halfX: 0.75, edge: 0.45, from: -0.65, full: -1.2 },
  /** In front of the plinth the floor falls from full at `frontFrom` to nothing at `frontTo`. Round 10: 1.2, from 1.3, so it is gone a little before the canvas foot. */
  /* Round 15: 0.8 to 1.3, from 0.62 to 1.2, so a strip of floor lies lit in front of the plinth and its contact line reads on it (r14 S01). */
  /* Round 30: 0.6 to 1.12, from 0.8 to 1.2: the fall in front runs the whole way from the plinth's foot and is gone a few px above the canvas foot. */
  /* Round 31: where the fine rows in front of the plinth begin. */
  frontFrom: 0.6,
  /* Round 28: 1.2, from 1.3, so the floor is still gone by the canvas foot with the standard view's picture 8 px lower (`VIEW_DROP`). */
  /*
   * Round 31: 0.95, from 1.12: on the centre line the rim in front of the pool (`pool`), about y 689, so the floor has
   * gone by the middle of the label row, and the floor at the plinth's foot is a little under whole (about 0.84), which
   * keeps the rise out of the contact line gentler than round 30's.
   * Round 35, lead decision: 1.1, from 0.95, so the contact shadow (textures.ts `CONTACT`) has a floor to fall into: on
   * the centre line it is whole at the plinth's foot, about 0.76 at the end of the shadow's band (y 684) and gone by
   * y 697, before a caption's capitals; round 31's rim came at the band's own end, so the band fell into the Ink.
   */
  frontTo: 1.1,
  /**
   * Round 31, lead decision: the standard view's floor is an ellipse round the plinth as the camera sees it (r30, S01,
   * S05, S07, S09, S12, S15: "the floor pool behind the plinth ends in a hard horizontal edge at the label row; feather
   * it into an elliptical falloff"). Round 30's fall in front (from `frontFrom`, eased) ran straight across the canvas
   * and its side fall ran off the canvas edges, so the floor under the plinth was a full width band. Measured in floor
   * units at the plinth centre's depth as the standard camera sees them (geometry.stage.ts `seenPoolAt`): widest at
   * `widest`, `across` either side there, ending at `back` behind and at `frontTo` in front on the centre line, whole
   * out to `core` of the way to its rim. About 230 px either side of the centre, so it has nearly gone at the canvas
   * sides, and 160 px from rim to rim down the centre line: lit round the plinth's back corners and under its front
   * middle, gone to the Ink by its front corners, its rim an arc under the plinth.
   * Round 35: `across` 1.95, from 2.06, and `core` 0.7, from 0.6, with `frontTo`: whole further out and a little
   * narrower, so the floor holds under the whole plinth front (about 0.87 at x 100 and 290 at the foot, from 0.42) and
   * still stands at its rim at the front corners (under 0.1) and is gone in front of them, its back corners whole.
   */
  /*
   * Cook round 43, lead decision: the floor reads as a surface beside the plinth, not only in front of it (r37 to r41: "the
   * plinth stands on nothing"). In front of its widest line the rim is a rounder square, `power` 3.5 (round 31's ellipse is
   * 2; behind that line it stays the ellipse): on the centre line and straight out to the sides it falls as an ellipse does,
   * and at the plinth's front corners it stays lit (about 0.6 at the
   * foot, from under 0.1). `across` 1.75 and `core` 0.78, from 1.95 and 0.7: whole out to about 10 px beside the plinth, then
   * gone to the Ink before the canvas sides beside the plinth's front half, with the new grid column (`besideX`) to lay that
   * fall. In front it is whole a little further and still gone by about y 697, before the canvas foot.
   */
  pool: { across: 1.75, widest: -0.35, back: -4.5, core: 0.78, power: 3.5 },
  /** Cook round 43: the source view (S08), far back above the sheet, keeps round 31's ellipse (geometry.stage.ts `groundAlphaAt`). */
  sourcePool: { across: 1.95, widest: -0.35, back: -4.5, core: 0.7, power: 2 },
  /** Round 10: the grid ends where the pool has fallen to nothing, from 7 and -7.2, which keeps the scene in its triangle budget with the dial ring. */
  /*
   * Round 21: 6 and -12, from 3.6 and -4.4, for the plane; past `near` the grid steps by `farStep`.
   * Round 30: 3.12 across, from 6, where both the shorter plane and the dial's pool have fallen to nothing, and 0.48 across,
   * from 0.72, so the cast shadow on it (look.ts `FLOOR_CAST`) is laid smoothly. The far rows stay for the floor seen
   * through the doorway (`throughDoorway`), two of them, and the scene keeps its triangle budget.
   */
  halfWidth: 3.12,
  back: -12,
  near: { back: -4.4 },
  farStep: 3.8,
  /** Grid steps: across and behind, and fine in front where the floor falls off quickly. */
  stepX: 0.48,
  stepBack: 0.6,
  stepFront: 0.12,
  /**
   * Cook round 43: the grid's column nearest this x either side (1.2, under the plinth's side) stands here instead, between
   * the plinth's side (1.3) and the canvas side, so the floor beside the plinth is lit and falls to the Ink before the canvas
   * side across about 30 px, not across one 0.48 step from under the plinth. The column count, and the budget, are kept.
   */
  besideX: 1.44,
  /**
   * Round 4: seen from the dial view, high above the door, the far floor reached the top of
   * the canvas and its edge showed as a seam, and its straight fall toward the viewer cut
   * across the screen under the plinth (S14, S14b). As the camera rises the floor is drawn in
   * about the plinth to this share of its size, so from the dial view it is a pool that has
   * fallen to Ink well inside the canvas. Elevations in degrees.
   *
   * Round 5: squash 0.85, up from 0.5. At half size the pool's falloff began under the plinth's
   * own corners, and the plinth stood on a grey haze instead of a floor. The pool now reaches
   * past the plinth on every side before it falls away, and still fades out inside the canvas.
   * `shadow` is the share of the Sun's mapped shadow left in the dial view (assembly.ts).
   */
  /*
   * Round 14: from 16.5 to 24.5 degrees, from 13 to 36, with the dial camera lowered to 25 degrees
   * (`VIEWS.dial`). The source view stands at 16 degrees and the standard view at 12.4, so neither
   * takes any of the dial's floor (the source view took about 5% before).
   */
  /* Round 23: to 21.5, from 24.5, with the dial camera at 22 degrees (`VIEWS.dial`), so the dial still takes all of it. */
  rise: { from: 16.5, to: 21.5, squash: 0.85, shadow: 0.3 },
  /**
   * Round 6: the fall toward the viewer as seen from the dial view, in the floor's own units
   * (before the squash). From above, the straight fall of the standard view showed as a soft
   * horizontal light edge a little below the plinth (S14, S14b). Here it bends from the centre
   * line, so its edge is an arc round the plinth, and it is gone where the contact shadow ends:
   * the pool closes under the shadow instead of across the screen.
   */
  /**
   * Round 10: from 0.3 to 1.05, the floor reaches on in front of the plinth to the dial ring
   * (`DIAL_RING`), so the ring is cut in a floor and the contact shadow has a floor to fall on.
   * In floor units: the squash makes 1.12 to 1.7 about 0.95 to 1.45 in the world, gone before the
   * canvas foot at about 1.52.
   */
  /**
   * Round 11: from 1.12 to 1.75 and 1.7 to 2.25, about 1.49 to 1.91 in the world, so the floor runs
   * on under the larger dial ring and its notch, and is gone before the canvas foot of the round 11
   * dial view (about 1.95).
   */
  /**
   * Round 12: from 2.2 to 2.75, about 1.87 to 2.34 in the world, so the floor runs on under the
   * ring moved out to 1.6 and its notch to about 1.85, and is gone before the canvas foot.
   */
  /* Round 23: 2.15 to 2.55, from 2.2 to 2.75, about 1.83 to 2.17 in the world, so the floor is still gone before the canvas foot of the nearer, lower round 23 dial view. */
  /* Round 26 tried 1.85 to 2.2 for its higher dial camera; round 27, lead decision: back to round 25's 2.15 to 2.55 with round 25's camera. */
  dial: { frontFrom: 2.15, frontTo: 2.55, curveFrom: 0, bend: 0.2 },
} as const;

/**
 * Round 10, lead decision: the dial (S14, S14b), a ring about the plinth's foot, fixed to the world, its qibla mark on
 * the side nearest the viewer; the door turns over it and is the needle. Value only, no colour, no letter. Rounds 11
 * to 27 cut it in the floor as a groove, then raised it as a bezel with a porcelain notch; cook round 53 made it an
 * instrument the door stands on (`DIAL_INSTRUMENT`). Of the ring it keeps its `lift` off the floor and its strength on
 * the dial once there is a reading. Cook round 61 promoted the solid dial: a thick bezel with a dark top, a lit lip and a
 * lighter outer wall, a finished faceted needle seated on the rim and a soft contact shadow on the floor round the near
 * side of its foot (`DIAL_SOLID_FORM`).
 */
export const DIAL_RING = {
  lift: 0.003,
  opacity: 1,
} as const;

/*
 * Cook round 53, split test, variant B, promoted (spec departure from section 4.1 and round 19's floor bezel): the dial
 * reads as an instrument the door stands on (r51 and r52 S14, S14b, every pass: "partly hidden behind the plinth
 * corner", "tick marks faint", "the pointer is small, a flat grey cone with no shading", "the ring passes in front of
 * the base without a shadow"). The ring mesh is built from `DIAL_INSTRUMENT` with no new mesh, draw call or program: a
 * raised round housing whose rim stands `height` over the floor, high and wide enough that no part of it falls behind
 * the plinth at any reading; a scale on its dark top in porcelain, minors every `everyDeg` and majors every
 * `majorEveryDeg`; the qibla mark the one longest, brightest major, fixed to the world; a porcelain pointer seated on
 * the rim on the door's own axis, turned with the door (its vertices follow the yaw, geometry.stage.ts
 * `turnDialPointer`), with a lit face, a shaded face and a contact shade; and the plinth's soft shade on the far arc.
 * The camera, the door, the plinth and every label keep their place. Value only: no hue, no number, no letter.
 */

/*
 * Cook round 60 (dial): every round 59 critic named the dial the weakest screen (cook/defects-r74.md S14,
 * S14b): "the ring is a thin black band floating on black with no dial face or shadow", "small grey spike at lower left
 * looks like a stray shard", "a grey cone with a white stem that reads as a debug marker; replace with a finished needle".
 * The housing keeps its outer edge and grows inward to `inner` (the band 0.22 across, from 0.13); its rim stands
 * `height.front` over the floor round the near side (from 0.05) and `height.back` round the far side (from 0.52, so the
 * wider far arc still clears the plinth at every reading); its top is a dark grey over the floor (`level.top`, from 0.03,
 * where it matched the floor inside it) with its walls a step lighter. The scale's marks grow with the band. The
 * pointer is a porcelain arrowhead lying across the rim (`addNeedle` in geometry.stage.ts): its back corners `baseHalf`
 * either side at `baseFrom`, over the floor inside the rim, a notch between them (`DIAL_SOLID_FORM.needle`), its point
 * at `tip` just past the lip, its ridge `ridge` over its edge, which stands `height` over the rim; lit by the scene's
 * own light on its true facets, the key's side `lit`, the other `shade`, with a wall in shade round its edge and its
 * contact shade on the rim. Seen aligned its point lands on the qibla mark, which keeps its bar across the top and runs
 * on down the lip and the outer wall to the floor (`DIAL_SOLID_FORM.qiblaWall`) in place of round 23's stem on the
 * floor. Under the housing's foot a soft contact shadow lies on the floor (`DIAL_SOLID_FORM.skirt`). Value only: no
 * hue, no number, no letter.
 * Cook round 61 (dial): r76 S14 lost 2 to 1, "a flat white triangle with no shading, reading as a paper cut-out": turned
 * 40 degrees its ridge (0.26 high at 1.48, a 62 degree facet) turned the facet away from the camera back on it, so one
 * facet filled the needle. The ridge is now `ridge` 0.08 over its back edge at 1.40 (`DIAL_SOLID_FORM.needle.apexAt`),
 * so both front facets face the camera out to 75 degrees either way; the edge stands `height` 0.13 at the back (from 0.06) and
 * falls to 0.06 at the point (`needle.tipHeight`), so the aligned needle's top and point land near where round 60's did;
 * the shade facet's albedo `shade` 0.22 (from 0.5) keeps it about 30 L* under the lit one at every reading, under the
 * scene's light shared by the pair (`needle.even`); its cast shade is swept `dx` 0.11, `dz` 0.09 (from 0.06, 0.05) and
 * lies on the floor too. "Y's ring has a visible side wall and bevel, where X's ring is a thin flat band": the outer
 * wall was already taller than round 59's (7 px on S14 against 4) but at the top's value it merged with it; it takes
 * its own values, a step over the top (`DIAL_SOLID_FORM.wall`). Round 61 won S14 and S14b 3 to 0 and shipped.
 */

/** The dial, in world units about the plinth's centre (the door's turning axis). */
export const DIAL_INSTRUMENT = {
  /**
   * The rim's inner and outer edge at its top, and its height over the floor: `front` within `lowDeg` of +z, so it
   * passes under the plinth's front and its roundels at every reading, rising to `back` from `highDeg` round, so the
   * far arc stands clear over the plinth's back corners (geometry.stage.ts `dialTopAt`).
   */
  inner: 1.48,
  outer: 1.7,
  height: { front: 0.08, back: 0.6, lowDeg: 55, highDeg: 105 },
  /** The inner wall's run inward to its foot, the lit lip's roll and the outer wall's run on outward to its foot. */
  innerRun: 0.03,
  lip: 0.015,
  lipDrop: 0.012,
  outerRun: 0.01,
  /** Radial slope of each band's normal (out positive): steep walls, a rolled lip. */
  tilt: { inner: -9, lip: 1.4, outer: 9 },
  /**
   * Linear albedo of each band (geometry.stage.ts `neutral`): a dark top that carries the scale, a lit lip, the inner
   * wall in shade, `outer` at the lip's foot; the outer wall under it takes `DIAL_SOLID_FORM.wall`.
   */
  level: { innerFoot: 0.035, inner: 0.09, top: 0.075, lip: 0.6, outer: 0.08 },
  /** The scale on the top, out to `uptoDeg` off +z: each mark runs in from `inset` inside the outer edge. Majors twice the minors' length and more. */
  ticks: {
    everyDeg: 15,
    majorEveryDeg: 30,
    uptoDeg: 140,
    inset: 0.014,
    minor: { length: 0.065, width: 0.032, level: 0.5 },
    major: { length: 0.14, width: 0.085, level: 0.85 },
  },
  /** The qibla mark at +z, fixed to the world: across the whole top, and down the lip and the outer wall (`DIAL_SOLID_FORM.qiblaWall`). */
  qibla: { width: 0.08, level: 1.1 },
  /** The plinth's soft shade on the far arc, where the ring passes behind it: `strength` at `centreDeg`, gone by `halfDeg` off it. */
  plinthShade: { centreDeg: 160, halfDeg: 80, strength: 0.7 },
  /**
   * The pointer: a porcelain arrowhead lying across the rim at the door's heading (geometry.stage.ts `addNeedle`), its
   * back corners `baseFrom` out from the axis and `baseHalf` either side, its point `tip` out, its edge standing `height`
   * over the rim at the back with a ridge `ridge` higher. The front facet toward the key at `lit`, the other at `shade`,
   * the walls round its edge at `wallLit` and `wallShade`; its cast shade its outline swept `dx` and `dz` away from the key.
   */
  pointer: { baseFrom: 1.22, baseHalf: 0.25, tip: 1.84, height: 0.13, ridge: 0.08, lit: 0.95, shade: 0.22, wallLit: 0.5, wallShade: 0.07, shadow: { dx: 0.11, dz: 0.09, level: 0.003, alpha: 0.85 } },
  /**
   * Seen through the open doorway: within `DIAL_LEAVES.shutByDeg` (look.ts, 25 degrees) of facing, which covers every
   * reading where the leaves stand open at all, the far arc past `fromDeg` off +z gives way in full: it sinks whole to the
   * floor behind the plinth and fades, from none at `fromDeg` to all of it from `toDeg`, so neither its value nor its
   * depth crosses the corridor. From
   * there to `turnedDeg` (37), with the leaves already shut, it rises and comes back in, whole from `turnedDeg` out,
   * where the turned, shut door hides it (geometry.stage.ts `turnDialPointer`).
   */
  doorway: { fromDeg: 140, toDeg: 158, turnedDeg: 37 },
  /**
   * Columns round the circle, each run from the last `toDeg` off +z to the next at its `stepDeg`, mirrored: fine round the
   * near side, coarse round the far side, which is foreshortened and mostly behind the door (the triangle budget, spec
   * 4.1: about 10,500).
   */
  columns: [
    { toDeg: 75, stepDeg: 7.5 },
    { toDeg: 150, stepDeg: 12.5 },
    { toDeg: 180, stepDeg: 30 },
  ],
} as const;

/**
 * Cook round 60 (dial): the solid dial's parts round 59's dial had no number for. `needle`: the notch between the
 * arrowhead's back corners, where its ridge rises to its highest (`apexAt`), and the albedo of its two rear facets (the
 * front pair takes `pointer.lit` and `pointer.shade`). `qiblaWall`: the qibla mark's albedo down the lip and the outer
 * wall. `culled`: the housing's faces the dial camera only ever sees from behind, left out so the skirt fits the triangle
 * budget (spec 4.1): the inner wall within `innerWithinDeg` of +z and the outer wall from `outerFromDeg` round. `skirt`:
 * the contact shadow on the floor, black at each row's alpha `by` out from the housing's outer foot, on its own columns
 * (`columnsDeg`, off +z toward +x), whole to `fullToDeg` and gone by `goneByDeg`, where it ends, well short of the far arc
 * the open doorway shows (`doorway.fromDeg`), since the ring writes depth even where it is faded.
 * Cook round 61: `needle.tipHeight`, the edge's height over the rim at the point, and `needle.even`, the share of the way
 * each pair of facets leans its normal to the one they share (geometry.stage.ts `addNeedle`). `wall`: the outer wall's
 * albedo at its top, under the lip, and at its foot. `culled.lipFromDeg` to `lipToDeg`: the lip round the far side,
 * which rolls away from the dial camera there (layout.test.ts), left out to pay for the needle's shade on the floor.
 */
export const DIAL_SOLID_FORM = {
  needle: { notch: 1.34, apexAt: 1.4, tipHeight: 0.06, litBack: 0.8, shadeBack: 0.35, even: 1 },
  qiblaWall: { level: 0.85 },
  wall: { top: 0.14, foot: 0.07 },
  culled: { innerWithinDeg: 75, outerFromDeg: 112.5, lipFromDeg: 112.5, lipToDeg: 137.5 },
  skirt: {
    rows: [
      { by: 0, alpha: 0.85 },
      { by: 0.1, alpha: 0.4 },
      { by: 0.28, alpha: 0 },
    ],
    columnsDeg: [-112.5, -100, -75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75, 100, 112.5],
    fullToDeg: 75,
    goneByDeg: 112.5,
  },
} as const;

/**
 * Round 14, lead decision: a plane of Ink behind the doorway, in door space, drawn only while a
 * stop opens its leaves over a camera image (assembly.ts). The leaves now swing open to 44
 * degrees before the slam, and the seam between them parts by more than the astragal covers;
 * through it the camera showed as a ghost (r12 strip food-stop). Behind the 44 degree sweep of
 * the leaves (their back edge reaches about -0.61) and just behind the plinth's back edge, inside
 * the frame's outline from the standard view, down to the floor so no sliver shows under it.
 */
/* Round 16, lead decision: restored with the stop's opening arc (motion.ts `MOVES.openDeg`). */
/* Round 18: -0.8, from -0.68, behind the wider 60 degree sweep (motion.ts `MOVES.openDeg`). */
export const BACKING = { z: -0.8, halfWidth: 0.76, top: 2.62, bottom: -0.6 } as const;

/**
 * Round 21, lead decision: the camera image sits behind the frame, not pasted in it (r20 S02, S04: "a flat pasted
 * texture inside the arch, no occlusion"). Over a camera image the opening, between the jambs or the open leaves'
 * edges, under the arch and above the sill, darkens inward from its edge: `strength` at the edge, `mid` of that
 * `midShare` of the way in, and nothing `inset` in (about 6% of the 1.4 opening, 8 px on the reference frame).
 * Value only: black at those alphas on a plane `z` behind the leaves' widest sweep and the stop's dark backing, so
 * the frame and the leaves stand in front of it, laid out from the camera so its edge meets the opening's edge as
 * seen (assembly.ts). `apron` runs on outward behind the frame at full strength, so no sliver is left undarkened.
 * Drawn only once the leaves stand open past `minLeafDeg`.
 */
/*
 * Round 22, lead decision: a soft vignette a step deeper, not a band (r21 S02, S04: "a flat grey card with a sharp
 * barcode pasted on"). `rings`: the shade's outlines, each the opening moved `by` (outward positive) with its
 * alpha, from the apron behind the frame to the clear middle `-0.38` in (about 115 px on the reference frame).
 * The alpha falls fast near the edge and slowly further in (0.82 at the edge, 0.6, 0.4, 0.2, 0.07, none), so
 * the camera image darkens toward the jambs, the arch and the sill as a falloff and never as a stripe. `sill`: from
 * the standard view the plinth top hides the doorway's foot up to about 0.144 of its height as seen (its back edge,
 * z -0.6, carried onto the doorway's plane), so the rings inside the opening stand on that line, not on the floor.
 */
export const FEED_SHADE = {
  rings: [
    { by: 0.2, alpha: 0.82 },
    { by: 0, alpha: 0.82 },
    { by: -0.03, alpha: 0.6 },
    { by: -0.08, alpha: 0.4 },
    { by: -0.16, alpha: 0.2 },
    { by: -0.26, alpha: 0.07 },
    { by: -0.38, alpha: 0 },
  ],
  sill: 0.14,
  z: -0.84,
  segments: 20,
  minLeafDeg: 6,
} as const;


/** The contact shadow under the plinth. */
/*
 * Round 15, lead decision: a tight occlusion line at the plinth's foot over a soft elliptical
 * falloff (textures.ts `CONTACT`), so the door stands on the floor (r14 S01: "the door hovers").
 * The quad is wider and deeper (from 3.7 by 2.3) to hold the ellipse (4.7 by 2.9), the texture finer (from 64)
 * to hold the line, and the opacity 0.8 (from 0.55), since the soft term now carries its own strength.
 */
export const BLOB = {
  width: 4.7,
  depth: 2.9,
  y: 0.004,
  z: 0.06,
  opacity: 1,
  /**
   * Round 6: from the dial view the thrown shadow is held to a trace (GROUND.rise.shadow), so
   * the contact shadow alone grounds the plinth and is drawn stronger there (S14b).
   */
  dialOpacity: 1,
  /*
   * Round 35: opacity whole on both views, from 0.8, so the occlusion line under the plinth reaches black, the softer
   * terms carrying their own strength (textures.ts `CONTACT`); 512 texels across, from 256, so the line along the
   * plinth's sides, about 2.5 px wide, is laid over two texels or more. Deep, 256 already lay a texel under 1 px.
   */
  textureSize: 512,
  textureRows: 256,
} as const;

/** Grain tiles once per this many world units. */
export const GRAIN_TILE = 0.8;

export interface View {
  readonly position: Vec3;
  readonly lookAt: Vec3;
}

/**
 * Round 4: far 120, up from 60. From the dial view the camera looks down steeply, and the
 * lower part of the Ink backdrop lay beyond 60: it was clipped, and its cut edge showed as a
 * line across the screen under the plinth (S14, S14b).
 */
export const CAMERA = { fovDeg: 30, near: 1, far: 120 } as const;

/**
 * The three places the camera rests (section 4.3). It moves between them on arcs and goes
 * nowhere else. `source` is the travel back and up that stands the door at about half size
 * in the top of the canvas, above the slab (S08, S16).
 */
export const VIEWS = {
  standard: { position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] },
  /**
   * Round 6: elevation 36 degrees at distance 8.6, looking at local 1.6, from the spec's 50
   * degrees at 9.4. From 50 degrees the door was seen nearly from above: the leaves at 30
   * degrees read as an open V, the roundels as a squashed strip, and the object as a different
   * one from the rest of the set (S14b). From 36 the door keeps the face it has everywhere
   * else and the plinth top still reads as the dial (59% of a yaw in the screen plane, from
   * 77%). Nearer, the object fills the canvas: at yaw 0 it reaches y 622, from 567.
   */
  /**
   * Round 11: elevation 40 degrees at distance 9.2, looking at local 1.4, from 36 at 8.6 looking
   * at 1.6. The dial ring now lies outside the plinth's reach (`DIAL_RING`), and from the round 6
   * camera its notch stood at the canvas foot, under the caption. A little higher and further
   * back, the notch stands about 35 px clear of the foot, the plinth top reads more as seen from
   * above (r10 S14: "make the top-down angle clearer"), and the door and plinth stay inside
   * their dial box at every yaw, about 7% smaller.
   */
  /*
   * Round 12: distance 9.6, from 9.2, looking at a point 0.3 in front of the door's axis, from on
   * it, the elevation kept at 40 degrees. The ring now lies outside the plinth's reach (`DIAL_RING`)
   * with a larger notch: from the round 11 camera its point stood at the canvas foot. Here the
   * notch stands about 45 px clear of the foot and the ring's sides about 40 px inside the canvas
   * edges, and the door and plinth stay inside their dial box at every yaw, about 6% smaller.
   */
  /*
   * Round 14, lead decision: elevation 25 degrees at distance 9.9, from 40 at 9.6, looking at the
   * same point: the camera tilted 15 degrees toward the front (r13 S14b: "the door is foreshortened
   * into a squat shape, and the plinth icons are flattened"). Its uprights now show at about 0.91 of
   * their height, from 0.77. The ring stays whole in the canvas: its sides stand about 40 px inside
   * the canvas edges and the notch's point about 57 px above the canvas foot, and the door and
   * plinth stay inside their dial box at every yaw (layout.test.ts).
   */
  /*
   * Round 23, lead decision: lower and larger (r22 S14, S14b: "the empty lower fifth", "the small high assembly"). Distance
   * 9.15, from 9.9, elevation 22 degrees, from 25, looking at local 1.56, from 1.4: the door and plinth about 7.5% larger,
   * the plinth's foot about 27 px lower and the dial about 42 px lower, its qibla tick ending about 10 px above the canvas
   * foot (y 694 on the reference frame), the apex about where it was (y 195).
   */
  /* Round 26 raised the camera 0.2; round 27, lead decision: back to round 25's camera (r26 S14 scored lower: the dial too low, a gap under the title). */
  dial: { position: [0, 4.988, 8.784], lookAt: [0, 1.56, 0.3] },
  source: { position: [0, 4.16, 17.74], lookAt: [0, -0.93, 0] },
} as const satisfies Readonly<Record<string, View>>;
export type ViewName = keyof typeof VIEWS;

/**
 * Cook round 28, lead decision: how far each view's picture stands lower on the reference canvas, in px, by a shift of
 * the lens (the camera keeps its place and its aim, so scale, perspective and light are the standard view's own). Both
 * critics read the door as standing too high (r21 to r27 S03, S12: the question ends about 15 px over the door; r24 to
 * r27 S01, S02: a dead band under the last control). 8 px (contract `STANDARD_DROP`) is the most the verdicts' foot
 * allows: the plinth's floor shadow ends at y 672 on the round 27 stills and a caption's capitals start at 696.7, so 8
 * leaves 16.7 px between them. The dial and the source views do not move. Between views the drop follows the camera
 * (layout.ts `lensDropOf`).
 */
export const VIEW_DROP = { standard: STANDARD_DROP, dial: 0, source: 0 } as const satisfies Readonly<Record<ViewName, number>>;

/** The qibla reading turns the door by at most this, either way (S14). */
export const DIAL_CLAMP_DEG = 85;
