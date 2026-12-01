/**
 * The food check (spec sections 5, 6.1 and 9.3): the look through the door, the typed number,
 * the lookup, and the first thing done with a barcode's digits, which is to ask the guards
 * whether this pack already has its answer.
 */
import {
  CAMERA_FAULT,
  GTIN14_LENGTH,
  type AppEvent,
  type AppState,
  type DigitsVia,
  type Effect,
  type EventOf,
  type FoodDoubt,
  type FoodFact,
  type PhaseOf,
  type Transition,
} from '../contract';
import { toGtin14 } from '../food/barcode';
import { cachedFact, lookupDigits } from '../guard/index';
import { foodKey } from '../guard/key';
import { checkSeal } from '../guard/seal';
import { entryOf } from '../guard/types';
import { decide } from '../ruleset/decide';
import { STOP_CAMERA, go, goHome, stay, type StepCtx } from './ctx';
import { resolve, showSealed } from './settle';
import { LOOKUP_STALL_MS, NOTE_MS } from './timing';

const GTIN14 = new RegExp(`^[0-9]{${GTIN14_LENGTH}}$`);

const FAILED_LOOKUP = { check: 'food', kind: 'lookup_failed' } as const;

/**
 * The guards' answer to a barcode, asked on the first valid read and before any leaf moves
 * (S02, L13). A pack whose doubt is sealed and whose fact has not changed goes straight to
 * the sealed screen. A pack whose question was left open goes back to that question. Null
 * means the guards know nothing that stands in the way of a lookup.
 */
function meetDigits(state: AppState, gtin14: string, via: DigitsVia, ctx: StepCtx): Transition | null {
  if (!GTIN14.test(gtin14)) return stay(state);
  const { store, now, ruleset } = ctx;
  const hit = lookupDigits(store, gtin14);
  const cached = cachedFact(store, gtin14);

  if (hit.sealedKey !== undefined) {
    const seal = checkSeal(store, hit.sealedKey, now);
    if (seal !== null && seal.record.doubt.check === 'food' && seal.record.decision !== null) {
      // The fact as the cache holds it now, or as the seal holds it when the cache has let it go.
      // A key made from it under today's ruleset version is the sealed key only if neither has changed.
      const fact = cached?.fact ?? seal.record.doubt.observation;
      if (foodKey(gtin14, fact, ruleset.version) === hit.sealedKey) {
        const record = { doubt: { ...seal.record.doubt, via }, decision: seal.record.decision };
        // The opening of a sealed doubt is a repeat (section 8).
        return showSealed(state, { at: seal.at, record }, ctx, [{ type: 'recordRepeat', check: 'food', at: now }]);
      }
    }
  }

  const held = hit.pendingQuestion;
  if (held !== undefined && cached !== undefined && foodKey(gtin14, cached.fact, ruleset.version) === held.doubt.key) {
    const next = decide(held.doubt.observation, held.doubt.answers, ruleset, { review: state.review });
    if (next.type === 'question' && next.questionId === held.questionId) {
      // The same question, with no leaf motion: `resumed` is what makes the door dissolve.
      return go(state, { at: 'question', doubt: { ...held.doubt, via }, questionId: held.questionId, resumed: true }, [STOP_CAMERA]);
    }
  }
  return null;
}

export function atFoodLook(state: AppState, phase: PhaseOf<'foodLook'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'barcodeRead':
      return meetDigits(state, event.gtin14, 'scan', ctx) ?? (phase.read === 'none' ? go(state, { ...phase, read: 'first' }) : stay(state));
    case 'barcodeLocked':
      return (
        meetDigits(state, event.gtin14, 'scan', ctx) ??
        go(state, { at: 'foodLookup', gtin14: event.gtin14, via: 'scan' }, [
          { type: 'vibrate', cue: 'lock' },
          // The camera stops on the frame it locked on, which stays behind the door as a still.
          STOP_CAMERA,
          { type: 'lookup', gtin14: event.gtin14 },
        ])
      );
    case 'barcodeLost':
      return phase.read === 'first' ? go(state, { ...phase, read: 'none' }) : stay(state);
    case 'typeNumber':
      return go(state, { at: 'foodType', invalid: false }, [{ type: 'focusInput' }, STOP_CAMERA]);
    case 'cameraFailed':
      // The track ended under the person: the same screen a camera that would not start gets.
      return go(state, { at: 'denied', opening: { check: 'food' }, fault: CAMERA_FAULT[event.name] }, [STOP_CAMERA]);
    case 'idleTick':
      return phase.fresh && ctx.phaseMs >= NOTE_MS ? go(state, { ...phase, fresh: false }) : stay(state);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

export function atFoodType(state: AppState, phase: PhaseOf<'foodType'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'submitDigits': {
      const gtin14 = toGtin14(event.digits.trim());
      // A failed check digit shows the second line and keeps the field.
      if (gtin14 === null) return phase.invalid ? stay(state) : go(state, { ...phase, invalid: true });
      return meetDigits(state, gtin14, 'typed', ctx) ?? go(state, { at: 'foodLookup', gtin14, via: 'typed' }, [{ type: 'lookup', gtin14 }]);
    }
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}

/** The fact goes to the cache when it is new or has changed. An unchanged one keeps the day it was first seen. */
function factToCache(gtin14: string, fact: FoodFact, name: string | null, ctx: StepCtx): readonly Effect[] {
  const held = entryOf(ctx.store.food, gtin14)?.cached;
  const same = held !== undefined && held.name === name && JSON.stringify(held.fact) === JSON.stringify(fact);
  return same ? [] : [{ type: 'cacheFact', gtin14, fact, name, at: ctx.now }];
}

function lookedUp(state: AppState, phase: PhaseOf<'foodLookup'>, event: EventOf<'lookupDone'>, ctx: StepCtx): Transition {
  const { observation } = event;
  const base = { check: 'food', gtin14: phase.gtin14, via: phase.via, name: event.name, answers: [] } as const;
  if (observation.kind === 'lookup_failed') {
    // Row F2. No key: nothing here is cached, sealed or counted, so a timeout never becomes "Already answered."
    const failed: FoodDoubt = { ...base, name: null, observation, key: null };
    return resolve(state, failed, ctx);
  }
  const key = foodKey(phase.gtin14, observation, ctx.ruleset.version);
  const doubt: FoodDoubt = { ...base, observation, key };
  const counted: readonly Effect[] = [...factToCache(phase.gtin14, observation, event.name, ctx), { type: 'recordScan', key, at: ctx.now }];
  // The first read found no seal through the digits index. The key itself may still hold one.
  const seal = checkSeal(ctx.store, key, ctx.now);
  if (seal !== null && seal.record.doubt.check === 'food' && seal.record.decision !== null) {
    const record = { doubt: { ...seal.record.doubt, via: phase.via }, decision: seal.record.decision };
    return showSealed(state, { at: seal.at, record }, ctx, [...counted, { type: 'recordRepeat', check: 'food', at: ctx.now }]);
  }
  return resolve(state, doubt, ctx, counted);
}

export function atFoodLookup(state: AppState, phase: PhaseOf<'foodLookup'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'lookupDone':
      // An answer for other digits belongs to a lookup that was left behind.
      return event.gtin14 === phase.gtin14 ? lookedUp(state, phase, event, ctx) : stay(state);
    case 'idleTick':
      if (ctx.phaseMs < LOOKUP_STALL_MS) return stay(state);
      return lookedUp(state, phase, { type: 'lookupDone', gtin14: phase.gtin14, observation: FAILED_LOOKUP, name: null }, ctx);
    case 'back':
    case 'leave':
      return goHome(state);
    default:
      return stay(state);
  }
}
