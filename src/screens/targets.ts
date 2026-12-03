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
 * The dock row of a verdict, a sealed repeat and a handover (cook round 13, lead decision). It
 * spans the column, gutter to gutter, 44 px high: the citation chip on the left, the way out
 * (Done, Walk away, Close) on the right, 10 px apart, one height and one baseline.
 *
 * Departure (section 5 drew a 36 px chip as wide as its words, Done 96 and Walk away 140 wide;
 * round 12 split the row 1:1, 166 and 166): the chip is as wide as its words on one row, and
 * never narrower than half the row (`DOCK_HALF`); the way out takes the rest of the row, its
 * right edge on the gutter. Round 12's halves broke every citation longer than "Al-Kafi 2048 ·
 * draft" onto two rows, taller than Done's single line. On one row at the Small size the
 * longest citation of the fixtures, "Mukhtasar Tuhfat al-Muhtaj · draft" (227 px), leaves
 * Done 69 px and "Selesai" 75 px, each more than its word and 10 px either side; a citation
 * that fits in half, as most do, keeps round 12's even split.
 */
export const DOCK_GAP = 10;
export const DOCK_HALF = (LINE_WIDTH - DOCK_GAP) / 2;
const half = (box: Box): Box => ({ ...box, left: RIGHT_EDGE - DOCK_HALF, right: RIGHT_EDGE });

/** The dock line, the right half of the row (the slot of Back and of a pill left alone), and the whole row. */
export const DOCK_LINE_AT: Span = lift(DOCK_LINE);
export const DONE: Box = half(lift(VERDICT.done));
export const DOCK_ROW: Box = { left: FRAME.gutter, right: RIGHT_EDGE, top: DONE.top, bottom: DONE.bottom };

/**
 * Departure (cook round 13, lead decision): the draft line of a verdict and a sealed repeat
 * stands at y 174 to 192, the row of frame Q's draft line, where section 5 set it at 170 to
 * 188. The key phrase and the rest line stay 4 px apart, one group; the draft line is parted
 * from them by 10, so the stack reads as a headline with its second line and a note under it,
 * and not as three lines of one weight.
 */
export const VERDICT_DRAFT: Span = { top: QUESTION.draft.top, bottom: QUESTION.draft.bottom };

/** Frame Q starts its question at this row. Every screen with one instruction starts it here too. */
const SECOND_ROW = QUESTION.question.top;

/**
 * Departure (cook round 11): the privacy mark is a 14 px lens, an outer ring round a pupil
 * that is filled while live and empty when off, where section 5 drew an 8 px dot or ring.
 * At 8 px with no words every critic read it as a debug marker. Same centre, same meaning.
 */
export const LENS = 14;

/** Right aligned on the gutter, with room for either language's name ("English" is 53 px at the Small size). */
const TOGGLE_WIDTH = 64;
const TOGGLE: Box = { ...ZONES.topBar, left: RIGHT_EDGE - TOGGLE_WIDTH, right: RIGHT_EDGE };

/**
 * Departure (cook round 12, lead decision): the ear that speaks frame Q's question stands in the
 * top bar, its 44 px target just before the language toggle, where section 5 set it at
 * (195, 746) between the answers and round 11 beside the draft line, off the axis of the
 * words. The question group keeps the axis to itself. `seat` is the round Slate seat drawn
 * inside the target.
 */
export const EAR = {
  box: { ...ZONES.topBar, left: TOGGLE.left - 4 - LIMITS.minTouch, right: TOGGLE.left - 4 },
  seat: 32,
} as const;

export const TOP = {
  wordmark: { ...ZONES.topBar, left: TOP_BAR.wordmarkX, right: CENTRE_X - GAP },
  close: TOP_BAR.close,
  privacy: boxOfDisc({ ...TOP_BAR.privacy, diameter: LENS }),
  toggle: TOGGLE,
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
 * An instrument at work (S02, S10, S14), as drawn in cook round 12. The instruction stands in
 * the line zone with the hint the door acts out under it (round 13: Lead, Porcelain; `SENSE`):
 * "Move like this" belongs to "Hold flat. Turn slowly." (round 11 had moved it to the dock).
 * The dock is stacked from just under the door so the foot of the screen is not an empty
 * third: the privacy words (Small, Mist; Round 8's Porcelain read as a second headline), then
 * the pill that needs no camera. Section 5 put the privacy words on the dock line and the link
 * at y 774 to 794.
 *
 * The dock starts 12 px under the plinth (it ends at 662), so the words never sit under it.
 *
 * Departure (cook round 14, lead decision): on the dial (S14, S14b) the privacy words stand on
 * the middle of the dock row, where Done stands on every verdict (`DONE`), and no longer just
 * under the dial's box (it ends at 682). Under the dial they left the lower third of the
 * screen empty beneath them; on the dock row they are the foot of the screen, and the dial
 * keeps the air under it that the instruction has over it.
 */
const SMALL_LINE = TYPE_SET.small.line;
const SENSE_FOOT = { flat: DOOR.plinthFront.bottom + GAP, dial: (DONE.top + DONE.bottom - SMALL_LINE) / 2 } as const;
/** Box to box: the hint under the instruction, one group. */
const HINT_STEP = 4;
/** Box to box: the privacy words over the pill that needs no camera. */
const LINK_STEP = 20;

const senseDock = (top: number) => {
  const note = rows(top, 'small');
  // The pill keeps its place when the privacy words pass after their first seconds. 20 px under them (round 12 had 8, round 13 the grid's 12, which still sat the words on the pill), so the words close the door's group and the pill stands as the one way on (cook round 14).
  const link = { top: note.bottom + LINK_STEP, bottom: note.bottom + LINK_STEP + LIMITS.minTouch };
  return { note, link };
};

const INSTRUCTION = rows(SECOND_ROW, 'line');

/**
 * Departure (cook round 13, lead decision): the hint is the primary instruction under the
 * headline, Lead in Porcelain where section 5 set it Body in Mist, so "Move like this" leads
 * and the privacy words under the dial stay the quiet line.
 */
export const SENSE = {
  instruction: INSTRUCTION,
  hint: rows(INSTRUCTION.bottom + HINT_STEP, 'lead'),
  flat: senseDock(SENSE_FOOT.flat),
  dial: senseDock(SENSE_FOOT.dial),
} as const;

/** The two slots of a dock row that holds two pills and no chip (S02's gate, S17, S26): Back on the right half, the other way on from the left gutter. */
export const DOCK = {
  right: DONE,
  left: { left: FRAME.gutter, top: DONE.top, bottom: DONE.bottom },
} as const;

/**
 * Frame Q's line zone as drawn, inside the contract's 96 to 192 (cook round 11).
 *
 * Two groups. The question leads, from the zone's top, on its own balanced lines, set 26 apart
 * instead of 28, the leading a 22 px two-line heading wants anyway. Under it, one quieter
 * group: the product name (S03, Body in Mist) and the draft line (Small in Mist, in a box only
 * as tall as its words) set close together, parted from the question by a clear step. Both
 * groups are centred on the axis with nothing beside them: the ear stands in the top bar (`EAR`).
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

export const ASKED = {
  leading: QUESTION_LEADING,
  withSubject: {
    question: QUESTION_ROW,
    subject: SUBJECT_ROW,
    draft: { top: SUBJECT_ROW.bottom + GROUP_JOIN, bottom: SUBJECT_ROW.bottom + GROUP_JOIN + DRAFT_SNUG },
  },
  alone: {
    question: QUESTION_ROW,
    draft: { top: QUESTION_ROW.bottom + GROUP_AIR + 2, bottom: QUESTION_ROW.bottom + GROUP_AIR + 2 + DRAFT_SNUG },
  },
} as const;

/**
 * Departure (cook rounds 11 and 12): the two answers stand this much higher than section 5's
 * sockets centred at y 746, 20 px under the plinth (it ends at 662), in the thumb's reach. Each
 * label stands `LABEL_STEP` under its socket instead of touching it, so the label's foot lands
 * at 796, 48 px from the bottom edge and clear of the 34 px inset. With the ear gone from
 * between them (`EAR`), their centres are 152 px apart, from section 5's 176, so the pair
 * reads as one choice on the axis. Sockets stay 88 px; every target is 88 wide.
 */
export const ANSWER_LIFT = 20;
const LABEL_STEP = 6;
export const ANSWER_SPREAD = 76;

/** A socket and the label under it are one control: its box runs from the socket's top to the label's foot. */
export const answerBox = (socket: Box): Box => {
  const x = CENTRE_X + Math.sign((socket.left + socket.right) / 2 - CENTRE_X) * ANSWER_SPREAD;
  const half = (socket.right - socket.left) / 2;
  return { left: x - half, right: x + half, top: socket.top - ANSWER_LIFT, bottom: QUESTION.labels.bottom - ANSWER_LIFT + LABEL_STEP };
};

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
 * under the plinth (it ends at 662), as the answers of frame Q stand.
 */
const STAIRS_WIDTH = PRAYER_START.stacks[2].right - PRAYER_START.stacks[0].left;
const STAIRS_HEIGHT = PRAYER_START.stacks[0].bottom - PRAYER_START.stacks[0].top;
const STAIRS_TOP = QUESTION.hollowSocket.top - ANSWER_LIFT;
const STAIRS: Box = { left: CENTRE_X - STAIRS_WIDTH / 2, right: CENTRE_X + STAIRS_WIDTH / 2, top: STAIRS_TOP, bottom: STAIRS_TOP + STAIRS_HEIGHT };
/** "Already prayed": a secondary pill as wide as the stairs, on the axis one step under them. */
const PRAYED_TOP = STAIRS.bottom + GAP;

/**
 * S09 as drawn (cook round 12). "Film this prayer" is the screen's title, set in the line zone
 * as every instruction is, and it names the seat of stairs under the door. The stairs are the
 * primary control and take the Porcelain edge of a way on. The other way on, "Already
 * prayed", is a secondary pill (Mist edge, as S02's "Type the number") as wide as the stairs
 * and on their axis, led by the hollow ring of section 5 (56 px at (316, 744)) drawn small,
 * the same ring and words S17 offers. Round 11 drew it as a ring in a seat beside its words,
 * which read as a radio button.
 */
export const START = {
  title: SENSE.instruction,
  stairs: STAIRS,
  prayed: { left: STAIRS.left, right: STAIRS.right, top: PRAYED_TOP, bottom: PRAYED_TOP + LIMITS.minTouch },
  /**
   * The stacks are drawn at five sixths of the glyph of section 5 (bars 10 px, widths 40, 30,
   * 20, 10): the stack of four is 40 px tall, ten more than the three and twenty more than the
   * two, so the counts part by their height at a glance. The ring in the pill is 18 px with a
   * 3 px stroke, near the share of frame Q's ring.
   */
  seat: { scale: 5 / 6, radius: 16, ring: 18, stroke: 3 },
  /** S17 after a refused prayer camera: the same ring in the left slot of the dock, its label beside it. */
  aside: {
    left: FRAME.gutter,
    right: DONE.left - DOCK_GAP,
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
 * S08 as drawn, a departure from section 5 (cook rounds 9 and 14). At half size in y 184 to
 * 402 the door was a thumbnail over a wall of text, so the source view grows the stage about
 * one point on the axis: the camera's picture is the same, drawn larger and at full
 * resolution, because the canvas itself grows and not a transform of it.
 *
 * Round 14 (lead decision): the door stands in y 140 to 540, grown by about 1.83 (round 9 had
 * 1.55, y 134 to 472, with the slab 18 px under the plinth and a black void around the door).
 * The slab's edge now meets the plinth's foot, so the door is seated on the sheet, and the
 * sheet is short enough that the governing text and its source row fill it down to the foot:
 * the band that stood empty between the source row and the foot is gone. The rest of the
 * rows wait under the fold, as before.
 */
const SOURCE_DOOR_TOP = 140;
const SOURCE_DOOR_FOOT = 540;
const SOURCE_SCALE = (SOURCE_DOOR_FOOT - SOURCE_DOOR_TOP) / (SOURCE.door.bottom - SOURCE.door.top);
/** The height that stays put as the stage grows: where the door's box lands with its top at `SOURCE_DOOR_TOP`. */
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
  /** On the plinth's foot: the door is seated on the slab's edge (cook round 14; 18 px under it in rounds 11 to 13). */
  slabTop: Math.round(SOURCE_DOOR.bottom),
} as const;
