/**
 * Where the DOM puts things: the pixel targets of `src/contract/stage.ts`, handed to the
 * stylesheet as custom properties. No number of the 390 x 844 frame is written twice, so the
 * scrim window, the labels and the 3D door cannot drift apart when the camera is tuned (G16).
 *
 * The stylesheet works in frame units. `--u` is the length of one frame pixel on this phone
 * and `--ox`, `--oy` are where the frame's corner lands, so a target at (x, y) is drawn at
 * `calc(var(--ox) + x * var(--u))`, `calc(var(--oy) + y * var(--u))`.
 */
import type { CSSProperties } from 'react';
import type { Backdrop, ScreenModel } from '../contract';
import {
  BACKDROP,
  CANVAS,
  CENTRE_X,
  DOCK_PANEL,
  DOOR,
  FRAME,
  LINE_WIDTH,
  SCRIM,
  TOP_BAR,
  TOP_PANEL,
  height,
  width,
  QUESTION,
  type Box,
  type Point,
  type ScrimName,
  type Span,
  type StageCarry,
} from '../contract/stage';
import { MOTION, springEasing } from './motion';
import { DRAFT_ROW, FLOOR_SHADOW_FOOT, SCAN, SOURCE_VIEW, START, TYPE_SET, answerBox } from './targets';

export type Style = CSSProperties & Readonly<Record<`--${string}`, string | number>>;

/** Custom properties for one element, typed so a style attribute takes them. */
export const vars = (values: Readonly<Record<`--${string}`, string | number>>): Style => values;

/** A span with, optionally, its own left and right edge. Without them the box is the text column. */
type Placed = Span & { readonly left?: number; readonly right?: number };

/** The box of an element, for the `.tq-at` rule: top and height always, left and width when it has its own. */
export function at(box: Placed): Style {
  const vertical = { '--t': box.top, '--h': height(box) } as const;
  return box.left === undefined || box.right === undefined ? vertical : { ...vertical, '--l': box.left, '--w': box.right - box.left };
}

/**
 * How far past its drawn edge, above and below, a control takes a press: a chip drawn 36 px
 * tall or a link one line tall still has the 44 px target of section 5.
 */
export function reach(hitHeight: number, drawn: Span): Style {
  return { '--reach': Math.max(0, (hitHeight - height(drawn)) / 2) };
}

/** A box of a given width centred on an x. */
export function centredAt(x: number, boxWidth: number, span: Span): Style {
  return at({ ...span, left: x - boxWidth / 2, right: x + boxWidth / 2 });
}

/** Ink at an opacity. The channels come from the stylesheet's palette, in the form every phone browser of the last years reads. */
const ink = (opacity: number): string => `rgb(var(--ink-rgb) / ${opacity})`;
const atY = (y: number): string => `calc(var(--oy) + ${y} * var(--u))`;
const atX = (x: number): string => `calc(var(--ox) + ${x} * var(--u))`;

/**
 * Ink 80% to y 192, then the eased stops that keep the panel from reading as a letterbox bar.
 *
 * Departure (cook round 13): the panel is solid Ink down to the canvas's top edge (y 180) and
 * eases to 80% by y 192, where section 5 holds 80% from the top. Above the canvas there is
 * nothing for the panel to show through, and at 80% the canvas's top edge stood as a hard
 * line through the draft line of a fired proceed (S13). Solid at the edge, the edge is gone.
 */
function topPanel(): string {
  const stops = [
    `${ink(1)} 0`,
    `${ink(1)} ${atY(CANVAS.top)}`,
    `${ink(TOP_PANEL.opacity)} ${atY(TOP_PANEL.solidTo)}`,
    ...TOP_PANEL.stops.map((stop) => `${ink(stop.opacity)} ${atY(stop.y)}`),
  ];
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}

/** Stops along the lift's radius: the straight runs between them stay far under one code value off the curve. */
const LIFT_STOPS = 20;

/**
 * The mask of the Ink stage's lift (cook round 35): opaque at its centre, falling as (1 - t) ^ power to nothing at
 * the ellipse's edge, so it has no rim. The slate under it and the grain are drawn through it.
 */
function liftMask(): string {
  const { centre, radius, lift } = BACKDROP;
  const stops = Array.from({ length: LIFT_STOPS + 1 }, (_, i) => {
    const t = i / LIFT_STOPS;
    return `rgb(0 0 0 / ${Number(((1 - t) ** lift.power).toFixed(4))}) ${Number((t * 100).toFixed(2))}%`;
  });
  return `radial-gradient(ellipse calc(${radius} * var(--u)) calc(${lift.radiusY} * var(--u)) at ${atX(centre.x)} ${atY(lift.y)}, ${stops.join(', ')})`;
}

/** Nothing above y 660, Ink 92% from y 704 down. */
function dockPanel(): string {
  return `linear-gradient(to bottom, ${ink(0)} ${atY(DOCK_PANEL.fadeFrom)}, ${ink(DOCK_PANEL.opacity)} ${atY(DOCK_PANEL.solidFrom)})`;
}

/** Section 4.1: the doorway is 0.7 wide to each side, and each arc is centred 0.2946 across the axis. */
const DOORWAY_HALF_WIDTH = 0.7;
const DOORWAY_ARC_OFFSET = 0.2946;
const ARC_SEGMENTS = 10;

/**
 * The outline of the doorway on the screen: two jambs up to the spring line and a pointed
 * arch above it, drawn with the proportions of the 3D doorway inside the box it projects to.
 * Clockwise from the left foot.
 */
export function doorwayPoints(): readonly Point[] {
  const { left, right, top, bottom } = DOOR.doorway;
  const spring = DOOR.doorwaySpring;
  const half = (right - left) / 2;
  const offset = (DOORWAY_ARC_OFFSET / DOORWAY_HALF_WIDTH) * half;
  const radiusX = half + offset;
  // The apex lies where the arc crosses the axis. The projection squeezes heights, so the arc is an ellipse.
  const sweep = Math.acos(offset / radiusX);
  const radiusY = (spring - top) / Math.sin(sweep);
  const haunch = Array.from({ length: ARC_SEGMENTS - 1 }, (_, i): Point => {
    const angle = (sweep * (i + 1)) / ARC_SEGMENTS;
    return { x: CENTRE_X + offset - radiusX * Math.cos(angle), y: spring - radiusY * Math.sin(angle) };
  });
  // The right haunch is the left one mirrored, walked back down from the apex.
  const mirrored = haunch.map((_, i): Point => {
    const point = haunch[haunch.length - 1 - i] ?? { x: CENTRE_X, y: top };
    return { x: 2 * CENTRE_X - point.x, y: point.y };
  });
  return [
    { x: left, y: bottom },
    { x: left, y: spring },
    ...haunch,
    { x: CENTRE_X, y: top },
    ...mirrored,
    { x: right, y: spring },
    { x: right, y: bottom },
  ];
}

const tidy = (value: number): number => Math.round(value * 100) / 100;
/** How a corner of an outline is written for the stylesheet. */
type Corner = (point: Point) => string;
const corner: Corner = (point) => `${atX(tidy(point.x))} ${atY(tidy(point.y))}`;

/** Where a point of the standard stage lands when the stage box is drawn elsewhere (`airOf`). */
type Move = (point: Point) => Point;
const inPlace: Move = (point) => point;

/** The whole screen with the doorway cut out of it: the scrim outside the door. */
export function doorwayWindow(move: Move = inPlace, write: Corner = corner): string {
  const points = doorwayPoints().map(move);
  const [first] = points;
  if (first === undefined) throw new Error('The doorway has no outline');
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${[...points, first].map(write).join(', ')})`;
}

/** The doorway alone: the scrim inside the door, which only a stop and the framing check use. */
export function doorwayShape(move: Move = inPlace, write: Corner = corner): string {
  return `polygon(${doorwayPoints().map(move).map(write).join(', ')})`;
}

/**
 * Departure (cook round 54 B, won S03, S09 and S12): critics read the header of a question as crammed onto the arch
 * and the answer cards as hard against the plinth's shadow. On a question and on S09's choice the door is drawn
 * `AIR_SCALE` of its size and centred in the band between the header's last row and the top of the cards; no word,
 * control or card moves. The stage box keeps the canvas's full width and is `AIR_SCALE` as tall: a canvas wider than
 * the reference keeps the camera's 30 degrees (src/door/layout.ts `fitFov`), so the picture is the same one drawn
 * smaller about the axis, with more of the dark room at its sides and no edge cut through the floor's light. The box
 * changes in the frame the screen changes and never rides a transition (styles/frame.css): the door carries its own
 * picture from the old box to the new one (src/door/glide.ts).
 */
const AIR_SCALE = 0.92;
/** The door on the standard stage, from the arch's apex to the end of the plinth's floor shadow. */
const AIR_OBJECT: Span = { top: DOOR.frame.top, bottom: FLOOR_SHADOW_FOOT };
const AIR_BANDS: Partial<Readonly<Record<ScreenModel['layout'], Span>>> = {
  question: { top: DRAFT_ROW.bottom, bottom: answerBox(QUESTION.hollowSocket).top },
  start: { top: START.title.bottom, bottom: START.stairs.top },
};
const middle = (span: Span): number => (span.top + span.bottom) / 2;

/** How a screen draws the door when it gives it air: the scale and the stage box. */
export interface Air {
  readonly scale: number;
  readonly stage: Box;
}

/** The air a layout gives the door, or null for a screen without a question, which keeps the standard stage. */
export function airOf(layout: ScreenModel['layout']): Air | null {
  const band = AIR_BANDS[layout];
  if (band === undefined) return null;
  const top = middle(band) - (middle(AIR_OBJECT) - CANVAS.top) * AIR_SCALE;
  return { scale: AIR_SCALE, stage: { left: CANVAS.left, right: CANVAS.right, top, bottom: top + height(CANVAS) * AIR_SCALE } };
}

/** Where a layout's stage box draws a point of the standard stage. */
function stageMove(layout: ScreenModel['layout'] | undefined): Move {
  const air = layout === undefined ? null : airOf(layout);
  if (air === null) return inPlace;
  const { scale, stage } = air;
  return (point) => ({ x: CENTRE_X + (point.x - CENTRE_X) * scale, y: stage.top + (point.y - CANVAS.top) * scale });
}

/**
 * The stage box and the doorway's window for one layout, laid over `rootVars`, or null when the door keeps its place.
 * The window is the doorway as that box draws it, so the scrim's cut-out and the drawn doorway change together.
 */
export function airVars(layout: ScreenModel['layout']): Style | null {
  const air = airOf(layout);
  if (air === null) return null;
  const move = stageMove(layout);
  return { '--stage-t': air.stage.top, '--stage-h': height(air.stage), '--doorway-window': doorwayWindow(move), '--doorway-shape': doorwayShape(move) };
}

/**
 * The door eases its picture from one stage box to the next (src/door/glide.ts), where it used to jump, and says on
 * every frame of that move how far the picture still is from its place (contract `StageCarry`). What the page draws in
 * register with the door is carried with it, so no frame shows the camera image past the arch or the finder off the
 * opening: the backdrop (the scrim's doorway, the lift's cut-out and the finder), the scan corners and home's labels.
 */
export const CARRIED = '.tq-back, .tq-scan, .tq-label';
/** The backdrop among them, which holds the doorway's two outlines. */
const HOLDS_DOORWAY = '.tq-back';
/**
 * A label is drawn where its own screen's stage box puts the roundels, and stays there while its words leave under the
 * next screen's box. The backdrop and the corners are drawn for the box the page has now (styles/frame.css).
 */
const DRAWN_FOR_ITS_SCREEN = '.tq-label';
/** Every property `carriedVars` sets, to be taken off a part when the door has landed. */
export const CARRY_VARS = ['--carry-k', '--carry-x', '--carry-y', '--doorway-window', '--doorway-shape'] as const;

/** A carry's numbers as the stylesheet takes them: four decimals, a hundredth of a px over the whole frame. */
const fine = (value: number): number => Math.round(value * 1e4) / 1e4;

/** A corner of the settled page drawn where a carry puts it. */
const carriedCorner =
  (carry: StageCarry): Corner =>
  (point) =>
    `calc(${fine(carry.scale)} * (${atX(tidy(point.x))}) + ${fine(carry.x)}px) calc(${fine(carry.scale)} * (${atY(tidy(point.y))}) + ${fine(carry.y)}px)`;

/** A layout by the name an element carries (`data-layout`), when it is one that gives the door air. */
const airedBy = (name: string | undefined): ScreenModel['layout'] | undefined => (Object.keys(AIR_BANDS) as ScreenModel['layout'][]).find((layout) => layout === name);
/** The stage as a layout draws it: its scale and the top of its box. */
function stageOf(layout: ScreenModel['layout'] | undefined): { readonly scale: number; readonly top: number } {
  const air = layout === undefined ? null : airOf(layout);
  return air === null ? { scale: 1, top: CANVAS.top } : { scale: air.scale, top: air.stage.top };
}

/**
 * What one carried part is given for a frame of the door's move: the carry, which styles/frame.css turns into a move of
 * the finder, the corners and the labels, and for the backdrop the layout's own doorway with every corner carried, laid
 * over the root's. The carry is told for the page's layout. A part drawn for another screen's box (a leaving label) is
 * first taken from that box to the page's, so it too is drawn where the door is and not where the next screen will
 * put it. `layout` is the root's `data-layout` as the page has it now, `screen` the `data-layout` of the layer the part
 * stands in, and `part` the part's own selector match (`Element.matches`).
 */
export function carriedVars(layout: string | undefined, carry: StageCarry, part: (selector: string) => boolean, screen?: string): Style {
  const page = stageOf(airedBy(layout));
  const drawn = part(DRAWN_FOR_ITS_SCREEN) && screen !== undefined ? stageOf(airedBy(screen)) : page;
  // From the box the part was drawn for to the page's: a scale about the axis, and the top of one box onto the other's.
  const between = page.scale / drawn.scale;
  const [alongX, alongY] = [(1 - between) * CENTRE_X, page.top - between * drawn.top];
  const moved = (origin: string, along: number, rest: number): string =>
    between === 1 && along === 0 ? `${fine(rest)}px` : `calc(${fine(carry.scale * (1 - between))} * var(${origin}) + ${fine(carry.scale * along)} * var(--u) + ${fine(rest)}px)`;
  const own = vars({ '--carry-k': fine(carry.scale * between), '--carry-x': moved('--ox', alongX, carry.x), '--carry-y': moved('--oy', alongY, carry.y) });
  if (!part(HOLDS_DOORWAY)) return own;
  const [move, write] = [stageMove(airedBy(layout)), carriedCorner(carry)];
  return { ...own, '--doorway-window': doorwayWindow(move, write), '--doorway-shape': doorwayShape(move, write) };
}

/** The type scale as the screens set it (`TYPE_SET`: section 3.2 with Small at 14 / 20). */
const typeVars = (): Readonly<Record<`--${string}`, number>> =>
  Object.fromEntries(
    Object.entries(TYPE_SET).flatMap(([name, style]) => [
      [`--${name}-size`, style.size],
      [`--${name}-line`, style.line],
      [`--${name}-weight`, style.weight],
      [`--${name}-strong`, style.strong],
    ]),
  );

/** Every frame-wide value the stylesheet reads, set once on the root element. */
export function rootVars(): Style {
  const press = springEasing(MOTION.press.response, MOTION.press.zeta);
  const source = springEasing(MOTION.source.response, MOTION.source.zeta);
  return {
    '--fw': FRAME.width,
    '--fh': FRAME.height,
    '--ft': FRAME.safeTop,
    '--fb': FRAME.safeBottom,
    '--gutter': FRAME.gutter,
    '--column': LINE_WIDTH,
    ...typeVars(),
    '--wordmark-size': TOP_BAR.wordmarkSize,
    '--wordmark-weight': TOP_BAR.wordmarkWeight,
    '--stage-t': CANVAS.top,
    '--stage-h': height(CANVAS),
    '--stage-w': width(CANVAS),
    '--source-l': SOURCE_VIEW.stage.left,
    '--source-t': SOURCE_VIEW.stage.top,
    '--source-w': width(SOURCE_VIEW.stage),
    '--source-h': height(SOURCE_VIEW.stage),
    '--panel-top': topPanel(),
    '--panel-dock': dockPanel(),
    '--glow-x': BACKDROP.centre.x,
    '--glow-y': BACKDROP.centre.y,
    '--lift-mask': liftMask(),
    '--grain-tile': BACKDROP.grainTile,
    '--grain-opacity': BACKDROP.grainOpacity,
    '--doorway-window': doorwayWindow(),
    '--doorway-shape': doorwayShape(),
    '--feed-x': FEED.origin.x,
    '--feed-y': FEED.origin.y,
    '--feed-rx': FEED.mask.rx,
    '--feed-ry': FEED.mask.ry,
    '--feed-from': `${FEED.mask.from * 100}%`,
    '--edge-rx': SCRIM_EDGE.rx,
    '--edge-ry': SCRIM_EDGE.ry,
    '--edge-from': `${SCRIM_EDGE.from * 100}%`,
    '--edge-ink': SCRIM_EDGE.ink,
    '--in-ms': `${MOTION.textInMs}ms`,
    '--out-ms': `${MOTION.textOutMs}ms`,
    '--rise': MOTION.textRisePx,
    '--dissolve-ms': `${MOTION.dissolveMs}ms`,
    '--stage-ms': `${MOTION.stageMs}ms`,
    '--press-scale': MOTION.pressScale,
    '--press-ease': press.easing,
    '--press-ms': `${Math.round(press.ms)}ms`,
    '--source-ease': source.easing,
    '--source-ms': `${Math.round(source.ms)}ms`,
    '--source-out-ms': `${MOTION.sourceOutMs}ms`,
  };
}

/**
 * The Ink the scrim adds toward the frame's edges, outside the doorway (a departure from the
 * even scrim of 4.3, recorded in cook round 6): an ellipse on the stage centre, clear to
 * `from` of its radii and this much Ink at its rim. Over the 45% of the looking feed the sides
 * reach about 63% and the corners 69%; next to the door the row's own value holds.
 */
export const SCRIM_EDGE = { rx: 240, ry: 360, from: 0.3, ink: 0.45 } as const;

/** Two scrims stay even: the front camera of S10, where the person filmed stands toward the edges, and the flat dark stage of a stop (3.1). */
const EVEN_SCRIMS: readonly ScrimName[] = ['framing', 'stop'];

/**
 * Departure from 4.3 (cook round 15, lead decision): behind the food door the camera image is
 * drawn smaller, about the doorway's centre, so a code held up to the door sits whole between
 * the leaves of every pose: the narrowest opening is the proceed pose's, the 158 px doorway less
 * the 31 px each leaf keeps (96 px), and a code that fills the looking opening (144 px, its first
 * digit 16 px further out) has to fit inside it with `margin` either side. The image is masked
 * to an ellipse that is whole across the doorway and gone before its own edge, so the room
 * outside the arch falls to Ink and the white frame stands clear of it, where a full-bleed feed
 * under a 45% scrim read as a muddy grey that flattened the frame. The barcode reader works on
 * the camera's own frames, so the drawn size changes nothing it reads; a person filling the
 * opening holds the code nearer, which only helps it. S10's front camera is drawn whole.
 */
const LEAD_DIGIT = 16;
const FEED_MARGIN = 4;
export const FEED = {
  scale: (width(DOOR.doorway) - 2 * DOOR.proceedBlade - 2 * FEED_MARGIN) / (DOOR.lookingOpening + LEAD_DIGIT),
  origin: { x: CENTRE_X, y: (DOOR.doorway.top + DOOR.doorway.bottom) / 2 },
  /** The mask's ellipse in the image's own px, before the scale: opaque to `from` of its radii. */
  mask: { rx: FRAME.width / 2, ry: FRAME.height / 2, from: 0.72 },
} as const;

/** How the camera image is drawn for one row of the scrim table: smaller and masked behind the food door, whole for the front camera. */
export function feedVars(name: ScrimName): Style {
  return { '--feed-scale': name === 'framing' ? 1 : FEED.scale };
}

/**
 * Cook round 62 (lead decision, won S02 3 to 0): S02 draws the camera image as a viewfinder seen through the doorway.
 * Round 61's critics read S02's camera image as "a flat grey card pasted inside the arch" and its scan window as hard
 * to find: the image in the open door was one evenly lit picture whose only shade was the door's wide soft falloff
 * (src/door/dims.ts `FEED_SHADE`, 0.82 at the leaves' edges, 0.6 about 3 px in and nothing about 43 px in), so nothing
 * in it read as lying behind the frame, and the band round the window was only a fifth darker than the window. Over the
 * camera image of the looking scrim, under the door, two layers of black, as the door's own shade over the image is
 * (Ink's slight blue turned the dimmed image teal):
 *
 * - `dim` over the whole opening outside the scan window, clear from `window.inset` inside `SCAN.box`, under the heavy
 *   corners and rounded as they are, over a soft edge (`window.soft`, a Gaussian sigma in px). On the box's edge, the
 *   corners' outer edge, the dim is 0.83 of its strength and a px further out 0.94; inside the box it falls from half
 *   at the clear edge to under a tenth 4 px in, where the corners do not cover it. So the window is the one bright
 *   target and, past its first few px, is drawn as it was;
 * - the frame's own shadow on the image, `shade.ink` under the frame and clear `shade.inset` in from the opening's
 *   edge, moved `shade.key` down and right, away from the key light on the upper left: deepest under the head and down
 *   the left side, thin down the right, soft over `shade.soft`.
 *
 * Measured on S02 at 390 px: the band round the window at L* 21 against the window's 51 (round 61: 39), its first 5 px
 * under the head at L* 2 to 4 (round 61: 16 to 25), the window and the code in it unchanged to the tenth of an L*.
 *
 * The opening is drawn as the camera shows it in the looking pose (`opening`): the leaf-plane doorway's arch, rising
 * `archRise` of its rise as drawn, over the edges of the open leaves, `leaf.inset` inside the contract's looking
 * opening at the spring line and closing in by `leaf.lean` a px further down. Measured on r79 S02 (left edge 124.8 at
 * y 366 to 127.7 at y 556; arch within 0.8 px on the left haunch and 1 to 2 px above it on the right), then set 0.5 px
 * outside what that render showed. The shade runs from the apron to the lit part, so no sliver is left unshaded either
 * way; the margin puts the shade's edge 0.5 px under the leaves, which thins the band seen down the right from 1.5 px
 * to about 1. Against the door itself, posed and projected (place.projection.test.ts), the leaves' edges stand 0.5 px
 * inside the drawn ones from the arch down to their feet and the frame's arch up to 0.83 px inside the drawn one,
 * across the edge; that test holds both to 1 px. Both layers end on `apron`, the doorway grown about its middle, which
 * the frame and the plinth cover. Value only, no hue, no glow, nothing radial.
 */
export const FINDER = {
  dim: 0.42,
  window: { inset: 1.5, soft: 1.6 },
  shade: { ink: 0.65, inset: 4, key: { x: 2.5, y: 4 }, soft: 1.5 },
  opening: { leaf: { inset: 2, lean: 0.0153 }, archRise: 0.89 },
  apron: 1.1,
} as const;

/** Where a point lands when the doorway is grown `by` about its middle. */
const DOORWAY_MIDDLE: Point = { x: (DOOR.doorway.left + DOOR.doorway.right) / 2, y: (DOOR.doorway.top + DOOR.doorway.bottom) / 2 };
const grownBy =
  (by: number) =>
  (point: Point): Point => ({ x: DOORWAY_MIDDLE.x + (point.x - DOORWAY_MIDDLE.x) * by, y: DOORWAY_MIDDLE.y + (point.y - DOORWAY_MIDDLE.y) * by });

/** The doorway grown `FINDER.apron` about its middle: under the frame and the plinth all round, where the finder ends. */
export function finderApron(): readonly Point[] {
  return doorwayPoints().map(grownBy(FINDER.apron));
}

/**
 * Keeps the part of a convex polygon where `side` is not negative; `side` is linear, so each crossing is found by
 * interpolation. A corner lying on the line is kept once (round 62 review L3): an edge from or to it does not cross the
 * line, so no copy of it leaves an edge of no length, which `insetConvex` would turn into corners of NaN.
 */
export function clipConvex(points: readonly Point[], side: (point: Point) => number): readonly Point[] {
  return points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length] ?? point;
    const [here, there] = [side(point), side(next)];
    const kept = here >= 0 ? [point] : [];
    if (here * there >= 0) return kept;
    const t = here / (here - there);
    return [...kept, { x: point.x + (next.x - point.x) * t, y: point.y + (next.y - point.y) * t }];
  });
}

/** Half the clear width between the open leaves' edges at a height, as drawn in the looking pose (`FINDER.opening.leaf`). */
const leafHalf = (y: number): number => DOOR.lookingOpening / 2 - FINDER.opening.leaf.inset - FINDER.opening.leaf.lean * (y - DOOR.doorwaySpring);

/**
 * The opening the camera image shows through in the looking pose, as drawn: the doorway's arch at `archRise` of its
 * rise, cut at each side by an open leaf's edge, down to the doorway's foot under the plinth. Clockwise from where the
 * left leaf's edge meets the arch.
 */
export function finderOpening(): readonly Point[] {
  const { archRise } = FINDER.opening;
  const raised = doorwayPoints().map((point): Point => (point.y <= DOOR.doorwaySpring ? { x: point.x, y: DOOR.doorway.top + (point.y - DOOR.doorway.top) * archRise } : point));
  const left = clipConvex(raised, (point) => point.x - (CENTRE_X - leafHalf(point.y)));
  return clipConvex(left, (point) => CENTRE_X + leafHalf(point.y) - point.x);
}

/** The unit normal of an edge that points inside a polygon running clockwise on a y-down screen, to the right of the edge. */
function inwardOf(from: Point, to: Point): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
}

/** A convex polygon moved `by` inward, each corner along its mitre, so every edge keeps its direction. Clockwise on the screen. */
export function insetConvex(points: readonly Point[], by: number): readonly Point[] {
  return points.map((point, i) => {
    const before = inwardOf(points[(i + points.length - 1) % points.length] ?? point, point);
    const after = inwardOf(point, points[(i + 1) % points.length] ?? point);
    const mitre = by / (1 + before.x * after.x + before.y * after.y);
    return { x: point.x + (before.x + after.x) * mitre, y: point.y + (before.y + after.y) * mitre };
  });
}

/** The part of the opening the frame's shadow leaves lit: the opening `shade.inset` in all round, moved `shade.key` away from the key light. */
export function finderLit(): readonly Point[] {
  const { inset, key } = FINDER.shade;
  return insetConvex(finderOpening(), inset).map((point) => ({ x: point.x + key.x, y: point.y + key.y }));
}

/** The clear scan window: `SCAN.box` brought in by `window.inset`, under the heavy corners. */
export function finderWindow(): Box {
  const { inset } = FINDER.window;
  return { left: SCAN.box.left + inset, right: SCAN.box.right - inset, top: SCAN.box.top + inset, bottom: SCAN.box.bottom - inset };
}

/** The window's corner radius: round about the heavy corners' own centres, `window.inset` inside their outer edge. */
export const FINDER_WINDOW_RADIUS = SCAN.radius + SCAN.stroke / 2 - FINDER.window.inset;

const ring = (points: readonly Point[]): string => `M${points.map((point) => `${tidy(point.x)} ${tidy(point.y)}`).join('L')}Z`;

function roundedBox(box: Box, radius: number): string {
  const [l, r, t, b, k] = [box.left, box.right, box.top, box.bottom, radius].map(tidy) as [number, number, number, number, number];
  return `M${l + k} ${t}H${r - k}A${k} ${k} 0 0 1 ${r} ${t + k}V${b - k}A${k} ${k} 0 0 1 ${r - k} ${b}H${l + k}A${k} ${k} 0 0 1 ${l} ${b - k}V${t + k}A${k} ${k} 0 0 1 ${l + k} ${t}Z`;
}

/** The two shapes of the finder in frame px, each filled even-odd: the dim with the window cut out, the shade with the lit part cut out. */
export function finderPaths(): { readonly dim: string; readonly shade: string } {
  const apron = ring(finderApron());
  return { dim: `${apron}${roundedBox(finderWindow(), FINDER_WINDOW_RADIUS)}`, shade: `${apron}${ring(finderLit())}` };
}

/**
 * Whether the finder is drawn over a backdrop: the live camera of the looking scrim, which only S02 shows. The feed is
 * read as well as the scrim (round 62 review L2), so a still behind the looking scrim, which no screen shows, is no
 * viewfinder.
 */
export const findsOver = (backdrop: Backdrop): boolean => backdrop.kind === 'camera' && backdrop.feed === 'live' && backdrop.scrim === 'looking';

/**
 * Round 62 review L1: where the stage's air move (`airOf`) carries an element whose top left stands at frame (`left`,
 * `top`), as a CSS transform about that corner, or null on a layout that keeps the standard stage. A question met again
 * on a rescan (S02 to S03, src/app/food.ts) draws the door `AIR_SCALE` of its size from the frame the screen changes
 * in, so the finder and the corners, fading out over the door's dissolve, are drawn where it now stands.
 */
export function airMove(layout: ScreenModel['layout'], left: number, top: number): string | null {
  const air = airOf(layout);
  if (air === null) return null;
  const { scale, stage } = air;
  const dx = (1 - scale) * (CENTRE_X - left);
  const dy = stage.top - CANVAS.top * scale - (1 - scale) * top;
  return `translate(calc(${tidy(dx)} * var(--u)), calc(${tidy(dy)} * var(--u))) scale(${scale})`;
}

/** The finder's own move on a layout (`airMove` of the frame's corner); none on the standard stage. */
export function finderMove(layout: ScreenModel['layout']): Style | undefined {
  const move = airMove(layout, 0, 0);
  return move === null ? undefined : { transform: move, transformOrigin: '0 0' };
}

/*
 * Round 62 review M2. The corners are drawn over the door's canvas, so wherever a leaf swings across them they would be
 * drawn on its face: on each new pack's first read (88 to 40 degrees, src/food/barcode.ts) and through the 30 to 88
 * degree arrival from Home. Under the canvas, in the finder, the leaves would hide them as they hide the image, but the
 * door lays its own shade over the opening's edges there (src/door/dims.ts `FEED_SHADE`, from 0.82 on the leaves'
 * edges), which would dim the corners to about 0.7 of their value where they stand 4 to 8 px inside the leaves: the
 * still would change. So they stay over the canvas, shown only while the door's stance is looking with no read, and come
 * and go behind the leaves: a clip from each side follows the leaves' edges, a frame ahead of them as they close
 * (`wipe`) and two behind as they open (`reveal`), while their opacity runs the stage's 240 ms (styles/frame.css).
 *
 * The leaves' angles are the door's own motion table (spec 3.4: the first read on the seat spring, every opening on the
 * swing spring), stepped as the door steps them (`leafAt`), and their edges are as S02's camera shows them (`LEAF_EDGE`);
 * place.projection.test.ts holds both to the posed door at every 1/120 s step. The door and the corners' transitions
 * start on the first frame drawn after the change, the corners' never later than the door's, so the reveal trails by a
 * frame more. It is timed from shut (0 degrees), the slowest a door comes to the looking stance from, so it trails any
 * real arrival further (from rest at 30, held at 24, a lost read at 40).
 */
const LEAVES = { looking: 88, firstRead: 40, seat: { response: 0.22, zeta: 1 }, swing: { response: 0.38, zeta: 1 } } as const;

/** The leaf angle `ms` into a move from `from` to `to` on `spring`, as src/door/spring.ts steps it: semi-implicit Euler at 1/120 s, whole steps. */
function leafAt(from: number, to: number, spring: { readonly response: number; readonly zeta: number }, ms: number): number {
  const omega = (2 * Math.PI) / spring.response;
  const [k, c, dt] = [omega * omega, 2 * spring.zeta * omega, 1 / 120];
  let [x, v] = [from, 0];
  for (let step = Math.floor((Math.max(0, ms) * 120) / 1000 + 1e-9); step > 0; step -= 1) {
    v += (-k * (x - to) - c * v) * dt;
    x += v * dt;
  }
  return x;
}

/**
 * The open leaves' edges, px from the axis, nearest it over the corners' height (at y 508.67, two thirds of a px under
 * the scan box's foot: the leaves close in lower down), by leaf angle, measured on the posed door; under about 36
 * degrees the leaves meet. Between rows the edge is read on the straight line, within a tenth of a px of the door's.
 * place.projection.test.ts holds the table and those lines within a tenth of a px of the nearest leaf edge it finds at
 * the scan box's top, middle and foot (y 412, 460 and 508), at each whole degree from 36 to 89 and at 89.5.
 */
const LEAF_EDGE: readonly (readonly [deg: number, px: number])[] = [
  [36, 0.4],
  [40, 5.04],
  [45, 11.23],
  [50, 17.8],
  [55, 24.72],
  [60, 31.95],
  [65, 39.45],
  [68, 44.07],
  [69, 45.45],
  [72, 48.87],
  [76, 53.5],
  [80, 58.24],
  [84, 63.06],
  [88, 67.95],
  [89.5, 69.79],
];

/** How far from the axis the open leaves' nearer edge stands at a leaf angle, by `LEAF_EDGE` (0 where they meet). */
export function leafEdgeAt(deg: number): number {
  const first = LEAF_EDGE[0] ?? [0, 0];
  const last = LEAF_EDGE[LEAF_EDGE.length - 1] ?? first;
  if (deg < first[0]) return 0;
  if (deg >= last[0]) return last[1];
  const after = LEAF_EDGE.findIndex(([angle]) => angle > deg);
  const [d1, e1] = LEAF_EDGE[after] ?? last;
  const [d0, e0] = LEAF_EDGE[after - 1] ?? first;
  return e0 + ((e1 - e0) * (deg - d0)) / (d1 - d0);
}

const FRAME_MS = 1000 / 60;
const CLIP_STOPS = 24;

/** A clip's run as a CSS transition: how long, and its `linear()` easing sampled `CLIP_STOPS` times over it. */
export interface ClipRun {
  readonly ms: number;
  readonly easing: string;
  /** The share of the run the clip has made at a time, 0 to 1, as the easing draws it. */
  readonly at: (ms: number) => number;
}

/**
 * The corners' clip from each side: how far it has run (0 open, 1 shut away) at a time, given where the leaves' edge
 * stands then. The corners' ink runs from `CORNERS_OUT` px out of the axis to `CORNERS_OUT - CORNERS_REACH`, so the clip
 * that keeps them inside the edge has run (outer - edge) / reach.
 */
const CORNERS_OUT = CENTRE_X - SCAN.box.left;
const CORNERS_REACH = SCAN.arm + SCAN.stroke;
const shut = (edge: number): number => Math.min(1, Math.max(0, (CORNERS_OUT - edge) / CORNERS_REACH));

function clipRun(progress: (ms: number) => number): ClipRun {
  const done = (ms: number): boolean => progress(ms) >= 1 - 1e-9;
  let ms = 0;
  while (!done(ms) && ms < 2000) ms += 1;
  const stops = Array.from({ length: CLIP_STOPS + 1 }, (_, i) => Math.round(progress((ms * i) / CLIP_STOPS) * 10000) / 10000);
  const share = (t: number): number => {
    if (ms === 0) return stops[CLIP_STOPS] ?? 1;
    const x = (Math.min(Math.max(t, 0), ms) / ms) * CLIP_STOPS;
    const i = Math.min(CLIP_STOPS - 1, Math.floor(x));
    const [a = 0, b = 1] = [stops[i], stops[i + 1]];
    return a + (b - a) * (x - i);
  };
  return { ms, easing: `linear(${stops.join(', ')})`, at: share };
}

/** The corners' show: their clip's shut share of the box's width, its wipe as the leaves close and its reveal as they open. */
export const SCAN_SHOW = {
  /** A px and a half past the corners' reach, so their anti-aliased ends go too. */
  closed: (CORNERS_REACH + 1.5) / (SCAN.box.right - SCAN.box.left),
  /** Shut as far as the leaves will be a frame from now, as the first read swings them in: progress 1 is shut. */
  wipe: clipRun((ms) => shut(leafEdgeAt(leafAt(LEAVES.looking, LEAVES.firstRead, LEAVES.seat, ms + FRAME_MS)))),
  /** Open as far as the leaves were two frames ago, opening from shut: progress 1 is open. */
  reveal: clipRun((ms) => 1 - shut(leafEdgeAt(leafAt(0, LEAVES.looking, LEAVES.swing, ms - 2 * FRAME_MS)))),
} as const;

/** The corners' own custom properties: their clip's runs and, for a layout with air, the stage's move from their corner. */
export function scanShowVars(): Style {
  const { box } = SCAN;
  const moves = Object.fromEntries(
    (Object.keys(AIR_BANDS) as ScreenModel['layout'][]).flatMap((layout) => {
      const move = airMove(layout, box.left, box.top);
      return move === null ? [] : [[`--scan-air-${layout}`, move]];
    }),
  );
  return vars({
    '--scan-closed': `${tidy(SCAN_SHOW.closed * 100)}%`,
    // A frame at 60 Hz, which keeps a dissolve's fades of the corners clear of the frame its door swaps in.
    '--scan-frame-ms': `${Math.ceil(FRAME_MS)}ms`,
    '--scan-wipe-ms': `${SCAN_SHOW.wipe.ms}ms`,
    '--scan-wipe-ease': SCAN_SHOW.wipe.easing,
    '--scan-reveal-ms': `${SCAN_SHOW.reveal.ms}ms`,
    '--scan-reveal-ease': SCAN_SHOW.reveal.easing,
    ...moves,
  });
}

/** Which lift a screen shows behind the arch: the Ink stage's whole, the same outside a still's doorway, or none. */
export type Lift = 'stage' | 'still' | null;

/** The still rows whose doorway the leaves keep shut, and the screens that stand a verdict or a question on one. */
const LIFTED_SCRIMS: readonly ScrimName[] = ['held', 'stop'];
const LIFTED_LAYOUTS: readonly ScreenModel['layout'][] = ['question', 'verdict'];

/**
 * Departure (cook round 37, lead decision): every verdict and question shows the round 35 lift behind the arch, drawn
 * the same way and as strong, so the stage reads as one place across the flow. That includes section 3.3's flat Ink of
 * a stop, which the model still names, and a question or verdict over a scrimmed still, where the lift lies above the
 * scrim and outside the doorway, so it covers the dimmed room and never lightens the camera image. A live feed and the
 * lookup over its still (S24) keep the camera as it was.
 */
export function liftOf(backdrop: Backdrop, layout: ScreenModel['layout'], corridor: boolean): Lift {
  // Cook round 56: the room of a proceed over a scanned still (S04, contract `DoorSetting.corridor`) stays the plain
  // Ink the still's scrim left, so only the doorway changes.
  if (backdrop.kind === 'ink') return corridor ? null : 'stage';
  if (backdrop.kind === 'black' || backdrop.feed === 'live') return null;
  return LIFTED_SCRIMS.includes(backdrop.scrim) && LIFTED_LAYOUTS.includes(layout) ? 'still' : null;
}

/** The Ink over the camera image for one row of the scrim table (section 4.3). */
export function scrimVars(name: ScrimName): Style {
  const row = SCRIM[name];
  return { '--scrim-out': row.outside, '--scrim-in': row.inside, '--scrim-edge': EVEN_SCRIMS.includes(name) ? 0 : 1 };
}
