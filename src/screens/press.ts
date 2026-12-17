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
  /** Whether the control's screen is on its way out. Its look then stays on: the control that sent its screen away does not come back up while it fades. */
  readonly leaving: (target: T) => boolean;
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

  /** Takes the look off, unless another finger still holds the same control down or the control is leaving with its screen. */
  const drop = (target: T): void => {
    if (!stillPressed(target) && !ports.leaving(target)) ports.mark(target, false);
  };

  return {
    down(pointer, target, rearms) {
      const before = held.get(pointer);
      held.set(pointer, { target, rearms, on: true });
      // A pointer that goes down again without having lifted (a second key, a lift the page never heard of) has let go of what it held.
      if (before !== undefined && before.on && before.target !== target) drop(before.target);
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

/** What the listeners read of a pointer event. A `PointerEvent` is one. */
export interface PointerLike {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly isPrimary: boolean;
  readonly button: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly target: unknown;
}

/** What the listeners read of a key event. A `KeyboardEvent` is one. */
export interface KeyLike {
  readonly key: string;
  readonly repeat: boolean;
  readonly target: unknown;
}

/** What the listeners need of the page. */
export interface PressPage<T> {
  /** The control an event landed on, or null where there is none or it takes no press. */
  readonly controlAt: (target: unknown) => T | null;
  /** The control's drawn box, in client pixels. */
  readonly boxOf: (control: T) => Reach;
}

/** The listeners of a screen, by the event each is bound to on its root (`usePress`, parts/usePress.ts). */
export interface PressListeners {
  readonly pointerdown: (event: PointerLike) => void;
  readonly pointermove: (event: PointerLike) => void;
  readonly pointerup: (event: PointerLike) => void;
  readonly pointercancel: (event: PointerLike) => void;
  readonly pointerleave: (event: PointerLike) => void;
  readonly keydown: (event: KeyLike) => void;
  readonly keyup: (event: KeyLike) => void;
  readonly focusout: () => void;
}

/** The keys that press a focused button. */
const PRESS_KEYS: readonly string[] = ['Enter', ' '];
/** The keyboard stands in the rule as one more pointer, under an id no real pointer has. */
const KEYBOARD = -1;
const MAIN_BUTTON = 0;

/** Turns the events of a screen into the calls of the rule. */
export function pressListeners<T>(presser: Presser<T>, page: PressPage<T>): PressListeners {
  const reaches = new Map<number, Reach>();
  const cancel = (event: PointerLike): void => {
    reaches.delete(event.pointerId);
    presser.cancel(event.pointerId);
  };
  return {
    pointerdown(event) {
      if (!event.isPrimary || event.button !== MAIN_BUTTON) return;
      const control = page.controlAt(event.target);
      if (control === null) return;
      // Measured before the look is drawn, so the reach is the control at rest and not at its pressed scale.
      reaches.set(event.pointerId, reachOf(page.boxOf(control), event.clientX, event.clientY));
      presser.down(event.pointerId, control, event.pointerType === 'mouse');
    },
    pointermove(event) {
      const reach = reaches.get(event.pointerId);
      if (reach !== undefined) presser.move(event.pointerId, withinReach(reach, event.clientX, event.clientY));
    },
    pointerup(event) {
      reaches.delete(event.pointerId);
      presser.up(event.pointerId);
    },
    pointercancel: cancel,
    // A mouse that leaves the page with its button down sends no lift.
    pointerleave: cancel,
    keydown(event) {
      if (event.repeat || !PRESS_KEYS.includes(event.key)) return;
      const control = page.controlAt(event.target);
      if (control !== null) presser.down(KEYBOARD, control, false);
    },
    keyup(event) {
      if (PRESS_KEYS.includes(event.key)) presser.up(KEYBOARD);
    },
    // The key's release is heard only while its control has the focus. When the focus goes (another window, the Tab key) the press is over.
    focusout() {
      presser.cancel(KEYBOARD);
    },
  };
}
