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
 * Two pills side by side on one row (the slab's foot of S16, the gates' Back and the pill
 * beside it) stand 10 px apart, each half of the column at the least. Section 5 drew a 36 px
 * chip as wide as its words, Done 96 and Walk away 140 wide.
 */
export const DOCK_GAP = 10;
export const DOCK_HALF = (LINE_WIDTH - DOCK_GAP) / 2;

/** The dock line, lifted with the dock. */
export const DOCK_LINE_AT: Span = lift(DOCK_LINE);

/**
 * Departure (cook round 16, lead decision): the foot of every verdict and sealed repeat is one
 * row again, on round 14's line (section 5's Done lifted by `DOCK_LIFT`, y 721 to 765), gutter
 * to gutter: the citation chip in the left half and the way out (Done, Walk away) in the right,
 * two equal halves `DOCK_GAP` apart (`DOCK_HALF`, 166 px each), one Slate fill and one height.
 * Round 15 stacked the two as full-width rows and both critics read the foot as heavy; round 14
 * set the chip as wide as its words, so the two halves differed. A citation that does not fit
 * its half on one row at 14 px ("Mukhtasar Tuhfat al-Muhtaj · draft", "Irsyad Hukum 382 ·
 * draf") takes two lines, and the way out grows to the chip's height (`FOOT_MIN` is the least
 * height); the row is never stacked. The gates' Back stands in the right half of the same row.
 */
const rightHalf = (box: Box): Box => ({ ...box, left: RIGHT_EDGE - DOCK_HALF, right: RIGHT_EDGE });
export const DONE: Box = rightHalf(lift(VERDICT.done));
export const DOCK_ROW: Box = { left: FRAME.gutter, right: RIGHT_EDGE, top: DONE.top, bottom: DONE.bottom };
export const FOOT_MIN = LIMITS.minTouch;

/**
 * Departure (cook round 15, lead decision): the draft line of every verdict, sealed repeat and
 * question stands on one row, y 174 to 188, in a box only as tall as its words (Small, 14 px),
 * so its baseline lands at about 187 and 13 px of air stand between it and the door's apex at
 * 200 (rounds 13 and 14 set it at 174 to 192 on a 20 px line, about 10 px of air, and frame Q
 * set it higher still). The key phrase and the rest line stay 4 px apart, one group.
 */
export const DRAFT_ROW: Span = { top: QUESTION.draft.top, bottom: QUESTION.draft.top + TYPE_SET.small.size };
export const VERDICT_DRAFT: Span = DRAFT_ROW;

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
 * The dock starts 12 px under the plinth (it ends at 662), so the words never sit under it. On
 * the dial it hangs from the dial (`DIAL_FOOT`).
 */
/**
 * Departure (cook round 15, lead decision): on the dial (S14, S14b) the privacy words hang a
 * fixed step under the dial, not on the dock row (round 14), where they floated 95 px under it.
 * `DIAL_FOOT` is the lowest point the dial draws, the tip of its notch, measured at y 648 on
 * round 14's S14 and S14b (the 25 degree dial camera; the ring's own foot is at 623). The
 * notch is the lowest mark at every yaw, so the words clear the dial however it turns.
 */
export const DIAL_FOOT = 648;
const DIAL_STEP = 12;
const SENSE_FOOT = { flat: DOOR.plinthFront.bottom + GAP, dial: DIAL_FOOT + DIAL_STEP } as const;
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
const QUESTION_LEADING = TYPE_SET.question.size + 4;
const QUESTION_ROWS = QUESTION_LEADING * QUESTION.question.lines;
/**
 * Departure (cook round 15, lead decision): the header of frame Q is built up from the draft
 * line, which stands on the draft row of every verdict (`DRAFT_ROW`), 13 px of air over the
 * door. The product name stands on it with its 20 px line box on the draft's box, so the two
 * read as one quiet group (about 7 px from the name's baseline to the draft's capitals);
 * the question stands `QUESTION_AIR` over that group (about 16 px from its baseline to the
 * name's capitals), more than twice the step inside the group, and starts on the line
 * zone's top (96). Rounds 11 to 14 set the gaps nearly equal and the draft line 8 px over the
 * door. With no product name (S12, S19) the question keeps the same step over the draft line,
 * so it starts lower than on S03.
 */
const QUESTION_AIR = 6;
/**
 * Departure (cook round 16, lead decision): frame Q's header stands `ASKED_RAISE` higher than
 * the draft row of a verdict, so 20 px of air stand between the draft line's box and the door's
 * apex (12 px in round 15) and the header no longer sits on the arch. To make the room, the
 * question of S03 starts at y 88, 8 px over the line zone's top and 3 px into the top bar's
 * lower margin: the top bar's marks end at about 81 and the question's capitals start at about
 * 94. The steps inside the header are round 15's.
 */
const ASKED_RAISE = 8;
const ASKED_DRAFT: Span = { top: DRAFT_ROW.top - ASKED_RAISE, bottom: DRAFT_ROW.bottom - ASKED_RAISE };
const SUBJECT_BOX = TYPE_SET.body.line;
const SUBJECT_ROW: Span = { top: ASKED_DRAFT.top - SUBJECT_BOX, bottom: ASKED_DRAFT.top };
const questionOver = (top: number): Span => ({ top: top - QUESTION_AIR - QUESTION_ROWS, bottom: top - QUESTION_AIR });

export const ASKED = {
  leading: QUESTION_LEADING,
  withSubject: {
    question: questionOver(SUBJECT_ROW.top),
    subject: SUBJECT_ROW,
    draft: ASKED_DRAFT,
  },
  alone: {
    question: questionOver(ASKED_DRAFT.top),
    draft: ASKED_DRAFT,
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

/**
 * Departure (cook round 16, lead decision): each answer shows section 5's mark again, the
 * hollow ring for the first and the solid disc for the second (round 15's pictures said less
 * about "not yet" against "in hand"), drawn at `MARK_SCALE` of section 5's size (ring 61.2 px
 * with an 8.5 px stroke, disc 54.4 px) so the 88 px socket keeps about 13 px of margin round the
 * ring, where section 5's 72 px ring left 8.
 */
const MARK_SCALE = 0.85;
export const ANSWER_MARK = {
  ring: QUESTION.ring.diameter * MARK_SCALE,
  stroke: QUESTION.ring.stroke * MARK_SCALE,
  disc: QUESTION.disc.diameter * MARK_SCALE,
} as const;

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

/**
 * S09 as drawn. "Film this prayer" is the screen's title, set in the line zone as every
 * instruction is, and it names the seat of stairs under the door. The stairs are the primary
 * control and take the Porcelain edge of a way on.
 *
 * Departure (cook rounds 15 and 16, lead decisions): the two controls close on the foot of the
 * dock zone instead of hanging under the plinth with an empty band below (rounds 11 to 14):
 * "Already prayed" ends on the dock zone's foot (810) and the stairs stand `PRAYED_STEP` over
 * it. Round 16 draws the seat `STAIRS_TALL` px tall, from section 5's 56, so each stack is drawn
 * at section 5's full size and not at round 14's five sixths. "Already prayed" is a plain
 * secondary pill as wide as the stairs, its words alone: section 5's hollow ring before them
 * read as an unchecked radio button.
 */
const STAIRS_TALL = 64;
const PRAYED_STEP = 8;
const PRAYED: Span = { top: ZONES.dock.bottom - LIMITS.minTouch, bottom: ZONES.dock.bottom };
const STAIRS: Box = { left: CENTRE_X - STAIRS_WIDTH / 2, right: CENTRE_X + STAIRS_WIDTH / 2, top: PRAYED.top - PRAYED_STEP - STAIRS_TALL, bottom: PRAYED.top - PRAYED_STEP };

export const START = {
  title: SENSE.instruction,
  stairs: STAIRS,
  prayed: { left: STAIRS.left, right: STAIRS.right, ...PRAYED },
  /**
   * Departure (cook round 16, lead decision): round 14's solid stairs, drawn larger and with
   * even treads. Every stack stands on the same `base` px bottom bar (section 5's widest, 48;
   * round 14 drew it at 40) and rises `bar` px a step with no gap, so a stack of n is a
   * staircase of n even treads, each `base / n` wide: 22, 33 and 44 px tall for two, three and
   * four, with 10 px of the seat over the tallest. Section 5 took the first n of its 12 px bars
   * (48, 36, 24, 12 from the bottom), so the stack of two was a slab with a notch; round 15's
   * separate steps with gaps read as cut up and noisy.
   */
  seat: { radius: 16, base: PRAYER_START.barWidths[0], bar: 11 },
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
 *
 * Round 15 (lead decision): the door stands in y 134 to 522 and the slab's edge 12 px under the
 * plinth's foot (`SOURCE_SEAT`), so the sheet no longer cuts the plinth and its contact shadow
 * falls on the Ink between them.
 */
const SOURCE_DOOR_TOP = 134;
const SOURCE_DOOR_FOOT = 522;
const SOURCE_SEAT = 12;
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
  /** A step under the plinth's foot (cook round 15; on it in round 14, 18 px under it in rounds 11 to 13). */
  slabTop: Math.round(SOURCE_DOOR.bottom) + SOURCE_SEAT,
} as const;
