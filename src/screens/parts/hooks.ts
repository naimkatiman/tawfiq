/**
 * The small behaviours the parts share: a line that shrinks to stay on one line, a slab that
 * never cuts a row, a word that leaves over 80 ms, the screen that was showing a moment ago, and a canvas that takes
 * the size of its stage box in the frame the box changes.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { DoorBeat, ScreenModel } from '../../contract';
import { beatDeadlineMs, type BeatFeed } from '../../door/beat';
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

/**
 * Has the door's canvas take its new size in the frame its stage box changes (`reframes`, src/screens/place.ts). The
 * canvas measures its box with react-use-measure, which reports a ResizeObserver change only after 50 ms without one but
 * a window resize at once. Without this the door stood 3 to 10 frames at its old size in the new box, 33 px off the
 * scrim's doorway, under reduced motion too.
 */
export function useReframe(stage: unknown): void {
  const drawn = useRef(stage);
  useLayoutEffect(() => {
    if (drawn.current === stage) return;
    drawn.current = stage;
    window.dispatchEvent(new Event('resize'));
  }, [stage]);
}

/** The last value that was not null: the name a control keeps after its words have left the screen. */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

const UNHEARD = (): (() => void) => () => undefined;
const NOT_YET = (): boolean => false;

/**
 * Whether the words that wait for `beat` may land: the door has delivered it since they mounted. The feed is read
 * with `useSyncExternalStore`, so a beat struck inside the door's frame is on the page in that same frame, before it
 * is painted. A door that does not report (a tab out of sight, a lost context) is given up on at the beat's deadline:
 * the words are late then, and never missing. Words with no beat to wait for have landed from the start.
 */
export function useLanded(beat: DoorBeat | null, beats: BeatFeed | null): boolean {
  // The count as these words mounted. A beat struck after it is theirs.
  const [mark] = useState(() => beats?.count() ?? 0);
  const struck = useSyncExternalStore(beats?.subscribe ?? UNHEARD, () => (beats?.count() ?? 0) > mark, NOT_YET);
  const [overdue, setOverdue] = useState(false);
  useEffect(() => {
    if (beat === null) return undefined;
    const timer = setTimeout(() => setOverdue(true), beatDeadlineMs(beat));
    return () => clearTimeout(timer);
  }, [beat]);
  return beat === null || struck || overdue;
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
