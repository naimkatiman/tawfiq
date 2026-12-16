/**
 * Binds the pressed look (src/screens/press.ts) to a screen: one set of listeners on the root, so
 * every control there is covered, also one added later, and none has to ask for it. The look is
 * the attribute `data-pressed` on the control, which the stylesheet draws (styles/motion.css).
 * React does not know the attribute, so a render never takes it off.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { MOTION } from '../motion';
import { createPresser, reachOf, withinReach, type Reach } from '../press';

/** Everything on a screen that takes a press is a button or a link. */
const PRESSABLE = 'button, a';
export const PRESSED_ATTRIBUTE = 'data-pressed';
/** The words of the screen that is on its way out (Screen.tsx). */
const LEAVING = '.is-leaving';
/** The keys that press a focused button. */
const PRESS_KEYS: readonly string[] = ['Enter', ' '];
/** The keyboard stands in the rule as one more pointer, under an id no real pointer has. */
const KEYBOARD = -1;
const MAIN_BUTTON = 0;

function controlAt(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  const control = target.closest(PRESSABLE);
  // An answered question's tiles take no press, so they show none.
  return control === null || control.matches(':disabled') ? null : control;
}

export function usePress<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const root = ref.current;
    if (root === null) return undefined;
    const reaches = new Map<number, Reach>();
    const presser = createPresser<Element>(
      {
        mark: (control, pressed) => {
          // The control that sent its screen away leaves as it was pressed: it does not come back up while it fades.
          if (pressed || control.closest(LEAVING) === null) control.toggleAttribute(PRESSED_ATTRIBUTE, pressed);
        },
        later: (run, ms) => {
          const timer = setTimeout(run, ms);
          return () => clearTimeout(timer);
        },
      },
      MOTION.pressHoldMs,
    );
    const down = (event: PointerEvent): void => {
      if (!event.isPrimary || event.button !== MAIN_BUTTON) return;
      const control = controlAt(event.target);
      if (control === null) return;
      // Measured before the look is drawn, so the reach is the control at rest and not at its pressed scale.
      reaches.set(event.pointerId, reachOf(control.getBoundingClientRect(), event.clientX, event.clientY));
      presser.down(event.pointerId, control, event.pointerType === 'mouse');
    };
    const move = (event: PointerEvent): void => {
      const reach = reaches.get(event.pointerId);
      if (reach !== undefined) presser.move(event.pointerId, withinReach(reach, event.clientX, event.clientY));
    };
    const up = (event: PointerEvent): void => {
      reaches.delete(event.pointerId);
      presser.up(event.pointerId);
    };
    const cancel = (event: PointerEvent): void => {
      reaches.delete(event.pointerId);
      presser.cancel(event.pointerId);
    };
    const keyDown = (event: KeyboardEvent): void => {
      if (event.repeat || !PRESS_KEYS.includes(event.key)) return;
      const control = controlAt(event.target);
      if (control !== null) presser.down(KEYBOARD, control, false);
    };
    const keyUp = (): void => presser.up(KEYBOARD);
    const options = { passive: true } as const;
    root.addEventListener('pointerdown', down, options);
    root.addEventListener('pointermove', move, options);
    root.addEventListener('pointerup', up, options);
    root.addEventListener('pointercancel', cancel, options);
    // A mouse that leaves the page with its button down sends no lift.
    root.addEventListener('pointerleave', cancel, options);
    root.addEventListener('keydown', keyDown, options);
    root.addEventListener('keyup', keyUp, options);
    return () => {
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerup', up);
      root.removeEventListener('pointercancel', cancel);
      root.removeEventListener('pointerleave', cancel);
      root.removeEventListener('keydown', keyDown);
      root.removeEventListener('keyup', keyUp);
    };
  }, []);
  return ref;
}
