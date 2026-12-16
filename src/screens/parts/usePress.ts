/**
 * Binds the pressed look (src/screens/press.ts) to a screen: one set of listeners on the root, so
 * every control there is covered, also one added later, and none has to ask for it. The look is
 * the attribute `data-pressed` on the control, which the stylesheet draws (styles/motion.css).
 * React does not know the attribute, so a render never takes it off.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { MOTION } from '../motion';
import { createPresser, pressListeners } from '../press';

/** Everything on a screen that takes a press is a button or a link. */
const PRESSABLE = 'button, a';
export const PRESSED_ATTRIBUTE = 'data-pressed';
/** The words of the screen that is on its way out (Screen.tsx). */
const LEAVING = '.is-leaving';

function controlAt(target: unknown): Element | null {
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
    const presser = createPresser<Element>(
      {
        mark: (control, pressed) => control.toggleAttribute(PRESSED_ATTRIBUTE, pressed),
        leaving: (control) => control.closest(LEAVING) !== null,
        later: (run, ms) => {
          const timer = setTimeout(run, ms);
          return () => clearTimeout(timer);
        },
      },
      MOTION.pressHoldMs,
    );
    const listeners = Object.entries(pressListeners(presser, { controlAt, boxOf: (control) => control.getBoundingClientRect() })) as [string, EventListener][];
    const options = { passive: true } as const;
    for (const [type, listener] of listeners) root.addEventListener(type, listener, options);
    return () => {
      for (const [type, listener] of listeners) root.removeEventListener(type, listener);
    };
  }, []);
  return ref;
}
