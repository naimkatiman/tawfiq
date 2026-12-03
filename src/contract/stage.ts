/**
 * Every pixel target of spec sections 4.3 and 5, in CSS px on the 390 x 844 reference frame.
 *
 * One module holds them so the scrim window, the labels and the 3D door cannot drift apart
 * when the camera is tuned (G16): `src/door/layout.test.ts` projects the geometry onto these
 * numbers and the DOM styles read the same numbers.
 *
 * The 3D targets are the spec's own pinhole projections and stay ESTIMATES until stills
 * confirm them. Three kinds of value are not in the spec and are marked "derived": a y that
 * follows from a stated size and a stated row, the sealed title box, and the doorway spring
 * line. Change a number here only together with the spec.
 */

export interface Span {
  readonly top: number;
  readonly bottom: number;
}

export interface Box extends Span {
  readonly left: number;
  readonly right: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Disc extends Point {
  readonly diameter: number;
}

export const width = (box: Box): number => box.right - box.left;
export const height = (span: Span): number => span.bottom - span.top;

function centred(x: number, y: number, w: number, h: number): Box {
  return { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 };
}

export const boxOfDisc = (disc: Disc): Box => centred(disc.x, disc.y, disc.diameter, disc.diameter);

/** Shared frame (section 5). The insets are the assumed ones: code uses `env(safe-area-inset-*)`. */
export const FRAME = { width: 390, height: 844, gutter: 24, safeTop: 47, safeBottom: 34 } as const;

export const CENTRE_X = FRAME.width / 2;
export const LINE_WIDTH = FRAME.width - 2 * FRAME.gutter;

export const ZONES = {
  topBar: { top: 47, bottom: 91 },
  line: { top: 96, bottom: 192 },
  stage: { top: 180, bottom: 704 },
  dock: { top: 712, bottom: 810 },
} as const satisfies Readonly<Record<string, Span>>;

/** The one WebGL canvas: the stage zone at full width, 390 x 524 (section 4.3). */
export const CANVAS: Box = { left: 0, right: FRAME.width, top: ZONES.stage.top, bottom: ZONES.stage.bottom };

/** Screen coordinates to canvas coordinates. Every 3D target below is given on the screen. */
export const toCanvas = (box: Box): Box => ({
  left: box.left - CANVAS.left,
  right: box.right - CANVAS.left,
  top: box.top - CANVAS.top,
  bottom: box.bottom - CANVAS.top,
});

/** Smallest sizes the gates accept (section 5 hit areas, G16). */
export const LIMITS = {
  minTouch: 44,
  minPlinthBand: 16,
  /** Shade on the right leaf beside the jamb in S03, on every tier. */
  minJambShade: 10,
  /** How far a projected edge may sit from its target before G16 fails. */
  tolerance: 6,
} as const;

/** Section 3.2. `weight` is the lighter and `strong` the heavier end where the spec gives a range. */
export const TYPE = {
  key: { size: 34, line: 38, weight: 800, strong: 800 },
  sealed: { size: 30, line: 36, weight: 800, strong: 800 },
  question: { size: 22, line: 28, weight: 700, strong: 700 },
  line: { size: 20, line: 26, weight: 600, strong: 600 },
  lead: { size: 17, line: 22, weight: 500, strong: 600 },
  body: { size: 15, line: 20, weight: 500, strong: 600 },
  small: { size: 13, line: 18, weight: 600, strong: 600 },
  arabic: { size: 26, line: 44, weight: 600, strong: 600 },
} as const;
export type TypeStyle = keyof typeof TYPE;

/** A run of text: its vertical extent, its style and how many lines it may take. */
export interface TextBox extends Span {
  readonly style: TypeStyle;
  readonly lines: number;
}

const text = (top: number, bottom: number, style: TypeStyle, lines = 1): TextBox => ({ top, bottom, style, lines });

/** Ink panel behind the top bar and the line zone. The stops keep it from reading as a letterbox bar. */
export const TOP_PANEL = {
  opacity: 0.8,
  solidTo: 192,
  stops: [
    { y: 208, opacity: 0.62 },
    { y: 228, opacity: 0.35 },
    { y: 252, opacity: 0.12 },
    { y: 272, opacity: 0 },
  ],
} as const;

export const DOCK_PANEL = { opacity: 0.92, fadeFrom: 660, solidFrom: 704 } as const;

export const TOP_BAR = {
  wordmarkX: FRAME.gutter,
  wordmarkSize: 20,
  wordmarkWeight: 700,
  close: { left: 12, right: 56, top: ZONES.topBar.top, bottom: ZONES.topBar.bottom },
  /** Solid dot while a camera or sensor is live, hollow ring when off. */
  privacy: { x: CENTRE_X, y: 69, diameter: 8 },
  langHitHeight: 44,
} as const;

/**
 * The door through the standard view (section 5, stage row). `doorway` is at the leaf plane.
 * `dial` is the box the door and plinth stay inside through the dial view at any yaw.
 *
 * Departure (cook round 28, lead decision): every standard-view y is `STANDARD_DROP` lower than section 5 gives it,
 * the picture moved down by a shift of the lens (src/door/dims.ts `VIEW_DROP`), scale and perspective unchanged. The
 * x values, the dial box and the dial foot do not move.
 */
export const STANDARD_DROP = 8;
const down = (y: number): number => y + STANDARD_DROP;

export const DOOR = {
  frame: { left: 68, right: 322, top: down(200), bottom: down(580) },
  doorway: { left: 116, right: 274, top: down(288), bottom: down(572) },
  /** Derived: the y where the doorway's jambs end and its arch begins, by the same projection. */
  doorwaySpring: down(400),
  /** Clear opening with the leaves at 88 degrees, of the 158 px doorway. */
  lookingOpening: 144,
  /** Gap at the centre with the leaves at 24 degrees. */
  heldGap: 14,
  /**
   * Width each fired leaf keeps inside the doorway when open. Round 9, lead decision: 31 at 72
   * degrees, from 13 at 85, so each leaf shows its face and its stars (src/door/motion.ts LEAF_DEG).
   */
  proceedBlade: 31,
  tokenSeat: { x: CENTRE_X, y: down(241), diameter: 62 },
  /** Held out on its arm. The spec gives this one as "about". */
  tokenOffered: { x: CENTRE_X, y: down(311), diameter: 62 },
  boltsDown: { left: 98, right: 292, top: down(441), bottom: down(464) },
  plinthTop: { top: down(580), bottom: down(598) },
  plinthFront: { left: 37, right: 353, top: down(598), bottom: down(662) },
  /** Food, prayer, qibla, left to right. */
  roundels: [
    { x: 92, y: down(630), diameter: 54 },
    { x: 195, y: down(630), diameter: 54 },
    { x: 298, y: down(630), diameter: 54 },
  ],
  /**
   * Cook round 28: section 5's 640 to 700 moved down with the picture, its foot held at 702, the top of frame Q's
   * sockets. The floor in front of the plinth is gone by 703 (src/door/dims.ts `GROUND.frontTo`).
   */
  ground: { top: down(640), bottom: 702 },
  /**
   * Round 6, with the dial camera of `src/door/dims.ts` (elevation 36 degrees, from the spec's
   * 50): the door and plinth fill the stage from the apex at 201 to the plinth corner, at 622
   * at yaw 0 and 682 turned 85 degrees. The spec printed x 55 to 329, y 211 to 629 for the
   * old camera. The box holds every yaw.
   */
  /*
   * Cook round 23, lead decision: the dial assembly lower and larger, so it fills the lower part of the stage (r22 S14,
   * S14b: "the empty lower fifth"). With the round 23 dial camera (elevation 22 degrees, distance 9.15) the door and
   * plinth run from the apex at 195 to the plinth corner at 607 at yaw 0 and 646 turned 85 degrees, x 55 to 335.
   */
  /* Cook round 26 moved this with a higher dial camera; round 27, lead decision: back to round 25's box and camera. */
  dial: { left: 55, right: 335, top: 195, bottom: 646 },
  /**
   * Cook round 23, derived: the lowest mark the dial draws at any reading, the end of the tick at its qibla notch on the
   * centre line (the ring's own foot, with its contact shadow, ends at the same y). Words placed under the dial hang
   * from here.
   */
  dialFoot: 694,
} as const;

/**
 * Departure (cook round 34, lead decision): home has no headline, so its whole block, from the arch top to the foot of
 * the "Draft · sources" pill, is centred between the top bar's foot (y 91) and the bottom safe area (y 810), and not
 * hung under a headline that is not there (r33 S01: "about 120 to 130 px of dead black between the header and the
 * arch"). The picture stands `HOME_LIFT` higher than the standard view's, by a pure shift of the lens (src/door/dims.ts
 * `HOME_VIEW_DROP`): the same camera, scale, perspective and light. 28 is the most the canvas allows: the crown then
 * starts at y 180.7, two device px under the canvas top at 180, which nothing may cross. On entering any check the
 * picture eases down to the standard view's place as the headline comes in, and back up on the way home.
 */
export const HOME_LIFT = 28;
/** Home's drop of the lens, as the views' drops are given: section 5's y plus this. */
export const HOME_DROP = STANDARD_DROP - HOME_LIFT;
const up = (y: number): number => y - HOME_LIFT;

/** The door, plinth and floor of S01: `DOOR`'s targets `HOME_LIFT` higher. x does not move. */
export const HOME_DOOR = {
  frame: { ...DOOR.frame, top: up(DOOR.frame.top), bottom: up(DOOR.frame.bottom) },
  tokenSeat: { ...DOOR.tokenSeat, y: up(DOOR.tokenSeat.y) },
  plinthTop: { top: up(DOOR.plinthTop.top), bottom: up(DOOR.plinthTop.bottom) },
  plinthFront: { ...DOOR.plinthFront, top: up(DOOR.plinthFront.top), bottom: up(DOOR.plinthFront.bottom) },
  roundels: DOOR.roundels.map((roundel) => ({ ...roundel, y: up(roundel.y) })) as readonly Disc[],
  /** The floor in front of the plinth, the standard ground lifted with the picture. */
  ground: { top: up(DOOR.ground.top), bottom: up(DOOR.ground.bottom) },
} as const;

/**
 * What S01 is centred in, and the foot of its block for equal air above and below: the arch top (`HOME_DOOR.frame.top`,
 * y 180; the crown starts at 180.7 on the stills) less the top bar's foot is the air above, and the pill's foot is
 * placed that far above the safe area. The crown's place is fixed by the canvas, so the pill takes up the rest.
 */
export const HOME_CENTRE = {
  above: ZONES.topBar.bottom,
  below: FRAME.height - FRAME.safeBottom,
  /** Where the foot of the pill (its 44 px hit row) lands for equal air: y 721. */
  pillBottom: FRAME.height - FRAME.safeBottom - (up(DOOR.frame.top) - ZONES.topBar.bottom),
} as const;

/** Stage backdrop when no camera image is behind the door (section 3.3). */
export const BACKDROP = {
  centre: { x: CENTRE_X, y: 420 },
  radius: 300,
  /** The radius on a fired proceed. On stop the falloff is removed. */
  proceedRadius: 420,
  grainTile: 64,
  grainOpacity: 0.04,
} as const;

/**
 * Ink over the camera image (section 4.3): `outside` the doorway and `inside` its window, as
 * opacity, and the blur of the still outside the doorway. The ask pose leaves the scrim as
 * it was, so it has no row of its own.
 */
export const SCRIM = {
  looking: { outside: 0.45, inside: 0, blurPx: 0 },
  held: { outside: 0.62, inside: 0, blurPx: 0 },
  proceed: { outside: 0.5, inside: 0, blurPx: 14 },
  stop: { outside: 0.8, inside: 0.8, blurPx: 0 },
  /** S10: the front camera sits under one even scrim, with no window. */
  framing: { outside: 0.6, inside: 0.6, blurPx: 0 },
} as const;
export type ScrimName = keyof typeof SCRIM;

export const DOCK_LINE = text(ZONES.dock.top, 732, 'body');
export const DOCK_ROW: Span = { top: DOCK_LINE.bottom, bottom: ZONES.dock.bottom };

const DOCK_ROW_MID = (DOCK_ROW.top + DOCK_ROW.bottom) / 2;
const PILL_HEIGHT = 44;
const CHIP_HEIGHT = 36;

/** Derived y: a pill of the stated size, ending on the right gutter, centred in the dock row. */
function dockPill(pillWidth: number): Box {
  return centred(FRAME.width - FRAME.gutter - pillWidth / 2, DOCK_ROW_MID, pillWidth, PILL_HEIGHT);
}

/** Frame V. */
export const VERDICT = {
  key: text(96, 134, 'key'),
  rest: text(138, 164, 'line'),
  draft: text(170, 188, 'small'),
  /** Derived y: centred in the dock row. Its width follows its text. */
  chip: { left: FRAME.gutter, top: DOCK_ROW_MID - CHIP_HEIGHT / 2, bottom: DOCK_ROW_MID + CHIP_HEIGHT / 2, hitHeight: 44 },
  done: dockPill(96),
} as const;

/** Frame Q. The ring and the disc share one footprint so neither answer draws the eye. */
export const QUESTION = {
  subject: text(96, 116, 'body'),
  question: text(118, 174, 'question', 2),
  draft: text(174, 192, 'small'),
  hollowSocket: centred(107, 746, 88, 88),
  solidSocket: centred(283, 746, 88, 88),
  ring: { diameter: 72, stroke: 10 },
  disc: { diameter: 64 },
  speak: centred(CENTRE_X, 746, 44, 44),
  labels: text(790, 810, 'body'),
} as const;

export const HOME = {
  /**
   * One label under each roundel, centred on that roundel's x. Cook round 28: moved down with the plinth. Cook round
   * 34: up with home's picture (`HOME_LIFT`), y 652 to 670.
   */
  labels: text(up(down(672)), up(down(690)), 'small'),
  /** The "Draft · sources" pill, centred on the frame. */
  pill: { top: 766, bottom: 798 },
  pillHitHeight: 44,
} as const;

export const FOOD_LOOK = {
  link: text(774, 794, 'body'),
  linkHitHeight: 44,
  /** The privacy words sit on the dock line, left aligned, for the first seconds. */
  noteX: FRAME.gutter,
} as const;

export const SEALED = {
  /** Derived: one line of the Sealed style, starting where a key phrase starts. */
  title: text(96, 132, 'sealed'),
  time: text(142, 164, 'lead'),
  leave: dockPill(140),
} as const;

export const DENIED = {
  title: text(100, 128, 'question'),
  detail: text(134, 154, 'body'),
} as const;

export const CONSENT = {
  button: { left: FRAME.gutter, right: FRAME.gutter + LINE_WIDTH, top: 748, bottom: 800 },
} as const;

const STACK_SIZE = 56;
const STACK_MID_Y = 744;
const stack = (left: number): Box => centred(left + STACK_SIZE / 2, STACK_MID_Y, STACK_SIZE, STACK_SIZE);

/**
 * S09 (filmed build). The stair stacks are drawn like the prayer roundel's glyph. The spec
 * gives the stacks an x each and the ring a centre: the x is read as a left edge, the only
 * reading that keeps the first hit area inside the gutter, and the stacks share the ring's row.
 */
export const PRAYER_START = {
  /** Hit areas for 2, 3 and 4 rak'ahs, left to right. */
  stacks: [stack(44), stack(112), stack(180)],
  barHeight: 12,
  /** From the bottom bar up. A stack of n uses the first n. */
  barWidths: [48, 36, 24, 12],
  ring: { x: 316, y: STACK_MID_Y, diameter: 56 },
} as const;

/** S11, the solid black screen. */
export const PRAYER_WATCH = { noteY: 760, privacyY: 800, privacyOpacity: 0.3 } as const;

/** S08, and S16 which uses the same layout. */
export const SOURCE = {
  door: { top: 184, bottom: 402 },
  slabTop: 412,
  slabRadius: 24,
  rowHeight: 56,
  footer: { top: 744, bottom: 800 },
} as const;
