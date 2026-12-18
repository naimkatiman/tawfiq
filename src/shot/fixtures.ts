/**
 * `stateForSlug(slug)`: the `AppState` of every shot of spec section 5, written down by hand so
 * a screen can be rendered with no storage, no camera and no sensor behind it.
 *
 * The spec's shot list is 26 screen states, three variants that are not screens of their own
 * (S06b, S12b, S14b) and two Malay stills. The mid-fire frames F01 to F03 reuse a slug at an
 * earlier `t`. Each state is one the machine can reach, so `describeScreen` renders what a
 * person would see. Only the keys of the guard store are made up.
 */
import {
  UNFILMED_PRAYER,
  SLUGS,
  initialState,
  type AppState,
  type FoodCannotDecision,
  type KeyedFoodDoubt,
  type Lang,
  type Phase,
  type PhaseOf,
  type PrayerDoubt,
  type QiblaDoubt,
  type ResultDecision,
  type ResultEntryId,
  type ScreenSlug,
  type WindowCannotDecision,
} from '../contract';

/** The record data a food shot shows: the product name and the ingredient the record lists. */
export interface FoodFixture {
  readonly name: string;
  readonly item: string;
}

/**
 * Real-looking record text. The first is the default of every shot. The layout pass renders
 * every state with the longest one so a name or an ingredient that wraps badly shows up there.
 */
export const FOOD_FIXTURES: readonly FoodFixture[] = [
  { name: 'Kaya spread', item: 'lard (pork fat)' },
  { name: 'Chocolate wafer fingers', item: 'lemak babi' },
  {
    name: 'Roasted sesame and peanut crunchy spread, family size jar',
    item: 'rendered pork fat and lard from the shoulder cut',
  },
];

export const DEFAULT_FOOD_FIXTURE: FoodFixture = FOOD_FIXTURES[0] ?? { name: 'Kaya spread', item: 'lard (pork fat)' };

/** The fixture whose ingredient is longest, then whose name is. */
export function longestFoodFixture(): FoodFixture {
  return FOOD_FIXTURES.reduce((longest, next) =>
    next.item.length > longest.item.length ||
    (next.item.length === longest.item.length && next.name.length > longest.name.length)
      ? next
      : longest,
  );
}

/** The slugs that are not a screen state of their own. */
export const VARIANT_SLUGS = ['food-ask-pending', 'prayer-sure', 'qibla-aligned', 'food-stop-ms', 'food-question-ms'] as const;
export type VariantSlug = (typeof VARIANT_SLUGS)[number];

export type ShotSlug = ScreenSlug | VariantSlug;

const SCREEN_SLUGS: readonly ScreenSlug[] = Object.values(SLUGS);

/** Every slug `stateForSlug` knows, screens first in the order of section 5. */
export const SHOT_SLUGS: readonly ShotSlug[] = [...SCREEN_SLUGS, ...VARIANT_SLUGS];

export function isShotSlug(value: unknown): value is ShotSlug {
  return typeof value === 'string' && SHOT_SLUGS.some((slug) => slug === value);
}

/** Only the guard store would make a key. Any well-formed one will do for a still. */
const FOOD_KEY = 'food:5f2a9c1e04b7d3a8';
const GTIN14 = '09557318042167';
/** The time the sealed screen shows (spec S07: "4:41 pm"). */
const SEALED_AT = { hour: 16, minute: 41 } as const;

const result = (entryId: ResultEntryId, preview = false): ResultDecision => ({ type: 'verdict', entryId, preview });
const declined = (entryId: WindowCannotDecision['entryId']): WindowCannotDecision => ({
  type: 'verdict',
  entryId,
  preview: false,
});

const foodDoubt = (
  food: FoodFixture,
  observation: KeyedFoodDoubt['observation'],
  answers: KeyedFoodDoubt['answers'] = [],
): KeyedFoodDoubt => ({ check: 'food', gtin14: GTIN14, via: 'scan', name: food.name, observation, key: FOOD_KEY, answers });

const listed = (food: FoodFixture, answers: KeyedFoodDoubt['answers'] = []): KeyedFoodDoubt =>
  foodDoubt(food, { check: 'food', kind: 'prohibited_listed', item: food.item }, answers);

const prayerDoubt = (answers: PrayerDoubt['answers'] = []): PrayerDoubt => ({
  check: 'prayer',
  observation: UNFILMED_PRAYER,
  answers,
});

const qiblaDoubt = (kind: 'aligned' | 'unsettled', answers: QiblaDoubt['answers'] = []): QiblaDoubt => ({
  check: 'qibla',
  observation: { check: 'qibla', kind },
  // iOS states a figure, Android does not: the two kinds of source view both need a still.
  accuracy: kind === 'aligned' ? 'declared' : 'undeclared',
  answers,
});

const verdict = (
  doubt: PhaseOf<'verdict'>['doubt'],
  decision: PhaseOf<'verdict'>['decision'],
): PhaseOf<'verdict'> => ({ at: 'verdict', doubt, decision, form: 'first', firstMaxim: false, dimmed: false });

/** A question the person has not answered yet. The ear control shows, so the layout pass sees it. */
const asking = (doubt: PhaseOf<'question'>['doubt'], questionId: PhaseOf<'question'>['questionId']): PhaseOf<'question'> => ({
  at: 'question',
  doubt,
  questionId,
  resumed: false,
});

const stopVerdict = (food: FoodFixture): PhaseOf<'verdict'> =>
  verdict(listed(food, ['solid']), result('food.listed-prohibited'));

interface Setup {
  readonly phase: Phase;
  readonly lang?: Lang;
  /** Reviewer mode: only for a preview of an entry the block rule withholds. */
  readonly review?: boolean;
  /** Whether the phone has a local voice, which decides if the ear control draws. */
  readonly voice?: boolean;
}

type Builder = (food: FoodFixture) => Setup;

/** One builder per slug. The mapped type makes a missing slug a compile error. */
const BUILDERS: { readonly [S in ShotSlug]: Builder } = {
  home: () => ({ phase: { at: 'home' } }),
  'food-look': () => ({ phase: { at: 'foodLook', read: 'none', fresh: true } }),
  'food-question': (food) => ({ phase: asking(listed(food), 'food.q.listed'), voice: true }),
  // Section 5 S04: reviewer build only, so the entry is a preview and the state is in review mode.
  'food-proceed': (food) => ({
    phase: verdict(foodDoubt(food, { check: 'food', kind: 'mark_recorded' }, ['solid']), result('food.logo-seen', true)),
    review: true,
  }),
  'food-stop': (food) => ({ phase: stopVerdict(food) }),
  'food-ask': (food) => ({
    phase: verdict(
      foodDoubt(food, { check: 'food', kind: 'no_record', reason: 'norecord' }),
      { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'norecord' } satisfies FoodCannotDecision,
    ),
  }),
  sealed: (food) => {
    const doubt = listed(food, ['solid']);
    return { phase: { at: 'sealed', doubt, decision: result('food.listed-prohibited'), time: SEALED_AT } };
  },
  source: (food) => ({
    phase: {
      at: 'source',
      topic: { kind: 'entry', id: 'food.listed-prohibited', focus: 'top' },
      under: stopVerdict(food),
    },
  }),
  'prayer-start': () => ({ phase: { at: 'prayerStart', intended: null } }),
  'prayer-framing': () => ({ phase: { at: 'prayerFraming', intended: 4, met: 2, hint: 'sideways', fresh: true } }),
  'prayer-watch': () => ({ phase: { at: 'prayerWatch', intended: 4, fresh: true } }),
  'prayer-doubt': () => ({ phase: asking(prayerDoubt(), 'prayer.q.finished'), voice: true }),
  'prayer-result': () => ({
    phase: verdict(prayerDoubt(['solid', 'hollow']), result('prayer.doubt-after-salam')),
  }),
  // The hint and the privacy words are both up, which is the worst case for the layout pass.
  'qibla-find': () => ({ phase: { at: 'qiblaFind', deltaDeg: 40, trusted: false, windowed: false, fresh: true } }),
  'qibla-estimate': () => ({ phase: verdict(qiblaDoubt('aligned'), result('qibla.estimate')) }),
  handover: () => ({ phase: { at: 'handover', check: 'prayer' } }),
  // The second pair of lines is the longer one.
  denied: () => ({ phase: { at: 'denied', opening: { check: 'food' }, fault: 'unavailable' } }),
  consent: () => ({ phase: { at: 'consent', opening: { check: 'food' } } }),
  'qibla-question': () => ({ phase: asking(qiblaDoubt('unsettled'), 'qibla.q.tried'), voice: true }),
  'prayer-ask': () => ({ phase: verdict(prayerDoubt(['hollow']), declined('prayer.cannot')) }),
  'qibla-best': () => ({ phase: verdict(qiblaDoubt('unsettled', ['solid']), result('qibla.best-estimate')) }),
  'qibla-ask': () => ({ phase: verdict(qiblaDoubt('unsettled', ['hollow']), declined('qibla.cannot')) }),
  'prayer-loading': () => ({ phase: { at: 'prayerLoading', intended: 4, progress: 0.5 } }),
  'food-lookup': () => ({ phase: { at: 'foodLookup', gtin14: GTIN14, via: 'scan' } }),
  waiting: () => ({ phase: { at: 'waiting', opening: { check: 'qibla' } } }),
  // A failed check digit shows the second line too: the worst case for the layout pass.
  'food-type': () => ({ phase: { at: 'foodType', invalid: true } }),
  'daily-companion': () => ({ phase: { at: 'companion', tab: 'times', outcome: null } }),

  // S06b: a record that lists the item, doubted, and the second question is not shipped (L20).
  'food-ask-pending': (food) => ({
    phase: verdict(listed(food, ['hollow']), {
      type: 'verdict',
      entryId: 'food.cannot',
      preview: false,
      reason: 'pending',
    } satisfies FoodCannotDecision),
  }),
  // S12b: the second prayer question, after "After salam".
  'prayer-sure': () => ({ phase: asking(prayerDoubt(['solid']), 'prayer.q.sure'), voice: true }),
  // S14b: the heading is on the qibla, so the door faces the viewer and the hint is gone.
  'qibla-aligned': () => ({ phase: { at: 'qiblaFind', deltaDeg: 0, trusted: true, windowed: false, fresh: false } }),
  'food-stop-ms': (food) => ({ phase: stopVerdict(food), lang: 'ms' }),
  'food-question-ms': (food) => ({ phase: asking(listed(food), 'food.q.listed'), lang: 'ms', voice: true }),
};

/**
 * The app state a shot of `slug` renders. A new object on every call. `food` replaces the
 * record data a food screen shows, which the layout pass uses to try the longest phrase.
 * Throws a `RangeError` for a slug that is not in `SHOT_SLUGS`: check with `isShotSlug` first.
 */
export function stateForSlug(slug: string, food: FoodFixture = DEFAULT_FOOD_FIXTURE): AppState {
  if (!isShotSlug(slug)) throw new RangeError(`No shot state for the slug "${slug}"`);
  const setup = BUILDERS[slug](food);
  const lang = setup.lang ?? 'en';
  const voiced = setup.voice === true;
  return {
    ...initialState(lang),
    review: setup.review === true,
    voice: { en: voiced, ms: voiced },
    phase: setup.phase,
  };
}
