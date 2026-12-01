/**
 * Test data: the 27 decision rows of spec section 6, transcribed once.
 *
 * `result` is the column "Result with every entry signed". It is the decision table itself
 * and does not change when a scholar signs an entry. The "Today" column does, because it
 * depends on which entries the block rule withholds, so it is not written here: the ruleset
 * leaf states it next to the ruleset it tests.
 *
 * With `review: true`, `decide` returns `result` with `preview: true` on the entries that are
 * blocked today.
 */
import type { Answer, Decision, FoodCannotDecision, WindowCannotDecision } from './decision';
import type { QuestionId, Reason, ResultEntryId } from './ids';
import { UNFILMED_PRAYER, type FoodObservation, type Observation, type QiblaObservation } from './observation';

export interface DecisionRow {
  /** F1 to F18, P1 to P5, Q1 to Q4. */
  readonly row: string;
  readonly observation: Observation;
  readonly answers: readonly Answer[];
  readonly result: Decision;
}

const ask = (questionId: QuestionId): Decision => ({ type: 'question', questionId });
const gives = (entryId: ResultEntryId): Decision => ({ type: 'verdict', entryId, preview: false });
/** `food.cannot` always says why: its reason is the rest line of S06. */
const foodCannot = (reason: Reason): FoodCannotDecision => ({ type: 'verdict', entryId: 'food.cannot', preview: false, reason });
/** The other two cannot entries, returned as the row's own answer and so with no reason. */
const declined = (entryId: WindowCannotDecision['entryId']): WindowCannotDecision => ({ type: 'verdict', entryId, preview: false });

/** The ingredient the sample observations name. Any string would do: no row reads it. */
export const ROW_ITEM = 'lard (pork fat)';

const noRecord: FoodObservation = { check: 'food', kind: 'no_record', reason: 'norecord' };
const failed: FoodObservation = { check: 'food', kind: 'lookup_failed' };
const listed: FoodObservation = { check: 'food', kind: 'prohibited_listed', item: ROW_ITEM };
const marked: FoodObservation = { check: 'food', kind: 'mark_recorded' };
const unstated: FoodObservation = { check: 'food', kind: 'unstated_source', item: 'gelatine' };
const clean: FoodObservation = { check: 'food', kind: 'nothing_flagged' };
const aligned: QiblaObservation = { check: 'qibla', kind: 'aligned' };
const unsettled: QiblaObservation = { check: 'qibla', kind: 'unsettled' };

/** F1 also covers `no_record` with reason `incomplete`, which gives `food.cannot` with that reason. */
export const INCOMPLETE_RECORD: FoodObservation = { check: 'food', kind: 'no_record', reason: 'incomplete' };

export const DECISION_ROWS: readonly DecisionRow[] = [
  { row: 'F1', observation: noRecord, answers: [], result: foodCannot('norecord') },
  { row: 'F2', observation: failed, answers: [], result: foodCannot('nolookup') },
  { row: 'F3', observation: listed, answers: [], result: ask('food.q.listed') },
  { row: 'F4', observation: listed, answers: ['solid'], result: gives('food.listed-prohibited') },
  { row: 'F5', observation: listed, answers: ['hollow'], result: ask('food.q.doubt') },
  { row: 'F6', observation: listed, answers: ['hollow', 'solid'], result: gives('food.real-doubt') },
  { row: 'F7', observation: listed, answers: ['hollow', 'hollow'], result: gives('food.only-a-thought') },
  { row: 'F8', observation: marked, answers: [], result: ask('food.q.logo') },
  { row: 'F9', observation: marked, answers: ['solid'], result: gives('food.logo-seen') },
  { row: 'F10', observation: marked, answers: ['hollow'], result: ask('food.q.doubt') },
  { row: 'F11', observation: marked, answers: ['hollow', 'solid'], result: gives('food.real-doubt') },
  { row: 'F12', observation: marked, answers: ['hollow', 'hollow'], result: gives('food.only-a-thought') },
  { row: 'F13', observation: unstated, answers: [], result: ask('food.q.doubt') },
  { row: 'F14', observation: unstated, answers: ['solid'], result: gives('food.real-doubt') },
  { row: 'F15', observation: unstated, answers: ['hollow'], result: gives('food.only-a-thought') },
  { row: 'F16', observation: clean, answers: [], result: ask('food.q.doubt') },
  { row: 'F17', observation: clean, answers: ['solid'], result: gives('food.real-doubt') },
  { row: 'F18', observation: clean, answers: ['hollow'], result: gives('food.only-a-thought') },
  { row: 'P1', observation: UNFILMED_PRAYER, answers: [], result: ask('prayer.q.finished') },
  { row: 'P2', observation: UNFILMED_PRAYER, answers: ['hollow'], result: declined('prayer.cannot') },
  { row: 'P3', observation: UNFILMED_PRAYER, answers: ['solid'], result: ask('prayer.q.sure') },
  { row: 'P4', observation: UNFILMED_PRAYER, answers: ['solid', 'hollow'], result: gives('prayer.doubt-after-salam') },
  { row: 'P5', observation: UNFILMED_PRAYER, answers: ['solid', 'solid'], result: declined('prayer.cannot') },
  { row: 'Q1', observation: aligned, answers: [], result: gives('qibla.estimate') },
  { row: 'Q2', observation: unsettled, answers: [], result: ask('qibla.q.tried') },
  { row: 'Q3', observation: unsettled, answers: ['solid'], result: gives('qibla.best-estimate') },
  { row: 'Q4', observation: unsettled, answers: ['hollow'], result: declined('qibla.cannot') },
];

/**
 * Forms a row takes today or in the review build: a second reason, the cannot entry standing
 * in for a blocked one, and a preview. Each must be a `Decision` as written.
 */
export const DECISION_VARIANTS: readonly Decision[] = [
  foodCannot('incomplete'),
  foodCannot('pending'),
  { ...foodCannot('pending'), blockedEntryId: 'food.real-doubt' },
  { ...declined('prayer.cannot'), reason: 'pending' },
  { ...declined('prayer.cannot'), reason: 'pending', blockedEntryId: 'prayer.doubt-after-salam' },
  { ...declined('qibla.cannot'), reason: 'pending', blockedEntryId: 'qibla.best-estimate' },
  { type: 'verdict', entryId: 'food.logo-seen', preview: true },
];
