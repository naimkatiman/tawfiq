/**
 * The small behaviours the parts share: a line that shrinks to stay on one line, a slab that
 * never cuts a row, a word that leaves over 80 ms and the screen that was showing a moment ago.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { ScreenModel } from '../../contract';
import { STAGE_CARRY, STAGE_HOMING, type StageCarry } from '../../contract/stage';
import { MOTION, swapKey } from '../motion';
import { CARRIED, CARRY_VARS, carriedVars } from '../place';
import { heldAfter, leavingMs, type Held } from '../swap';
import { reducedMotion } from './useSeats';

/** A key phrase is set at 34 px. A long one in Malay may shrink this far before it is allowed to clip. */
const SMALLEST_FIT = 0.7;
/** `scrollWidth` is rounded to whole pixels, so a line that fits to the pixel is not shrunk. */
const FIT_SLACK_PX = 0.5;
const FIT_PROPERTY = '--fit';

/**
 * Keeps one line of text inside its box by scaling its size down, never up. It measures after
 * layout, again when the fonts arrive (the fallback face is narrower) and when the box changes.
 */
export function useFit<T extends HTMLElement>(text: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    let live = true;
    const fit = (): void => {
      if (!live) return;
      element.style.setProperty(FIT_PROPERTY, '1');
      const room = element.clientWidth;
      const needed = element.scrollWidth;
      if (room > 0 && needed > room + FIT_SLACK_PX) element.style.setProperty(FIT_PROPERTY, String(Math.max(SMALLEST_FIT, room / needed)));
    };
    fit();
    // Not every browser has the font set API. Without it the first measure stands.
    void document.fonts?.ready.then(fit).catch(() => undefined);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(element);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [text]);
  return ref;
}

const CUT_ATTRIBUTE = 'data-cut';

/** A question may shrink this far to keep the record phrase whole before the phrase gives way to an ellipsis. */
const SMALLEST_FILLED_FIT = 0.75;

/**
 * Keeps the record phrase of a filled sentence readable. The phrase is what the person has to
 * compare with the pack, so the whole sentence is set smaller before the phrase is cut short.
 * The sentence is found by the classes `FilledLine` draws it with.
 */
export function useFitFilled<T extends HTMLElement>(text: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    let live = true;
    const fit = (): void => {
      if (!live) return;
      element.style.setProperty(FIT_PROPERTY, '1');
      const row = element.querySelector<HTMLElement>('.tq-filled');
      const item = element.querySelector<HTMLElement>('.tq-filled-item');
      if (row === null || item === null) return;
      const cut = item.scrollWidth - item.clientWidth;
      const room = row.clientWidth;
      if (room > 0 && cut > FIT_SLACK_PX) element.style.setProperty(FIT_PROPERTY, String(Math.max(SMALLEST_FILLED_FIT, room / (room + cut))));
      // A phrase that still ends in an ellipsis takes no full stop after it.
      row.toggleAttribute(CUT_ATTRIBUTE, item.scrollWidth - item.clientWidth > FIT_SLACK_PX);
    };
    fit();
    void document.fonts?.ready.then(fit).catch(() => undefined);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(element);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [text]);
  return ref;
}

/**
 * A chip may shrink this far before its source name gives way to an ellipsis. It is the last
 * resort: a dock row gives the chip the room of its words on one row at the Small size (cook
 * round 13), which every citation of the fixtures has, and L12 asks for the citation whole.
 */
const SMALLEST_CHIP_FIT = 0.86;
/** One pixel under the exact ratio, so the rounding of `scrollWidth` cannot leave a cut. */
const CHIP_FIT_MARGIN_PX = 1;

/**
 * Keeps the citation chip whole. Measured at the Small size: when its row leaves it too little
 * room, its words are set smaller before the source name is cut. Only the words scale; the
 * padding and the chevron keep their size, so the ratio is taken over the name and the status.
 */
export function useFitChip<T extends HTMLElement>(text: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    let live = true;
    const fit = (): void => {
      if (!live) return;
      element.style.setProperty(FIT_PROPERTY, '1');
      const name = element.querySelector<HTMLElement>('.tq-chip-name');
      const status = element.querySelector<HTMLElement>('.tq-chip-status');
      if (name === null) return;
      const cut = name.scrollWidth - name.clientWidth;
      if (cut <= FIT_SLACK_PX) return;
      const words = name.scrollWidth + (status?.scrollWidth ?? 0);
      if (words > 0) element.style.setProperty(FIT_PROPERTY, String(Math.max(SMALLEST_CHIP_FIT, (words - cut - CHIP_FIT_MARGIN_PX) / words)));
    };
    fit();
    void document.fonts?.ready.then(fit).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [text]);
  return ref;
}

/** The rows of a slab. Each block, and each item of a list, is shown whole or not at all. */
const SLAB_ROWS = ':scope > :not(ul), :scope > ul > li';

/**
 * Keeps a slab pane from cutting a row. When its rows are taller than the pane, the pane is
 * clipped under the last row that fits whole and marked `data-over`. The cut lands on a row's
 * foot, the rule between two rows when there is one: never a fade over words and never a line
 * sliced in half. What waits below is reached by scrolling the pane, by touch, by keyboard
 * and for a screen reader; no mark stands under the cut (cook round 12: a lone chevron there
 * read as an orphan control).
 *
 * The cut is measured from where the pane stands when it lays out (the top, or the rows an ask
 * verdict opens on). It is not moved while the reader scrolls, so the edge holds still.
 */
export function useSlabCut<T extends HTMLElement>(content: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const pane = ref.current;
    if (pane === null) return undefined;
    let live = true;
    const cut = (): void => {
      if (!live) return;
      const view = pane.clientHeight;
      const origin = pane.getBoundingClientRect().top;
      // Row feet, measured from the pane's top edge as it stands.
      const feet = [...pane.querySelectorAll<HTMLElement>(SLAB_ROWS)].map((row) => row.getBoundingClientRect().bottom - origin);
      const breath = parseFloat(getComputedStyle(pane).paddingTop) / 2;
      const over = Math.max(0, ...feet) + pane.scrollTop + breath > view;
      pane.toggleAttribute('data-over', over);
      // The slab reads the cut too, so a foot can stand under the last whole row (the source view's status).
      const slab = pane.parentElement;
      if (over) {
        const whole = feet.filter((foot) => foot <= view);
        // One pixel more shows the rule the next row starts with, so the cut is a finished line.
        const foot = whole.length === 0 ? view : Math.min(view, Math.max(...whole) + 1);
        pane.style.setProperty('--clip', `${view - foot}px`);
        slab?.style.setProperty('--cut', `${view - foot}px`);
      } else {
        pane.style.removeProperty('--clip');
        slab?.style.removeProperty('--cut');
      }
    };
    cut();
    void document.fonts?.ready.then(cut).catch(() => undefined);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(cut);
    observer?.observe(pane);
    for (const row of pane.children) observer?.observe(row);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [content]);
  return ref;
}

/**
 * A word that comes and goes inside one screen: the privacy note, a hint. When it is taken
 * away it is kept for the 80 ms of the motion table, marked as leaving.
 */
export function usePassing(text: string | null): { readonly text: string | null; readonly leaving: boolean } {
  const [kept, setKept] = useState(text);
  if (text !== null && text !== kept) setKept(text);
  useEffect(() => {
    if (text !== null || kept === null) return undefined;
    const timer = setTimeout(() => setKept(null), MOTION.textOutMs);
    return () => clearTimeout(timer);
  }, [text, kept]);
  return { text: text ?? kept, leaving: text === null && kept !== null };
}

/** The last value that was not null: the name a control keeps after its words have left the screen. */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

/** A part of the page the stage's messages are put on. Narrow, so a test can stand in for the elements. */
export interface StagePart {
  readonly dataset: DOMStringMap;
  readonly style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'>;
  readonly matches: (selector: string) => boolean;
  readonly closest: (selector: string) => { readonly dataset: DOMStringMap } | null;
}

/** The page: the root element of a screen, which names its layout, and what is found under it. */
export interface StagePage {
  readonly dataset: DOMStringMap;
  readonly querySelectorAll: (selector: string) => Iterable<StagePart>;
}

/** What the stage has carried and has not yet let go of. */
const CARRIED_NOW = '[data-carried]';
/** The mark of words that wait for the door, of words whose wait is over, and of words whose wait ended with the door gone ahead of them (styles/frame.css). */
const WAITS = { on: 'on', over: 'over', missed: 'missed' } as const;
const ARRIVING_WORDS = '.tq-layer:not(.is-leaving)';
const WAITING_WORDS = `.tq-layer[data-waits='${WAITS.on}']:not(.is-leaving)`;
/** Words the door has gone ahead of while the browser is asked (Screen.tsx `Layer`, styles/motion.css). */
const WORDS_OUT = '.is-out';

/**
 * Puts one frame of the door's carry on the page (contract `StageCarry`): each carried part (place.ts `CARRIED`) is
 * given it as the stylesheet takes it. With null the door has landed, and nothing of the carry is left on any part, so
 * a settled screen is drawn by the stylesheet alone.
 */
export function carryParts(page: StagePage, carry: StageCarry | null): void {
  if (carry === null) {
    for (const part of page.querySelectorAll(CARRIED_NOW)) {
      delete part.dataset.carried;
      for (const name of CARRY_VARS) part.style.removeProperty(name);
    }
    return;
  }
  for (const part of page.querySelectorAll(CARRIED)) {
    const screen = part.closest('.tq-layer')?.dataset.layout;
    part.dataset.carried = '';
    for (const [name, value] of Object.entries(carriedVars(page.dataset.layout, carry, (selector) => part.matches(selector), screen))) part.style.setProperty(name, String(value));
  }
}

/**
 * Has the arriving words wait for a door that is still on its way home from the source view (contract `STAGE_HOMING`),
 * and lets them arrive when it is near: their arrival then starts from its beginning, with no wait for the words
 * before them, which left long ago. Words that are told to leave while they wait never showed and are not shown on
 * their way out, so they keep the mark until they are gone. Words the door went ahead of while they waited never
 * showed either: their wait ends with nothing to arrive and no fade to play, and the mark says so.
 */
export function holdWords(page: StagePage, homing: boolean): void {
  if (homing) for (const layer of page.querySelectorAll(ARRIVING_WORDS)) layer.dataset.waits = WAITS.on;
  else for (const layer of page.querySelectorAll(WAITING_WORDS)) layer.dataset.waits = layer.matches(WORDS_OUT) ? WAITS.missed : WAITS.over;
}

/**
 * Keeps the page in step with a door whose picture is on its way: between two stage boxes, when what the page draws in
 * register with the door is carried with it (`carryParts`), and home from the source view, when the words wait for it
 * (`holdWords`). The stage says which on every frame of the move, before the frame is painted (src/door/framing.ts).
 * `root` is the root element of the screen, whose `data-layout` the commit that moved the stage box has already set.
 */
export function useCarry(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const page = root.current;
    if (page === null) return undefined;
    const carried = (event: Event): void => carryParts(page, (event as CustomEvent<StageCarry | null>).detail);
    const homing = (event: Event): void => holdWords(page, (event as CustomEvent<boolean>).detail);
    page.addEventListener(STAGE_CARRY, carried);
    page.addEventListener(STAGE_HOMING, homing);
    return () => {
      page.removeEventListener(STAGE_CARRY, carried);
      page.removeEventListener(STAGE_HOMING, homing);
    };
  }, [root]);
}

export interface Swap {
  /** The screen that was showing, while its words are still on their way out. */
  readonly previous: ScreenModel | null;
  /** The words cross-dissolve in 150 ms with nothing rising: a sealed repeat, a quiet verdict (L13). */
  readonly dissolve: boolean;
  /** How many swaps there have been: a layer is keyed by the swap it arrived in (`layerKey`, src/screens/swap.ts). */
  readonly turn: number;
}

/**
 * Holds on to the screen that was showing while the next one arrives. With `still` set (a
 * shot) nothing is held: the frame must be the same on every render.
 */
export function useSwap(model: ScreenModel, still: boolean): Swap {
  const key = swapKey(model);
  const committed = useRef(model);
  const [held, setHeld] = useState<Held<ScreenModel>>({ key, previous: null, turn: 0 });
  if (held.key !== key) setHeld(heldAfter(held, key, committed.current, still));
  useEffect(() => {
    committed.current = model;
  }, [model]);
  const dissolve = model.door.arrival === 'dissolve';
  const closingSource = held.previous?.layout === 'source' && model.layout !== 'source' && !reducedMotion();
  const waiting = held.previous !== null;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setHeld((now) => ({ ...now, previous: null })), leavingMs(dissolve, closingSource));
    return () => clearTimeout(timer);
  }, [waiting, dissolve, closingSource, key]);
  return { previous: held.key === key ? held.previous : null, dissolve, turn: held.turn };
}
