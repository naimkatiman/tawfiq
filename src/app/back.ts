/**
 * Back: the browser's back button, the back gesture of a phone and Escape do what the control
 * drawn on the screen does. They close the source view, leave a question, leave a verdict. A
 * browser left to itself would take the person out of the app in the middle of a check.
 *
 * There is no stack of screens here, and no way back into one. While the app is away from Home it
 * keeps one entry of its own on the browser's history, above the page's, with the page's own
 * address (L19: nothing is written to the query string). Going back takes that entry and the app
 * answers with the same event its close control sends; if that leaves it still away from Home,
 * the entry is put back. A verdict or a sealed screen is sent `leave` and nothing else (L14),
 * and nothing can return to one: forward lands on an entry that means only "away", which the
 * app, being Home, drops again.
 *
 * One limit is the browser's and is left alone. Chrome passes over an entry that a page wrote with
 * no touch since the step before, so that a page cannot hold the back button. The entry put back
 * after closing the source view is such a one if the person then steps back again without having
 * touched the page: that second step may leave the app, which is what every step back did without
 * this rule.
 *
 * This file is the rule, with no browser in it. `LiveApp` binds it to `history` and the keyboard.
 */
import type { AppEvent, AppState, Witness } from '../contract';

type At = AppState['phase']['at'];

/** What the app's one history entry carries, so a later `popstate` can tell landing on it from leaving it. */
export const BACK_ENTRY = { tawfiq: 'away' } as const;

export const isBackEntry = (state: unknown): boolean => typeof state === 'object' && state !== null && 'tawfiq' in state && state.tawfiq === BACK_ENTRY.tawfiq;

/**
 * The event the way back drawn on a screen sends: the close control of the top bar, which closes
 * the source view and leaves everything else, or the touch that ends a filmed prayer (S11, which
 * has no bar). Home has no way back: going back from it leaves the app, as it should.
 */
export function backEvent(at: At, readWitness: () => Witness): AppEvent | null {
  switch (at) {
    case 'home':
      return null;
    case 'source':
      return { type: 'closeSource' };
    case 'prayerWatch':
      return { type: 'endSession', witness: readWitness() };
    default:
      return { type: 'leave' };
  }
}

export interface BackPorts {
  readonly at: () => At;
  readonly send: (event: AppEvent) => void;
  readonly readWitness: () => Witness;
  /** Puts the app's entry on the history: `history.pushState(BACK_ENTRY, '')`, with no address. */
  readonly push: () => void;
  /** Takes the entry off again: `history.back()`. The browser answers with a `popstate`, later. */
  readonly drop: () => void;
  /** Whether the page already stands on the app's entry: it does after a reload in the middle of a check. */
  readonly standing: boolean;
}

export interface Back {
  /** The app changed phase. */
  readonly moved: () => void;
  /** `popstate`. `onEntry`: the history now stands on the app's entry (forward), not off it (back). */
  readonly popped: (onEntry: boolean) => void;
  /** Escape was pressed. */
  readonly escaped: () => void;
}

export function createBack(ports: BackPorts): Back {
  let standing = ports.standing;
  /** The drops asked of the browser that it has not yet answered. */
  let dropping = 0;

  /** Keeps the entry while the app is away from Home and no longer. */
  const keep = (): void => {
    const away = ports.at() !== 'home';
    if (away && !standing) {
      standing = true;
      ports.push();
    } else if (!away && standing) {
      standing = false;
      dropping += 1;
      ports.drop();
    }
  };

  const goBack = (): void => {
    const event = backEvent(ports.at(), ports.readWitness);
    if (event !== null) ports.send(event);
  };

  return {
    moved: keep,
    popped(onEntry) {
      const asked = dropping > 0;
      if (asked) dropping -= 1;
      standing = onEntry;
      // Only a person's own step back, off the entry, is a press of the way back.
      if (!asked && !onEntry) goBack();
      keep();
    },
    escaped: goBack,
  };
}

/** The two events of the page the rule answers, by the name each is bound under on `window`. */
export interface BackListeners {
  readonly popstate: (event: { readonly state: unknown }) => void;
  readonly keydown: (event: { readonly key: string; readonly repeat: boolean }) => void;
}

export function backListeners(back: Back): BackListeners {
  return {
    popstate: (event) => back.popped(isBackEntry(event.state)),
    keydown: (event) => {
      if (event.key === 'Escape' && !event.repeat) back.escaped();
    },
  };
}
