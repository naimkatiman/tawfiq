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
  LIMITS,
  LINE_WIDTH,
  PRAYER_WATCH,
  QUESTION,
  SEALED,
  SOURCE,
  STANDARD_DROP,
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
 * Departure (cook rounds 15, 17 and 18, lead decisions): the foot of every verdict and sealed
 * repeat is two 44 px rows `FOOT_STEP` apart: the citation chip over the way out (Done, Walk
 * away). The way out is the one filled pill and runs gutter to gutter (`FOOT_OUT`). Round 18
 * draws the chip as a quiet pill as wide as its words at the Small size, centred on the axis,
 * in the row `FOOT_CHIP` gives it at the most (rounds 15 to 17 drew it gutter to gutter, and
 * both critics read it as a second button of the way out's rank); the longest citation
 * ("Mukhtasar Tuhfat al-Muhtaj · draft") is about 250 px with its chevron, the row 342. The
 * step between the rows is 8 (round 17: 6), and the pair stands `FOOT_PAD` over the dock zone's
 * foot (810), so the way out ends at 802 with 42 px of the frame under it and does not sit on
 * the bottom edge. The gates' row (Back) stands on the way out's row.
 * Cook round 20: the step is 12 and the pad 4, so the chip's row stays where it was (706 to 750)
 * and the way out stands 4 px lower (758 to 806, 38 px of the frame under it): critics read the
 * chip and the way out, 8 px apart, as one stack of two greys.
 * Departure (cook round 21, lead decision): one rhythm under the plinth on every verdict and
 * sealed repeat, read bottom up. The way out ends on the dock zone's foot (810), the 34 px safe
 * area under it (`FOOT_PAD` 0, 766 to 810). The chip is drawn 36 px tall, as section 5 drew it,
 * and keeps its 44 px target (`FOOT_CHIP_HIT`), `FOOT_STEP` (10) over the way out (720 to 756).
 * The dock line's row ends `CAPTION_STEP` over the chip (`dockLineBand`), so its capitals start
 * at 696, 16 px under the end of the plinth's floor shadow (near 680). The lead asked for 12 px
 * from the line to the chip; at 844 tall the stack is 2 px short, so the line's descenders stand
 * 10 px over the chip, the space taken from that gap last, as asked.
 */
export const FOOT_STEP = 10;
export const FOOT_PAD = 0;
const FOOT_ROW = LIMITS.minTouch;
const FOOT_CHIP_DRAWN = 36;
export const FOOT_CHIP_HIT = LIMITS.minTouch;
export const FOOT_OUT: Box = { left: FRAME.gutter, right: RIGHT_EDGE, top: ZONES.dock.bottom - FOOT_PAD - FOOT_ROW, bottom: ZONES.dock.bottom - FOOT_PAD };
export const FOOT_CHIP: Box = { ...FOOT_OUT, top: FOOT_OUT.top - FOOT_STEP - FOOT_CHIP_DRAWN, bottom: FOOT_OUT.top - FOOT_STEP };
/**
 * Departure (cook round 26, lead decision): a verdict with no dock line (S13) left the chip on its
 * captioned row, 58 px under the plinth, and both critics read the band over it as dead. With no
 * line the chip is centred in the band between the end of the plinth's floor shadow
 * (`FLOOR_SHADOW_FOOT`) and the way out, which keeps its row: about 25 px of Ink over the chip
 * and 25 under it. A captioned verdict keeps `FOOT_CHIP`. Cook round 40: the band starts under the
 * draft line's row (`DRAFT_FOOT`), so the chip is centred between the draft line and the way out.
 */
/*
 * Cook round 28 (lead decision): the end of the floor shadow is placed from the plinth, `FLOOR_SHADOW_REACH` under its
 * foot, the reach measured on the round 27 stills (the shadow returns to the floor value at 672 under a plinth ending at
 * 662) and on round 28's (680 under 670). Its value is unchanged, so the bare chip keeps its row (705): the verdict's
 * foot is anchored to the safe area and does not follow the plinth down, 25 px of Ink clear of the shadow.
 */
const FLOOR_SHADOW_REACH = 10;
export const FLOOR_SHADOW_FOOT = DOOR.plinthFront.bottom + FLOOR_SHADOW_REACH;
/**
 * Departure (cook round 40, lead decision): the draft line leaves the header. It is one quiet
 * caption line directly over the controls of the foot, in one style and one place in the foot's
 * order on every question, verdict and sealed screen, in a box as tall as its words (Small, 14 px).
 * Rounds 18 to 39 stood it on the header's last row, y 175 to 189, and three critics read it as a
 * crammed third tier over the arch. Where the foot is full (the answer tiles; a dock line, chip
 * and way out) it stands on `DRAFT_FOOT`, from the end of the plinth's floor shadow, its letters
 * about 12 px under the plinth: `DRAFT_STEP` of box over the tiles, or the first row of the
 * caption over a dock line (`DRAFT_GAP`, `.tq-caption`). Over a bare chip (S13) it stands the
 * same `DRAFT_STEP` over the chip, and the pair is centred between the floor shadow and the way
 * out (`DRAFT_BARE`), so it is never left nearer the plinth than the control it belongs to.
 */
export const DRAFT_STEP = 8;
const DRAFT_BOX = TYPE_SET.small.size;
export const DRAFT_FOOT: Span = { top: FLOOR_SHADOW_FOOT, bottom: FLOOR_SHADOW_FOOT + DRAFT_BOX };
const over = (top: number): Span => ({ top: top - DRAFT_STEP - DRAFT_BOX, bottom: top - DRAFT_STEP });
const BARE_CHIP_TOP = Math.round((FLOOR_SHADOW_FOOT + FOOT_OUT.top - FOOT_CHIP_DRAWN + DRAFT_BOX + DRAFT_STEP) / 2);
export const FOOT_CHIP_BARE: Box = { ...FOOT_CHIP, top: BARE_CHIP_TOP, bottom: BARE_CHIP_TOP + FOOT_CHIP_DRAWN };
/** The draft row over a bare chip, and over the way out when a screen has neither a dock line nor a chip. */
export const DRAFT_BARE = { chip: over(FOOT_CHIP_BARE.top), out: over(FOOT_OUT.top) } as const;
/*
 * Departure (cook round 25, lead decision): round 23 stood the way out 16 px in from each gutter
 * (310 px wide); a paired check lost every verdict screen and both strips to round 22, whose way
 * out runs gutter to gutter, so the way out is `FOOT_OUT` again (342 px).
 */

/** The right half of the way out's row (the slot of Back), and that whole row. */
export const DONE: Box = { ...FOOT_OUT, left: RIGHT_EDGE - DOCK_HALF };
export const DOCK_ROW: Box = FOOT_OUT;

/**
 * Departure (cook round 18, lead decision): the dock line is centred in the band between the
 * plinth's foot (662) and the top row of the foot (the chip, or the way out when there is no
 * chip), so it has the same air above and below (round 17 stood it 6 px over the chip, and a
 * critic read it as squeezed between the plinth and the chip). Two rows of it still fit the band.
 */
/*
 * Cook round 21 (lead decision): the line stands on the foot of its band, `CAPTION_STEP` of box
 * over the foot's top row (about 10 px of ink under its descenders), so one row starts its
 * capitals 16 px under the floor shadow and a second row grows up toward the plinth.
 */
/*
 * Cook round 40 (lead decision): the draft line stands over the dock line as the first row of one
 * caption (`.tq-caption`), so the line's row comes 4 px down (`CAPTION_STEP` 4, round 21 to 39: 8)
 * and keeps about 8 px of ink between its baseline and the chip; the draft row ends `DRAFT_GAP`
 * of box over it, about 7 px of ink between the draft line's baseline and the line's capitals.
 * The band still runs up to the plinth: a second row of the line (the maxim) lifts the draft line
 * with it.
 */
export const CAPTION_STEP = 4;
export const dockLineBand = (hasChip: boolean): Span => ({ top: DOOR.plinthFront.bottom, bottom: (hasChip ? FOOT_CHIP : FOOT_OUT).top - CAPTION_STEP });
export const DRAFT_GAP = dockLineBand(true).bottom - TYPE_SET.body.line - DRAFT_FOOT.bottom;

/**
 * Departure (cook rounds 18 and 19, lead decisions): one header rhythm on every verdict, sealed
 * repeat and question. Every headline group (the key phrase and the rest line, the sealed title
 * and its time, the question and the product name) ends on one row, `HEAD_FOOT`, placed from the
 * door: `HEAD_AIR` of box over section 5's apex (200). The headline group of a verdict and of a
 * sealed repeat stands lower than section 5 (key 104 to 142 where it gives 96 to 134), with more
 * air under the top bar; the key phrase and the rest line stay 4 px apart, one group. The sealed
 * repeat keeps round 18's `HEAD_DROP`; a verdict's group ends on the row (`VERDICT_DROP`).
 *
 * Cook round 28 (lead decision): the door and plinth stand `STANDARD_DROP` (8) lower (src/contract/stage.ts)
 * and the header does not follow them, so every headline group keeps its y.
 *
 * Departure (cook round 40, lead decision): the header is the headline and its subhead only. The
 * draft line (y 175 to 189 in rounds 18 to 39) stands in the foot (`DRAFT_FOOT`), and the
 * headline groups keep their rows, so the room it took is air over the arch: about 37 to 41 px
 * of ink between the header's last line and the arch's top, from about 20 under the draft line.
 */
const HEAD_DROP = 8;
const HEAD_AIR = 28;
const SECTION_5_APEX = DOOR.frame.top - STANDARD_DROP;
export const HEAD_FOOT = SECTION_5_APEX - HEAD_AIR;
const VERDICT_DROP = HEAD_FOOT - VERDICT.rest.bottom;
const drop = (span: Span, by: number): Span => ({ top: span.top + by, bottom: span.bottom + by });
export const VERDICT_HEAD = { key: drop(VERDICT.key, VERDICT_DROP), rest: drop(VERDICT.rest, VERDICT_DROP) } as const;
export const SEALED_HEAD = { title: drop(SEALED.title, HEAD_DROP), time: drop(SEALED.time, HEAD_DROP) } as const;

/** Frame Q starts its question at this row. Every screen with one instruction starts it here too. */
const SECOND_ROW = QUESTION.question.top;

/**
 * Departure (cook round 11): the privacy mark is a 14 px lens, an outer ring round a pupil
 * that is filled while live and empty when off, where section 5 drew an 8 px dot or ring.
 * At 8 px with no words every critic read it as a debug marker. Same centre, same meaning.
 */
export const LENS = 14;

/**
 * Departure (cook round 32, lead decision): the top bar's controls take one quiet treatment. The
 * close mark, the ear and the language word are each a 44 px target on the bar's centre line
 * (y 69), drawn in Mist inside the same quiet outline: a 1 px Line edge with no fill, 36 px
 * tall, a circle round a glyph and a pill round the word (`BAR_DRAWN`). Section 5 drew them bare
 * and round 31 drew the close mark in Porcelain. Both critics had read the word as plain text
 * and asked for a pill outline, and read the ear as crowding it.
 *
 * The toggle is a pill `TOGGLE_WIDTH` wide on the gutter, the word centred in it ("English" is
 * about 53 px at the Small size, "Melayu" 48), 44 px tall (section 5's `langHitHeight`). Rounds
 * 22 to 31: 56 px, the word right aligned and bare.
 */
export const BAR_DRAWN = 36;
const BAR_INSET = (LIMITS.minTouch - BAR_DRAWN) / 2;
const TOGGLE_WIDTH = 80;
const TOGGLE: Box = { ...ZONES.topBar, left: RIGHT_EDGE - TOGGLE_WIDTH, right: RIGHT_EDGE };

/**
 * Departure (cook round 12, lead decision): the ear that speaks frame Q's question stands in the
 * top bar, its 44 px target just before the language toggle, where section 5 set it at
 * (195, 746) between the answers and round 11 beside the draft line, off the axis of the
 * words. The question group keeps the axis to itself.
 * Cook round 32: the ear and the word are a pair, their outlines `GAP` (12) apart, so the ear's
 * 44 px target ends 8 px before the toggle's (round 31: 4 px, and a bare ear 28 px from the word).
 */
const EAR_RIGHT = TOGGLE.left - GAP + BAR_INSET;
export const EAR = {
  box: { ...ZONES.topBar, left: EAR_RIGHT - LIMITS.minTouch, right: EAR_RIGHT },
} as const;

/**
 * Departure (cook round 32, lead decision): the lens in the top bar is a status and not a
 * control, so it is drawn smaller and quieter than the controls round it: 16 px (round 11 to 31:
 * 14), a 1 px ring (round 31: 1.5 px) and no outline or target round it, on the bar's centre
 * line. S11's lens keeps round 11's drawing (`LENS`).
 * Departure (cook round 33, lead decision): it is drawn only while a camera or a sensor is live
 * (S02, S10, S14), as a phone's camera light is, ring and pupil in Porcelain. While nothing is
 * live the bar has no lens and nothing in its place; section 5 drew a hollow ring there.
 */
export const BAR_LENS = 16;

/**
 * Departure (cook round 33, lead decision): the close control's drawn circle starts on the
 * gutter, x 24, as the language pill ends on it and the footer buttons keep it, so the bar's
 * outer edges mirror about the frame centre. Its 44 px target runs 20 to 64. Section 5 and
 * rounds 1 to 32: 12 to 56, which drew the circle from x 16, 8 px outside the gutter.
 */
const CLOSE_LEFT = FRAME.gutter - BAR_INSET;

export const TOP = {
  wordmark: { ...ZONES.topBar, left: TOP_BAR.wordmarkX, right: CENTRE_X - GAP },
  close: { ...ZONES.topBar, left: CLOSE_LEFT, right: CLOSE_LEFT + LIMITS.minTouch },
  privacy: boxOfDisc({ ...TOP_BAR.privacy, diameter: BAR_LENS }),
  toggle: TOGGLE,
} as const;

/**
 * The labels under the roundels, in a 44 px hit area that stops short of the roundel. Section
 * 5 sets them Small in Mist at y 672 to 690. Under the lit plinth that read as faint captions,
 * so they take one Lead row in Porcelain, the names of the three doors, from a little under
 * 672, so the group under the plinth reaches into the foot of the screen (cook round 9).
 */
/**
 * The way to the sources, drawn as the citation chip and the Done pill are, 44 px high, one
 * step under the labels, so the labels and the way to what they rest on read as one group
 * and not as a link left alone at the foot. Departure (cook round 18, lead decision): it stands
 * on the chip's row of every verdict (`FOOT_CHIP`, y 706 to 750), 7 px higher than round 17,
 * and the labels rise with it to `HOME_LABEL_STEP` over it, so the group sits closer to the
 * door on a line the verdicts share and not in the dead band under the captions.
 * Cook round 21: the verdicts' foot moved for its own rhythm (a 36 px chip at 720); S01 keeps
 * round 18's row, 706 to 750, the 44 px pill of section 5's home, so the home does not move.
 */
/*
 * Cook round 28 (lead decision): the plinth stands `STANDARD_DROP` lower and the labels and the pill follow it, 714 to
 * 758, so every gap under the plinth is round 27's.
 */
const HOME_LABEL_STEP = 4;
const HOME_PILL_TOP = 706 + STANDARD_DROP;
export const HOME_PILL: Span = { top: HOME_PILL_TOP, bottom: HOME_PILL_TOP + LIMITS.minTouch };
const HOME_LABEL_MID = HOME_PILL.top - HOME_LABEL_STEP - LIMITS.minTouch / 2;
const HOME_LABEL_ROW = rows(HOME_LABEL_MID - TYPE_SET.lead.line / 2, 'lead');

export const HOME_LABEL = {
  hit: hitRow(HOME_LABEL_ROW),
  width: DOOR.roundels[1].x - DOOR.roundels[0].x - GAP,
} as const;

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
 * it. On the dial it hangs from the dial (`DIAL_FOOT`). Departure (cook rounds 17 and 18): 28 px,
 * from round 12's 12 and round 17's 20, because on S02 the privacy words still read as sitting
 * close to the plinth edge; the pill keeps its 20 px step under them and still ends inside the
 * dock zone.
 */
const FLAT_STEP = 28;
/**
 * Departure (cook round 15, lead decision): on the dial (S14, S14b) the privacy words hang a
 * fixed step under the dial, not on the dock row (round 14), where they floated 95 px under it.
 * `DIAL_FOOT` is the lowest point the dial draws, the tip of its notch, measured at y 648 on
 * round 14's S14 and S14b (the 25 degree dial camera; the ring's own foot is at 623). The
 * notch is the lowest mark at every yaw, so the words clear the dial however it turns.
 */
/*
 * Cook round 23: 694, from 648. The door's dial camera stands lower and nearer (`VIEWS.dial`,
 * position (0, 4.988, 8.784), looking at 1.56), so the dial is about 42 px lower and its notch's
 * point ends at y 694 on S14 and S14b, measured on the render. The privacy words keep their
 * 28 px step under it (722 to 742), in the lower fifth the dial no longer leaves empty, and the
 * hint keeps its row under the instruction, about 23 px over the arch's apex (near 195).
 */
export const DIAL_FOOT = DOOR.dialFoot;
/**
 * Departure (cook round 18): 28 px, from round 15's 12, where the words touched the pointer's tip on S14b.
 * Cook round 27 keeps it: round 26 stood the hint and the privacy words together under the dial and lost S14 side by side.
 */
const DIAL_STEP = 28;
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

/**
 * Departure (cook round 18, lead decision): the title of a step on the way to an answer (S02,
 * S09, S10, S14, S23 to S25) is set in the question's class, 22 px at 700 (`.tq-question`), the
 * class of frame Q's question, where section 5 set it as a Line (20 px at 600) and a critic read
 * the weight shifting from step to step. Question and instruction take one class, a verdict's
 * key phrase the other.
 */
const INSTRUCTION = rows(SECOND_ROW, 'question');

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

/**
 * Cook round 19 (lead decision): S02 marks where the code goes with four quiet corners inside the
 * door's opening and no words. The box is placed from the stage targets: as wide as the looking
 * opening less `SCAN_INSET` a side, so the corners stand clear of the leaves at 88 degrees, and
 * from `SCAN_DROP` under the doorway's spring line down, 4 high for every 5 across, which holds
 * a code held up to the door (the stand-in's label lands at about x 142 to 248, y 412 to 496).
 * `arm` is each corner's reach along an edge and `radius` its round.
 * Departure (cook round 22, lead decision): the corners read as a scanner frame, not as thin
 * brackets: 22 px arms (round 19: 16), a 3.5 px stroke (2.5) with round ends, a 6 px round (5),
 * Porcelain at 85% (55%, `.tq-scan`). Both critics still found round 21's corners hard to see
 * over the camera image. The box is unchanged.
 */
const SCAN_INSET = 12;
const SCAN_DROP = 4;
const SCAN_WIDTH = DOOR.lookingOpening - 2 * SCAN_INSET;
const SCAN_TOP = DOOR.doorwaySpring + SCAN_DROP;
export const SCAN = {
  box: { left: CENTRE_X - SCAN_WIDTH / 2, right: CENTRE_X + SCAN_WIDTH / 2, top: SCAN_TOP, bottom: SCAN_TOP + (SCAN_WIDTH * 4) / 5 },
  arm: 22,
  radius: 6,
  stroke: 3.5,
} as const;

/** The two slots of a dock row that holds two pills and no chip (S02's gate, S17, S26): Back on the right half, the other way on from the left gutter. */
export const DOCK = {
  right: DONE,
  left: { left: FRAME.gutter, top: DONE.top, bottom: DONE.bottom },
} as const;

/**
 * Frame Q's line zone as drawn, inside the contract's 96 to 192 (cook round 11).
 *
 * The question leads, from the zone's top, on its own balanced lines, set 26 apart instead of
 * 28, the leading a 22 px two-line heading wants anyway. Under it, bound to it, the product name
 * (S03, Body in Mist). The group is centred on the axis with nothing beside it: the ear stands in
 * the top bar (`EAR`). Cook round 40: the draft line stands in the foot (`DRAFT_FOOT`).
 */
const QUESTION_LEADING = TYPE_SET.question.size + 4;
const QUESTION_ROWS = QUESTION_LEADING * QUESTION.question.lines;
/**
 * Departure (cook rounds 15, 17 and 18, lead decisions): the rows of frame Q. The question box
 * stands at one y on every question screen (round 17's lock), so its last baseline (the only one
 * of a one-line question, which stands on its second row) lands at the same y on S03, S12, S12b
 * and S19. Round 18 builds it on the header rhythm of every verdict (a 3 px step): on S03 the
 * draft line stands on the draft row (y 175 to 189), the product name 3 px over it and
 * bound to the question `QUESTION_AIR` under it, so the question's lines and the name read as
 * one headline with one step between rows, and the draft line stands apart from them by a little
 * more. The question box is placed for that tallest header, so it starts at y 98 (round 17: 94).
 * With no product name (S12, S19) the draft line stands the same 3 px under the question
 * and not on the draft row (round 17 left the product name's empty row between them, about 32 px
 * of air, and the draft line drifted toward the door).
 *
 * Cook round 19 (lead decision): with no product name the question too ends 3 px over the
 * draft row, so the draft line stands on the draft row on every question screen, about 12 px
 * over the arch (round 18 left the question box at the S03 y, so on S12 and S19 the header ended
 * about 35 px over the door with the gap above the arch and not between the rows). The question
 * box of S12, S12b and S19 is lower than S03's by the name's row.
 *
 * Cook round 40 (lead decision): the draft line leaves the header for the foot and every row keeps
 * its y: the product name, or the question with no name, ends on `HEAD_FOOT`, where it ended over
 * the draft row, and the draft row is air over the arch.
 */
const QUESTION_AIR = 2;
const SUBJECT_BOX = TYPE_SET.body.line;
const SUBJECT_ROW: Span = { top: HEAD_FOOT - SUBJECT_BOX, bottom: HEAD_FOOT };
const ASKED_QUESTION: Span = { top: SUBJECT_ROW.top - QUESTION_AIR - QUESTION_ROWS, bottom: SUBJECT_ROW.top - QUESTION_AIR };
const ASKED_ALONE_QUESTION: Span = { top: HEAD_FOOT - QUESTION_ROWS, bottom: HEAD_FOOT };

export const ASKED = {
  leading: QUESTION_LEADING,
  withSubject: {
    question: ASKED_QUESTION,
    subject: SUBJECT_ROW,
  },
  alone: {
    question: ASKED_ALONE_QUESTION,
  },
} as const;

/**
 * Departure (cook rounds 11, 12, 17 and 18): the two answers are two tiles that stand
 * `ANSWER_AIR` under the plinth (it ends at 662), in the thumb's reach, each with its label
 * `LABEL_STEP` under it, the label's foot on the dock zone's foot (810). Round 18 stands the
 * tiles 30 px under the plinth (round 17: 22), so 8 to 12 px of Ink part them from the plinth's
 * floor shadow, and closes the label step from 6 to 4. Round 19 (lead decision): 26 px, so each
 * tile is about 100 px tall (98) and still stands 8 to 12 px of Ink clear of the floor shadow,
 * which ends near y 680 under the plinth. Round 20 (lead decision): both critics read the tiles
 * as crowding the plinth, so they stand 34 px under it, 16 px of Ink clear of the floor shadow
 * (the lead asked for 14 or more), and the room comes out of the tile, 90 px tall, and not out
 * of the label step.
 * Round 17 (lead decision) draws the tiles larger and wider toward the margins, as the
 * reference's two cards are: each runs from a gutter to `ANSWER_GAP / 2` short of the axis
 * (164 by `ANSWER_TALL`, from section 5's 88 by 88 sockets centred 176 apart and round 16's
 * centred 152 apart), so the pair spans the same column as the foot of a verdict. Each answer's
 * picture (`ANSWER_GLYPH`) stands in the middle of its tile with a margin of Slate round it.
 */
/*
 * Departure (cook round 22, lead decision): one tile is one target, as the reference's cards
 * are. Each label stands inside its tile under the picture, where rounds 17 to 21 set it 4 px
 * under the tile, and both critics read the label and what it names as two things. The tile
 * keeps the footprint of round 21's tile and label (34 px under the plinth to the dock zone's
 * foot, 114 tall, 164 wide), so the plinth gap does not change and the label takes the air the
 * picture had round it (`.tq-socket`). The pictures keep their round 18 and 20 sizes.
 */
/*
 * Cook round 28 (lead decision): the plinth stands 8 lower (it ends at 670). The tiles keep their 34 px under it and their
 * foot on the dock zone's foot, which cannot move into the safe area, so each tile is 106 tall, 8 shorter.
 */
/*
 * Departure (cook round 29, lead decision): round 28's 106 px tile set the labels of S12 7 px over the tile's foot and
 * both critics read them as cramped. The tile takes 6 px back from the gap over it, 28 px under the plinth (26 or more;
 * 18 px of Ink clear of the floor shadow), and is 112 tall, so each label stands 10 px or more over the foot again
 * (round 27's figures); a pose also gives the group 4 px of the air over its head (`.tq-socket`).
 */
/*
 * Departure (cook round 40, lead decision): the draft line stands over the tiles (`DRAFT_FOOT`), and
 * the tiles stand `DRAFT_STEP` under its row, about 9 px of ink under its baseline. Each tile keeps
 * its foot on the dock zone's foot, so it is 108 tall, 4 shorter than round 29's (28 px under the
 * plinth); a pose gives the group 6 px of the air over its head (`.tq-socket`, round 29: 4), so its
 * label keeps about 10 px over the tile's foot.
 */
const ANSWER_AIR = DRAFT_FOOT.bottom + DRAFT_STEP - DOOR.plinthFront.bottom;
const ANSWER_GAP = 14;
const ANSWER_TALL = ZONES.dock.bottom - (DOOR.plinthFront.bottom + ANSWER_AIR);
export const ANSWER_TILE = { width: (LINE_WIDTH - ANSWER_GAP) / 2, height: ANSWER_TALL, gap: ANSWER_GAP } as const;
/** The answer's picture, on the 24 px grid of the glyphs at this size. */
export const ANSWER_GLYPH = 60;
/**
 * Cook round 18 (lead decision): the two poses of S12 are drawn about 15% larger, so the figures
 * read at arm's length (69). Round 19 drew them about 30% over that (84) and lost. Round 20 (lead
 * decision): round 18's figures about 15% over round 18's box, 79 (69 by 1.15 is 79.35), so the
 * upright one stands about 65 px tall (round 20: in the 90 px tile; round 22: over its label in the 114 px tile).
 */
export const ANSWER_POSE = 79;

/** A tile and the label inside it are one control: its box is the tile, on the side of the axis `socket` stands on. */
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
  line: INSTRUCTION,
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
 * S09 as drawn. "Film this prayer" is the screen's title, set in the line zone as every
 * instruction is, and it names the three counts under the door.
 *
 * Departure (cook round 23, lead decision): the three stair stacks are three separate tiles, as
 * frame Q's answers are (Slate, the 1 px Line edge, one footprint and one fill until one is
 * pressed), where rounds 10 to 22 seated them in one outlined control 192 px wide and both
 * critics read the three as one unclear picture. The tiles span the column `STAIR_GAP` apart
 * (about 105 px each), `STAIRS_AIR` under the plinth (it ends at 662; its floor shadow ends near
 * 682). Each stack stands on one baseline in its tile, drawn larger than round 16's
 * (`START.seat`), with no numeral (L15).
 *
 * "Already prayed" is still the lesser action, on the axis on the dock zone's foot: its words in
 * Mist, now in a quiet outline on the Line edge drawn `PRAYED_DRAWN` tall and as wide as its
 * words, the citation chip's look, with a 44 px target (rounds 18 to 22 drew the words alone
 * and both critics could not tell they were pressable).
 *
 * Cook round 27 keeps these numbers: round 26's larger stacks in shorter tiles from the floor
 * shadow, with 24 px over "Already prayed", lost S09 to them side by side.
 */
/*
 * Cook round 28 (lead decision): the plinth stands 8 lower. The tiles keep their 26 px under it and their 12 px over
 * "Already prayed", which keeps its row on the dock zone's foot, so each tile is 58 tall, 8 shorter.
 */
/*
 * Departure (cook round 29, lead decision): round 28's 58 px tiles set the stack of four 7 px under the tile's top. The
 * tiles take 6 px back from the gap over them, 20 px under the plinth (20 or more), and are 64 tall; the tallest stack
 * stands `STAIR_HEAD` under the tile's top edge, round 27's 11, and the three keep one baseline 9 px over the foot.
 */
const STAIRS_AIR = 20;
const STAIR_HEAD = 11;
const STAIR_GAP = 14;
const PRAYED_DRAWN = 36;
const PRAYED_HIT: Span = { top: ZONES.dock.bottom - LIMITS.minTouch, bottom: ZONES.dock.bottom };
const PRAYED: Box = { left: FRAME.gutter, right: RIGHT_EDGE, top: PRAYED_HIT.top + (LIMITS.minTouch - PRAYED_DRAWN) / 2, bottom: PRAYED_HIT.bottom - (LIMITS.minTouch - PRAYED_DRAWN) / 2 };
const STAIRS_TOP = DOOR.plinthFront.bottom + STAIRS_AIR;
const STAIRS_BOTTOM = PRAYED_HIT.top - 12;
const STAIRS: Box = { left: FRAME.gutter, right: RIGHT_EDGE, top: STAIRS_TOP, bottom: STAIRS_BOTTOM };

export const START = {
  title: SENSE.instruction,
  stairs: STAIRS,
  gap: STAIR_GAP,
  prayed: PRAYED,
  prayedHit: LIMITS.minTouch,
  /**
   * Departure (cook round 23, lead decision): the stacks drawn larger in their own tiles. Every
   * stack stands on the same `base` px bottom bar (60, from round 16's 48, section 5's widest)
   * and rises `bar` px a step with no gap, so a stack of n is a staircase of n even treads, each
   * `base / n` wide: 22, 33 and 44 px tall for two, three and four, centred in a 66 px tile
   * (cook round 29: the tallest `head` under the top edge of a 64 px tile). `radius` is each tile's corner.
   */
  seat: { radius: 20, base: 60, bar: 11, head: STAIR_HEAD },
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
/**
 * Round 18 (lead decision): the door stands in y 112 to 500, 21 px under the top bar, and the
 * slab's edge 28 px under the plinth's foot, so the plinth's floor shadow lies whole on the Ink
 * and the sheet starts below it (round 17's 12 px step cut the shadow).
 */
/**
 * Round 19 (lead decision): the slab's edge 16 px under the plinth's foot, so the door stands
 * whole over the sheet with a short step of Ink between them, and the sheet, which now casts a
 * soft shadow up its top edge (slab.css), reads as a raised card and not as a slab far under it.
 */
const SOURCE_DOOR_TOP = 112;
const SOURCE_DOOR_FOOT = 500;
const SOURCE_SEAT = 16;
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
