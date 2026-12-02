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

const rows = (top: number, style: keyof typeof TYPE, lines = 1): Span => ({ top, bottom: top + lines * TYPE[style].line });
const hitRow = (span: Span): Span => {
  const mid = (span.top + span.bottom) / 2;
  return { top: mid - LIMITS.minTouch / 2, bottom: mid + LIMITS.minTouch / 2 };
};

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
 * so they take one Body row from the same top, in Porcelain: the names of the three doors.
 */
const HOME_LABEL_ROW = rows(HOME.labels.top, 'body');

export const HOME_LABEL = {
  hit: hitRow(HOME_LABEL_ROW),
  width: DOOR.roundels[1].x - DOOR.roundels[0].x - GAP,
} as const;

/** The citation chip's height: the way to the sources is drawn as the chip every verdict carries. */
const CHIP_HEIGHT = height(VERDICT.chip);

/**
 * The way to the sources, drawn like the citation chip and set at the top of the dock, one
 * step under the labels, so the labels and the way to what they rest on read as one group
 * and not as a link left alone at the foot. Its 44 px hit row starts where the labels' ends.
 */
export const HOME_PILL: Span = {
  top: hitRow(HOME_LABEL_ROW).bottom + (LIMITS.minTouch - CHIP_HEIGHT) / 2,
  bottom: hitRow(HOME_LABEL_ROW).bottom + (LIMITS.minTouch + CHIP_HEIGHT) / 2,
};

/** One instruction and at most one hint: the pair is centred on the middle of the line zone. */
export const SENSE = {
  instruction: rows(SECOND_ROW, 'line'),
  hint: rows(SECOND_ROW + TYPE.line.line + 6, 'body'),
  /** "Type the number" is a pill, drawn at its full 44 px hit height on the centre of the link row. */
  link: hitRow(FOOD_LOOK.link),
  /**
   * The privacy words: Small type (3.2) centred on the dock line. They are the one thing the
   * dock says, so they are set in Porcelain and not Mist: Small in Mist read as a faint caption
   * over the camera and the dial (S02, S14).
   */
  note: { top: DOCK_LINE.top + 1, bottom: DOCK_LINE.top + 1 + TYPE.small.line },
} as const;

const DOCK_LINE_MID = (DOCK_LINE.top + DOCK_LINE.bottom) / 2;

/** The dock row's two slots. */
export const DOCK = {
  right: VERDICT.done,
  left: { left: FRAME.gutter, top: VERDICT.done.top, bottom: VERDICT.done.bottom },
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
const DRAFT_SNUG = TYPE.small.size;
const QUESTION_LEADING = TYPE.question.size + 4;
const QUESTION_ROWS = QUESTION_LEADING * QUESTION.question.lines;
const SUBJECT_ROWS = TYPE.body.line;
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
  field: { left: FRAME.gutter, right: VERDICT.done.left - 8, top: SECOND_ROW, bottom: SECOND_ROW + LIMITS.minTouch },
  submit: { left: VERDICT.done.left, right: VERDICT.done.right, top: SECOND_ROW, bottom: SECOND_ROW + LIMITS.minTouch },
  /** The second line sits where the draft line of a verdict sits. */
  error: VERDICT.draft,
} as const;

const [FIRST_STACK, , LAST_STACK] = PRAYER_START.stacks;
const START_RING = boxOfDisc(PRAYER_START.ring);
const START_LABELS = rows(START_RING.bottom + 8, 'small');

/** S09: one label under the three stacks, one under the ring, set like the labels under the roundels. */
export const START = {
  ring: START_RING,
  /**
   * Each stack and the ring sit in a seat the size of their 56 px hit area, as the answers of
   * frame Q do, so the four read as four buttons of one weight. The marks are drawn at two
   * thirds inside it: the stack of four is then 32 px square, and a 40 px ring with a 6 px
   * stroke holds the same amount of Porcelain as that stack.
   */
  seat: { scale: 2 / 3, radius: 16, ring: 40, stroke: 6 },
  film: { ...START_LABELS, left: FIRST_STACK.left, right: LAST_STACK.right },
  prayed: { ...START_LABELS, left: PRAYER_START.ring.x - (RIGHT_EDGE - PRAYER_START.ring.x), right: RIGHT_EDGE },
  /** S17 after a refused prayer camera: the same ring in the left slot of the dock, its label beside it. */
  aside: {
    left: FRAME.gutter,
    right: VERDICT.done.left - GAP,
    top: (VERDICT.done.top + VERDICT.done.bottom - PRAYER_START.ring.diameter) / 2,
    bottom: (VERDICT.done.top + VERDICT.done.bottom + PRAYER_START.ring.diameter) / 2,
  },
} as const;

const DOT = TOP_BAR.privacy.diameter;

/** S11: one note and the privacy dot, on black. */
export const WATCH = {
  note: rows(PRAYER_WATCH.noteY, 'body'),
  privacy: boxOfDisc({ x: CENTRE_X, y: PRAYER_WATCH.privacyY, diameter: DOT }),
  privacyOpacity: PRAYER_WATCH.privacyOpacity,
} as const;
