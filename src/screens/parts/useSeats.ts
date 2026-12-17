/**
 * Seats a swap: measures the placed pieces of the leaving and the arriving screen in the frame
 * the swap begins, asks the rule what each one does (src/screens/swap.ts), and writes the answer
 * on the pieces as `data-swap` and `--wait`, which the stylesheet draws (styles/motion.css).
 *
 * It runs before the first paint of the new screen, so no piece is seen before it has its part.
 * React knows neither attribute, so a later render leaves them be.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { ScreenModel } from '../../contract';
import { MOTION } from '../motion';
import { seatSwap, type Mark, type Seat, type Seating } from '../swap';
import type { Swap } from './hooks';
import { PRESSED_ATTRIBUTE } from './usePress';

/** A placed piece: a box from `at()`, or the slab. Placed pieces are never nested (styles/frame.css). */
const PLACED = '.tq-at, .tq-slab';
/** S02's corners keep their own coming and going behind the leaves (styles/frame.css), so they take no part. */
const OWN_MOTION = '.tq-scan';
/**
 * The one line of a wait is held back on a clock of its own (parts/Plain.tsx `WAIT_GRACE_MS`, styles/motion.css
 * `.tq-late`). Arriving, it is given no part, which would bring it in with the rest of its screen and show it for
 * the few frames a quick answer takes. Leaving, it goes as any piece does, from as much of it as is drawn.
 */
const HELD_BACK = '.tq-late';

/** What has a filled surface, or holds one: its fill must not dip while its words change. */
const SURFACES = '.tq-pill, .tq-chip, .tq-button, .tq-socket, .tq-stair, .tq-slab';
/** The attributes that change how a piece is drawn without changing its markup inside. */
const LOOKS: readonly string[] = ['data-picked', 'aria-pressed', 'disabled', 'data-privacy'];
/** The number field of S26 stands outside the layers (parts/Digits.tsx) and leaves by its own fade over the 80 ms. */
const DIGITS = '.tq-digits > *';
const PRESSED = `[${PRESSED_ATTRIBUTE}]`;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** The status under the sheet is the same on most topics. Where it is, and in the same place, it stands with the sheet and is not one of its words. */
const STANDING = '.tq-slab-foot';

const SEATED_ATTRIBUTE = 'data-seated';
/** On the leaving layer while a surface of the arriving one holds under it. */
const OVER_ATTRIBUTE = 'data-over';
const PART_ATTRIBUTE = 'data-swap';
/** The part of what a standing surface holds: its words and pictures, which come onto it as the old ones go. */
const WORDS = 'words';
/** A surface that holds bare text has no element to bring in, so its text colour is brought in instead. */
const INK_ATTRIBUTE = 'data-ink';
const WAIT_PROPERTY = '--wait';
/** On the layer of a verdict that keeps its own arrival: how long that arrival waits (styles/motion.css). */
const ARRIVAL_PROPERTY = '--after';
/** Everything a swap has written a part on. */
const MARKED = `[${PART_ATTRIBUTE}], [${INK_ATTRIBUTE}]`;

/** What is written on. An element of the page is one, and in a test a plain object stands in for it. */
export interface Markable {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  toggleAttribute(name: string, force?: boolean): boolean;
  readonly style: { setProperty(name: string, value: string): void; removeProperty(name: string): string };
}

/** A layer and its placed pieces, in the order their seats were given to the rule. */
export interface SeatedLayer {
  readonly layer: Markable;
  readonly pieces: readonly Markable[];
}

/**
 * Whether the person asked for less motion. It is read when a swap begins and not once, because the setting can
 * change while the page is open. Where there is no page to ask (the markup drawn in a test) the answer is no.
 */
export const reducedMotion = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;

const piecesOf = (layer: Element): readonly HTMLElement[] => [...layer.querySelectorAll<HTMLElement>(PLACED)].filter((piece) => !piece.matches(OWN_MOTION));

/**
 * A piece as the rule sees it. Its box is its laid-out one, in the frame both layers fill, and not the box it is drawn
 * in at this instant: a pressed control is drawn at the press scale and an arriving word 6 px low, and neither has moved.
 */
function seatOf(piece: HTMLElement, kind = `${piece.tagName} ${piece.className}`): Seat {
  return {
    left: piece.offsetLeft,
    top: piece.offsetTop,
    right: piece.offsetLeft + piece.offsetWidth,
    bottom: piece.offsetTop + piece.offsetHeight,
    kind,
    ink: `${LOOKS.map((look) => piece.getAttribute(look) ?? '').join('|')}|${piece.innerHTML}`,
    surface: piece.matches(SURFACES) || piece.querySelector(SURFACES) !== null,
    pressed: piece.matches(PRESSED) || piece.querySelector(PRESSED) !== null,
  };
}

function write(piece: Markable, mark: Mark | { readonly part: typeof WORDS; readonly waitMs: number }): void {
  piece.setAttribute(PART_ATTRIBUTE, mark.part);
  if (mark.waitMs > 0) piece.style.setProperty(WAIT_PROPERTY, `${mark.waitMs}ms`);
  else piece.style.removeProperty(WAIT_PROPERTY);
}

/**
 * Takes off what the swap before wrote. The layer that leaves now arrived in a swap of its own, and the part a word
 * played in arriving (onto a held surface, after a wait) says nothing about its leaving: left on, it would keep the
 * word standing at full while its screen fades around it.
 */
export function unmark(piece: Markable): void {
  piece.removeAttribute(PART_ATTRIBUTE);
  piece.removeAttribute(INK_ATTRIBUTE);
  piece.style.removeProperty(WAIT_PROPERTY);
}

/** Writes a seating on the two layers and their pieces. */
export function writeSeating(seating: Seating, going: SeatedLayer, coming: SeatedLayer): void {
  going.layer.setAttribute(SEATED_ATTRIBUTE, seating.mode);
  going.layer.toggleAttribute(OVER_ATTRIBUTE, seating.over);
  going.pieces.forEach((piece, i) => {
    const mark = seating.going[i];
    if (mark !== undefined) write(piece, mark);
  });
  if (seating.coming === null) {
    coming.layer.style.setProperty(ARRIVAL_PROPERTY, `${seating.arrivalWaitMs}ms`);
    return;
  }
  coming.layer.setAttribute(SEATED_ATTRIBUTE, seating.mode);
  coming.pieces.forEach((piece, i) => {
    const mark = seating.coming?.[i];
    if (mark !== undefined) write(piece, mark);
  });
}

/** When a piece's seated arrival began, so an interrupt after `.is-leaving` drops `:not(.is-leaving)` rules still knows how much of it had been drawn. */
export interface ArrivalTiming {
  readonly startedAt: number;
  readonly waitMs: number;
  readonly durationMs: number;
  readonly linear: boolean;
}

const ARRIVALS = new WeakMap<Markable, ArrivalTiming>();

/** How much of an arriving piece has been drawn at `now` (0 before its wait ends, 1 once its arrival has finished). */
export function arrivalOpacity(arrival: ArrivalTiming, now: number): number {
  const elapsed = now - arrival.startedAt;
  if (elapsed <= arrival.waitMs) return 0;
  if (arrival.durationMs <= 0 || elapsed >= arrival.waitMs + arrival.durationMs) return 1;
  const t = (elapsed - arrival.waitMs) / arrival.durationMs;
  return arrival.linear ? t : 1 - (1 - t) ** 3;
}

/**
 * Freezes any piece or marked child whose arrival is not yet complete before `unmark` clears its arrival attributes.
 * React adds `.is-leaving` before this effect runs, dropping `:not(.is-leaving)` arrival rules, so both computed
 * opacity (for `.tq-late`, `.is-staged`, dimmed tiles) and recorded arrival timing are checked.
 */
export function freezeBeforeUnmark<T extends Markable>(
  pieces: readonly T[],
  marked: readonly T[],
  opacityOf: (element: T) => string,
  now = typeof performance === 'undefined' ? 0 : performance.now(),
): void {
  const freeze = (element: T): void => {
    const computed = Number(opacityOf(element));
    const timing = ARRIVALS.get(element);
    const drawnNow = timing === undefined ? computed : Math.min(computed, arrivalOpacity(timing, now));
    if (drawnNow < 1) element.style.setProperty('opacity', String(drawnNow));
  };
  pieces.forEach(freeze);
  marked.forEach((piece) => {
    freeze(piece);
    ARRIVALS.delete(piece);
    unmark(piece);
  });
}

/** Freezes a rising source slab's current transform before its descent starts, so an interrupted close falls from where it stood. */
export function freezeSlabTransform<T extends Markable>(pieces: readonly T[], transformOf: (element: T) => string): void {
  for (const piece of pieces) {
    const transform = transformOf(piece);
    if (transform !== '' && transform !== 'none') piece.style.setProperty('transform', transform);
  }
}

/**
 * Whether any of a layer or a piece is drawn. A piece is not while its arrival has not begun or while it is hidden
 * until the door has answered, and a layer is not while its words wait for the door or the door has gone ahead of
 * them (styles/frame.css, styles/motion.css). What is not drawn is no piece of the leaving screen: nothing leaves its
 * place, and what comes there does not wait for words nobody saw.
 */
function drawn(element: HTMLElement): boolean {
  const { opacity, visibility } = getComputedStyle(element);
  return visibility !== 'hidden' && Number(opacity) > 0;
}

const boxOf = (part: HTMLElement): string => `${part.offsetLeft} ${part.offsetTop} ${part.offsetWidth} ${part.offsetHeight}`;

/**
 * What a part of a piece draws and where in the frame, as one string: two parts with one answer are drawn alike. Its
 * own transform is in it, because the source view's status is moved up to the pane's cut by one (styles/slab.css), and
 * so are the boxes of what it holds, because the same sentences wrap on one line under a cited entry and on two elsewhere.
 */
function drawnAs(part: HTMLElement, frame: HTMLElement): string {
  let left = 0;
  let top = 0;
  for (let box: Element | null = part; box instanceof HTMLElement && box !== frame; box = box.offsetParent) {
    left += box.offsetLeft;
    top += box.offsetTop;
  }
  const held = [...part.children].map((child) => (child instanceof HTMLElement ? boxOf(child) : ''));
  return [left, top, part.offsetWidth, part.offsetHeight, getComputedStyle(part).transform, ...held, part.innerHTML].join(' ');
}

/** Marks what a standing piece holds, surface by surface, to come onto it after `waitMs`. `stood`: what the old screen drew that may stand. */
function writeWords(piece: HTMLElement, waitMs: number, frame: HTMLElement, stood: ReadonlySet<string>, timing: Omit<ArrivalTiming, 'waitMs'>): void {
  const surfaces = piece.matches(SURFACES) ? [piece] : [...piece.querySelectorAll<HTMLElement>(SURFACES)];
  for (const surface of surfaces) {
    const stands = (child: HTMLElement): boolean => child.matches(STANDING) && stood.has(drawnAs(child, frame));
    const held = [...surface.children].filter((child): child is HTMLElement => child instanceof HTMLElement && !stands(child));
    for (const child of held) {
      write(child, { part: WORDS, waitMs });
      ARRIVALS.set(child, { ...timing, waitMs });
    }
    surface.toggleAttribute(INK_ATTRIBUTE, held.length === 0);
  }
}

/** Returns the ref of the frame that holds the two layers. */
export function useSeats<T extends HTMLElement>(swap: Swap, model: ScreenModel): RefObject<T | null> {
  const frame = useRef<T | null>(null);
  const { previous, dissolve } = swap;
  const { layout } = model;
  useLayoutEffect(() => {
    const holder = frame.current;
    if (holder === null || previous === null) return;
    const going = holder.querySelector<HTMLElement>(':scope > .tq-layer.is-leaving');
    const coming = holder.querySelector<HTMLElement>(':scope > .tq-layer:not(.is-leaving)');
    if (going === null || coming === null) return;
    const now = performance.now();
    const leavingPieces = piecesOf(going);
    // Snapshot any piece or marked child still arriving before `unmark` clears its arrival attributes.
    freezeSlabTransform(leavingPieces, (element) => (element.matches('.tq-slab[data-source]') ? getComputedStyle(element).transform : 'none'));
    freezeBeforeUnmark(leavingPieces, [...going.querySelectorAll<HTMLElement>(MARKED)], (element) => getComputedStyle(element).opacity, now);
    const goingPieces = drawn(going) ? leavingPieces.filter(drawn) : [];
    const comingPieces = piecesOf(coming).filter((piece) => !piece.matches(HELD_BACK));
    const field = previous.layout === 'type' ? [...holder.querySelectorAll<HTMLElement>(DIGITS)].map((piece) => seatOf(piece, DIGITS)) : [];
    const kind = { dissolve, reducedMotion: reducedMotion(), verdict: layout === 'verdict' };
    const seating = seatSwap([...goingPieces.map((piece) => seatOf(piece)), ...field], comingPieces.map((piece) => seatOf(piece)), kind);
    // Read before the parts are written: the status under a sheet stands only where the old sheet drew it the same.
    const stood = new Set([...going.querySelectorAll<HTMLElement>(STANDING)].map((part) => drawnAs(part, holder)));
    writeSeating(seating, { layer: going, pieces: goingPieces }, { layer: coming, pieces: comingPieces });
    const quiet = seating.mode === 'quiet';
    seating.coming?.forEach((mark, i) => {
      const piece = comingPieces[i];
      if (piece === undefined) return;
      const durationMs = quiet ? Math.max(0, MOTION.dissolveMs - mark.waitMs) : MOTION.textInMs;
      if (mark.part === 'in') ARRIVALS.set(piece, { startedAt: now, waitMs: mark.waitMs, durationMs, linear: quiet });
      else if (mark.part === 'stand') writeWords(piece, mark.waitMs, holder, stood, { startedAt: now, durationMs, linear: quiet });
    });
  }, [previous, dissolve, layout]);
  return frame;
}
