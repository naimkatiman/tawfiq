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
  SOURCE,
  TOP_BAR,
  TOP_PANEL,
  ZONES,
  height,
  width,
  type Point,
  type ScrimName,
  type Span,
} from '../contract/stage';
import { MOTION, springEasing } from './motion';
import { SOURCE_VIEW, TYPE_SET } from './targets';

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

/**
 * Departure (cook round 46, lead decision): the Ink stage is a wall the door stands in front of, lit by a source above
 * and in front of it, out of frame. Round 35's lift, an ellipse round the arch head, read as a small glow (r45, nearly
 * every shot: "a flat near-black void, so the object stands in no place"). The wash is the stage slate drawn through
 * the product of two eased ramps, one across the screen and one down it, so its brightest part is a broad band behind
 * the door's upper half and shoulders, it never follows the arch's outline, and its iso-lines are rounded rectangles,
 * not a ring. Across, it is whole `inner` of the frame's half width either side of the door's axis and gone at `outer`
 * of it (on the standard view about 30 px in from each screen edge). Down, it rises from the Ink at the foot of the
 * header (`WASH_HEAD`), or `rise` of the door's height above its band where that is lower, to whole at `band.top` of
 * the door's height under its apex, stays whole to `band.bottom`, then falls, passing `floorShare` where the floor's
 * far edge meets the wall behind the plinth (`DoorStanding.floor`), and is gone a little under it. Every ramp is half
 * a cosine, so it leaves and meets its flat with no kink.
 */
export const WASH = {
  inner: 0.85,
  outer: 1.3,
  band: { top: 0.06, bottom: 0.39 },
  /** The rise is at most this share of the door's height long, so over the half-size door of the sheet it is no beam. */
  rise: 0.32,
  /** About L* 7.5 over the Ink at the floor's far edge, where the whole slate is L* 14.6 and the Ink L* 4.1. */
  floorShare: 0.36,
  /** Stops along each ramp: the straight runs between them stay far under one code value off the curve. */
  stops: 16,
} as const;

/** Where the door stands on the screen: the standard view, the dial (S14), the grown source view (S08), or half size over a sheet (S16). */
export type DoorPlace = 'standard' | 'dial' | 'source' | 'sheet';

/**
 * The door as the wash needs it: its axis, the half width of its frame, its apex, its foot (the plinth's) and the y
 * where the floor's far edge meets the wall behind it. The floor's edge is read off the round 43 stills, as a share
 * of the door's height under its apex: 0.75 on the standard view (y 555 on S01), 0.62 from the higher dial camera
 * (y 475 on S14) and 0.82 from the source camera (y 430 on S08).
 */
export interface DoorStanding {
  readonly x: number;
  readonly half: number;
  readonly top: number;
  readonly foot: number;
  readonly floor: number;
}

const standing = (top: number, foot: number, half: number, floorShare: number): DoorStanding => ({ x: CENTRE_X, half, top, foot, floor: top + floorShare * (foot - top) });
const STANDARD_HALF = width(DOOR.frame) / 2;
/** The source camera's picture is the standard one at about this size: the door's height on S16 over its height on S01. */
const SHEET_SCALE = height(SOURCE.door) / (DOOR.plinthFront.bottom - DOOR.frame.top);

export const DOOR_STANDINGS: Readonly<Record<DoorPlace, DoorStanding>> = {
  standard: standing(DOOR.frame.top, DOOR.plinthFront.bottom, STANDARD_HALF, 0.75),
  dial: standing(DOOR.dial.top, DOOR.dial.bottom, STANDARD_HALF, 0.62),
  source: standing(SOURCE_VIEW.door.top, SOURCE_VIEW.door.bottom, STANDARD_HALF * SHEET_SCALE * SOURCE_VIEW.scale, 0.82),
  sheet: standing(SOURCE.door.top, SOURCE.door.bottom, STANDARD_HALF * SHEET_SCALE, 0.82),
};

/** Where the door stands on a screen. The source layout grows the stage; elsewhere the source camera stands the door over the sheet. */
export function placeOf(model: ScreenModel): DoorPlace {
  if (model.layout === 'source') return 'source';
  if (model.door.view === 'source') return 'sheet';
  return model.door.stance.pose === 'dial' ? 'dial' : 'standard';
}

/**
 * The wash is Ink above this y: under the top bar on a screen whose words all stand in it, under the line zone
 * (section 5: title, rest line and draft line) everywhere else, so no header word or top-bar control stands on it.
 */
const BARE_HEADS: readonly ScreenModel['layout'][] = ['home', 'source', 'handover'];
export const WASH_HEAD = { bare: ZONES.topBar.bottom + 9, worded: ZONES.line.bottom } as const;

/** The y at which the falling ramp ends, so that it passes `floorShare` at the floor's far edge. */
const fallAt = (share: number): number => Math.acos(2 * share - 1) / Math.PI;

/** One eased ramp of stops, from `from` to `to` (calc terms in frame px): rising from 0 to 1, or falling from 1 to 0. */
function ramp(origin: '--ox' | '--oy', from: string, to: string, rising: boolean): string[] {
  return Array.from({ length: WASH.stops + 1 }, (_, i) => {
    const t = i / WASH.stops;
    const eased = (1 - Math.cos(Math.PI * t)) / 2;
    const alpha = Number((rising ? eased : 1 - eased).toFixed(4));
    return `rgb(0 0 0 / ${alpha}) calc(var(${origin}) + ((${from}) + ${Number(t.toFixed(4))} * ((${to}) - (${from}))) * var(--u))`;
  });
}

/** The wash's two masks, across and down, drawn with the numbers of `washVars`. The stylesheet multiplies them. */
export const WASH_MASKS = {
  across: `linear-gradient(to right, ${[
    ...ramp('--ox', 'var(--wash-x) - var(--wash-out)', 'var(--wash-x) - var(--wash-in)', true),
    ...ramp('--ox', 'var(--wash-x) + var(--wash-in)', 'var(--wash-x) + var(--wash-out)', false),
  ].join(', ')})`,
  down: `linear-gradient(to bottom, ${[
    ...ramp('--oy', 'var(--wash-head)', 'var(--wash-top)', true),
    ...ramp('--oy', 'var(--wash-low)', 'var(--wash-end)', false),
  ].join(', ')})`,
} as const;

const round = (value: number): number => Math.round(value * 10) / 10;

/** The wash's numbers for one screen, in frame px: they are registered properties, so the wash glides with the door. */
export function washVars(place: DoorPlace, layout: ScreenModel['layout']): Style {
  const door = DOOR_STANDINGS[place];
  const tall = door.foot - door.top;
  const top = door.top + WASH.band.top * tall;
  const low = door.top + WASH.band.bottom * tall;
  const end = low + (door.floor - low) / fallAt(WASH.floorShare);
  return {
    '--wash-x': round(door.x),
    '--wash-in': round(WASH.inner * door.half),
    '--wash-out': round(WASH.outer * door.half),
    '--wash-head': round(Math.max(BARE_HEADS.includes(layout) ? WASH_HEAD.bare : WASH_HEAD.worded, top - WASH.rise * tall)),
    '--wash-top': round(top),
    '--wash-low': round(low),
    '--wash-end': round(end),
    '--wash-across': WASH_MASKS.across,
    '--wash-down': WASH_MASKS.down,
  };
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

/** The whole screen with the doorway cut out of it: the scrim outside the door. */
export function doorwayWindow(): string {
  const points = doorwayPoints();
  const [first] = points;
  if (first === undefined) throw new Error('The doorway has no outline');
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${[...points, first].map(corner).join(', ')})`;
}

/** The doorway alone: the scrim inside the door, which only a stop and the framing check use. */
export function doorwayShape(): string {
  return `polygon(${doorwayPoints().map(corner).join(', ')})`;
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
 * `from` of its radii and this much Ink at its rim. Over the 50% of a proceed still the sides
 * reach about 66% and the corners 72%; next to the door the row's own value holds.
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
 * scrim and outside the doorway, so it covers the dimmed room and never lightens the camera image. A live feed, the
 * proceed still seen through the doorway (S04) and the lookup over its still (S24) keep the camera as it was.
 */
export function liftOf(backdrop: Backdrop, layout: ScreenModel['layout']): Lift {
  if (backdrop.kind === 'ink') return 'stage';
  if (backdrop.kind === 'black' || backdrop.feed === 'live') return null;
  return LIFTED_SCRIMS.includes(backdrop.scrim) && LIFTED_LAYOUTS.includes(layout) ? 'still' : null;
}

/** The Ink over the camera image for one row of the scrim table (section 4.3). */
export function scrimVars(name: ScrimName): Style {
  const row = SCRIM[name];
  return { '--scrim-out': row.outside, '--scrim-in': row.inside, '--scrim-blur': `${row.blurPx}px`, '--scrim-edge': EVEN_SCRIMS.includes(name) ? 0 : 1 };
}
