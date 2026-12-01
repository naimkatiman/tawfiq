/**
 * The guards for contract values that come back from `localStorage`. Every accepted value
 * here is first sent through JSON, as a stored value would be, and every rejected value is a
 * near miss of a valid one: the same object with one field broken.
 */
import { describe, expect, it } from 'vitest';
import { ANSWERS, isAnswer } from './decision';
import { COMPASS_ACCURACIES } from './device';
import { foodObservations, PRAYER_OBSERVATIONS, QIBLA_OBSERVATIONS } from './observation';
import { hasKey } from './doubt';
import { EFFECTS, FOOD_FAILED, FOOD_LISTED, FOOD_MARKED, GTIN, PRAYER_DOUBT, PRODUCT, QIBLA_ALIGNED, QIBLA_UNSETTLED } from './samples';
import { DECISION_ROWS, DECISION_VARIANTS } from './samples.rows';
import {
  isCachedFact,
  isFoodFact,
  isFoodObservation,
  isKeyedFoodDoubt,
  isPendingQuestion,
  isPrayerObservation,
  isQiblaObservation,
  isSealableDoubt,
  isSealRecord,
  isVerdictDecision,
} from './stored';

/** What a value looks like after a trip through storage. */
const stored = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

const NOT_OBJECTS: readonly unknown[] = [null, undefined, 0, 7, '', 'food', true, [], ['food']];

describe('stored observations', () => {
  const food = foodObservations('lard (pork fat)');

  it('accept every observation of the space, each under its own check only', () => {
    for (const o of food) {
      expect(isFoodObservation(stored(o)), o.kind).toBe(true);
      expect(isPrayerObservation(stored(o)) || isQiblaObservation(stored(o)), o.kind).toBe(false);
    }
    for (const o of PRAYER_OBSERVATIONS) {
      expect(isPrayerObservation(stored(o))).toBe(true);
      expect(isFoodObservation(stored(o)) || isQiblaObservation(stored(o))).toBe(false);
    }
    for (const o of QIBLA_OBSERVATIONS) {
      expect(isQiblaObservation(stored(o))).toBe(true);
      expect(isFoodObservation(stored(o)) || isPrayerObservation(stored(o))).toBe(false);
    }
  });

  it('tell a fact from a failed lookup, which states nothing', () => {
    const facts = food.filter((o) => isFoodFact(stored(o))).map((o) => o.kind);
    expect(facts).toEqual(food.map((o) => o.kind).filter((kind) => kind !== 'lookup_failed'));
    expect(food.some((o) => o.kind === 'lookup_failed')).toBe(true);
  });

  it('reject a food observation with one field broken', () => {
    const broken: readonly unknown[] = [
      { check: 'food', kind: 'prohibited_listed' },
      { check: 'food', kind: 'prohibited_listed', item: 7 },
      { check: 'food', kind: 'unstated_source', item: null },
      { check: 'food', kind: 'no_record' },
      { check: 'food', kind: 'no_record', reason: 'pending' },
      { check: 'food', kind: 'no_record', reason: 'nolookup' },
      { check: 'food', kind: 'rescanned' },
      { check: 'food' },
      { check: 'prayer', kind: 'mark_recorded' },
      { kind: 'mark_recorded' },
    ];
    for (const value of [...broken, ...NOT_OBJECTS]) {
      expect(isFoodObservation(value), JSON.stringify(value)).toBe(false);
      expect(isFoodFact(value), JSON.stringify(value)).toBe(false);
    }
  });

  it('reject a prayer or qibla observation with one field broken', () => {
    const prayer = { check: 'prayer', filmed: true, intended: 4, witness: 'confirmed' };
    expect(isPrayerObservation(prayer)).toBe(true);
    const brokenPrayer: readonly unknown[] = [
      { ...prayer, intended: 5 },
      { ...prayer, intended: '4' },
      { ...prayer, intended: undefined },
      { ...prayer, witness: 'maybe' },
      { ...prayer, filmed: 'yes' },
      { ...prayer, check: 'qibla' },
    ];
    for (const value of [...brokenPrayer, ...NOT_OBJECTS]) expect(isPrayerObservation(value), JSON.stringify(value)).toBe(false);
    const brokenQibla: readonly unknown[] = [{ check: 'qibla' }, { check: 'qibla', kind: 'north' }, { check: 'food', kind: 'aligned' }];
    for (const value of [...brokenQibla, ...NOT_OBJECTS]) expect(isQiblaObservation(value), JSON.stringify(value)).toBe(false);
  });
});

describe('stored answers', () => {
  it('are the ring and the disc and nothing else', () => {
    for (const answer of ANSWERS) expect(isAnswer(answer)).toBe(true);
    for (const value of ['Solid', 'maybe', '', null, 1, ['solid']]) expect(isAnswer(value)).toBe(false);
  });
});

describe('stored verdicts', () => {
  const verdicts = [...DECISION_ROWS.map((r) => r.result), ...DECISION_VARIANTS].filter((d) => d.type === 'verdict');

  it('accept every verdict the decision rows give, in each of its forms', () => {
    expect(verdicts.length).toBeGreaterThan(DECISION_VARIANTS.length);
    for (const verdict of verdicts) expect(isVerdictDecision(stored(verdict)), JSON.stringify(verdict)).toBe(true);
  });

  it('reject a question, which is never sealed', () => {
    const questions = DECISION_ROWS.map((r) => r.result).filter((d) => d.type === 'question');
    expect(questions.length).toBeGreaterThan(0);
    for (const question of questions) expect(isVerdictDecision(stored(question))).toBe(false);
  });

  it('reject a verdict with one field broken', () => {
    const broken: readonly unknown[] = [
      // food.cannot has no rest line of its own, so it always says why.
      { type: 'verdict', entryId: 'food.cannot', preview: false },
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'offline' },
      // A record reason belongs to food.
      { type: 'verdict', entryId: 'prayer.cannot', preview: false, reason: 'norecord' },
      { type: 'verdict', entryId: 'qibla.cannot', preview: false, reason: 'nolookup' },
      // An entry that gives a result withheld nothing.
      { type: 'verdict', entryId: 'food.listed-prohibited', preview: false, reason: 'pending' },
      { type: 'verdict', entryId: 'qibla.estimate', preview: false, blockedEntryId: 'qibla.best-estimate' },
      // What was withheld is a result of the same check, never a cannot entry.
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'pending', blockedEntryId: 'food.cannot' },
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'pending', blockedEntryId: 'qibla.best-estimate' },
      { type: 'verdict', entryId: 'prayer.cannot', preview: false, reason: 'pending', blockedEntryId: 'food.real-doubt' },
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'pending', blockedEntryId: 'food.rescan' },
      { type: 'verdict', entryId: 'food.rescan', preview: false },
      { type: 'verdict', entryId: 'notice.sealed', preview: false },
      { type: 'verdict', entryId: 'food.q.listed', preview: false },
      { type: 'verdict', entryId: 'prayer.doubt-after-salam' },
      { type: 'verdict', entryId: 'prayer.doubt-after-salam', preview: 'no' },
      { type: 'redo', entryId: 'prayer.cannot', preview: false },
      { entryId: 'prayer.cannot', preview: false },
    ];
    for (const value of [...broken, ...NOT_OBJECTS]) expect(isVerdictDecision(value), JSON.stringify(value)).toBe(false);
  });
});

describe('stored doubts', () => {
  const sealable = [FOOD_LISTED, FOOD_MARKED, PRAYER_DOUBT, QIBLA_ALIGNED, QIBLA_UNSETTLED];

  it('accept every sealable sample and refuse a failed lookup, which has no key', () => {
    for (const doubt of sealable) expect(isSealableDoubt(stored(doubt)), doubt.check).toBe(true);
    expect(isSealableDoubt(stored(FOOD_FAILED))).toBe(false);
    expect(isKeyedFoodDoubt(stored(FOOD_LISTED))).toBe(true);
    expect(isKeyedFoodDoubt(stored(FOOD_FAILED))).toBe(false);
    expect(isKeyedFoodDoubt(stored(PRAYER_DOUBT))).toBe(false);
  });

  it('agree with the narrowing a leaf uses on a doubt it already holds', () => {
    for (const doubt of [...sealable, FOOD_FAILED]) expect(hasKey(doubt), doubt.check).toBe(isSealableDoubt(stored(doubt)));
    expect(hasKey(FOOD_FAILED)).toBe(false);
  });

  it('reject a food doubt with one field broken', () => {
    const broken: readonly unknown[] = [
      { ...FOOD_LISTED, gtin14: '0012345678905' },
      { ...FOOD_LISTED, gtin14: '0001234567890X' },
      { ...FOOD_LISTED, gtin14: 12345678905 },
      { ...FOOD_LISTED, key: 'prayer:window' },
      { ...FOOD_LISTED, key: 'food:' },
      { ...FOOD_LISTED, key: null },
      { ...FOOD_LISTED, via: 'voice' },
      { ...FOOD_LISTED, name: 7 },
      { ...FOOD_LISTED, name: undefined },
      { ...FOOD_LISTED, answers: ['maybe'] },
      { ...FOOD_LISTED, answers: 'solid' },
      { ...FOOD_LISTED, observation: FOOD_FAILED.observation },
      { ...FOOD_LISTED, observation: PRAYER_DOUBT.observation },
    ];
    for (const value of [...broken, ...NOT_OBJECTS]) {
      expect(isKeyedFoodDoubt(value), JSON.stringify(value)).toBe(false);
      expect(isSealableDoubt(value), JSON.stringify(value)).toBe(false);
    }
  });

  it('reject a prayer or qibla doubt with one field broken', () => {
    const broken: readonly unknown[] = [
      { ...PRAYER_DOUBT, observation: QIBLA_ALIGNED.observation },
      { ...PRAYER_DOUBT, answers: [null] },
      { ...QIBLA_ALIGNED, observation: PRAYER_DOUBT.observation },
      { ...QIBLA_ALIGNED, accuracy: undefined },
      { ...QIBLA_ALIGNED, accuracy: 'exact' },
      { ...QIBLA_ALIGNED, check: 'compass' },
    ];
    for (const value of broken) expect(isSealableDoubt(value), JSON.stringify(value)).toBe(false);
    for (const accuracy of COMPASS_ACCURACIES) expect(isSealableDoubt({ ...QIBLA_ALIGNED, accuracy })).toBe(true);
  });
});

describe('a stored seal', () => {
  const stop = { doubt: EFFECTS.seal.doubt, decision: EFFECTS.seal.decision };

  it('holds a doubt with the verdict it got', () => {
    expect(isSealRecord(stored(stop))).toBe(true);
    expect(isSealRecord(stored({ doubt: QIBLA_ALIGNED, decision: { type: 'verdict', entryId: 'qibla.estimate', preview: false } }))).toBe(true);
  });

  it('holds no verdict only for a prayer, which a filmed session seals without one', () => {
    expect(isSealRecord(stored({ doubt: PRAYER_DOUBT, decision: null }))).toBe(true);
    expect(isSealRecord(stored({ doubt: FOOD_LISTED, decision: null }))).toBe(false);
    expect(isSealRecord(stored({ doubt: QIBLA_ALIGNED, decision: null }))).toBe(false);
  });

  it('refuses a verdict of another check, a missing part and a failed lookup', () => {
    const broken: readonly unknown[] = [
      { doubt: PRAYER_DOUBT, decision: stop.decision },
      { doubt: stop.doubt, decision: { type: 'verdict', entryId: 'qibla.estimate', preview: false } },
      { doubt: stop.doubt },
      { decision: stop.decision },
      { doubt: FOOD_FAILED, decision: { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'nolookup' } },
      { doubt: stop.doubt, decision: { type: 'question', questionId: 'food.q.listed' } },
    ];
    for (const value of [...broken, ...NOT_OBJECTS]) expect(isSealRecord(value), JSON.stringify(value)).toBe(false);
  });
});

describe('a stored pending question', () => {
  const pending = { doubt: EFFECTS.holdQuestion.doubt, questionId: EFFECTS.holdQuestion.questionId };

  it('holds a keyed food doubt and the food question it was left on', () => {
    expect(isPendingQuestion(stored(pending))).toBe(true);
    expect(isPendingQuestion(stored({ ...pending, questionId: 'food.q.doubt' }))).toBe(true);
    // The effect that writes it carries the same pair, plus its own clock value.
    expect(isPendingQuestion(stored(EFFECTS.holdQuestion))).toBe(true);
  });

  it('refuses a question of another check, an entry id, a failed lookup and a missing part', () => {
    const broken: readonly unknown[] = [
      { ...pending, questionId: 'prayer.q.sure' },
      { ...pending, questionId: 'qibla.q.tried' },
      { ...pending, questionId: 'food.cannot' },
      { ...pending, questionId: undefined },
      { ...pending, doubt: FOOD_FAILED },
      { ...pending, doubt: PRAYER_DOUBT },
      { questionId: pending.questionId },
    ];
    for (const value of [...broken, ...NOT_OBJECTS]) expect(isPendingQuestion(value), JSON.stringify(value)).toBe(false);
  });
});

describe('a stored fact', () => {
  const fact = { gtin14: GTIN, fact: FOOD_LISTED.observation, name: PRODUCT };

  it('holds the digits, a classified fact and the name, which a record may lack', () => {
    expect(isCachedFact(stored(fact))).toBe(true);
    expect(isCachedFact(stored({ ...fact, name: null }))).toBe(true);
    expect(isCachedFact(stored(EFFECTS.cacheFact))).toBe(true);
    for (const o of foodObservations('gelatine')) {
      expect(isCachedFact(stored({ ...fact, fact: o })), o.kind).toBe(o.kind !== 'lookup_failed');
    }
  });

  it('refuses a failed lookup, digits in another form and a broken name', () => {
    const broken: readonly unknown[] = [
      { ...fact, fact: FOOD_FAILED.observation },
      { ...fact, fact: PRAYER_DOUBT.observation },
      { ...fact, gtin14: '12345678905' },
      { ...fact, gtin14: ' 0012345678905' },
      { ...fact, name: 0 },
      { ...fact, name: undefined },
      { gtin14: GTIN, name: PRODUCT },
    ];
    for (const value of [...broken, ...NOT_OBJECTS]) expect(isCachedFact(value), JSON.stringify(value)).toBe(false);
  });
});
