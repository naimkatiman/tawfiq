/**
 * Gate G07: word budgets in both languages, and no em dash (L17).
 *
 * The budgets are the "of N" figures of spec section 5, held in `src/i18n/budget.ts`. This
 * file enumerates what the gate names: every entry on frame V the first time, later and as a
 * preview, every question on frame Q, every reason on S06, S07 for every entry, the source
 * view of every entry and notice, and every fixed screen in every variant. It does so on the
 * ruleset as it ships and on the ruleset of the day every entry is signed, which is the day
 * the longest maxim line reaches a screen.
 */
import { describe, expect, it } from 'vitest';
import { REASONS, SCREEN_IDS, textsOf, type Lang, type Ruleset, type ScreenId, type ScreenModel } from '../contract';
import { BUDGET, countWords } from '../i18n/budget';
import { RULESET, RULESET_FOR_USERS } from '../ruleset/ruleset';
import { FOOD_FIXTURES, SHOT_SLUGS, stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { BOTH, everyState, finished, mark, signAll } from './support';

interface Counted {
  readonly model: ScreenModel;
  readonly lang: Lang;
  readonly words: number;
  readonly review: boolean;
  readonly label: string;
}

const EM_DASH = String.fromCharCode(0x2014);

function count(ruleset: Ruleset, name: string): readonly Counted[] {
  return everyState(ruleset).flatMap((state) =>
    BOTH.map((lang): Counted => {
      const model = describeScreen(state, lang, ruleset);
      return { model, lang, words: countWords(model), review: state.review, label: `${name} ${model.screen} ${lang} ${JSON.stringify(state.phase)}` };
    }),
  );
}

/** The shot fixtures as well, each with every record phrase the fixtures hold. */
function shots(): readonly Counted[] {
  return SHOT_SLUGS.flatMap((slug) =>
    FOOD_FIXTURES.flatMap((food) =>
      BOTH.map((lang): Counted => {
        const state = stateForSlug(slug, food);
        const model = describeScreen(state, lang, RULESET);
        return { model, lang, words: countWords(model), review: state.review, label: `shot ${slug} ${lang}` };
      }),
    ),
  );
}

const TODAY = count(RULESET, 'today');
const SIGNED = count(finished(RULESET), 'signed');
/** Signed by a scholar while the strings still wait for their approver: the draft line is still up. */
const SIGNED_DRAFT = count(signAll(RULESET), 'signed, unapproved');
const USERS = count(RULESET_FOR_USERS, 'users');
const ALL: readonly Counted[] = [...TODAY, ...SIGNED, ...SIGNED_DRAFT, ...USERS, ...shots()];

/** How much of its budget a model uses. A screen with no words uses none of it, whatever its ceiling: S23's is 0. */
const ratio = (item: Counted): number => (item.words === 0 ? 0 : item.words / BUDGET[item.model.screen]);

describe('G07: word budgets', () => {
  it('covers every screen state in both languages', () => {
    for (const lang of BOTH) {
      expect([...new Set(ALL.filter((item) => item.lang === lang).map((item) => item.model.screen))].sort()).toEqual([...SCREEN_IDS].sort());
    }
  });

  it('covers every entry on frame V the first time, later and as a preview', () => {
    const verdicts = (items: readonly Counted[], pick: (model: Extract<ScreenModel, { layout: 'verdict' }>) => boolean): readonly string[] =>
      [...new Set(items.flatMap(({ model }) => (model.layout === 'verdict' && pick(model) ? [model.entryId] : [])))].sort();
    const every = RULESET.entries.map((entry) => entry.id).sort();
    expect(verdicts(SIGNED, () => true)).toEqual(every);
    expect(verdicts(SIGNED, (model) => model.dock?.kind === 'maxim')).toEqual(['food.real-doubt']);
    expect(verdicts(TODAY, (model) => model.preview)).toEqual(['food.logo-seen', 'food.only-a-thought', 'food.real-doubt']);
    expect(verdicts(TODAY, (model) => !model.preview)).toEqual(RULESET_FOR_USERS.entries.map((entry) => entry.id).sort());
  });

  it('covers every question, every reason on S06, and S07 and S08 for every entry', () => {
    const questions = new Set(TODAY.flatMap(({ model }) => (model.layout === 'question' ? [model.questionId] : [])));
    expect(questions.size).toBe(RULESET.questions.length);
    const reasons = new Set(TODAY.flatMap(({ model, lang }) => (lang === 'en' && model.screen === 'S06' && model.layout === 'verdict' ? [model.rest] : [])));
    expect(reasons.size).toBe(REASONS.length);
    const chips = (screen: ScreenId): number => new Set(SIGNED.flatMap(({ model }) => (model.screen === screen && 'chip' in model && model.chip !== null ? [model.chip.text] : []))).size;
    // Two entries may share a first source, so the chips are counted, not the ids: at least six differ.
    expect(chips('S07')).toBeGreaterThanOrEqual(6);
    const sources = SIGNED.filter(({ model }) => model.layout === 'source' && model.topic === 'entry');
    expect(sources.length).toBeGreaterThanOrEqual(2 * (RULESET.entries.length + RULESET.notices.length));
  });

  it('keeps every model within the budget of its own screen', () => {
    const over = ALL.filter((item) => item.words > BUDGET[item.model.screen]);
    expect(over.map((item) => `${item.label}: ${item.words}/${BUDGET[item.model.screen]}`)).toEqual([]);
  });

  it('reproduces the totals section 5 prints for the English screens of today, less the lines the door acts out', () => {
    // "Total n" as printed under each screen, typed from the spec. S07 is its "at most 24 today".
    const stated: Readonly<Partial<Record<ScreenId, number>>> = {
      S01: 5, S02: 12, S03: 16, S05: 20, S06: 24, S07: 24, S09: 5, S10: 11, S11: 3, S12: 16, S13: 16,
      S14: 11, S15: 22, S16: 49, S17: 13, S18: 12, S19: 16, S20: 25, S21: 16, S22: 21, S23: 2, S24: 3, S25: 5, S26: 12,
    };
    // Since then the door has taken a line over on these screens (17 Dec 2026): the most each one shows now.
    const leftByTheDoor: Readonly<Partial<Record<ScreenId, number>>> = {
      S23: 0,
      S24: 0,
    };
    const users = USERS.filter((item) => item.lang === 'en' && !item.review);
    for (const id of SCREEN_IDS) {
      const expected = leftByTheDoor[id] ?? stated[id];
      if (expected === undefined) continue;
      const worst = Math.max(...users.filter((item) => item.model.screen === id).map((item) => item.words));
      expect(worst, id).toBe(expected);
      // A ceiling the door lowered is the count itself, so one more word on that screen fails the budget.
      if (leftByTheDoor[id] !== undefined) expect(BUDGET[id], id).toBe(expected);
    }
  });

  it('counts the review screens as section 5 does: the S04 preview at 21, the S05 preview at 20, S03 at 17', () => {
    const worst = (items: readonly Counted[], entryId: string): number =>
      Math.max(...items.filter((item) => item.lang === 'en' && item.model.layout === 'verdict' && item.model.entryId === entryId).map((item) => item.words));
    expect(worst(TODAY, 'food.logo-seen')).toBe(21);
    expect(worst(TODAY, 'food.real-doubt')).toBe(20);
    // Section 5 says "its 13-word hadith line makes 27 of 30". The line as sunnah.com displays it
    // has 14 words ("Leave what makes you in doubt for what does not make you in doubt."), so 28.
    expect(worst(SIGNED_DRAFT, 'food.real-doubt')).toBe(2 + 2 + 14 + 3 + 1 + 6);
    expect(Math.max(...TODAY.filter((item) => item.lang === 'en' && item.model.screen === 'S03').map((item) => item.words))).toBe(17);
  });

  it('holds no em dash in any string of any model', () => {
    const found: string[] = [];
    for (const item of ALL) {
      for (const entry of textsOf(item.model)) {
        if (entry.text.includes(EM_DASH)) found.push(`${item.label} ${entry.slot}`);
      }
    }
    expect(found).toEqual([]);
  });

  it('prints the gate marker', () => {
    const distinct = (lang: Lang): number => new Set(ALL.filter((item) => item.lang === lang).map((item) => JSON.stringify(item.model))).size;
    const worst = ALL.reduce((most, item) => (ratio(item) > ratio(most) ? item : most));
    expect(worst.words).toBeLessThanOrEqual(BUDGET[worst.model.screen]);
    expect(distinct('ms')).toBe(distinct('en'));
    mark(`words ok: ${distinct('en')} models x 2 languages, worst ${worst.model.screen} ${worst.words}/${BUDGET[worst.model.screen]}`);
  });
});
