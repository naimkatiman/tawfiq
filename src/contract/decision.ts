/**
 * The input and output of `decide` (spec section 6):
 *
 *   decide(o: Observation, a: readonly Answer[], r: Ruleset, opts: DecideOptions): Decision
 *
 * The function's own type is `Decide` in `seams.ts`, and `Ruleset` is in `ruleset.ts`.
 *
 * The spec writes a verdict as one shape with an optional `reason` and an optional
 * `blockedEntryId`. Here it is a union of three, each assignable to that shape, so the two
 * fields can only ride where they mean something: a result names neither, `food.cannot`
 * always says why, and the other two cannot entries can only be `pending`.
 */
import { isCannotEntry, type CannotEntryId, type EntryId, type QuestionId, type Reason, type ResultEntryId } from './ids';
import { memberOf } from './member';

/** The ring and the disc. Hollow is not there, not yet, or only in the mind. Solid is something real in hand. */
export const ANSWERS = ['hollow', 'solid'] as const;
export type Answer = (typeof ANSWERS)[number];

export const isAnswer = memberOf(ANSWERS);

export interface QuestionDecision {
  readonly type: 'question';
  readonly questionId: QuestionId;
}

interface VerdictOf<Id extends EntryId> {
  readonly type: 'verdict';
  readonly entryId: Id;
  /** True only with `review: true`, for an entry the block rule would have withheld (L5). */
  readonly preview: boolean;
}

/**
 * A verdict that gives a result: a ruling, or the phone's estimate. Nothing was withheld, so
 * it has no reason and stands in for no blocked entry. Both fields stay readable, always
 * undefined, so code that holds any verdict can read them without narrowing first.
 */
export interface ResultDecision extends VerdictOf<ResultEntryId> {
  readonly blockedEntryId?: undefined;
  readonly reason?: undefined;
}

interface Withholding {
  /** The entry the row asked for, when the block rule replaced it with the cannot entry (L5). */
  readonly blockedEntryId?: ResultEntryId;
}

/**
 * `food.cannot` has no rest line of its own: its reason picks the rest line of S06, so the
 * reason is never missing. Rows F1 and F2 give `norecord`, `incomplete` or `nolookup`. A
 * question that may not be asked (L20) and a blocked entry (L5) give `pending`.
 */
export interface FoodCannotDecision extends VerdictOf<'food.cannot'>, Withholding {
  readonly reason: Reason;
}

/**
 * `prayer.cannot` and `qibla.cannot` have their own rest line. Rows P2, P5 and Q4 return them
 * as the answer itself, with no reason. They carry `pending` only when they stand in for a
 * question that may not be asked or an entry that is blocked. A record reason belongs to food.
 */
export interface WindowCannotDecision extends VerdictOf<Exclude<CannotEntryId, 'food.cannot'>>, Withholding {
  readonly reason?: Extract<Reason, 'pending'>;
}

export type CannotDecision = FoodCannotDecision | WindowCannotDecision;
export type VerdictDecision = ResultDecision | CannotDecision;

export type Decision = QuestionDecision | VerdictDecision;

/** Narrows the whole verdict, which a test on `entryId` alone does not do for a caller holding an `EntryId`. */
export function isCannotDecision(decision: VerdictDecision): decision is CannotDecision {
  return isCannotEntry(decision.entryId);
}

export interface DecideOptions {
  /** Reviewer mode (D3). Nothing is blocked and blocked entries come back as previews. */
  readonly review: boolean;
}

/** The longest row of section 6 takes two answers. `decide` ignores any answer after the row that gave a verdict. */
export const LONGEST_ROW_ANSWERS = 2;

/** The laws enumerate "every answer sequence up to length 3" (section 1). */
export const ENUMERATED_ANSWERS = 3;

/**
 * Every answer sequence of length 0 to `maxLength`, shortest first. One definition of
 * "every sequence" for the laws, the decide rows and the machine tests.
 */
export function answerSequences(maxLength: number): readonly (readonly Answer[])[] {
  if (!Number.isInteger(maxLength) || maxLength < 0) {
    throw new RangeError(`Sequence length must be a whole number of 0 or more, received ${maxLength}`);
  }
  let longest: readonly (readonly Answer[])[] = [[]];
  let all: readonly (readonly Answer[])[] = longest;
  for (let length = 1; length <= maxLength; length += 1) {
    longest = longest.flatMap((sequence) => ANSWERS.map((answer): readonly Answer[] => [...sequence, answer]));
    all = [...all, ...longest];
  }
  return all;
}
