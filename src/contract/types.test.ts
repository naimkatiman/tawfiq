/**
 * What the contract's types refuse. Each `@ts-expect-error` line is a value the spec rules
 * out, and `pnpm typecheck` fails if the types ever start to accept it (an unused
 * expect-error is itself an error). The run-time assertions restate the same rule where a
 * guard or a table exists for it, so this file also fails under `vitest` alone.
 */
import { describe, expect, it } from 'vitest';
import { isCannotDecision, type Decision, type VerdictDecision } from './decision';
import { DOOR_ARRIVALS, type DoorPose, type DoorState, type DoorStance, type DoorSteps } from './door';
import { keyOfDoubt, type Doubt, type DoubtKey, type QiblaDoubt } from './doubt';
import { isStoreEffect, type Effect } from './effect';
import type { Event } from './event';
import { ENTRY_CHECK, isEntryId, isQuestionId, type EntryIdOf, type QuestionIdOf } from './ids';
import type { ScreenModel } from './model';
import type { FoodObservation } from './observation';
import { EFFECTS, FOOD_FAILED, FOOD_LISTED, PRAYER_DOUBT, QIBLA_ALIGNED, STATES, STOP_VERDICT } from './samples';
import { MODELS } from './samples.models';
import { POSES } from './samples.poses';
import { RULESET_SHAPE } from './samples.ruleset';
import { LAYOUT } from './screen';
import type { Decide, DescribeScreen, PoseAt, Step } from './seams';
import type { Phase } from './state';
import { isVerdictDecision, type SealRecord } from './stored';

const NOW = 0;

/** A door at rest in the standard view (section 4.3), as one frame. */
const POSE: DoorPose = POSES.rest;

describe('a failed lookup cannot be sealed, cached or counted', () => {
  it('has no key and no fact, so no guard write accepts it', () => {
    const wrong: readonly Effect[] = [
      // @ts-expect-error a failed lookup is not a sealable doubt
      { type: 'seal', doubt: FOOD_FAILED, decision: { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'nolookup' }, at: NOW },
      // @ts-expect-error a scan is counted by key, and a failed lookup has none
      { type: 'recordScan', key: FOOD_FAILED.key, at: NOW },
      // @ts-expect-error a stop is counted by key
      { type: 'recordStop', key: keyOfDoubt(FOOD_FAILED), at: NOW },
      // @ts-expect-error only a classified fact goes in the facts cache
      { type: 'cacheFact', gtin14: FOOD_FAILED.gtin14, fact: FOOD_FAILED.observation, name: null, at: NOW },
      // @ts-expect-error a question is only ever pending for a keyed doubt
      { type: 'holdQuestion', doubt: FOOD_FAILED, questionId: 'food.q.doubt', at: NOW },
    ];
    expect(wrong.every(isStoreEffect)).toBe(true);
    expect(keyOfDoubt(FOOD_FAILED)).toBeNull();
    expect(EFFECTS.seal.doubt).not.toEqual(FOOD_FAILED);
  });

  it('cannot be given a key by hand, nor a fact a missing key', () => {
    // @ts-expect-error lookup_failed with a key
    const keyed: Doubt = { ...FOOD_FAILED, key: 'food:5f2a9c1e04b7d3a8' };
    // @ts-expect-error a classified fact with no key
    const unkeyed: Doubt = { ...FOOD_LISTED, key: null };
    // @ts-expect-error a food key has the food prefix
    const misfiled: Doubt = { ...FOOD_LISTED, key: 'prayer:window' };
    expect([keyed.check, unkeyed.check, misfiled.check]).toEqual(['food', 'food', 'food']);
  });

  it('is never asked a question, since no row asks one of it', () => {
    // @ts-expect-error a question is put to a doubt that can be sealed
    const asked: Phase = { at: 'question', doubt: FOOD_FAILED, questionId: 'food.q.doubt', resumed: false };
    expect(asked.at).toBe('question');
  });
});

describe('a sealable doubt always has a key', () => {
  it('gives a key with no null to handle, for the guard write that files it', () => {
    const widen = (doubt: Doubt): Doubt => doubt;
    const food: DoubtKey = keyOfDoubt(FOOD_LISTED);
    const prayer: DoubtKey = keyOfDoubt(PRAYER_DOUBT);
    const sealed: DoubtKey = keyOfDoubt(EFFECTS.seal.doubt);
    // @ts-expect-error any doubt may be a failed lookup, which has no key
    const maybe: DoubtKey = keyOfDoubt(widen(FOOD_LISTED));
    expect([food, prayer, sealed, maybe]).toEqual([FOOD_LISTED.key, 'prayer:window', FOOD_LISTED.key, FOOD_LISTED.key]);
  });
});

describe('a seal holds a verdict, except for a filmed prayer', () => {
  it('refuses a food or qibla seal with no verdict, as an effect, a record and a phase', () => {
    const filmed: SealRecord = { doubt: PRAYER_DOUBT, decision: null };
    // @ts-expect-error a food doubt is sealed by the verdict it got
    const food: SealRecord = { doubt: FOOD_LISTED, decision: null };
    // @ts-expect-error so is a qibla doubt
    const qibla: SealRecord = { doubt: QIBLA_ALIGNED, decision: null };
    // @ts-expect-error the seal effect is the same pair
    const effect: Effect = { type: 'seal', doubt: FOOD_LISTED, decision: null, at: NOW };
    // @ts-expect-error and so is the sealed phase
    const phase: Phase = { at: 'sealed', doubt: FOOD_LISTED, decision: null, time: { hour: 16, minute: 41 } };
    const kept: Phase = { at: 'sealed', doubt: FOOD_LISTED, decision: STOP_VERDICT, time: { hour: 16, minute: 41 } };
    expect([filmed.decision, food.decision, qibla.decision]).toEqual([null, null, null]);
    expect([effect.type, phase.at, kept.at]).toEqual(['seal', 'sealed', 'sealed']);
  });
});

describe('ids are closed', () => {
  it('refuses an entry, a question or a reason the ruleset does not have', () => {
    const wrong: readonly Decision[] = [
      // @ts-expect-error no such entry
      { type: 'verdict', entryId: 'food.rescan', preview: false },
      // @ts-expect-error a notice is never a verdict
      { type: 'verdict', entryId: 'notice.sealed', preview: false },
      // @ts-expect-error an entry id is not a question id
      { type: 'question', questionId: 'food.cannot' },
      // @ts-expect-error no such reason
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'offline' },
      // @ts-expect-error redo is a kind, not a decision type (L7)
      { type: 'redo', entryId: 'prayer.cannot', preview: false },
    ];
    expect(wrong).toHaveLength(5);
    for (const decision of wrong) expect(isVerdictDecision(decision)).toBe(false);
    expect(isEntryId('food.rescan') || isEntryId('notice.sealed') || isQuestionId('food.cannot')).toBe(false);
  });

  it('files an id under the check its name starts with, at the type level too', () => {
    const food: EntryIdOf<'food'> = 'food.cannot';
    // @ts-expect-error a qibla entry is not a food entry
    const crossed: EntryIdOf<'food'> = 'qibla.cannot';
    // @ts-expect-error a prayer question is not a qibla question
    const question: QuestionIdOf<'qibla'> = 'prayer.q.sure';
    expect([ENTRY_CHECK[food], ENTRY_CHECK[crossed], question]).toEqual(['food', 'qibla', 'prayer.q.sure']);
  });
});

describe('a reason and a withheld entry ride only where they mean something', () => {
  it('makes food.cannot say why, since the reason is its rest line (S06)', () => {
    const wrong: readonly Decision[] = [
      // @ts-expect-error food.cannot with no reason would leave S06 without its rest line
      { type: 'verdict', entryId: 'food.cannot', preview: false },
      // @ts-expect-error a record reason belongs to food
      { type: 'verdict', entryId: 'prayer.cannot', preview: false, reason: 'norecord' },
      // @ts-expect-error a failed lookup is a food reason too
      { type: 'verdict', entryId: 'qibla.cannot', preview: false, reason: 'nolookup' },
    ];
    const right: readonly Decision[] = [
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'incomplete' },
      { type: 'verdict', entryId: 'prayer.cannot', preview: false },
      { type: 'verdict', entryId: 'qibla.cannot', preview: false, reason: 'pending', blockedEntryId: 'qibla.best-estimate' },
    ];
    for (const decision of wrong) expect(isVerdictDecision(decision)).toBe(false);
    for (const decision of right) expect(isVerdictDecision(decision)).toBe(true);
  });

  it('keeps both off an entry that gives a result', () => {
    const wrong: readonly Decision[] = [
      // @ts-expect-error a ruling was not withheld, so it has no reason
      { type: 'verdict', entryId: 'food.listed-prohibited', preview: false, reason: 'pending' },
      // @ts-expect-error nor does it stand in for a blocked entry
      { type: 'verdict', entryId: 'qibla.estimate', preview: false, blockedEntryId: 'qibla.best-estimate' },
      // @ts-expect-error a cannot entry is never the one that was blocked (L6)
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'pending', blockedEntryId: 'food.cannot' },
    ];
    for (const decision of wrong) expect(isVerdictDecision(decision)).toBe(false);
  });

  it('lets any verdict be read for a reason without narrowing first', () => {
    const decisions: readonly VerdictDecision[] = [
      STOP_VERDICT,
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'norecord' },
    ];
    expect(decisions.map((d) => [d.reason, d.blockedEntryId, isCannotDecision(d)])).toEqual([
      [undefined, undefined, false],
      ['norecord', undefined, true],
    ]);
  });
});

describe('observations carry what their kind needs', () => {
  it('refuses a listed item with no item, and a reason on a kind that has none', () => {
    const wrong: readonly FoodObservation[] = [
      // @ts-expect-error prohibited_listed names the ingredient
      { check: 'food', kind: 'prohibited_listed' },
      // @ts-expect-error pending is a reason of decide, not of a record
      { check: 'food', kind: 'no_record', reason: 'pending' },
      // @ts-expect-error nolookup belongs to lookup_failed, which carries no reason field
      { check: 'food', kind: 'lookup_failed', reason: 'nolookup' },
    ];
    expect(wrong).toHaveLength(3);
  });
});

describe('the door', () => {
  it('cannot fire an estimate, a rest or a question (L21)', () => {
    const wrong: readonly DoorStance[] = [
      // @ts-expect-error the estimate has no fired form
      { pose: 'estimate', fired: true },
      // @ts-expect-error a door at rest carries no color
      { pose: 'rest', fired: true },
      // @ts-expect-error held is the question pose
      { pose: 'held', fired: true },
      // @ts-expect-error a proceed says whether it is fired
      { pose: 'proceed', light: true },
    ];
    expect(wrong).toHaveLength(4);
  });

  it('always says how it arrives, so no travel is a statement and not a missing origin (L13)', () => {
    const { arrival, ...unsaid } = MODELS.S07.door;
    // @ts-expect-error a door state names its arrival
    const silent: DoorState = unsaid;
    // @ts-expect-error there is no third way to arrive
    const jumped: DoorState = { ...unsaid, arrival: 'cut' };
    expect([silent.form, jumped.form]).toEqual(['sealed', 'sealed']);
    expect(DOOR_ARRIVALS).toContain(arrival);
  });

  it('cannot show a filled step or a count outside 2, 3 and 4 (L15)', () => {
    // @ts-expect-error steps are always hollow
    const filled: DoorSteps = { count: 4, hollow: false };
    // @ts-expect-error no prayer has five rak'ahs
    const five: DoorSteps = { count: 5, hollow: true };
    expect([filled.count, five.hollow]).toEqual([4, true]);
  });
});

describe('screens, phases and events', () => {
  it('refuses a model on a screen that does not use its layout', () => {
    const verdict = MODELS.S05;
    if (verdict.layout !== 'verdict') throw new Error('S05 is a verdict screen');
    // @ts-expect-error S03 is a question screen
    const moved: ScreenModel = { ...verdict, screen: 'S03' };
    expect(LAYOUT[moved.screen]).not.toBe(moved.layout);
    expect(LAYOUT[verdict.screen]).toBe(verdict.layout);
  });

  it('refuses a camera refusal for qibla, which has no camera', () => {
    // @ts-expect-error qibla never lands on S17
    const denied: Phase = { at: 'denied', opening: { check: 'qibla' }, fault: 'blocked' };
    // @ts-expect-error a prayer opening names the count that was tapped
    const consent: Phase = { at: 'consent', opening: { check: 'prayer' } };
    expect([denied.at, consent.at]).toEqual(['denied', 'consent']);
  });

  it('makes a qibla doubt say what the heading was trusted on, for the source view', () => {
    // @ts-expect-error the source view cannot tell an Android heading from an iPhone one without it
    const bare: QiblaDoubt = { check: 'qibla', observation: { check: 'qibla', kind: 'aligned' }, answers: [] };
    // @ts-expect-error a reading says it too
    const reading: Event = { type: 'qiblaReading', deltaDeg: 3, trusted: true, observation: null };
    expect([bare.check, reading.type]).toEqual(['qibla', 'qiblaReading']);
  });

  it('refuses an answer that names no question, and an answer outside ring and disc (L16)', () => {
    const wrong: readonly Event[] = [
      // @ts-expect-error an answer names its question
      { type: 'answer', answer: 'solid' },
      // @ts-expect-error there is no third answer
      { type: 'answer', questionId: 'food.q.listed', answer: 'maybe' },
      // @ts-expect-error there is no rescan event
      { type: 'rescan' },
    ];
    expect(wrong).toHaveLength(3);
  });
});

describe('the functions leaves call across a boundary', () => {
  it('have the parameters and results section 9.2 gives them', () => {
    const decide: Decide = () => ({ type: 'question', questionId: 'prayer.q.finished' });
    const describeScreen: DescribeScreen = () => MODELS.S01;
    const poseAt: PoseAt = (doorState, tMs) => ({ ...POSE, visible: doorState.visible, settled: tMs > 0 });
    const step: Step<{ readonly now: number }> = (state) => ({ state, effects: [] });
    // @ts-expect-error decide returns a decision, not an entry id
    const loose: Decide = () => 'food.cannot';
    // @ts-expect-error a pose is for one instant, given in milliseconds
    const untimed: PoseAt = (doorState: DoorState, when: string) => ({ ...POSE, visible: when === '' && doorState.visible });
    // @ts-expect-error step returns the next state with its effects, never the state alone
    const bare: Step<null> = (state) => state;
    const state = STATES.S01;
    expect(decide(PRAYER_DOUBT.observation, [], RULESET_SHAPE, { review: false }).type).toBe('question');
    expect(describeScreen(state, 'ms', RULESET_SHAPE).screen).toBe('S01');
    expect(poseAt(MODELS.S01.door, 16).settled).toBe(true);
    expect(step(state, { type: 'idleTick' }, { now: NOW }).effects).toEqual([]);
    expect([typeof loose, typeof untimed, typeof bare]).toEqual(['function', 'function', 'function']);
  });
});
