/**
 * How the door's picture stays whole while the box it is drawn in changes (spec section 4.3).
 *
 * The parent places the stage zone and changes it from one screen to the next: a question gives the door a smaller
 * box, the source view a larger one. The zone changes in one frame, and a canvas cannot take a new size on every frame
 * of a move. So the stage keeps one canvas for the whole of a move, the one that shows the wider view or draws the
 * sharper picture, and carries the picture from where it stood to where the new zone draws it with a transform of the
 * canvas element. Nothing is cut at the canvas's edge on the way, and the one change of the canvas's size falls on the
 * first frame of a move or on its last, where the picture is the same on both sides of it.
 *
 * Both clocks are the door's own. To the source view and back the picture stands between the two zones exactly as far
 * as the camera stands between its two views (layout.ts `sourceTravel`), so the box and the lens are one move, turned
 * round together when the travel is turned round. Any other change of zone is closed on the spring the camera rides
 * between its plain views (`SPRINGS.estimate`), and keeps its speed when a second change comes before it has landed.
 *
 * No React and no DOM here: boxes in, a picture and the canvas's box out.
 */
import { height, width, type Box, type StageCarry } from '../contract/stage';
import { REFERENCE_VIEWPORT } from './layout';
import { SPRINGS } from './motion';
import { SPRING_STEP_S, stepSpring, type SpringState } from './spring';

/** Where the camera's picture is drawn on the screen: its centre, and the length of one px of the reference canvas. */
export interface Picture {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/**
 * The picture a canvas of this box draws when it is left alone. The lens keeps the reference picture whole in a canvas
 * of any shape (layout.ts `fitFov`): its height fills a canvas at least as wide as the reference, its width a narrower
 * one, and it is centred either way.
 */
export function pictureIn(box: Box): Picture {
  return {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2,
    scale: Math.min(width(box) / REFERENCE_VIEWPORT.width, height(box) / REFERENCE_VIEWPORT.height),
  };
}

export const sameBox = (a: Box, b: Box): boolean => a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;

/** Two boxes measured on one screen show the same room when their sizes over their scales agree to this, in reference px. */
const FIELD_SLACK = 1e-6;

/** Whether a canvas of box `a` shows all the room a canvas of box `b` shows, to the sides and above and below. */
export function covers(a: Box, b: Box): boolean {
  const [pa, pb] = [pictureIn(a), pictureIn(b)];
  return width(a) / pa.scale >= width(b) / pb.scale - FIELD_SLACK && height(a) / pa.scale >= height(b) / pb.scale - FIELD_SLACK;
}

/** The two zones of a travel to the source view: the one the camera's plain view is drawn in, and the source view's. */
interface Arc {
  readonly plain: Box;
  readonly source: Box;
}

/** How far the picture still is from where the zone and the camera put it, each part on its own spring. */
interface Offset {
  readonly x: SpringState;
  readonly y: SpringState;
  readonly scale: SpringState;
}

const STILL: SpringState = { x: 0, v: 0 };
const LANDED: Offset = { x: STILL, y: STILL, scale: STILL };

/**
 * When the picture counts as landed. Below these it is put exactly on its place, a move of a tenth of a px at its
 * centre and at its far edge (a scale of 0.0004 over the 262 px from the centre of the reference canvas to its foot),
 * and the canvas can stop drawing.
 */
const REST = {
  px: { x: 0.1, v: 3 },
  scale: { x: 0.0004, v: 0.012 },
} as const;

export interface Glide {
  /** The zone the parent gives the stage now. */
  readonly zone: Box;
  /** Whether the door is asked to stand in the source view. */
  readonly source: boolean;
  /** The zones the camera's travel to the source view and back runs between, from the frame it is asked for until the camera is home. */
  readonly arc: Arc | null;
  /** The box the canvas keeps until the picture has landed, when the canvas it had shows all the new zone does. */
  readonly held: Box | null;
  readonly offset: Offset;
}

/** What the stage is asked for when its parent commits a screen. */
export interface ZoneAsk {
  readonly zone: Box;
  readonly source: boolean;
  /** False when the door arrives by its cross-dissolve (reduced motion, a sealed repeat): no spring then carries the picture. */
  readonly travels: boolean;
}

/** A picture at rest in a zone. */
export function standing(zone: Box, source: boolean): Glide {
  return { zone, source, arc: null, held: null, offset: LANDED };
}

/** Exact at both ends, so a camera at rest in a view puts the picture exactly on that view's zone. */
const mix = (a: number, b: number, t: number): number => a * (1 - t) + b * t;

/** Where the zone and the camera put the picture, before what is left of a glide. `travel` is the camera's `sourceTravel`. */
function placeOf(glide: Glide, travel: number): Picture {
  if (glide.arc === null) return pictureIn(glide.zone);
  const [plain, source] = [pictureIn(glide.arc.plain), pictureIn(glide.arc.source)];
  return { x: mix(plain.x, source.x, travel), y: mix(plain.y, source.y, travel), scale: mix(plain.scale, source.scale, travel) };
}

/** Where the picture is drawn now. */
export function pictureOf(glide: Glide, travel: number): Picture {
  const place = placeOf(glide, travel);
  return { x: place.x + glide.offset.x.x, y: place.y + glide.offset.y.x, scale: place.scale + glide.offset.scale.x };
}

/** The box the canvas has now: the source view's for the whole of a travel there and back, else the one it holds, else the zone. */
export const canvasOf = (glide: Glide): Box => glide.arc?.source ?? glide.held ?? glide.zone;

function arcOf(glide: Glide, ask: ZoneAsk): Arc | null {
  if (ask.source) return { plain: glide.arc?.plain ?? glide.zone, source: ask.zone };
  if (glide.source) return { plain: ask.zone, source: glide.arc?.source ?? glide.zone };
  return glide.arc === null ? null : { ...glide.arc, plain: ask.zone };
}

/**
 * Takes a new zone. The picture stays where it is drawn in this frame and is carried from there: by the camera when the
 * change is a travel to the source view or back, and by the spring for whatever the camera does not account for. A door
 * that arrives by its cross-dissolve is not carried by the spring: its picture stands where the zone and the camera put
 * it, and the camera of a dissolve stands in its new view from the dissolve's first frame.
 */
export function rezone(glide: Glide, ask: ZoneAsk, travel: number): Glide {
  if (sameBox(glide.zone, ask.zone) && glide.source === ask.source) return glide;
  const before = pictureOf(glide, travel);
  const canvas = canvasOf(glide);
  const arc = arcOf(glide, ask);
  const keeps = arc === null && ask.travels && !sameBox(canvas, ask.zone) && covers(canvas, ask.zone);
  const next: Glide = { zone: ask.zone, source: ask.source, arc, held: keeps ? canvas : null, offset: LANDED };
  if (!ask.travels) return next;
  const place = placeOf(next, travel);
  return {
    ...next,
    offset: {
      x: { x: before.x - place.x, v: glide.offset.x.v },
      y: { x: before.y - place.y, v: glide.offset.y.v },
      scale: { x: before.scale - place.scale, v: glide.offset.scale.v },
    },
  };
}

const within = (state: SpringState, band: { readonly x: number; readonly v: number }): boolean => Math.abs(state.x) <= band.x && Math.abs(state.v) <= band.v;
const closer = (state: SpringState): SpringState => stepSpring(state, 0, SPRINGS.estimate.response, SPRINGS.estimate.zeta, SPRING_STEP_S);

/** Whether the spring still has the picture on its way. A travel with the camera needs no frames of its own: the door asks for them. */
export const gliding = (glide: Glide): boolean => glide.offset !== LANDED;

/** Advances the glide by whole steps of 1/120 s, the door's own (spring.ts). */
export function stepGlide(glide: Glide, steps: number): Glide {
  let { offset } = glide;
  for (let i = 0; i < steps && offset !== LANDED; i += 1) {
    const next: Offset = { x: closer(offset.x), y: closer(offset.y), scale: closer(offset.scale) };
    offset = within(next.x, REST.px) && within(next.y, REST.px) && within(next.scale, REST.scale) ? LANDED : next;
  }
  return offset === glide.offset ? glide : { ...glide, offset };
}

/**
 * Lets go of what a finished move kept: the held canvas once the picture has landed, and the source view's canvas once
 * the camera stands in the standard view again, the one view a travel to the source view starts from and ends in
 * (plan.ts `viewOf`). The camera is exactly there only at rest (poses.ts `arcView` hands back the view itself), so a
 * spring that passes through it on its way lets go of nothing. It reads the camera and not the screen, because the door
 * takes a new state a frame or two after the screen has it, and until then the camera stands where it stood.
 */
export function land(glide: Glide, travel: number): Glide {
  const home = glide.arc !== null && !glide.source && travel === 0;
  const landed = glide.held !== null && !gliding(glide);
  if (!home && !landed) return glide;
  return { ...glide, arc: home ? null : glide.arc, held: landed ? null : glide.held };
}

/**
 * What the page is to carry with the door (contract `StageCarry`): only what the spring still owes, so it is null on a
 * landed picture and through a travel to the source view, where the camera moves the door inside its picture and
 * nothing of the page keeps register with it.
 */
export function lagOf(glide: Glide, travel: number): StageCarry | null {
  if (!gliding(glide)) return null;
  const place = placeOf(glide, travel);
  const scale = (place.scale + glide.offset.scale.x) / place.scale;
  return { scale, x: place.x * (1 - scale) + glide.offset.x.x, y: place.y * (1 - scale) + glide.offset.y.x };
}

/** A move and a scale about a box's centre. */
export interface Carry {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/** What carries the picture a canvas of `box` draws on its own onto `picture`, or null when it is already there. */
export function carryOf(picture: Picture, box: Box): Carry | null {
  const own = pictureIn(box);
  const carry: Carry = { x: picture.x - own.x, y: picture.y - own.y, scale: picture.scale / own.scale };
  return carry.x === 0 && carry.y === 0 && carry.scale === 1 ? null : carry;
}
