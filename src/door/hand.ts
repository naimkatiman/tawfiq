/**
 * The door under a hand. While it stands ajar with no answer on it, a finger moves it and it has weight: a finger
 * carried sideways turns the door on its plinth, a thumb on a leaf pushes that leaf a few degrees on its hinge, and
 * let go, the door runs on with the speed it had, comes back square and the leaf drops back onto its stay.
 *
 * It is the pattern of `press.ts`: state that belongs to the canvas alone, stepped on the springs and stops of
 * `sim.ts` at the same fixed 1/120 s, and laid over the pose in `applyPose`. It sends no event and changes no state,
 * and it is nothing the app can hear. It always ends where it began, so a door at rest is drawn exactly as its pose
 * says and the canvas stops drawing (gate G13).
 *
 * A door with an answer on it does not move for a hand at all (`handFree`): a verdict that can be played with is a
 * surface to check again (L13, L14).
 */
import type { DoorState } from '../contract';
import { HAND, REST, SPRINGS, type Spring } from './motion';
import { advanceTrack, springTo, trackAt, trackSettled, type Limit, type RestBand, type Segment, type Track } from './sim';

export type LeafSide = 'left' | 'right';

/** What the hand adds to a pose: a turn of the door on its plinth, in radians, and degrees more open for each leaf. */
export interface HandOffsets {
  readonly yawRad: number;
  readonly leafDeg: Readonly<Record<LeafSide, number>>;
}

/** One number the hand moves, and the move in charge of it. */
interface Part {
  readonly track: Track;
  readonly plan: readonly Segment[];
}

/** The finger that holds the door. Only one does at a time. */
interface Grip {
  readonly pointerId: number;
  /** Where the finger's sideways travel is measured from, in CSS px: where it went down, then where it first passed the slop. */
  readonly anchorX: number;
  /** True once the finger has travelled past the slop: from then on it turns the door. */
  readonly turning: boolean;
  /** The turn the door stood at when it was caught, as the travel that would have asked for it (`resist` undone). */
  readonly caughtRad: number;
  /** The width of the stage in CSS px: a finger carried across it asks for `HAND.gainRad`. */
  readonly widthPx: number;
  readonly leaf: LeafSide | null;
}

export interface Hand {
  readonly grip: Grip | null;
  readonly yaw: Part;
  readonly leaves: Readonly<Record<LeafSide, Part>>;
  /** Steps taken since this hand began. Its moves are laid out on this clock. */
  readonly step: number;
}

/** Where a finger went down. `leaf` names the leaf under it and how far along that leaf, 0 at the hinge to 1 at the meeting edge. */
export interface Touch {
  readonly pointerId: number;
  readonly x: number;
  readonly widthPx: number;
  readonly leaf: { readonly side: LeafSide; readonly lever: number } | null;
}

const STILL: Part = { track: trackAt(0), plan: [] };
const SIDES: readonly LeafSide[] = ['left', 'right'];

/** A door no hand has touched, or one that has come all the way back. */
export const HAND_AT_REST: Hand = { grip: null, yaw: STILL, leaves: { left: STILL, right: STILL }, step: 0 };

/** The door comes up against a stop a little past the furthest a finger can hold it, and comes off it. */
const TURN_STOPS: Limit = { min: -HAND.stopRad, max: HAND.stopRad, bounce: HAND.stopBounce };
/** A leaf rests against its stay: a hand can push it further open, never further shut, and let go it rings off the stay. */
const LEAF_STAY: Limit = { min: 0, bounce: HAND.stayBounce };

/** A part handed a new move at `step`. It carries on from where it is, at the speed it has (sim.ts `overlay`). */
function sent(part: Part, step: number, target: number, spring: Spring, rest: RestBand, limit?: Limit): Part {
  return { track: { ...part.track, active: -1 }, plan: [{ ...springTo(0, target, spring, rest, limit), at: step }] };
}

/** True for a door no hand holds and no hand has left moving. */
const untouched = (hand: Hand): boolean => hand.grip === null && hand.yaw.plan.length === 0 && SIDES.every((side) => hand.leaves[side].plan.length === 0);

/**
 * The door's resistance to being turned. Near square it follows the finger's travel one for one. The further round,
 * the less it gives, and it never passes `HAND.turnRad` however far the finger goes: a soft end, with no dead stop
 * under the finger.
 */
const resist = (travelRad: number): number => HAND.turnRad * Math.tanh(travelRad / HAND.turnRad);

/** The travel that asks for a turn: `resist` undone, for a door caught while it is still on its way back. */
function unresisted(yawRad: number): number {
  const share = Math.min(HAND.caughtShare, Math.max(-HAND.caughtShare, yawRad / HAND.turnRad));
  return HAND.turnRad * Math.atanh(share);
}

/** How far a leaf gives to a thumb at `lever` along it: most at its meeting edge, least beside its hinge. */
const giveOf = (lever: number): number => HAND.pushDeg * (HAND.pushAtHinge + (1 - HAND.pushAtHinge) * Math.min(1, Math.max(0, lever)));

/**
 * A finger went down on the door. It catches the door where it is, in mid-swing too, and a leaf under it starts to
 * give. A second finger while one holds the door changes nothing.
 */
export function grab(hand: Hand, touch: Touch): Hand {
  if (hand.grip !== null) return hand;
  const caught = hand.yaw.track.x;
  const grip: Grip = { pointerId: touch.pointerId, anchorX: touch.x, turning: false, caughtRad: unresisted(caught), widthPx: touch.widthPx, leaf: touch.leaf?.side ?? null };
  const yaw = hand.yaw.plan.length === 0 ? hand.yaw : sent(hand.yaw, hand.step, caught, SPRINGS.handFollow, REST.rad);
  const leaves = touch.leaf === null ? hand.leaves : { ...hand.leaves, [touch.leaf.side]: sent(hand.leaves[touch.leaf.side], hand.step, giveOf(touch.leaf.lever), SPRINGS.leafGive, REST.deg, LEAF_STAY) };
  return { ...hand, grip, yaw, leaves };
}

/**
 * The finger that holds the door moved to `x`. Within the slop of where it went down nothing turns, so a tap stays
 * a tap; past it the door follows the finger's sideways travel on a stiff spring, which is its weight.
 */
export function drag(hand: Hand, pointerId: number, x: number): Hand {
  const { grip } = hand;
  if (grip === null || grip.pointerId !== pointerId) return hand;
  const moved = x - grip.anchorX;
  if (!grip.turning && Math.abs(moved) < HAND.slopPx) return hand;
  // The slop is not turned through in one frame when it is passed: the travel is counted from where it was passed.
  const held: Grip = grip.turning ? grip : { ...grip, turning: true, anchorX: grip.anchorX + Math.sign(moved) * HAND.slopPx };
  const travelRad = grip.widthPx > 0 ? ((x - held.anchorX) / grip.widthPx) * HAND.gainRad : 0;
  return { ...hand, grip: held, yaw: sent(hand.yaw, hand.step, resist(held.caughtRad + travelRad), SPRINGS.handFollow, REST.rad) };
}

/**
 * The finger was lifted, or the door may no longer be held (`pointerId` null). The door keeps the speed it has and
 * comes back square on a spring that runs past once; a pushed leaf drops back onto its stay.
 */
export function letGo(hand: Hand, pointerId: number | null): Hand {
  const { grip } = hand;
  if (grip === null || (pointerId !== null && grip.pointerId !== pointerId)) return hand;
  const yaw = hand.yaw.plan.length === 0 ? hand.yaw : sent(hand.yaw, hand.step, 0, SPRINGS.handReturn, REST.rad, TURN_STOPS);
  const leaves = grip.leaf === null ? hand.leaves : { ...hand.leaves, [grip.leaf]: sent(hand.leaves[grip.leaf], hand.step, 0, SPRINGS.leafBack, REST.deg, LEAF_STAY) };
  return { ...hand, grip: null, yaw, leaves };
}

/**
 * The door may no longer be held or left swinging: it has somewhere to go. It squares up at once, with no run past,
 * and its leaves drop onto their stays, so the door sets off on its own travel as the door its pose describes.
 */
export function giveUp(hand: Hand): Hand {
  if (untouched(hand)) return hand;
  const squared = (part: Part, rest: RestBand, limit: Limit): Part => (part.plan.length === 0 ? part : sent(part, hand.step, 0, SPRINGS.handYield, rest, limit));
  return { ...hand, grip: null, yaw: squared(hand.yaw, REST.rad, TURN_STOPS), leaves: { left: squared(hand.leaves.left, REST.deg, LEAF_STAY), right: squared(hand.leaves.right, REST.deg, LEAF_STAY) } };
}

const partSettled = (part: Part, step: number): boolean => trackSettled(part.track, part.plan, step);

/** True when nothing of the hand's is moving: at rest, or held still under a finger. No frame is needed then. */
export const handSettled = (hand: Hand): boolean => partSettled(hand.yaw, hand.step) && SIDES.every((side) => partSettled(hand.leaves[side], hand.step));

const advancePart = (part: Part, step: number): Part => (partSettled(part, step) ? part : { ...part, track: advanceTrack(part.track, part.plan, step) });

function advanceOnce(hand: Hand): Hand {
  const { step } = hand;
  return { ...hand, yaw: advancePart(hand.yaw, step), leaves: { left: advancePart(hand.leaves.left, step), right: advancePart(hand.leaves.right, step) }, step: step + 1 };
}

/** Advances the hand's moves by whole fixed steps. Once the door is back square with no finger on it, it is `HAND_AT_REST` again. */
export function advanceHand(hand: Hand, steps: number): Hand {
  if (!Number.isFinite(steps) || steps <= 0) return hand;
  let current = hand;
  for (let i = 0; i < steps && !handSettled(current); i += 1) current = advanceOnce(current);
  const back = current.grip === null && handSettled(current) && current.yaw.track.x === 0 && SIDES.every((side) => current.leaves[side].track.x === 0);
  return back ? HAND_AT_REST : current;
}

/**
 * What `applyPose` needs, or null for a door no hand is moving. `share` is how far the frame stands past the hand's
 * last whole step (spring.ts `stepShare`); the numbers drawn are that far on toward the next step, as the door's own
 * are (poses.ts `liveFrame`).
 */
export function handNow(hand: Hand, share = 0): HandOffsets | null {
  if (untouched(hand)) return null;
  const ahead = share > 0 && !handSettled(hand) ? advanceOnce(hand) : hand;
  const between = (from: Part, to: Part): number => from.track.x + (to.track.x - from.track.x) * share;
  return { yawRad: between(hand.yaw, ahead.yaw), leafDeg: { left: between(hand.leaves.left, ahead.leaves.left), right: between(hand.leaves.right, ahead.leaves.right) } };
}

/**
 * Whether a hand may move the door a screen shows. Only a door that stands ajar on the Ink stage with no answer on
 * it: Home and the screens before an answer. A verdict, a sealed repeat, the handover and the source view are not
 * (L13, L14: nothing to play with once the door has answered), nor is a door whose leaves are an instrument: the
 * viewfinder over a camera image, the closing leaves of a count, the dial that turns with the phone. Under reduced
 * motion the door stays still for a hand everywhere.
 */
export function handFree(state: DoorState, options: { readonly reducedMotion: boolean; readonly cameraBehind: boolean }): boolean {
  if (options.reducedMotion || options.cameraBehind) return false;
  if (state.form !== 'live' || state.view !== 'standard' || state.backing !== 'ink' || !state.visible) return false;
  return state.stance.pose === 'rest' || state.stance.pose === 'held';
}

/** How a door a hand may no longer move gives the hand up: it squares up as it sets off (`giveUp`), or it stands square at once. */
export type HandLeave = 'settle' | 'drop';

/**
 * A door that travels to its next setting squares up beside the start of that travel. A door that arrives by the
 * 150 ms dissolve stands square from the first frame of it: a sealed repeat, and every arrival under reduced motion,
 * in which nothing may travel (L13).
 */
export function handLeave(state: DoorState, options: { readonly reducedMotion: boolean }): HandLeave {
  return options.reducedMotion || state.arrival === 'dissolve' || state.form === 'sealed' ? 'drop' : 'settle';
}
