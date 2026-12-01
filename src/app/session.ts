/**
 * One running app: the store, the effect runner, and the few things of the page the runner
 * has to reach (the video, the still, the number field). Built once when the app mounts.
 */
import { initialState, type AppState, type Phase, type RakaatCount, type Ruleset } from '../contract';
import { cachedFact } from '../guard/index';
import { prune } from '../guard/seal';
import { loadStore, saveStore } from '../guard/storage';
import { detectLang } from '../i18n/lang';
import { canSpeak } from '../i18n/speak';
import { DIGITS_INPUT_ID } from '../screens/Screen';
import { FILMED_BUILD, browserDevices } from './devices';
import { createEffectRunner } from './effects';
import type { Devices, EffectRunner, Probe } from './ports';
import { createStore, type AppStore } from './store';
import { dropStill, holdStill } from './still';

/** What the page holds for the runner. The components fill it in as they mount. */
export interface Page {
  video: HTMLVideoElement | null;
  still: HTMLCanvasElement | null;
  /** True while the door is drawing a motion. */
  doorMoving: boolean;
}

export interface Session {
  readonly store: AppStore;
  readonly runner: EffectRunner;
  readonly page: Page;
}

export interface SessionOptions {
  readonly ruleset: Ruleset;
  /** Reviewer mode (D3). Only a review build can pass true (L19). */
  readonly review: boolean;
  readonly probe?: Probe | undefined;
  readonly devices?: Devices;
}

/** The count of the filmed prayer in hand: it is in the phase from the stack that was tapped to the last touch. */
function intendedOf(phase: Phase): RakaatCount | null {
  switch (phase.at) {
    case 'prayerLoading':
    case 'prayerFraming':
    case 'prayerWatch':
      return phase.intended;
    case 'waiting':
    case 'consent':
    case 'denied':
      return phase.opening.check === 'prayer' ? phase.opening.intended : null;
    default:
      return null;
  }
}

/** Which languages the phone can speak with a voice of its own. The list fills late, so this is asked again. */
export const localVoices = (): AppState['voice'] => ({ en: canSpeak('en'), ms: canSpeak('ms') });

export function createSession({ ruleset, review, probe, devices = browserDevices }: SessionOptions): Session {
  const page: Page = { video: null, still: null, doorMoving: false };
  // Everything that can no longer change an answer is dropped once, here.
  const guard = prune(loadStore(), Date.now());
  const lang = detectLang(typeof navigator === 'undefined' ? null : navigator.language, guard.lang);
  const initial: AppState = { ...initialState(lang), review, sound: guard.sound, voice: localVoices() };

  // The runner answers into the store and the store runs the runner: one of the two is named first.
  const session: { store: AppStore | null } = { store: null };
  const runner = createEffectRunner(
    {
      dispatch: (event) => session.store?.dispatch(event),
      video: () => page.video,
      holdStill: () => holdStill(page.video, page.still),
      dropStill: () => dropStill(page.still),
      cachedFact: (gtin14) => (session.store === null ? null : (cachedFact(session.store.getGuard(), gtin14) ?? null)),
      focusDigits: () => document.getElementById(DIGITS_INPUT_ID)?.focus(),
      intended: () => (session.store === null ? null : intendedOf(session.store.getState().phase)),
      doorMoving: () => page.doorMoving,
      monotonic: () => performance.now(),
      ...(probe === undefined ? {} : { probe }),
    },
    devices,
  );
  const store = createStore({ initial, guard, ruleset, filmed: FILMED_BUILD, clock: Date.now, run: runner.runEffect, save: saveStore });
  session.store = store;
  return { store, runner, page };
}
