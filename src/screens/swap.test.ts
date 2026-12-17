/**
 * The parts of a swap (src/screens/swap.ts), on the boxes the screens are really placed in
 * (src/screens/targets.ts), so the cases are the app's own swaps and not shapes made up for the rule.
 */
import { describe, expect, it } from 'vitest';
import { QUIET_MOTION_MS } from '../contract';
import { DOOR, FRAME, QUESTION, type Box } from '../contract/stage';
import { MOTION } from './motion';
import { LAP_MS, heldAfter, layerKey, leavingMs, planSwap, seatSwap, type Coming, type Going, type Held, type Seat, type SwapPlan } from './swap';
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
/** The source view: one sheet over the lower part of the frame, Home's labels and chip under it. */
const sheet = (ink: string): readonly Piece[] => [piece('sheet', { left: 0, right: FRAME.width, top: QUESTION.hollowSocket.top - 300, bottom: FRAME.height }, 'SECTION tq-slab', ink, { surface: true })];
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
const HALF = QUIET_MOTION_MS / 2;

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

  it('brings a picture onto its tile as the old one goes off it, one lap before it is gone', () => {
    expect(swap.going.hollow).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.hollow).toEqual({ part: 'stand', waitMs: OUT - LAP_MS });
  });

  it('lets the answer that was picked leave last, and what takes its place waits for it', () => {
    expect(swap.going.solid).toEqual({ part: 'off', waitMs: HOLD });
    expect(swap.coming.solid).toEqual({ part: 'stand', waitMs: HOLD + OUT - LAP_MS });
    expect(swap.clearMs).toBe(HOLD + OUT);
  });

  it('brings the new question in as the old one leaves its rows', () => {
    expect(swap.going.question).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.question).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
  });
});

describe('Home to a question', () => {
  it('starts the question at once in the rows Home left empty, while the labels are still leaving', () => {
    const swap = plan(home(null), firstQuestion(null));
    expect(swap.coming.question).toEqual({ part: 'in', waitMs: 0 });
    expect(swap.coming.draft).toEqual({ part: 'in', waitMs: 0 });
  });

  it('keeps the tiles back until the labels and the chip they would cover are a lap from gone', () => {
    const swap = plan(home(null), firstQuestion(null));
    expect(swap.coming.hollow).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
    expect(swap.coming.solid).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
  });

  it('holds the label that was pressed while the other two go', () => {
    const swap = plan(home(1), firstQuestion(null));
    expect(swap.going.Food?.part === 'gone' ? null : swap.going.Food?.waitMs).toBe(0);
    expect(swap.going.Prayer?.part === 'gone' ? null : swap.going.Prayer?.waitMs).toBe(HOLD);
    expect(swap.going.Qibla?.part === 'gone' ? null : swap.going.Qibla?.waitMs).toBe(0);
    expect(swap.clearMs).toBe(HOLD + OUT);
  });
});

describe('a question closed for Home', () => {
  // The close control is in the top bar, outside the words, so no piece of the question is the pressed one.
  const swap = plan(firstQuestion(null), home(null));

  it('takes the whole question away at once, and brings the labels to the place the tiles leave', () => {
    for (const part of Object.values(swap.going)) expect(part.part === 'gone' ? null : part.waitMs).toBe(0);
    expect(swap.coming.Prayer).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
    expect(swap.coming.sources).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
    expect(swap.clearMs).toBe(OUT);
  });
});

describe('the source view closed for Home', () => {
  it('fades the sheet off Home, whose pieces all stand under it and start a lap before it is gone', () => {
    const swap = plan(sheet('Prayer entry'), home(null));
    expect(swap.going.sheet).toEqual({ part: 'off', waitMs: 0 });
    for (const part of Object.values(swap.coming)) expect(part).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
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

/** The app's own swaps, each as the screen that leaves and the screen that arrives. */
const SWAPS: readonly (readonly [string, readonly Piece[], readonly Piece[]])[] = [
  ['Home to a question', home(null), firstQuestion(null)],
  ['Home to a question by its label', home(1), firstQuestion(null)],
  ['a question answered', firstQuestion('solid'), secondQuestion],
  ['a question closed', firstQuestion(null), home(null)],
  ['a question answered into Home', firstQuestion('hollow'), home(null)],
  ['a verdict left', verdict(true), home(null)],
  ['Home to a verdict', home(null), verdict(false)],
  ['the source view closed', sheet('Prayer entry'), home(null)],
  ['the source view turned to another topic', sheet('Prayer entry'), sheet('The ruleset')],
  ['Home in the other language', home(null), home(null).map((p) => ({ ...p, seat: { ...p.seat, ink: `${p.seat.ink} (ms)` } }))],
];

/** One coordinate of a cubic curve from 0 to 1 with inner control values `a` and `b`, at its parameter `t`. */
const along = (a: number, b: number, t: number): number => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;

/** `cubic-bezier(0.2, 0, 0, 1)`, the curve words come in on (styles/motion.css), at time `x` from 0 to 1. */
function wordsIn(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (along(0.2, 0, mid) < x) low = mid;
    else high = mid;
  }
  return along(0, 1, (low + high) / 2);
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * How much of each piece is seen `t` ms into a swap, as the stylesheet draws the parts (styles/motion.css, whose
 * times src/screens/styles.test.ts holds to these): a leaving piece fades out linearly, an arriving one comes in on
 * the words' curve, and in a quiet swap everything is linear inside the 150 ms.
 */
function seen(made: SwapPlan, quiet: boolean, t: number): { readonly going: readonly number[]; readonly coming: readonly number[] } {
  const going = made.going.map((part) => {
    if (part.part === 'gone') return 0;
    const lasts = quiet ? (part.part === 'off' ? HALF : QUIET_MOTION_MS) : OUT;
    return clamp(1 - (t - part.waitMs) / lasts);
  });
  const coming = made.coming.map((part) => {
    if (part.part === 'stay') return 1;
    return quiet ? clamp((t - part.waitMs) / (QUIET_MOTION_MS - part.waitMs)) : wordsIn((t - part.waitMs) / MOTION.textInMs);
  });
  return { going, coming };
}

/** Under this share of its value a word is not read (the motion review counts a frame as wordless under it). */
const UNREAD = 0.05;
/** At this share and over, a word is read. */
const READ = 0.15;

describe('every swap of the app, ms by ms', () => {
  for (const quiet of [false, true]) {
    for (const [name, going, coming] of SWAPS) {
      const made = planSwap(going.map((p) => p.seat), coming.map((p) => p.seat), quiet);
      const title = `${name}${quiet ? ', as the one dissolve' : ''}`;

      it(`${title}: never a moment with no words`, () => {
        for (let t = 0; t <= made.clearMs + MOTION.textInMs; t += 1) {
          const now = seen(made, quiet, t);
          expect(Math.max(...now.going, ...now.coming), `at ${t} ms`).toBeGreaterThanOrEqual(UNREAD);
        }
      });

      it(`${title}: never an old piece and a new one read in one place`, () => {
        for (let t = 0; t <= made.clearMs + MOTION.textInMs; t += 1) {
          const now = seen(made, quiet, t);
          going.forEach((old, g) => {
            coming.forEach((next, c) => {
              if (!overlap(old.seat, next.seat) || made.coming[c]?.part === 'stay') return;
              const both = Math.min(now.going[g] ?? 0, now.coming[c] ?? 0);
              expect(both, `${old.name} under ${next.name} at ${t} ms`).toBeLessThan(READ);
            });
          });
        }
      });

      it(`${title}: over within the time the leaving screen is kept`, () => {
        expect(made.clearMs).toBeLessThanOrEqual(leavingMs(quiet));
        // Reduced motion makes a swap quiet without the model asking for the dissolve: the layer is then kept the plain time.
        if (quiet) expect(made.clearMs).toBeLessThanOrEqual(leavingMs(false));
      });
    }
  }
});

describe('unlike things', () => {
  it('do not pass for the same piece: a label and a tile in one place are both swapped', () => {
    const box = answerBox(QUESTION.hollowSocket);
    const swap = plan([piece('old', box, 'BUTTON tq-at tq-label', 'Food')], [piece('new', box, 'BUTTON tq-at tq-socket', 'Food', { surface: true })]);
    expect(swap.going.old).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.new).toEqual({ part: 'in', waitMs: OUT - LAP_MS });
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
  it('is the one dissolve: nothing is held back, nothing starts after the first half, and it is over in 150 ms', () => {
    const swap = plan(verdict(true), home(null), true);
    for (const part of Object.values(swap.going)) expect(part.part === 'gone' ? null : part.waitMs).toBe(0);
    for (const part of Object.values(swap.coming)) expect(part.part === 'stay' ? 0 : part.waitMs).toBeLessThan(HALF);
    expect(swap.clearMs).toBe(QUIET_MOTION_MS);
  });

  it('still lets a shared piece stand', () => {
    const swap = plan(firstQuestion(null), secondQuestion, true);
    expect(swap.coming.draft).toEqual({ part: 'stay' });
  });

  it('turns a held surface inside the same 150 ms: the old words off it in the first half, the new on in the rest', () => {
    const swap = plan(firstQuestion('solid'), secondQuestion, true);
    // The pressed tile is not held back here: nothing leaves last in a quiet swap.
    expect(swap.going.solid).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.solid).toEqual({ part: 'stand', waitMs: HALF - LAP_MS });
    expect(swap.coming.hollow).toEqual({ part: 'stand', waitMs: HALF - LAP_MS });
    expect(swap.clearMs).toBeLessThanOrEqual(QUIET_MOTION_MS);
  });

  it('gives a place to one text at a time: the chip of Home has the first half, the chip of the answer that comes there the rest', () => {
    // A sealed repeat opened from Home. The two chips are unlike pieces in one place, and a plain cross-dissolve printed the one over the other.
    const swap = plan(home(null), verdict(false), true);
    expect(swap.going.sources).toEqual({ part: 'off', waitMs: 0 });
    expect(swap.coming.chip).toEqual({ part: 'in', waitMs: HALF - LAP_MS });
    // What comes to a free place has the whole 150 ms.
    expect(swap.coming.key).toEqual({ part: 'in', waitMs: 0 });
  });
});

describe('what is written for a swap', () => {
  const going = firstQuestion('solid').map((p) => p.seat);
  const coming = verdict(false).map((p) => p.seat);

  it('is the plan, part by part, for every screen but an arriving verdict', () => {
    const next = secondQuestion.map((p) => p.seat);
    const made = planSwap(going, next, false);
    const seating = seatSwap(going, next, { dissolve: false, reducedMotion: false, verdict: false });
    expect(seating.mode).toBe('plain');
    expect(seating.over).toBe(made.held);
    expect(seating.going.map((mark) => mark.part)).toEqual(made.going.map((part) => part.part));
    expect(seating.coming?.map((mark) => mark.part)).toEqual(made.coming.map((part) => part.part));
    expect(seating.coming?.[3]).toEqual({ part: 'stand', waitMs: HOLD + OUT - LAP_MS });
    expect(seating.arrivalWaitMs).toBe(0);
  });

  it('leaves a verdict that arrives with motion its own arrival, which waits for the picked answer to be a lap from gone', () => {
    const seating = seatSwap(going, coming, { dissolve: false, reducedMotion: false, verdict: true });
    expect(seating.coming).toBeNull();
    expect(seating.going.map((mark) => mark.part)).toEqual(['out', 'out', 'out', 'out']);
    expect(seating.arrivalWaitMs).toBe(HOLD + OUT - LAP_MS);
  });

  it('has that arrival wait a lap less than the 80 ms where nothing was pressed in the words', () => {
    const seating = seatSwap(sheet('Prayer entry').map((p) => p.seat), coming, { dissolve: false, reducedMotion: false, verdict: true });
    expect(seating.arrivalWaitMs).toBe(OUT - LAP_MS);
  });

  it('seats a verdict piece by piece where the swap is quiet: the sealed repeat of L13, and every swap under reduced motion', () => {
    for (const kind of [
      { dissolve: true, reducedMotion: false, verdict: true },
      { dissolve: false, reducedMotion: true, verdict: true },
    ]) {
      const seating = seatSwap(going, coming, kind);
      expect(seating.mode).toBe('quiet');
      expect(seating.coming).not.toBeNull();
      expect(seating.arrivalWaitMs).toBe(0);
      // Nothing is held back in a quiet swap, the picked answer included.
      for (const mark of seating.going) expect(mark.waitMs).toBe(0);
    }
  });

  it('is plain only where neither the model nor the person asks for less', () => {
    expect(seatSwap(going, coming, { dissolve: false, reducedMotion: false, verdict: false }).mode).toBe('plain');
    expect(seatSwap(going, coming, { dissolve: true, reducedMotion: false, verdict: false }).mode).toBe('quiet');
    expect(seatSwap(going, coming, { dissolve: false, reducedMotion: true, verdict: false }).mode).toBe('quiet');
  });
});

describe('the time the leaving screen is kept', () => {
  it('is the hold of the pressed control and the 80 ms it then leaves in, or the 150 ms of the dissolve', () => {
    expect(leavingMs(false)).toBe(MOTION.pressHoldMs + MOTION.textOutMs);
    expect(leavingMs(true)).toBe(QUIET_MOTION_MS);
  });

  it('keeps a closing source sheet mounted for its descent alongside the returning door, and still 150 ms in a quiet dissolve', () => {
    expect(leavingMs(false, true)).toBe(MOTION.sourceOutMs);
    expect(MOTION.sourceOutMs).toBeGreaterThanOrEqual(280);
    expect(leavingMs(true, true)).toBe(QUIET_MOTION_MS);
  });
});

/** The key of the layer on show, and of the one leaving, as Screen.tsx gives them. A screen stands here as its swap key. */
const live = (held: Held<string>): string => layerKey(held.turn, held.key);
const leaving = (held: Held<string>): string | null => (held.previous === null ? null : layerKey(held.turn - 1, held.previous));

describe('the layers of a swap', () => {
  const start: Held<string> = { key: 'verdict', previous: null, turn: 0 };

  it('holds on to the screen that was showing, under the key it was drawn with, so it fades as it was', () => {
    const source = heldAfter(start, 'source', 'verdict', false);
    expect(source.previous).toBe('verdict');
    expect(leaving(source)).toBe(live(start));
    expect(live(source)).not.toBe(live(start));
  });

  it('changes nothing while the same screen is on show', () => {
    expect(heldAfter(start, 'verdict', 'verdict', false)).toBe(start);
  });

  it('draws a screen that is come back to while it is still leaving on a new layer, never the half-gone one', () => {
    // A verdict, its source view opened, and closed again before the verdict's words have left.
    const source = heldAfter(start, 'source', 'verdict', false);
    const back = heldAfter(source, 'verdict', 'source', false);
    expect(live(back)).not.toBe(leaving(source));
    expect(live(back)).not.toBe(live(start));
    // The source view leaves under the key it was drawn with.
    expect(leaving(back)).toBe(live(source));
  });

  it('holds nothing in a shot', () => {
    expect(heldAfter(start, 'source', 'verdict', true).previous).toBeNull();
  });
});
