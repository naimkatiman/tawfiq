import { isCounted, textsOf, ITEM_SLOT, type ScreenId, type ScreenModel } from '../contract';

/**
 * The word budget of each screen state, the "of N" printed under it in spec section 5 (L17).
 * The counts include the draft line. S07 takes 32, the figure for the day `food.real-doubt`
 * is signed; today's sealed screens stay at 24 or fewer.
 *
 * Where the door has taken a line over from the words (the owner's ask of 17 Dec 2026: the 3D
 * object instead of text to read), the ceiling is the count that is left and no longer the
 * figure section 5 prints, so the words cannot come back unnoticed:
 *
 *   S23  from 3  the leaves closing as bytes arrive say "Getting ready"
 *   S24  from 4  the door held on what it read says "Looking it up"
 */
export const BUDGET: Readonly<Record<ScreenId, number>> = {
  S01: 6,
  S02: 12,
  S03: 24,
  S04: 30,
  S05: 30,
  S06: 30,
  S07: 32,
  S08: 90,
  S09: 6,
  S10: 12,
  S11: 4,
  S12: 24,
  S13: 30,
  S14: 12,
  S15: 30,
  S16: 52,
  S17: 13,
  S18: 12,
  S19: 24,
  S20: 30,
  S21: 30,
  S22: 30,
  S23: 0,
  S24: 0,
  S25: 6,
  S26: 12,
};

const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Whitespace tokens that hold a letter or a digit (section 5). A bare "·" or "-" between
 * words is punctuation, not a word. The record slot is blanked first, so a ruleset string
 * counts the same with or without the record data in it.
 */
export function countWordsIn(text: string): number {
  return text
    .replaceAll(ITEM_SLOT, ' ')
    .split(/\s+/)
    .filter((token) => HAS_LETTER_OR_DIGIT.test(token)).length;
}

/**
 * The words a person reads on one screen. The wordmark, the language toggle, record data
 * and what a screen reader says without it being drawn are left out (section 5), and
 * `isCounted` in the contract is the one place that says which roles those are.
 */
export function countWords(model: ScreenModel): number {
  return textsOf(model)
    .filter((entry) => isCounted(entry.role))
    .reduce((sum, entry) => sum + countWordsIn(entry.text), 0);
}

/** Whether a model fits the budget of its own screen. */
export function withinBudget(model: ScreenModel): boolean {
  return countWords(model) <= BUDGET[model.screen];
}
