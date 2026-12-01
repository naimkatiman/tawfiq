/**
 * The ruleset schema of spec section 7.1, field for field.
 *
 * The spec lists it under `src/ruleset/types.ts`. It is typed here because three leaves read a
 * `Ruleset` (the ruleset itself, the screen models and the machine) and every id in it has to
 * be one of the closed ids of `ids.ts`: a table keyed by entry id is only total when the
 * entry's own `id` field has that type. `src/ruleset/types.ts` re-exports these and adds
 * nothing of its own. The data, `decide` and `validateRuleset` stay in the ruleset leaf.
 *
 * Where the spec writes `string` for an id, the closed id type stands here. `review` is a
 * union, so a signed entry cannot lack its reviewer. Everything else is as section 7.1 has it,
 * optional fields included: those are optional in the file a person edits.
 */
import type {
  CannotTable,
  Check,
  EntryId,
  NoticeId,
  QuestionId,
  Reason,
  ResultEntryId,
  RulesetEntryId,
  VerdictKind,
} from './ids';
import type { Lang } from './lang';
import { memberOf } from './member';

/** How a source was read. `UNVERIFIED` means nobody opened the page: it fails the build (L10). */
export const SOURCE_LABELS = ['RAW', 'SUMMARY', 'FILE', 'UNVERIFIED'] as const;
export type SourceLabel = (typeof SOURCE_LABELS)[number];

/** `app`: the app describing itself or its instrument, not a ruling. Such an entry never fires (L21). */
export const BASES = ['published-ruling', 'inference', 'app'] as const;
export type Basis = (typeof BASES)[number];

export const SCHOOLS = ['shafii', 'hanafi', 'maliki', 'hanbali'] as const;
export type School = (typeof SCHOOLS)[number];

/** `inference`: the pairing of maxim and entry is this project's own, so the line is never shown (L5). */
export const MAXIM_BASES = ['source-states-it', 'inference'] as const;
export type MaximBasis = (typeof MAXIM_BASES)[number];

/** What an entry's standing rests on besides its sources. `UNVERIFIED` here blocks a user-reaching entry (L5). */
export const DEPENDENCIES = ['PROPOSAL', 'UNVERIFIED'] as const;
export type Dependency = (typeof DEPENDENCIES)[number];

export const QUOTE_LANGS = ['ar', 'ms', 'en'] as const;
export type QuoteLang = (typeof QUOTE_LANGS)[number];

export const isSourceLabel = memberOf(SOURCE_LABELS);
export const isBasis = memberOf(BASES);

/** One string with its authorship (L11). */
export interface Authored {
  readonly text: string;
  readonly author: string;
  /** Null means draft. No value starts with `ai:`. */
  readonly approvedBy: string | null;
  /** Required for a Quran or hadith line (L22). */
  readonly translationSource?: { readonly url: string; readonly how: SourceLabel };
}

/** Null: that language has no approved-source line yet. */
export type L10n = Readonly<Record<Lang, Authored | null>>;

export interface Evidence {
  /** Goes on the chip. */
  readonly short: string;
  readonly shortMs?: string;
  readonly label: string;
  readonly url: string;
  readonly grade?: string;
  readonly quote?: string;
  readonly quoteLang?: QuoteLang;
  /** What the source is about. */
  readonly scope?: string;
  /** Shown in the source view when set. */
  readonly sourceSchool?: School;
  readonly how: SourceLabel;
  /** The file or run that read it. */
  readonly readIn: string;
  /** ISO date. */
  readonly checked: string;
}

export interface Maxim {
  readonly ar: string | null;
  readonly full: L10n;
  readonly short: L10n;
  /** Index into the entry's `evidence`. */
  readonly evidence: number;
  readonly maximBasis: MaximBasis;
}

export interface Route {
  readonly label: L10n;
  /** Null: a plain sentence, not a link. */
  readonly url: string | null;
  readonly how: SourceLabel;
  /** ISO date. */
  readonly checked: string;
}

export type Review =
  | { readonly status: 'unreviewed'; readonly reviewer: null; readonly date: null }
  | { readonly status: 'signed'; readonly reviewer: string; readonly date: string };

/** An entry (E1 to E10) or a notice (N1, N2). A notice is a full entry so L5, L10 and L11 apply to it. */
export interface Entry {
  readonly id: RulesetEntryId;
  readonly check: Check | 'notice';
  readonly kind: VerdictKind;
  readonly school: Extract<School, 'shafii'> | null;
  readonly key: L10n;
  readonly rest: L10n | null;
  readonly closing: L10n | null;
  readonly maxim: Maxim | null;
  readonly evidence: readonly Evidence[];
  readonly doNotAnswerWhen: readonly L10n[];
  readonly routes: readonly Route[];
  readonly basis: Basis;
  readonly basisNote: string;
  readonly dependsOn: readonly Dependency[];
  readonly review: Review;
}

/** An entry `decide` can return, filed under `entries`. Its id is then an `EntryId` with no narrowing. */
export type CheckEntry = Entry & { readonly id: EntryId; readonly check: Check };

/** An entry filed under `notices`. `decide` never returns one. */
export type Notice = Entry & { readonly id: NoticeId; readonly check: 'notice' };

export interface Question {
  readonly id: QuestionId;
  readonly check: Check;
  readonly text: L10n;
  readonly hollow: L10n;
  readonly solid: L10n;
  /** The entries its answers lead to. The question is asked only when none of them is blocked (L20). */
  readonly requires: readonly ResultEntryId[];
}

export interface Ruleset {
  /** For example '2026.11.30-draft2'. It is part of every food doubt key (section 8). */
  readonly version: string;
  readonly entries: readonly CheckEntry[];
  readonly notices: readonly Notice[];
  readonly questions: readonly Question[];
  /** Equal to `CANNOT_ENTRY`, restated as data so the file can be read on its own (L6). */
  readonly cannot: CannotTable;
  readonly reasons: Readonly<Record<Reason, L10n>>;
}
