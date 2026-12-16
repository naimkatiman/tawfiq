/**
 * Every value that decides how the door looks and not where it is: palette, finishes, the
 * glaze change, the baked shade, the light rig and the quality tiers (spec sections 3.1, 3.3,
 * 3.4, 4.2 and 4.3). They are starting values to tune from stills, kept in one file.
 */
import { Color } from 'three';
import type { FireHue, Vec3 } from '../contract';

/** Section 3.1. The 3D tokens only: text colors live with the DOM. */
export const PALETTE = {
  ink: 0x0b0f12,
  porcelain: 0xf3f5f4,
  /**
   * Round 5: the light through the doorway and its spill, a step warmer than Porcelain so it
   * reads as light falling in and not as a cool grey surface. Near white, so no share of it
   * over the Ink stage comes near beige.
   */
  light: 0xf7f6f2,
  /** The roundels and the steps: pale controls on the dark plinth, behind the 12:1 inlays. */
  bisque: 0xd8dddf,
  /**
   * Round 3, lead decision: a two-tone door. The frame, its base blocks and threshold, the
   * unfired bolts and the token are a porcelain glaze, held a little under Porcelain so the
   * key never clips a face to white. The leaves are a deep slate glaze, so the doorway at rest
   * is mostly dark leaf (G17) and the frame keeps its presence on the Ink stage.
   */
  glaze: 0xcfd5d6,
  leaf: 0x283239,
  /** The eight-point stars, inlaid in the slate leaves: light on dark, like the frame. */
  star: 0xb4bbbe,
  plinth: 0x3a454c,
  /** Round 3: a step above the spec's #232C33, so the floor reads as a place and the contact shadow shows on it. */
  ground: 0x2f3a42,
  inlay: 0x161d22,
  /** Round 3: under the larger key the spec's #C9CED3 hinge barrels read as white bars; a darker steel stays hardware. */
  steel: 0x8f989e,
  pressed: 0xeef1f1,
  /** Round 26: the sealed pin (dims `SEAL_PIN`), porcelain with no hue at all. Round 32: 0x7a7a7a, from 0xa8a8a8, so the 1.5 times head and its lit edge read by relief and keep G18. Round 33: 0x6a6a6a, so G18 holds with a tighter contact collar. Cook round 66: the boss's field is this albedo. */
  pin: 0x6a6a6a,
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
  /**
   * Round 3: a real glaze at rest too, a satin body under a full, smooth clearcoat, so the
   * porcelain carries crisp highlights on its edges and curves. The fired glaze differs by its
   * hue and its smoother body; the sealed one by losing the coat.
   */
  rest: { roughness: 0.62, clearcoat: 1.0, clearcoatRoughness: 0.1 },
  /** The slate leaves are a deep gloss even unfired: they show their glaze by what they mirror, not by their value. */
  leafRest: { roughness: 0.42, clearcoat: 1.0, clearcoatRoughness: 0.07 },
  fired: { roughness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  /**
   * Round 17, lead decision: the fired glaze of a proceed, a satin and not a gloss (r16 S13: "the
   * saturated green frame leans toward toy plastic"). The body a little rougher and the coat softer
   * and thinner, so the key lies on the green as a broad soft light and not a crisp plastic streak;
   * the albedo, so the hue and the value of the lit face, is as it was. The stop keeps `fired` (S05
   * won round 16).
   */
  /*
   * Round 18, lead decision: every fired verdict takes the satin glaze and its coat grain, the stop and
   * the ask as well as the proceed (r17 S05, S07, S13: "uniform saturated plastic"). The body rougher,
   * 0.54 from 0.46, so its own wide sheen goes to a soft diffuse; the coat thinner and a little smoother,
   * 0.7 at 0.15 from 0.8 at 0.2, so the highlight it leaves is a narrow line on the curves and not a
   * broad plastic shine. The albedo, so the hue and value of the lit face, is as it was.
   */
  glazed: { roughness: 0.54, clearcoat: 0.7, clearcoatRoughness: 0.15 },
  /**
   * Round 17: how far the grain moves the fired coat's roughness either way on a proceed (fire.ts
   * `uCoatGrain`), so the satin is never one even sheen: a glazed ceramic, not a moulded part.
   */
  coatGrain: 0.14,
  /**
   * Round 7: a satin glaze, from the table's matte (roughness 0.70, clearcoat 0.06). Matte and
   * dim, the sealed vermilion read as a dull rust and not the stop's orange (r06 S07): the half
   * coat keeps a soft highlight on the edges, so it is the same glaze, set and darker.
   *
   * Round 9: a full coat, 1.0 at 0.14, from a half coat at 0.22. Under the dimmed rig the half
   * coat left the set orange dull, and the critics read it as muddy, dirty and not calm (r08 S07).
   * A full smooth coat keeps the crisp edge highlights of the first answer on a darker body:
   * the same glaze, set.
   */
  /*
   * Round 10, lead decision: matte-satin, roughness 0.66 under a coat of 0.5 at 0.32, from a
   * full coat at 0.14. Under the full coat the set door kept the stop's crisp highlights and the
   * critics told the two apart only by their text (r09 S07). A satin coat keeps a soft sheen on
   * the edges, so it is still a glaze, and the door reads at rest.
   */
  /* Round 12: roughness 0.72 under a coat of 0.3 at 0.44, from 0.66 under 0.5 at 0.32, so the set glaze holds no crisp highlight (r11 S07). */
  /*
   * Round 15, lead decision: a coat of 0.5 at 0.3, from 0.3 at 0.44, so the crown of the set door keeps
   * a soft highlight of the key (r14 S07: "the arch top loses its highlight, so the object reads dull").
   * The body stays matte-satin and the rig dimmed, so it is still the calmer, darker door (G18).
   */
  sealed: { roughness: 0.72, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  /** A roundel under the thumb, and the one left flush on its socket. */
  pressed: { roughness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  /** The grain moves the roughness by this much either way. */
  grainRoughness: 0.06,
  /**
   * Round 3: the reflection of the body under the coat, as a share of three's default. At
   * full strength its wide lobe laid a white sheen of the key over every face turned up to it
   * (the offered ask token measured #A2C4EF for #0072B2). A glaze shows its gloss in the sharp
   * coat; the body under it is the colour. A uniform, so it compiles nothing.
   */
  bodySpecular: 0.3,
  /** Round 3: under a full coat the spec's 0.04 read as hammered metal; this keeps a living surface without the dimples. */
  clearcoatNormalScale: 0.012,
} as const satisfies Readonly<Record<string, Finish | number>>;

export const MIN_CLEARCOAT = 0.06;

/** Rough enough to stay dark, smooth enough that its rounded edges catch the strip and part it from the ground. */
export const PLINTH_FINISH = { roughness: 0.48, metalness: 0 } as const;
export const STEEL_FINISH = { roughness: 0.42, metalness: 1 } as const;
/** Round 3: a little smoother than the table's 0.9, so the floor carries a faint sheen of the key toward the back. */
export const GROUND_FINISH = { roughness: 0.78, metalness: 0 } as const;

/**
 * Round 11, lead decision: the glaze change (glaze.ts), in place of the travelling front of
 * section 3.4. Four rounds of tuning a front (its edge, band and ragged grain) were still read
 * as a hard wipe band, a scan line or a progress bar. Each fired part now changes as a whole
 * along a high-chroma path.
 *
 * Round 12, lead decision: no light tint on the way (r11 strip food-stop: a washed peach before
 * the orange). The change runs straight from rest toward the fired colour, eased out: lightness
 * by `1 - (1 - t)^lightPower`, chroma faster by `1 - (1 - t)^chromaPower`. At 1/120 s steps the
 * first step (8 ms) is the only light one; the second is already an orange (Oklab L 0.72, C 0.13
 * against the fired 0.62 and 0.17; the ask blue L 0.63 against 0.47), and the rest of the run
 * deepens it onto the fired colour. The fired finish and the fired fall of value come in on the
 * lightness ease.
 *
 * Round 13, lead decision: an arc of about 240 ms the strip can see, not a cut (r12 strips: "a hard
 * cut between two frames"), and still no pale frame (r11: "washed peach"). The glaze deepens into
 * the verdict: lightness falls steadily from the rest value to the fired one, by
 * `1 - (1 - t)^lightPower`, and chroma rises with it in the verdict hue, as the share of the fall
 * done raised to `chromaPower`, so chroma leads and no frame is a pastel, a beige or a grey. Each
 * frame is darker and more saturated than the one before (glaze.test.ts measures every step in
 * Oklab: the stop frame never drops under C 0.06 once it is under L 0.85). `hueLead`: on a stop the
 * light end of the path leans toward amber by this many radians and comes back to the vermilion as
 * it deepens, because a light vermilion is a salmon pink (rendered at 25 ms: sRGB 249 181 149).
 *
 * Round 14: `chromaPower` is the exponent on the share of the fall done that gives the share of
 * the chroma. Under 1 chroma leads the fall of lightness (a stop: a saturated light amber deepening
 * to the vermilion, never a beige); over 1 it follows it (a proceed: the porcelain first deepens
 * toward the green's value as a cool grey, then takes the green, never a pale mint).
 */
export interface GlazePath {
  readonly chromaPower: number;
  readonly hueLead: number;
}

/*
 * Per verdict. Round 13 to 18 tuned a lightness ease and a chroma exponent per verdict (the proceed's
 * value leading in round 14, its chroma leading in round 16; the stop and the ask chroma-led).
 */
/*
 * Round 19, lead decision: one rule for stop, proceed and ask (glaze.ts `glazeAt`): the lightness runs
 * linearly over the run and the chroma leads it on `1 - (1 - t)^chromaPower`, so the first strip frame
 * inside each change (about a third of its run) holds at least `GLAZE_LEAD.atThird` of the fired chroma
 * at a lightness between rest and fired (r18 strips: "pale peach", "pale washed mint"). The stop keeps
 * its lean toward amber at the light end, inside sRGB.
 */
/* Round 20 led the chroma on a cubic through knots; round 21, lead decision: round 19's chroma-led ramp again (r20 strips: "pale apricot", "washed mint" on the first frames inside the change). */
export const GLAZE_LEAD = { chromaPower: 7, atThird: 0.85 } as const;

export const GLAZE_CHANGE: Readonly<Record<FireHue, GlazePath>> = {
  proceed: { chromaPower: GLAZE_LEAD.chromaPower, hueLead: 0 },
  stop: { chromaPower: GLAZE_LEAD.chromaPower, hueLead: 0.3 },
  ask: { chromaPower: GLAZE_LEAD.chromaPower, hueLead: 0 },
};

/** The path of a glaze change that names no verdict. */
export const GLAZE_PATH: GlazePath = { chromaPower: GLAZE_LEAD.chromaPower, hueLead: 0 };

/**
 * Round 4, the porcelain modelled as a body and not a plastic shell: the shade where a jamb
 * stands on the plinth (strength, height in world units, faces that stand up only), and the
 * shade in the corner of the stepped reveal, where the inner order meets the outer order's
 * wall, both of which cut the room light the glaze sees as well as its albedo; and the
 * cushion of the outer order's face.
 */
export const MODEL = {
  contact: 0.32,
  contactHeight: 0.16,
  reveal: 0.38,
  /** How far the cushion of the outer order rolls its normal at the edges, as the length of the tilt added to a unit normal. */
  cushion: 0.55,
  /**
   * Round 8: the share of the albedo a side return loses when it faces straight away from the
   * soft key (fire.ts `uKeyAway`). The key does not turn with the door, so on a turned dial the
   * return toward the viewer read as bright as the front (r07 S14), and on the standard view the
   * right return read as a cut-out edge (r07 S02).
   */
  keyAway: 0.4,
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
  /**
   * Round 10, lead decision: on a stop the bars are a touch deeper than on a proceed, so the
   * crossbar parts from the frame behind it by value (r09 S05: "crossbar and frame share one
   * flat orange"). The proceed keeps 0.6 (S13 won round 9).
   */
  stopBolts: 0.46,
  token: 1.5,
  askToken: 0.68,
  /**
   * The star inlays carry the hue a step lighter than the frame, so on a stop they stay a
   * light mark on the slate even beside the bolts, and the stop silhouette keeps them (G18).
   */
  /*
   * Round 18, lead decision: the stars of a fired door a step darker than the frame and lower in
   * chroma, 0.62 of the hue at 0.7 of its chroma, from 1.4 at full (r17 S05: "keep the bars orange,
   * stars a step darker"; S13: "the inlays are high-chroma and noisy"), so the frame and the bars carry
   * the verdict and the stars stay a quiet mark on the slate.
   */
  /*
   * Round 19, lead decision: 1.5 of the hue (the most tone no channel clips at) at 0.9 of its chroma (r18 S08 lost to r17:
   * "the darker star inlays make the large fired door murky"). Lighter than round 18, so the pattern
   * reads on every fired door with at least round 17's contrast to the slate (measured in S08 and S13),
   * and lower in chroma than the frame and the bars, so it stays a step quieter than they are.
   */
  /*
   * Round 20, lead decision: between the two, 0.75 (r19 S05: "the stars are the same hue and nearly the same value
   * as the bars, so the bar no longer reads in front"). At 0.95 the S08 star to leaf contrast met the lead's 3.0
   * but the stars stood level with the stop bars (0.46) on S05; at 0.75 they sit a step under the bars there and
   * still read on every fired door, at about 2.7 on S08, from 2.1 (round 18) and 4.2 (round 19).
   */
  stars: 0.75,
  starsChroma: 0.9,
} as const;

/**
 * Variation inside the glaze, so a flat face is never one value. All of it multiplies the
 * albedo, fired or not, so the hue keeps its hue.
 */
export const GLAZE = {
  /**
   * Share of the room light a shut leaf receives: it is ambient occlusion on the environment
   * alone, so the Sun still models the leaf and its shadow still reads. A leaf swung open
   * stands out in the doorway light and gets all of it back, between these angles. Round 3:
   * 0.55, up from 0.32, so the glossy slate shows what it mirrors; the held doorway still sits
   * at a third of the proceed doorway (G17).
   */
  leafOcclusion: { shut: 0.55, open: 1, fromDeg: 40, toDeg: 70 },
  /**
   * Inlays and the deep ends of cuts are told by their vertex tint: matte from a tint of
   * `from` down, fully matte at `full` and below, and they lose this share of the room light.
   * The walls of a recess (tint above 0.8) stay glaze.
   */
  cut: { from: 0.5, full: 0.15, roomLight: 0.9 },
  /**
   * The door is darker at its foot than at its crown, where the key reaches it first, and
   * darker on the right, away from the key: `across` is the share either side of the centre
   * line at the outer edge of the frame. Door space, world units.
   */
  ramp: { foot: 0.8, crown: 1.06, height: 3.2, across: 0.1 },
  /** Albedo mottling from the grain field, either way at its strongest. Round 3: halved, it read as blotches on porcelain. */
  mottle: 0.05,
  /**
   * Round 9, the fired frame's own fall of value (fire.ts `uFiredShade`). A fired door was one
   * flat saturated colour from crown to base (r08 S05, S07, S13). The crown keeps the hue exactly;
   * the foot falls to `foot` of it, the outer edges lose `edges` and the side returns `returns`.
   * `saturate`: the weaker channels fall this much faster, so the deep orange is a deeper orange
   * and not a brown, the deep green a deeper green and not a grey.
   */
  /*
   * Round 12, lead decision: foot 0.56, edges 0.3 and returns 0.48, from 0.68, 0.2 and 0.38. At
   * full strength over the whole arch the fired frame read as one saturated mass (r11 S13, S05):
   * the sides and the foot now stand a value under the lit crown, so its top face reads.
   */
  /* Round 16: edges 0.4, from 0.3, so the sides fall away under the lit crown (r15 S05: "darker sides"). */
  /* Round 18, lead decision: the shaded sides deeper, edges 0.52 and returns 0.62 from 0.4 and 0.48, foot 0.5 from 0.56: the same hue at a lower value (r17 S05, S07: "burnt sienna sides"). */
  fired: { foot: 0.5, edges: 0.52, returns: 0.62, saturate: 0.6 },
  /**
   * Round 17, lead decision: a proceed's side returns a step deeper, 0.62 from 0.48, so its frame reads
   * as a glazed body with a lit face and shaded sides (r16 S13: "toy plastic"). The stop keeps `fired`.
   */
  /* Round 18: edges 0.5 and returns 0.7, foot 0.5, for the same reason (r17 S13: "add a darker shaded side so it reads as a lit solid"). */
  /* Round 22, lead decision: returns 0.82, from 0.7, a step under the lit front, whose hue stays #009E73 (r21 S13: "the side faces are nearly as bright as the front"). */
  /* Round 22: `returnSheen`, the share of its mirrored light a return loses on a proceed (fire.ts `uReturnSheen`). */
  firedProceed: { foot: 0.5, edges: 0.5, returns: 0.82, saturate: 0.6, returnSheen: 0.6 },
  /**
   * The sealed glaze under its dimmed rig: a gentler fall, so its foot does not sink into a
   * brown, and the weaker channels held further down, so the set colour stays the stop's orange
   * made calm and darker (r08 S07: "muddy").
   */
  /* Round 16: edges 0.18, from 0.1, for the same reason (r15 S07). */
  firedSealed: { foot: 0.88, edges: 0.18, returns: 0.22, saturate: 1.2 },
  /**
   * Round 10, lead decision: the parts of a fired stop frame told apart by value, the lit hue
   * kept at #D55E00 (fire.ts `uFiredParts`). `inner`: the share the inner order of the stepped
   * reveal loses, so the arch orders read as two. `bevel`: how much the rounded edge of the frame
   * that turns toward the key is lifted, a highlight in the glaze itself; channels stop at 1, so
   * it is the same orange, lighter. A proceed keeps none of it (S13 won round 9); a sealed door
   * keeps a little, the same door at rest.
   */
  /*
   * Round 16, lead decision: `key`, the lift of the crown's upper-left shoulder where the soft key
   * falls on it (fire.ts `crownKey`), and `away`, the share the side away from it loses toward the
   * right edge, so the fired crown reads lit from one side and not as an evenly lit moulded toy (r15
   * S05, S07: "the top of the arch is uniformly lit, no clear key highlight; darker sides").
   */
  stopParts: { inner: 0.24, bevel: 0.62, key: 0.95, away: 0.22 },
  /**
   * Round 17, lead decision: a proceed's frame told apart by value too, its lit face kept at #009E73
   * (r16 S13: "toy plastic"). The inner order of the reveal and the side away from the key fall a
   * shade deeper; no lift of the crown or the edge, so the lit face keeps its exact hue and value.
   */
  /* Round 22, lead decision: inner 0.4, from 0.2, the reveal's inner order a step under the lit front with the returns (r21 S13). */
  proceedParts: { inner: 0.4, bevel: 0, key: 0, away: 0.16 },
  /** Round 12: a quieter edge, bevel 0.06 from 0.18, so the set glaze is matte-satin and the first stop keeps the lit edge. */
  sealedParts: { inner: 0.16, bevel: 0.06, key: 0.7, away: 0.16 },
} as const;

/**
 * Round 10, lead decision: the sealed glaze at rest, the same verdict calmer. Its chroma, in
 * Oklab with lightness and hue kept (glaze.ts `withChroma`): lower than the first stop, never
 * so low that the dark orange turns brown. `tintFrom`: the chroma its 150 ms tint starts from, as
 * a share of that, so the first frame is already the set orange and not a grey (r09 strip sealed).
 * Round 11: 0.85, from 0.55. At 0.55 the first frame was still a dull brown that read as a brief
 * unlit flash (r10 strip sealed); the door now arrives at nearly its set orange and settles.
 */
/*
 * Round 12, lead decision: chroma 0.76, from 0.84, and the bolts and the star inlays quieter. The
 * critics still told the set door from the first stop by a shade only (r11 S07). It is the same
 * orange (the hue held in Oklab, never a brown), clearly less of it, darker under its dimmed rig
 * and matte-satin (FINISH.sealed). `stars`: the share of their tone the inlays keep, so they stand
 * off the slate by less; `bolts`: the share of the door's chroma the bars keep.
 *
 * Round 14, lead decision: chroma 0.88, from 0.76, and `turn` -0.1 radians. The sealed orange read
 * browner than the stop's end pose (r13 S07, strip sealed). Measured in the r13 stills, its Oklab
 * hue stood about 6 degrees toward yellow of the stop's (crown 51 against 45, foot 47 against 40):
 * its gentler fall of value (`GLAZE.firedSealed`) does not redden the deep parts as the stop's does,
 * and its chroma was a quarter down at a lower value. It is now turned back onto the stop's hue
 * and keeps more of its chroma; the dimmed rig keeps it the darker, calmer one (G18).
 */
/*
 * Round 16, lead decision: `tintFrom` is gone. The sealed repeat no longer tints up over its 150 ms:
 * the glaze stands at its set chroma from the first frame, so the end frame is the start frame
 * (dissolve.ts) and the sheen is the one change. Round 17: the pulse (`PULSE`).
 */
export const SEALED_GLAZE = { chroma: 0.88, turn: -0.1, stars: 0.74, bolts: 0.85 } as const;

/**
 * Round 14, lead decision: the acknowledgement of a sealed repeat (S07). Critics could not see
 * anything answer the repeated tap (r13 strip sealed). One soft sheen of light crosses the bars
 * once, left to right, during the 150 ms tint: a light on the glaze and not a moving part, so the
 * no-travel, no-vibration rule holds. `strength`: its peak, added to the bars' light in their own
 * hue made bright (fire.ts `uSheen`); `halfWidth`: the half width of the band, in view-space world
 * units; `from` and `to`: where its middle starts and ends across the view (the bars span about
 * -0.82 to 0.82); `slant`: how far it leans, in x per unit of height. Its strength rises and falls
 * over the run (dissolve.ts `sheenAt`), so it never starts or stops on the bars.
 */
/*
 * Round 16, lead decision: restored over the round 15 in-place pulse (r15 strip sealed lost to the
 * round 14 sheen), with a higher peak, 0.7 from 0.42 (r14 strip sealed: "nearly invisible at phone
 * size, lift the peak a little").
 */
/*
 * Round 17, lead decision: the round 15 in-place pulse again (r16 strip sealed lost to it by 0.4).
 * Both bars brighten together and come back, nothing travels: the band is `spread` wide, so it lies
 * evenly over the whole view, and `centre` and `slant` are 0. Its peak is the round 16 sheen's, 0.7
 * from round 15's 0.5, and it rises and falls on an eased pulse (dissolve.ts `pulseAt`).
 */
/*
 * Round 18, lead decision: brighter and shorter, 0.95 from 0.7 (1.1 read as a pale coral), with a one-frame hold at its peak, all
 * inside the 150 ms (dissolve.ts `pulseAt`; r17 strip sealed: "very faint", "holds for several frames").
 */
/*
 * Round 19, lead decision: the peak stays in the stop hue (r18 strip sealed: "the peak reads coral"). Light
 * added over the glaze went past the tone curve's shoulder and paled toward a pink. The bars' albedo now
 * rises by `lift` in Oklab lightness at the peak, its hue the stop's own and its chroma never lower than at
 * rest (glaze.ts `withLightness`), under the sealed door's own dimmed light: a brighter stop orange, nothing else.
 */
/* Round 20 took the bars toward the brightest stop orange under more light; round 21, lead decision: round 19's quieter pulse again (r20 strip sealed lost to it). */
/* Round 23 swept a sheen band across the bars instead; round 25, lead decision: this pulse again (r24 strip sealed lost to round 22). */
export const PULSE = { lift: 0.25 } as const;

/**
 * Round 12, lead decision: the contact shade of the offered token (fire.ts `uTokenShade`) on the
 * frame head and the shut leaves behind it (r11 S06: "the blue lens sits on the leaves with no
 * contact shadow, so it floats"). An occlusion ring about a point `drop` under the token's landed
 * centre and `aside` right of it, full out to `core` of its `radius` (fire.ts `uTokenCore`) and
 * falling to nothing at `radius`, at `strength` of the albedo and the room light, so the inner order
 * round its rim and the leaves under it darken where it stands close. It comes in over the last
 * `landing` of the arm's swing, as the token lands.
 */
/*
 * Round 16, lead decision: a tight contact, strength 0.85 and radius 0.34, from 0.6 and 0.4, and
 * `aside` 0.03 to the right, from -0.02, away from the soft key (r15 S06: "the blue eye sits with no
 * cast shadow onto the white frame, a sticker"). The shade is darker just past the token's rim and
 * gone within about 0.09 of it, so it reads as the token sitting on the frame, not as a haze.
 */
/*
 * Round 18, lead decision: tighter and darker still, strength 0.92 and radius 0.3, from 0.85 and 0.34,
 * falling from full at `core` of its radius (fire.ts), so the landed token sits in a defined dark seat
 * on the frame (r17 S06: "it looks stuck rather than seated").
 */
/*
 * Round 20, lead decision: the shade follows the token down its arm past its stop and softens there by up to
 * `overshoot.soften`, reached at `overshoot.arm` past the stop (the landing overshoot peaks near 1.066), so the
 * overshoot frame shows no dark blob above the token (r19 strip food-ask).
 */
/*
 * Cook round 53 (split test variant A, from round 52): the shadow the soft key on the upper left would throw: strength
 * 0.95, from 0.92, its centre `drop` 0.075 under and `aside` 0.06 right of the token, from 0.03 and 0.03, wider
 * (`radius` 0.37, from 0.3) and soft from `core` 0.58 out, from 0.8, full only under the token itself (r51 S06: "a flat
 * sticker over the geometry, with no shadow"). Black only: it takes albedo and room light away, and `direct` of the
 * key's direct light (fire.ts `uTokenDirect`), and adds none.
 */
/*
 * Cook round 57: on the 0.45 arm (dims `ARM_REACH`) the token hangs about 0.4 in front of the shut leaves, not on the
 * frame, so its shade is the soft shadow the key on the upper left (`AREA_LIGHTS.key`) throws back onto them: `drop`
 * 0.2 under and `aside` 0.2 right of the token, from 0.075 and 0.06, wider (`radius` 0.42, from 0.37) and soft from
 * `core` 0.3 out, from 0.58, so it falls across the top stars, the meeting rails and the reveal on the right.
 */
export const TOKEN_OFFERED_SHADE = { strength: 0.95, radius: 0.42, core: 0.3, drop: 0.2, aside: 0.2, direct: 0.85, landing: 0.22, overshoot: { arm: 0.06, soften: 0.45 } } as const;

/*
 * Cook round 53, variant A (from round 52): the offered token's fillets catch the soft key like every porcelain edge (fire.ts
 * `uEdgeKey`): `catch` the neutral light a fillet turned to the key gains, `away` the share one turned from it loses.
 * Its face, and so its blue in hue and value (G17, G18), is untouched. It comes in over the arm's first `lift` of
 * swing, as the token leaves its seat, so a seated token keeps round 51's pixels.
 */
export const TOKEN_BEVEL = { catch: 0.1, away: 0.3, lift: 0.13 } as const;

/**
 * Round 26, lead decision: the shade the proud token (dims `TOKEN_PROUD`) lays on the crown round its rim, the same ring
 * as the offered token's (`TOKEN_OFFERED_SHADE`) but lighter and tighter, `drop` under its seat and `aside` away from the
 * soft key, full out to round 18's `core`, so the token reads as standing off the face. It comes in with the token's stand.
 */
export const TOKEN_PROUD_SHADE = { strength: 0.68, radius: 0.31, core: 0.8, drop: 0.035, aside: 0.03 } as const;

/**
 * How the sealed pin (dims `SEAL_PIN`) is lit. Round 26, lead decision: its contact shade on the two bars round it, the
 * same ring on the bars' glaze (fire.ts `uTokenShade`), a little under the pin; the bars' hue is untouched elsewhere.
 * Round 33, lead decision: a narrow dark collar under the head, not a smudge across the bar gap and faces, full right
 * to the head's rim and gone a tenth past it; the pin is a step darker to keep G18 (`PALETTE.pin`).
 * Cook round 66: the pin is a boss. `shade`: its collar on the bars, the same shade round the larger rim. Centred `drop`
 * under the pin and squashed 1.15 in y (fire.ts `tokenShade`), it shows past the rim as a crescent and not a ring: at
 * the rim's edge it is full below level, 0.92 level with the centre and gone from about 28 degrees up, and level with
 * the centre it is gone a tenth past the rim. `catch` and `away`: the rim catches the key where it turns to it and
 * falls a step where it turns away (fire.ts `uEdgeKey`, as the leaves' bevels do since round 37), in light and not in
 * value, so it reads as lit metal. `pulse`: at the peak of the bars' pulse the rim catches `1 + pulse` times its own
 * catch, rising and falling on the pulse's own curve (dissolve.ts `pulseAt`), so the seal catches the glint with the
 * bars (r104 strip-sealed: "the knob takes no part in the pulse"); nothing moves, and the first and last frames are
 * the settled still.
 */
export const SEAL_PIN_LOOK = { shade: { strength: 0.95, radius: 0.155, core: 0.9, drop: 0.016 }, catch: 0.3, away: 0.3, pulse: 3 } as const;

/**
 * Shade painted into the door shader. On Mid and Low it stands in for the shadow map: the
 * jamb's shadow down the hinge edge of the leaf the Sun reaches last, and the arch head's
 * shadow under the point.
 */
export const SHADE = {
  /** How much of the albedo the baked shadow takes. A real shadow removes the Sun and keeps the environment. */
  strength: 0.42,
  jambWidth: 0.14,
  headDepth: 0.275,
  /** The shade is full up to this share of its width, then fades out. */
  core: 0.6,
} as const;

/*
 * Cook round 58 (stop): the bars read as painted on (r66 and r67 S05, all three critics: "sits
 * flush on the doors with weak cast shadow"). Each bar now throws its own outline, turned with the bar about its hinge,
 * moved down and right away from the soft key on the upper left by how far it stands off the surface: `frame` where it
 * lies over the jambs (its back is on the frame face, its front 0.16 out) and `leaf` on the leaves 0.22 further back,
 * each soft over `soft` either side of its edge and taking `strength` of the albedo and the room light (fire.ts
 * `boltCastOf`). It grows from nothing as a bar leaves its jamb (`ramp`, degrees of drop) and goes as it lifts, so it
 * never appears in one frame. The casts replace the round 20 level band under the bars, which floated above the bars
 * where they dip past level. The row of stars under the cast kept its light below the cast's
 * edge, so the edge read as a shadow, not a gradient, until cook round 64 (below) laid that whole row in the cast.
 * `form`: a dropped bar's own relief in value only, read off its view normal: the bevel that turns up toward the key
 * takes `lift` more of its fired glaze (each channel held at 1), the one that turns down loses `under`, between view
 * slopes `from` and `to`. No light, program, draw or triangle is added.
 * Cook round 59 (stop): the frame cast was shifted aside 0.09, so past each bar's outer end it fell on the jamb as a hard
 * dark block (r71 S05, S07, S08, all three critics: "spills past the right end onto the jamb"). It now falls straight
 * down (`frame.aside` 0) and ends where the bar ends, its corners rounded as the bar's, feathered over `2 * soft`
 * inside that end (fire.ts `boltFrameCastOf`), the same at the left and the right end. The leaf cast is as judged.
 * Cook round 60 (stop): `aside` and `drop` are no longer a fixed right and down. They are the shift under a bar seated
 * level at 90 degrees, along the bar and across it, and turn with the bar as it swings (fire.ts `boltCastAt`), so
 * mid-swing each cast keeps the place under its bar it has once settled and grows out from under it with the drop
 * (fire.ts `boltCastGrownOf`). Seated, it is the round 59 picture.
 * Cook round 64 (stop): round 60's leaf cast ended soft (0.045 either side) at door height 0.77,
 * across the first row of stars under the bars (0.71 to 0.93): each star there was near black at its top and centre and
 * lit at its lower tips, "half-faded duplicates" and "dark smudges" (r100 S05, S07, S08). The row's top tips stand only
 * 4 to 7 CSS px under the bars (S05, S07, S08), too little for a cast to end above them, so the leaf cast now carries
 * evenly over the whole row: with `leaf.drop` 0.32 and the band's half height (`BAR_CAST_BAND.half`) its top edge stays
 * where round 60's was, 0.155 under the bar's middle, and its lower edge falls at 0.67, in the gap between the row's
 * lower tips (0.71) and the next row's top tips (0.63), crisp over `leaf.soft` 0.015. The frame cast is as judged.
 */
export const STOP_CAST_SHADE = {
  frame: { aside: 0, drop: 0.13, soft: 0.045, strength: 0.85 },
  leaf: { aside: 0.18, drop: 0.32, soft: 0.015, strength: 0.92 },
  ramp: { fromDeg: 3, toDeg: 75 },
  form: { lift: 0.6, under: 0.75, from: 0.2, to: 0.7 },
} as const;

/**
 * Cook round 64 (stop): the band each bar's cast lays on the leaves (fire.ts `boltBandOf`). `half`: half its
 * height across the bar, where round 60's cast took the bar's own (dims `BOLT.width / 2`, 0.115). `inlay`: the share of
 * the cast a light inlay takes, so the stars of the row keep about half their L* under it (S05 17.5, the next row 33)
 * while the slate round them stays black. A part counts as a light inlay as the strongest channel of its albedo (linear)
 * rises from `light.from` to `light.to`: the slate is at most 0.05 there, a fired star at least 0.22. Under the band
 * the leaves and stars also lose the direct light, and read the lower lift (`LEAF_RELIEF.lower`) no higher than the
 * band's lower edge, so the Sun's own shadow of the bars and the lift's ramp draw no edge across a star of the first
 * row. No light,
 * program, draw or triangle is added; the hue is untouched.
 */
export const BAR_CAST_BAND = { half: 0.165, inlay: 0.45, light: { from: 0.08, to: 0.16 } } as const;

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
  field: 0.94,
  /** The face of the inner order, set back in the reveal. */
  reveal: 0.9,
  /** The walls of the reveal and of the doorway: side faces read darker than the face they step back from. */
  revealWall: 0.84,
} as const;

/**
 * Round 37, lead decision: the leaves read as carved panels and the stars as inset (r36 S01: "door leaves are
 * near-black with flat star inlays that read as stickers"; S05, S07: "the lower door panel stars sit in near-black
 * and almost disappear"). All of it is value only, through the fire program's own uniforms (fire.ts `uEdgeKey`,
 * `uLowerLift`): no hue moves, no program, call or triangle is added.
 *
 * `leaf`: every bevel of a leaf that turns toward the soft key on the upper left, the rounded outer edge of its
 * border rail and the bevel down into the star field, gains `catch` of neutral light; one turned away loses
 * `away` of its light, so the field reads sunk under a lit upper edge. The flat top of the border rail rolls over
 * toward its edges by `roll` and gains `rollCatch` where it turns toward the key, so the rail reads as a rounded
 * moulding with a soft lit band, never a hairline. `star`: the chamfer of each inlay that
 * turns toward the key gains `catch`, a slight specular on the key side; its fired front is left as it is.
 *
 * `lower`: the lower field of a leaf takes `leaf` more light below door height `full`, none above `none`, so the
 * row under the bars keeps the bolt shade (G18 band), and `firedLeaf` more on a fired door. The stars there take
 * `star` more, and `firedStar` more once fired. The fired shares come in with the glaze change, so an orange or
 * green inlay keeps its step off a lighter slate; an unfired porcelain star already stands at about 5:1 on the shut
 * slate and takes a little, as much as keeps that step, so the held doorway (G17) moves little. A sealed door takes
 * `sealed` of each. Cook round 64: under the bars' band on a stop a leaf or a star no longer keeps the bolt shade this
 * way. It reads the lift at the band's lower edge, 0.67 (fire.ts `boltLiftY`), about 0.9 of the full lift, and the
 * band's own cast and the direct light it takes hold the G18 band.
 */
export const LEAF_RELIEF = {
  leaf: { catch: 0.12, away: 0.35, roll: 0.6, rollCatch: 0.16 },
  star: { catch: 0.08, away: 0.15, roll: 0, rollCatch: 0 },
  lower: { leaf: 0.2, firedLeaf: 0.8, star: 0.05, firedStar: 0.45, full: 0.6, none: 0.95 },
  sealed: 0.9,
} as const;

export interface EnvLight {
  readonly position: Vec3;
  readonly size: readonly [width: number, height: number];
  readonly intensity: number;
  /** Color of the light, multiplied into its radiance: the key a touch warm, the fills a touch cool. */
  readonly tint: readonly [r: number, g: number, b: number];
  /**
   * A softbox is brightest in its middle and falls off toward its rim: the share of each half
   * width (x) and half height (y) that stays at full radiance before the fall begins.
   */
  readonly core: readonly [x: number, y: number];
  /** Radiance at the bottom edge as a share of the top, so a long highlight fades toward the foot. */
  readonly foot: number;
}

const WARM = [1, 0.965, 0.92] as const;
const COOL = [0.9, 0.95, 1] as const;
const WHITE = [1, 1, 1] as const;

/**
 * Section 3.3: the environment is emissive softboxes in a dark studio, rendered once through
 * `PMREMGenerator.fromScene`. Everything between them stays dark, which is what gives the
 * highlights their contrast.
 *
 * Round 3. From the 4.3 camera a flat face that looks at the viewer mirrors a small window of
 * the room: about 8 degrees either side of straight ahead and 0 to 20 degrees below it. A pillar
 * of the frame mirrors only 2 degrees of it, so anything lit in that window covers a whole face
 * as one sheen, and a fired glaze reads pastel (r02 with a front plane, and a narrow streak tried
 * in round 3, both measured: the left pillar of the proceed frame went from #027A58 to #A3C3BA).
 * So the window stays dark and the faces keep their full glaze colour; the light lives in the
 * edges and curves. The big `key` is high on the upper left: it is the soft key the diffuse
 * light comes from, and it lights the tops and the curve of the arch. It stands 42 degrees
 * left, so the offered token, tilted 20 degrees up, mirrors the dark beside it and keeps its
 * blue (at 32 degrees left it took a white sheen: #7FB1E6 for #0072B2). `wall` and `side`
 * stand low at 64 degrees either side: a leaf standing ajar mirrors them, so each slate leaf
 * carries one long soft highlight down its height. The `strip` draws a line down every
 * left-facing bevel and flank, `rim` parts the right edges from the stage and `bounce` keeps
 * the undersides out of black. The key and the wall are a touch warm, the others a touch cool.
 */
export const ENV_LIGHTS = {
  key: { position: [-4.7, 6.5, 5.24], size: [9, 8], intensity: 19, tint: WARM, core: [0.5, 0.45], foot: 0.25 },
  wall: { position: [-7.2, 0.4, 3.5], size: [2.2, 4.4], intensity: 5, tint: WARM, core: [0.3, 0.4], foot: 0.35 },
  side: { position: [7.2, 0.4, 3.5], size: [2.2, 4.4], intensity: 3.5, tint: COOL, core: [0.3, 0.4], foot: 0.35 },
  strip: { position: [-4.2, 1.8, 0.8], size: [0.5, 6], intensity: 5, tint: COOL, core: [0.3, 0.7], foot: 0.5 },
  /**
   * Round 9: a narrow, strong strip, from 5 x 2.4 at 2. From the standard view the top bevel of
   * the frame, the crown and the rims of the roundels mirror it, so each carries one crisp
   * highlight along its top edge (r08 S13: "add a crisp specular on the top bevel").
   */
  top: { position: [0.5, 8.4, 0.6], size: [5, 1.4], intensity: 6, tint: WHITE, core: [0.6, 0.3], foot: 1 },
  rim: { position: [3.4, 2.6, -4], size: [3, 3.4], intensity: 2.4, tint: COOL, core: [0.4, 0.4], foot: 0.7 },
  bounce: { position: [0, -3, 1.5], size: [6, 4], intensity: 0.35, tint: WARM, core: [0.5, 0.5], foot: 1 },
  /**
   * Round 9: the far light behind the door, low on each side. A leaf standing open at 72
   * degrees mirrors the one across the doorway from it (its face turns in toward the centre, so
   * from the standard view it reflects about 37 degrees right of straight back and 16 below),
   * and its face and stars read lit by the light coming through. Shut, ajar or held, a leaf
   * faces the viewer and mirrors the room in front, so these are seen on no other pose.
   *
   * Round 11, lead decision: 0.8, from 1.3, and a foot of 0.2, from 0.5. At 1.3 the open face
   * mirrored the light whole and read as a pale card with washed stars (r10 S13, S15, S04). The
   * face keeps a lit sheen at its head that falls toward its foot, darker than the light stars
   * on it, and the taller rail round it (dims LEAF.border) carries the edge.
   */
  throughLeft: { position: [-3.6, 0.1, -4.5], size: [2.4, 3.6], intensity: 0.8, tint: WHITE, core: [0.3, 0.3], foot: 0.2 },
  throughRight: { position: [3.6, 0.1, -4.5], size: [2.4, 3.6], intensity: 0.8, tint: WHITE, core: [0.3, 0.3], foot: 0.2 },
} as const satisfies Readonly<Record<string, EnvLight>>;

export const ENV = {
  /** Blur passed to `fromScene`, in radians. */
  sigma: 0.035,
  /** Each softbox is a grid of this many cells a side, so its falloff is smooth. */
  softboxCells: 12,
  near: 0.1,
  far: 40,
  /**
   * Radiance of the surround. Zero is the spec's "leave dark". Round 4: a faint grey, so the
   * clearcoat's Fresnel rise at grazing angles has something to mirror and every turning edge
   * of the porcelain carries a soft rim, as a glaze does in any room.
   */
  surround: 0.035,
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
  /** The state table's values, which the contract's sample poses carry too. The env key is far stronger, so it leads. */
  intensity: 1.2,
  sealedIntensity: 0.5,
  /**
   * A 2048 map keeps the penumbra of the offered token and its arm tight, where 1024 smeared
   * a soft ring across the shut leaves. The shadow takes this share of the Sun, so a shadow on
   * the glaze stays a shade and not a hole. Round 3: the bounds take in the floor the door's
   * shadow falls on, behind and to the left of the plinth, so the shadow is never cut.
   */
  shadow: { mapSize: 2048, intensity: 0.85, left: -3.4, right: 3.4, bottom: -1.6, top: 4.6, near: 1, far: 18, bias: -0.0004, normalBias: 0.02 },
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
 *
 * Round 3, under the studio environment: rest at 1 renders a face turned to the viewer at
 * about its albedo. The stop at 0.62 renders vermilion at about 85% of #D55E00 and keeps its
 * stage at 0.54 of the dimmest other verdict (G17 asks 0.6); 0.42 had made it a muddy brown.
 * The proceed at 1.35 renders green at about 94% of #009E73. The sealed repeat at 0.28 keeps
 * its door at 0.47 of the first stop (G18 asks 0.55) and its washer at 3.4:1. Round 7: 0.33,
 * so the sealed door comes up to about 0.52 of the first stop: still under G18's 0.55, nearer
 * the stop's orange and less of a brown (r06 S07, measured in the stills).
 */
export const ENV_RESPONSE: readonly (readonly [level: number, intensity: number])[] = [
  [0, 0],
  /* Round 15: 0.46, from 0.33, the fill of the sealed door, so its lower half and bars are not a muddy brown-black (r14 S07). */
  [0.4, 0.46],
  [0.75, 0.62],
  [1, 1],
  [1.15, 1.35],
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

/**
 * Round 7: light through the doorway while the qibla is being found (S14). Nothing on the
 * screen said which way the door faced, and the dial read as unfinished. Now the doorway is lit
 * and its light lies on the plinth and the floor in front as a path (dims `FLOOR_SPILL`) that
 * turns with the door. It is strongest when the door faces the viewer, within the aligned band
 * of section 6.3, and falls to `turned` by `goneByDeg`, so a door turned away shows a dim path
 * slanting off and a door that faces you shows a bright one coming straight at you. No colour,
 * no number. Before the first reading there is no direction, and no light.
 */
export const DIAL_LIGHT = { aligned: 1, turned: 0.65, fullWithinDeg: 5, goneByDeg: 45 } as const;

/**
 * How nearly a reading `deltaDeg` faces the door to the viewer: 1 inside the aligned band, 0
 * from `goneByDeg` out, eased between. Null before the first reading, when there is no direction.
 */
export function dialFacingOf(deltaDeg: number | null): number | null {
  return easedBand(deltaDeg, DIAL_LIGHT.fullWithinDeg, DIAL_LIGHT.goneByDeg);
}

/** 1 within `fullDeg` of facing, 0 from `goneDeg` out, eased between; null with no reading. */
function easedBand(deltaDeg: number | null, fullDeg: number, goneDeg: number): number | null {
  if (deltaDeg === null || !Number.isFinite(deltaDeg)) return null;
  const t = Math.min(1, Math.max(0, (Math.abs(deltaDeg) - fullDeg) / (goneDeg - fullDeg)));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Cook round 50: how far the leaves stand open on the dial, 0 shut to 1 at `LEAF_DEG.dialFacing`. Open within the
 * aligned band and shut from `shutByDeg` out. Turned 25 degrees or more, the near leaf of a door ajar at 30 stood nearly
 * edge on beside the stowed bar (0.16 proud of the jamb) and read as clipping past the frame (r49 S14), and past about
 * 60 degrees it stood outside the frame's silhouette; shut, it stands flat in the doorway. By 15 degrees off the door
 * shows the near leaf's face at 46 degrees or less. The dial's light keeps its values: it is also the "there is a
 * reading" signal of the ring and the qibla roundel (assembly.ts).
 */
export const DIAL_LEAVES = { openWithinDeg: DIAL_LIGHT.fullWithinDeg, shutByDeg: 25 } as const;

export function dialLeavesOf(deltaDeg: number | null): number | null {
  return easedBand(deltaDeg, DIAL_LEAVES.openWithinDeg, DIAL_LEAVES.shutByDeg);
}

/**
 * Round 9: the qibla roundel on the plinth (the wedge) takes this share of the light as the
 * door comes to face the qibla: dimmer than its two neighbours while the door is turned away,
 * brighter once it faces you. Value only, no colour, no mark: "this way" is shown on the object
 * itself. Only on the dial, and only once there is a reading.
 */
export const QIBLA_CUE = { turned: 0.5, aligned: 1.7 } as const;

/**
 * Round 12: the light the roundels keep from the dial view. Seen from above their glyphs foreshorten
 * into smears (r11 S14: "the icon discs foreshorten into unreadable smears"), so there they step
 * back to this share and leave the ring and the door to lead. The qibla cue rides on top of it.
 */
export const DIAL_ROUNDELS = { light: 0.6 } as const;

/**
 * Round 18, lead decision: the ground of the dial view (S14, S14b). The pool of floor round the plinth
 * read from above as a soft blue-grey halo round the ring, a glowing aura (r17 S14, S14b). On the dial
 * view the floor takes `ground` of its colour, a darker ground, and the ring carries a tight dark
 * contact shadow outside its lip (since cook round 53 the instrument's outer foot, dims `DIAL_INSTRUMENT.level`).
 */
export const DIAL_GROUND = { ground: 0.28 } as const;

/*
 * Round 21, lead decision: the floor of the standard view (r20, nearly every shot: "the plinth floats on a soft
 * haze, a halo in place of a contact shadow"). Lit, the floor read about L* 12 under the plinth and 17 to 20 at
 * the canvas sides, most of it the room mirrored at a grazing angle, which its colour does not touch. It is laid
 * over the Ink at `opacity`, so it lies a faint step over it (about L* 7 to 8), and `roughness` matte, so that
 * step is even across the canvas: a floor the contact shadow and the door's shadow fall on, never a light haze.
 * It comes up to whole as the camera rises to the dial view, which keeps its own darker ground (`DIAL_GROUND`).
 * Value only. The dial ring keeps its finish.
 *
 * Round 30, lead decision: a floor that is seen (r21 to r29: "a flat near-black void, no floor plane"). At 0.22 the
 * step was about L* 4 over the Ink and nobody saw it. The floor is now laid whole in `color`, a neutral grey a little
 * cool of the key's warmth so it renders without hue, about L* 12 to 15 round the plinth's foot, and its falloff (dims
 * `GROUND.plane`) takes it back to the Ink well inside the canvas. From the dial view it is the round 18 ground.
 * Round 31: its falloff from the standard view is the seen ellipse of dims `GROUND.pool`.
 */
export const FLOOR_TONE = { roughness: 0.95, color: 0x28292b } as const;

/**
 * Round 30, lead decision: the shadow the door and plinth cast on the floor, away from the key (`ENV_LIGHTS.key`, front
 * left above), so the floor is proven by a shadow on it. Baked into the floor's vertex values (geometry.stage.ts
 * `floorCastAt`), not mapped, so it is the same on every tier: the share of `samples` by `samples` points over `size` of
 * the key's area that the plinth and the door frame hide from a point of the floor, which darkens that point by
 * `strength` of its light. Neutral: it takes value only. Gone on the dial view, which keeps its own ground.
 */
export const FLOOR_CAST = { strength: 0.7, size: 0.3, samples: 4 } as const;

/**
 * Cook round 35, lead decision: the floor in front of the plinth catches the key (r34 S01, critic 1: "a soft floor
 * gradient that catches the key light"), so the contact shadow (textures.ts `CONTACT`) falls into a floor a step
 * lighter than the dark around it. From the standard view its value rises by `lift` from `from` to `to` along z, the
 * plinth's front half to its front; behind it, where the doorway sees the floor (G17), nothing changes. Value only.
 */
export const FLOOR_KEY = { lift: 0.4, from: 0.2, to: 0.6 } as const;

/**
 * Cook round 43, lead decision: the floor reads as a surface at a glance (r37 to r41, 29 notes, every critic: "the plinth
 * stands on nothing; add a faint ground plane"). From the standard view the floor beside the plinth, out past `inner`
 * (whole from `outer`, the plinth's side) and from `from` behind its centre to `to` toward its front, is lifted by `lift`
 * of its value: about L* 15 beside the plinth's foot and 18 in front of it on S01, against the Ink's 4. Never in the band
 * behind the door that only the doorway sees (dims `GROUND.throughDoorway`), so the doorway's value (G17) does not move,
 * and not from the source view (S08) or the dial view, which keep their own floors. Value only, matte; the cast shadow
 * and the contact line lie on it as before, darker than the floor round them.
 */
export const FLOOR_NEAR = { lift: 0.6, from: -0.7, to: 0.3, inner: 1, outer: 1.3 } as const;

/**
 * Round 18, lead decision: the light beyond an unfired estimate (S15) takes this share of the proceed's,
 * a step lower (r17 S15: "the corridor pulls more attention than the door frame, drop it about 20%").
 * The proceed corridor keeps its light (G17).
 */
export const ESTIMATE_BEYOND = 0.8;

/**
 * Round 15, lead decision: the roundels by value and relief alone, never by colour. When the stage
 * knows the active mode (Stage `mode`), its roundel takes `active` of the light and stands raised
 * (dims `ROUNDEL.raised`), the other two `other`. On a verdict all three step back by `verdict` of
 * their light as the glaze comes in (or the light through an unfired estimate), so the verdict leads.
 */
/*
 * Round 16, lead decision: `other` 0.9 and `verdict` 0.1, from 0.72 and 0.42. Stacked, the round 15
 * dims left an idle roundel on a fired door at about 0.4 of its light, and its glyph at about 4:1
 * against the disc (r15 S05: "the dim is too strong"). The active roundel still leads by value and
 * relief, and every glyph stays at 7:1 or more against its disc.
 */
/*
 * Round 18, lead decision: `active` 1.25 and `other` 0.45, from 1.12 and 0.9 (r17 S02, S09: "all three
 * discs look equally lit"). The active roundel reads lit and raised at a glance, the other two a clear
 * step dimmer; value and relief only, and every glyph stays well over 3:1 against its disc.
 */
/*
 * Round 47 (won 27 to 14 against round 43): `other` 0.6 from 0.45 (r46 S01, S05: "inactive buttons read as
 * disabled"). The other two stand one value step under the active one, not two; home and the active one keep theirs.
 */
export const ROUNDEL_LIGHT = { active: 1.25, other: 0.6, verdict: 0.1 } as const;

/**
 * Round 47: the bezel's crest as a lit button rim. Where its way out from the disc centre turns toward the key on
 * the upper left it reaches a neutral linear `albedo` in every channel, through `arc` (none at `arc[0]`, full at
 * `arc[1]`), so a thin lit arc runs along the top of each roundel (geometry.stage.ts `bezelRelief`).
 */
export const BEZEL_CREST = { albedo: 0.62, arc: [0.3, 0.85] } as const;

/**
 * Round 22, lead decision: the active roundel read by relief, the other two left at their light (r21 S02, S09,
 * S14: "only slightly whiter"; G18 holds their inlays at 3.4:1, so they are not dimmed further). Its lip, from
 * `from` of its radius out to its edge, takes `lip` more light, a thin lit rim in value only; its side wall,
 * standing out of the socket (dims `ROUNDEL.raised`), loses `contact` of its light, the contact line round it.
 */
export const ROUNDEL_RIM = { lip: 1.6, from: 0.88, contact: 0.92 } as const;

/** The light share of the qibla roundel for how nearly the door `facing` faces the qibla, 0 to 1. */
export function qiblaCueOf(facing: number): number {
  const f = Math.min(1, Math.max(0, facing));
  return QIBLA_CUE.turned + (QIBLA_CUE.aligned - QIBLA_CUE.turned) * f;
}

/** The dial's light through the doorway for a reading `deltaDeg` off the qibla, or null before one. */
export function dialLightOf(deltaDeg: number | null): number {
  const facing = dialFacingOf(deltaDeg);
  return facing === null ? 0 : DIAL_LIGHT.turned + (DIAL_LIGHT.aligned - DIAL_LIGHT.turned) * facing;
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
  /** High when a hidden frame with the shadow map on takes less than this, once the first one has linked the programs. */
  highFrameMs: 10,
  /** That frame is the faster of up to this many: one alone may be held up by anything else the phone is doing. */
  warmFrames: 2,
  /** The DPR steps down once if the first resolve averages more than this per frame. */
  slowFrameMs: 20,
  dprSteps: [2, 1.5, 1],
  /** Shot mode renders at the device pixel ratio up to this. */
  shotMaxDpr: 3,
} as const;
