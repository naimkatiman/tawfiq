/**
 * Vibration cues. Only Android browsers implement `navigator.vibrate`; iOS Safari has no such
 * member, so there the call is a quiet no-op and nothing in the app waits on it.
 *
 * The browser honours `vibrate` only after a tap on the page (sticky activation). The tap
 * that opened the check counts, so a detector tick or a lookup result may call this later, and
 * so may the frame in which the door delivers a verdict: its cue is held from the tap to the
 * door's beat (src/app/effects.ts), so the hand feels the bolts as the eye sees them lock.
 * If the browser declines anyway, the answer is `false` and nothing else happens.
 */
import type { HapticCue } from '../contract';

export interface VibratorLike {
  vibrate(pattern: number | number[]): boolean;
}

/** Milliseconds, spec 9.2. A bare number is one pulse; an array alternates pulse and pause. */
export const HAPTIC_PATTERNS: Readonly<Record<HapticCue, number | readonly number[]>> = {
  lock: 8,
  proceed: 18,
  stop: [30, 40, 30],
  ask: [12, 60, 24],
};

export interface Haptics {
  /** True when the browser accepted the pattern. */
  vibrate(cue: HapticCue): boolean;
}

export function createHaptics(getNavigator: () => VibratorLike | undefined): Haptics {
  return {
    vibrate(cue) {
      const nav = getNavigator();
      if (nav === undefined || typeof nav.vibrate !== 'function') return false;
      const pattern = HAPTIC_PATTERNS[cue];
      try {
        return nav.vibrate(typeof pattern === 'number' ? pattern : [...pattern]);
      } catch {
        return false;
      }
    },
  };
}

const browserHaptics = createHaptics(() =>
  typeof navigator !== 'undefined' && 'vibrate' in navigator ? navigator : undefined,
);

export function vibrate(cue: HapticCue): boolean {
  return browserHaptics.vibrate(cue);
}
