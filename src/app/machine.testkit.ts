/**
 * Test support for the machine tests: the observations and events they share, and the ways
 * through a check that end at a question or a verdict, driven on a `Rig`. Imported by tests only.
 */
import { expect } from 'vitest';
import { QUIET_MOTION_MS, type AppEvent, type Effect, type FoodFact, type FoodObservation, type PhaseOf } from '../contract';
import { ofType, type Rig } from './testkit';

export const LISTED: FoodFact = { check: 'food', kind: 'prohibited_listed', item: 'lard (pork fat)' };
export const NO_RECORD: FoodFact = { check: 'food', kind: 'no_record', reason: 'norecord' };
export const FAILED: FoodObservation = { check: 'food', kind: 'lookup_failed' };

export const OPEN_FOOD: AppEvent = { type: 'openCheck', check: 'food' };
export const OPEN_PRAYER: AppEvent = { type: 'openCheck', check: 'prayer' };
export const OPEN_QIBLA: AppEvent = { type: 'openCheck', check: 'qibla' };
export const LEAVE: AppEvent = { type: 'leave' };
export const ALIGNED: AppEvent = { type: 'qiblaReading', deltaDeg: 2, trusted: true, accuracy: 'declared', observation: { check: 'qibla', kind: 'aligned' } };
export const UNSETTLED: AppEvent = { type: 'qiblaReading', deltaDeg: null, trusted: false, accuracy: 'undeclared', observation: { check: 'qibla', kind: 'unsettled' } };

/** Opens the food check up to the live camera, through the consent screen when it shows. */
export function look(r: Rig): readonly Effect[] {
  const opened = r.send(OPEN_FOOD);
  const agreed = r.state().phase.at === 'consent' ? r.send({ type: 'consent' }) : [];
  return [...opened, ...agreed, ...r.send({ type: 'cameraStarted' })];
}

export const lock = (r: Rig, gtin14: string): readonly Effect[] => r.send({ type: 'barcodeRead', gtin14 }, { type: 'barcodeLocked', gtin14 });

export function scan(r: Rig, gtin14: string, observation: FoodObservation): readonly Effect[] {
  return [...look(r), ...lock(r, gtin14), ...r.send({ type: 'lookupDone', gtin14, observation, name: 'Kaya spread' })];
}

/** Scans a pack whose record lists a pork term and says it is on the pack: row F4. */
export function stop(r: Rig, gtin14: string): readonly Effect[] {
  return [...scan(r, gtin14, LISTED), ...r.send({ type: 'answer', questionId: 'food.q.listed', answer: 'solid' })];
}

/** Rows P1, P3, P4: the prayer doubt answered "After salam", "Not sure". */
export function prayerDone(r: Rig): readonly Effect[] {
  return [...r.send(OPEN_PRAYER, { type: 'answer', questionId: 'prayer.q.finished', answer: 'solid' }), ...prayerVerdict(r)];
}

/** The answer that gives the prayer verdict, alone: the travel to the question before it is no part of a verdict. */
export const prayerVerdict = (r: Rig): readonly Effect[] => r.send({ type: 'answer', questionId: 'prayer.q.sure', answer: 'hollow' });

export function qiblaAligned(r: Rig): readonly Effect[] {
  const opened = r.send(OPEN_QIBLA);
  const agreed = r.state().phase.at === 'consent' ? r.send({ type: 'consent' }) : [];
  return [...opened, ...agreed, ...r.send({ type: 'sensorsStarted' }, ALIGNED)];
}

export const verdictOf = (r: Rig): PhaseOf<'verdict'> => {
  const { phase } = r.state();
  if (phase.at !== 'verdict') throw new Error(`Expected a verdict, the app is at ${phase.at}`);
  return phase;
};

/** L13: what a repeat may not play. The one cross-dissolve is the longest motion allowed. */
export function expectQuiet(effects: readonly Effect[]): void {
  expect(ofType(effects, 'animate').filter((effect) => effect.ms > QUIET_MOTION_MS)).toEqual([]);
  expect(ofType(effects, 'vibrate')).toEqual([]);
  expect(ofType(effects, 'sound')).toEqual([]);
  expect(ofType(effects, 'fire')).toEqual([]);
}

