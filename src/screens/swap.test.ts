/**
 * The parts of a swap (src/screens/swap.ts), on the boxes the screens are really placed in
 * (src/screens/targets.ts), so the cases are the app's own swaps and not shapes made up for the rule.
 */
import { describe, expect, it } from 'vitest';
import { QUIET_MOTION_MS } from '../contract';
import { DOOR, FRAME, QUESTION, type Box } from '../contract/stage';
import { MOTION } from './motion';
import { planSwap, type Coming, type Going, type Seat } from './swap';
import { ASKED, DRAFT_ROW, FOOT_CHIP, FOOT_OUT, HOME_LABEL, HOME_PILL, VERDICT_HEAD, answerBox } from './targets';

const COLUMN = { left: FRAME.gutter, right: FRAME.width - FRAME.gutter };

interface Piece {
  readonly name: string;
  readonly seat: Seat;
}

const piece = (name: string, box: Box, kind: string, ink: string, more: Partial<Seat> = {}): Piece => ({ name, seat: { ...box, kind, ink, surface: false, pressed: false, ...more } });
const row = (span: { readonly top: number; readonly bottom: number }): Box => ({ ...COLUMN, ...span });
const labelBox = (i: number): Box => {
  const x = DOOR.roundels[i]?.x ?? 0;
  return { left: x - HOME_LABEL.width / 2, right: x + HOME_LABEL.width / 2, top: HOME_LABEL.hit.top, bottom: HOME_LABEL.hit.bottom };
};

const DRAFT = 'Draft. No scholar has reviewed this.';
const tile = (name: string, box: Box, ink: string, more: Partial<Seat> = {}): Piece => piece(name, answerBox(box), 'BUTTON tq-at tq-socket', ink, { surface: true, ...more });

const firstQuestion = (pressed: 'hollow' | 'solid' | null): readonly Piece[] => [
  piece('question', row(ASKED.alone.question), 'H1 tq-at tq-question', 'Salam said, then the doubt came?'),
  piece('draft', row(DRAFT_ROW), 'P tq-at tq-small', DRAFT),
  tile('hollow', QUESTION.hollowSocket, 'Still praying', { pressed: pressed === 'hollow' }),
  tile('solid', QUESTION.solidSocket, 'After salam', { pressed: pressed === 'solid' }),
];
const secondQuestion: readonly Piece[] = [
  piece('question', row(ASKED.alone.question), 'H1 tq-at tq-question', 'Sure you missed something?'),
  piece('draft', row(DRAFT_ROW), 'P tq-at tq-small', DRAFT),
  tile('hollow', QUESTION.hollowSocket, 'Not sure'),
  tile('solid', QUESTION.solidSocket, 'Sure, or other'),
];
const home = (pressed: number | null): readonly Piece[] => [
  ...['Food', 'Prayer', 'Qibla'].map((word, i) => piece(word, labelBox(i), 'BUTTON tq-at tq-label', word, { pressed: pressed === i })),
  piece('sources', row(HOME_PILL), 'DIV tq-at tq-row-centre', 'Draft sources', { surface: true }),
];
const verdict = (pressed: boolean): readonly Piece[] => [
  piece('key', row(VERDICT_HEAD.key), 'H1 tq-at tq-fit tq-key', 'Ask in person.'),
  piece('draft', row(DRAFT_ROW), 'P tq-at tq-small', DRAFT),
  piece('chip', FOOT_CHIP, 'BUTTON tq-chip tq-cite tq-small tq-at tq-foot', 'Mukhtasar', { surface: true }),
  piece('done', FOOT_OUT, 'BUTTON tq-at tq-pill tq-body tq-foot is-primary', 'Done', { surface: true, pressed }),
];

interface Planned {
  readonly going: Readonly<Record<string, Going>>;
  readonly coming: Readonly<Record<string, Coming>>;
  readonly clearMs: number;
}

function plan(going: readonly Piece[], coming: readonly Piece[], quiet = false): Planned {
  const made = planSwap(going.map((p) => p.seat), coming.map((p) => p.seat), quiet);
  const named = <T>(pieces: readonly Piece[], parts: readonly T[]): Record<string, T> => Object.fromEntries(pieces.map((p, i) => [p.name, parts[i] as T]));
  return { going: named(going, made.going), coming: named(coming, made.coming), clearMs: made.clearMs };
}

const OUT = MOTION.textOutMs;
const HOLD = MOTION.pressHoldMs;

describe('a question answered, and the next one asked', () => {
  const swap = plan(firstQuestion('solid'), secondQuestion);

  it('leaves the draft line where it is: the same line on both screens does not blink', () => {
    expect(swap.going.draft).toEqual({ part: 'gone' });
    expect(swap.coming.draft).toEqual({ part: 'stay' });
  });

  it('holds both tiles: their surfaces stand from the first frame and only their pictures change', () => {
    expect(swap.coming.hollow?.part).toBe('stand');
    expect(swap.coming.solid?.part).toBe('stand');
  });

  it('brings a picture onto its tile only when the old one is off it, so two are never seen at once', () => {
    expect(swap.going.hollow).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.hollow).toEqual({ part: 'stand', waitMs: OUT });
  });

  it('lets the answer that was picked leave last, and what takes its place waits for it', () => {
    expect(swap.going.solid).toEqual({ part: 'off', waitMs: HOLD });
    expect(swap.coming.solid).toEqual({ part: 'stand', waitMs: HOLD + OUT });
    expect(swap.clearMs).toBe(HOLD + OUT);
  });

  it('brings the new question in after the old one has left its rows', () => {
    expect(swap.going.question).toEqual({ part: 'out', waitMs: 0 });
    expect(swap.coming.question).toEqual({ part: 'in', waitMs: OUT });
  });

  it('never shows nothing: at every moment a piece of one screen or the other is whole', () => {
    // The draft line stays, so there is no frame without words, which the old swap had near 100 ms.
    expect(Object.values(swap.coming).some((part) => part.part === 'stay')).toBe(true);
  });
});

describe('Home to a question', () => {
  it('starts the question at once in the rows Home left empty, while the labels are still leaving', () => {
    const swap = plan(home(null), firstQuestion(null));
    expect(swap.coming.question).toEqual({ part: 'in', waitMs: 0 });
    expect(swap.coming.draft).toEqual({ part: 'in', waitMs: 0 });
  });

  it('keeps the tiles back until the labels and the chip they would cover have left', () => {
    const swap = plan(home(null), firstQuestion(null));
    expect(swap.coming.hollow).toEqual({ part: 'in', waitMs: OUT });
    expect(swap.coming.solid).toEqual({ part: 'in', waitMs: OUT });
  });

  it('holds the label that was pressed while the other two go', () => {
    const swap = plan(home(1), firstQuestion(null));
    expect(swap.going.Food).toEqual({ part: 'out', waitMs: 0 });
    expect(swap.going.Prayer).toEqual({ part: 'out', waitMs: HOLD });
    expect(swap.going.Qibla).toEqual({ part: 'out', waitMs: 0 });
  });
});

describe('a question closed for Home', () => {
  // The close control is in the top bar, outside the words, so no piece of the question is the pressed one.
  const swap = plan(firstQuestion(null), home(null));

  it('takes the tiles away first, and brings the labels to the place they leave', () => {
    expect(swap.going.hollow).toEqual({ part: 'out', waitMs: 0 });
    expect(swap.going.solid).toEqual({ part: 'out', waitMs: 0 });
    expect(swap.coming.Prayer).toEqual({ part: 'in', waitMs: OUT });
    expect(swap.coming.sources).toEqual({ part: 'in', waitMs: OUT });
  });

  it('keeps the question, which is in the way of nothing, until the labels are arriving: there is no moment without words', () => {
    expect(swap.going.question).toEqual({ part: 'out', waitMs: OUT });
    expect(swap.going.draft).toEqual({ part: 'out', waitMs: OUT });
    expect(swap.clearMs).toBe(2 * OUT);
  });

  it('is over within the time the leaving screen is kept', () => {
    expect(swap.clearMs).toBeLessThanOrEqual(MOTION.pressHoldMs + MOTION.textOutMs);
  });
});

describe('which screen is drawn on top', () => {
  it('is the leaving one where a surface holds under it, and the arriving one everywhere else', () => {
    expect(planSwap(firstQuestion('solid').map((p) => p.seat), secondQuestion.map((p) => p.seat), false).held).toBe(true);
    expect(planSwap(home(1).map((p) => p.seat), firstQuestion(null).map((p) => p.seat), false).held).toBe(false);
    expect(planSwap(firstQuestion(null).map((p) => p.seat), home(null).map((p) => p.seat), false).held).toBe(false);
  });
});

const overlap = (a: Seat, b: Seat): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('unlike things', () => {
  it('are never drawn over each other: a new piece starts no sooner than every old piece in its place has gone', () => {
    const swaps: readonly (readonly [readonly Piece[], readonly Piece[]])[] = [
      [home(null), firstQuestion(null)],
      [home(1), firstQuestion(null)],
      [firstQuestion('solid'), secondQuestion],
      [firstQuestion('hollow'), home(null)],
      [verdict(true), home(null)],
      [home(null), verdict(false)],
    ];
    for (const [going, coming] of swaps) {
      const made = planSwap(going.map((p) => p.seat), coming.map((p) => p.seat), false);
      coming.forEach((next, c) => {
        const part = made.coming[c];
        if (part === undefined || part.part === 'stay') return;
        going.forEach((old, g) => {
          const leaves = made.going[g];
          if (leaves === undefined || leaves.part === 'gone' || !overlap(old.seat, next.seat)) return;
          expect(part.waitMs, `${next.name} over ${old.name}`).toBeGreaterThanOrEqual(leaves.waitMs + OUT);
        });
      });
    }
  });

  it('do not pass for the same piece: a label and a tile in one place are both swapped', () => {
    const box = answerBox(QUESTION.hollowSocket);
    const swap = plan([piece('old', box, 'BUTTON tq-at tq-label', 'Food')], [piece('new', box, 'BUTTON tq-at tq-socket', 'Food', { surface: true })]);
    expect(swap.going.old).toEqual({ part: 'out', waitMs: 0 });
    expect(swap.coming.new).toEqual({ part: 'in', waitMs: OUT });
  });
});

describe('a pressed control', () => {
  it('is never taken away at once, even where the next screen draws the same one in its place', () => {
    const before = [piece('back', FOOT_OUT, 'BUTTON tq-at tq-pill', 'Back', { surface: true, pressed: true })];
    const after = [piece('back', FOOT_OUT, 'BUTTON tq-at tq-pill', 'Back', { surface: true })];
    const swap = plan(before, after);
    expect(swap.going.back).toEqual({ part: 'off', waitMs: HOLD });
    expect(swap.coming.back?.part).toBe('stand');
  });
});

describe('a quiet swap (L13, reduced motion)', () => {
  it('is the one dissolve: nothing waits, nothing is held back, and it is over in 150 ms', () => {
    const swap = plan(verdict(true), home(null), true);
    for (const part of Object.values(swap.going)) expect(part).toEqual({ part: 'out', waitMs: 0 });
    for (const part of Object.values(swap.coming)) expect(part.part === 'stay' || part.waitMs === 0).toBe(true);
    expect(swap.clearMs).toBe(QUIET_MOTION_MS);
  });

  it('still lets a shared piece stand', () => {
    const swap = plan(firstQuestion(null), secondQuestion, true);
    expect(swap.coming.draft).toEqual({ part: 'stay' });
  });

  it('turns a held surface inside the same 150 ms: the old words off it in the first half, the new on in the second', () => {
    const swap = plan(firstQuestion('solid'), secondQuestion, true);
    const half = QUIET_MOTION_MS / 2;
    // The pressed tile is not held back here: nothing leaves last in a quiet swap.
    expect(swap.going.solid).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.solid).toEqual({ part: 'stand', waitMs: half });
    expect(swap.coming.hollow).toEqual({ part: 'stand', waitMs: half });
    // The new words have the rest of the 150 ms and no more.
    expect(half + half).toBe(QUIET_MOTION_MS);
    expect(swap.clearMs).toBeLessThanOrEqual(QUIET_MOTION_MS);
  });
});
