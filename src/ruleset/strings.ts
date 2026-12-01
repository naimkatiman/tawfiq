/**
 * Every authored string of a ruleset as one flat list, each with the place it sits and whether
 * a user can reach it in a build with no reviewer mode.
 *
 * `validateRuleset` reads the list for the laws about wording and authorship (L9, L11, L17),
 * and gate G21 counts the reached strings that no named human has approved. One walker serves
 * both, so a field cannot be checked by one and forgotten by the other.
 */
import { LANGS, REASONS } from '../contract';
import { canAsk, isBlocked, maximLine } from './decide';
import type { Authored, Entry, L10n, Lang, QuestionId, Ruleset, RulesetEntryId } from './types';

export type StringField = 'key' | 'rest' | 'closing' | 'maxim.full' | 'maxim.short' | 'doNotAnswerWhen' | 'route' | 'text' | 'hollow' | 'solid' | 'reason';

/** Where the four reason lines are filed: they belong to no entry. */
export const REASONS_OWNER = 'reasons';
export type StringOwner = RulesetEntryId | QuestionId | typeof REASONS_OWNER;

export interface RulesetString {
  readonly owner: StringOwner;
  readonly field: StringField;
  readonly lang: Lang;
  /** Unique within the ruleset, for example `food.cannot.key.en` or `prayer.cannot.route.0.ms`. */
  readonly path: string;
  readonly authored: Authored;
  /** True when a build with no reviewer mode can put this string in front of a person. */
  readonly reaches: boolean;
}

const WITHOUT_REVIEW = { review: false } as const;

/** The languages of one line that hold a string. `reaches` may differ by language (a maxim line). */
function langs(owner: StringOwner, field: StringField, at: string, line: L10n | null | undefined, reaches: (lang: Lang) => boolean): readonly RulesetString[] {
  // Undefined is a reason line missing from a ruleset that bypassed the types. `validateRuleset` reports it.
  if (line === null || line === undefined) return [];
  return LANGS.flatMap((lang): readonly RulesetString[] => {
    const authored = line[lang];
    return authored === null ? [] : [{ owner, field, lang, path: `${owner}.${at}.${lang}`, authored, reaches: reaches(lang) }];
  });
}

function entryStrings(entry: Entry, reached: boolean): readonly RulesetString[] {
  const all = (): boolean => reached;
  // A maxim line is reached only where a screen may show it (L5, L22).
  const shown = (form: 'short' | 'full') => (lang: Lang): boolean => reached && maximLine(entry, lang, form) !== null;
  return [
    ...langs(entry.id, 'key', 'key', entry.key, all),
    ...langs(entry.id, 'rest', 'rest', entry.rest, all),
    ...langs(entry.id, 'closing', 'closing', entry.closing, all),
    ...langs(entry.id, 'maxim.full', 'maxim.full', entry.maxim?.full ?? null, shown('full')),
    ...langs(entry.id, 'maxim.short', 'maxim.short', entry.maxim?.short ?? null, shown('short')),
    ...entry.doNotAnswerWhen.flatMap((limit, i) => langs(entry.id, 'doNotAnswerWhen', `doNotAnswerWhen.${i}`, limit, all)),
    ...entry.routes.flatMap((route, i) => langs(entry.id, 'route', `route.${i}`, route.label, all)),
  ];
}

/** Every authored string of the ruleset, in file order: entries, notices, questions, reasons. */
export function stringsOf(ruleset: Ruleset): readonly RulesetString[] {
  const always = (): boolean => true;
  return [
    ...ruleset.entries.flatMap((entry) => entryStrings(entry, !isBlocked(entry))),
    // Nothing stands between a notice and a user: `decide` never returns one.
    ...ruleset.notices.flatMap((notice) => entryStrings(notice, true)),
    ...ruleset.questions.flatMap((question) => {
      const asked = (): boolean => canAsk(question, ruleset, WITHOUT_REVIEW);
      return [
        ...langs(question.id, 'text', 'text', question.text, asked),
        ...langs(question.id, 'hollow', 'hollow', question.hollow, asked),
        ...langs(question.id, 'solid', 'solid', question.solid, asked),
      ];
    }),
    ...REASONS.flatMap((reason) => langs(REASONS_OWNER, 'reason', reason, ruleset.reasons[reason], always)),
  ];
}

/** The strings a user can reach that no named human has approved. Gate G21 needs this list empty in the public build. */
export function unapprovedStrings(ruleset: Ruleset): readonly RulesetString[] {
  return stringsOf(ruleset).filter((item) => item.reaches && item.authored.approvedBy === null);
}
