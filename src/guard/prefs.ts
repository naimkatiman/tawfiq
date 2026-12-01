/**
 * The small remembered choices: which maxims were shown, which checks have consent, the
 * language and the sound switch. Each is one effect of the contract.
 */
import type { Check, EntryId, Lang } from '../contract';
import type { GuardStore } from './types';

/** "Once per maxim": a short form appears on the first verdict under that maxim and on S07 (section 8). */
export function markMaxim(store: GuardStore, entryId: EntryId): GuardStore {
  return store.maxims.includes(entryId) ? store : { ...store, maxims: [...store.maxims, entryId] };
}

export const maximShown = (store: GuardStore, entryId: EntryId): boolean => store.maxims.includes(entryId);

export function saveConsent(store: GuardStore, check: Check): GuardStore {
  return store.consent.includes(check) ? store : { ...store, consent: [...store.consent, check] };
}

export const hasConsent = (store: GuardStore, check: Check): boolean => store.consent.includes(check);

export const saveLang = (store: GuardStore, lang: Lang): GuardStore => ({ ...store, lang });

export const saveSound = (store: GuardStore, on: boolean): GuardStore => ({ ...store, sound: on });
