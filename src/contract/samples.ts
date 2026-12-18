/**
 * Test data, not app data: one value of every variant the contract defines, written by hand
 * from the spec's screen list (section 5).
 *
 * It exists to prove a point the type checker can check: every event, effect, phase, door
 * stance and screen state of the spec can be written with the contract's types and no cast.
 * The mapped types below make a missing or misfiled variant a compile error. Other leaves may
 * use these values in their own tests. Nothing in `src/` outside a test may import this file.
 * The screen models are in `samples.models.ts`, the decision rows in `samples.rows.ts`, the
 * door poses in `samples.poses.ts` and pieces of the ruleset in `samples.ruleset.ts`.
 */
import type { ResultDecision, VerdictDecision, WindowCannotDecision } from './decision';
import type { DoorPoseName, StanceOf } from './door';
import type { FailedFoodDoubt, KeyedFoodDoubt, PrayerDoubt, QiblaDoubt } from './doubt';
import type { Effect, EffectOf, EffectType } from './effect';
import type { ResultEntryId } from './ids';
import type { Event, EventOf, EventType } from './event';
import { UNFILMED_PRAYER } from './observation';
import type { ScreenId } from './screen';
import { initialState, type AppState, type Phase, type PhaseOf } from './state';

export const GTIN = '00012345678905';
export const ITEM = 'lard (pork fat)';
export const PRODUCT = 'Kaya spread';
const KEY = 'food:5f2a9c1e04b7d3a8';
/** 30 November 2026, as epoch milliseconds. Any fixed instant would do. */
const NOW = 1_795_996_800_000;

export const FOOD_LISTED: KeyedFoodDoubt = {
  check: 'food',
  gtin14: GTIN,
  via: 'scan',
  name: PRODUCT,
  observation: { check: 'food', kind: 'prohibited_listed', item: ITEM },
  key: KEY,
  answers: [],
};
export const FOOD_MARKED: KeyedFoodDoubt = {
  ...FOOD_LISTED,
  observation: { check: 'food', kind: 'mark_recorded' },
  key: 'food:0c1d2e3f4a5b6c7d',
};
export const FOOD_FAILED: FailedFoodDoubt = {
  check: 'food',
  gtin14: GTIN,
  via: 'typed',
  name: null,
  observation: { check: 'food', kind: 'lookup_failed' },
  key: null,
  answers: [],
};
export const PRAYER_DOUBT: PrayerDoubt = { check: 'prayer', observation: UNFILMED_PRAYER, answers: [] };
export const QIBLA_ALIGNED: QiblaDoubt = {
  check: 'qibla',
  observation: { check: 'qibla', kind: 'aligned' },
  accuracy: 'declared',
  answers: [],
};
export const QIBLA_UNSETTLED: QiblaDoubt = {
  check: 'qibla',
  observation: { check: 'qibla', kind: 'unsettled' },
  accuracy: 'undeclared',
  answers: [],
};

const result = (entryId: ResultEntryId, preview = false): ResultDecision => ({ type: 'verdict', entryId, preview });
/** A cannot entry returned as the row's own answer (P2, P5, Q4), so with no reason. */
const declined = (entryId: WindowCannotDecision['entryId']): WindowCannotDecision => ({ type: 'verdict', entryId, preview: false });
const LOOKUP_FAILED: VerdictDecision = { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'nolookup' };

type VerdictPhase = PhaseOf<'verdict'>;
const shown = (doubt: VerdictPhase['doubt'], decision: VerdictDecision, patch: Partial<VerdictPhase> = {}): VerdictPhase => ({
  at: 'verdict',
  doubt,
  decision,
  form: 'first',
  firstMaxim: false,
  dimmed: false,
  ...patch,
});

/** Row F4: the listed item is on the pack, so the door stops. */
export const STOP_DOUBT: KeyedFoodDoubt = { ...FOOD_LISTED, answers: ['solid'] };
export const STOP_VERDICT = result('food.listed-prohibited');
const STOP_PHASE = shown(STOP_DOUBT, STOP_VERDICT);

/** One phase of every kind. */
export const PHASES: { readonly [A in Phase['at']]: PhaseOf<A> } = {
  home: { at: 'home' },
  consent: { at: 'consent', opening: { check: 'food' } },
  waiting: { at: 'waiting', opening: { check: 'qibla' } },
  denied: { at: 'denied', opening: { check: 'food' }, fault: 'unavailable' },
  foodLook: { at: 'foodLook', read: 'none', fresh: true },
  foodType: { at: 'foodType', invalid: true },
  foodLookup: { at: 'foodLookup', gtin14: GTIN, via: 'scan' },
  prayerStart: { at: 'prayerStart', intended: 4 },
  prayerLoading: { at: 'prayerLoading', intended: 4, progress: 0.4 },
  prayerFraming: { at: 'prayerFraming', intended: 4, met: 2, hint: 'sideways', fresh: true },
  prayerWatch: { at: 'prayerWatch', intended: 4, fresh: true },
  qiblaFind: { at: 'qiblaFind', deltaDeg: 40, trusted: false, windowed: false, fresh: true },
  question: { at: 'question', doubt: FOOD_LISTED, questionId: 'food.q.listed', resumed: false },
  verdict: STOP_PHASE,
  sealed: { at: 'sealed', doubt: STOP_DOUBT, decision: STOP_VERDICT, time: { hour: 16, minute: 41 } },
  handover: { at: 'handover', check: 'food' },
  source: { at: 'source', topic: { kind: 'entry', id: 'food.listed-prohibited', focus: 'top' }, under: STOP_PHASE },
  companion: { at: 'companion', tab: 'times', outcome: null },
};

const at = (phase: Phase): AppState => ({ ...initialState('en'), phase });

/** One app state for each of the 26 screen states of section 5. */
export const STATES: Readonly<Record<ScreenId, AppState>> = {
  S01: at(PHASES.home),
  S02: at(PHASES.foodLook),
  S03: at(PHASES.question),
  S04: at(shown({ ...FOOD_MARKED, answers: ['solid'] }, result('food.logo-seen', true))),
  S05: at(PHASES.verdict),
  S06: at(shown(FOOD_FAILED, LOOKUP_FAILED)),
  S07: at(PHASES.sealed),
  S08: at(PHASES.source),
  S09: at(PHASES.prayerStart),
  S10: at(PHASES.prayerFraming),
  S11: at(PHASES.prayerWatch),
  S12: at({ at: 'question', doubt: PRAYER_DOUBT, questionId: 'prayer.q.finished', resumed: false }),
  S13: at(shown({ ...PRAYER_DOUBT, answers: ['solid', 'hollow'] }, result('prayer.doubt-after-salam'))),
  S14: at(PHASES.qiblaFind),
  S15: at(shown(QIBLA_ALIGNED, result('qibla.estimate'))),
  S16: at(PHASES.handover),
  S17: at(PHASES.denied),
  S18: at(PHASES.consent),
  S19: at({ at: 'question', doubt: QIBLA_UNSETTLED, questionId: 'qibla.q.tried', resumed: false }),
  S20: at(shown({ ...PRAYER_DOUBT, answers: ['hollow'] }, declined('prayer.cannot'), { dimmed: true })),
  S21: at(shown({ ...QIBLA_UNSETTLED, answers: ['solid'] }, result('qibla.best-estimate'), { form: 'sealed' })),
  S22: at(shown({ ...QIBLA_UNSETTLED, answers: ['hollow'] }, declined('qibla.cannot'))),
  S23: at(PHASES.prayerLoading),
  S24: at(PHASES.foodLookup),
  S25: at(PHASES.waiting),
  S26: at(PHASES.foodType),
  S27: at(PHASES.companion),
};

/** One stance of every pose (section 4.3 and the leaf moves of 3.4). */
export const STANCES: { readonly [P in DoorPoseName]: StanceOf<P> } = {
  rest: { pose: 'rest' },
  looking: { pose: 'looking', read: 'first' },
  closing: { pose: 'closing', progress: 0.5, hint: true },
  held: { pose: 'held' },
  shut: { pose: 'shut' },
  dial: { pose: 'dial', deltaDeg: 40, hint: true },
  proceed: { pose: 'proceed', fired: true, light: true },
  stop: { pose: 'stop', fired: true },
  ask: { pose: 'ask', fired: true },
  estimate: { pose: 'estimate' },
};

/** One event of every type. */
export const EVENTS: { readonly [T in EventType]: EventOf<T> } = {
  openCheck: { type: 'openCheck', check: 'food' },
  companionTab: { type: 'companionTab', tab: 'times' },
  companionOutcome: { type: 'companionOutcome', outcome: 'proceed' },
  consent: { type: 'consent' },
  back: { type: 'back' },
  leave: { type: 'leave' },
  answer: { type: 'answer', questionId: 'food.q.listed', answer: 'solid' },
  openSource: { type: 'openSource', focus: 'top' },
  showTopic: { type: 'showTopic', topic: { kind: 'ruleset' } },
  closeSource: { type: 'closeSource' },
  setLang: { type: 'setLang', lang: 'ms' },
  setSound: { type: 'setSound', on: true },
  speak: { type: 'speak' },
  typeNumber: { type: 'typeNumber' },
  submitDigits: { type: 'submitDigits', digits: '012345678905' },
  chooseCount: { type: 'chooseCount', intended: 4 },
  alreadyPrayed: { type: 'alreadyPrayed' },
  endSession: { type: 'endSession', witness: 'confirmed' },
  cameraStarted: { type: 'cameraStarted' },
  cameraFailed: { type: 'cameraFailed', name: 'NotAllowedError' },
  barcodeRead: { type: 'barcodeRead', gtin14: GTIN },
  barcodeLocked: { type: 'barcodeLocked', gtin14: GTIN },
  barcodeLost: { type: 'barcodeLost' },
  lookupDone: { type: 'lookupDone', gtin14: GTIN, observation: { check: 'food', kind: 'nothing_flagged' }, name: PRODUCT },
  poseProgress: { type: 'poseProgress', fraction: 0.4 },
  poseReady: { type: 'poseReady' },
  poseFailed: { type: 'poseFailed' },
  framing: { type: 'framing', met: 4, hint: null, ready: true },
  sensorsStarted: { type: 'sensorsStarted' },
  sensorsRefused: { type: 'sensorsRefused' },
  qiblaReading: { type: 'qiblaReading', deltaDeg: -12, trusted: true, accuracy: 'declared', observation: null },
  voices: { type: 'voices', voice: { en: true, ms: false } },
  visibility: { type: 'visibility', hidden: true },
  idleTick: { type: 'idleTick' },
};

/** One effect of every type. */
export const EFFECTS: { readonly [T in EffectType]: EffectOf<T> } = {
  startCamera: { type: 'startCamera', facing: 'rear' },
  stopCamera: { type: 'stopCamera' },
  startSensors: { type: 'startSensors' },
  stopSensors: { type: 'stopSensors' },
  lookup: { type: 'lookup', gtin14: GTIN },
  abortLookup: { type: 'abortLookup' },
  loadPose: { type: 'loadPose' },
  holdWake: { type: 'holdWake' },
  releaseWake: { type: 'releaseWake' },
  vibrate: { type: 'vibrate', cue: 'stop' },
  sound: { type: 'sound', cue: 'stop' },
  speak: { type: 'speak', lang: 'en', texts: ['Salam said, then the doubt came?', 'Still praying', 'After salam'] },
  focusInput: { type: 'focusInput' },
  animate: { type: 'animate', motion: 'stop', ms: 510 },
  fire: { type: 'fire', hue: 'stop' },
  seal: { type: 'seal', doubt: STOP_DOUBT, decision: STOP_VERDICT, at: NOW },
  recordRepeat: { type: 'recordRepeat', check: 'prayer', at: NOW },
  recordScan: { type: 'recordScan', key: KEY, at: NOW },
  recordStop: { type: 'recordStop', key: KEY, at: NOW },
  recordOpening: { type: 'recordOpening', check: 'qibla', at: NOW },
  holdQuestion: { type: 'holdQuestion', doubt: FOOD_LISTED, questionId: 'food.q.listed', at: NOW },
  cacheFact: { type: 'cacheFact', gtin14: GTIN, fact: { check: 'food', kind: 'nothing_flagged' }, name: PRODUCT, at: NOW },
  markMaxim: { type: 'markMaxim', entryId: 'food.real-doubt' },
  markHandover: { type: 'markHandover', check: 'food', at: NOW },
  saveConsent: { type: 'saveConsent', check: 'food' },
  saveLang: { type: 'saveLang', lang: 'ms' },
  saveSound: { type: 'saveSound', on: true },
};

/** Every sample event and effect as plain lists, for a test that wants to try them all. */
export const ALL_EVENTS: readonly Event[] = Object.values(EVENTS);
export const ALL_EFFECTS: readonly Effect[] = Object.values(EFFECTS);
