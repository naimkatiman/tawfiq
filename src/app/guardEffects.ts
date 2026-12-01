/**
 * The guard writes, as functions of the store (spec section 9.3 and `src/contract/effect.ts`).
 *
 * Each `store` effect names one pure function of `src/guard` and carries its arguments, clock
 * included. The app applies them to the live store. `step` applies the same ones to a copy
 * when it has to know what the guards will say once a write it is about to ask for has landed:
 * whether the pack being scanned is the one past the quiet cap, whether this opening is the
 * one that makes a handover due.
 */
import { CHECKS, isStoreEffect, type Check, type Effect, type StoreEffect } from '../contract';
import { cacheFact, holdQuestion } from '../guard/index';
import { markHandover, recordOpening, recordRepeat, recordScan, recordStop, shouldHandover } from '../guard/pattern';
import { markMaxim, saveConsent, saveLang, saveSound } from '../guard/prefs';
import { seal } from '../guard/seal';
import type { GuardStore } from '../guard/types';

export function applyStoreEffect(store: GuardStore, effect: StoreEffect): GuardStore {
  switch (effect.type) {
    case 'seal':
      // The two halves of the union are rebuilt apart: only a prayer doubt may be sealed with no verdict.
      return effect.decision === null
        ? seal(store, { doubt: effect.doubt, decision: null }, effect.at)
        : seal(store, { doubt: effect.doubt, decision: effect.decision }, effect.at);
    case 'recordRepeat':
      return recordRepeat(store, effect.check, effect.at);
    case 'recordScan':
      return recordScan(store, effect.key, effect.at);
    case 'recordStop':
      return recordStop(store, effect.key, effect.at);
    case 'recordOpening':
      return recordOpening(store, effect.check, effect.at);
    case 'holdQuestion':
      return holdQuestion(store, { doubt: effect.doubt, questionId: effect.questionId }, effect.at);
    case 'cacheFact':
      return cacheFact(store, { gtin14: effect.gtin14, fact: effect.fact, name: effect.name }, effect.at);
    case 'markMaxim':
      return markMaxim(store, effect.entryId);
    case 'markHandover':
      return markHandover(store, effect.check, effect.at);
    case 'saveConsent':
      return saveConsent(store, effect.check);
    case 'saveLang':
      return saveLang(store, effect.lang);
    case 'saveSound':
      return saveSound(store, effect.on);
  }
}

/** The store after every guard write in the list, in order. Effects of other classes are passed over. */
export function applyEffects(store: GuardStore, effects: readonly Effect[]): GuardStore {
  return effects.reduce((next, effect) => (isStoreEffect(effect) ? applyStoreEffect(next, effect) : next), store);
}

/**
 * Whether the handover notice of this one check is due. The guard answers for whichever check
 * comes first, and a notice is shown on the check the person is in, so the other checks are
 * taken out of the question on a copy before it is asked.
 */
export function handoverDue(store: GuardStore, check: Check, now: number): boolean {
  const others = CHECKS.filter((other) => other !== check);
  const onlyThis = others.reduce((next, other) => markHandover(next, other, now), store);
  return shouldHandover(onlyThis, now) === check;
}
