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

/**
 * Two boxes show the same room when their sizes over their scales agree to this, in reference px. A page measures its
 * boxes to a sixty-fourth of a px, which leaves two boxes of one shape a few hundredths apart; a box that shows more
 * room, a question's, shows 34 px more.
 */
const FIELD_SLACK = 0.5;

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

const within = (state: SpringState, band: { readonly x: number; readonly v: number }): boolean => Math.abs(state.x) <= band.x && Math.abs(state.v) <= band.v;
/** An offset as it is, or the landed one when all of it is within `REST`. */
const rested = (offset: Offset): Offset => (within(offset.x, REST.px) && within(offset.y, REST.px) && within(offset.scale, REST.scale) ? LANDED : offset);

export interface Glide {
  /** The zone the parent gives the stage now. */
  readonly zone: Box;
  /** Whether the door is asked to stand in the source view. */
  readonly source: boolean;
  /** The zones the camera's travel to the source view and back runs between, from the frame it is asked for until the camera is home. */
  readonly arc: Arc | null;
  /** The box the canvas keeps until the picture has landed, when the canvas it had shows more room than the new zone's own would. */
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

/** Whether the spring still has the picture on its way. A travel with the camera needs no frames of its own: the door asks for them. */
export const gliding = (glide: Glide): boolean => glide.offset !== LANDED;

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

/**
 * The box the canvas has now. A canvas it holds for its wider view comes first. Then the source view's, for the whole
 * of a travel there and back, unless the door is on its way home to a zone that shows more room than that canvas does
 * (a question asked for before the camera is home): the zone's own canvas then, at once. Else the zone.
 */
export function canvasOf(glide: Glide): Box {
  if (glide.held !== null) return glide.held;
  if (glide.arc !== null && (glide.source || covers(glide.arc.source, glide.zone))) return glide.arc.source;
  return glide.zone;
}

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
  if (sameBox(glide.zone, ask.zone) && glide.source === ask.source) {
    // A dissolve onto the zone the picture is still gliding to (a sealed repeat pressed while home comes back from a question) ends the glide there and then: nothing of it may move under the dissolve (L13).
    return ask.travels || (glide.held === null && !gliding(glide)) ? glide : { ...glide, held: null, offset: LANDED };
  }
  const before = pictureOf(glide, travel);
  const canvas = canvasOf(glide);
  const arc = arcOf(glide, ask);
  // Kept for the glide: a canvas that shows more room than the new zone's own would (the source canvas shows the same room as its plain zone, and the arc keeps that one).
  const keeps = ask.travels && !ask.source && covers(canvas, ask.zone) && !covers(ask.zone, canvas);
  const next: Glide = { zone: ask.zone, source: ask.source, arc, held: keeps ? canvas : null, offset: LANDED };
  if (!ask.travels) return next;
  const place = placeOf(next, travel);
  // A travel with the camera alone leaves nothing for the spring: the picture is already where the camera puts it.
  const offset = rested({
    x: { x: before.x - place.x, v: glide.offset.x.v },
    y: { x: before.y - place.y, v: glide.offset.y.v },
    scale: { x: before.scale - place.scale, v: glide.offset.scale.v },
  });
  return { ...next, held: offset === LANDED ? null : next.held, offset };
}

const closer = (state: SpringState): SpringState => stepSpring(state, 0, SPRINGS.estimate.response, SPRINGS.estimate.zeta, SPRING_STEP_S);

/** Advances the glide by whole steps of 1/120 s, the door's own (spring.ts). */
export function stepGlide(glide: Glide, steps: number): Glide {
  let { offset } = glide;
  for (let i = 0; i < steps && offset !== LANDED; i += 1) offset = rested({ x: closer(offset.x), y: closer(offset.y), scale: closer(offset.scale) });
  return offset === glide.offset ? glide : { ...glide, offset };
}

/**
 * The glide as a frame draws it, `share` of a step past its last whole one (spring.ts `stepShare`). The spring only
 * ever takes whole steps; what is drawn stands that far on toward the next, as the door's own numbers do (poses.ts
 * `liveFrame`), so the picture and the door inside it travel evenly on a display that is not a whole number of steps
 * to a frame. A landed glide is drawn as it stands.
 */
export function glideBetween(glide: Glide, share: number): Glide {
  if (share <= 0 || !gliding(glide)) return glide;
  const ahead = stepGlide(glide, 1).offset;
  const between = (from: SpringState, to: SpringState): SpringState => ({ ...from, x: from.x + (to.x - from.x) * share });
  return { ...glide, offset: { x: between(glide.offset.x, ahead.x), y: between(glide.offset.y, ahead.y), scale: between(glide.offset.scale, ahead.scale) } };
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
 * Lets go of a travel home that the camera has left for another view: the dial, asked for before the camera was home.
 * It will not come to rest in the standard view, where `land` lets go, and the picture would stand between its two
 * zones for as long as the dial is shown. The picture stays where it is drawn in this frame and the spring closes what
 * the travel had left, on the canvas it has until it has landed.
 */
export function stray(glide: Glide, travel: number): Glide {
  if (glide.arc === null || glide.source) return glide;
  const [before, canvas, place] = [pictureOf(glide, travel), canvasOf(glide), pictureIn(glide.zone)];
  const offset = rested({
    x: { x: before.x - place.x, v: glide.offset.x.v },
    y: { x: before.y - place.y, v: glide.offset.y.v },
    scale: { x: before.scale - place.scale, v: glide.offset.scale.v },
  });
  return { ...glide, arc: null, held: offset === LANDED || sameBox(canvas, glide.zone) ? null : canvas, offset };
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

/**
 * How much of the travel home from the source view may be left when the page sets its words (contract `STAGE_HOMING`).
 * Until then the door is still drawn over the place of a verdict's head and well above the labels that name its
 * roundels. The words rise over 120 ms from the frame they are let go (src/screens/motion.ts), and the camera's spring
 * closes the last of its way in that time: filmed, a label first shows with its roundel 6 px short of its place and
 * 4 px the frame after, and from there on the two are less than 2 px apart.
 */
const NEAR_HOME = 0.03;

/** Whether the door is on its way home from the source view and not yet near: the words of the screen it comes home to wait for it. */
export const homing = (glide: Glide, travel: number): boolean => glide.arc !== null && !glide.source && travel > NEAR_HOME;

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
