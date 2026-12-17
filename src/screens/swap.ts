/**
 * How one screen's words give way to the next (spec 3.4), piece by piece.
 *
 * A whole screen that fades out before a whole screen fades in has a frame with no words at all,
 * and a line both screens share (the draft line, the ear, a tile that stays) blinks with the rest.
 * So each placed piece is given its own part:
 *
 * - a piece that is the same on both screens, in the same place, stays. Nothing of it moves.
 * - a surface that keeps its place and its kind but not its words (a tile with the next
 *   question's picture, the sheet with another topic) holds: the new one stands under the old
 *   from the first frame, the old one dissolves off it over the 80 ms of text out, and then the
 *   new words come onto it. Its fill never dips, and two pictures are never read at once.
 * - any other new piece rises in as words always have, at once where its place is free, and
 *   after the old pieces there have left where it is not. Unlike things are never read over
 *   each other.
 * - what comes to a place starts one lap (`LAP_MS`) before the old piece there is quite gone.
 *   Without the lap there is a frame, as the old reaches nothing and the new starts from it, that
 *   has neither.
 * - the control that was pressed leaves last: it stands `MOTION.pressHoldMs` while the rest goes,
 *   so the choice is seen to be taken, and what comes to its place waits for it.
 *
 * A quiet swap (a sealed repeat, reduced motion) stays the one 150 ms dissolve of L13: no piece
 * rises, nothing leaves last, and it is over in the 150 ms. The shared pieces stand through it.
 * Where something new comes to the place of something old (a held surface turned to other words,
 * the source chip of a sealed answer where Home's chip stood) the old has the first half of that
 * time to dissolve off and the new has the rest to come on, so no place carries two texts at once.
 *
 * This file is the rule, with no DOM in it. `useSeats` (parts/useSeats.ts) measures the screens and writes the parts.
 */
import { MOTION } from './motion';

/** One placed piece of a screen, as the rule sees it. */
export interface Seat {
  /** Its box as laid out, in the pixels of the frame both screens fill. */
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  /** What kind of piece it is: two pieces of one kind in one place are the same thing, re-worded. */
  readonly kind: string;
  /** Everything it draws. Two pieces of one kind in one place with one ink are the same piece. */
  readonly ink: string;
  /** Whether it has a filled surface (a pill, a tile, the slab), which holds while its words change. */
  readonly surface: boolean;
  /** Whether it is, or holds, the control that was pressed. */
  readonly pressed: boolean;
}

/** What a piece of the leaving screen does. */
export type Going =
  /** Its twin on the new screen stands in its place already: it is taken away at once. */
  | { readonly part: 'gone' }
  /** Nothing comes to its place. It fades out after `waitMs`: over the 80 ms, or over the whole dissolve in a quiet swap. */
  | { readonly part: 'out'; readonly waitMs: number }
  /** Something new comes to its place. It fades out the same way, but in a quiet swap it has only the first half of the dissolve. */
  | { readonly part: 'off'; readonly waitMs: number };

/** What a piece of the arriving screen does. */
export type Coming =
  /** It was there before, the same: it stands. */
  | { readonly part: 'stay' }
  /** Its surface stands from the first frame under the old one. Its words come after `waitMs`, as the old one goes. */
  | { readonly part: 'stand'; readonly waitMs: number }
  /** It comes in after `waitMs`. */
  | { readonly part: 'in'; readonly waitMs: number };

export interface SwapPlan {
  readonly going: readonly Going[];
  readonly coming: readonly Coming[];
  /** When the last leaving piece is gone, in ms from the swap. */
  readonly clearMs: number;
  /** Whether a surface holds: the leaving screen is then drawn over the arriving one, to dissolve off it. */
  readonly held: boolean;
}

/** In a quiet swap an old piece has this long to leave a place something new comes to: the first half of the dissolve. */
const QUIET_HALF_MS = MOTION.dissolveMs / 2;

/**
 * How long before an old piece is gone the new one starts in its place: one frame at 60 Hz. At that
 * moment the old is at a fifth and falling and the new has not been seen yet, so nothing is read
 * twice, and no frame is drawn with neither.
 */
export const LAP_MS = 16;

/** Two boxes drawn from the same numbers land within this of each other. */
const SAME_PLACE_PX = 0.5;

const samePlace = (a: Seat, b: Seat): boolean =>
  Math.abs(a.left - b.left) <= SAME_PLACE_PX && Math.abs(a.top - b.top) <= SAME_PLACE_PX && Math.abs(a.right - b.right) <= SAME_PLACE_PX && Math.abs(a.bottom - b.bottom) <= SAME_PLACE_PX;

/** Whether two boxes share any area. Boxes that only touch along an edge do not. */
const overlaps = (a: Seat, b: Seat): boolean => a.left < b.right - SAME_PLACE_PX && b.left < a.right - SAME_PLACE_PX && a.top < b.bottom - SAME_PLACE_PX && b.top < a.bottom - SAME_PLACE_PX;

/**
 * Gives every piece of the two screens its part. `quiet`: the swap is the one cross-dissolve
 * (L13, reduced motion), so nothing rises and nothing is held back.
 */
export function planSwap(going: readonly Seat[], coming: readonly Seat[], quiet: boolean): SwapPlan {
  const twins = new Map<number, number>();
  const taken = new Set<number>();
  coming.forEach((seat, c) => {
    const twin = going.findIndex((old, g) => !taken.has(g) && old.kind === seat.kind && samePlace(old, seat));
    if (twin === -1) return;
    taken.add(twin);
    twins.set(c, twin);
  });
  // The pressed control is never taken away at once, the same or not: its pressed look has to be seen leaving.
  const same = (c: number, g: number): boolean => going[g]?.ink === coming[c]?.ink && going[g]?.pressed === false;
  const gone = new Set([...twins].filter(([c, g]) => same(c, g)).map(([, g]) => g));
  const held = new Set([...twins].filter(([c, g]) => !gone.has(g) && coming[c]?.surface === true).map(([, g]) => g));
  const outMs = quiet ? MOTION.dissolveMs : MOTION.textOutMs;
  /** How long an old piece takes to leave a place something new comes to. */
  const offMs = quiet ? QUIET_HALF_MS : MOTION.textOutMs;
  const startOf = (seat: Seat): number => (seat.pressed && !quiet ? MOTION.pressHoldMs : 0);
  /** When what comes to an old piece's place may start: one lap before the old piece is gone. */
  const freeAt = (old: Seat): number => startOf(old) + offMs - LAP_MS;
  const leaving = going.map((seat, g) => ({ seat, g })).filter(({ g }) => !gone.has(g));

  const comingParts = coming.map((seat, c): Coming => {
    const twin = twins.get(c);
    const old = twin === undefined ? undefined : going[twin];
    if (twin !== undefined && gone.has(twin)) return { part: 'stay' };
    if (old !== undefined && seat.surface) return { part: 'stand', waitMs: freeAt(old) };
    const inTheWay = leaving.filter((other) => overlaps(other.seat, seat));
    return { part: 'in', waitMs: Math.max(0, ...inTheWay.map((other) => freeAt(other.seat))) };
  });
  /** The old pieces something new comes to the place of. */
  const crossed = new Set(leaving.filter(({ seat }) => coming.some((next, c) => comingParts[c]?.part !== 'stay' && overlaps(seat, next))).map(({ g }) => g));
  const lastsMs = (g: number): number => (crossed.has(g) ? offMs : outMs);

  return {
    going: going.map((seat, g): Going => (gone.has(g) ? { part: 'gone' } : { part: crossed.has(g) ? 'off' : 'out', waitMs: startOf(seat) })),
    coming: comingParts,
    clearMs: Math.max(0, ...leaving.map(({ seat, g }) => startOf(seat) + lastsMs(g))),
    held: held.size > 0,
  };
}

/** One piece's part as it is written on the page: the part's name, and how long it waits. */
export interface Mark {
  readonly part: Going['part'] | Coming['part'];
  readonly waitMs: number;
}

/** Everything a swap writes on its two layers (`useSeats`, parts/useSeats.ts) for the stylesheet to draw (styles/motion.css). */
export interface Seating {
  /** `quiet`: the one 150 ms dissolve. `plain`: words out, words in. */
  readonly mode: 'quiet' | 'plain';
  /** The leaving layer is drawn over the arriving one, because a surface holds under it. */
  readonly over: boolean;
  readonly going: readonly Mark[];
  /** Null where the arriving screen is not seated and its layer keeps its own arrival: a verdict that comes with its door. */
  readonly coming: readonly Mark[] | null;
  /** How long that arrival waits for the leaving pieces. */
  readonly arrivalWaitMs: number;
}

export interface SwapKind {
  /** The model asks for the one cross-dissolve (L13). */
  readonly dissolve: boolean;
  /** The person asked for less motion: every swap is then that dissolve. */
  readonly reducedMotion: boolean;
  /** The arriving screen is a verdict. */
  readonly verdict: boolean;
}

const markOf = (part: Going | Coming): Mark => ({ part: part.part, waitMs: 'waitMs' in part ? part.waitMs : 0 });

/**
 * The plan as it is written. A verdict that arrives with motion is the door's to deliver, so only the
 * screen it replaces is seated, and the verdict's words wait for the last leaving piece as arriving words do.
 */
export function seatSwap(going: readonly Seat[], coming: readonly Seat[], kind: SwapKind): Seating {
  const quiet = kind.dissolve || kind.reducedMotion;
  const whole = kind.verdict && !quiet;
  const plan = planSwap(going, whole ? [] : coming, quiet);
  return {
    mode: quiet ? 'quiet' : 'plain',
    over: plan.held,
    going: plan.going.map(markOf),
    coming: whole ? null : plan.coming.map(markOf),
    arrivalWaitMs: whole ? Math.max(0, plan.clearMs - LAP_MS) : 0,
  };
}

/**
 * How long the leaving screen's layer is kept, in ms from the swap. No plain swap runs longer than the pressed control
 * hold plus text out, except a closing source sheet whose descent clears as the door lands (`sourceOutMs`).
 */
export const leavingMs = (dissolve: boolean, closingSource = false): number =>
  dissolve ? MOTION.dissolveMs : closingSource ? MOTION.sourceOutMs : MOTION.pressHoldMs + MOTION.textOutMs;

/** The screen a frame shows and the one it is letting go, as `useSwap` holds them (parts/hooks.ts). `M` is the screen's model. */
export interface Held<M> {
  /** What the screen on show is, for the purpose of swapping (`swapKey`, src/screens/motion.ts). */
  readonly key: string;
  /** The screen before it, while its words are still leaving. */
  readonly previous: M | null;
  /** How many swaps there have been. */
  readonly turn: number;
}

/** The state after a render that shows `key`. `shown` is the screen that was drawn last. With `still` set (a shot) nothing is held. */
export const heldAfter = <M>(held: Held<M>, key: string, shown: M, still: boolean): Held<M> => (held.key === key ? held : { key, previous: still ? null : shown, turn: held.turn + 1 });

/**
 * The React key of a screen's layer: the swap it arrived in, and what it shows. The leaving layer keeps the key it
 * arrived with, so it fades as it was. A screen that is left and come back to while its words are still leaving has a
 * new key, so it is drawn whole on a new layer: the half-gone one is never taken back, with the parts of its leaving,
 * its pressed control and its scroll still on it.
 */
export const layerKey = (turn: number, key: string): string => `${turn}:${key}`;
