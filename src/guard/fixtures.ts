/**
 * Test helpers for the guard. Nothing in the app imports this file. Instants are built from
 * local calendar fields, so a test means the same thing in every time zone.
 */
import type { Answer, FoodFact, KeyedFoodDoubt, PrayerDoubt, QiblaDoubt, SealRecord } from '../contract';
import { UNFILMED_PRAYER } from '../contract';
import { foodKey } from './key';

export const VERSION = '2026.11.30-draft2';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** 30 November 2026, 09:00 local. Early enough that 14 hours later is still the same local day. */
export const MORNING = new Date(2026, 10, 30, 9, 0).getTime();

export const at = (day: number, hour: number, minute = 0): number => new Date(2026, 10, day, hour, minute).getTime();

/** A distinct valid 14 digit form per `n`. */
export const gtinOf = (n: number): string => String(n).padStart(14, '0');

export const LISTED: FoodFact = { check: 'food', kind: 'prohibited_listed', item: 'lard (pork fat)' };
export const CLEAN: FoodFact = { check: 'food', kind: 'nothing_flagged' };

export function foodDoubt(n: number, fact: FoodFact = LISTED, version = VERSION, answers: readonly Answer[] = []): KeyedFoodDoubt {
  const gtin14 = gtinOf(n);
  return { check: 'food', gtin14, via: 'scan', name: `Product ${n}`, observation: fact, key: foodKey(gtin14, fact, version), answers };
}

export const foodSeal = (doubt: KeyedFoodDoubt): SealRecord => ({
  doubt: { ...doubt, answers: ['solid'] },
  decision: { type: 'verdict', entryId: 'food.listed-prohibited', preview: false },
});

export const PRAYER: PrayerDoubt = { check: 'prayer', observation: UNFILMED_PRAYER, answers: ['solid', 'hollow'] };
export const prayerSeal: SealRecord = {
  doubt: PRAYER,
  decision: { type: 'verdict', entryId: 'prayer.doubt-after-salam', preview: false },
};
/** A filmed session starts the prayer window with no verdict. */
export const filmedPrayerSeal: SealRecord = { doubt: { ...PRAYER, answers: [] }, decision: null };

export const QIBLA: QiblaDoubt = {
  check: 'qibla',
  observation: { check: 'qibla', kind: 'aligned' },
  accuracy: 'declared',
  answers: [],
};
export const qiblaSeal: SealRecord = {
  doubt: QIBLA,
  decision: { type: 'verdict', entryId: 'qibla.estimate', preview: false },
};

/** Freezes a value and everything under it, so a guard that mutates its input throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}
