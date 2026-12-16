/**
 * The pressed look of a control, from the finger going down to its leaving.
 *
 * A control shows it is pressed in the frame the finger lands, keeps the look a short while after
 * the lift, and drops it at once when the finger slides off or the browser takes the touch for a
 * scroll. The look says what a release would do: it is on while a release here would commit, and
 * off once it would not (L16). Nothing here commits anything. The answer is still sent by
 * `click`, which the browser withholds from a finger that slid off.
 *
 * The look is driven from pointer events and not from `:active`: with a finger, `:active` came
 * some 160 ms after the lift in Chrome and not at all on a held control, and iOS Safari sets it
 * only where a touch listener is bound.
 *
 * This file is the rule alone, with no DOM in it. `usePress` (parts/usePress.ts) binds it to a screen.
 */

/** What the rule needs of the page: a way to show the look and a clock. */
export interface PressPorts<T> {
  /** Puts the pressed look on a control or takes it off. */
  readonly mark: (target: T, pressed: boolean) => void;
  /** Runs `run` after `ms`. The function it returns calls that off. */
  readonly later: (run: () => void, ms: number) => () => void;
}

export interface Presser<T> {
  /** A finger, a mouse button or a key went down on `target`. `rearms`: sliding back on presses it again, as a mouse does. */
  readonly down: (pointer: number, target: T, rearms: boolean) => void;
  /** The pointer moved, and is or is not within reach of the control it went down on. */
  readonly move: (pointer: number, within: boolean) => void;
  /** The pointer lifted where it stood at the last `move`. */
  readonly up: (pointer: number) => void;
  /** The browser took the pointer away: a scroll began, or the pointer left the page. */
  readonly cancel: (pointer: number) => void;
}

interface Held<T> {
  readonly target: T;
  readonly rearms: boolean;
  /** Whether a release now would land on the control. */
  on: boolean;
}

/**
 * The rule. `holdMs` is how long the look outlasts a lift (`MOTION.pressHoldMs`): the lift of a
 * quick tap comes two frames after the touch, too soon for the look to have been seen.
 */
export function createPresser<T>(ports: PressPorts<T>, holdMs: number): Presser<T> {
  const held = new Map<number, Held<T>>();
  const lingering = new Map<T, () => void>();

  const stillPressed = (target: T): boolean => [...held.values()].some((hold) => hold.on && hold.target === target);

  const show = (target: T): void => {
    lingering.get(target)?.();
    lingering.delete(target);
    ports.mark(target, true);
  };

  /** Takes the look off, unless another finger still holds the same control down. */
  const drop = (target: T): void => {
    if (!stillPressed(target)) ports.mark(target, false);
  };

  return {
    down(pointer, target, rearms) {
      held.set(pointer, { target, rearms, on: true });
      show(target);
    },
    move(pointer, within) {
      const hold = held.get(pointer);
      if (hold === undefined || hold.on === within) return;
      // A finger that slid off has cancelled: the browser sends no click for it, so coming back shows nothing.
      if (within && !hold.rearms) return;
      hold.on = within;
      if (within) show(hold.target);
      else drop(hold.target);
    },
    up(pointer) {
      const hold = held.get(pointer);
      if (hold === undefined) return;
      held.delete(pointer);
      if (!hold.on || stillPressed(hold.target)) return;
      const { target } = hold;
      lingering.get(target)?.();
      lingering.set(
        target,
        ports.later(() => {
          lingering.delete(target);
          drop(target);
        }, holdMs),
      );
    },
    cancel(pointer) {
      const hold = held.get(pointer);
      if (hold === undefined) return;
      held.delete(pointer);
      if (hold.on) drop(hold.target);
    },
  };
}

/** A box in client pixels. */
export interface Reach {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * How far past a control's edge a finger may stray and still be on it. A browser forgives a tap
 * about this much travel before it calls it a drag and withholds the click, so the look is not
 * dropped for a wobble the browser would still commit.
 */
export const SLIDE_SLOP_PX = 12;

/**
 * The area a press stays on: the control's drawn box, grown to hold the point the finger landed
 * on, with the slop around it. The landing point can lie outside the drawn box: a chip drawn 36 px
 * tall takes a press over 44, and a browser hands a touch just beside a control to that control.
 */
export function reachOf(box: Reach, x: number, y: number): Reach {
  return {
    left: Math.min(box.left, x) - SLIDE_SLOP_PX,
    top: Math.min(box.top, y) - SLIDE_SLOP_PX,
    right: Math.max(box.right, x) + SLIDE_SLOP_PX,
    bottom: Math.max(box.bottom, y) + SLIDE_SLOP_PX,
  };
}

export const withinReach = (reach: Reach, x: number, y: number): boolean => x >= reach.left && x <= reach.right && y >= reach.top && y <= reach.bottom;
