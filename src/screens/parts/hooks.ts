/**
 * The small behaviours the parts share: a line that shrinks to stay on one line, a slab that
 * never cuts a row, a word that leaves over 80 ms, and the screen that was showing a moment ago.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { ScreenModel } from '../../contract';
import { MOTION, swapKey } from '../motion';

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
 * resort: a dock first lets a long chip take two rows (see `cramped`), where every citation of
 * the ruleset fits at the Small size, and L12 asks for the citation whole.
 */
const SMALLEST_CHIP_FIT = 0.86;
/** One pixel under the exact ratio, so the rounding of `scrollWidth` cannot leave a cut. */
const CHIP_FIT_MARGIN_PX = 1;

/**
 * Keeps the citation chip whole. Measured at the Small size: when the name would be cut and
 * `cramped` is given, the chip says so and its dock sets it on two rows. Otherwise its words are set
 * smaller before the source name is cut. Only the words scale; the padding and the chevron keep
 * their size, so the ratio is taken over the name and the status alone.
 */
export function useFitChip<T extends HTMLElement>(text: string, room: number, cramped?: () => void): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const tell = useRef(cramped);
  tell.current = cramped;
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    let live = true;
    const fit = (): void => {
      if (!live) return;
      element.style.setProperty(FIT_PROPERTY, '1');
      // A chip of two rows only gives way if its words need a third: then they are set at the smallest fit.
      const rows = element.querySelector<HTMLElement>('.tq-chip-words');
      if (rows !== null) {
        if (rows.offsetHeight > element.clientHeight + FIT_SLACK_PX) element.style.setProperty(FIT_PROPERTY, String(SMALLEST_CHIP_FIT));
        return;
      }
      const name = element.querySelector<HTMLElement>('.tq-chip-name');
      const status = element.querySelector<HTMLElement>('.tq-chip-status');
      if (name === null) return;
      const cut = name.scrollWidth - name.clientWidth;
      if (cut <= FIT_SLACK_PX) return;
      if (tell.current !== undefined) {
        tell.current();
        return;
      }
      const words = name.scrollWidth + (status?.scrollWidth ?? 0);
      if (words > 0) element.style.setProperty(FIT_PROPERTY, String(Math.max(SMALLEST_CHIP_FIT, (words - cut - CHIP_FIT_MARGIN_PX) / words)));
    };
    fit();
    void document.fonts?.ready.then(fit).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [text, room]);
  return ref;
}

/** Less than this left to scroll is the end: `scrollTop` is fractional on a phone. */
const SCROLL_SLACK_PX = 2;

/** The rows of a slab. Each block, and each item of a list, is shown whole or not at all. */
const SLAB_ROWS = ':scope > :not(ul), :scope > ul > li';

/**
 * Keeps a slab pane from cutting a row. When its rows are taller than the pane, the pane is
 * clipped under the last row that fits whole, with the room of the "more" control left below
 * that row, and marked `data-over`. The slab is marked `data-more` while rows still wait
 * below, so the control shows. The cut lands on a row's foot, the rule between two rows when
 * there is one: never a fade over words and never a line sliced in half.
 *
 * The cut is measured from where the pane stands when it lays out (the top, or the rows an ask
 * verdict opens on). It is not moved while the reader scrolls, so the edge holds still.
 */
export function useSlabCut<T extends HTMLElement>(content: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const pane = ref.current;
    const slab = pane?.parentElement ?? null;
    const more = slab?.querySelector<HTMLElement>(':scope > .tq-slab-more') ?? null;
    if (pane === null || slab === null || more === null) return undefined;
    let live = true;
    const mark = (): void => {
      slab.toggleAttribute('data-more', pane.hasAttribute('data-over') && pane.scrollHeight - pane.clientHeight - pane.scrollTop > SCROLL_SLACK_PX);
    };
    const cut = (): void => {
      if (!live) return;
      const view = pane.clientHeight;
      const origin = pane.getBoundingClientRect().top;
      // Row feet, measured from the pane's top edge as it stands.
      const feet = [...pane.querySelectorAll<HTMLElement>(SLAB_ROWS)].map((row) => row.getBoundingClientRect().bottom - origin);
      const breath = parseFloat(getComputedStyle(pane).paddingTop) / 2;
      const over = Math.max(0, ...feet) + pane.scrollTop + breath > view;
      pane.toggleAttribute('data-over', over);
      if (over) {
        const room = view - more.offsetHeight;
        const whole = feet.filter((foot) => foot <= room);
        // One pixel more shows the rule the next row starts with, so the cut is a finished line.
        const foot = whole.length === 0 ? room : Math.min(room, Math.max(...whole) + 1);
        pane.style.setProperty('--clip', `${view - foot}px`);
        more.style.top = `${pane.offsetTop + foot}px`;
      } else {
        pane.style.removeProperty('--clip');
      }
      mark();
    };
    cut();
    void document.fonts?.ready.then(cut).catch(() => undefined);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(cut);
    observer?.observe(pane);
    for (const row of pane.children) observer?.observe(row);
    pane.addEventListener('scroll', mark, { passive: true });
    return () => {
      live = false;
      observer?.disconnect();
      pane.removeEventListener('scroll', mark);
    };
  }, [content]);
  return ref;
}

/** How much of the visible rows one press of "more" moves past, so the last row seen stays in view. */
const SCROLL_PAGE = 0.75;

/** The "more" control: the rows the cut left out come up. */
export function scrollOn(pane: HTMLElement | null): void {
  if (pane === null) return;
  const clip = parseFloat(pane.style.getPropertyValue('--clip')) || 0;
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  pane.scrollBy({ top: (pane.clientHeight - clip) * SCROLL_PAGE, behavior: still ? 'auto' : 'smooth' });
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

export interface Swap {
  /** The screen that was showing, while its words are still on their way out. */
  readonly previous: ScreenModel | null;
  /** The words cross-dissolve in 150 ms with nothing rising: a sealed repeat, a quiet verdict (L13). */
  readonly dissolve: boolean;
}

/**
 * Holds on to the screen that was showing while the next one arrives. With `still` set (a
 * shot) nothing is held: the frame must be the same on every render.
 */
export function useSwap(model: ScreenModel, still: boolean): Swap {
  const key = swapKey(model);
  const committed = useRef(model);
  const [held, setHeld] = useState<{ readonly key: string; readonly previous: ScreenModel | null }>({ key, previous: null });
  if (held.key !== key) setHeld({ key, previous: still ? null : committed.current });
  useEffect(() => {
    committed.current = model;
  }, [model]);
  const dissolve = model.door.arrival === 'dissolve';
  const waiting = held.previous !== null;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setHeld((now) => ({ ...now, previous: null })), dissolve ? MOTION.dissolveMs : MOTION.textOutMs);
    return () => clearTimeout(timer);
  }, [waiting, dissolve, key]);
  return { previous: held.key === key ? held.previous : null, dissolve };
}
