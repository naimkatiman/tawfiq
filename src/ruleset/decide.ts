/**
 * `decide`: the 27 rows of spec section 6, and the block rule that stands in front of them.
 *
 * The rows are three small trees, one per check. A node asks a question, gives an entry, or
 * declines with the check's cannot entry. `decide` walks from the root that the observation
 * selects, reading one answer per question, and stops at the first verdict: any answer after
 * that was never asked for and is ignored. It returns ids only and never a string.
 *
 * Two rules hold a row back, and both fail closed:
 * - L5: an entry the block rule withholds is not returned without review. The check's cannot
 *   entry is returned in its place, with the reason `pending` and the id that was withheld.
 * - L20: a question is not asked unless every entry it requires is unblocked, so no one is
 *   asked a question whose answer the app may not act on. That node resolves to the cannot
 *   entry with the reason `pending`, and no answer is read.
 * An entry or a question the ruleset does not hold is treated as withheld, in review as well.
 */
import {
  assertNever,
  type Answer,
  type CannotDecision,
  type Check,
  type Decide,
  type DecideOptions,
  type Decision,
  type FoodObservation,
  type NoRecordReason,
} from '../contract';
import type { Authored, CheckEntry, Entry, Lang, Question, QuestionId, ResultEntryId, Ruleset } from './types';

/** An author or a reviewer that is an agent, not a person (L11, L22). */
export const AGENT_PREFIX = 'ai:';

type WindowCheck = Exclude<Check, 'food'>;

type Node =
  | { readonly at: 'ask'; readonly questionId: QuestionId; readonly hollow: Node; readonly solid: Node }
  | { readonly at: 'give'; readonly entryId: ResultEntryId }
  /** The cannot entry as the row's own answer (P2, P5, Q4). No food row declines on an answer. */
  | { readonly at: 'decline'; readonly check: WindowCheck };

const ask = (questionId: QuestionId, answers: { readonly hollow: Node; readonly solid: Node }): Node => ({ at: 'ask', questionId, ...answers });
const give = (entryId: ResultEntryId): Node => ({ at: 'give', entryId });
const decline = (check: WindowCheck): Node => ({ at: 'decline', check });

/** F13 to F18, and the hollow branch of F3 and F8 (F5 to F7, F10 to F12). */
const FOOD_DOUBT = ask('food.q.doubt', { hollow: give('food.only-a-thought'), solid: give('food.real-doubt') });
/** F3 to F7. */
const FOOD_LISTED = ask('food.q.listed', { hollow: FOOD_DOUBT, solid: give('food.listed-prohibited') });
/** F8 to F12. */
const FOOD_MARKED = ask('food.q.logo', { hollow: FOOD_DOUBT, solid: give('food.logo-seen') });
/** P1 to P5. The same tree for every observation: what was filmed or witnessed changes nothing (L15). */
const PRAYER = ask('prayer.q.finished', {
  hollow: decline('prayer'),
  solid: ask('prayer.q.sure', { hollow: give('prayer.doubt-after-salam'), solid: decline('prayer') }),
});
/** Q1: the one result with no answer from the person. It is the phone's estimate, not a ruling (L4). */
const QIBLA_ALIGNED = give('qibla.estimate');
/** Q2 to Q4. */
const QIBLA_UNSETTLED = ask('qibla.q.tried', { hollow: decline('qibla'), solid: give('qibla.best-estimate') });

/**
 * The block rule (L5). An unreviewed inference is withheld, and so is an unreviewed published
 * ruling that also rests on something of the project's own. A signature lifts the block. An
 * `app` entry is the app describing itself, not a ruling, and is never withheld.
 */
export function isBlocked(entry: Entry): boolean {
  if (entry.review.status === 'signed') return false;
  return entry.basis === 'inference' || (entry.basis === 'published-ruling' && entry.dependsOn.length > 0);
}

/** A question may be asked when every entry it requires is in the ruleset and unblocked (L20). Review asks everything. */
export function canAsk(question: Question, ruleset: Ruleset, opts: DecideOptions): boolean {
  if (opts.review) return true;
  return question.requires.every((id) => {
    const entry = ruleset.entries.find((candidate) => candidate.id === id);
    return entry !== undefined && !isBlocked(entry);
  });
}

/** The entry a check answers with when the app does not answer (L6). A ruleset without it is not a ruleset. */
export function cannotEntry(ruleset: Ruleset, check: Check): CheckEntry {
  const id = ruleset.cannot[check];
  const entry = ruleset.entries.find((candidate) => candidate.id === id);
  if (entry === undefined) throw new Error(`The ruleset names ${id} as the cannot entry of ${check} and holds no such entry`);
  return entry;
}

/**
 * The maxim line a screen may show for an entry, or null. Null when the pairing of maxim and
 * entry is the project's own inference (L5), and null for a line that is not a copy from a
 * named page somebody read in full (L22): the dock line then falls back to the closing.
 */
export function maximLine(entry: Entry, lang: Lang, form: 'short' | 'full'): Authored | null {
  const maxim = entry.maxim;
  if (maxim === null || maxim.maximBasis === 'inference') return null;
  const line = maxim[form][lang];
  return line !== null && isCopied(line) ? line : null;
}

/** L22: scripture is copied, not written. The line names its page, the page was read in full, and no agent wrote it. */
export function isCopied(line: Authored): boolean {
  return line.translationSource?.how === 'RAW' && !line.author.startsWith(AGENT_PREFIX);
}

/** The cannot entry standing in for a question that may not be asked or an entry that is withheld. */
function withheld(check: Check, ruleset: Ruleset, blockedEntryId?: ResultEntryId): CannotDecision {
  const why = { type: 'verdict', preview: false, reason: 'pending', ...(blockedEntryId === undefined ? {} : { blockedEntryId }) } as const;
  return check === 'food' ? { ...why, entryId: ruleset.cannot.food } : { ...why, entryId: ruleset.cannot[check] };
}

/** F1 and F2: the record itself is missing or was not read. No answer can change that (L3). */
function noRecord(ruleset: Ruleset, reason: NoRecordReason | 'nolookup'): CannotDecision {
  return { type: 'verdict', entryId: ruleset.cannot.food, preview: false, reason };
}

function given(entryId: ResultEntryId, check: Check, ruleset: Ruleset, opts: DecideOptions): Decision {
  const entry = ruleset.entries.find((candidate) => candidate.id === entryId);
  if (entry === undefined) return withheld(check, ruleset, entryId);
  const blocked = isBlocked(entry);
  if (blocked && !opts.review) return withheld(check, ruleset, entryId);
  return { type: 'verdict', entryId, preview: blocked };
}

function follow(node: Extract<Node, { readonly at: 'ask' }>, answer: Answer): Node {
  switch (answer) {
    case 'hollow':
      return node.hollow;
    case 'solid':
      return node.solid;
    default:
      return assertNever(answer);
  }
}

function walk(node: Node, check: Check, answers: readonly Answer[], ruleset: Ruleset, opts: DecideOptions): Decision {
  switch (node.at) {
    case 'give':
      return given(node.entryId, check, ruleset, opts);
    case 'decline':
      return { type: 'verdict', entryId: ruleset.cannot[node.check], preview: false };
    case 'ask': {
      const question = ruleset.questions.find((candidate) => candidate.id === node.questionId);
      if (question === undefined || !canAsk(question, ruleset, opts)) return withheld(check, ruleset);
      const [answer, ...later] = answers;
      if (answer === undefined) return { type: 'question', questionId: node.questionId };
      return walk(follow(node, answer), check, later, ruleset, opts);
    }
    default:
      return assertNever(node);
  }
}

/** The record never rules (L2): a food fact selects a question, or the cannot entry. */
function decideFood(observation: FoodObservation, answers: readonly Answer[], ruleset: Ruleset, opts: DecideOptions): Decision {
  switch (observation.kind) {
    case 'lookup_failed':
      return noRecord(ruleset, 'nolookup');
    case 'no_record':
      return noRecord(ruleset, observation.reason);
    case 'prohibited_listed':
      return walk(FOOD_LISTED, 'food', answers, ruleset, opts);
    case 'mark_recorded':
      return walk(FOOD_MARKED, 'food', answers, ruleset, opts);
    case 'unstated_source':
    case 'nothing_flagged':
      return walk(FOOD_DOUBT, 'food', answers, ruleset, opts);
    default:
      return assertNever(observation);
  }
}

/** Pure and total: a decision for every observation and every answer sequence. */
export const decide: Decide = (observation, answers, ruleset, opts) => {
  switch (observation.check) {
    case 'food':
      return decideFood(observation, answers, ruleset, opts);
    case 'prayer':
      return walk(PRAYER, 'prayer', answers, ruleset, opts);
    case 'qibla':
      switch (observation.kind) {
        case 'aligned':
          return walk(QIBLA_ALIGNED, 'qibla', answers, ruleset, opts);
        case 'unsettled':
          return walk(QIBLA_UNSETTLED, 'qibla', answers, ruleset, opts);
        default:
          return assertNever(observation);
      }
    default:
      return assertNever(observation);
  }
};
