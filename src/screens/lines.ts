/**
 * Reading the ruleset for a screen: the line of one language, the entry behind an id, and
 * whether what is about to be shown is still a draft (L11).
 *
 * A screen never rewords a line. Where the ruleset has no Malay for one (the limits, today),
 * the English line is shown as it stands: a limit a reader has to translate is worth more
 * than a limit that is missing.
 */
import type { Authored, Check, CheckEntry, Entry, EntryId, L10n, Lang, Question, QuestionId, Ruleset, RulesetEntryId } from '../contract';
import { AGENT_PREFIX } from '../ruleset/decide';

/** The line in this language, or the English one where this language has none. Null when neither exists. */
export function lineIn(line: L10n | null, lang: Lang): Authored | null {
  if (line === null) return null;
  return line[lang] ?? line.en;
}

/** The text of a line the ruleset must hold. A ruleset without it failed `validateRuleset` and may not be shown. */
export function textIn(line: L10n, lang: Lang, what: string): string {
  const authored = lineIn(line, lang);
  if (authored === null) throw new Error(`The ruleset holds no text for ${what}`);
  return authored.text;
}

export function findEntry(ruleset: Ruleset, id: EntryId): CheckEntry | null {
  return ruleset.entries.find((entry) => entry.id === id) ?? null;
}

/** An entry or a notice. */
export function findAny(ruleset: Ruleset, id: RulesetEntryId): Entry | null {
  return [...ruleset.entries, ...ruleset.notices].find((entry) => entry.id === id) ?? null;
}

export function needNotice(ruleset: Ruleset, id: 'notice.sealed' | 'notice.handover'): Entry {
  const notice = ruleset.notices.find((entry) => entry.id === id);
  if (notice === undefined) throw new Error(`The ruleset holds no ${id}, and the screen that shows it cannot be drawn`);
  return notice;
}

export function needQuestion(ruleset: Ruleset, id: QuestionId): Question {
  const question = ruleset.questions.find((candidate) => candidate.id === id);
  if (question === undefined) throw new Error(`The ruleset holds no question ${id}`);
  return question;
}

/** Every line of an entry a screen can show, in one language. */
function linesOf(entry: Entry, lang: Lang): readonly (Authored | null)[] {
  return [
    lineIn(entry.key, lang),
    lineIn(entry.rest, lang),
    lineIn(entry.closing, lang),
    lineIn(entry.maxim?.short ?? null, lang),
    lineIn(entry.maxim?.full ?? null, lang),
    ...entry.doNotAnswerWhen.map((limit) => lineIn(limit, lang)),
    ...entry.routes.map((route) => lineIn(route.label, lang)),
  ];
}

const unapproved = (lines: readonly (Authored | null)[]): boolean => lines.some((line) => line !== null && line.approvedBy === null);

/** L11: no reviewer has signed the entry. This is what "No scholar has reviewed it" reports. */
export const isUnreviewed = (entry: Entry): boolean => entry.review.status === 'unreviewed';

/** L11: a line of the entry in this language has no named approver. */
export const hasUnapprovedLine = (entry: Entry, lang: Lang): boolean => unapproved(linesOf(entry, lang));

/** An unapproved line an agent wrote: what "Wording drafted by AI. Not yet approved." reports. */
export const draftedByAgent = (entry: Entry, lang: Lang): boolean =>
  linesOf(entry, lang).some((line) => line !== null && line.approvedBy === null && line.author.startsWith(AGENT_PREFIX));

/** L11: unsigned, or a line unapproved. Either one puts the draft mark on everything that shows the entry. */
export const isDraftEntry = (entry: Entry, lang: Lang): boolean => isUnreviewed(entry) || hasUnapprovedLine(entry, lang);

/**
 * A question has no review of its own. It is a draft while one of its lines is unapproved,
 * or while any entry of its check is: its answers lead nowhere else.
 */
export function isDraftQuestion(question: Question, ruleset: Ruleset, lang: Lang): boolean {
  const own = unapproved([lineIn(question.text, lang), lineIn(question.hollow, lang), lineIn(question.solid, lang)]);
  return own || isDraftCheck(ruleset, question.check, lang);
}

export const isDraftCheck = (ruleset: Ruleset, check: Check, lang: Lang): boolean =>
  ruleset.entries.some((entry) => entry.check === check && isDraftEntry(entry, lang));

/** Whether anything in the ruleset is a draft: the mark of a screen that shows no entry of its own. */
export function isDraftRuleset(ruleset: Ruleset, lang: Lang): boolean {
  return (
    [...ruleset.entries, ...ruleset.notices].some((entry) => isDraftEntry(entry, lang)) ||
    ruleset.questions.some((question) => isDraftQuestion(question, ruleset, lang)) ||
    unapproved(Object.values(ruleset.reasons).map((reason) => lineIn(reason, lang)))
  );
}
