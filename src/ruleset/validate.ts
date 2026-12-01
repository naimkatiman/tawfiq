/**
 * `validateRuleset`: the laws of spec section 1 that a ruleset file can break on its own
 * (L5 to L7, L9 to L11, L20, L22, L23), the em dash of L17, and the shape the other checks
 * rely on. It returns one sentence per problem, each starting with the law and the place, and
 * an empty list for a ruleset that may ship. It never throws on a ruleset that has the types.
 *
 * It checks the full ruleset of section 7. `RULESET_FOR_USERS` is that ruleset with entries
 * left out, so it is reported as incomplete here by design.
 */
import {
  CANNOT_ENTRY,
  CHECKS,
  ENTRY_CHECK,
  ENTRY_IDS,
  ENUMERATED_ANSWERS,
  ITEM_SLOT,
  LANGS,
  NOTICE_IDS,
  PRAYER_OBSERVATIONS,
  QIBLA_OBSERVATIONS,
  QUESTION_CHECK,
  QUESTION_IDS,
  REASONS,
  TIME_SLOT,
  answerSequences,
  foodObservations,
  isCannotEntry,
  type Observation,
} from '../contract';
import { AGENT_PREFIX, decide, isBlocked, isCopied } from './decide';
import { REASONS_OWNER, stringsOf, type RulesetString } from './strings';
import type { Entry, L10n, QuestionId, ResultEntryId, Ruleset } from './types';

const HTTPS = 'https://';
/** Built from its code point, so that this file holds no em dash either. */
const EM_DASH = String.fromCharCode(0x2014);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** How a source may have been read for it to count as evidence (L10). */
const READ: readonly string[] = ['RAW', 'SUMMARY', 'FILE'];

/** L9: words no key, rest or closing line may hold, whole word, any letter case. */
const UNSAID_WORDS = ['eat', 'makan', 'halal', 'haram'] as const;
/** L9: allowed only in the logo question, in evidence and in route labels. */
const LOGO_WORD = 'halal';
const LOGO_QUESTION: QuestionId = 'food.q.logo';
/** L6: `food.cannot` gives no instruction to check. The retired line was "Check the pack. Or ask JAKIM." */
const CHECK_WORDS = ['check', 'semak', 'semaklah', 'periksa', 'periksalah'] as const;
/** L6: and it names no agency. */
const AGENCIES = ['JAKIM', 'JAIN'] as const;
/** The lines S06 shows for `food.cannot`, besides the reason lines. */
const VERDICT_FIELDS: readonly RulesetString['field'][] = ['key', 'rest', 'closing'];

/** Any ingredient would do: no row of `decide` reads the item. */
const ANY_ITEM = 'item';
const REVIEW = { review: true } as const;

const problem = (law: string, where: string, message: string): string => `${law} ${where}: ${message}`;

/**
 * Finds the first of the given words in a text: whole word, any letter case. Malay and English
 * letters both count as letters, so "Makanan" does not hold "makan" and "disemak" does not hold "semak".
 */
function wordFinder(words: readonly string[]): (text: string) => string | undefined {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
  return (text) => pattern.exec(text)?.[0];
}
const findUnsaid = wordFinder(UNSAID_WORDS);
const findLogoWord = wordFinder([LOGO_WORD]);
const findCheckWord = wordFinder(CHECK_WORDS);
const findAgency = wordFinder(AGENCIES);

const occurrences = (text: string, slot: string): number => text.split(slot).length - 1;
const everyEntry = (ruleset: Ruleset): readonly Entry[] => [...ruleset.entries, ...ruleset.notices];

/** A list holds each expected id exactly once and nothing else. */
function checkIds(where: string, expected: readonly string[], actual: readonly string[]): readonly string[] {
  const count = (id: string): number => actual.filter((candidate) => candidate === id).length;
  return [
    ...expected.filter((id) => count(id) !== 1).map((id) => problem('shape', where, `${id} appears ${count(id)} times, section 7 lists it once`)),
    ...[...new Set(actual)].filter((id) => !expected.includes(id)).map((id) => problem('shape', where, `${id} is not in section 7`)),
  ];
}

/** A line that a screen shows as it is has to exist in every interface language. */
function checkBothLangs(owner: string, field: string, line: L10n | null | undefined): readonly string[] {
  if (line === null) return [];
  if (line === undefined) return [problem('shape', owner, `${field} is missing`)];
  return LANGS.filter((lang) => line[lang] === null).map((lang) => problem('shape', owner, `${field} has no ${lang} line`));
}

function checkSlots(item: RulesetString): readonly string[] {
  const itemSlots = occurrences(item.authored.text, ITEM_SLOT);
  const timeSlots = occurrences(item.authored.text, TIME_SLOT);
  const wantsItem = item.owner === 'food.q.listed' && item.field === 'text' ? 1 : 0;
  const wantsTime = item.owner === 'notice.sealed' && (item.field === 'rest' || item.field === 'closing') ? 1 : 0;
  return [
    ...(itemSlots === wantsItem ? [] : [problem('shape', item.owner, `${item.path} holds ${ITEM_SLOT} ${itemSlots} times, expected ${wantsItem}`)]),
    ...(timeSlots === wantsTime ? [] : [problem('shape', item.owner, `${item.path} holds ${TIME_SLOT} ${timeSlots} times, expected ${wantsTime}`)]),
  ];
}

function checkShape(ruleset: Ruleset, strings: readonly RulesetString[]): readonly string[] {
  return [
    ...(ruleset.version.trim() === '' ? [problem('shape', 'version', 'is empty, and every food doubt key is built from it')] : []),
    ...checkIds('entries', ENTRY_IDS, ruleset.entries.map((entry) => entry.id)),
    ...checkIds('notices', NOTICE_IDS, ruleset.notices.map((notice) => notice.id)),
    ...checkIds('questions', QUESTION_IDS, ruleset.questions.map((question) => question.id)),
    ...ruleset.entries.filter((entry) => entry.check !== ENTRY_CHECK[entry.id]).map((entry) => problem('shape', entry.id, `is filed under the check ${entry.check}`)),
    ...ruleset.notices.filter((notice) => notice.check !== 'notice').map((notice) => problem('shape', notice.id, `is filed under the check ${notice.check}`)),
    ...ruleset.questions.filter((question) => question.check !== QUESTION_CHECK[question.id]).map((question) => problem('shape', question.id, `is filed under the check ${question.check}`)),
    ...everyEntry(ruleset).flatMap((entry) => [
      ...checkBothLangs(entry.id, 'key', entry.key),
      ...checkBothLangs(entry.id, 'rest', entry.rest),
      ...checkBothLangs(entry.id, 'closing', entry.closing),
      ...entry.routes.flatMap((route, i) => checkBothLangs(entry.id, `route ${i}`, route.label)),
      ...(entry.maxim !== null && entry.evidence[entry.maxim.evidence] === undefined
        ? [problem('shape', entry.id, `its maxim points at evidence item ${entry.maxim.evidence}, and it has ${entry.evidence.length}`)]
        : []),
    ]),
    ...ruleset.questions.flatMap((question) => [
      ...checkBothLangs(question.id, 'text', question.text),
      ...checkBothLangs(question.id, 'hollow', question.hollow),
      ...checkBothLangs(question.id, 'solid', question.solid),
    ]),
    ...REASONS.flatMap((reason) => checkBothLangs(REASONS_OWNER, reason, ruleset.reasons[reason])),
    ...strings.flatMap(checkSlots),
  ];
}

/** L5. What `decide` withholds is its own business: this checks what gets past it. */
function checkBlockRule(ruleset: Ruleset): readonly string[] {
  return [
    ...ruleset.notices.filter(isBlocked).map((notice) => problem('L5', notice.id, 'the block rule would withhold it, and nothing stands between a notice and a user')),
    ...everyEntry(ruleset)
      .filter((entry) => !isBlocked(entry) && entry.dependsOn.includes('UNVERIFIED'))
      .map((entry) => problem('L5', entry.id, 'reaches users and rests on something UNVERIFIED')),
  ];
}

/** L6 and L7. */
function checkCannot(ruleset: Ruleset, strings: readonly RulesetString[]): readonly string[] {
  const perCheck = CHECKS.flatMap((check) => {
    const named = ruleset.cannot[check];
    const asks = ruleset.entries.filter((entry) => entry.check === check && entry.kind === 'ask');
    const entry = ruleset.entries.find((candidate) => candidate.id === named);
    return [
      ...(named === CANNOT_ENTRY[check] ? [] : [problem('L6', check, `ruleset.cannot names ${named}, and the cannot entry of this check is ${CANNOT_ENTRY[check]}`)]),
      ...(asks.length === 1 && asks[0]?.id === named
        ? []
        : [problem('L6', check, `has ${asks.length} entries of kind ask (${asks.map((ask) => ask.id).join(', ')}), and needs exactly one, ${named}`)]),
      ...(entry !== undefined && (entry.basis === 'inference' || isBlocked(entry)) ? [problem('L6', check, `${named} is an inference or is withheld, so the check has nothing to fall back on`)] : []),
    ];
  });
  const shown = strings.filter((item) => (item.owner === ruleset.cannot.food && VERDICT_FIELDS.includes(item.field)) || item.owner === REASONS_OWNER);
  const wording = shown.flatMap((item) => {
    const check = findCheckWord(item.authored.text);
    const agency = findAgency(item.authored.text);
    return [
      ...(check === undefined ? [] : [problem('L6', ruleset.cannot.food, `${item.path} tells the person to check ("${check}")`)]),
      ...(agency === undefined ? [] : [problem('L6', ruleset.cannot.food, `${item.path} names an agency ("${agency}")`)]),
    ];
  });
  const redo = everyEntry(ruleset).filter((entry) => entry.kind === 'redo').map((entry) => problem('L7', entry.id, 'is a redo, which v1 does not ship'));
  return [...perCheck, ...wording, ...redo];
}

/** L9, L11 and L17: one pass over every authored string. */
function checkWording(strings: readonly RulesetString[]): readonly string[] {
  return strings.flatMap((item) => {
    const { text, author, approvedBy } = item.authored;
    const verdictLine = VERDICT_FIELDS.includes(item.field);
    const mayNameLogo = item.owner === LOGO_QUESTION || item.field === 'route';
    const unsaid = verdictLine ? findUnsaid(text) : mayNameLogo ? undefined : findLogoWord(text);
    return [
      ...(unsaid === undefined ? [] : [problem('L9', item.owner, `${item.path} holds the word "${unsaid}"`)]),
      ...(text.trim() === '' ? [problem('L11', item.owner, `${item.path} is empty`)] : []),
      ...(author.trim() === '' ? [problem('L11', item.owner, `${item.path} names no author`)] : []),
      ...(approvedBy !== null && (approvedBy.trim() === '' || approvedBy.startsWith(AGENT_PREFIX))
        ? [problem('L11', item.owner, `${item.path} is approved by "${approvedBy}", and only a named human approves a string`)]
        : []),
      ...(text.includes(EM_DASH) ? [problem('L17', item.owner, `${item.path} holds an em dash`)] : []),
    ];
  });
}

/** L10: at least one https page somebody read, and no page nobody opened. */
function checkEvidence(entry: Entry): readonly string[] {
  const usable = entry.evidence.filter((item) => item.url.startsWith(HTTPS) && READ.includes(item.how));
  return [
    ...(usable.length === 0 ? [problem('L10', entry.id, 'cites no https page that somebody read')] : []),
    ...entry.evidence.flatMap((item, i) => [
      ...(item.short.trim() === '' ? [problem('L10', entry.id, `evidence item ${i} has no short name for the chip`)] : []),
      ...(item.url.startsWith(HTTPS) ? [] : [problem('L10', entry.id, `evidence item ${i} is not an https page`)]),
      ...(item.how === 'UNVERIFIED' ? [problem('L10', entry.id, `evidence item ${i} is UNVERIFIED: nobody opened the page`)] : []),
      ...(ISO_DATE.test(item.checked) ? [] : [problem('L10', entry.id, `evidence item ${i} has no ISO date for when it was read`)]),
      // The source view sets a quotation in the face of its script, so a quotation states its language.
      ...((item.quote === undefined) === (item.quoteLang === undefined) ? [] : [problem('shape', entry.id, `evidence item ${i} has a quotation without its language, or a language without a quotation`)]),
    ]),
    ...(JSON.stringify([entry.evidence, entry.basisNote]).includes(EM_DASH) ? [problem('L17', entry.id, 'holds an em dash in its evidence or its note')] : []),
  ];
}

/** L11, for the signature on an entry: a named human and a date. */
function checkSignature(entry: Entry): readonly string[] {
  if (entry.review.status !== 'signed') return [];
  const { reviewer, date } = entry.review;
  const named = reviewer.trim() !== '' && !reviewer.startsWith(AGENT_PREFIX) && ISO_DATE.test(date);
  return named ? [] : [problem('L11', entry.id, `is signed by "${reviewer}" on "${date}", and only a named human signs an entry, with a date`)];
}

/**
 * L22. The schema has no field that says a maxim is a verse or a hadith, so the rule is applied
 * to every maxim line, which is the reading that cannot let a written translation through.
 */
function checkScripture(entry: Entry): readonly string[] {
  const maxim = entry.maxim;
  if (maxim === null) return [];
  return (['full', 'short'] as const).flatMap((form) =>
    LANGS.flatMap((lang) => {
      const line = maxim[form][lang];
      const copied = line === null || (isCopied(line) && line.translationSource?.url.startsWith(HTTPS) === true);
      return copied ? [] : [problem('L22', entry.id, `maxim.${form}.${lang} is not a copy from a named https page that was read in full, by an author who is not an agent`)];
    }),
  );
}

/** L23: a route to a person on every ask entry and on the handover notice. */
function checkRoutes(entry: Entry): readonly string[] {
  const needsRoute = (entry.kind === 'ask' && entry.check !== 'notice') || entry.id === 'notice.handover';
  return [
    ...(needsRoute && !entry.routes.some((route) => route.how === 'RAW') ? [problem('L23', entry.id, 'has no route that somebody opened')] : []),
    ...entry.routes.flatMap((route, i) => [
      ...(route.url !== null && !route.url.startsWith(HTTPS) ? [problem('L23', entry.id, `route ${i} is not an https page`)] : []),
      ...(route.how === 'UNVERIFIED' ? [problem('L23', entry.id, `route ${i} is UNVERIFIED: nobody opened it`)] : []),
      ...(ISO_DATE.test(route.checked) ? [] : [problem('L23', entry.id, `route ${i} has no ISO date for when it was opened`)]),
    ]),
  ];
}

/**
 * The entries each question gives one answer away, found by playing every sequence in review,
 * where nothing is withheld. An entry the ruleset does not hold is named by `blockedEntryId`.
 */
function givenBy(ruleset: Ruleset): ReadonlyMap<QuestionId, ReadonlySet<ResultEntryId>> {
  const observations: readonly Observation[] = [...foodObservations(ANY_ITEM), ...PRAYER_OBSERVATIONS, ...QIBLA_OBSERVATIONS];
  const gives = new Map<QuestionId, Set<ResultEntryId>>();
  for (const observation of observations) {
    for (const answers of answerSequences(ENUMERATED_ANSWERS)) {
      const last = answers.length - 1;
      if (last < 0) continue;
      const before = decide(observation, answers.slice(0, last), ruleset, REVIEW);
      const after = decide(observation, answers, ruleset, REVIEW);
      if (before.type !== 'question' || after.type !== 'verdict') continue;
      const entryId = after.blockedEntryId ?? (isCannotEntry(after.entryId) ? undefined : after.entryId);
      if (entryId !== undefined) gives.set(before.questionId, new Set([...(gives.get(before.questionId) ?? []), entryId]));
    }
  }
  return gives;
}

/** L20: a question requires every entry its answers give, so it is never asked while one of them is withheld. */
function checkQuestions(ruleset: Ruleset): readonly string[] {
  const gives = givenBy(ruleset);
  return ruleset.questions.flatMap((question) => {
    const unrequired = [...(gives.get(question.id) ?? [])].filter((id) => !question.requires.includes(id));
    return [
      ...question.requires
        .filter((id) => !ruleset.entries.some((entry) => entry.id === id))
        .map((id) => problem('L20', question.id, `requires ${id}, which the ruleset does not hold, so it is never asked`)),
      ...question.requires.filter((id) => ENTRY_CHECK[id] !== question.check).map((id) => problem('L20', question.id, `requires ${id}, an entry of another check`)),
      ...(unrequired.length === 0 ? [] : [problem('L20', question.id, `an answer gives ${unrequired.join(' and ')}, which it does not require, so it could be asked and lead nowhere`)]),
    ];
  });
}

export function validateRuleset(ruleset: Ruleset): string[] {
  const strings = stringsOf(ruleset);
  return [
    ...checkShape(ruleset, strings),
    ...checkBlockRule(ruleset),
    ...checkCannot(ruleset, strings),
    ...checkWording(strings),
    ...everyEntry(ruleset).flatMap((entry) => [...checkEvidence(entry), ...checkSignature(entry), ...checkScripture(entry), ...checkRoutes(entry)]),
    ...checkQuestions(ruleset),
  ];
}
