/**
 * What the guard store holds, and the guards for reading it back.
 *
 * Three records cross the boundary between the machine and the guard store, each written by
 * one effect and read back to rebuild a screen: a seal (the sealed phase), a pending question
 * (the question a rescan returns to) and a cached fact (the lookup a second scan skips). The
 * store adds its own clock value to each. Their shape is fixed here so the effect that writes
 * a record and the phase that shows it again cannot drift apart.
 *
 * A value read from `localStorage` has left the type system. It may come from an older build
 * or not from this app at all, so each record has a guard, and a value that fails is dropped,
 * not repaired. A guard accepts exactly its type, with four rules on top that the types
 * cannot say: the digits are the 14 digit form, a withheld entry belongs to the check of the
 * cannot entry that stands in for it, a sealed verdict belongs to the check of its doubt, and
 * a pending question is a food question.
 */
import { isAnswer, type VerdictDecision } from './decision';
import { isCompassAccuracy } from './device';
import { DIGITS_VIAS, GTIN14_LENGTH, isFoodKey, type KeyedFoodDoubt, type PrayerDoubt, type SealableDoubt } from './doubt';
import { ENTRY_CHECK, QUESTION_CHECK, isCannotEntry, isEntryId, isQuestionId, isReason, type QuestionId } from './ids';
import { memberOf } from './member';
import {
  INTENDED_COUNTS,
  NO_RECORD_REASONS,
  QIBLA_KINDS,
  WITNESSES,
  type FoodFact,
  type FoodObservation,
  type PrayerObservation,
  type QiblaObservation,
} from './observation';

/**
 * What a seal holds: a doubt and the verdict it got. A filmed session (filmed build) starts
 * the prayer window without a verdict, so a prayer doubt is the only one that can be sealed
 * with none. A food or a qibla seal always has the verdict S07 needs for its chip and pose.
 */
export type SealRecord =
  | { readonly doubt: SealableDoubt; readonly decision: VerdictDecision }
  | { readonly doubt: PrayerDoubt; readonly decision: null };

/** A food question that was closed unanswered (S03), with the answers given before it. */
export interface PendingQuestion {
  readonly doubt: KeyedFoodDoubt;
  readonly questionId: QuestionId;
}

/** One entry of the facts cache: what a lookup found for these digits, already classified. */
export interface CachedFact {
  readonly gtin14: string;
  readonly fact: FoodFact;
  /** Product name from the record, null when the record has none. */
  readonly name: string | null;
}

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isNoRecordReason = memberOf(NO_RECORD_REASONS);
const isWitness = memberOf(WITNESSES);
const isQiblaKind = memberOf(QIBLA_KINDS);
const isDigitsVia = memberOf(DIGITS_VIAS);

const isAnswers = (value: unknown): boolean => Array.isArray(value) && value.every(isAnswer);
const isName = (value: unknown): boolean => value === null || typeof value === 'string';
const isGtin14 = (value: unknown): boolean =>
  typeof value === 'string' && value.length === GTIN14_LENGTH && /^\d+$/.test(value);

export function isFoodObservation(value: unknown): value is FoodObservation {
  if (!isFields(value) || value.check !== 'food') return false;
  switch (value.kind) {
    case 'lookup_failed':
    case 'mark_recorded':
    case 'nothing_flagged':
      return true;
    case 'no_record':
      return isNoRecordReason(value.reason);
    case 'prohibited_listed':
    case 'unstated_source':
      return typeof value.item === 'string';
    default:
      return false;
  }
}

/** A failed lookup states nothing, so it is never in the facts cache and never under a seal. */
export function isFoodFact(value: unknown): value is FoodFact {
  return isFoodObservation(value) && value.kind !== 'lookup_failed';
}

export function isPrayerObservation(value: unknown): value is PrayerObservation {
  return (
    isFields(value) &&
    value.check === 'prayer' &&
    typeof value.filmed === 'boolean' &&
    INTENDED_COUNTS.some((count) => count === value.intended) &&
    isWitness(value.witness)
  );
}

export function isQiblaObservation(value: unknown): value is QiblaObservation {
  return isFields(value) && value.check === 'qibla' && isQiblaKind(value.kind);
}

export function isVerdictDecision(value: unknown): value is VerdictDecision {
  if (!isFields(value) || value.type !== 'verdict' || typeof value.preview !== 'boolean') return false;
  const { entryId, reason, blockedEntryId } = value;
  if (!isEntryId(entryId)) return false;
  if (!isCannotEntry(entryId)) return reason === undefined && blockedEntryId === undefined;
  if (blockedEntryId !== undefined) {
    const withheldHere =
      isEntryId(blockedEntryId) && !isCannotEntry(blockedEntryId) && ENTRY_CHECK[blockedEntryId] === ENTRY_CHECK[entryId];
    if (!withheldHere) return false;
  }
  return entryId === 'food.cannot' ? isReason(reason) : reason === undefined || reason === 'pending';
}

export function isKeyedFoodDoubt(value: unknown): value is KeyedFoodDoubt {
  return (
    isFields(value) &&
    value.check === 'food' &&
    isGtin14(value.gtin14) &&
    isDigitsVia(value.via) &&
    isName(value.name) &&
    isAnswers(value.answers) &&
    isFoodFact(value.observation) &&
    isFoodKey(value.key)
  );
}

export function isSealableDoubt(value: unknown): value is SealableDoubt {
  if (!isFields(value)) return false;
  switch (value.check) {
    case 'food':
      return isKeyedFoodDoubt(value);
    case 'prayer':
      return isPrayerObservation(value.observation) && isAnswers(value.answers);
    case 'qibla':
      return isQiblaObservation(value.observation) && isCompassAccuracy(value.accuracy) && isAnswers(value.answers);
    default:
      return false;
  }
}

export function isSealRecord(value: unknown): value is SealRecord {
  if (!isFields(value)) return false;
  const { doubt, decision } = value;
  if (!isSealableDoubt(doubt)) return false;
  if (decision === null) return doubt.check === 'prayer';
  return isVerdictDecision(decision) && ENTRY_CHECK[decision.entryId] === doubt.check;
}

export function isPendingQuestion(value: unknown): value is PendingQuestion {
  if (!isFields(value)) return false;
  const { doubt, questionId } = value;
  return isKeyedFoodDoubt(doubt) && isQuestionId(questionId) && QUESTION_CHECK[questionId] === 'food';
}

export function isCachedFact(value: unknown): value is CachedFact {
  return isFields(value) && isGtin14(value.gtin14) && isFoodFact(value.fact) && isName(value.name);
}
