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

/** The labels under the roundels: the text row of `HOME.labels`, in a 44 px hit area that stops short of the roundel. */
export const HOME_LABEL = {
  hit: hitRow(HOME.labels),
  width: DOOR.roundels[1].x - DOOR.roundels[0].x - GAP,
} as const;

export const HOME_PILL: Span = HOME.pill;

/** One instruction and at most one hint: the pair is centred on the middle of the line zone. */
export const SENSE = {
  instruction: rows(SECOND_ROW, 'line'),
  hint: rows(SECOND_ROW + TYPE.line.line + 6, 'body'),
  /** The privacy words: Small type on the dock line, from the gutter. */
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
 * Frame Q's line zone as drawn. The contract rows (subject 96 to 116, question 118 to 174,
 * draft 174 to 192) fill the 96 px zone edge to edge, so the draft line sat on the question
 * with less air than the question has between its own lines and read as a third line of it.
 * Inside the same zone three things buy the air: the draft line gets a box only as tall as its
 * 13 px words and sits on the zone's foot; the question moves up by the 2 px it had under the
 * subject; and its two lines are set 26 apart instead of 28, the leading a 22 px two-line
 * heading wants anyway. The space between the question and the draft line is then about one
 * and a half times the space between the question's own lines. Without a subject the question
 * starts where a key phrase starts, the draft line follows at the same distance, and the arch
 * gets the room the subject would have taken.
 */
const DRAFT_SNUG = TYPE.small.size;
const QUESTION_LEADING = TYPE.question.size + 4;
const QUESTION_ROWS = QUESTION_LEADING * QUESTION.question.lines;
/** Box to box: the question's foot to the draft line's top, the same with and without a subject. */
const DRAFT_AIR = ZONES.line.bottom - DRAFT_SNUG - (QUESTION.subject.bottom + QUESTION_ROWS);

export const ASKED = {
  leading: QUESTION_LEADING,
  subject: QUESTION.subject,
  withSubject: {
    question: { top: QUESTION.subject.bottom, bottom: QUESTION.subject.bottom + QUESTION_ROWS },
    draft: { top: ZONES.line.bottom - DRAFT_SNUG, bottom: ZONES.line.bottom },
  },
  alone: {
    question: { top: ZONES.line.top, bottom: ZONES.line.top + QUESTION_ROWS },
    draft: { top: ZONES.line.top + QUESTION_ROWS + DRAFT_AIR, bottom: ZONES.line.top + QUESTION_ROWS + DRAFT_AIR + DRAFT_SNUG },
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
