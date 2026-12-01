/**
 * Test support for this folder, imported by its tests only: the space the laws quantify over
 * and the edits a test makes to a copy of the ruleset. Nothing here is app code and nothing
 * here knows a row of the decision table: `replay` learns what was asked by calling `decide`
 * one answer at a time, the way the machine does.
 */
import {
  ENUMERATED_ANSWERS,
  PRAYER_OBSERVATIONS,
  QIBLA_OBSERVATIONS,
  answerSequences,
  foodObservations,
  type Answer,
  type Authored,
  type CheckEntry,
  type DecideOptions,
  type Decision,
  type EntryId,
  type Notice,
  type NoticeId,
  type Observation,
  type Question,
  type QuestionId,
  type Review,
  type Ruleset,
} from '../contract';
import { decide, isBlocked } from './decide';

/** Any ingredient would do: no row reads the item. */
const ITEM = 'gelatine';

/** The whole observation space: 7 food facts, 24 prayer variants, 2 qibla readings. */
export const OBSERVATIONS: readonly Observation[] = [...foodObservations(ITEM), ...PRAYER_OBSERVATIONS, ...QIBLA_OBSERVATIONS];

/** Every answer sequence up to length 3 (spec section 1). */
export const SEQUENCES = answerSequences(ENUMERATED_ANSWERS);

export const TODAY: DecideOptions = { review: false };
export const REVIEW: DecideOptions = { review: true };
export const MODES: readonly DecideOptions[] = [TODAY, REVIEW];

export const SIGNED = { status: 'signed', reviewer: 'A named scholar', date: '2026-12-12' } as const satisfies Review;

export function entryOf(ruleset: Ruleset, id: EntryId): CheckEntry {
  const entry = ruleset.entries.find((candidate) => candidate.id === id);
  if (entry === undefined) throw new Error(`The ruleset under test holds no entry ${id}`);
  return entry;
}

export function questionOf(ruleset: Ruleset, id: QuestionId): Question {
  const question = ruleset.questions.find((candidate) => candidate.id === id);
  if (question === undefined) throw new Error(`The ruleset under test holds no question ${id}`);
  return question;
}

export function noticeOf(ruleset: Ruleset, id: NoticeId): Notice {
  const notice = ruleset.notices.find((candidate) => candidate.id === id);
  if (notice === undefined) throw new Error(`The ruleset under test holds no notice ${id}`);
  return notice;
}

/** A copy of the ruleset with one entry edited. The original is left as it was. */
export function withEntry(ruleset: Ruleset, id: EntryId, edit: (entry: CheckEntry) => CheckEntry): Ruleset {
  entryOf(ruleset, id);
  return { ...ruleset, entries: ruleset.entries.map((entry) => (entry.id === id ? edit(entry) : entry)) };
}

export function withQuestion(ruleset: Ruleset, id: QuestionId, edit: (question: Question) => Question): Ruleset {
  questionOf(ruleset, id);
  return { ...ruleset, questions: ruleset.questions.map((question) => (question.id === id ? edit(question) : question)) };
}

export function withNotice(ruleset: Ruleset, id: NoticeId, edit: (notice: Notice) => Notice): Ruleset {
  noticeOf(ruleset, id);
  return { ...ruleset, notices: ruleset.notices.map((notice) => (notice.id === id ? edit(notice) : notice)) };
}

export function withoutEntry(ruleset: Ruleset, id: EntryId): Ruleset {
  return { ...ruleset, entries: ruleset.entries.filter((entry) => entry.id !== id) };
}

/** A copy in which a scholar has signed the named entries. */
export function signOff(ruleset: Ruleset, ids: readonly EntryId[]): Ruleset {
  return ids.reduce((signed, id) => withEntry(signed, id, (entry) => ({ ...entry, review: SIGNED })), ruleset);
}

/**
 * The ruleset as it would stand after every possible set of sign-offs on the entries that are
 * blocked in it: with nothing signed (the ruleset itself), with each one alone, and so on up
 * to all of them. A law about what `decide` may return has to hold in each.
 */
export function signOffStages(ruleset: Ruleset): readonly Ruleset[] {
  const blocked = ruleset.entries.filter(isBlocked).map((entry) => entry.id);
  const subsets = blocked.reduce<readonly (readonly EntryId[])[]>(
    (sets, id) => [...sets, ...sets.map((set) => [...set, id])],
    [[]],
  );
  return subsets.map((ids) => signOff(ruleset, ids));
}

export interface Replay {
  /** Each question that was put to the person, with the answer given to it. */
  readonly asked: readonly { readonly questionId: QuestionId; readonly answer: Answer }[];
  /** How many answers were read before the decision. Later ones were never asked for. */
  readonly used: number;
  readonly decision: Decision;
}

/** Plays a sequence the way the machine does: one `decide` call per answer, stopping at a verdict. */
export function replay(observation: Observation, answers: readonly Answer[], ruleset: Ruleset, opts: DecideOptions): Replay {
  let asked: Replay['asked'] = [];
  for (let used = 0; ; used += 1) {
    const decision = decide(observation, answers.slice(0, used), ruleset, opts);
    const answer = answers[used];
    if (decision.type === 'verdict' || answer === undefined) return { asked, used, decision };
    asked = [...asked, { questionId: decision.questionId, answer }];
  }
}

interface Stdout {
  readonly process?: { readonly stdout?: { write(text: string): unknown } };
}

/**
 * Prints the success marker a gate of spec section 10 looks for on stdout. It goes straight
 * to the stream: the reporter Vitest picks inside an agent session drops the console output
 * of a passing test, and a marker that only shows in a human terminal is not a gate.
 */
export function mark(line: string): void {
  const stream = (globalThis as Stdout).process?.stdout;
  if (stream === undefined) throw new Error(`There is no stdout to print the gate marker on: ${line}`);
  stream.write(`${line}\n`);
}

/** Whole word, any letter case. Malay and English letters both count as letters. */
export const hasWord = (text: string, word: string): boolean => new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, 'iu').test(text);

/**
 * Every authored string inside a value, found by its shape and not by a list of fields, so a
 * law about "every string" does not depend on the walker the app code uses.
 */
export function authoredIn(value: unknown): readonly Authored[] {
  if (typeof value !== 'object' || value === null) return [];
  if ('text' in value && 'author' in value && 'approvedBy' in value) return [value as Authored];
  return Object.values(value).flatMap(authoredIn);
}

/**
 * Calls `visit` with every sequence replayed, for each given ruleset, with and without
 * review, on every observation: "for all" as spec section 1 defines it.
 */
export function forAllPlays(
  rulesets: readonly Ruleset[],
  visit: (ruleset: Ruleset, play: Replay, observation: Observation, review: boolean) => void,
): void {
  for (const ruleset of rulesets) {
    for (const opts of MODES) {
      for (const observation of OBSERVATIONS) {
        for (const answers of SEQUENCES) visit(ruleset, replay(observation, answers, ruleset, opts), observation, opts.review);
      }
    }
  }
}

/** Object.freeze all the way down, so a test can show that a function left its input alone. */
export function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) frozen(inner);
  }
  return value;
}
