/**
 * The qibla check (spec sections 5, 6.3 and 8): phone flat, camera off. The sensors start
 * inside the tap, the gate of `src/qibla` settles either way, and the machine takes that one
 * observation to the ruleset. A refusal is never a dead end: it is the `unsettled`
 * observation, and the person gets the question.
 */
import {
  WINDOW_KEY,
  type AppEvent,
  type AppState,
  type CompassAccuracy,
  type PhaseOf,
  type QiblaDoubt,
  type QiblaObservation,
  type Transition,
} from '../contract';
import { checkSeal } from '../guard/seal';
import { go, goHome, stay, type StepCtx } from './ctx';
import { resolve, showSealed } from './settle';
import { NOTE_MS } from './timing';

const UNSETTLED: QiblaObservation = { check: 'qibla', kind: 'unsettled' };

/**
 * The sensors, asked for inside the tap (L24). Every opening counts, one that is abandoned
 * on the question included, so it is written down here and not at the verdict (section 8).
 */
export function startQibla(state: AppState, ctx: StepCtx): Transition {
  return go(state, { at: 'waiting', opening: { check: 'qibla' } }, [{ type: 'startSensors' }, { type: 'recordOpening', check: 'qibla', at: ctx.now }]);
}

export function qiblaFound(state: AppState, ctx: StepCtx): Transition {
  // Inside a qibla window the screen allows one settle, and shows what it gives in the sealed form.
  const windowed = checkSeal(ctx.store, WINDOW_KEY.qibla, ctx.now) !== null;
  return go(state, { at: 'qiblaFind', deltaDeg: null, trusted: true, windowed, fresh: true });
}

/**
 * The one observation of an opening. Inside a window, a result of the same kind as the
 * earlier one is the earlier answer again, with its time. A different kind is a new doubt.
 */
export function meetQibla(state: AppState, observation: QiblaObservation, accuracy: CompassAccuracy, ctx: StepCtx): Transition {
  const seal = checkSeal(ctx.store, WINDOW_KEY.qibla, ctx.now);
  if (seal !== null && seal.record.doubt.check === 'qibla' && seal.record.doubt.observation.kind === observation.kind) {
    // The opening was counted when the sensors were asked for.
    return showSealed(state, seal, ctx);
  }
  const doubt: QiblaDoubt = { check: 'qibla', observation, accuracy, answers: [] };
  return resolve(state, doubt, ctx);
}

/** Location or compass refused: the question, never the camera's refusal screen. */
export const qiblaRefused = (state: AppState, ctx: StepCtx): Transition => meetQibla(state, UNSETTLED, 'unread', ctx);

export function atQiblaFind(state: AppState, phase: PhaseOf<'qiblaFind'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'qiblaReading':
      if (event.observation !== null) return meetQibla(state, event.observation, event.accuracy, ctx);
      return event.deltaDeg === phase.deltaDeg && event.trusted === phase.trusted
        ? stay(state)
        : go(state, { ...phase, deltaDeg: event.deltaDeg, trusted: event.trusted });
    case 'sensorsRefused':
      return qiblaRefused(state, ctx);
    case 'idleTick':
      return phase.fresh && ctx.phaseMs >= NOTE_MS ? go(state, { ...phase, fresh: false }) : stay(state);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}
