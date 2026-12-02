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
 * Departure (cook rounds 9 and 10): the dock stands this much higher than section 5's 712 to
 * 810, so its line sits 22 px under the plinth (it ends at 662) and its row follows the line,
 * one baseline on every verdict and sealed screen. 28 is as far as it goes: a dock line of two
 * rows grows upward from its foot, and its top must stay clear of the plinth at 662. The 44 px
 * targets and the order of the row are unchanged.
 */
export const DOCK_LIFT = 28;
const lift = <T extends Span>(span: T): T => ({ ...span, top: span.top - DOCK_LIFT, bottom: span.bottom - DOCK_LIFT });

/**
 * Departure (cook round 11): the way out is wider than section 5's pills (Done 96, Walk away
 * 140), so at one height with the chip it still leads the row by its size as well as its
 * edge. Each keeps its right edge on the gutter and grows to the left.
 */
export const PRIMARY_WIDTH = { done: 120, leave: 152 } as const;
const widen = (box: Box, pillWidth: number): Box => ({ ...box, left: box.right - pillWidth });

/** The dock line and the two pills of the dock row, as drawn. */
export const DOCK_LINE_AT: Span = lift(DOCK_LINE);
export const DONE: Box = widen(lift(VERDICT.done), PRIMARY_WIDTH.done);
export const LEAVE: Box = widen(lift(SEALED.leave), PRIMARY_WIDTH.leave);

/**
 * Departure (cook round 9): one pill for every footer. The citation chip is drawn at the Done
 * pill's 44 px height and on its row, where section 5 drew it 36 px high, so the two share one
 * height, one edge and one baseline.
 */
export const CHIP: Box = { left: FRAME.gutter, right: FRAME.gutter + LINE_WIDTH, top: DONE.top, bottom: DONE.bottom };

/** Frame Q starts its question at this row. Every screen with one instruction starts it here too. */
const SECOND_ROW = QUESTION.question.top;

/**
 * Departure (cook round 11): the privacy mark is a 14 px lens, an outer ring round a pupil
 * that is filled while live and empty when off, where section 5 drew an 8 px dot or ring.
 * At 8 px with no words every critic read it as a debug marker. Same centre, same meaning.
 */
export const LENS = 14;

export const TOP = {
  wordmark: { ...ZONES.topBar, left: TOP_BAR.wordmarkX, right: CENTRE_X - GAP },
  close: TOP_BAR.close,
  privacy: boxOfDisc({ ...TOP_BAR.privacy, diameter: LENS }),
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

/**
 * An instrument at work (S02, S10, S14), as drawn in cook round 11. The instruction stands
 * alone in the line zone. Everything else is the dock, stacked from just under the door so the
 * foot of the screen is not an empty third: the hint the door acts out (Body, Mist), then the
 * privacy words (Small, Mist; Round 8's Porcelain read as a second headline), then the pill
 * that needs no camera. Section 5 put the hint under the instruction, the privacy words on the
 * dock line and the link at y 774 to 794.
 *
 * The dock starts 12 px under the plinth (it ends at 662), or, on the dial (S14), just under
 * the dial's box (it ends at 682, the plinth's near corner turned 85 degrees), so the words
 * never sit under the turning plinth.
 */
const SENSE_FOOT = { flat: DOOR.plinthFront.bottom + GAP, dial: DOOR.dial.bottom + 2 } as const;
const SENSE_STEP = 4;

const senseDock = (top: number) => {
  const hint = rows(top, 'body');
  const noteAfterHint = hint.bottom + SENSE_STEP;
  const note = rows(top, 'small');
  // The pill keeps its place when the privacy words pass after their first seconds.
  const link = { top: note.bottom + 8, bottom: note.bottom + 8 + LIMITS.minTouch };
  return { hint, note, noteAfterHint: rows(noteAfterHint, 'small'), link };
};

export const SENSE = {
  instruction: rows(SECOND_ROW, 'line'),
  flat: senseDock(SENSE_FOOT.flat),
  dial: senseDock(SENSE_FOOT.dial),
} as const;

/**
 * The dock row's two slots. The way out never leaves its slot (cook round 10): a citation too
 * long for the room beside it keeps its Small size and breaks onto a second row inside the
 * same 44 px chip, so the row, and the baseline of every footer, stay where they are.
 */
export const DOCK = {
  right: DONE,
  left: { left: FRAME.gutter, top: DONE.top, bottom: DONE.bottom },
  /** The furthest right a chip may reach before the pill of the given box. */
  chipRoom: (pill: Box): number => pill.left - GAP - FRAME.gutter,
} as const;

/**
 * Frame Q's line zone as drawn, inside the contract's 96 to 192 (cook round 11).
 *
 * Two groups. The question leads, from the zone's top, on its own balanced lines, set 26 apart
 * instead of 28, the leading a 22 px two-line heading wants anyway. Under it, one quieter
 * group: the product name (S03, Body in Mist) and the draft line (Small in Mist, in a box only
 * as tall as its words) set close together, parted from the question by a clear step. The ear
 * that speaks the question sits beside the draft line, never inside the question's rag.
 */
const DRAFT_SNUG = TYPE_SET.small.size;
const QUESTION_LEADING = TYPE_SET.question.size + 4;
const QUESTION_ROWS = QUESTION_LEADING * QUESTION.question.lines;
const SUBJECT_ROWS = TYPE_SET.body.line;
/** Box to box: the step from the question to the quieter group under it. */
const GROUP_AIR = 8;
/** Inside the group: the name and the draft line read as one block. */
const GROUP_JOIN = 2;
const QUESTION_ROW: Span = { top: ZONES.line.top, bottom: ZONES.line.top + QUESTION_ROWS };
const SUBJECT_ROW: Span = { top: QUESTION_ROW.bottom + GROUP_AIR, bottom: QUESTION_ROW.bottom + GROUP_AIR + SUBJECT_ROWS };

/**
 * The ear beside the draft line: a 32 px seat 10 px after the words, in a 44 px target. A
 * twin of the same width stands before the words, so the draft line keeps the frame's axis.
 */
export const EAR = { seat: 32, gap: 10 } as const;
const EAR_ROOM = EAR.seat + EAR.gap;

export const ASKED = {
  leading: QUESTION_LEADING,
  withSubject: {
    question: QUESTION_ROW,
    /** Kept inside the twin and the ear, so a long name ends in its ellipsis before it reaches the ear's seat. */
    subject: { ...SUBJECT_ROW, left: FRAME.gutter + EAR_ROOM, right: RIGHT_EDGE - EAR_ROOM },
    draft: { top: SUBJECT_ROW.bottom + GROUP_JOIN, bottom: SUBJECT_ROW.bottom + GROUP_JOIN + DRAFT_SNUG },
  },
  alone: {
    question: QUESTION_ROW,
    draft: { top: QUESTION_ROW.bottom + GROUP_AIR + 2, bottom: QUESTION_ROW.bottom + GROUP_AIR + 2 + DRAFT_SNUG },
  },
} as const;

/**
 * Departure (cook round 11): the two answers stand this much higher than section 5's sockets
 * centred at y 746, so they sit 18 px under the plinth (it ends at 662) and read with the door
 * they answer. Sizes, targets and the 176 px between their centres are unchanged.
 */
export const ANSWER_LIFT = 22;

/** A socket and the label under it are one control: its box runs from the socket's top to the label's foot. */
export const answerBox = (socket: Box): Box => ({ ...socket, top: socket.top - ANSWER_LIFT, bottom: QUESTION.labels.bottom - ANSWER_LIFT });

export const GATE = {
  /** S18: one sentence of Lead type, two lines at most. */
  sentence: rows(SECOND_ROW, 'lead', 2),
  /** S25: one line, set like an instruction. */
  line: rows(SECOND_ROW, 'line'),
} as const;

/** S26: the field and its button share one row in the line zone, above any keyboard. */
/** S26's button is not a way out: it keeps section 5's 96 px pill, so the field keeps its width. */
const SUBMIT_LEFT = VERDICT.done.left;

export const NUMBER = {
  field: { left: FRAME.gutter, right: SUBMIT_LEFT - 8, top: SECOND_ROW, bottom: SECOND_ROW + LIMITS.minTouch },
  submit: { left: SUBMIT_LEFT, right: VERDICT.done.right, top: SECOND_ROW, bottom: SECOND_ROW + LIMITS.minTouch },
  /** The second line sits where the draft line of a verdict sits. */
  error: VERDICT.draft,
} as const;

/**
 * Departure (cook rounds 10 and 11): the three stacks are one control, a segmented seat as
 * wide as section 5's three hit areas from the first one's left edge to the last one's right
 * (192 px), cut into three equal 64 px segments that touch. Round 11 centres it on the axis,
 * 18 px under the plinth (it ends at 662), as the answers of frame Q stand.
 */
const STAIRS_WIDTH = PRAYER_START.stacks[2].right - PRAYER_START.stacks[0].left;
const STAIRS_HEIGHT = PRAYER_START.stacks[0].bottom - PRAYER_START.stacks[0].top;
const STAIRS_TOP = QUESTION.hollowSocket.top - ANSWER_LIFT;
const STAIRS: Box = { left: CENTRE_X - STAIRS_WIDTH / 2, right: CENTRE_X + STAIRS_WIDTH / 2, top: STAIRS_TOP, bottom: STAIRS_TOP + STAIRS_HEIGHT };
/** "Already prayed": a ring in a 44 px seat and its words, one control centred one step under the stairs. */
const PRAYED_TOP = STAIRS.bottom + GAP;

/**
 * S09 as drawn (cook round 11). "Film this prayer" is the screen's title, set in the line zone
 * as every instruction is, and it names the seat of stairs under the door. The other way on,
 * "Already prayed", is quieter and stands under the stairs: the ring of section 5 (56 px at
 * (316, 744)) in a 44 px seat with its words beside it, the same ring and words S17 offers.
 */
export const START = {
  title: SENSE.instruction,
  stairs: STAIRS,
  /** The row of the ring and its words: the whole column, the control centred in it. */
  prayed: { top: PRAYED_TOP, bottom: PRAYED_TOP + LIMITS.minTouch },
  /**
   * The seat of stacks and the ring's seat share one fill, one edge and one radius, as the
   * answers of frame Q do. The stacks are drawn at five sixths of the glyph of section 5
   * (bars 10 px, widths 40, 30, 20, 10): the stack of four is 40 px tall, ten more than the
   * three and twenty more than the two, so the counts part by their height at a glance. The
   * ring in its 44 px seat is 26 px with a 4 px stroke, the share of frame Q's ring.
   */
  seat: { scale: 5 / 6, radius: 16, ring: 26, stroke: 4, size: LIMITS.minTouch },
  /** S17 after a refused prayer camera: the same ring in the left slot of the dock, its label beside it. */
  aside: {
    left: FRAME.gutter,
    right: DONE.left - GAP,
    top: (DONE.top + DONE.bottom - PRAYER_START.ring.diameter) / 2,
    bottom: (DONE.top + DONE.bottom + PRAYER_START.ring.diameter) / 2,
  },
} as const;

/** S11: one note and the privacy lens, on black. */
export const WATCH = {
  note: rows(PRAYER_WATCH.noteY, 'body'),
  privacy: boxOfDisc({ x: CENTRE_X, y: PRAYER_WATCH.privacyY, diameter: LENS }),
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
  /** 18 px under the door's box, so the slab's edge clears the plinth's floor shadow (cook round 11; 12 before). */
  slabTop: Math.round(SOURCE_DOOR.bottom) + 18,
} as const;
