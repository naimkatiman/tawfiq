/**
 * How one screen's words give way to the next (spec 3.4), piece by piece.
 *
 * A swap used to fade the whole old screen out and then the whole new one in, so for a frame
 * there were no words at all, and a line that both screens share (the draft line, the ear, a
 * tile that stays) blinked with the rest. Here each placed piece is given its own part:
 *
 * - a piece that is the same on both screens, in the same place, stays. Nothing of it moves.
 * - a surface that keeps its place and its kind but not its words (a tile with the next
 *   question's picture, the sheet with another topic) holds: the new one stands under the old
 *   from the first frame, the old one dissolves off it over the 80 ms of text out, and only then
 *   do the new words come onto it. Its fill never dips, and two pictures are never seen at once.
 * - any other new piece rises in as words always have, at once where its place is free, and
 *   only after the old pieces there have left where it is not. Unlike things are never drawn
 *   over each other.
 * - the control that was pressed leaves last: it stands `MOTION.pressHoldMs` while the rest goes,
 *   so the choice is seen to be taken, and what comes to its place waits for it.
 * - where all that would still leave a moment with nothing new yet and nothing old left (a
 *   question closed for Home: the labels wait for the tiles, and the question's rows are needed
 *   by no one), the old pieces that are in nobody's way leave one beat later, as the new arrive.
 *
 * A quiet swap (a sealed repeat, reduced motion) stays the one 150 ms dissolve of L13: no piece
 * rises, nothing leaves last, and it is over in the 150 ms. The shared pieces stand through it.
 * Where a surface holds (the sheet, turned to another topic) its old words dissolve off in the
 * first half of that time and its new ones come on in the second, so one sheet never carries two
 * texts at once.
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
  /** It fades out over the 80 ms, after `waitMs`. */
  | { readonly part: 'out'; readonly waitMs: number }
  /** The same, off a surface the new screen holds under it. In a quiet swap it has half the dissolve to do it in. */
  | { readonly part: 'off'; readonly waitMs: number };

/** What a piece of the arriving screen does. */
export type Coming =
  /** It was there before, the same: it stands. */
  | { readonly part: 'stay' }
  /** Its surface stands from the first frame under the old one. Its words come after `waitMs`, when the old one is gone. */
  | { readonly part: 'stand'; readonly waitMs: number }
  /** It rises in after `waitMs`. */
  | { readonly part: 'in'; readonly waitMs: number };

export interface SwapPlan {
  readonly going: readonly Going[];
  readonly coming: readonly Coming[];
  /** When the last leaving piece is gone, in ms from the swap. */
  readonly clearMs: number;
  /** Whether a surface holds: the leaving screen is then drawn over the arriving one, to dissolve off it. */
  readonly held: boolean;
}

/** A quiet swap gives a held surface's old words the first half of the dissolve and its new words the second. */
const QUIET_HALF_MS = MOTION.dissolveMs / 2;

/** Two boxes drawn from the same numbers land within this of each other. */
const SAME_PLACE_PX = 0.5;

const samePlace = (a: Seat, b: Seat): boolean =>
  Math.abs(a.left - b.left) <= SAME_PLACE_PX && Math.abs(a.top - b.top) <= SAME_PLACE_PX && Math.abs(a.right - b.right) <= SAME_PLACE_PX && Math.abs(a.bottom - b.bottom) <= SAME_PLACE_PX;

/** Whether two boxes share any area. Boxes that only touch along an edge do not. */
const overlaps = (a: Seat, b: Seat): boolean => a.left < b.right - SAME_PLACE_PX && b.left < a.right - SAME_PLACE_PX && a.top < b.bottom - SAME_PLACE_PX && b.top < a.bottom - SAME_PLACE_PX;

/**
 * Gives every piece of the two screens its part. `quiet`: the swap is the one cross-dissolve
 * (L13, reduced motion), so nothing waits and nothing is held.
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
  /** How long a held surface's old words take to leave it. */
  const offMs = quiet ? QUIET_HALF_MS : MOTION.textOutMs;
  const heldBack = (seat: Seat): number => (seat.pressed && !quiet ? MOTION.pressHoldMs : 0);
  const leaving = going.map((seat, g) => ({ seat, g })).filter(({ g }) => !gone.has(g));

  /** Each arriving piece's part, given when each leaving piece starts to go. */
  const arrive = (startOf: (seat: Seat) => number): readonly Coming[] =>
    coming.map((seat, c): Coming => {
      const twin = twins.get(c);
      const old = twin === undefined ? undefined : going[twin];
      if (twin !== undefined && gone.has(twin)) return { part: 'stay' };
      if (old !== undefined && seat.surface) return { part: 'stand', waitMs: startOf(old) + offMs };
      if (quiet) return { part: 'in', waitMs: 0 };
      const inTheWay = leaving.filter((other) => overlaps(other.seat, seat));
      return { part: 'in', waitMs: Math.max(0, ...inTheWay.map((other) => startOf(other.seat) + outMs)) };
    });

  const first = arrive(heldBack);
  // At the end of the first 80 ms: is a new piece on its way in, or an old one still standing?
  const bare = !quiet && first.length > 0 && first.every((part) => part.part !== 'stay' && part.waitMs >= outMs) && leaving.every(({ seat }) => heldBack(seat) === 0);
  const free = (seat: Seat): boolean => coming.every((next) => !overlaps(seat, next));
  const startOf = (seat: Seat): number => (bare && free(seat) ? outMs : heldBack(seat));
  const comingParts = bare ? arrive(startOf) : first;

  return {
    going: going.map((seat, g): Going => (gone.has(g) ? { part: 'gone' } : { part: held.has(g) ? 'off' : 'out', waitMs: startOf(seat) })),
    coming: comingParts,
    clearMs: Math.max(0, ...leaving.map(({ seat, g }) => startOf(seat) + (held.has(g) ? offMs : outMs))),
    held: held.size > 0,
  };
}
