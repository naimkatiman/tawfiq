/**
 * `step(state, event, ctx)`: the whole behaviour of the app as one pure function (spec 9.2).
 *
 * It never touches the phone and never writes to storage. Everything it wants done leaves as
 * an effect, and the clock, the guard store and the ruleset come in through `ctx`. The store
 * in `store.ts` runs it inside the tap that produced the event and carries the effects out in
 * the same call stack (L24).
 *
 * The file is the switchboard: what every phase takes, and the few events that mean the same
 * everywhere. The checks have a file each, and `settle.ts` holds the verdict, the sealed
 * repeat and the handover.
 */
import {
  CAMERA_FAULT,
  ITEM_SLOT,
  SETTLED_EVENTS,
  assertNever,
  type AppEvent,
  type AppState,
  type Effect,
  type Lang,
  type PhaseOf,
  type PlinthDoor,
  type Step,
  type Transition,
} from '../contract';
import { hasConsent } from '../guard/prefs';
import { ABORT_LOOKUP, HOME, STOP_CAMERA, STOP_SENSORS, go, goHome, stay, type StepCtx } from './ctx';
import { doorEffects } from './doorEffects';
import { atFoodLook, atFoodLookup, atFoodType } from './food';
import { atPrayerFraming, atPrayerLoading, atPrayerStart, atPrayerWatch, endFilmed, openPrayer, openPrayerDoubt, startFilming } from './prayer';
import { atQiblaFind, qiblaFound, qiblaRefused, startQibla } from './qibla';
import { atHandover, atSource, openSourceOver, resolve, settled } from './settle';

export type { StepCtx } from './ctx';

const isSettledEvent = (event: AppEvent): boolean => SETTLED_EVENTS.some((type) => type === event.type);

function setLang(state: AppState, lang: Lang): Transition {
  return lang === state.lang ? stay(state) : { state: { ...state, lang }, effects: [{ type: 'saveLang', lang }] };
}

/** The rear camera, asked for inside the tap. A prompt left unanswered leaves the app on S25. */
const startLooking = (state: AppState): Transition =>
  go(state, { at: 'waiting', opening: { check: 'food' } }, [{ type: 'startCamera', facing: 'rear' }]);

/** A roundel on Home. The first use of a camera or a sensor goes through the one sentence of S18. */
function openCheck(state: AppState, check: PlinthDoor, ctx: StepCtx): Transition {
  switch (check) {
    case 'food':
      return hasConsent(ctx.store, 'food') ? startLooking(state) : go(state, { at: 'consent', opening: { check } });
    case 'prayer':
      return openPrayer(state, ctx);
    case 'qibla':
      return hasConsent(ctx.store, 'qibla') ? startQibla(state, ctx) : go(state, { at: 'consent', opening: { check } });
    case 'daily':
      return go(state, { at: 'companion', tab: 'times', outcome: null });
    default:
      return assertNever(check);
  }
}

function atCompanion(state: AppState, phase: PhaseOf<'companion'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'companionTab':
      return phase.tab === event.tab && phase.outcome === null
        ? stay(state)
        : go(state, { at: 'companion', tab: event.tab, outcome: null });
    case 'companionOutcome':
      return phase.outcome === event.outcome ? stay(state) : go(state, { ...phase, outcome: event.outcome });
    case 'openCheck':
      return openCheck(state, event.check, ctx);
    case 'openSource':
      return openSourceOver(state, phase, event, ctx);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

function atHome(state: AppState, phase: PhaseOf<'home'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'openCheck':
      return openCheck(state, event.check, ctx);
    case 'openSource':
      return openSourceOver(state, phase, event, ctx);
    default:
      return stay(state);
  }
}

/** S18. Nothing was requested before this tap: its handler is what opens the browser prompts. */
function atConsent(state: AppState, phase: PhaseOf<'consent'>, event: AppEvent, ctx: StepCtx): Transition {
  if (event.type === 'back' || event.type === 'leave') return goHome(state);
  if (event.type !== 'consent') return stay(state);
  const { opening } = phase;
  const started = opening.check === 'food' ? startLooking(state) : opening.check === 'prayer' ? startFilming(state, opening.intended) : startQibla(state, ctx);
  // The request first: it is the effect that needs the tap.
  return { state: started.state, effects: [...started.effects, { type: 'saveConsent', check: opening.check }] };
}

/** S25: the camera or the sensors were asked for and have not answered yet. */
function atWaiting(state: AppState, phase: PhaseOf<'waiting'>, event: AppEvent, ctx: StepCtx): Transition {
  const { opening } = phase;
  switch (event.type) {
    case 'cameraStarted':
      if (opening.check === 'food') return go(state, { at: 'foodLook', read: 'none', fresh: true });
      // The first prayer use downloads the pose runtime and model. A later one answers at once.
      if (opening.check === 'prayer') return go(state, { at: 'prayerLoading', intended: opening.intended, progress: 0 }, [{ type: 'loadPose' }]);
      return stay(state);
    case 'cameraFailed':
      if (opening.check === 'qibla') return stay(state);
      return go(state, { at: 'denied', opening, fault: CAMERA_FAULT[event.name] }, [STOP_CAMERA]);
    case 'sensorsStarted':
      return opening.check === 'qibla' ? qiblaFound(state, ctx) : stay(state);
    case 'sensorsRefused':
      return opening.check === 'qibla' ? qiblaRefused(state, ctx) : stay(state);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

/** S17: the two ways on that need no camera. */
function atDenied(state: AppState, phase: PhaseOf<'denied'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'typeNumber':
      return phase.opening.check === 'food' ? go(state, { at: 'foodType', invalid: false }, [{ type: 'focusInput' }]) : stay(state);
    case 'alreadyPrayed':
      return phase.opening.check === 'prayer' ? openPrayerDoubt(state, ctx) : stay(state);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

/** The question and both labels, as the ear control speaks them, with the record's phrase in its place. */
function spoken(state: AppState, phase: PhaseOf<'question'>, ctx: StepCtx): readonly Effect[] {
  const { lang } = state;
  const question = ctx.ruleset.questions.find((candidate) => candidate.id === phase.questionId);
  if (question === undefined || !state.voice[lang]) return [];
  const { observation } = phase.doubt;
  const item = observation.check === 'food' && (observation.kind === 'prohibited_listed' || observation.kind === 'unstated_source') ? observation.item : '';
  const lines = [question.text, question.hollow, question.solid].map((line) => (line[lang] ?? line.en)?.text ?? '');
  const texts = lines.map((line) => line.replace(ITEM_SLOT, item)).filter((line) => line.length > 0);
  return texts.length === 0 ? [] : [{ type: 'speak', lang, texts }];
}

/** S03, S12, S19. An answer commits on release and cannot be changed (L16). */
function atQuestion(state: AppState, phase: PhaseOf<'question'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'answer':
      // An answer that names another question is a second release on the one just answered.
      if (event.questionId !== phase.questionId) return stay(state);
      return resolve(state, { ...phase.doubt, answers: [...phase.doubt.answers, event.answer] }, ctx);
    case 'speak': {
      const effects = spoken(state, phase, ctx);
      return effects.length === 0 ? stay(state) : { state, effects };
    }
    case 'back':
    case 'leave': {
      const { doubt } = phase;
      // A food question left open is held for a rescan. A prayer or qibla opening was counted when it opened.
      const held: readonly Effect[] = doubt.check === 'food' ? [{ type: 'holdQuestion', doubt, questionId: phase.questionId, at: ctx.now }] : [];
      return go(state, HOME, held);
    }
    default:
      return stay(state);
  }
}

/** A hidden tab stops the camera, the sensors and the lookup, and the app is Home when it comes back. */
function hidden(state: AppState, ctx: StepCtx): Transition {
  const { phase } = state;
  switch (phase.at) {
    case 'prayerWatch':
      // The page cannot read the latch from here: whoever sends the event should send `endSession` with it.
      return endFilmed(state, phase, 'none', ctx);
    case 'waiting':
    case 'foodLook':
    case 'foodLookup':
    case 'prayerLoading':
    case 'prayerFraming':
    case 'qiblaFind':
      return go(state, HOME, [STOP_CAMERA, STOP_SENSORS, ABORT_LOOKUP]);
    default:
      return stay(state);
  }
}

function route(state: AppState, event: AppEvent, ctx: StepCtx): Transition {
  const { phase } = state;
  // L14: the session ended at the verdict. A verdict or a sealed screen takes four events and no other.
  if (phase.at === 'verdict' || phase.at === 'sealed') {
    if (!isSettledEvent(event)) return stay(state);
    return event.type === 'setLang' ? setLang(state, event.lang) : settled(state, phase, event, ctx);
  }

  switch (event.type) {
    case 'setLang':
      return setLang(state, event.lang);
    case 'voices':
      return event.voice.en === state.voice.en && event.voice.ms === state.voice.ms ? stay(state) : { state: { ...state, voice: event.voice }, effects: [] };
    case 'setSound':
      return event.on === state.sound ? stay(state) : { state: { ...state, sound: event.on }, effects: [{ type: 'saveSound', on: event.on }] };
    case 'visibility':
      return event.hidden ? hidden(state, ctx) : stay(state);
    default:
      break;
  }

  switch (phase.at) {
    case 'home':
      return atHome(state, phase, event, ctx);
    case 'consent':
      return atConsent(state, phase, event, ctx);
    case 'waiting':
      return atWaiting(state, phase, event, ctx);
    case 'denied':
      return atDenied(state, phase, event, ctx);
    case 'foodLook':
      return atFoodLook(state, phase, event, ctx);
    case 'foodType':
      return atFoodType(state, phase, event, ctx);
    case 'foodLookup':
      return atFoodLookup(state, phase, event, ctx);
    case 'prayerStart':
      return atPrayerStart(state, phase, event, ctx);
    case 'prayerLoading':
      return atPrayerLoading(state, phase, event);
    case 'prayerFraming':
      return atPrayerFraming(state, phase, event, ctx);
    case 'prayerWatch':
      return atPrayerWatch(state, phase, event, ctx);
    case 'qiblaFind':
      return atQiblaFind(state, phase, event, ctx);
    case 'question':
      return atQuestion(state, phase, event, ctx);
    case 'handover':
      return atHandover(state, phase, event, ctx);
    case 'source':
      return atSource(state, phase, event, ctx);
    case 'companion':
      return atCompanion(state, phase, event, ctx);
    default:
      return assertNever(phase);
  }
}

export const step: Step<StepCtx> = (state, event, ctx) => {
  const out = route(state, event, ctx);
  if (out.state === state) return out;
  return { state: out.state, effects: [...out.effects, ...doorEffects(state, out.state, ctx.ruleset)] };
};

/** Whether an idle tick can change this phase. The timer runs only while one can. */
export function hasDeadline(state: AppState): boolean {
  const { phase } = state;
  switch (phase.at) {
    case 'verdict':
    case 'sealed':
    case 'foodLookup':
      return true;
    case 'foodLook':
    case 'prayerFraming':
    case 'prayerWatch':
    case 'qiblaFind':
      return phase.fresh;
    default:
      return false;
  }
}
