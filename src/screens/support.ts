/**
 * Test support for this folder, imported by its tests only: the app states the laws and the
 * budgets quantify over, and copies of the ruleset in which a person has signed and approved.
 *
 * Nothing here knows what a screen should say. The verdict and question states are found by
 * playing every answer sequence through `decide`, the way the machine does, so a row added to
 * the ruleset is described and checked without an edit here.
 */
import {
  COMPANION_OUTCOMES,
  COMPANION_TABS,
  ENUMERATED_ANSWERS,
  PRAYER_OBSERVATIONS,
  QIBLA_OBSERVATIONS,
  RAKAAT_COUNTS,
  UNFILMED_PRAYER,
  answerSequences,
  foodObservations,
  initialState,
  type Answer,
  type AppState,
  type Authored,
  type CameraOpening,
  type Check,
  type DigitsVia,
  type Doubt,
  type Entry,
  type EntryId,
  type Lang,
  type Observation,
  type Opening,
  type Phase,
  type PhaseOf,
  type QuestionId,
  type Review,
  type Ruleset,
  type RulesetEntryId,
  type ScreenModel,
  type SealableDoubt,
  type SourceHost,
  type VerdictDecision,
} from '../contract';
import { decide } from '../ruleset/decide';
import { describeScreen } from './model';

export const ITEM = 'lard (pork fat)';
export const NAME = 'Kaya spread';
const GTIN14 = '00012345678905';
const FOOD_KEY = 'food:5f2a9c1e04b7d3a8';
const AT = { hour: 16, minute: 41 } as const;

export const SIGNED: Review = { status: 'signed', reviewer: 'A named scholar', date: '2026-12-12' };
const APPROVER = 'A named scholar';

function isAuthored(value: object): value is Authored {
  return 'text' in value && 'author' in value && 'approvedBy' in value;
}

/** A deep copy in which every authored string carries a named approver. */
function approved<T>(value: T): T {
  if (Array.isArray(value)) return value.map((inner: unknown) => approved(inner)) as T;
  if (typeof value !== 'object' || value === null) return value;
  if (isAuthored(value)) return { ...value, approvedBy: APPROVER };
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, approved(inner)])) as T;
}

/** Every entry and notice signed, every string still a draft. */
export function signAll(ruleset: Ruleset): Ruleset {
  return {
    ...ruleset,
    entries: ruleset.entries.map((entry) => ({ ...entry, review: SIGNED })),
    notices: ruleset.notices.map((notice) => ({ ...notice, review: SIGNED })),
  };
}

/** Every string approved, every entry still unreviewed. */
export function approveAll(ruleset: Ruleset): Ruleset {
  return approved(ruleset);
}

/** The ruleset on the day nothing in it is a draft. */
export function finished(ruleset: Ruleset): Ruleset {
  return approveAll(signAll(ruleset));
}

export function withEntry(ruleset: Ruleset, id: EntryId, edit: (entry: Ruleset['entries'][number]) => Ruleset['entries'][number]): Ruleset {
  return { ...ruleset, entries: ruleset.entries.map((entry) => (entry.id === id ? edit(entry) : entry)) };
}

export function entryOf(ruleset: Ruleset, id: RulesetEntryId): Entry {
  const entry = [...ruleset.entries, ...ruleset.notices].find((candidate) => candidate.id === id);
  if (entry === undefined) throw new Error(`The ruleset under test holds no entry ${id}`);
  return entry;
}

/** Every authored string inside a value, found by its shape and not by a list of fields. */
export function authoredIn(value: unknown): readonly Authored[] {
  if (typeof value !== 'object' || value === null) return [];
  if (isAuthored(value)) return [value];
  return Object.values(value).flatMap(authoredIn);
}

export const OBSERVATIONS: readonly Observation[] = [...foodObservations(ITEM), ...PRAYER_OBSERVATIONS, ...QIBLA_OBSERVATIONS];
const SEQUENCES = answerSequences(ENUMERATED_ANSWERS);
const VIAS: readonly DigitsVia[] = ['scan', 'typed'];

/** The doubt the machine would hold for an observation and the answers given so far. */
export function doubtOf(observation: Observation, answers: readonly Answer[], via: DigitsVia = 'scan'): Doubt {
  switch (observation.check) {
    case 'food':
      return observation.kind === 'lookup_failed'
        ? { check: 'food', gtin14: GTIN14, via, name: null, observation, key: null, answers }
        : { check: 'food', gtin14: GTIN14, via, name: NAME, observation, key: FOOD_KEY, answers };
    case 'prayer':
      return { check: 'prayer', observation, answers };
    case 'qibla':
      return { check: 'qibla', observation, accuracy: observation.kind === 'aligned' ? 'undeclared' : 'unread', answers };
    default:
      throw new TypeError('An observation of no known check');
  }
}

export interface Reached {
  readonly verdicts: readonly { readonly doubt: Doubt; readonly decision: VerdictDecision }[];
  readonly questions: readonly { readonly doubt: SealableDoubt; readonly questionId: QuestionId }[];
}

const distinct = <T>(items: readonly T[]): readonly T[] => [...new Map(items.map((item) => [JSON.stringify(item), item])).values()];

/**
 * Every question and every verdict a person can meet, with or without review: each answer
 * sequence up to length 3 on each observation, played one answer at a time.
 */
export function reached(ruleset: Ruleset, review: boolean): Reached {
  let verdicts: Reached['verdicts'] = [];
  let questions: Reached['questions'] = [];
  for (const observation of OBSERVATIONS) {
    for (const via of observation.check === 'food' ? VIAS : VIAS.slice(0, 1)) {
      for (const answers of SEQUENCES) {
        for (let used = 0; used <= answers.length; used += 1) {
          const given = answers.slice(0, used);
          const doubt = doubtOf(observation, given, via);
          const decision = decide(observation, given, ruleset, { review });
          if (decision.type === 'verdict') {
            verdicts = [...verdicts, { doubt, decision }];
            break;
          }
          // `decide` asks no question of a failed lookup (row F2), so the doubt has a key.
          if (doubt.check === 'food' && doubt.key === null) throw new Error('A failed lookup was asked a question');
          questions = [...questions, { doubt, questionId: decision.questionId }];
        }
      }
    }
  }
  return { verdicts: distinct(verdicts), questions: distinct(questions) };
}

const FLAGS = [false, true] as const;

export function verdictPhases(found: Reached): readonly PhaseOf<'verdict'>[] {
  return found.verdicts.flatMap(({ doubt, decision }) =>
    (['first', 'sealed'] as const).flatMap((form) =>
      FLAGS.flatMap((firstMaxim) => FLAGS.map((dimmed): PhaseOf<'verdict'> => ({ at: 'verdict', doubt, decision, form, firstMaxim, dimmed }))),
    ),
  );
}

export function questionPhases(found: Reached): readonly PhaseOf<'question'>[] {
  return found.questions.flatMap(({ doubt, questionId }) =>
    FLAGS.map((resumed): PhaseOf<'question'> => ({ at: 'question', doubt, questionId, resumed })),
  );
}

/** One sealed phase per verdict that can be sealed, and the prayer window a filmed session starts. */
export function sealedPhases(found: Reached): readonly PhaseOf<'sealed'>[] {
  const repeats = found.verdicts.flatMap(({ doubt, decision }): readonly PhaseOf<'sealed'>[] =>
    doubt.check === 'food' && doubt.key === null ? [] : [{ at: 'sealed', doubt, decision, time: AT }],
  );
  return [...repeats, { at: 'sealed', doubt: { check: 'prayer', observation: UNFILMED_PRAYER, answers: [] }, decision: null, time: AT }];
}

const HOME: PhaseOf<'home'> = { at: 'home' };

export function handoverPhases(): readonly PhaseOf<'handover'>[] {
  return (['food', 'prayer', 'qibla'] as const).map((check: Check): PhaseOf<'handover'> => ({ at: 'handover', check }));
}

/** The source view over each host, on the host's own entry, and from home on every topic. */
export function sourcePhases(ruleset: Ruleset, found: Reached): readonly PhaseOf<'source'>[] {
  const hosts: readonly SourceHost[] = [
    ...found.verdicts.map(({ doubt, decision }): SourceHost => ({ at: 'verdict', doubt, decision, form: 'first', firstMaxim: false, dimmed: false })),
    ...sealedPhases(found),
  ];
  const overHosts = hosts.flatMap((under): readonly PhaseOf<'source'>[] => {
    if (under.at !== 'verdict' && under.at !== 'sealed') return [];
    const id = under.decision?.entryId;
    if (id === undefined) return [];
    return (['top', 'routes'] as const).map((focus): PhaseOf<'source'> => ({ at: 'source', topic: { kind: 'entry', id, focus }, under }));
  });
  const ids: readonly RulesetEntryId[] = [...ruleset.entries.map((entry) => entry.id), ...ruleset.notices.map((notice) => notice.id)];
  const fromHome: readonly PhaseOf<'source'>[] = [
    { at: 'source', topic: { kind: 'about' }, under: HOME },
    { at: 'source', topic: { kind: 'ruleset' }, under: HOME },
    ...ids.map((id): PhaseOf<'source'> => ({ at: 'source', topic: { kind: 'entry', id, focus: 'top' }, under: HOME })),
  ];
  const overHandover = handoverPhases().map(
    (under): PhaseOf<'source'> => ({ at: 'source', topic: { kind: 'entry', id: 'notice.handover', focus: 'top' }, under }),
  );
  return [...overHosts, ...fromHome, ...overHandover];
}

const OPENINGS: readonly Opening[] = [{ check: 'food' }, { check: 'qibla' }, ...RAKAAT_COUNTS.map((intended): Opening => ({ check: 'prayer', intended }))];
const CAMERA_OPENINGS: readonly CameraOpening[] = OPENINGS.filter((opening): opening is CameraOpening => opening.check !== 'qibla');

/** Every phase that is no question, verdict, sealed, handover or source view, in every variant that changes what is shown. */
export function fixedPhases(): readonly Phase[] {
  return [
    HOME,
    ...OPENINGS.map((opening): Phase => ({ at: 'consent', opening })),
    ...OPENINGS.map((opening): Phase => ({ at: 'waiting', opening })),
    ...CAMERA_OPENINGS.flatMap((opening) => (['blocked', 'unavailable'] as const).map((fault): Phase => ({ at: 'denied', opening, fault }))),
    ...(['none', 'first'] as const).flatMap((read) => FLAGS.map((fresh): Phase => ({ at: 'foodLook', read, fresh }))),
    ...FLAGS.map((invalid): Phase => ({ at: 'foodType', invalid })),
    ...VIAS.map((via): Phase => ({ at: 'foodLookup', gtin14: GTIN14, via })),
    ...[null, ...RAKAAT_COUNTS].map((intended): Phase => ({ at: 'prayerStart', intended })),
    ...RAKAAT_COUNTS.flatMap((intended) => [0, 0.5, 1].map((progress): Phase => ({ at: 'prayerLoading', intended, progress }))),
    ...RAKAAT_COUNTS.flatMap((intended) =>
      ([0, 1, 2, 3, 4] as const).flatMap((met) =>
        ([null, 'sideways', 'light'] as const).flatMap((hint) => FLAGS.map((fresh): Phase => ({ at: 'prayerFraming', intended, met, hint, fresh }))),
      ),
    ),
    ...RAKAAT_COUNTS.flatMap((intended) => FLAGS.map((fresh): Phase => ({ at: 'prayerWatch', intended, fresh }))),
    ...[null, 0, 40, -170].flatMap((deltaDeg) =>
      FLAGS.flatMap((trusted) => FLAGS.flatMap((windowed) => FLAGS.map((fresh): Phase => ({ at: 'qiblaFind', deltaDeg, trusted, windowed, fresh })))),
    ),
    ...COMPANION_TABS.flatMap((tab) =>
      ([null, ...COMPANION_OUTCOMES] as const).map((outcome): Phase => ({ at: 'companion', tab, outcome })),
    ),
  ];
}

/** An app state at a phase. The voice is on, so the ear control is part of what is checked. */
export function stateAt(phase: Phase, review = false): AppState {
  return { ...initialState('en'), review, voice: { en: true, ms: true }, phase };
}

/** Every phase of the app for one ruleset, with and without review. */
export function everyState(ruleset: Ruleset): readonly AppState[] {
  const fixed = fixedPhases().map((phase) => stateAt(phase));
  const perMode = FLAGS.flatMap((review) => {
    const found = reached(ruleset, review);
    const phases: readonly Phase[] = [
      ...verdictPhases(found),
      ...questionPhases(found),
      ...sealedPhases(found),
      ...sourcePhases(ruleset, found),
      ...handoverPhases(),
    ];
    return phases.map((phase) => stateAt(phase, review));
  });
  return distinct([...fixed, ...perMode]);
}

export const BOTH: readonly Lang[] = ['en', 'ms'];

interface Stdout {
  readonly process?: { readonly stdout?: { write(text: string): unknown } };
}

/**
 * Prints a gate marker of spec section 10 straight to stdout: the reporter Vitest picks inside
 * an agent session drops the console output of a passing test.
 */
export function mark(line: string): void {
  const stream = (globalThis as Stdout).process?.stdout;
  if (stream === undefined) throw new Error(`There is no stdout to print the gate marker on: ${line}`);
  stream.write(`${line}\n`);
}

/** One state of the app, described in one language against one ruleset. */
export interface Case {
  readonly ruleset: Ruleset;
  readonly state: AppState;
  readonly lang: Lang;
  readonly model: ScreenModel;
}

/** Every state of the app for a ruleset, described in both languages. */
export function casesOf(ruleset: Ruleset): readonly Case[] {
  return everyState(ruleset).flatMap((state) => BOTH.map((lang): Case => ({ ruleset, state, lang, model: describeScreen(state, lang, ruleset) })));
}

export const where = ({ state, lang, model }: Case): string => `${model.screen} ${lang} ${JSON.stringify(state.phase)}`;

/**
 * Throws with a message that is built only when needed: a law is checked over tens of
 * thousands of strings, and a message per check would cost more than the check.
 */
export function must(holds: boolean, message: () => string): void {
  if (!holds) throw new Error(message());
}

/** The entry a model is about, when it is about one. */
export function entryIdOf(model: ScreenModel, state: AppState): Entry['id'] | null {
  if (model.layout === 'verdict') return model.entryId;
  if (model.layout === 'handover') return 'notice.handover';
  if (model.layout === 'sealed') return state.phase.at === 'sealed' ? (state.phase.decision?.entryId ?? null) : null;
  if (model.layout === 'source' && model.topic === 'entry' && state.phase.at === 'source' && state.phase.topic.kind === 'entry') return state.phase.topic.id;
  return null;
}
