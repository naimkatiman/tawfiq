/**
 * Doubt keys (spec section 8). A food key holds only the classified fact and the ruleset
 * version, so an edit to an unrelated record field does not reopen an answer. A window key
 * names the check and nothing else: not the prayer, not the person, not a place.
 */
import {
  GTIN14_LENGTH,
  WINDOW_CHECKS,
  WINDOW_KEY,
  type FoodFact,
  type FoodKey,
  type WindowCheck,
  type WindowKey,
} from '../contract';
import { hash16 } from './hash';

const KEY_SEPARATOR = ':';
const FOOD_KEY_PREFIX = 'food:';
const GTIN14_PATTERN = new RegExp(`^[0-9]{${GTIN14_LENGTH}}$`);

/** The third field of the key: the ingredient for the two kinds that name one, the reason for a missing record. */
function itemOf(fact: FoodFact): string {
  switch (fact.kind) {
    case 'prohibited_listed':
    case 'unstated_source':
      return fact.item;
    case 'no_record':
      return fact.reason;
    case 'mark_recorded':
    case 'nothing_flagged':
      return '';
  }
}

export function foodKey(gtin14: string, fact: FoodFact, version: string): FoodKey {
  if (!GTIN14_PATTERN.test(gtin14)) {
    throw new RangeError(`A food key needs the ${GTIN14_LENGTH} digit form of the barcode, received "${gtin14}"`);
  }
  if (version.length === 0) {
    throw new RangeError('A food key needs the ruleset version');
  }
  return `${FOOD_KEY_PREFIX}${hash16([gtin14, fact.kind, itemOf(fact), version].join(KEY_SEPARATOR))}`;
}

export function windowKey(check: WindowCheck): WindowKey {
  if (!WINDOW_CHECKS.includes(check)) {
    throw new RangeError(`Only ${WINDOW_CHECKS.join(' and ')} have a time window, received "${String(check)}"`);
  }
  return WINDOW_KEY[check];
}
