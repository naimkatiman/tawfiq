/**
 * The three small behaviours the parts share: a line that shrinks to stay on one line, a
 * word that leaves over 80 ms, and the screen that was showing a moment ago.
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
 * resort: a dock first gives a long chip the whole row (see `cramped`), where every citation of
 * the ruleset fits at the Small size, and L12 asks for the citation whole.
 */
const SMALLEST_CHIP_FIT = 0.86;
/** One pixel under the exact ratio, so the rounding of `scrollWidth` cannot leave a cut. */
const CHIP_FIT_MARGIN_PX = 1;

/**
 * Keeps the citation chip whole. Measured at the Small size: when the name would be cut and
 * `cramped` is given, the chip says so and its dock makes room. Otherwise its words are set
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

/**
 * Marks a scrolling pane with what lies past its edges: `data-more` while rows wait below the
 * fold, `data-under` once rows have gone up past its top. The stylesheet fades that edge, so a
 * row the pane cuts is seen to go on and is never a line sliced off at a border. It measures
 * after layout, when the fonts arrive, when a row changes height and on every scroll.
 */
export function useScrollEdges<T extends HTMLElement>(content: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const pane = ref.current;
    if (pane === null) return undefined;
    let live = true;
    const mark = (): void => {
      if (!live) return;
      pane.toggleAttribute('data-more', pane.scrollHeight - pane.clientHeight - pane.scrollTop > SCROLL_SLACK_PX);
      pane.toggleAttribute('data-under', pane.scrollTop > SCROLL_SLACK_PX);
    };
    mark();
    void document.fonts?.ready.then(mark).catch(() => undefined);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark);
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
