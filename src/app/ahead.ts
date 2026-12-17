/**
 * The door while the browser is asked for the camera or the sensors.
 *
 * A tap on a roundel starts that request, and until it is answered the screen has nothing new to say: the words
 * before it stay for `PROMPT_GRACE_MS`, and S25 comes only if the answer does not. Where the browser is known to
 * say yes the door does not have to wait to hear it: it starts for the screen the tap opens onto in the frame of
 * the tap, and the wait is its travel. Where the answer is not known the door stays with the wait (`stageDoor`),
 * since a door that set off and was refused would have to come back.
 */
import type { AppState, DoorState, Phase, PhaseOf, Ruleset } from '../contract';
import { assertNever } from '../contract';
import { modelOf } from './doorEffects';

/** The phase a wait ends in when the browser says yes: what `atWaiting` and `qiblaFound` go to (`ahead.test.ts`). */
export function phaseAhead({ opening }: PhaseOf<'waiting'>): Phase {
  switch (opening.check) {
    case 'food':
      return { at: 'foodLook', read: 'none', fresh: true };
    case 'prayer':
      return { at: 'prayerLoading', intended: opening.intended, progress: 0 };
    case 'qibla':
      // Whether a qibla window is open is the store's to say. The door of S14 does not read it.
      return { at: 'qiblaFind', deltaDeg: null, trusted: true, windowed: false, fresh: true };
    default:
      return assertNever(opening);
  }
}

/**
 * The door of a state that waits for the browser, gone ahead: the door of the screen the wait opens onto, on the
 * stage it is leaving, since no camera image is behind it yet. Null for every other state, whose door is its
 * screen's own.
 */
export function doorAhead(state: AppState, ruleset: Ruleset): DoorState | null {
  if (state.phase.at !== 'waiting') return null;
  const { door } = modelOf({ ...state, phase: phaseAhead(state.phase) }, ruleset);
  return { ...door, backing: 'ink' };
}
