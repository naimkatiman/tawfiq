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
import { planSwap, type Seat } from '../swap';
import type { Swap } from './hooks';
import { PRESSED_ATTRIBUTE } from './usePress';

/** A placed piece: a box from `at()`, or the slab. Placed pieces are never nested (styles/frame.css). */
const PLACED = '.tq-at, .tq-slab';
/** S02's corners keep their own coming and going behind the leaves (styles/frame.css), so they take no part. */
const OWN_MOTION = '.tq-scan';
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
/** The part of what a standing surface holds: its words and pictures, which come onto it once the old ones are off. */
const WORDS = 'words';
/** A surface that holds bare text has no element to bring in, so its text colour is brought in instead. */
const INK_ATTRIBUTE = 'data-ink';
const WAIT_PROPERTY = '--wait';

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

function write(piece: HTMLElement, part: string, waitMs: number): void {
  piece.setAttribute(PART_ATTRIBUTE, part);
  if (waitMs > 0) piece.style.setProperty(WAIT_PROPERTY, `${waitMs}ms`);
  else piece.style.removeProperty(WAIT_PROPERTY);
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
function writeWords(piece: HTMLElement, waitMs: number, frame: HTMLElement, stood: ReadonlySet<string>): void {
  const surfaces = piece.matches(SURFACES) ? [piece] : [...piece.querySelectorAll<HTMLElement>(SURFACES)];
  for (const surface of surfaces) {
    const stands = (child: HTMLElement): boolean => child.matches(STANDING) && stood.has(drawnAs(child, frame));
    const held = [...surface.children].filter((child): child is HTMLElement => child instanceof HTMLElement && !stands(child));
    for (const child of held) write(child, WORDS, waitMs);
    surface.toggleAttribute(INK_ATTRIBUTE, held.length === 0);
  }
}

const reducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;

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
    const quiet = dissolve || reducedMotion();
    // A verdict that arrives with its door keeps its own arrival: only the screen it replaces is seated.
    const whole = !quiet && layout === 'verdict';
    const goingPieces = piecesOf(going);
    const comingPieces = whole ? [] : piecesOf(coming);
    const field = previous.layout === 'type' ? [...holder.querySelectorAll<HTMLElement>(DIGITS)].map((piece) => seatOf(piece, DIGITS)) : [];
    const plan = planSwap([...goingPieces.map((piece) => seatOf(piece)), ...field], comingPieces.map((piece) => seatOf(piece)), quiet);
    const mode = quiet ? 'quiet' : 'plain';
    going.setAttribute(SEATED_ATTRIBUTE, mode);
    going.toggleAttribute(OVER_ATTRIBUTE, plan.held);
    goingPieces.forEach((piece, i) => {
      const part = plan.going[i];
      if (part !== undefined) write(piece, part.part, part.part === 'gone' ? 0 : part.waitMs);
    });
    if (whole) {
      // The verdict's words wait for the last piece of the question to be gone, as arriving words wait for the 80 ms.
      if (plan.clearMs > MOTION.textOutMs) coming.style.animationDelay = `${plan.clearMs}ms`;
      return;
    }
    coming.setAttribute(SEATED_ATTRIBUTE, mode);
    const stood = new Set([...going.querySelectorAll<HTMLElement>(STANDING)].map((part) => drawnAs(part, holder)));
    comingPieces.forEach((piece, i) => {
      const part = plan.coming[i];
      if (part === undefined) return;
      write(piece, part.part, part.part === 'stay' ? 0 : part.waitMs);
      if (part.part === 'stand') writeWords(piece, part.waitMs, holder, stood);
    });
  }, [previous, dissolve, layout]);
  return frame;
}
