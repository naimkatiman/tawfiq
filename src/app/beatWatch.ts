/**
 * The one clock of a verdict. The door speaks first (src/door/beat.ts): the vibration and the sound of a verdict are
 * taken in its tap and held here, and its words wait on this same watch, until the door reports the beat of its move
 * in the frame that draws it. All of them are let go together, so none can come apart from the others.
 *
 * The door is given up on only when it has stopped drawing, never because it is slow: the wait is counted from the
 * last frame the door drew, and every frame starts it again. A page out of sight draws no frame and misses none, so
 * nothing is counted there, and a person who comes back sees and feels the answer as the door gives it. A door sent
 * on another move leaves its beat behind: a person who left before the answer, and a sealed repeat, are given nothing
 * (L13).
 */
import type { DoorBeat, Phase } from '../contract';
import { BEATS, BEAT_GRACE_MS, strikes } from '../door/beat';
import type { DoorWait } from '../screens/motion';

export interface BeatWatch {
  /** Tells `heard` whenever `owed` changes. Returns the way to stop listening. */
  readonly subscribe: (heard: () => void) => () => void;
  /** The beat the door has been sent for and has not delivered, or null. */
  readonly owed: () => DoorBeat | null;
  /** Holds a cue for `beat` until the door delivers it. The first cue of a beat starts the wait for the door. */
  readonly hold: (beat: DoorBeat, give: () => void) => void;
  /** The door was sent on another move, or the app was let go: what was held is put down, ungiven. */
  readonly forget: () => void;
  /** The door reports this beat, in the frame that draws it: what waited for it is let go now, once. */
  readonly reached: (beat: DoorBeat) => void;
  /** The door drew a frame. However late its beat is, it is coming. */
  readonly frame: () => void;
  /** The page went out of sight or came back into it. */
  readonly seen: (visible: boolean) => void;
}

export function createBeatWatch(): BeatWatch {
  const hearers = new Set<() => void>();
  let owed: { readonly beat: DoorBeat; readonly cues: (() => void)[] } | null = null;
  let silence: ReturnType<typeof setTimeout> | null = null;
  let visible = true;

  /** Starts the count of the door's silence again, where there is a beat to wait for and a page to draw it on. */
  function listen(): void {
    if (silence !== null) clearTimeout(silence);
    silence = owed !== null && visible ? setTimeout(release, BEAT_GRACE_MS) : null;
  }

  function settle(next: typeof owed): void {
    owed = next;
    listen();
    for (const heard of hearers) heard();
  }

  /** The door has delivered, or has drawn nothing for too long: the words are told and the cues are given, once. */
  function release(): void {
    if (owed === null) return;
    const { cues } = owed;
    settle(null);
    for (const give of cues) give();
  }

  return {
    subscribe(heard) {
      hearers.add(heard);
      return () => hearers.delete(heard);
    },
    owed: () => owed?.beat ?? null,
    hold(beat, give) {
      if (owed?.beat === beat) owed.cues.push(give);
      else settle({ beat, cues: [give] });
    },
    forget() {
      if (owed !== null) settle(null);
    },
    reached(beat) {
      if (owed?.beat === beat) release();
    },
    frame: listen,
    seen(now) {
      visible = now;
      listen();
    },
  };
}

/**
 * What the words of a verdict are told of the beat they wait for. The times are read off the door's table (`BEATS`),
 * so retiming the door retimes the words.
 */
export const waitOf = (beat: DoorBeat): DoorWait => ({ followMs: BEATS[beat].settle - BEATS[beat].answer, struck: strikes(beat) });

/**
 * Whether a tap on the door's token opens the routes. The token is a way to them only where it is held out or seated
 * on an answer, and not before the door has given that answer: until then the token is still on its way.
 */
export const tokenOpens = (at: Phase['at'], owed: DoorBeat | null): boolean => owed === null && (at === 'verdict' || at === 'sealed' || at === 'handover');
