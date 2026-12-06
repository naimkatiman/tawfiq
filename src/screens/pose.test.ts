/**
 * The two pose pictures of S12 (parts/answerGlyphs.tsx), read as `AnswerGlyph` draws them for `prayer.q.finished`. Cook
 * round 63 drew "Still praying" as a person in sujud: all three round 62 critics read round 18's figure as a ramp, a tent
 * or an A, its head fused into the back and the floor line, next to a seated figure whose head, with its nose, is drawn
 * 0.13 clear of the neck, a gap that closes at review size. The suite reads the drawn markup back into solid circles and
 * round-capped strokes on the 24 px grid, refusing any element or attribute it does not read, and checks the sujud
 * figure against the seated one: the same head, line and ground line, the pose itself, and the head as its own shape on
 * a 390 px review sheet, where the figure is `ANSWER_POSE` px square. Both figures are held to their markup.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnswerGlyph } from './parts/answerGlyphs';
import { ANSWER_POSE } from './targets';

type Point = readonly [number, number];
type Segment = readonly [Point, Point];
interface Circle {
  readonly c: Point;
  readonly r: number;
}
interface Figure {
  readonly weight: number;
  readonly shift: Point;
  /** The solid parts in drawing order: the head, then the nose where there is one. */
  readonly solids: readonly Circle[];
  /** Each stroked path as its vertices. */
  readonly paths: readonly (readonly Point[])[];
}

/** "After salam" as round 18 drew it, the seated figure: held to this markup, and the system the sujud figure is drawn in. */
const AFTER_SALAM =
  '<svg class="tq-glyph tq-answer is-pose" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><g transform="translate(2.75 0.25)"><circle fill="currentColor" stroke="none" cx="11.25" cy="4.5" r="2.75"></circle><circle fill="currentColor" stroke="none" cx="13.8" cy="5.5" r="0.95"></circle><path d="M11.5 9l1 9H5"></path><path d="M12.5 18l1.5 2H3.5"></path><path d="M11.75 11.5l-3.75 4.75"></path></g></svg>';
/**
 * A test fixture, not product code: "Still praying" as round 18 drew it and live showed it up to cook round 62, its head
 * lying on its back and its floor line. It is the control that shows the clearance and the piece counter see a fused
 * head, and its ink box is the box the sujud figure keeps.
 */
const ROUND_18_FUSED =
  '<svg class="tq-glyph tq-answer is-pose" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><g transform="translate(0 -1.5)"><circle fill="currentColor" stroke="none" cx="4.75" cy="17.5" r="2.75"></circle><path d="M7.75 15.75L14.75 7.5l2.5 12.5h4.75"></path><path d="M10 13l-.75 7"></path><path d="M2 20h7.25"></path></g></svg>';
/**
 * "Still praying" as cook round 63 drew it and live shows it (version 3bc1c8f3), its head and nose 0.55 clear of the arm:
 * the sujud figure is held to it byte for byte, and the piece counter's near miss is drawn from it.
 */
const ROUND_63_APART =
  '<svg class="tq-glyph tq-answer is-pose" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><g transform="translate(0 -1.5)"><circle fill="currentColor" stroke="none" cx="3.875" cy="18.875" r="2.75"></circle><circle fill="currentColor" stroke="none" cx="1.325" cy="19.875" r="0.95"></circle><path d="M7.5 15.55L16.25 7.5l1.25.75L16.25 20H22"></path><path d="M8.8 14.35V20"></path></g></svg>';

const picture = (answer: 'hollow' | 'solid'): string => renderToStaticMarkup(createElement(AnswerGlyph, { questionId: 'prayer.q.finished', answer }));
const SUJUD = picture('hollow');

const attr = (markup: string, name: string): string => {
  const found = new RegExp(`${name}="([^"]*)"`).exec(markup);
  if (found?.[1] === undefined) throw new Error(`no ${name} in ${markup}`);
  return found[1];
};

/** The attributes of one element's opening tag, by name. */
const attributesOf = (tag: string): ReadonlyMap<string, string> => new Map([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1] ?? '', m[2] ?? ''] as const));
/** Whether an element carries these attributes and no other. */
const carriesOnly = (attributes: ReadonlyMap<string, string>, ...names: readonly string[]): boolean => attributes.size === names.length && names.every((name) => attributes.has(name));

/**
 * The vertices of a path drawn as the pose pictures are: one leading M, then L, H and V, absolute or relative. Anything
 * else throws (a second M, Z, a curve, an arc, a character left over), so no part of a path goes unread.
 */
function vertices(d: string): readonly Point[] {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+(?:\.\d*)?|\.\d+)/g) ?? [];
  if (tokens.join('') !== d.replace(/[\s,]+/g, '')) throw new Error(`path "${d}" has characters this suite does not read`);
  if (!/^[Mm]$/.test(tokens[0] ?? '')) throw new Error(`path "${d}" does not start with M`);
  const points: Point[] = [];
  let [x, y] = [0, 0];
  let command = 'M';
  for (let i = 0; i < tokens.length; ) {
    const token = tokens[i] ?? '';
    if (/^[A-Za-z]$/.test(token)) {
      if (i > 0 && !/^[LHVlhv]$/.test(token)) throw new Error(`path "${d}" uses ${token}: this suite reads one leading M, then L, H and V`);
      command = token;
      i += 1;
      continue;
    }
    const next = (): number => {
      const value = Number(tokens[i]);
      if (!Number.isFinite(value)) throw new Error(`path "${d}" is missing a coordinate`);
      i += 1;
      return value;
    };
    if (command === 'M' || command === 'L') [x, y] = [next(), next()];
    else if (command === 'l' || command === 'm') [x, y] = [x + next(), y + next()];
    else if (command === 'H') x = next();
    else if (command === 'h') x += next();
    else if (command === 'V') y = next();
    else y += next();
    points.push([x, y]);
  }
  if (points.length < 2) throw new Error(`path "${d}" draws no line`);
  return points;
}

/**
 * The figure a picture draws, read element by element: the svg, which sets the line and fills nothing, at most one g that
 * only translates, solid circles, and paths that carry nothing but their `d`. Any other element or attribute throws (a
 * stroked circle, a rect, a path with its own width, caps or fill), so nothing drawn goes unchecked.
 */
function figureOf(markup: string): Figure {
  const [svg, ...parts] = [...markup.matchAll(/<(\w+)([^>]*)>/g)];
  const line = attributesOf(svg?.[2] ?? '');
  if (svg?.[1] !== 'svg' || line.get('fill') !== 'none' || line.get('stroke') !== 'currentColor') throw new Error(`not an svg that strokes and fills nothing: ${svg?.[0]}`);
  const solids: Circle[] = [];
  const paths: (readonly Point[])[] = [];
  let shift: Point = [0, 0];
  parts.forEach(([tag, name, rest], i) => {
    const attributes = attributesOf(rest ?? '');
    const translate = /^translate\(([-\d.]+) ([-\d.]+)\)$/.exec(attributes.get('transform') ?? '');
    if (name === 'g' && i === 0 && carriesOnly(attributes, 'transform') && translate !== null) shift = [Number(translate[1]), Number(translate[2])];
    else if (name === 'circle' && carriesOnly(attributes, 'fill', 'stroke', 'cx', 'cy', 'r') && attributes.get('fill') === 'currentColor' && attributes.get('stroke') === 'none')
      solids.push({ c: [Number(attributes.get('cx')), Number(attributes.get('cy'))], r: Number(attributes.get('r')) });
    else if (name === 'path' && carriesOnly(attributes, 'd')) paths.push(vertices(attributes.get('d') ?? ''));
    else throw new Error(`an element this suite does not read: ${tag}`);
  });
  return { weight: Number(attr(markup, 'stroke-width')), shift, solids, paths };
}

const segmentsOfPath = (path: readonly Point[]): readonly Segment[] => path.slice(1).map((point, i): Segment => [path[i] as Point, point]);
const segmentsOf = (figure: Figure): readonly Segment[] => figure.paths.flatMap(segmentsOfPath);

function distance(p: Point, [a, b]: Segment): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** The ink box on the grid, after the figure's shift: [left, top, right, bottom]. */
function inkBox(figure: Figure): readonly number[] {
  const half = figure.weight / 2;
  const xs = [...figure.solids.flatMap(({ c, r }) => [c[0] - r, c[0] + r]), ...figure.paths.flat().flatMap(([x]) => [x - half, x + half])];
  const ys = [...figure.solids.flatMap(({ c, r }) => [c[1] - r, c[1] + r]), ...figure.paths.flat().flatMap(([, y]) => [y - half, y + half])];
  return [Math.min(...xs) + figure.shift[0], Math.min(...ys) + figure.shift[1], Math.max(...xs) + figure.shift[0], Math.max(...ys) + figure.shift[1]];
}

/** How far a solid stands clear of these strokes, edge to edge, in grid px: below 0, how far it runs into them. */
const clearance = (figure: Figure, { c, r }: Circle, segments: readonly Segment[]): number => Math.min(...segments.map((segment) => distance(c, segment) - r - figure.weight / 2));

/** How far the head and nose stand clear of every stroke, edge to edge, in grid px. */
const headClearance = (figure: Figure): number => Math.min(...figure.solids.map((solid) => clearance(figure, solid, segmentsOf(figure))));

/** Review px per grid px: one px per CSS px of the `ANSWER_POSE` box, as on a 390 px review sheet. */
const SCALE = ANSWER_POSE / 24;

/** Where a grid point of the figure lands on a review sheet, its box set `placement` (x, y) px into the pixel grid. */
const onSheet = (figure: Figure, [px, py]: Point, [x, y]: Point): Point => [(x + figure.shift[0]) * SCALE + px, (y + figure.shift[1]) * SCALE + py];

/**
 * The figure drawn at review size: one pixel per CSS px of the `ANSWER_POSE` box, its box set `placement` px into the
 * pixel grid, x and y apart, each pixel's coverage from 4 by 4 samples, ink at half covered or more. Rows, top first.
 */
function inkAtReviewSize(figure: Figure, [px, py]: Point): readonly (readonly boolean[])[] {
  const half = figure.weight / 2;
  const size = Math.ceil(ANSWER_POSE) + 1;
  const segments = segmentsOf(figure);
  const inked = (x: number, y: number): boolean => {
    const p: Point = [(x - px) / SCALE - figure.shift[0], (y - py) / SCALE - figure.shift[1]];
    return figure.solids.some(({ c, r }) => Math.hypot(p[0] - c[0], p[1] - c[1]) <= r) || segments.some((segment) => distance(p, segment) <= half);
  };
  const lines = Array.from({ length: size }, (_, i) => i);
  return lines.map((row) =>
    lines.map((col) => {
      let hits = 0;
      for (let sy = 0; sy < 4; sy += 1) for (let sx = 0; sx < 4; sx += 1) hits += inked(col + (sx + 0.5) / 4, row + (sy + 0.5) / 4) ? 1 : 0;
      return hits >= 8;
    }),
  );
}

/** The 8-connected pieces of ink of a drawing at review size, each as its pixels [x, y]. */
function piecesOf(ink: readonly (readonly boolean[])[]): readonly (readonly Point[])[] {
  const seen = ink.map((line) => line.map(() => false));
  const pieces: Point[][] = [];
  ink.forEach((line, row) =>
    line.forEach((on, col) => {
      if (!on || seen[row]?.[col]) return;
      const piece: Point[] = [];
      const stack: Point[] = [[col, row]];
      (seen[row] as boolean[])[col] = true;
      while (stack.length > 0) {
        const [x, y] = stack.pop() as Point;
        piece.push([x, y]);
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const [nx, ny] = [x + dx, y + dy];
            if (ink[ny]?.[nx] === true && seen[ny]?.[nx] === false) {
              (seen[ny] as boolean[])[nx] = true;
              stack.push([nx, ny]);
            }
          }
        }
      }
      pieces.push(piece);
    }),
  );
  return pieces;
}

const piecesAtReviewSize = (figure: Figure, placement: Point): readonly (readonly Point[])[] => piecesOf(inkAtReviewSize(figure, placement));

const sujud = figureOf(SUJUD);
const seated = figureOf(AFTER_SALAM);
const round18 = figureOf(ROUND_18_FUSED);
/** The seated figure's ground line: its lowest stroke, where its shins lie, and the floor under it. */
const GROUND = Math.max(...seated.paths.flat().map(([, y]) => y));
const FLOOR = GROUND + seated.weight / 2;
const [head, nose] = sujud.solids;
const [seatedHead, seatedNose] = seated.solids;
const [body, arm] = sujud.paths;
/** Sub-pixel placements of the box on a review sheet, x and y apart: on the grid, a third, a half and two thirds in. */
const PHASES = [0, 1 / 3, 1 / 2, 2 / 3];
const PLACEMENTS: readonly Point[] = PHASES.flatMap((x) => PHASES.map((y): Point => [x, y]));

describe('the sujud figure (cook round 63)', () => {
  it('is drawn from the system of the seated figure: its head, its line and its ground line', () => {
    expect(head?.r).toBe(seatedHead?.r);
    expect(sujud.weight).toBe(seated.weight);
  });

  it('keeps the ink box of round 18, so it stands in the tile where that figure stood, no smaller', () => {
    const box = inkBox(round18);
    inkBox(sujud).forEach((edge, i) => expect(edge, `edge ${i}`).toBeCloseTo(box[i] ?? Number.NaN, 9));
  });

  it('rests its knees and shins on the ground line and its head on the floor ahead of the knees', () => {
    const shin = segmentsOf(sujud).find(([a, b]) => a[1] === GROUND && b[1] === GROUND && Math.abs(b[0] - a[0]) >= 4);
    expect(shin, 'a shin lying along the ground line').toBeDefined();
    const knee = Math.min(shin?.[0][0] ?? 0, shin?.[1][0] ?? 0);
    expect((head?.c[1] ?? 0) + (head?.r ?? 0)).toBeCloseTo(FLOOR, 9);
    expect((head?.c[0] ?? 0) + (head?.r ?? 0)).toBeLessThan(knee - sujud.weight / 2);
  });

  it('raises the hips highest, the back sloping from them down to the shoulders, aimed at the head', () => {
    const top = Math.min(...sujud.paths.flat().map(([, y]) => y));
    const hips = body?.find(([, y]) => y === top);
    expect(sujud.paths.flat().filter(([, y]) => y === top)).toHaveLength(1);
    expect(top - sujud.weight / 2).toBeCloseTo((inkBox(sujud)[1] ?? Number.NaN) - sujud.shift[1], 9);
    expect((head?.c[1] ?? 0) - (head?.r ?? 0)).toBeGreaterThan(top);
    // The back runs from the shoulders up to the hips and, carried on, through the middle of the head.
    const shoulders = body?.[0];
    expect(body?.[1]).toEqual(hips);
    const [sx, sy] = shoulders ?? [0, 0];
    const [hx, hy] = hips ?? [0, 0];
    expect(sy).toBeGreaterThan(hy);
    expect(sx).toBeLessThan(hx);
    const slope = (Math.atan2(sy - hy, hx - sx) * 180) / Math.PI;
    expect(slope).toBeGreaterThan(30);
    // Round 18's back climbed at 50 degrees into its apex.
    expect(slope).toBeLessThan(45);
    const along: Segment = [hips ?? [0, 0], [hx + (sx - hx) * 3, hy + (sy - hy) * 3]];
    expect(distance(head?.c ?? [0, 0], along)).toBeLessThan(0.05);
  });

  it('brings the arm straight down to the hand on the floor beside the head, the floor bare from there to the knees', () => {
    const [shoulder, hand] = arm ?? [];
    expect(shoulder?.[0]).toBe(hand?.[0]);
    expect(hand?.[1]).toBe(GROUND);
    const handX = hand?.[0] ?? 0;
    expect(handX).toBeGreaterThan((head?.c[0] ?? 0) + (head?.r ?? 0));
    // The shoulder sits on the back, so the arm hangs from it.
    expect(distance(shoulder ?? [0, 0], [body?.[0] ?? [0, 0], body?.[1] ?? [0, 0]])).toBeLessThan(0.01);
    // On hands and knees, not on a wedge: nothing lies on the floor between the hand and the knee, where the leg
    // coming down from the hips meets the ground line.
    const kneeX = body?.find(([, y], i) => i > 1 && y === GROUND)?.[0] ?? Number.NaN;
    expect(kneeX).toBeGreaterThan(handX);
    const floorBetween = segmentsOf(sujud).filter(([a, b]) => Math.min(a[1], b[1]) >= GROUND - 1 && Math.max(a[0], b[0]) > handX && Math.min(a[0], b[0]) < kneeX);
    expect(floorBetween).toEqual([]);
  });
});

describe('the sujud figure with its head apart (cook round 63, live)', () => {
  it('is round 63\'s figure, byte for byte', () => {
    expect(SUJUD).toBe(ROUND_63_APART);
  });

  it('turns its face down at the floor with the seated figure\'s nose, mirrored', () => {
    expect(sujud.solids).toHaveLength(2);
    expect(nose?.r).toBe(seatedNose?.r);
    expect((nose?.c[0] ?? 0) - (head?.c[0] ?? 0)).toBeCloseTo(-((seatedNose?.c[0] ?? 0) - (seatedHead?.c[0] ?? 0)), 9);
    expect((nose?.c[1] ?? 0) - (head?.c[1] ?? 0)).toBeCloseTo((seatedNose?.c[1] ?? 0) - (seatedHead?.c[1] ?? 0), 9);
  });

  it('keeps the head clear of the body on every side, as wide as a review sheet needs to show the gap', () => {
    // 0.45 px of the grid is the narrowest that stayed open on a 390 px sheet in the round 63 renders; 0.35 closed there
    // (this head, moved whole toward the arm, stays open at 0.35 and closes at 0.3 in the round 64 renders). The floor of
    // 0.5 is that 0.45 with a margin; the ceiling of 0.6 pins the drawing as judged, 0.54 from the neck and 0.55 from the
    // arm.
    expect(headClearance(sujud)).toBeGreaterThan(0.5);
    expect(headClearance(sujud)).toBeLessThan(0.6);
  });

  it('draws the head as its own shape at review size, wherever the box falls on the pixel grid', () => {
    for (const placement of PLACEMENTS) {
      const pieces = piecesAtReviewSize(sujud, placement);
      expect(pieces, `placement ${placement}`).toHaveLength(2);
      const [headPx, headPy] = onSheet(sujud, placement, head?.c ?? [0, 0]).map(Math.floor);
      const headPiece = pieces.find((piece) => piece.some(([x, y]) => x === headPx && y === headPy));
      expect(headPiece, `placement ${placement}`).toBeDefined();
      // Only the head and its nose: nothing of the piece lies right of the head.
      const right = onSheet(sujud, placement, [(head?.c[0] ?? 0) + (head?.r ?? 0), 0])[0] + 1;
      expect(Math.max(...(headPiece ?? []).map(([x]) => x)), `placement ${placement}`).toBeLessThan(right);
    }
  });
});

describe('the measures, on controls', () => {
  it('see a fused head: round 18\'s has a negative clearance and is one piece', () => {
    expect(headClearance(round18)).toBeLessThan(0);
    for (const placement of PLACEMENTS) expect(piecesAtReviewSize(round18, placement), `placement ${placement}`).toHaveLength(1);
  });

  it('close the near miss: round 63\'s head and nose 0.4 nearer the arm, 0.15 clear, are one piece', () => {
    // Round 18's head overlaps its body by 1.875, so even a counter that inks at 12 of 16 samples finds one piece there.
    // Moved whole toward the arm, round 63's head fuses on a review sheet at a gap of 0.3 or less and stays open at 0.35,
    // wherever the box falls (Chrome, 3x averaged to 390 px, at 28 placements, cook round 64). With x and y placed apart
    // this counter joins a gap of 0.15 everywhere (0.2 splits where x is a third in and y on the grid), and a counter
    // that inks at 12 of 16 samples splits it at 8 of the 16 placements: it would count two pieces for a head that fuses
    // on the sheet and pass the test of the head as its own shape.
    const nearMiss = figureOf(ROUND_63_APART.replace(/cx="([-\d.]+)"/g, (_, cx: string) => `cx="${Number(cx) + 0.4}"`));
    expect(headClearance(nearMiss)).toBeCloseTo(0.15, 9);
    for (const placement of PLACEMENTS) expect(piecesAtReviewSize(nearMiss, placement), `placement ${placement}`).toHaveLength(1);
  });
});

describe('the markup reader', () => {
  it('refuses any part of a picture it cannot measure, so nothing drawn goes unchecked', () => {
    // Each part is drawn into the sujud picture, inside its g.
    const unread = [
      '<path stroke-width="3.25" d="M8.8 20H2"></path>', // a forearm laid along the floor under the head, at its own width
      '<path d="M8.8 14.35V20" stroke-linecap="butt"></path>', // a stroke with its own caps
      '<path fill="currentColor" stroke="none" d="M2 20h7v1.6H2z"></path>', // a solid path, written as `SetDial` writes its needle
      '<rect fill="currentColor" stroke="none" x="1" y="20" width="8" height="1.6"></rect>', // a slab under the head
      '<circle cx="6.4" cy="18.875" r="1"></circle>', // a stroked ring joining the head to the arm
      '<path d="M8.8 14.35V20M2 20H8.8"></path>', // a second M, its line along the floor
      '<path d="M2 20C4 20 8.8 18 8.8 14.35"></path>', // a curve
      '<path d="M2 20H8.8z"></path>', // a closed path
    ];
    expect(() => figureOf(SUJUD)).not.toThrow();
    for (const part of unread) expect(() => figureOf(SUJUD.replace('</g>', `${part}</g>`)), part).toThrow();
  });
});

describe('"After salam"', () => {
  it('stays round 18\'s seated figure, unchanged', () => {
    expect(picture('solid')).toBe(AFTER_SALAM);
  });
});
