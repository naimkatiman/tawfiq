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
 * Two pills side by side on one row (the slab's foot of S16, the gates' Back and the pill
 * beside it) stand 10 px apart, each half of the column at the least. Section 5 drew a 36 px
 * chip as wide as its words, Done 96 and Walk away 140 wide.
 */
export const DOCK_GAP = 10;
export const DOCK_HALF = (LINE_WIDTH - DOCK_GAP) / 2;

/**
 * Departure (cook rounds 15 and 17, lead decisions): the foot of every verdict and sealed repeat
 * is two full-width rows on one grid, gutter to gutter, 44 px each and `FOOT_STEP` apart: the
 * citation chip over the way out (Done, Walk away). The gates' row (Back) stands on the same
 * foot row as the way out. Round 16 set the two as halves of one row, and a long citation
 * ("Minhaj al-Talibin · draft", "Phone compass · draft") wrapped onto two lines in its half;
 * a full row holds every citation on one line at the Body size ("Mukhtasar Tuhfat al-Muhtaj ·
 * draft" is about 280 px with its chevron, the row 342). Round 17 closes the step between the
 * rows from round 15's 8 to 6, so the pair stands 94 px tall and not 96, and the way out is the
 * filled one (controls.css). The way out's row ends on the dock zone's foot (810).
 */
export const FOOT_STEP = 6;
const FOOT_ROW = LIMITS.minTouch;
export const FOOT_OUT: Box = { left: FRAME.gutter, right: RIGHT_EDGE, top: ZONES.dock.bottom - FOOT_ROW, bottom: ZONES.dock.bottom };
export const FOOT_CHIP: Box = { ...FOOT_OUT, top: FOOT_OUT.top - FOOT_STEP - FOOT_ROW, bottom: FOOT_OUT.top - FOOT_STEP };

/** The right half of the way out's row (the slot of Back), and that whole row. */
export const DONE: Box = { ...FOOT_OUT, left: RIGHT_EDGE - DOCK_HALF };
export const DOCK_ROW: Box = FOOT_OUT;

/**
 * Departure (cook round 17, lead decision): the dock line stands `DOCK_LINE_STEP` over the top
 * row of the foot (the chip, or the way out when there is no chip), so it reads as the note of
 * the foot and not as a line floating between the plinth and the pills (it stood on
 * `DOCK_LINE_AT`, 12 px over the chip in round 15). It grows upward from that foot, and two rows
 * of it still clear the plinth (it ends at 662).
 */
export const DOCK_LINE_STEP = 6;
export const dockLineFoot = (hasChip: boolean): number => (hasChip ? FOOT_CHIP.top : FOOT_OUT.top) - DOCK_LINE_STEP;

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
 * The dock starts `FLAT_STEP` under the plinth (it ends at 662), so the words never sit under
 * it. On the dial it hangs from the dial (`DIAL_FOOT`). Departure (cook round 17): 20 px, from
 * round 12's 12, because on S02 the privacy words read as squeezed between the plinth and the
 * pill; the pill keeps its 20 px step under them and still ends inside the dock zone.
 */
const FLAT_STEP = 20;
/**
 * Departure (cook round 15, lead decision): on the dial (S14, S14b) the privacy words hang a
 * fixed step under the dial, not on the dock row (round 14), where they floated 95 px under it.
 * `DIAL_FOOT` is the lowest point the dial draws, the tip of its notch, measured at y 648 on
 * round 14's S14 and S14b (the 25 degree dial camera; the ring's own foot is at 623). The
 * notch is the lowest mark at every yaw, so the words clear the dial however it turns.
 */
export const DIAL_FOOT = 648;
const DIAL_STEP = 12;
const SENSE_FOOT = { flat: DOOR.plinthFront.bottom + FLAT_STEP, dial: DIAL_FOOT + DIAL_STEP } as const;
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
 * Departure (cook round 17, lead decision): the rows of frame Q are locked. The draft line
 * stands `ASKED_AIR` (14 px) of box over the door's apex on every question screen, and the
 * question box stands at one y on every question screen, so its last baseline (the only one of
 * a one-line question, which stands on its second row) lands at the same y on S03, S12, S12b
 * and S19. Round 16 built the header up from the draft line, so the question of S03 (with a
 * product name) stood 20 px higher than on S12 and S19 and the top rhythm jumped from screen to
 * screen. The question box is placed for the tallest header, S03's: question, `QUESTION_AIR`,
 * the product name's 20 px line and the draft line, so it starts at y 94 (round 16: 88, round
 * 15: 96 with 12 px of air over the door). With no product name the step from the question to
 * the draft line is the product name's row wider.
 */
const ASKED_AIR = 14;
const ASKED_DRAFT: Span = { top: DOOR.frame.top - ASKED_AIR - TYPE_SET.small.size, bottom: DOOR.frame.top - ASKED_AIR };
const SUBJECT_BOX = TYPE_SET.body.line;
const SUBJECT_ROW: Span = { top: ASKED_DRAFT.top - SUBJECT_BOX, bottom: ASKED_DRAFT.top };
const ASKED_QUESTION: Span = { top: SUBJECT_ROW.top - QUESTION_AIR - QUESTION_ROWS, bottom: SUBJECT_ROW.top - QUESTION_AIR };

export const ASKED = {
  leading: QUESTION_LEADING,
  withSubject: {
    question: ASKED_QUESTION,
    subject: SUBJECT_ROW,
    draft: ASKED_DRAFT,
  },
  alone: {
    question: ASKED_QUESTION,
    draft: ASKED_DRAFT,
  },
} as const;

/**
 * Departure (cook rounds 11, 12 and 17): the two answers are two tiles that stand
 * `ANSWER_AIR` under the plinth (it ends at 662), in the thumb's reach, each with its label
 * `LABEL_STEP` under it, the label's foot on the dock zone's foot (810) as the way out's is.
 * Round 17 (lead decision) draws the tiles larger and wider toward the margins, as the
 * reference's two cards are: each runs from a gutter to `ANSWER_GAP / 2` short of the axis
 * (164 by `ANSWER_TALL`, from section 5's 88 by 88 sockets centred 176 apart and round 16's
 * centred 152 apart), so the pair spans the same column as the foot of a verdict. Each answer's
 * picture (`ANSWER_GLYPH`) stands in the middle of its tile with a margin of Slate round it.
 */
const ANSWER_AIR = 22;
const LABEL_STEP = 6;
const ANSWER_GAP = 14;
const ANSWER_TALL = ZONES.dock.bottom - TYPE_SET.body.line - LABEL_STEP - (DOOR.plinthFront.bottom + ANSWER_AIR);
export const ANSWER_TILE = { width: (LINE_WIDTH - ANSWER_GAP) / 2, height: ANSWER_TALL, gap: ANSWER_GAP } as const;
/** The answer's picture, on the 24 px grid of the glyphs at this size. */
export const ANSWER_GLYPH = 60;

/** A tile and the label under it are one control: its box runs from the tile's top to the label's foot, on the side of the axis `socket` stands on. */
export const answerBox = (socket: Box): Box => {
  const left = (socket.left + socket.right) / 2 < CENTRE_X;
  return {
    left: left ? FRAME.gutter : RIGHT_EDGE - ANSWER_TILE.width,
    right: left ? FRAME.gutter + ANSWER_TILE.width : RIGHT_EDGE,
    top: DOOR.plinthFront.bottom + ANSWER_AIR,
    bottom: ZONES.dock.bottom,
  };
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
