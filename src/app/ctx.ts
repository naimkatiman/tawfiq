/**
 * What `step` is given besides the state and the event, and the few moves every part of the
 * machine makes: stay, go to a phase, go home.
 *
 * `step` reads the clock, the guard store and the ruleset here and nowhere else, so it stays a
 * pure function: the same three arguments always give the same transition.
 */
import type { AppState, Effect, Phase, Ruleset, Transition, WallTime } from '../contract';
import type { GuardStore } from '../guard/types';

export interface StepCtx {
  /** The instant of the event, epoch milliseconds. Every guard write carries it. */
  readonly now: number;
  /** How long the app has been in the phase it is in, in milliseconds. Only an idle tick reads it. */
  readonly phaseMs: number;
  /** The guard store as it stands. `step` reads it and never changes it: writes leave as effects. */
  readonly store: GuardStore;
  readonly ruleset: Ruleset;
  /** `VITE_FILMED=1`: the filmed prayer path exists in this build (spec section 2). */
  readonly filmed: boolean;
  /** The local clock time of an instant, for the time a sealed screen prints. */
  readonly wallTime: (at: number) => WallTime;
}

export const NONE: readonly Effect[] = [];

export const HOME: Phase = { at: 'home' };

export const STOP_CAMERA: Effect = { type: 'stopCamera' };
export const STOP_SENSORS: Effect = { type: 'stopSensors' };
export const ABORT_LOOKUP: Effect = { type: 'abortLookup' };
export const RELEASE_WAKE: Effect = { type: 'releaseWake' };

/** L14: the session ends at the verdict, whatever was running. */
export const END_SESSION: readonly Effect[] = [STOP_CAMERA, STOP_SENSORS];

/** Nothing happened: the same state object, so a caller can tell by identity. */
export const stay = (state: AppState): Transition => ({ state, effects: NONE });

export const go = (state: AppState, phase: Phase, effects: readonly Effect[] = NONE): Transition => ({
  state: { ...state, phase },
  effects,
});

/** What has to stop when the person leaves this phase: only what the phase had running. */
export function exitEffects(phase: Phase): readonly Effect[] {
  switch (phase.at) {
    case 'waiting':
      return phase.opening.check === 'qibla' ? [STOP_SENSORS] : [STOP_CAMERA];
    case 'foodLook':
    case 'prayerLoading':
    case 'prayerFraming':
      return [STOP_CAMERA];
    case 'foodLookup':
      return [ABORT_LOOKUP, STOP_CAMERA];
    case 'prayerWatch':
      return [STOP_CAMERA, RELEASE_WAKE];
    case 'qiblaFind':
      return [STOP_SENSORS];
    case 'home':
    case 'consent':
    case 'denied':
    case 'foodType':
    case 'prayerStart':
    case 'question':
    case 'verdict':
    case 'sealed':
    case 'handover':
    case 'source':
    case 'companion':
      return NONE;
  }
}

export const goHome = (state: AppState): Transition => go(state, HOME, exitEffects(state.phase));
