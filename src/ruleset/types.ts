/**
 * The schema of spec section 7.1.
 *
 * It is declared in `src/contract/ruleset.ts`, because the screen models and the machine read
 * a `Ruleset` too and every id in it is one of the closed ids of the contract. This file adds
 * nothing of its own: it re-exports the schema under the path the spec names, so the files of
 * this folder import their types from one place.
 */
export type { Check, EntryId, NoticeId, QuestionId, Reason, ResultEntryId, RulesetEntryId, VerdictKind } from '../contract/ids';
export type { Lang } from '../contract/lang';
export type {
  Authored,
  Basis,
  CheckEntry,
  Dependency,
  Entry,
  Evidence,
  L10n,
  Maxim,
  MaximBasis,
  Notice,
  Question,
  QuoteLang,
  Review,
  Route,
  Ruleset,
  School,
  SourceLabel,
} from '../contract/ruleset';
