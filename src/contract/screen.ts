/**
 * The 26 screen states of spec section 5: their ids, their shot slugs, the layout each one
 * uses, and the screen a decision lands on.
 */
import type { EntryId, QuestionId } from './ids';
import { memberOf } from './member';

export const SCREEN_IDS = [
  'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'S12', 'S13',
  'S14', 'S15', 'S16', 'S17', 'S18', 'S19', 'S20', 'S21', 'S22', 'S23', 'S24', 'S25', 'S26', 'S27',
] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

export const isScreenId = memberOf(SCREEN_IDS);

/**
 * The slug of `?shot=<slug>`. The shot variants that are not screen states of their own
 * (`food-ask-pending`, `prayer-sure`, the Malay stills, the mid-fire frames) belong to the
 * shot leaf, which maps each to one of these screens.
 */
export const SLUGS = {
  S01: 'home',
  S02: 'food-look',
  S03: 'food-question',
  S04: 'food-proceed',
  S05: 'food-stop',
  S06: 'food-ask',
  S07: 'sealed',
  S08: 'source',
  S09: 'prayer-start',
  S10: 'prayer-framing',
  S11: 'prayer-watch',
  S12: 'prayer-doubt',
  S13: 'prayer-result',
  S14: 'qibla-find',
  S15: 'qibla-estimate',
  S16: 'handover',
  S17: 'denied',
  S18: 'consent',
  S19: 'qibla-question',
  S20: 'prayer-ask',
  S21: 'qibla-best',
  S22: 'qibla-ask',
  S23: 'prayer-loading',
  S24: 'food-lookup',
  S25: 'waiting',
  S26: 'food-type',
  S27: 'daily-companion',
} as const satisfies Readonly<Record<ScreenId, string>>;
export type ScreenSlug = (typeof SLUGS)[ScreenId];

export function screenOfSlug(slug: string): ScreenId | null {
  return SCREEN_IDS.find((id) => SLUGS[id] === slug) ?? null;
}

/**
 * Which arrangement of the shared frame a screen uses. `verdict` is frame V and `question`
 * is frame Q. `sense` is an instrument at work: one instruction and at most a hint, a note
 * and a link. `gate` is one message and at most two actions.
 */
export const LAYOUT = {
  S01: 'home',
  S02: 'sense',
  S03: 'question',
  S04: 'verdict',
  S05: 'verdict',
  S06: 'verdict',
  S07: 'sealed',
  S08: 'source',
  S09: 'start',
  S10: 'sense',
  S11: 'watch',
  S12: 'question',
  S13: 'verdict',
  S14: 'sense',
  S15: 'verdict',
  S16: 'handover',
  S17: 'gate',
  S18: 'gate',
  S19: 'question',
  S20: 'verdict',
  S21: 'verdict',
  S22: 'verdict',
  S23: 'sense',
  S24: 'sense',
  S25: 'gate',
  S26: 'type',
  S27: 'companion',
} as const satisfies Readonly<Record<ScreenId, string>>;
export type Layout = (typeof LAYOUT)[ScreenId];

export const LAYOUTS = [
  'home',
  'sense',
  'question',
  'verdict',
  'sealed',
  'source',
  'start',
  'watch',
  'handover',
  'gate',
  'type',
  'companion',
] as const satisfies readonly Layout[];

/** The screens that use a layout, read off `LAYOUT` so the two cannot disagree. */
export type ScreenIn<L extends Layout> = { [S in ScreenId]: (typeof LAYOUT)[S] extends L ? S : never }[ScreenId];

/**
 * The screen whose strings section 5 lists for each entry. It follows the entry's kind
 * (proceed, stop, ask), which the ruleset file states again as data. The ruleset leaf's
 * tests hold the two together.
 */
export const VERDICT_SCREEN: Readonly<Record<EntryId, ScreenIn<'verdict'>>> = {
  'food.listed-prohibited': 'S05',
  'food.real-doubt': 'S05',
  'food.logo-seen': 'S04',
  'food.only-a-thought': 'S04',
  'food.cannot': 'S06',
  'prayer.doubt-after-salam': 'S13',
  'prayer.cannot': 'S20',
  'qibla.estimate': 'S15',
  'qibla.best-estimate': 'S21',
  'qibla.cannot': 'S22',
};

/** Both prayer questions share S12: the second is the shot variant S12b. */
export const QUESTION_SCREEN: Readonly<Record<QuestionId, ScreenIn<'question'>>> = {
  'food.q.listed': 'S03',
  'food.q.logo': 'S03',
  'food.q.doubt': 'S03',
  'prayer.q.finished': 'S12',
  'prayer.q.sure': 'S12',
  'qibla.q.tried': 'S19',
};
