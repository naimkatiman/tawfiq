/**
 * The door the live stage is asked for.
 *
 * It is the door of the screen on show, as `describeScreen` gives it, except in the three moments the screen has
 * nothing to say and the door has: before it has arrived, while the browser is asked, and while a lookup runs. Each
 * of the three is a pure rule in a file of its own; this one says which applies, so that it can be held to that
 * without a browser (`stageDoor.test.ts`).
 *
 * None of the three is an answer. A verdict, a sealed repeat and a handover are drawn from their screen's door and
 * from nothing else (L13, L14), and under reduced motion so is every screen: each change of the door is then a
 * cross-dissolve, and a door that changed ahead of its screen would dim twice for one change.
 */
import type { AppState, DoorState, Phase, Ruleset } from '../contract';
import { standingShut } from '../screens/doors';
import { doorAhead } from './ahead';
import { modelOf } from './doorEffects';
import { doorOfLookup } from './lookupWait';

export interface StageDoorInput {
  /** The app's state. */
  readonly state: AppState;
  /** The state the words show: `state`, or the screen held through the first moment of a wait (`useShown`). */
  readonly shown: AppState;
  readonly ruleset: Ruleset;
  /** The outline has lifted off the door (index.html), so the door may open from standing shut. */
  readonly arrived: boolean;
  /** The browser is known to say yes to the wait in hand (`knownToStart`). */
  readonly sure: boolean;
  /** How long the lookup in hand has run, in ms (`useLookupMs`). */
  readonly lookupMs: number;
  readonly reducedMotion: boolean;
}

export interface StageDoor {
  readonly door: DoorState;
  /** The phase whose check the plinth shows (`modeOfPhase`). */
  readonly phase: Phase;
  /** The door has left for the next screen and the words on show are the ones it left: they go, and take no press. */
  readonly ahead: boolean;
}

export function stageDoor({ state, shown, ruleset, arrived, sure, lookupMs, reducedMotion }: StageDoorInput): StageDoor {
  const { door } = modelOf(shown, ruleset);
  const own: StageDoor = { door, phase: shown.phase, ahead: false };
  if (reducedMotion) return own;
  // Home is the one screen the app can start on (`createSession`), so it is the one door that arrives.
  if (!arrived && shown.phase.at === 'home') return { ...own, door: standingShut(door) };
  if (state.phase.at === 'waiting') {
    // Known to be a yes: the door goes to the screen the tap opens onto, and stays there under S25 if that comes.
    if (sure) return { door: doorAhead(state, ruleset) ?? door, phase: state.phase, ahead: shown !== state };
    // Not known: the door is the wait's own from the tap, the tapped roundel held down, under the words that stay.
    return { door: modelOf(state, ruleset).door, phase: state.phase, ahead: false };
  }
  if (state.phase.at === 'foodLookup') return { ...own, door: doorOfLookup(door, lookupMs) };
  return own;
}
