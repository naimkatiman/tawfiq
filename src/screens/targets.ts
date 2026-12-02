/**
 * The positions section 5 of the spec leaves to the screens. Each is built from a row that
 * `src/contract/stage.ts` does state, so everything stays on one grid: the 24 px gutter, the
 * rows of frame V and frame Q, and the dock row with its one slot on each side.
 *
 * The dock row has a grammar. The right slot is where a screen is left or a step is taken
 * (Done, Walk away, Close, Back), always at the box of the Done pill. The left slot is the
 * other way on: the chip, or the pill that needs no camera.
 */
import {
  CANVAS,
  CENTRE_X,
  DOCK_LINE,
  DOOR,
  FOOD_LOOK,
  FRAME,
  HOME,
  LIMITS,
  LINE_WIDTH,
  PRAYER_START,
  PRAYER_WATCH,
  QUESTION,
  SEALED,
  SOURCE,
  TOP_BAR,
  TYPE,
  VERDICT,
  ZONES,
  boxOfDisc,
  height,
  type Box,
  type Span,
} from '../contract/stage';

const RIGHT_EDGE = FRAME.width - FRAME.gutter;
const GAP = 12;

/**
 * The type scale the screens set: section 3.2 with one departure (cook round 9). Small is
 * 14 / 20 and not 13 / 18. Small carries the draft line, the chips, the pills and the
 * captions, and at 13 px in Mist every critic read it as too small and too dim. The key phrase
 * is still the largest and brightest text on every screen.
 */
export const TYPE_SET = { ...TYPE, small: { ...TYPE.small, size: 14, line: 20 } } as const;

const rows = (top: number, style: keyof typeof TYPE_SET, lines = 1): Span => ({ top, bottom: top + lines * TYPE_SET[style].line });
const hitRow = (span: Span): Span => {
  const mid = (span.top + span.bottom) / 2;
  return { top: mid - LIMITS.minTouch / 2, bottom: mid + LIMITS.minTouch / 2 };
};

/**
 * Departure (cook round 9): the dock stands this much higher than section 5's 712 to 810, so
 * its line and its row sit nearer the plinth (it ends at 662, its ground at 700) and do not
 * float in the bottom band. The 44 px targets and the order of the row are unchanged.
 */
export const DOCK_LIFT = 20;
const lift = <T extends Span>(span: T): T => ({ ...span, top: span.top - DOCK_LIFT, bottom: span.bottom - DOCK_LIFT });

/** The dock line and the two pills of the dock row, as drawn. */
export const DOCK_LINE_AT: Span = lift(DOCK_LINE);
export const DONE: Box = lift(VERDICT.done);
export const LEAVE: Box = lift(SEALED.leave);

/**
 * Departure (cook round 9): one pill for every footer. The citation chip is drawn at the Done
 * pill's 44 px height and on its row, where section 5 drew it 36 px high, so the two share one
 * height, one edge and one baseline.
 */
export const CHIP: Box = { left: FRAME.gutter, right: FRAME.gutter + LINE_WIDTH, top: DONE.top, bottom: DONE.bottom };

/** Frame Q starts its question at this row. Every screen with one instruction starts it here too. */
const SECOND_ROW = QUESTION.question.top;

export const TOP = {
  wordmark: { ...ZONES.topBar, left: TOP_BAR.wordmarkX, right: CENTRE_X - GAP },
  close: TOP_BAR.close,
  privacy: boxOfDisc(TOP_BAR.privacy),
  /** Right aligned on the gutter, with room for either language's name. */
  toggle: { ...ZONES.topBar, left: RIGHT_EDGE - 120, right: RIGHT_EDGE },
} as const;

/**
 * The labels under the roundels, in a 44 px hit area that stops short of the roundel. Section
 * 5 sets them Small in Mist at y 672 to 690. Under the lit plinth that read as faint captions,
 * so they take one Lead row in Porcelain, the names of the three doors, from a little under
 * 672, so the group under the plinth reaches into the foot of the screen (cook round 9).
 */
const HOME_LABEL_ROW = rows(HOME.labels.top + 4, 'lead');

export const HOME_LABEL = {
  hit: hitRow(HOME_LABEL_ROW),
  width: DOOR.roundels[1].x - DOOR.roundels[0].x - GAP,
} as const;

/**
 * The way to the sources, drawn as the citation chip and the Done pill are, 44 px high, one
 * step under the labels, so the labels and the way to what they rest on read as one group
 * and not as a link left alone at the foot.
 */
const HOME_PILL_TOP = hitRow(HOME_LABEL_ROW).bottom + 4;
export const HOME_PILL: Span = { top: HOME_PILL_TOP, bottom: HOME_PILL_TOP + LIMITS.minTouch };

/** One instruction and at most one hint: the pair is centred on the middle of the line zone. */
export const SENSE = {
  instruction: rows(SECOND_ROW, 'line'),
  hint: rows(SECOND_ROW + TYPE_SET.line.line + 6, 'body'),
  /** "Type the number" is a pill, drawn at its full 44 px hit height on the centre of the link row, lifted with the dock. */
  link: lift(hitRow(FOOD_LOOK.link)),
  /**
   * The privacy words: Small type (3.2) centred on the dock line, in Mist. Round 8 set them in
   * Porcelain, where they read as a second headline (S14); the Mist of round 9 is light enough
   * (10.65:1 on Ink) that they stay readable over the camera and the dial as a caption.
   */
  note: { top: DOCK_LINE_AT.top, bottom: DOCK_LINE_AT.top + TYPE_SET.small.line },
} as const;

const DOCK_LINE_MID = (DOCK_LINE_AT.top + DOCK_LINE_AT.bottom) / 2;

/** The dock row's two slots. */
export const DOCK = {
  right: DONE,
  left: { left: FRAME.gutter, top: DONE.top, bottom: DONE.bottom },
  /** The furthest right a chip may reach before the pill of the given box. */
  chipRoom: (pill: Box): number => pill.left - GAP - FRAME.gutter,
  /**
   * A citation too long for the room beside the pill keeps its Small size and takes the whole
   * row. The pill rises, at the same x and size, onto the dock line's row, centred on it, and
   * the dock line stops short of it: `lineRoom` is the width the line keeps.
   */
  wideRoom: LINE_WIDTH,
  raised: (pill: Box): Box => ({ ...pill, top: DOCK_LINE_MID - height(pill) / 2, bottom: DOCK_LINE_MID + height(pill) / 2 }),
  lineRoom: (pill: Box): number => pill.left - GAP - FRAME.gutter,
} as const;

/**
 * Frame Q's line zone as drawn, inside the contract's 96 to 192.
 *
 * The question leads, from the zone's top. A product name above it was a small grey label over
 * a headline, the eyebrow 3.2 bans, so the name sits under the question instead, close to it,
 * where it reads as what the question is about. The draft line keeps the zone's foot, in a
 * box only as tall as its 13 px words. The question's two lines are set 26 apart instead of
 * 28, the leading a 22 px two-line heading wants anyway.
 *
 * The zone's spare height is what is left after the question, the name and the draft line.
 * With a name, a little of it binds the name to the question and the rest parts the draft
 * line from both. Without one, the draft line follows the question at the whole spare
 * height, and the arch gets the room the name would have taken.
 */
const DRAFT_SNUG = TYPE_SET.small.size;
const QUESTION_LEADING = TYPE_SET.question.size + 4;
const QUESTION_ROWS = QUESTION_LEADING * QUESTION.question.lines;
const SUBJECT_ROWS = TYPE_SET.body.line;
/** Box to box: what the zone has left over once its three rows are set. */
const DRAFT_AIR = ZONES.line.bottom - ZONES.line.top - QUESTION_ROWS - SUBJECT_ROWS - DRAFT_SNUG;
/** The name hangs this close under the question, so it is read with it and not with the draft line. */
const SUBJECT_AIR = 3;
const QUESTION_ROW: Span = { top: ZONES.line.top, bottom: ZONES.line.top + QUESTION_ROWS };

export const ASKED = {
  leading: QUESTION_LEADING,
  withSubject: {
    question: QUESTION_ROW,
    subject: { top: QUESTION_ROW.bottom + SUBJECT_AIR, bottom: QUESTION_ROW.bottom + SUBJECT_AIR + SUBJECT_ROWS },
    draft: { top: ZONES.line.bottom - DRAFT_SNUG, bottom: ZONES.line.bottom },
  },
  alone: {
    question: QUESTION_ROW,
    draft: { top: QUESTION_ROW.bottom + DRAFT_AIR, bottom: QUESTION_ROW.bottom + DRAFT_AIR + DRAFT_SNUG },
  },
} as const;

/** A socket and the label under it are one control: its box runs from the socket's top to the label's foot. */
export const answerBox = (socket: Box): Box => ({ ...socket, bottom: QUESTION.labels.bottom });

export const GATE = {
  /** S18: one sentence of Lead type, two lines at most. */
  sentence: rows(SECOND_ROW, 'lead', 2),
  /** S25: one line, set like an instruction. */
  line: rows(SECOND_ROW, 'line'),
} as const;

/** S26: the field and its button share one row in the line zone, above any keyboard. */
export const NUMBER = {
  field: { left: FRAME.gutter, right: DONE.left - 8, top: SECOND_ROW, bottom: SECOND_ROW + LIMITS.minTouch },
  submit: { left: DONE.left, right: DONE.right, top: SECOND_ROW, bottom: SECOND_ROW + LIMITS.minTouch },
  /** The second line sits where the draft line of a verdict sits. */
  error: VERDICT.draft,
} as const;

/** S09's row stands with the dock, this much nearer the plinth than section 5's y 744 (cook round 9). */
const FIRST_STACK = lift(PRAYER_START.stacks[0]);
const MIDDLE_STACK = lift(PRAYER_START.stacks[1]);
const LAST_STACK = lift(PRAYER_START.stacks[2]);
const START_RING = lift(boxOfDisc(PRAYER_START.ring));
const START_LABELS = rows(START_RING.bottom + 8, 'small');

/** S09: one label under the three stacks, one under the ring, set like the labels under the roundels. */
export const START = {
  /** Hit areas for 2, 3 and 4 rak'ahs, left to right. */
  stacks: [FIRST_STACK, MIDDLE_STACK, LAST_STACK],
  ring: START_RING,
  /**
   * Each stack and the ring sit in a seat the size of their 56 px hit area, as the answers of
   * frame Q do, so the four read as four buttons of one weight. The marks are drawn at two
   * thirds inside it: the stack of four is then 32 px square, and a 40 px ring with a 6 px
   * stroke holds the same amount of Porcelain as that stack.
   */
  seat: { scale: 2 / 3, radius: 16, ring: 40, stroke: 6 },
  film: { ...START_LABELS, left: FIRST_STACK.left, right: LAST_STACK.right },
  /** Centred on the ring, and wide enough for its words at the Small size of round 9: it may run past the gutter toward the frame's edge. */
  prayed: { ...START_LABELS, left: 2 * PRAYER_START.ring.x - (FRAME.width - 8), right: FRAME.width - 8 },
  /** S17 after a refused prayer camera: the same ring in the left slot of the dock, its label beside it. */
  aside: {
    left: FRAME.gutter,
    right: DONE.left - GAP,
    top: (DONE.top + DONE.bottom - PRAYER_START.ring.diameter) / 2,
    bottom: (DONE.top + DONE.bottom + PRAYER_START.ring.diameter) / 2,
  },
} as const;

const DOT = TOP_BAR.privacy.diameter;

/** S11: one note and the privacy dot, on black. */
export const WATCH = {
  note: rows(PRAYER_WATCH.noteY, 'body'),
  privacy: boxOfDisc({ x: CENTRE_X, y: PRAYER_WATCH.privacyY, diameter: DOT }),
  privacyOpacity: PRAYER_WATCH.privacyOpacity,
} as const;

/**
 * S08 as drawn, a departure from section 5 (cook round 9). At half size in y 184 to 402 the
 * door was a thumbnail over a wall of text, so the source view grows the stage by 1.55
 * about one point on the axis: the camera's picture is the same, drawn larger and at full
 * resolution, because the canvas itself grows and not a transform of it. The door then
 * stands in y 134 to 472, and the slab rises to just under it. The slab shows the governing
 * text and its source row; the rest of its rows wait under the fold.
 */
const SOURCE_SCALE = 1.55;
const SOURCE_DOOR_TOP = 134;
/** The height that stays put as the stage grows: where the door's box lands with its top at 120. */
const SOURCE_ORIGIN_Y = (SOURCE_DOOR_TOP - SOURCE_SCALE * SOURCE.door.top) / (1 - SOURCE_SCALE);
const grow = (value: number, origin: number): number => origin + (value - origin) * SOURCE_SCALE;
const SOURCE_DOOR: Span = { top: grow(SOURCE.door.top, SOURCE_ORIGIN_Y), bottom: grow(SOURCE.door.bottom, SOURCE_ORIGIN_Y) };

export const SOURCE_VIEW = {
  scale: SOURCE_SCALE,
  door: SOURCE_DOOR,
  /** The stage box in the source view: the canvas of section 4.3, grown about (195, origin). */
  stage: {
    left: grow(CANVAS.left, CENTRE_X),
    right: grow(CANVAS.right, CENTRE_X),
    top: grow(CANVAS.top, SOURCE_ORIGIN_Y),
    bottom: grow(CANVAS.bottom, SOURCE_ORIGIN_Y),
  },
  slabTop: Math.round(SOURCE_DOOR.bottom) + 12,
} as const;
