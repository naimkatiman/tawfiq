/**
 * Where the DOM puts things. The numbers are the spec's own (section 5), typed here from the
 * spec and checked against what `place.ts` hands the stylesheet.
 */
import { describe, expect, it } from 'vitest';
import { CANVAS, CENTRE_X, DOOR, FRAME, HOME, LINE_WIDTH, QUESTION, SEALED, STANDARD_DROP, TOP_BAR, TYPE, VERDICT, ZONES, type Box, type Point } from '../contract/stage';
import {
  FEED,
  FINDER,
  SCRIM_EDGE,
  airMove,
  airOf,
  at,
  centredAt,
  clipConvex,
  doorwayPoints,
  doorwayWindow,
  feedVars,
  finderApron,
  finderLit,
  finderMove,
  finderOpening,
  finderPaths,
  finderWindow,
  findsOver,
  insetConvex,
  liftOf,
  reach,
  rootVars,
  scrimVars,
} from './place';
import { treads } from './parts/Plain';
import { ANSWER_GLYPH, ANSWER_POSE, ANSWER_TILE, ASKED, BAR_DRAWN, BAR_LENS, CAPTION_STEP, DIAL_FOOT, DOCK, DOCK_GAP, DOCK_HALF, DOCK_ROW, DONE, DRAFT_ROW, DRAFT_STEP, EAR, FLOOR_SHADOW_FOOT, FOOT_CHIP, FOOT_CHIP_BARE, FOOT_CHIP_HIT, FOOT_OUT, FOOT_PAD, FOOT_STEP, HOME_LABEL, HOME_PILL, LENS, SCAN, SEALED_HEAD, SENSE, SOURCE_VIEW, START, TOP, TYPE_SET, VERDICT_AIR, VERDICT_DRAFT, VERDICT_HEAD, answerBox, dockLineBand } from './targets';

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
    expect([vars['--glow-x'], vars['--glow-y']]).toEqual([195, 420]);
    // Cook round 35: the Ink stage's lift, an ellipse wider than tall behind the arch's upper third, eased to nothing at its rim.
    const lift = String(vars['--lift-mask']);
    expect(lift.startsWith('radial-gradient(ellipse calc(360 * var(--u)) calc(240 * var(--u)) at calc(var(--ox) + 195 * var(--u)) calc(var(--oy) + 250 * var(--u)), ')).toBe(true);
    expect(lift).toContain('rgb(0 0 0 / 1) 0%');
    expect(lift.endsWith('rgb(0 0 0 / 0) 100%)')).toBe(true);
    const alphas = [...lift.matchAll(/\/ ([\d.]+)\) [\d.]+%/g)].map((match) => Number(match[1]));
    expect(alphas).toHaveLength(21);
    alphas.slice(1).forEach((alpha, i) => expect(alpha).toBeLessThan(alphas[i] ?? 0));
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
    expect(scrimVars('looking')).toEqual({ '--scrim-out': 0.45, '--scrim-in': 0, '--scrim-edge': 1 });
    expect(scrimVars('held')).toEqual({ '--scrim-out': 0.62, '--scrim-in': 0, '--scrim-edge': 1 });
    expect(scrimVars('stop')).toEqual({ '--scrim-out': 0.8, '--scrim-in': 0.8, '--scrim-edge': 0 });
    expect(scrimVars('framing')).toEqual({ '--scrim-out': 0.6, '--scrim-in': 0.6, '--scrim-edge': 0 });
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

describe('liftOf (cook round 37)', () => {
  it('lifts every Ink stage alike, the flat stage of a stop among them', () => {
    for (const glow of ['falloff', 'proceed', 'flat'] as const) {
      for (const layout of ['home', 'question', 'verdict', 'sealed', 'source', 'handover'] as const) expect(liftOf({ kind: 'ink', glow }, layout, false), `${glow} ${layout}`).toBe('stage');
    }
  });

  it('lifts a question or a verdict over a scrimmed still with a shut doorway, outside the doorway only', () => {
    for (const scrim of ['held', 'stop'] as const) {
      expect(liftOf({ kind: 'camera', feed: 'still', scrim }, 'question', false), scrim).toBe('still');
      expect(liftOf({ kind: 'camera', feed: 'still', scrim }, 'verdict', false), scrim).toBe('still');
    }
  });

  it('leaves the camera screens as they are: a live feed, the lookup, the dark of a filmed prayer', () => {
    expect(liftOf({ kind: 'camera', feed: 'live', scrim: 'looking' }, 'sense', false)).toBeNull();
    expect(liftOf({ kind: 'camera', feed: 'live', scrim: 'framing' }, 'sense', false)).toBeNull();
    expect(liftOf({ kind: 'camera', feed: 'still', scrim: 'held' }, 'sense', false)).toBeNull();
    expect(liftOf({ kind: 'black' }, 'watch', false)).toBeNull();
  });

  // Cook round 56: the lit corridor of a proceed over a scanned still opens on the plain Ink the still's scrim left.
  it('leaves the room of a scanned proceed unlifted when its door shows the corridor, and no other Ink stage', () => {
    expect(liftOf({ kind: 'ink', glow: 'falloff' }, 'verdict', true)).toBeNull();
    expect(liftOf({ kind: 'ink', glow: 'falloff' }, 'verdict', false)).toBe('stage');
  });
});

describe('the camera image behind the food door (cook round 15)', () => {
  it('is drawn small enough that a code filling the looking opening fits the proceed opening, about the doorway centre', () => {
    const proceedOpening = DOOR.doorway.right - DOOR.doorway.left - 2 * DOOR.proceedBlade;
    expect(FEED.scale).toBeCloseTo(0.55, 6);
    expect(FEED.scale * (DOOR.lookingOpening + 16)).toBeLessThan(proceedOpening);
    expect(FEED.origin).toEqual({ x: 195, y: (DOOR.doorway.top + DOOR.doorway.bottom) / 2 });
  });

  it('keeps the front camera of S10 whole and every food scrim at the one scale, so nothing jumps between them', () => {
    expect(feedVars('framing')).toEqual({ '--feed-scale': 1 });
    for (const name of ['looking', 'held', 'stop'] as const) expect(feedVars(name)).toEqual({ '--feed-scale': FEED.scale });
  });

  it('masks the image whole across the doorway: the opaque part of the ellipse, scaled, holds the doorway box', () => {
    const rx = FEED.mask.rx * FEED.mask.from * FEED.scale;
    const ry = FEED.mask.ry * FEED.mask.from * FEED.scale;
    const corner = (x: number, y: number): number => ((x - FEED.origin.x) / rx) ** 2 + ((y - FEED.origin.y) / ry) ** 2;
    // The leaves of the looking pose stand inside the doorway's jambs: its clear opening is what has to show whole.
    const half = DOOR.lookingOpening / 2;
    expect(corner(195 - half, DOOR.doorwaySpring)).toBeLessThan(1);
    expect(corner(195, DOOR.doorway.top)).toBeLessThan(1);
    expect(corner(195, DOOR.doorway.bottom)).toBeLessThan(1);
  });
});

describe('the doorway window of the scrim', () => {
  const points = doorwayPoints();

  // Cook round 28: section 5's doorway box (288 to 572, spring 400) stands STANDARD_DROP lower.
  const apexY = 288 + STANDARD_DROP;
  const springY = 400 + STANDARD_DROP;
  const footY = 572 + STANDARD_DROP;

  it('stands on the doorway box of section 5 and rises to one point on the axis', () => {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    expect(Math.min(...xs)).toBe(116);
    expect(Math.max(...xs)).toBe(274);
    expect(Math.max(...ys)).toBe(footY);
    expect(Math.min(...ys)).toBeCloseTo(apexY, 6);
    const apex = points.filter((point) => Math.abs(point.y - apexY) < 1e-6);
    expect(apex).toHaveLength(1);
    expect(apex[0]?.x).toBeCloseTo(195, 6);
  });

  it('is straight up to the spring line and symmetric about the axis', () => {
    // The spring line of the doorway is at y 400 (408 from cook round 28) by the same projection (stage.ts, derived).
    for (const point of points.filter((candidate) => candidate.y >= springY)) expect([116, 274]).toContain(point.x);
    for (const point of points) {
      expect(points.some((other) => Math.abs(other.x - (390 - point.x)) < 1e-6 && Math.abs(other.y - point.y) < 1e-6)).toBe(true);
    }
  });

  it('is a pointed arch: each haunch bulges outside the straight line from jamb to apex', () => {
    const right = points.filter((point) => point.x > 195 && point.y < springY && point.y > apexY);
    expect(right.length).toBeGreaterThanOrEqual(6);
    for (const point of right) {
      const chordX = 195 + ((274 - 195) * (point.y - apexY)) / (springY - apexY);
      expect(point.x).toBeGreaterThan(chordX);
      expect(point.x).toBeLessThanOrEqual(274);
    }
  });

  it('is written as a clip path in frame units, cut out of the whole screen', () => {
    const path = doorwayWindow();
    expect(path.startsWith('polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ')).toBe(true);
    expect(path).toContain(`calc(var(--ox) + 116 * var(--u)) calc(var(--oy) + ${footY} * var(--u))`);
    expect(path).toContain(`calc(var(--ox) + 274 * var(--u)) calc(var(--oy) + ${footY} * var(--u))`);
  });
});

/** Whether a point lies inside a convex polygon, clockwise on the screen, or on its edge. */
const inside = (polygon: readonly Point[], point: Point): boolean =>
  polygon.every((from, i) => {
    const to = polygon[(i + 1) % polygon.length] ?? from;
    return (to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x) >= -1e-9;
  });
const corners = (box: Box): readonly Point[] => [
  { x: box.left, y: box.top },
  { x: box.right, y: box.top },
  { x: box.right, y: box.bottom },
  { x: box.left, y: box.bottom },
];
/** Where a polygon's edge crosses height y, on the left of the axis (-1) or on the right (1). */
const crossingAt = (polygon: readonly Point[], y: number, side: 1 | -1): number => {
  const crossings = polygon.flatMap((from, i) => {
    const to = polygon[(i + 1) % polygon.length] ?? from;
    if ((from.y - y) * (to.y - y) > 0 || from.y === to.y) return [];
    return [from.x + ((to.x - from.x) * (y - from.y)) / (to.y - from.y)];
  });
  return side < 0 ? Math.min(...crossings) : Math.max(...crossings);
};
/** Where a polygon's top edge crosses the vertical line at x: the highest of its crossings there. */
const topAt = (polygon: readonly Point[], x: number): number =>
  Math.min(
    ...polygon.flatMap((from, i) => {
      const to = polygon[(i + 1) % polygon.length] ?? from;
      if ((from.x - x) * (to.x - x) > 0 || from.x === to.x) return [];
      return [from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x)];
    }),
  );

describe('the scan view as a viewfinder through the doorway (cook round 62)', () => {
  const apron = finderApron();
  const opening = finderOpening();
  const lit = finderLit();

  it('is drawn over the live camera of the looking scrim alone, which only S02 shows', () => {
    expect(findsOver({ kind: 'camera', feed: 'live', scrim: 'looking' })).toBe(true);
    for (const scrim of ['held', 'stop', 'framing'] as const) {
      expect(findsOver({ kind: 'camera', feed: 'still', scrim }), scrim).toBe(false);
      expect(findsOver({ kind: 'camera', feed: 'live', scrim }), scrim).toBe(false);
    }
    expect(findsOver({ kind: 'ink', glow: 'falloff' })).toBe(false);
    expect(findsOver({ kind: 'black' })).toBe(false);
  });

  // Cook round 64 (round 62 review L2): the feed is read, so a still behind the looking scrim, which no screen shows
  // today, is no viewfinder.
  it('is not drawn over a still behind the looking scrim: it needs the live feed', () => {
    expect(findsOver({ kind: 'camera', feed: 'still', scrim: 'looking' })).toBe(false);
  });

  it('leaves the scan window clear under the heavy corners: inside the scan box, outside their inner edge', () => {
    const window = finderWindow();
    // The clear edge runs under the corners: inside the scan box, outside the corners' inner edge.
    for (const side of ['left', 'top'] as const) {
      expect(window[side] - SCAN.box[side]).toBeGreaterThan(0);
      expect(window[side] - SCAN.box[side]).toBeLessThan(SCAN.stroke / 2);
    }
    for (const side of ['right', 'bottom'] as const) {
      expect(SCAN.box[side] - window[side]).toBeGreaterThan(0);
      expect(SCAN.box[side] - window[side]).toBeLessThan(SCAN.stroke / 2);
    }
    // That the window rounds about the drawn corners' own centres is measured on S02's markup (render.test.ts).
  });

  // The one design guard in this block: it holds targets.ts's own `SCAN` numbers to the rule they are chosen by and reads
  // nothing the screens draw. render.test.ts measures the same inner edge on the corners S02 draws.
  it('rounds each corner wider than half its stroke, so its inner edge still turns a corner', () => {
    expect(SCAN.radius).toBeGreaterThan(SCAN.stroke / 2);
  });

  it('draws the opening as the looking pose shows it: under the arch, between the open leaves, inside the doorway', () => {
    const xs = opening.map((point) => point.x);
    // The leaves' edges stand inside the contract's looking opening and close in lower down, to the doorway's foot.
    expect(Math.min(...xs)).toBeGreaterThan(CENTRE_X - DOOR.lookingOpening / 2);
    expect(Math.max(...xs)).toBeLessThan(CENTRE_X + DOOR.lookingOpening / 2);
    const footLeft = opening.filter((point) => point.y === DOOR.doorway.bottom).map((point) => point.x);
    expect(footLeft).toHaveLength(2);
    expect(Math.min(...footLeft)).toBeGreaterThan(Math.min(...xs));
    // The arch is the doorway's raised about the apex: each point of it stands at one share of the doorway's rise at its x,
    // so it springs about 12 px over the doorway's spring line (y 408), at about y 395.68, where the open leaves hide it.
    const { top, bottom } = DOOR.doorway;
    const arch = opening.filter((point) => point.y > top && point.y < bottom);
    expect(arch.length).toBeGreaterThan(0);
    for (const point of arch) {
      const share = (point.y - top) / (topAt(doorwayPoints(), point.x) - top);
      expect(top + (DOOR.doorwaySpring - top) * share, `${point.x} ${point.y}`).toBeCloseTo(395.68, 2);
    }
    for (const point of opening) expect(opening.some((other) => Math.abs(other.x - (2 * CENTRE_X - point.x)) < 1e-6 && Math.abs(other.y - point.y) < 1e-6), `${point.x} ${point.y}`).toBe(true);
  });

  it('nests: the opening inside the apron the door covers, the lit part inside the opening, the whole scan box inside the lit part', () => {
    for (const point of opening) expect(inside(apron, point), `opening ${point.x} ${point.y}`).toBe(true);
    for (const point of lit) expect(inside(opening, point), `lit ${point.x} ${point.y}`).toBe(true);
    // The frame's shadow ends before the scan box, so the code is drawn as it was.
    for (const point of corners(SCAN.box)) expect(inside(lit, point), `scan box ${point.x} ${point.y}`).toBe(true);
    // That the frame and the plinth cover the apron, and the blur past it, is measured on the posed door (place.projection.test.ts).
  });

  it('casts the frame\'s shadow away from the key light: deepest under the head and down the left side, thin down the right', () => {
    const middle = (SCAN.box.top + SCAN.box.bottom) / 2;
    const left = crossingAt(lit, middle, -1) - crossingAt(opening, middle, -1);
    const right = crossingAt(opening, middle, 1) - crossingAt(lit, middle, 1);
    const head = Math.min(...lit.map((point) => point.y)) - Math.min(...opening.map((point) => point.y));
    // The leaves' edges lean in a little lower down, so the gaps are the shade's own to a tenth of a px or so.
    expect(left).toBeCloseTo(FINDER.shade.inset + FINDER.shade.key.x, 0);
    expect(right).toBeCloseTo(FINDER.shade.inset - FINDER.shade.key.x, 0);
    expect(right).toBeGreaterThan(0);
    expect(left).toBeGreaterThan(2 * right);
    expect(head).toBeGreaterThan(right);
    // A few px wide, never a band across the opening.
    for (const gap of [left, head]) expect(gap).toBeLessThanOrEqual(12);
  });

  it('writes both shapes as two closed rings of finite frame px, each filled even-odd', () => {
    const { dim, shade } = finderPaths();
    for (const path of [dim, shade]) {
      expect(path.match(/M/g)).toHaveLength(2);
      expect(path.match(/Z/g)).toHaveLength(2);
      // A point the geometry cannot place is written into the path as NaN or Infinity: a vertex written twice, for one,
      // leaves an edge of no length, with no normal to inset it along.
      expect(path).not.toMatch(/NaN|Infinity/);
    }
    // The window is cut out of the dim with four round corners.
    expect(dim.match(/A/g)).toHaveLength(4);
  });
});

describe('insetConvex', () => {
  it('moves every edge of a convex polygon inward by the same distance', () => {
    const square: readonly Point[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(insetConvex(square, 2).map((point) => [point.x, point.y])).toEqual([
      [2, 2],
      [8, 2],
      [8, 8],
      [2, 8],
    ]);
  });

  it('moves a sharp corner further than a square one, so each side still keeps the distance', () => {
    // A square's sides meet square, their inward normals' dot is 0, so the mitre's division changes nothing there: `by`,
    // by / (1 + dot) and by / (1 - dot) move its corners alike. The triangle's apex is 53 degrees, so it has to move
    // 1 / sin(26.57 degrees), about 2.24, down its bisector; without the division it would stop at 0.89.
    const triangle: readonly Point[] = [
      { x: 0, y: 10 },
      { x: 5, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(insetConvex(triangle, 1).map((point) => [Math.round(point.x * 100) / 100, Math.round(point.y * 100) / 100])).toEqual([
      [1.62, 9],
      [5, 2.24],
      [8.38, 9],
    ]);
  });
});

/** The line x + y = 10, through two corners of `square` below. */
const diagonal = (point: Point): number => point.x + point.y - 10;

describe('clipConvex (cook round 64, round 62 review L3)', () => {
  // A corner lying on the clip line was kept and then met again as a crossing (at t 0 leaving it, at t 1 reaching it), so
  // it came out twice, and the edge of no length between the copies had no normal: inset, the polygon's corners were NaN,
  // and a path drawn from them is dropped by the browser whole.
  const square: readonly Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  it('keeps a corner that lies on the line once, leaving it or reaching it', () => {
    expect(clipConvex(square, diagonal)).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]);
  });

  it('leaves a polygon that insets to finite corners', () => {
    const inset = insetConvex(clipConvex(square, diagonal), 1);
    expect(inset).toHaveLength(3);
    for (const point of inset) expect(Number.isFinite(point.x) && Number.isFinite(point.y), `${point.x} ${point.y}`).toBe(true);
  });

  it('still cuts an edge that crosses the line, and keeps a polygon wholly on its side', () => {
    expect(clipConvex(square, (point) => point.x - 4)).toEqual([
      { x: 4, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 4, y: 10 },
    ]);
    expect(clipConvex(square, (point) => point.x + 1)).toEqual(square);
    expect(clipConvex(square, (point) => -point.x - 1)).toEqual([]);
  });
});

/** A move `airMove` writes, read back: its translation in frame px and its scale. */
const readMove = (transform: string | null): { readonly dx: number; readonly dy: number; readonly scale: number } => {
  const found = /^translate\(calc\((-?[\d.]+) \* var\(--u\)\), calc\((-?[\d.]+) \* var\(--u\)\)\) scale\(([\d.]+)\)$/.exec(transform ?? '');
  if (found === null) throw new Error(`not a move: ${transform}`);
  const [, dx = '', dy = '', scale = ''] = found;
  return { dx: Number(dx), dy: Number(dy), scale: Number(scale) };
};

describe("the stage's air move, for the finder and the corners (cook round 64, round 62 review L1)", () => {
  it("is none where the door keeps the standard stage, S02's among them", () => {
    for (const layout of ['sense', 'verdict', 'sealed', 'home', 'source', 'gate', 'type', 'watch', 'handover'] as const) expect(airMove(layout, 0, 0), layout).toBeNull();
  });

  it('carries every point of the finder and of the corners where the stage box carries the door', () => {
    for (const layout of ['question', 'start'] as const) {
      const air = airOf(layout);
      if (air === null) throw new Error(`${layout} gives the door no air`);
      const moved = (point: Point): Point => ({ x: CENTRE_X + (point.x - CENTRE_X) * air.scale, y: air.stage.top + (point.y - CANVAS.top) * air.scale });
      for (const origin of [{ x: 0, y: 0 }, { x: SCAN.box.left, y: SCAN.box.top }]) {
        const { dx, dy, scale } = readMove(airMove(layout, origin.x, origin.y));
        expect(scale).toBe(air.scale);
        for (const point of [...finderApron(), ...corners(SCAN.box), ...corners(finderWindow())]) {
          const local = { x: point.x - origin.x, y: point.y - origin.y };
          const drawn = { x: origin.x + dx + scale * local.x, y: origin.y + dy + scale * local.y };
          // The move is written to hundredths of a px.
          expect(Math.abs(drawn.x - moved(point).x), `${layout} ${point.x}`).toBeLessThan(0.01);
          expect(Math.abs(drawn.y - moved(point).y), `${layout} ${point.y}`).toBeLessThan(0.01);
        }
      }
    }
  });

  it('moves the finder only on a layout that gives the door air', () => {
    expect(finderMove('sense')).toBeUndefined();
    expect(finderMove('question')).toEqual({ transform: airMove('question', 0, 0), transformOrigin: '0 0' });
  });
});

describe('frame Q as drawn (cook rounds 11, 15, 17 and 18)', () => {
  it('keeps the question, the subject and the draft line between the top bar and the 192 line zone foot, the question at y 98', () => {
    for (const rows of [ASKED.withSubject, ASKED.alone]) {
      expect(rows.question.top).toBeGreaterThanOrEqual(ZONES.topBar.bottom - 1);
      expect(rows.draft.bottom).toBeLessThanOrEqual(ZONES.line.bottom);
    }
    expect(ASKED.withSubject.question.top).toBe(98);
    const { question, subject, draft } = ASKED.withSubject;
    expect(subject.bottom - subject.top).toBe(TYPE.body.line);
    expect(subject.top).toBeGreaterThanOrEqual(question.bottom);
    expect(draft.top).toBeGreaterThanOrEqual(subject.bottom);
  });

  it('ends the question on the draft row with or without a product name, the box lower by the name row when it has none (cook round 19)', () => {
    expect(ASKED.alone.draft).toEqual(DRAFT_ROW);
    expect(ASKED.alone.question.bottom - ASKED.withSubject.question.bottom).toBe(TYPE.body.line + 2);
    expect(ASKED.alone.question.bottom - ASKED.alone.question.top).toBe(ASKED.withSubject.question.bottom - ASKED.withSubject.question.top);
  });

  it('stands the draft line one header step under the headline group, the product name or the question (cook round 18)', () => {
    expect(DRAFT_STEP).toBe(3);
    expect(ASKED.withSubject.draft).toEqual(DRAFT_ROW);
    expect(ASKED.withSubject.draft.top - ASKED.withSubject.subject.bottom).toBe(DRAFT_STEP);
    expect(ASKED.alone.draft.top - ASKED.alone.question.bottom).toBe(DRAFT_STEP);
  });

  it('never sets the product name above the question, where it would read as an eyebrow label', () => {
    expect(ASKED.withSubject.subject.top).toBeGreaterThan(ASKED.withSubject.question.top);
  });

  it('keeps 10 to 12 px of box air between the draft row and section 5\'s apex, in a box as tall as its words, and the header still when the door stands lower (cook rounds 18 and 28)', () => {
    for (const rows of [ASKED.withSubject, ASKED.alone]) expect(rows.draft.bottom - rows.draft.top).toBe(TYPE_SET.small.size);
    const air = DOOR.frame.top - STANDARD_DROP - ASKED.withSubject.draft.bottom;
    expect(air).toBeGreaterThanOrEqual(10);
    expect(air).toBeLessThanOrEqual(12);
    // Cook round 28: the header keeps round 27's rows (draft line 175 to 189) and the air over the arch grows by the drop.
    expect([DRAFT_ROW.top, DRAFT_ROW.bottom]).toEqual([175, 189]);
    expect(DOOR.frame.top - DRAFT_ROW.bottom).toBe(air + STANDARD_DROP);
  });

  it('binds the product name to the question, closer than the draft line stands to the name (cook round 18)', () => {
    const { question, subject, draft } = ASKED.withSubject;
    expect(subject.top - question.bottom).toBe(2);
    expect(subject.top - question.bottom).toBeLessThan(draft.top - subject.bottom);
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
  });

  it('pairs the ear with the language word, their 36 px outlines 12 px apart, every control a 44 px target on the bar centre line (cook round 32)', () => {
    const inset = (44 - BAR_DRAWN) / 2;
    expect(TOP.toggle.left - (EAR.box.right - inset)).toBe(12);
    const middle = (box: { readonly top: number; readonly bottom: number }) => (box.top + box.bottom) / 2;
    for (const box of [TOP.close, EAR.box, TOP.toggle]) {
      expect(box.bottom - box.top).toBe(44);
      expect(middle(box)).toBe(TOP_BAR.privacy.y);
    }
    expect(EAR.box.right - EAR.box.left).toBe(44);
    expect(TOP.close.right - TOP.close.left).toBe(44);
    expect(TOP.toggle.right).toBe(FRAME.width - FRAME.gutter);
  });

  it('draws the close circle from the gutter, mirroring the language pill about the frame centre (cook round 33)', () => {
    const inset = (44 - BAR_DRAWN) / 2;
    const closeDrawnLeft = TOP.close.left + inset;
    expect(closeDrawnLeft).toBe(FRAME.gutter);
    expect([TOP.close.left, TOP.close.right]).toEqual([20, 64]);
    expect([TOP.close.top, TOP.close.bottom]).toEqual([ZONES.topBar.top, ZONES.topBar.bottom]);
    // The pill's outline runs the toggle's full width (controls.css), so its drawn right edge is the box's.
    expect(closeDrawnLeft + TOP.toggle.right).toBe(FRAME.width);
    expect(FOOT_OUT.left).toBe(FRAME.gutter);
  });

  it('stands the answers as two large tiles in the thumb zone under the plinth, gutter to gutter, each label inside its tile, the tiles on the dock zone foot (cook rounds 17 to 22)', () => {
    const boxes = [QUESTION.hollowSocket, QUESTION.solidSocket].map(answerBox);
    // Round 21's tile, its 4 px step and its 20 px label row in one tile (cook round 22), 14 px or more of Ink clear of the plinth's floor shadow (it ends near y 680).
    // Cook round 28: the tile follows the plinth down 8 and keeps its foot on the dock zone foot, so it is 8 shorter (106).
    // Cook round 29: it takes 6 back from the gap over it, 28 px under the plinth (26 or more), so it is 112 tall.
    expect(ANSWER_TILE.height).toBe(90 + 4 + TYPE.body.line - STANDARD_DROP + 6);
    for (const box of boxes) {
      expect(box.top - FLOOR_SHADOW_FOOT).toBeGreaterThanOrEqual(14);
      expect(box.top - DOOR.plinthFront.bottom).toBe(28);
      expect(box.right - box.left).toBe(ANSWER_TILE.width);
      // One tile, one target: the box is the tile.
      expect(box.bottom - box.top).toBe(ANSWER_TILE.height);
      expect(box.bottom).toBe(ZONES.dock.bottom);
      expect(box.bottom).toBeLessThanOrEqual(FRAME.height - FRAME.safeBottom);
    }
    const [hollow, solid] = boxes;
    if (hollow === undefined || solid === undefined) throw new Error('two answers');
    // One pair on the axis, over the column of the foot of a verdict, each tile wider than section 5's 88 px socket.
    expect(hollow.left).toBe(FRAME.gutter);
    expect(solid.right).toBe(FRAME.width - FRAME.gutter);
    expect(solid.left - hollow.right).toBe(ANSWER_TILE.gap);
    expect(ANSWER_TILE.width).toBeGreaterThan(QUESTION.hollowSocket.right - QUESTION.hollowSocket.left);
    expect(ANSWER_TILE.height).toBeGreaterThanOrEqual(88);
  });

  it('keeps a margin of the tile round each picture and its label, the poses of S12 about 15% over round 18 (cook rounds 17 to 22)', () => {
    // The picture, the label's 4 px step (2 px into a pose's own air) and its row, centred in the tile with room over and under.
    // Cook round 28: the tile is 8 shorter, so each margin is 4 less (11 and 4.5; the pose's box carries its own air).
    // Cook round 29: 112 tall, 14 round a glyph; a pose gives 4 of the air over its head (.tq-socket), 9.5 under its label.
    expect((ANSWER_TILE.height - ANSWER_GLYPH - 4 - TYPE.body.line) / 2).toBeGreaterThanOrEqual(14);
    expect((ANSWER_TILE.height - (ANSWER_POSE - 4) + 2 - TYPE.body.line) / 2).toBeGreaterThanOrEqual(9.5);
    expect(ANSWER_GLYPH).toBeGreaterThanOrEqual(48);
    // Round 18's 69, about 15% larger.
    expect(ANSWER_POSE / 69).toBeCloseTo(1.15, 1);
  });
});

describe('the draft line of a verdict (cook rounds 18 and 19)', () => {
  it("stands on frame Q's draft row, the rest line's row ending 3 px over it (cook round 23) and the sealed time one header step over it, and 11 px of box over the door", () => {
    expect(VERDICT_DRAFT).toEqual(DRAFT_ROW);
    expect(VERDICT_DRAFT).toEqual(ASKED.withSubject.draft);
    expect(VERDICT_AIR).toBe(3);
    expect(VERDICT_DRAFT.top - VERDICT_HEAD.rest.bottom).toBe(VERDICT_AIR);
    expect(VERDICT_DRAFT.top - SEALED_HEAD.time.bottom).toBe(DRAFT_STEP);
    // Cook round 28: 11 px over section 5's apex, 19 over the door, which stands 8 lower.
    expect(DOOR.frame.top - STANDARD_DROP - VERDICT_DRAFT.bottom).toBe(11);
    expect(VERDICT_DRAFT.bottom).toBeLessThanOrEqual(ZONES.line.bottom);
  });

  it('drops the verdict headline group 8 px (cook round 23; 11 in rounds 19 to 22) and the sealed one 8 px under section 5, each keeping its own 4 px step (key 104 to 142)', () => {
    expect(VERDICT_HEAD.key.top - VERDICT.key.top).toBe(8);
    expect(VERDICT_HEAD.rest.top - VERDICT_HEAD.key.bottom).toBe(VERDICT.rest.top - VERDICT.key.bottom);
    expect(SEALED_HEAD.title.top - SEALED.title.top).toBe(8);
    expect(SEALED_HEAD.time.top - SEALED_HEAD.title.bottom).toBe(SEALED.time.top - SEALED.title.bottom);
  });
});

describe('the foot of a verdict (cook rounds 15, 17, 18, 20 and 21)', () => {
  it('stands a 36 px chip with a 44 px target 10 px over the 44 px way out, gutter to gutter at the most, the way out on the dock zone foot over the safe area', () => {
    for (const row of [FOOT_CHIP, FOOT_OUT]) {
      expect([row.left, row.right]).toEqual([FRAME.gutter, FRAME.width - FRAME.gutter]);
      expect(row.right - row.left).toBe(LINE_WIDTH);
    }
    expect(FOOT_OUT.bottom - FOOT_OUT.top).toBe(44);
    expect(FOOT_CHIP.bottom - FOOT_CHIP.top).toBe(36);
    expect(FOOT_CHIP_HIT).toBe(44);
    expect(FOOT_STEP).toBe(10);
    expect(FOOT_PAD).toBe(0);
    expect([FOOT_CHIP.top, FOOT_OUT.top]).toEqual([720, 766]);
    expect(FOOT_OUT.top - FOOT_CHIP.bottom).toBe(FOOT_STEP);
    // The chip's target reaches 4 px past its edges and still stops short of the way out.
    expect(FOOT_CHIP.bottom + (FOOT_CHIP_HIT - 36) / 2).toBeLessThan(FOOT_OUT.top);
    expect(FOOT_OUT.bottom).toBe(ZONES.dock.bottom - FOOT_PAD);
    expect(FRAME.height - FOOT_OUT.bottom).toBeGreaterThanOrEqual(FRAME.safeBottom);
  });

  it('centres the chip between the floor shadow and the way out when no dock line stands over it, the way out on its row (S13, cook round 26)', () => {
    expect(FOOT_CHIP_BARE.bottom - FOOT_CHIP_BARE.top).toBe(36);
    expect([FOOT_CHIP_BARE.left, FOOT_CHIP_BARE.right]).toEqual([FOOT_CHIP.left, FOOT_CHIP.right]);
    const over = FOOT_CHIP_BARE.top - FLOOR_SHADOW_FOOT;
    const under = FOOT_OUT.top - FOOT_CHIP_BARE.bottom;
    expect(Math.abs(over - under)).toBeLessThanOrEqual(1);
    expect(FOOT_CHIP_BARE.top).toBe(705);
    // Its 44 px target stays clear of the plinth and of the way out.
    expect(FOOT_CHIP_BARE.top - (FOOT_CHIP_HIT - 36) / 2).toBeGreaterThan(DOOR.plinthFront.bottom);
    expect(FOOT_CHIP_BARE.bottom + (FOOT_CHIP_HIT - 36) / 2).toBeLessThan(FOOT_OUT.top);
  });

  it('runs the way out gutter to gutter on its row, on the axis (cook round 25, round 22 restored)', () => {
    expect([FOOT_OUT.left, FOOT_OUT.right]).toEqual([FRAME.gutter, FRAME.width - FRAME.gutter]);
    expect(FOOT_OUT.left + FOOT_OUT.right).toBe(FRAME.width);
  });

  it('stands the dock line on the foot of the band between the plinth and the top row of the foot, its capitals 16 px under the floor shadow, with room for two rows', () => {
    for (const hasChip of [true, false]) {
      const band = dockLineBand(hasChip);
      expect(band.top).toBe(DOOR.plinthFront.bottom);
      expect(band.bottom).toBe((hasChip ? FOOT_CHIP : FOOT_OUT).top - CAPTION_STEP);
      expect(band.bottom - band.top).toBeGreaterThanOrEqual(2 * TYPE.body.line);
    }
    // One Body row on the band's foot: its capitals stand about 4 px under the row's top, the floor shadow ends near 680.
    expect(dockLineBand(true).bottom - TYPE.body.line + 4 - 680).toBeGreaterThanOrEqual(16);
  });

  it('keeps Back in the right half of the way out row and the other way on at the left gutter', () => {
    expect(DOCK.right).toBe(DONE);
    expect([DONE.top, DONE.bottom, DONE.right]).toEqual([FOOT_OUT.top, FOOT_OUT.bottom, FOOT_OUT.right]);
    expect([DOCK.left.top, DOCK.left.bottom]).toEqual([DONE.top, DONE.bottom]);
    expect(DOCK.left.left).toBe(FRAME.gutter);
    expect(DOCK_ROW).toEqual(FOOT_OUT);
    expect(DOCK_GAP).toBe(10);
    expect(2 * DOCK_HALF + DOCK_GAP).toBe(LINE_WIDTH);
    expect(DONE.right - DONE.left).toBe(DOCK_HALF);
  });
});

describe('S09 as drawn (cook round 23)', () => {
  it('stands the three counts in three tiles across the column, clear of the floor shadow, over "Already prayed"', () => {
    const { stairs, gap } = START;
    expect([stairs.left, stairs.right]).toEqual([FRAME.gutter, FRAME.width - FRAME.gutter]);
    expect(gap).toBe(14);
    expect((stairs.right - stairs.left - 2 * gap) / 3).toBeGreaterThanOrEqual(100);
    // Cook round 28: the tiles follow the plinth down 8 over "Already prayed", which keeps its row, so they are 8 shorter.
    // Cook round 29: they take 6 back from the gap over them, 20 px under the plinth (20 or more), so they are 64 tall.
    expect(stairs.bottom - stairs.top).toBe(66 - STANDARD_DROP + 6);
    expect(stairs.top - DOOR.plinthFront.bottom).toBe(20);
    expect(stairs.top).toBeGreaterThan(FLOOR_SHADOW_FOOT);
  });

  it('sets the title where every instruction stands, and "Already prayed" as the lesser action drawn 36 px tall with a 44 px target on the dock zone foot', () => {
    expect(START.title.top).toBe(QUESTION.question.top);
    expect(START.prayedHit).toBe(44);
    expect(START.prayed.bottom - START.prayed.top).toBe(36);
    expect((START.prayed.top + START.prayed.bottom) / 2).toBe(ZONES.dock.bottom - 22);
    expect(START.prayed.left + START.prayed.right).toBe(FRAME.width);
    // Its target stops short of the tiles.
    expect(ZONES.dock.bottom - 44 - START.stairs.bottom).toBe(12);
  });

  it('draws each stack as a staircase of even treads on a 60 px bar, with air over the tallest', () => {
    const { base, bar, head } = START.seat;
    expect(base).toBe(60);
    expect(bar).toBe(11);
    for (const n of [2, 3, 4]) expect(Number.isInteger(base / n)).toBe(true);
    // Cook round 28: 14 (22 before the tiles lost 8 to the plinth's drop), 7 px over and under the stack of four.
    // Cook round 29: round 27's 11 px over the stack of four again, and 9 under it.
    expect(head).toBe(11);
    expect(START.stairs.bottom - START.stairs.top - 4 * bar - head).toBe(9);
  });

  it('draws a stack of n as n equal slabs a gap apart, widest at the foot, in the tallest staircase height (cook round 51)', () => {
    const { base, bar } = START.seat;
    const tallest = treads(4)[0]?.[0]?.[1];
    expect(tallest).toBeCloseTo(4 * bar, 9);
    for (const n of [2, 3, 4] as const) {
      const slabs = treads(n);
      expect(slabs).toHaveLength(n);
      const box = (slab: (typeof slabs)[number]) => ({ left: slab[0]?.[0] ?? NaN, bottom: slab[0]?.[1] ?? NaN, top: slab[1]?.[1] ?? NaN, right: slab[2]?.[0] ?? NaN });
      const boxes = slabs.map(box);
      // One thickness for every slab of every stack, and 3 px of tile between neighbours.
      for (const b of boxes) expect(b.bottom - b.top).toBeCloseTo(8.75, 9);
      for (let k = 1; k < n; k += 1) expect((boxes[k - 1]?.top ?? 0) - (boxes[k]?.bottom ?? 0)).toBeCloseTo(3, 9);
      // The foot slab is the full base; each slab over it is base / n narrower, the same tread showing on both sides.
      expect([boxes[0]?.left, boxes[0]?.right]).toEqual([0, base]);
      for (const [k, b] of boxes.entries()) {
        expect(b.left).toBeCloseTo((k * base) / (2 * n), 9);
        expect(base - b.right).toBeCloseTo(b.left, 9);
      }
    }
  });
});

describe('an instrument at work as drawn (cook rounds 12, 15 and 17)', () => {
  it('sets the hint under the instruction, the privacy words just under the door, or a fixed step under the dial', () => {
    const { flat, dial, instruction, hint } = SENSE;
    expect(hint.top - instruction.bottom).toBe(4);
    expect(hint.bottom).toBeLessThanOrEqual(ZONES.line.bottom);
    expect(flat.note.top - DOOR.plinthFront.bottom).toBe(28);
    expect(dial.note.top - DIAL_FOOT).toBe(28);
    for (const dock of [flat, dial]) {
      expect(dock.link.top).toBeGreaterThan(dock.note.bottom);
      expect(dock.link.bottom - dock.link.top).toBe(44);
      expect(dock.link.bottom).toBeLessThanOrEqual(ZONES.dock.bottom);
    }
  });
});

describe('the source view (cook rounds 15, 18 and 19)', () => {
  it('stands the slab a short step under the plinth, so the sheet never cuts the door, and the door 16 px or more under the top bar', () => {
    expect(SOURCE_VIEW.slabTop - SOURCE_VIEW.door.bottom).toBe(16);
    expect(SOURCE_VIEW.door.top).toBeGreaterThanOrEqual(ZONES.topBar.bottom + 16);
  });
});

describe('the privacy mark (cook rounds 11 and 32)', () => {
  it('is a 16 px lens on the centre section 5 gives the dot, smaller than the 36 px outline of the controls beside it', () => {
    expect(TOP.privacy.right - TOP.privacy.left).toBe(BAR_LENS);
    expect(BAR_LENS).toBeLessThan(BAR_DRAWN);
    expect(LENS).toBe(14);
    expect((TOP.privacy.top + TOP.privacy.bottom) / 2).toBe(TOP_BAR.privacy.y);
    expect((TOP.privacy.left + TOP.privacy.right) / 2).toBe(TOP_BAR.privacy.x);
  });
});

describe('home as drawn', () => {
  it('names the three doors in one Lead row a little under the plinth, near the top section 5 gives the labels (cook round 18)', () => {
    const mid = (HOME_LABEL.hit.top + HOME_LABEL.hit.bottom) / 2;
    expect(Math.abs(mid - (HOME.labels.top + TYPE.lead.line / 2))).toBeLessThanOrEqual(4);
    expect(mid - TYPE.lead.line / 2).toBeGreaterThan(DOOR.plinthFront.bottom + 4);
    expect(HOME_LABEL.hit.bottom - HOME_LABEL.hit.top).toBe(44);
  });

  it('sets the way to the sources one step under the labels, at the chip height, with targets that do not overlap', () => {
    expect(HOME_PILL.bottom - HOME_PILL.top).toBe(DOCK_ROW.bottom - DOCK_ROW.top);
    // Round 18's chip row, 706 to 750; the verdicts' foot moved for its own rhythm in cook round 21 and the home stays.
    // Cook round 28: the plinth stands 8 lower and the home group follows it, 714 to 758.
    expect([HOME_PILL.top, HOME_PILL.bottom]).toEqual([706 + STANDARD_DROP, 750 + STANDARD_DROP]);
    const pillHit = HOME_PILL;
    expect(pillHit.top).toBeGreaterThanOrEqual(HOME_LABEL.hit.bottom);
    expect(HOME_PILL.top - HOME_LABEL.hit.bottom).toBeLessThanOrEqual(8);
    expect(pillHit.bottom).toBeLessThanOrEqual(ZONES.dock.bottom);
  });
});
