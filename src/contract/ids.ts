/**
 * The ids the ruleset file and every other leaf agree on (spec sections 6 and 7).
 *
 * The lists are closed on purpose. v1 ships 10 entries, 2 notices and 6 questions, and a
 * leaf that maps an id to a screen, a pose or a budget needs that mapping to be total.
 * Adding an entry therefore starts here, and the compiler then points at every table that
 * has to learn about it.
 */
import { memberOf } from './member';

export const CHECKS = ['food', 'prayer', 'qibla'] as const;
export type Check = (typeof CHECKS)[number];

/** The four engraved ceramic roundels on the plinth of the Home door. */
export const PLINTH_DOORS = ['food', 'prayer', 'qibla', 'daily'] as const;
export type PlinthDoor = (typeof PLINTH_DOORS)[number];

/** Sections of the daily Muslim companion hub opened from the fourth plinth roundel. */
export const COMPANION_TABS = ['times', 'purity', 'prayer', 'adhkar', 'fasting', 'zakat'] as const;
export type CompanionTab = (typeof COMPANION_TABS)[number];

/** Door stance shown above the companion slab when a verified daily ruling is active. */
export const COMPANION_OUTCOMES = ['proceed', 'stop', 'ask'] as const;
export type CompanionOutcome = (typeof COMPANION_OUTCOMES)[number];

/** `redo` is reserved: no v1 entry may use it and `decide` never returns one (L7). */
export const VERDICT_KINDS = ['proceed', 'stop', 'ask', 'redo'] as const;
export type VerdictKind = (typeof VERDICT_KINDS)[number];

/** Why a cannot entry was returned. Each has one fixed line in `ruleset.reasons` (S06). */
export const REASONS = ['norecord', 'nolookup', 'incomplete', 'pending'] as const;
export type Reason = (typeof REASONS)[number];

/** E1 to E10 of section 7.2, in that order. */
export const ENTRY_IDS = [
  'food.listed-prohibited',
  'food.real-doubt',
  'food.logo-seen',
  'food.only-a-thought',
  'food.cannot',
  'prayer.doubt-after-salam',
  'prayer.cannot',
  'qibla.estimate',
  'qibla.best-estimate',
  'qibla.cannot',
] as const;
export type EntryId = (typeof ENTRY_IDS)[number];

/** N1 and N2. They are full entries for L5, L10 and L11, but `decide` never returns one. */
export const NOTICE_IDS = ['notice.sealed', 'notice.handover'] as const;
export type NoticeId = (typeof NOTICE_IDS)[number];

/** Any id an entry of the ruleset file may carry. */
export type RulesetEntryId = EntryId | NoticeId;

/** Section 7.3, in table order. */
export const QUESTION_IDS = [
  'food.q.listed',
  'food.q.logo',
  'food.q.doubt',
  'prayer.q.finished',
  'prayer.q.sure',
  'qibla.q.tried',
] as const;
export type QuestionId = (typeof QUESTION_IDS)[number];

type CheckOf<Id extends string> = Id extends `${infer C extends Check}.${string}` ? C : never;

export type EntryIdOf<C extends Check> = Extract<EntryId, `${C}.${string}`>;
export type QuestionIdOf<C extends Check> = Extract<QuestionId, `${C}.${string}`>;

/**
 * The check each entry answers. The mapped type ties every value to its id's own prefix, so
 * an entry cannot be filed under a check its name does not start with.
 */
export const ENTRY_CHECK: { readonly [Id in EntryId]: CheckOf<Id> } = {
  'food.listed-prohibited': 'food',
  'food.real-doubt': 'food',
  'food.logo-seen': 'food',
  'food.only-a-thought': 'food',
  'food.cannot': 'food',
  'prayer.doubt-after-salam': 'prayer',
  'prayer.cannot': 'prayer',
  'qibla.estimate': 'qibla',
  'qibla.best-estimate': 'qibla',
  'qibla.cannot': 'qibla',
};

export const QUESTION_CHECK: { readonly [Id in QuestionId]: CheckOf<Id> } = {
  'food.q.listed': 'food',
  'food.q.logo': 'food',
  'food.q.doubt': 'food',
  'prayer.q.finished': 'prayer',
  'prayer.q.sure': 'prayer',
  'qibla.q.tried': 'qibla',
};

/** The one entry per check that says the app does not answer (L6). */
export type CannotEntryId = Extract<EntryId, `${Check}.cannot`>;

/**
 * An entry that gives a result: a ruling, or the phone's own estimate. Only these can be
 * withheld by the block rule, and only these can stand behind a preview (L5, L6).
 */
export type ResultEntryId = Exclude<EntryId, CannotEntryId>;

/** Each check with its own cannot entry: the type of `ruleset.cannot`. */
export type CannotTable = { readonly [C in Check]: Extract<EntryId, `${C}.cannot`> };

/**
 * Mirrors `ruleset.cannot`. It lives here as well because a leaf with no ruleset in hand
 * (the guard, the shot fixtures) still has to recognise a cannot entry: only those carry a
 * `reason`, and a `nolookup` one is never sealed.
 */
export const CANNOT_ENTRY: CannotTable = {
  food: 'food.cannot',
  prayer: 'prayer.cannot',
  qibla: 'qibla.cannot',
};

export const isCheck = memberOf(CHECKS);
export const isPlinthDoor = memberOf(PLINTH_DOORS);
export const isCompanionTab = memberOf(COMPANION_TABS);
export const isVerdictKind = memberOf(VERDICT_KINDS);
export const isReason = memberOf(REASONS);
export const isEntryId = memberOf(ENTRY_IDS);
export const isNoticeId = memberOf(NOTICE_IDS);
export const isQuestionId = memberOf(QUESTION_IDS);

export function isCannotEntry(id: EntryId): id is CannotEntryId {
  return CANNOT_ENTRY[ENTRY_CHECK[id]] === id;
}
