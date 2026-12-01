/**
 * The app half of gate G08 and the laws that are about the whole event sequence: L13 (one
 * answer per doubt), L14 (the session ends at the verdict), L16 (commit on release) and L24
 * (prompts run in the tap).
 *
 * Every test drives the real `step` through the store, with the guard writes applied to a
 * guard store as the app applies them, on a clock the test moves by hand.
 */
import { describe, expect, it } from 'vitest';
import { EVENT_SOURCE, SETTLED_EVENTS, initialState, isGestureEffect, type AppEvent } from '../contract';
import { ALL_EVENTS, PHASES, STATES } from '../contract/samples';
import { emptyStore } from '../guard/types';
import { RULESET } from '../ruleset/ruleset';
import { step, type StepCtx } from './machine';
import {
  ALIGNED,
  FAILED,
  LEAVE,
  LISTED,
  NO_RECORD,
  OPEN_FOOD,
  OPEN_PRAYER,
  OPEN_QIBLA,
  UNSETTLED,
  expectQuiet,
  lock,
  look,
  prayerDone,
  prayerVerdict,
  qiblaAligned,
  scan,
  stop,
  verdictOf,
} from './machine.testkit';
import { createStore } from './store';
import { DAY_MS, GTIN, MINUTE_MS, MORE_GTINS, T0, UPC, frozen, ofType, rig, typesOf, utcWall, type Rig } from './testkit';

describe('test data', () => {
  it('uses barcodes the app accepts', async () => {
    const { toGtin14 } = await import('../food/barcode');
    expect(toGtin14(UPC)).toBe(GTIN);
    for (const gtin14 of MORE_GTINS) expect(toGtin14(gtin14)).toBe(gtin14);
    expect(new Set(MORE_GTINS).size).toBe(MORE_GTINS.length);
  });
});

describe('G08: a doubt is answered once', () => {
  it('reaches the prayer question from Home with no camera on a fresh store', () => {
    const r = rig();
    const effects = r.send(OPEN_PRAYER);
    expect(r.state().phase).toMatchObject({ at: 'question', questionId: 'prayer.q.finished', resumed: false });
    expect(ofType(effects, 'startCamera')).toEqual([]);
    expect(ofType(effects, 'startSensors')).toEqual([]);
  });

  it('shows the sealed answer inside the prayer window, with its time and no reward (L13)', () => {
    const r = rig();
    prayerDone(r);
    r.send(LEAVE);
    r.wait(5 * MINUTE_MS);
    const effects = r.send(OPEN_PRAYER);
    const { phase } = r.state();
    expect(phase).toMatchObject({ at: 'sealed', decision: { entryId: 'prayer.doubt-after-salam' }, time: utcWall(T0) });
    expectQuiet(effects);
    expect(ofType(effects, 'startCamera')).toEqual([]);
  });

  it('counts a second prayer verdict at minute 11 as a repeat, window or not', () => {
    const r = rig();
    prayerDone(r);
    r.send(LEAVE);
    expect(r.guard().repeat.prayer.repeats).toHaveLength(0);
    r.wait(11 * MINUTE_MS);
    r.send(OPEN_PRAYER);
    expect(r.state().phase).toMatchObject({ at: 'question', questionId: 'prayer.q.finished' });
    expect(r.guard().repeat.prayer.repeats).toEqual([r.now()]);
  });

  it('checks the digits index on the first read, before the lock: a sealed pack never travels or vibrates (L13)', () => {
    const r = rig();
    stop(r, GTIN);
    r.send(LEAVE);
    r.wait(2 * MINUTE_MS);
    look(r);
    const effects = r.send({ type: 'barcodeRead', gtin14: GTIN });
    expect(r.state().phase).toMatchObject({ at: 'sealed', decision: { entryId: 'food.listed-prohibited' }, doubt: { gtin14: GTIN, via: 'scan' }, time: utcWall(T0) });
    expectQuiet(effects);
    expect(ofType(effects, 'lookup')).toEqual([]);
    expect(typesOf(effects)).toContain('stopCamera');
    // The opening of a sealed doubt is a repeat (section 8).
    expect(r.guard().repeat.food.repeats).toEqual([r.now()]);
    // A lock that arrives late changes nothing: the session ended at the sealed screen.
    expect(r.send({ type: 'barcodeLocked', gtin14: GTIN })).toEqual([]);
  });

  it('finds a sealed pack from a typed number as well, in either form of its digits', () => {
    const r = rig();
    stop(r, GTIN);
    r.send(LEAVE, OPEN_FOOD, { type: 'cameraStarted' }, { type: 'typeNumber' });
    const effects = r.send({ type: 'submitDigits', digits: UPC });
    expect(r.state().phase).toMatchObject({ at: 'sealed', doubt: { gtin14: GTIN, via: 'typed' } });
    expectQuiet(effects);
    expect(ofType(effects, 'lookup')).toEqual([]);
  });

  it('answers again when the fact behind a sealed pack has changed', () => {
    const r = rig();
    stop(r, GTIN);
    r.send(LEAVE);
    // The cache now holds another fact for these digits, as a later lookup would leave it.
    const food = { ...r.guard().food, [GTIN]: { at: r.now(), cached: { gtin14: GTIN, fact: NO_RECORD, name: null } } };
    const again = rig({ guard: { ...r.guard(), food } });
    look(again);
    again.send({ type: 'barcodeRead', gtin14: GTIN });
    expect(again.state().phase).toMatchObject({ at: 'foodLook', read: 'first' });
  });

  it('never seals, caches or counts a lookup that failed', () => {
    const r = rig();
    const effects = scan(r, GTIN, FAILED);
    expect(verdictOf(r).decision).toEqual({ type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'nolookup' });
    for (const type of ['seal', 'cacheFact', 'recordScan', 'recordStop', 'recordRepeat'] as const) expect(ofType(effects, type)).toEqual([]);
    expect(r.guard().sealed).toEqual({});
    expect(r.guard().food).toEqual({});
    expect(r.guard().scans).toEqual({ scans: [], stops: [] });
    // So the same pack is looked up again, and a wifi timeout never becomes "Already answered."
    r.send(LEAVE);
    look(r);
    r.send({ type: 'barcodeRead', gtin14: GTIN });
    expect(r.state().phase).toMatchObject({ at: 'foodLook', read: 'first' });
  });

  it('returns to a question left open with no leaf motion, and holds it when it is left', () => {
    const r = rig();
    scan(r, GTIN, LISTED);
    expect(r.state().phase).toMatchObject({ at: 'question', questionId: 'food.q.listed', resumed: false });
    const left = r.send(LEAVE);
    expect(ofType(left, 'holdQuestion')).toHaveLength(1);
    look(r);
    const effects = r.send({ type: 'barcodeRead', gtin14: GTIN });
    expect(r.state().phase).toMatchObject({ at: 'question', questionId: 'food.q.listed', resumed: true });
    expectQuiet(effects);
    expect(ofType(effects, 'lookup')).toEqual([]);
  });

  it('shows the handover once in place of the sealed screen, then every verdict of that check in the sealed form for 7 days', () => {
    const r = rig();
    prayerDone(r);
    r.send(LEAVE);
    r.wait(MINUTE_MS);
    r.send(OPEN_PRAYER, LEAVE);
    r.wait(MINUTE_MS);
    // The third opening of the day.
    const third = r.send(OPEN_PRAYER);
    expect(r.state().phase).toEqual({ at: 'handover', check: 'prayer' });
    expect(ofType(third, 'markHandover')).toEqual([{ type: 'markHandover', check: 'prayer', at: r.now() }]);
    expectQuiet(third);
    r.send(LEAVE);

    r.wait(6 * DAY_MS);
    r.send(OPEN_PRAYER, { type: 'answer', questionId: 'prayer.q.finished', answer: 'solid' });
    const later = prayerVerdict(r);
    expect(verdictOf(r).form).toBe('sealed');
    expectQuiet(later);
    r.send(LEAVE);
    expect(r.state().phase).toEqual({ at: 'home' });

    r.wait(2 * DAY_MS);
    prayerDone(r);
    expect(verdictOf(r).form).toBe('first');
  });

  it('allows one settle inside a qibla window and shows it in the sealed form', () => {
    const r = rig();
    const first = qiblaAligned(r);
    expect(verdictOf(r)).toMatchObject({ form: 'first', decision: { entryId: 'qibla.estimate' } });
    expect(ofType(first, 'startCamera')).toEqual([]);
    r.send(LEAVE);
    r.wait(5 * MINUTE_MS);

    r.send(OPEN_QIBLA, { type: 'sensorsStarted' });
    expect(r.state().phase).toMatchObject({ at: 'qiblaFind', windowed: true });
    const settle = r.send(ALIGNED);
    // The same kind of result as before: the earlier answer, with the time it was given.
    expect(r.state().phase).toMatchObject({ at: 'sealed', decision: { entryId: 'qibla.estimate' }, time: utcWall(T0) });
    expectQuiet(settle);
    expect(typesOf(settle)).toContain('stopSensors');
    // One settle: a further reading reaches nothing.
    expect(r.send(ALIGNED, UNSETTLED)).toEqual([]);
  });

  it('shows a different result inside a qibla window as a new verdict in the sealed form', () => {
    const r = rig();
    qiblaAligned(r);
    r.send(LEAVE);
    r.wait(5 * MINUTE_MS);
    r.send(OPEN_QIBLA, { type: 'sensorsStarted' }, UNSETTLED);
    expect(r.state().phase).toMatchObject({ at: 'question', questionId: 'qibla.q.tried' });
    const effects = r.send({ type: 'answer', questionId: 'qibla.q.tried', answer: 'solid' });
    expect(verdictOf(r)).toMatchObject({ form: 'sealed', decision: { entryId: 'qibla.best-estimate' } });
    expectQuiet(effects);
  });

  it('hands over after Done once Stop was given on five different packs in a day', () => {
    const r = rig();
    for (const gtin14 of MORE_GTINS.slice(0, 4)) {
      stop(r, gtin14);
      r.send(LEAVE);
      expect(r.state().phase).toEqual({ at: 'home' });
    }
    stop(r, MORE_GTINS[4]);
    const done = r.send(LEAVE);
    expect(r.state().phase).toEqual({ at: 'handover', check: 'food' });
    expect(ofType(done, 'markHandover')).toHaveLength(1);
    // Shown once: the next Done goes home.
    r.send(LEAVE);
    stop(r, MORE_GTINS[5]);
    expect(verdictOf(r).form).toBe('sealed');
    r.send(LEAVE);
    expect(r.state().phase).toEqual({ at: 'home' });
  });

  it('quiets the verdict past ten packs in thirty minutes, and hands nothing over for it', () => {
    const r = rig();
    for (const gtin14 of MORE_GTINS.slice(0, 10)) {
      const effects = scan(r, gtin14, NO_RECORD);
      expect(verdictOf(r).form).toBe('first');
      expect(ofType(effects, 'vibrate').map((effect) => effect.cue)).toEqual(['lock', 'ask']);
      r.send(LEAVE);
      r.wait(MINUTE_MS);
    }
    const eleventh = scan(r, MORE_GTINS[10], NO_RECORD);
    expect(verdictOf(r).form).toBe('sealed');
    expect(ofType(eleventh, 'vibrate').map((effect) => effect.cue)).toEqual(['lock']);
    r.send(LEAVE);
    expect(r.state().phase).toEqual({ at: 'home' });
  });

  it('fails quiet when storage cannot be used: every verdict sealed in form, nothing "already answered"', () => {
    const r = rig({ guard: emptyStore(false) });
    r.send(OPEN_PRAYER, { type: 'answer', questionId: 'prayer.q.finished', answer: 'solid' });
    const effects = prayerVerdict(r);
    expect(verdictOf(r).form).toBe('sealed');
    expectQuiet(effects);
    r.send(LEAVE);
    r.wait(MINUTE_MS);
    r.send(OPEN_PRAYER);
    expect(r.state().phase.at).toBe('question');
  });

  it('turns quiet from the write that fails', () => {
    let writes = 0;
    const r = rig({ save: () => ({ available: (writes += 1) < 2 }) });
    r.send(OPEN_PRAYER);
    expect(r.guard().available).toBe(true);
    r.send({ type: 'answer', questionId: 'prayer.q.finished', answer: 'hollow' });
    expect(r.guard().available).toBe(false);
  });
});

describe('L14: the session ends at the verdict', () => {
  it('stops the camera and the sensors on every way into a verdict', () => {
    /** What leads up to the verdict, then the one event that gives it. */
    const ways: readonly (readonly [(r: Rig) => unknown, AppEvent])[] = [
      [(r) => scan(r, GTIN, LISTED), { type: 'answer', questionId: 'food.q.listed', answer: 'solid' }],
      [(r) => scan(r, GTIN, LISTED), { type: 'answer', questionId: 'food.q.listed', answer: 'hollow' }],
      [(r) => [look(r), lock(r, GTIN)], { type: 'lookupDone', gtin14: GTIN, observation: NO_RECORD, name: null }],
      [(r) => [look(r), lock(r, GTIN)], { type: 'lookupDone', gtin14: GTIN, observation: FAILED, name: null }],
      [(r) => r.send(OPEN_PRAYER), { type: 'answer', questionId: 'prayer.q.finished', answer: 'hollow' }],
      [(r) => r.send(OPEN_QIBLA, { type: 'consent' }, { type: 'sensorsStarted' }), ALIGNED],
      [(r) => r.send(OPEN_QIBLA, { type: 'consent' }, { type: 'sensorsRefused' }), { type: 'answer', questionId: 'qibla.q.tried', answer: 'hollow' }],
    ];
    for (const [before, event] of ways) {
      const r = rig();
      before(r);
      const last = r.send(event);
      expect(r.state().phase.at).toBe('verdict');
      expect(typesOf(last)).toEqual(expect.arrayContaining(['stopCamera', 'stopSensors']));
    }
  });

  it('accepts only openSource, leave, idleTick and setLang in a verdict or sealed state', () => {
    const ctx: StepCtx = { now: T0, phaseMs: 0, store: emptyStore(), ruleset: RULESET, filmed: true, wallTime: utcWall };
    const settled = [...Object.values(STATES).filter((state) => state.phase.at === 'verdict'), { ...STATES.S01, phase: PHASES.sealed }];
    expect(settled.length).toBeGreaterThan(5);
    const accepted: readonly string[] = SETTLED_EVENTS;
    for (const state of settled) {
      for (const event of ALL_EVENTS.filter((candidate) => !accepted.includes(candidate.type))) {
        const out = step(frozen(state), event, ctx);
        expect(out.state, `${state.phase.at} took ${event.type}`).toBe(state);
        expect(out.effects).toEqual([]);
      }
    }
  });
});

describe('L24: gesture effects run inside the tap (G08)', () => {
  it('runs every gesture effect a tap produces before the dispatch of that tap returns', () => {
    const log: { readonly type: string; readonly inTap: boolean }[] = [];
    let inTap = false;
    const store = createStore({
      initial: initialState('en'),
      guard: emptyStore(),
      ruleset: RULESET,
      filmed: false,
      clock: () => T0,
      wallTime: utcWall,
      // The fake `runEffect` of spec 9.3: it notes whether the call that sent the event is still on the stack.
      run: (effect) => {
        if (isGestureEffect(effect)) log.push({ type: effect.type, inTap });
      },
      save: () => ({ available: true }),
    });
    const tap = (event: AppEvent): void => {
      expect(EVENT_SOURCE[event.type]).toBe('tap');
      inTap = true;
      store.dispatch(event);
      inTap = false;
    };
    const device = (event: AppEvent): void => store.dispatch(event);

    device({ type: 'voices', voice: { en: true, ms: false } });
    tap(OPEN_FOOD);
    tap({ type: 'consent' });
    device({ type: 'cameraStarted' });
    tap({ type: 'typeNumber' });
    tap(LEAVE);
    tap(OPEN_QIBLA);
    tap({ type: 'consent' });
    tap({ type: 'back' });
    tap(OPEN_PRAYER);
    tap({ type: 'speak' });
    tap({ type: 'answer', questionId: 'prayer.q.finished', answer: 'solid' });
    tap({ type: 'answer', questionId: 'prayer.q.sure', answer: 'hollow' });

    expect(new Set(log.map((entry) => entry.type))).toEqual(new Set(['startCamera', 'focusInput', 'startSensors', 'speak', 'vibrate']));
    expect(log.filter((entry) => !entry.inTap)).toEqual([]);
  });

  it('asks for a camera, the sensors, a voice or the field only in answer to a tap, from every state', () => {
    const PROMPTS: readonly string[] = ['startCamera', 'startSensors', 'speak', 'focusInput'];
    const untapped = ALL_EVENTS.filter((event) => EVENT_SOURCE[event.type] !== 'tap');
    expect(untapped.length).toBeGreaterThan(10);
    const store = emptyStore();
    for (const filmed of [false, true]) {
      const ctx: StepCtx = { now: T0, phaseMs: 60_000, store, ruleset: RULESET, filmed, wallTime: utcWall };
      for (const state of Object.values(STATES)) {
        for (const event of untapped) {
          const asked = step(state, event, ctx).effects.filter((effect) => PROMPTS.includes(effect.type));
          expect(asked, `${state.phase.at} on ${event.type}`).toEqual([]);
        }
      }
    }
  });
});

describe('L16: an answer commits once', () => {
  it('ignores a second answer to the question that was just answered', () => {
    const r = rig();
    r.send(OPEN_PRAYER, { type: 'answer', questionId: 'prayer.q.finished', answer: 'solid' });
    const second = r.send({ type: 'answer', questionId: 'prayer.q.finished', answer: 'hollow' });
    expect(second).toEqual([]);
    expect(r.state().phase).toMatchObject({ at: 'question', questionId: 'prayer.q.sure', doubt: { answers: ['solid'] } });
  });

  it('ignores an answer once the verdict is up', () => {
    const r = rig();
    prayerDone(r);
    const before = r.state();
    expect(r.send({ type: 'answer', questionId: 'prayer.q.sure', answer: 'solid' })).toEqual([]);
    expect(r.state()).toBe(before);
  });
});
