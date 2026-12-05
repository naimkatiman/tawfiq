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
} from '../contract/stage';
import { MOTION, springEasing } from './motion';
import { DRAFT_ROW, FLOOR_SHADOW_FOOT, SOURCE_VIEW, START, TYPE_SET, answerBox } from './targets';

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
const corner = (point: Point): string => `${atX(tidy(point.x))} ${atY(tidy(point.y))}`;

/** Where a point of the standard stage lands when the stage box is drawn elsewhere (`airOf`). */
type Move = (point: Point) => Point;
const inPlace: Move = (point) => point;

/** The whole screen with the doorway cut out of it: the scrim outside the door. */
export function doorwayWindow(move: Move = inPlace): string {
  const points = doorwayPoints().map(move);
  const [first] = points;
  if (first === undefined) throw new Error('The doorway has no outline');
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${[...points, first].map(corner).join(', ')})`;
}

/** The doorway alone: the scrim inside the door, which only a stop and the framing check use. */
export function doorwayShape(move: Move = inPlace): string {
  return `polygon(${doorwayPoints().map(move).map(corner).join(', ')})`;
}

/**
 * Departure (cook round 54 B, won S03, S09 and S12): critics read the header of a question as crammed onto the arch
 * and the answer cards as hard against the plinth's shadow. On a question and on S09's choice the door is drawn
 * `AIR_SCALE` of its size and centred in the band between the header's last row and the top of the cards; no word,
 * control or card moves. The stage box keeps the canvas's full width and is `AIR_SCALE` as tall: a canvas wider than
 * the reference keeps the camera's 30 degrees (src/door/layout.ts `fitFov`), so the picture is the same one drawn
 * smaller about the axis, with more of the dark room at its sides and no edge cut through the floor's light. The box
 * changes in the frame the screen changes and never moves (`reframes`, styles/frame.css).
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

/**
 * The stage box and the doorway's window for one layout, laid over `rootVars`, or null when the door keeps its place.
 * The window is the doorway as that box draws it, so the scrim's cut-out and the drawn doorway change together.
 */
export function airVars(layout: ScreenModel['layout']): Style | null {
  const air = airOf(layout);
  if (air === null) return null;
  const { scale, stage } = air;
  const move: Move = (point) => ({ x: CENTRE_X + (point.x - CENTRE_X) * scale, y: stage.top + (point.y - CANVAS.top) * scale });
  return { '--stage-t': stage.top, '--stage-h': height(stage), '--doorway-window': doorwayWindow(move), '--doorway-shape': doorwayShape(move) };
}

/**
 * Whether a move between two layouts changes the stage box by the air alone, which happens in one frame, never on the
 * slab's spring. The door's canvas takes a new size only 50 ms after its box stops changing (react-use-measure reports a
 * ResizeObserver change on its scroll debounce), so a box that moved over the spring drew the door at its old size, up to
 * 33 px off the scrim's doorway, and snapped it at the end; under a dissolve it moved the door for 600 ms (L13).
 */
export function reframes(from: ScreenModel['layout'], to: ScreenModel['layout']): boolean {
  return AIR_BANDS[from] !== AIR_BANDS[to];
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
