/**
 * The door each screen asks for, in the vocabulary of `src/contract/door.ts`: a stance from
 * the state table of spec 4.3, the setting it stands in, the setting it usually comes from
 * and whether it travels there or dissolves into it.
 *
 * Whether a door takes a ruling's color is decided here and nowhere else (L21).
 */
import { assertNever, type Check, type DoorArrival, type DoorSetting, type DoorStance, type DoorState, type Entry } from '../contract';
import { isBlocked } from '../ruleset/decide';

/** Section 4.3, row "Rest": ajar on the Ink stage, the token a hollow washer. */
export const AT_REST: DoorSetting = {
  stance: { pose: 'rest' },
  form: 'live',
  token: 'hollow',
  view: 'standard',
  backing: 'ink',
  corridor: false,
  steps: null,
  roundel: null,
  visible: true,
};

export const HELD: DoorStance = { pose: 'held' };
/** The dial as the estimate leaves it: on the qibla, no hint. */
export const ON_DIAL: DoorStance = { pose: 'dial', deltaDeg: 0, hint: false };

export type Token = DoorSetting['token'];

/** A setting: the rest row with a stance and whatever differs from it. */
export function setting(stance: DoorStance, token: Token, patch: Partial<Omit<DoorSetting, 'stance' | 'token'>> = {}): DoorSetting {
  return { ...AT_REST, ...patch, stance, token };
}

/** The door of a screen: where it stands, where it came from and how it got there. */
export function arrive(to: DoorSetting, from: DoorSetting | null, arrival: DoorArrival = 'travel'): DoorState {
  return { ...to, from, arrival };
}

/**
 * The door before the app's first frame: the door it is about to show, standing shut, as its outline stood on the
 * page (index.html). The live stage opens it from here, so the first thing the door is seen to do is arrive on its
 * hinges (`LiveApp`). Only a door that names no origin gets one: a door that is already on its way from another
 * keeps it. A shot keeps the origin its screen names, and under reduced motion the stage turns this arrival into the
 * cross-dissolve as it does any other.
 */
export function shutBefore(door: DoorState): DoorState {
  if (door.from !== null) return door;
  const { from: _from, arrival: _arrival, ...standing } = door;
  return { ...door, from: { ...standing, stance: { pose: 'shut' } } };
}

/**
 * L21: green and vermilion mean a ruling was applied. An entry carries one when it is a
 * published ruling that rests on nothing of the project's own, or once a reviewer has signed
 * it. An `app` entry is the app describing its instrument and never fires.
 */
export function mayFire(entry: Entry): boolean {
  return entry.basis !== 'app' && !isBlocked(entry);
}

export interface StanceOptions {
  /** A still preview from the ruleset list shows the pose with no color at all. */
  readonly still: boolean;
}

/**
 * The stance of an entry's verdict (section 4.3). A proceed entry of basis `app` is the
 * estimate: open and pale, with no fired form. The qibla ruling opens with no light through
 * the doorway, so an open door does not pass for a direction the app does not have.
 */
export function stanceOf(entry: Entry, { still }: StanceOptions): DoorStance {
  const fired = !still && mayFire(entry);
  switch (entry.kind) {
    case 'stop':
      return { pose: 'stop', fired };
    case 'ask':
      // Blue says the app declined. It is not a ruling's color, so every ask verdict shows it.
      return { pose: 'ask', fired: !still };
    case 'proceed':
      // The estimate has no fired form to hold back, so a still preview shows it as it is.
      if (entry.basis === 'app') return { pose: 'estimate' };
      return { pose: 'proceed', fired, light: !still && entry.check !== 'qibla' };
    case 'redo':
      throw new TypeError(`${entry.id} is a redo entry, and no v1 screen can show one (L7)`);
    default:
      return assertNever(entry.kind);
  }
}

/** The check whose roundel sits flush: the one that was tapped. */
export const tapped = (check: Check): Partial<DoorSetting> => ({ roundel: check });
