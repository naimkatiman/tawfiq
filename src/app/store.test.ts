/**
 * The store: `dispatch` carries every effect out before it returns (L24), applies guard
 * writes to the live guard store, and measures how long a phase has lasted for the idle timer.
 */
import { describe, expect, it } from 'vitest';
import { EFFECT_CLASS, initialState, isGestureEffect, isStoreEffect, type AppEvent } from '../contract';
import { ALL_EFFECTS } from '../contract/samples';
import { emptyStore, type GuardStore } from '../guard/types';
import { RULESET } from '../ruleset/ruleset';
import { applyEffects, applyStoreEffect, handoverDue } from './guardEffects';
import { createStore, localWallTime } from './store';
import { T0, rig, typesOf, utcWall } from './testkit';

describe('L24: effects run inside the call that sent the event', () => {
  it('has run every gesture effect of a tap before dispatch returns, and before any listener hears of the new state', () => {
    const log: string[] = [];
    let returned = false;
    const store = createStore({
      initial: initialState('en'),
      guard: emptyStore(),
      ruleset: RULESET,
      filmed: false,
      clock: () => T0,
      wallTime: utcWall,
      run: (effect) => {
        // A fake of the kind spec 9.3 asks for: it notes whether the tap's call was still on the stack.
        log.push(`${returned ? 'late' : 'in-tap'}:${effect.type}`);
      },
      save: () => ({ available: true }),
    });
    store.subscribe(() => log.push('listener'));

    const taps: readonly AppEvent[] = [{ type: 'openCheck', check: 'qibla' }, { type: 'consent' }];
    for (const tap of taps) {
      returned = false;
      store.dispatch(tap);
      returned = true;
    }
    expect(log).toContain('in-tap:startSensors');
    expect(log.filter((entry) => entry.startsWith('late:'))).toEqual([]);
    // The request went out before React was told to draw again.
    expect(log.indexOf('in-tap:startSensors')).toBeLessThan(log.lastIndexOf('listener'));
  });

  it('runs the effects in the order step gave them, the camera request among them', () => {
    const r = rig();
    const effects = r.send({ type: 'openCheck', check: 'food' }, { type: 'consent' });
    expect(typesOf(effects).slice(0, 2)).toEqual(['startCamera', 'saveConsent']);
    expect(effects.filter(isGestureEffect).map((effect) => effect.type)).toEqual(['startCamera']);
  });

  it('finishes one event before it starts the next when a device answers from inside an effect', () => {
    const seen: string[] = [];
    const store = createStore({
      initial: initialState('en'),
      guard: emptyStore(),
      ruleset: RULESET,
      filmed: false,
      clock: () => T0,
      run: (effect) => {
        seen.push(effect.type);
        // A camera that is refused at once answers while the tap's effects are still running.
        if (effect.type === 'startCamera') store.dispatch({ type: 'cameraFailed', name: 'NotAllowedError' });
      },
      save: () => ({ available: true }),
    });
    store.dispatch({ type: 'openCheck', check: 'food' });
    store.dispatch({ type: 'consent' });
    // The consent was saved before the refusal was looked at: the first event ran to its end.
    expect(seen.indexOf('saveConsent')).toBeLessThan(seen.lastIndexOf('stopCamera'));
    expect(store.getState().phase).toEqual({ at: 'denied', opening: { check: 'food' }, fault: 'blocked' });
    expect(store.getGuard().consent).toEqual(['food']);
  });
});

describe('guard writes', () => {
  it('writes the guard store once for a transition that changed it, and not at all for one that did not', () => {
    const saved: GuardStore[] = [];
    const r = rig({ save: (store) => (saved.push(store), { available: true }) });
    r.send({ type: 'openSource', focus: 'top' }, { type: 'closeSource' });
    expect(saved).toEqual([]);
    r.send({ type: 'openCheck', check: 'prayer' });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toBe(r.guard());
    expect(r.guard().repeat.prayer.openings).toEqual([T0]);
  });

  it('applies each write as its guard function does, to a store of the caller’s own', () => {
    const store = emptyStore();
    const writes = ALL_EFFECTS.filter((effect) => EFFECT_CLASS[effect.type] === 'store');
    expect(writes.length).toBeGreaterThan(10);
    const after = applyEffects(store, ALL_EFFECTS);
    expect(store).toEqual(emptyStore());
    expect(Object.keys(after.sealed)).toHaveLength(1);
    expect(after.repeat.prayer.repeats).toHaveLength(1);
    expect(after.repeat.qibla.openings).toHaveLength(1);
    expect(after.scans.scans).toHaveLength(1);
    expect(after.scans.stops).toHaveLength(1);
    expect(Object.keys(after.food)).toHaveLength(1);
    expect(after.maxims).toEqual(['food.real-doubt']);
    expect(after.handover).toHaveProperty('food');
    expect(after.consent).toEqual(['food']);
    expect(after.lang).toBe('ms');
    expect(after.sound).toBe(true);
    expect(Object.keys(after.pending)).toHaveLength(1);
    // One write at a time gives the same store as the list.
    const oneByOne = writes.reduce((next, effect) => (isStoreEffect(effect) ? applyStoreEffect(next, effect) : next), store);
    expect(oneByOne).toEqual(after);
  });

  it('asks the handover of one check only', () => {
    const openings = [T0, T0 + 1, T0 + 2];
    const store: GuardStore = { ...emptyStore(), repeat: { ...emptyStore().repeat, prayer: { openings, repeats: [] } } };
    expect(handoverDue(store, 'prayer', T0 + 3)).toBe(true);
    expect(handoverDue(store, 'food', T0 + 3)).toBe(false);
    expect(handoverDue(store, 'qibla', T0 + 3)).toBe(false);
    // The copy the question was asked on is not the store.
    expect(store.handover).toEqual({});
  });

  it('answers for the check in hand when another check, asked about first by the guard, is due as well', () => {
    const repeats = [T0, T0 + 1, T0 + 2];
    const food = { openings: [], repeats };
    const prayer = { openings: [], repeats };
    const both: GuardStore = { ...emptyStore(), repeat: { ...emptyStore().repeat, food, prayer } };
    // Food comes first in the guard's own order, so asking it alone would never name prayer.
    expect(handoverDue(both, 'food', T0 + 3)).toBe(true);
    expect(handoverDue(both, 'prayer', T0 + 3)).toBe(true);
    expect(handoverDue(both, 'qibla', T0 + 3)).toBe(false);
  });
});

describe('the idle clock', () => {
  it('measures a phase from the moment it was entered, and starts again on the next phase', () => {
    const r = rig();
    r.send({ type: 'openCheck', check: 'prayer' }, { type: 'answer', questionId: 'prayer.q.finished', answer: 'hollow' });
    r.wait(7_000);
    r.send({ type: 'idleTick' });
    expect(r.state().phase).toMatchObject({ at: 'verdict', dimmed: false });
    r.wait(1_000);
    r.send({ type: 'idleTick' });
    expect(r.state().phase).toMatchObject({ at: 'verdict', dimmed: true });
    // The source view is another phase: coming back from it, the 30 s start again.
    r.send({ type: 'openSource', focus: 'top' });
    r.wait(25_000);
    r.send({ type: 'closeSource' });
    r.wait(25_000);
    r.send({ type: 'idleTick' });
    expect(r.state().phase).toMatchObject({ at: 'verdict', dimmed: true });
    r.wait(5_000);
    r.send({ type: 'idleTick' });
    expect(r.state().phase).toEqual({ at: 'home' });
  });

  it('tells a listener only of an event that changed the state, and stops when asked', () => {
    const r = rig();
    let heard = 0;
    const stop = r.store.subscribe(() => {
      heard += 1;
    });
    r.send({ type: 'idleTick' }, { type: 'back' });
    expect(heard).toBe(0);
    r.send({ type: 'setLang', lang: 'ms' });
    expect(heard).toBe(1);
    stop();
    r.send({ type: 'setLang', lang: 'en' });
    expect(heard).toBe(1);
  });

  it('reads the clock time of an instant off the phone', () => {
    const noon = new Date(2026, 10, 30, 16, 41, 30).getTime();
    expect(localWallTime(noon)).toEqual({ hour: 16, minute: 41 });
  });
});
