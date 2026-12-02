/**
 * Where the DOM puts things. The numbers are the spec's own (section 5), typed here from the
 * spec and checked against what `place.ts` hands the stylesheet.
 */
import { describe, expect, it } from 'vitest';
import { DOOR, FRAME, HOME, LINE_WIDTH, PRAYER_START, QUESTION, SEALED, TOP_BAR, TYPE, VERDICT, ZONES } from '../contract/stage';
import { SCRIM_EDGE, at, centredAt, doorwayPoints, doorwayWindow, reach, rootVars, scrimVars } from './place';
import { ANSWER_LIFT, ASKED, DOCK, DOCK_GAP, DOCK_HALF, DOCK_LIFT, DOCK_LINE_AT, DOCK_ROW, DONE, EAR, HOME_LABEL, HOME_PILL, LENS, SENSE, START, TOP, VERDICT_DRAFT, answerBox } from './targets';

describe('rootVars', () => {
  const vars = rootVars();

  it('gives the stylesheet the reference frame and its assumed insets', () => {
    expect(vars['--fw']).toBe(390);
    expect(vars['--fh']).toBe(844);
    expect(vars['--ft']).toBe(47);
    expect(vars['--fb']).toBe(34);
    expect(vars['--gutter']).toBe(24);
  });

  it('gives it the type scale of section 3.2, with Small at 14 / 20 (cook round 9)', () => {
    const scale: readonly (readonly [string, number, number, number])[] = [
      ['key', 34, 38, 800], ['sealed', 30, 36, 800], ['question', 22, 28, 700], ['line', 20, 26, 600],
      ['lead', 17, 22, 500], ['body', 15, 20, 500], ['small', 14, 20, 600], ['arabic', 26, 44, 600],
    ];
    for (const [name, size, line, weight] of scale) {
      expect([vars[`--${name}-size`], vars[`--${name}-line`], vars[`--${name}-weight`]], name).toEqual([size, line, weight]);
    }
    expect(vars['--lead-strong']).toBe(600);
    expect(vars['--body-strong']).toBe(600);
  });

  it('builds the top panel with the eased stops that keep it from reading as a bar, solid to the canvas edge (cook round 13)', () => {
    const panel = String(vars['--panel-top']);
    expect(panel.startsWith('linear-gradient(to bottom, rgb(var(--ink-rgb) / 1) 0, rgb(var(--ink-rgb) / 1) calc(var(--oy) + 180 * var(--u)), ')).toBe(true);
    for (const [opacity, y] of [[0.8, 192], [0.62, 208], [0.35, 228], [0.12, 252], [0, 272]] as const) {
      expect(panel, `${opacity} at ${y}`).toContain(`rgb(var(--ink-rgb) / ${opacity}) calc(var(--oy) + ${y} * var(--u))`);
    }
    const dock = String(vars['--panel-dock']);
    expect(dock).toContain('rgb(var(--ink-rgb) / 0) calc(var(--oy) + 660 * var(--u))');
    expect(dock).toContain('rgb(var(--ink-rgb) / 0.92) calc(var(--oy) + 704 * var(--u))');
  });

  it('places the stage canvas and the backdrop falloff', () => {
    expect([vars['--stage-t'], vars['--stage-h']]).toEqual([180, 524]);
    expect([vars['--glow-x'], vars['--glow-y'], vars['--glow-r'], vars['--glow-r-proceed']]).toEqual([195, 420, 300, 420]);
    expect([vars['--grain-tile'], vars['--grain-opacity']]).toEqual([64, 0.04]);
  });

  it('holds only numbers and strings a style attribute can carry', () => {
    for (const [name, value] of Object.entries(vars)) {
      expect(name.startsWith('--'), name).toBe(true);
      expect(typeof value === 'number' ? Number.isFinite(value) : value.length > 0, name).toBe(true);
    }
  });
});

describe('at and centredAt', () => {
  it('turn a span into a top and a height, and keep the gutter width unless told otherwise', () => {
    expect(at({ top: 96, bottom: 134 })).toEqual({ '--t': 96, '--h': 38 });
    expect(at({ top: 749, bottom: 793, left: 270, right: 366 })).toEqual({ '--t': 749, '--h': 44, '--l': 270, '--w': 96 });
  });

  it('leave the column width alone unless both edges are given', () => {
    expect(at({ top: 753, bottom: 789, left: 24 })).toEqual({ '--t': 753, '--h': 36 });
    expect(at({ top: 753, bottom: 789, right: 366 })).toEqual({ '--t': 753, '--h': 36 });
  });

  it('centre a box of a given width on an x', () => {
    expect(centredAt(92, 96, { top: 672, bottom: 690 })).toEqual({ '--t': 672, '--h': 18, '--l': 44, '--w': 96 });
  });
});

describe('reach', () => {
  it('extends a control drawn shorter than its target, evenly above and below', () => {
    // Section 5: a chip 36 px high and a link one 20 px line high, each with a 44 px hit height.
    expect(reach(44, { top: 753, bottom: 789 })).toEqual({ '--reach': 4 });
    expect(reach(44, { top: 774, bottom: 794 })).toEqual({ '--reach': 12 });
    expect(reach(44, { top: 766, bottom: 798 })).toEqual({ '--reach': 6 });
  });

  it('never shrinks a control that is already tall enough', () => {
    expect(reach(44, { top: 700, bottom: 752 })).toEqual({ '--reach': 0 });
  });
});

describe('scrimVars', () => {
  it('hands the stylesheet the Ink of section 4.3 for each state', () => {
    expect(scrimVars('looking')).toEqual({ '--scrim-out': 0.45, '--scrim-in': 0, '--scrim-blur': '0px', '--scrim-edge': 1 });
    expect(scrimVars('held')).toEqual({ '--scrim-out': 0.62, '--scrim-in': 0, '--scrim-blur': '0px', '--scrim-edge': 1 });
    expect(scrimVars('proceed')).toEqual({ '--scrim-out': 0.5, '--scrim-in': 0, '--scrim-blur': '14px', '--scrim-edge': 1 });
    expect(scrimVars('stop')).toEqual({ '--scrim-out': 0.8, '--scrim-in': 0.8, '--scrim-blur': '0px', '--scrim-edge': 0 });
    expect(scrimVars('framing')).toEqual({ '--scrim-out': 0.6, '--scrim-in': 0.6, '--scrim-blur': '0px', '--scrim-edge': 0 });
  });

  it('only adds Ink toward the edges, and leaves the even scrims of the front camera and of a stop alone', () => {
    const vars = rootVars();
    expect(SCRIM_EDGE.ink).toBeGreaterThan(0);
    expect(SCRIM_EDGE.ink).toBeLessThan(0.5);
    expect(SCRIM_EDGE.from).toBeGreaterThan(0);
    expect(vars['--edge-ink']).toBe(SCRIM_EDGE.ink);
    expect(vars['--edge-from']).toBe(`${SCRIM_EDGE.from * 100}%`);
  });
});

describe('the doorway window of the scrim', () => {
  const points = doorwayPoints();

  it('stands on the doorway box of section 5 and rises to one point on the axis', () => {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    expect(Math.min(...xs)).toBe(116);
    expect(Math.max(...xs)).toBe(274);
    expect(Math.max(...ys)).toBe(572);
    expect(Math.min(...ys)).toBeCloseTo(288, 6);
    const apex = points.filter((point) => Math.abs(point.y - 288) < 1e-6);
    expect(apex).toHaveLength(1);
    expect(apex[0]?.x).toBeCloseTo(195, 6);
  });

  it('is straight up to the spring line and symmetric about the axis', () => {
    // The spring line of the doorway is at y 400 by the same projection (stage.ts, derived).
    for (const point of points.filter((candidate) => candidate.y >= 400)) expect([116, 274]).toContain(point.x);
    for (const point of points) {
      expect(points.some((other) => Math.abs(other.x - (390 - point.x)) < 1e-6 && Math.abs(other.y - point.y) < 1e-6)).toBe(true);
    }
  });

  it('is a pointed arch: each haunch bulges outside the straight line from jamb to apex', () => {
    const right = points.filter((point) => point.x > 195 && point.y < 400 && point.y > 288);
    expect(right.length).toBeGreaterThanOrEqual(6);
    for (const point of right) {
      const chordX = 195 + ((274 - 195) * (point.y - 288)) / (400 - 288);
      expect(point.x).toBeGreaterThan(chordX);
      expect(point.x).toBeLessThanOrEqual(274);
    }
  });

  it('is written as a clip path in frame units, cut out of the whole screen', () => {
    const path = doorwayWindow();
    expect(path.startsWith('polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ')).toBe(true);
    expect(path).toContain('calc(var(--ox) + 116 * var(--u)) calc(var(--oy) + 572 * var(--u))');
    expect(path).toContain('calc(var(--ox) + 274 * var(--u)) calc(var(--oy) + 572 * var(--u))');
  });
});

const air = (rows: { readonly question: { readonly bottom: number }; readonly draft: { readonly top: number } }): number => rows.draft.top - rows.question.bottom;

describe('frame Q as drawn (cook round 11)', () => {
  it('keeps the question, the subject and the draft line inside the 96 to 192 line zone', () => {
    for (const rows of [ASKED.withSubject, ASKED.alone]) {
      expect(rows.question.top).toBe(ZONES.line.top);
      expect(rows.draft.bottom).toBeLessThanOrEqual(ZONES.line.bottom);
    }
    const { question, subject, draft } = ASKED.withSubject;
    expect(subject.bottom - subject.top).toBe(TYPE.body.line);
    expect(subject.top).toBeGreaterThanOrEqual(question.bottom);
    expect(draft.top).toBeGreaterThanOrEqual(subject.bottom);
  });

  it('never sets the product name above the question, where it would read as an eyebrow label', () => {
    expect(ASKED.withSubject.subject.top).toBeGreaterThan(ASKED.withSubject.question.top);
  });

  it('sets the product name and the draft line as one quiet group, parted from the question by a clear step', () => {
    const { question, subject, draft } = ASKED.withSubject;
    expect(draft.top - subject.bottom).toBeLessThan(subject.top - question.bottom);
  });

  it('sets the draft line apart from the question by more than the question leads its own lines', () => {
    // Box to box, plus the half-leading the question's 22 px words leave under their last line.
    const gap = air(ASKED.alone) + (ASKED.leading - TYPE.question.size) / 2;
    const between = ASKED.leading - TYPE.question.size;
    expect(gap).toBeGreaterThan(between * 2);
    expect(ASKED.withSubject.draft.bottom - ASKED.withSubject.draft.top).toBeGreaterThanOrEqual(TYPE.small.size);
    expect(ASKED.alone.draft.bottom - ASKED.alone.draft.top).toBeGreaterThanOrEqual(TYPE.small.size);
  });

  it('gives the product name the whole column: nothing stands beside the question group (cook round 12)', () => {
    const { subject } = ASKED.withSubject;
    expect('left' in subject).toBe(false);
    expect('right' in subject).toBe(false);
  });

  it('stands the ear in the top bar before the language toggle, a 44 px target clear of the toggle and the lens', () => {
    expect([EAR.box.top, EAR.box.bottom]).toEqual([ZONES.topBar.top, ZONES.topBar.bottom]);
    expect(EAR.box.right - EAR.box.left).toBe(44);
    expect(EAR.box.right).toBeLessThan(TOP.toggle.left);
    expect(EAR.box.left).toBeGreaterThan(TOP.privacy.right + 22);
    expect(EAR.seat).toBeLessThanOrEqual(44);
  });

  it('stands the answers in the thumb zone under the plinth, every target 88 px wide, the label a step under its socket', () => {
    const boxes = [QUESTION.hollowSocket, QUESTION.solidSocket].map(answerBox);
    for (const [i, socket] of [QUESTION.hollowSocket, QUESTION.solidSocket].entries()) {
      const box = boxes[i] ?? socket;
      expect(socket.top - box.top).toBe(ANSWER_LIFT);
      expect(box.top - DOOR.plinthFront.bottom).toBe(20);
      expect(box.right - box.left).toBe(88);
      // The 88 px socket, a 6 px step, the 20 px label row.
      expect(box.bottom - box.top).toBe(88 + 6 + TYPE.body.line);
      // The label's foot keeps 48 px from the bottom edge, clear of the 34 px inset.
      expect(FRAME.height - box.bottom).toBe(48);
      expect(box.bottom).toBeLessThanOrEqual(FRAME.height - FRAME.safeBottom);
    }
    const [hollow, solid] = boxes;
    if (hollow === undefined || solid === undefined) throw new Error('two answers');
    // One pair on the axis, 152 px between centres.
    expect(hollow.left + solid.right).toBe(FRAME.width);
    expect((solid.left + solid.right) / 2 - (hollow.left + hollow.right) / 2).toBe(152);
    expect(hollow.left).toBeGreaterThanOrEqual(FRAME.gutter);
  });
});

describe('the draft line of a verdict', () => {
  it("stands on frame Q's draft row, parted from the headline group by more than the group's own step (cook round 13)", () => {
    expect([VERDICT_DRAFT.top, VERDICT_DRAFT.bottom]).toEqual([QUESTION.draft.top, QUESTION.draft.bottom]);
    expect(VERDICT_DRAFT.top - VERDICT.rest.bottom).toBe(10);
    expect(VERDICT_DRAFT.top - VERDICT.rest.bottom).toBeGreaterThan(VERDICT.rest.top - VERDICT.key.bottom);
    expect(VERDICT_DRAFT.top).toBeGreaterThan(SEALED.time.bottom);
    expect(VERDICT_DRAFT.bottom).toBeLessThanOrEqual(ZONES.line.bottom);
    expect(VERDICT_DRAFT.bottom).toBeLessThan(DOOR.frame.top);
  });
});

describe('the dock row', () => {
  it('keeps Back in the right half and the other way on at the left gutter, on the dock row', () => {
    expect(DOCK.right).toBe(DONE);
    expect([DOCK.left.top, DOCK.left.bottom]).toEqual([DONE.top, DONE.bottom]);
    expect([DOCK_ROW.top, DOCK_ROW.bottom]).toEqual([DONE.top, DONE.bottom]);
  });

  it('stands the whole dock a fixed step above section 5, nearer the plinth, at the 44 px of a target (cook rounds 9 and 10)', () => {
    expect(DOCK_LIFT).toBe(28);
    expect([DONE.top, DONE.bottom, DONE.right]).toEqual([VERDICT.done.top - 28, VERDICT.done.bottom - 28, 366]);
    expect(DOCK_ROW.bottom - DOCK_ROW.top).toBe(44);
    expect(DONE.bottom).toBeLessThanOrEqual(ZONES.dock.bottom);
  });

  it('spans the column gutter to gutter, the chip never narrower than half of it (cook round 13)', () => {
    expect([DOCK_ROW.left, DOCK_ROW.right]).toEqual([FRAME.gutter, FRAME.width - FRAME.gutter]);
    expect(DOCK_ROW.right - DOCK_ROW.left).toBe(LINE_WIDTH);
    expect(DOCK_GAP).toBe(10);
    expect(2 * DOCK_HALF + DOCK_GAP).toBe(LINE_WIDTH);
    expect(DOCK_HALF).toBe(166);
    // The right half is still the slot of Back and of a way out with no chip beside it.
    expect(DONE.right - DONE.left).toBe(DOCK_HALF);
  });

  it('keeps a dock line of two rows clear of the plinth, and the line clear of the row under it', () => {
    expect(DOCK_LINE_AT.bottom - 2 * TYPE.body.line).toBeGreaterThan(DOOR.plinthFront.bottom);
    expect(DOCK_LINE_AT.top - DOOR.plinthFront.bottom).toBeLessThanOrEqual(22);
    expect(DONE.top).toBeGreaterThan(DOCK_LINE_AT.bottom);
  });
});

describe('S09 as drawn (cook round 11)', () => {
  it('seats the three stacks in one control as wide as the three hit areas of section 5, centred, each segment at least 56 px', () => {
    const { stairs } = START;
    expect(stairs.right - stairs.left).toBe(PRAYER_START.stacks[2].right - PRAYER_START.stacks[0].left);
    expect(stairs.left + stairs.right).toBe(FRAME.width);
    expect(stairs.bottom - stairs.top).toBe(56);
    expect((stairs.right - stairs.left) / 3).toBeGreaterThanOrEqual(56);
    expect(stairs.top - DOOR.plinthFront.bottom).toBe(20);
  });

  it('sets the title where every instruction stands, and "Already prayed" as a pill on the stairs axis one step under them, inside the dock', () => {
    expect(START.title.top).toBe(QUESTION.question.top);
    expect(START.prayed.top - START.stairs.bottom).toBe(12);
    expect(START.prayed.bottom - START.prayed.top).toBe(44);
    expect([START.prayed.left, START.prayed.right]).toEqual([START.stairs.left, START.stairs.right]);
    expect(START.prayed.left + START.prayed.right).toBe(FRAME.width);
    expect(START.prayed.bottom).toBeLessThanOrEqual(ZONES.dock.bottom);
  });
});

describe('an instrument at work as drawn (cook round 12)', () => {
  it('sets the hint under the instruction, and stacks the dock from just under the door: privacy words, then the pill', () => {
    const { flat, dial, instruction, hint } = SENSE;
    expect(hint.top - instruction.bottom).toBe(4);
    expect(hint.bottom).toBeLessThanOrEqual(ZONES.line.bottom);
    expect(flat.note.top - DOOR.plinthFront.bottom).toBe(12);
    expect(dial.note.top).toBeGreaterThan(DOOR.dial.bottom);
    for (const dock of [flat, dial]) {
      expect(dock.link.top).toBeGreaterThan(dock.note.bottom);
      expect(dock.link.bottom - dock.link.top).toBe(44);
    }
    expect(flat.link.bottom).toBeLessThan(DONE.bottom);
  });
});

describe('the privacy mark (cook round 11)', () => {
  it('is a 14 px lens on the centre section 5 gives the dot', () => {
    expect(TOP.privacy.right - TOP.privacy.left).toBe(LENS);
    expect((TOP.privacy.top + TOP.privacy.bottom) / 2).toBe(TOP_BAR.privacy.y);
    expect((TOP.privacy.left + TOP.privacy.right) / 2).toBe(TOP_BAR.privacy.x);
  });
});

describe('home as drawn', () => {
  it('names the three doors in one Lead row just under the top section 5 gives the labels', () => {
    const mid = (HOME_LABEL.hit.top + HOME_LABEL.hit.bottom) / 2;
    expect(mid).toBe(HOME.labels.top + 4 + TYPE.lead.line / 2);
    expect(HOME_LABEL.hit.bottom - HOME_LABEL.hit.top).toBe(44);
  });

  it('sets the way to the sources one step under the labels, at the chip height, with targets that do not overlap', () => {
    expect(HOME_PILL.bottom - HOME_PILL.top).toBe(DOCK_ROW.bottom - DOCK_ROW.top);
    const pillHit = HOME_PILL;
    expect(pillHit.top).toBeGreaterThanOrEqual(HOME_LABEL.hit.bottom);
    expect(HOME_PILL.top - HOME_LABEL.hit.bottom).toBeLessThanOrEqual(8);
    expect(pillHit.bottom).toBeLessThanOrEqual(ZONES.dock.bottom);
  });
});
