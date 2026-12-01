/**
 * The prayer check (spec sections 5, 6.2 and 8). The shipped check is the doubt about a
 * prayer that was not filmed: one tap from Home, no camera, no prompt. The filmed path exists
 * only in a build made with `VITE_FILMED=1`, and it never opens a question or gives a verdict
 * by itself: a device count may not stand in for the person's certainty.
 */
import {
  CAMERA_FAULT,
  WINDOW_KEY,
  type AppEvent,
  type AppState,
  type Effect,
  type PhaseOf,
  type PrayerDoubt,
  type PrayerObservation,
  type RakaatCount,
  type Transition,
  type Witness,
} from '../contract';
import { hasConsent } from '../guard/prefs';
import { checkSeal } from '../guard/seal';
import { HOME, RELEASE_WAKE, STOP_CAMERA, go, goHome, stay, type StepCtx } from './ctx';
import { resolve, showSealed } from './settle';
import { NOTE_MS } from './timing';

/** Every opening of the check counts, an abandoned one included (section 8). */
const opening = (ctx: StepCtx): Effect => ({ type: 'recordOpening', check: 'prayer', at: ctx.now });

/** Inside the prayer window the check opens the sealed screen, and no camera starts. Null outside it. */
function sealedWindow(state: AppState, ctx: StepCtx): Transition | null {
  const seal = checkSeal(ctx.store, WINDOW_KEY.prayer, ctx.now);
  return seal === null ? null : showSealed(state, seal, ctx, [opening(ctx)]);
}

/** S12: the doubt about a prayer already prayed. No camera, no prompt, with or without a filmed build. */
export function openPrayerDoubt(state: AppState, ctx: StepCtx): Transition {
  const doubt: PrayerDoubt = { check: 'prayer', observation: state.lastPrayer, answers: [] };
  return sealedWindow(state, ctx) ?? resolve(state, doubt, ctx, [opening(ctx)]);
}

/** The prayer roundel. In the default build it opens the doubt directly. */
export function openPrayer(state: AppState, ctx: StepCtx): Transition {
  if (!ctx.filmed) return openPrayerDoubt(state, ctx);
  return sealedWindow(state, ctx) ?? go(state, { at: 'prayerStart', intended: null });
}

/** The front camera, asked for inside the tap. The browser prompt, if any, opens here (L24). */
export function startFilming(state: AppState, intended: RakaatCount): Transition {
  return go(state, { at: 'waiting', opening: { check: 'prayer', intended } }, [{ type: 'startCamera', facing: 'front' }]);
}

export function atPrayerStart(state: AppState, _phase: PhaseOf<'prayerStart'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'chooseCount':
      if (!ctx.filmed) return stay(state);
      // S18 comes before the first use of the camera, and only on this way in.
      if (!hasConsent(ctx.store, 'prayer')) return go(state, { at: 'consent', opening: { check: 'prayer', intended: event.intended } });
      return startFilming(state, event.intended);
    case 'alreadyPrayed':
      return openPrayerDoubt(state, ctx);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

const denied = (state: AppState, intended: RakaatCount, event: Extract<AppEvent, { type: 'cameraFailed' }>): Transition =>
  go(state, { at: 'denied', opening: { check: 'prayer', intended }, fault: CAMERA_FAULT[event.name] }, [STOP_CAMERA]);

export function atPrayerLoading(state: AppState, phase: PhaseOf<'prayerLoading'>, event: AppEvent): Transition {
  switch (event.type) {
    case 'poseProgress': {
      // The leaves only ever close: a report that runs backwards is not shown.
      const progress = Math.min(1, Math.max(phase.progress, event.fraction));
      return progress > phase.progress ? go(state, { ...phase, progress }) : stay(state);
    }
    case 'poseReady':
      return go(state, { at: 'prayerFraming', intended: phase.intended, met: 0, hint: null, fresh: true });
    case 'poseFailed':
      // Failed, offline or too slow: back to S09, where "Already prayed" needs no camera.
      return go(state, { at: 'prayerStart', intended: null }, [STOP_CAMERA]);
    case 'cameraFailed':
      return denied(state, phase.intended, event);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

export function atPrayerFraming(state: AppState, phase: PhaseOf<'prayerFraming'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'framing':
      if (event.ready) return go(state, { at: 'prayerWatch', intended: phase.intended, fresh: true }, [{ type: 'holdWake' }]);
      return event.met === phase.met && event.hint === phase.hint ? stay(state) : go(state, { ...phase, met: event.met, hint: event.hint });
    case 'cameraFailed':
      return denied(state, phase.intended, event);
    case 'idleTick':
      return phase.fresh && ctx.phaseMs >= NOTE_MS ? go(state, { ...phase, fresh: false }) : stay(state);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

/**
 * The end of a filmed prayer (S11): the camera stops, the session is counted, the prayer
 * window starts and the app goes Home with no question and no readout. What the camera saw
 * is kept only as the observation a later doubt carries, where it changes no verdict (L15).
 */
export function endFilmed(state: AppState, phase: PhaseOf<'prayerWatch'>, witness: Witness, ctx: StepCtx): Transition {
  const observation: PrayerObservation = { check: 'prayer', filmed: true, intended: phase.intended, witness };
  const doubt: PrayerDoubt = { check: 'prayer', observation, answers: [] };
  return {
    state: { ...state, lastPrayer: observation, phase: HOME },
    effects: [STOP_CAMERA, RELEASE_WAKE, opening(ctx), { type: 'seal', doubt, decision: null, at: ctx.now }],
  };
}

export function atPrayerWatch(state: AppState, phase: PhaseOf<'prayerWatch'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'endSession':
      return endFilmed(state, phase, event.witness, ctx);
    case 'cameraFailed':
      // The camera went away mid prayer. The session is over, and nothing it saw can be vouched for.
      return endFilmed(state, phase, 'unconfirmed', ctx);
    case 'idleTick':
      return phase.fresh && ctx.phaseMs >= NOTE_MS ? go(state, { ...phase, fresh: false }) : stay(state);
    default:
      return stay(state);
  }
}
