import { describe, expect, it } from 'vitest';
import {
  ENTRY_CHECK,
  SLUGS,
  VERDICT_SCREEN,
  isSealRecord,
  isSealableDoubt,
  isVerdictDecision,
  screenOf,
  screenOfSlug,
  type AppState,
  type Phase,
  type PhaseOf,
} from '../contract';
import {
  DEFAULT_FOOD_FIXTURE,
  FOOD_FIXTURES,
  SHOT_SLUGS,
  VARIANT_SLUGS,
  isShotSlug,
  longestFoodFixture,
  stateForSlug,
} from './fixtures';

/** The 27 screen slugs (26 v1 screens + S27 daily-companion), written out so the test does not read them from the code it checks. */
const SCREEN_SLUGS = [
  'home', 'food-look', 'food-question', 'food-proceed', 'food-stop', 'food-ask', 'sealed', 'source',
  'prayer-start', 'prayer-framing', 'prayer-watch', 'prayer-doubt', 'prayer-result', 'qibla-find',
  'qibla-estimate', 'handover', 'denied', 'consent', 'qibla-question', 'prayer-ask', 'qibla-best',
  'qibla-ask', 'prayer-loading', 'food-lookup', 'waiting', 'food-type', 'daily-companion',
] as const;

const phaseOf = <A extends Phase['at']>(state: AppState, at: A): PhaseOf<A> => {
  if (state.phase.at !== at) throw new Error(`expected ${at}, got ${state.phase.at}`);
  return state.phase as PhaseOf<A>;
};

describe('the slug list', () => {
  it('holds the 27 screens, then the five variants of section 5', () => {
    expect(SHOT_SLUGS).toHaveLength(32);
    expect([...SHOT_SLUGS].sort()).toEqual([...SCREEN_SLUGS, ...VARIANT_SLUGS].sort());
    expect(new Set(SHOT_SLUGS).size).toBe(32);
    expect([...VARIANT_SLUGS].sort()).toEqual(
      ['food-ask-pending', 'food-question-ms', 'food-stop-ms', 'prayer-sure', 'qibla-aligned'].sort(),
    );
  });

  it('agrees with the contract on which slugs are screens', () => {
    expect(Object.values(SLUGS).sort()).toEqual([...SCREEN_SLUGS].sort());
  });

  it('knows its own slugs and nothing else', () => {
    for (const slug of SHOT_SLUGS) expect(isShotSlug(slug)).toBe(true);
    for (const other of ['', 'Home', 'S05', 'food-stop-', 'toString', '__proto__', 'constructor', 'boot']) {
      expect(isShotSlug(other)).toBe(false);
    }
    expect(isShotSlug(42)).toBe(false);
    expect(isShotSlug(null)).toBe(false);
  });

  it('throws a RangeError for an unknown slug, never an inherited property', () => {
    expect(() => stateForSlug('nope')).toThrow(RangeError);
    expect(() => stateForSlug('constructor')).toThrow(RangeError);
    expect(() => stateForSlug('__proto__')).toThrow(RangeError);
  });
});

describe('stateForSlug', () => {
  it.each(SCREEN_SLUGS)('puts %s on the screen of that slug', (slug) => {
    const state = stateForSlug(slug);
    const expected = screenOfSlug(slug);
    expect(expected).not.toBeNull();
    expect(screenOf(state.phase)).toBe(expected);
    expect(state.lang).toBe('en');
  });

  it('puts each variant on the screen section 5 gives it', () => {
    expect(screenOf(stateForSlug('food-ask-pending').phase)).toBe('S06');
    expect(screenOf(stateForSlug('prayer-sure').phase)).toBe('S12');
    expect(screenOf(stateForSlug('qibla-aligned').phase)).toBe('S14');
    expect(screenOf(stateForSlug('food-stop-ms').phase)).toBe('S05');
    expect(screenOf(stateForSlug('food-question-ms').phase)).toBe('S03');
  });

  it('shows the Malay stills in Malay and nothing else in Malay', () => {
    for (const slug of SHOT_SLUGS) {
      expect(stateForSlug(slug).lang).toBe(slug.endsWith('-ms') ? 'ms' : 'en');
    }
  });

  it('builds a new object on every call', () => {
    for (const slug of SHOT_SLUGS) {
      const first = stateForSlug(slug);
      const second = stateForSlug(slug);
      expect(second).toEqual(first);
      expect(second).not.toBe(first);
      expect(second.phase).not.toBe(first.phase);
    }
  });
});

describe('the verdict shots', () => {
  const verdictSlugs = SHOT_SLUGS.filter((slug) => stateForSlug(slug).phase.at === 'verdict');

  it('covers every verdict screen of section 5', () => {
    const screens = verdictSlugs.map((slug) => screenOf(stateForSlug(slug).phase));
    for (const screen of ['S04', 'S05', 'S06', 'S13', 'S15', 'S20', 'S21', 'S22']) expect(screens).toContain(screen);
  });

  it.each(verdictSlugs)('%s is a verdict the contract accepts, for the check of its doubt', (slug) => {
    const { doubt, decision } = phaseOf(stateForSlug(slug), 'verdict');
    expect(isVerdictDecision(decision)).toBe(true);
    expect(ENTRY_CHECK[decision.entryId]).toBe(doubt.check);
    expect(VERDICT_SCREEN[decision.entryId]).toBe(screenOf(stateForSlug(slug).phase));
  });

  it.each(verdictSlugs)('%s respects L4: a stop follows a solid answer and a proceed follows an answer', (slug) => {
    const { doubt, decision } = phaseOf(stateForSlug(slug), 'verdict');
    const last = doubt.answers[doubt.answers.length - 1];
    if (decision.entryId === 'food.listed-prohibited' || decision.entryId === 'food.real-doubt') {
      expect(last).toBe('solid');
    }
    if (decision.entryId === 'food.logo-seen' || decision.entryId === 'prayer.doubt-after-salam') {
      expect(doubt.answers.length).toBeGreaterThanOrEqual(1);
    }
    if (decision.entryId === 'qibla.estimate') expect(doubt.answers).toEqual([]);
  });

  it('puts the S04 preview, and only that one, in reviewer mode', () => {
    const preview = stateForSlug('food-proceed');
    expect(preview.review).toBe(true);
    expect(phaseOf(preview, 'verdict').decision.preview).toBe(true);
    for (const slug of SHOT_SLUGS) {
      if (slug === 'food-proceed') continue;
      const state = stateForSlug(slug);
      expect(state.review).toBe(false);
      if (state.phase.at === 'verdict') expect(state.phase.decision.preview).toBe(false);
    }
  });

  it('gives S06 the record reason and S06b the pending one', () => {
    expect(phaseOf(stateForSlug('food-ask'), 'verdict').decision).toMatchObject({ entryId: 'food.cannot', reason: 'norecord' });
    expect(phaseOf(stateForSlug('food-ask-pending'), 'verdict').decision).toMatchObject({
      entryId: 'food.cannot',
      reason: 'pending',
    });
  });

  it('fires no verdict in the sealed form and none already dimmed', () => {
    for (const slug of verdictSlugs) {
      const { form, dimmed, firstMaxim } = phaseOf(stateForSlug(slug), 'verdict');
      expect(form).toBe('first');
      expect(dimmed).toBe(false);
      expect(firstMaxim).toBe(false);
    }
  });
});

describe('the question shots', () => {
  it('asks the question each slug names', () => {
    expect(phaseOf(stateForSlug('food-question'), 'question').questionId).toBe('food.q.listed');
    expect(phaseOf(stateForSlug('prayer-doubt'), 'question').questionId).toBe('prayer.q.finished');
    expect(phaseOf(stateForSlug('prayer-sure'), 'question').questionId).toBe('prayer.q.sure');
    expect(phaseOf(stateForSlug('qibla-question'), 'question').questionId).toBe('qibla.q.tried');
  });

  it('gives the second prayer question the answer that leads to it', () => {
    expect(phaseOf(stateForSlug('prayer-doubt'), 'question').doubt.answers).toEqual([]);
    expect(phaseOf(stateForSlug('prayer-sure'), 'question').doubt.answers).toEqual(['solid']);
  });

  it('is never a resumed question', () => {
    for (const slug of SHOT_SLUGS) {
      const { phase } = stateForSlug(slug);
      if (phase.at === 'question') expect(phase.resumed).toBe(false);
    }
  });

  it('has a local voice on every question, so the ear control is in the layout pass', () => {
    for (const slug of SHOT_SLUGS) {
      const state = stateForSlug(slug);
      if (state.phase.at === 'question') expect(state.voice).toEqual({ en: true, ms: true });
      else expect(state.voice).toEqual({ en: false, ms: false });
    }
  });
});

describe('the sealed and source shots', () => {
  it('seals a pair the guard store would accept, at 4:41 pm', () => {
    const phase = phaseOf(stateForSlug('sealed'), 'sealed');
    expect(isSealRecord({ doubt: phase.doubt, decision: phase.decision })).toBe(true);
    expect(phase.time).toEqual({ hour: 16, minute: 41 });
  });

  it('opens the source view over the stop verdict of its own entry', () => {
    const { topic, under } = phaseOf(stateForSlug('source'), 'source');
    expect(topic).toEqual({ kind: 'entry', id: 'food.listed-prohibited', focus: 'top' });
    expect(under.at).toBe('verdict');
    if (under.at === 'verdict') expect(under.decision.entryId).toBe('food.listed-prohibited');
  });

  it('keeps every doubt a sealable doubt', () => {
    for (const slug of SHOT_SLUGS) {
      const { phase } = stateForSlug(slug);
      if (phase.at === 'question' || phase.at === 'verdict' || phase.at === 'sealed') {
        expect(isSealableDoubt(phase.doubt)).toBe(true);
      }
    }
  });
});

describe('the filmed prayer shots', () => {
  it('has the four states of the filmed path', () => {
    expect(phaseOf(stateForSlug('prayer-start'), 'prayerStart').intended).toBeNull();
    expect(phaseOf(stateForSlug('prayer-framing'), 'prayerFraming')).toMatchObject({ intended: 4, met: 2, hint: 'sideways', fresh: true });
    expect(phaseOf(stateForSlug('prayer-watch'), 'prayerWatch')).toMatchObject({ intended: 4, fresh: true });
    const loading = phaseOf(stateForSlug('prayer-loading'), 'prayerLoading');
    expect(loading.intended).toBe(4);
    expect(loading.progress).toBeGreaterThan(0);
    expect(loading.progress).toBeLessThan(1);
  });
});

describe('the qibla shots', () => {
  it('shows the finding screen with the hint, off the qibla', () => {
    const find = phaseOf(stateForSlug('qibla-find'), 'qiblaFind');
    expect(find.trusted).toBe(false);
    expect(find.fresh).toBe(true);
    expect(find.deltaDeg).not.toBeNull();
    // Section 4.1 says the dial view is checked at yaw 0, 40 and 85.
    expect(Math.abs(find.deltaDeg ?? 0)).toBe(40);
  });

  it('shows S14b with the heading inside the 5 degree alignment band and a trusted compass', () => {
    const aligned = phaseOf(stateForSlug('qibla-aligned'), 'qiblaFind');
    expect(Math.abs(aligned.deltaDeg ?? 99)).toBeLessThanOrEqual(5);
    expect(aligned.trusted).toBe(true);
    expect(aligned.windowed).toBe(false);
  });

  it('shows the estimate as a doubt the phone aligned, with no answer from the person', () => {
    const { doubt } = phaseOf(stateForSlug('qibla-estimate'), 'verdict');
    expect(doubt.check).toBe('qibla');
    expect(doubt.answers).toEqual([]);
    expect(doubt.observation).toEqual({ check: 'qibla', kind: 'aligned' });
  });
});

describe('the record data of a food shot', () => {
  it('uses the first fixture as the default', () => {
    expect(DEFAULT_FOOD_FIXTURE).toBe(FOOD_FIXTURES[0]);
  });

  it('finds the longest ingredient, and the longest name among equals', () => {
    const longest = longestFoodFixture();
    for (const fixture of FOOD_FIXTURES) expect(longest.item.length).toBeGreaterThanOrEqual(fixture.item.length);
    expect(longest.item.length).toBeGreaterThan(DEFAULT_FOOD_FIXTURE.item.length);
  });

  it('carries the ingredient and the name into the question and into the sealed doubt', () => {
    const food = { name: 'Test spread', item: 'porcine gelatine' };
    const question = phaseOf(stateForSlug('food-question', food), 'question');
    expect(question.doubt).toMatchObject({ check: 'food', name: 'Test spread' });
    expect(question.doubt.observation).toEqual({ check: 'food', kind: 'prohibited_listed', item: 'porcine gelatine' });
    const sealed = phaseOf(stateForSlug('sealed', food), 'sealed');
    expect(sealed.doubt.observation).toMatchObject({ item: 'porcine gelatine' });
  });

  it('changes nothing on a slug that shows no record', () => {
    expect(stateForSlug('home', longestFoodFixture())).toEqual(stateForSlug('home'));
    expect(stateForSlug('prayer-result', longestFoodFixture())).toEqual(stateForSlug('prayer-result'));
  });

  it('holds no digit and no percent sign, which L15 keeps out of app strings', () => {
    for (const { item, name } of FOOD_FIXTURES) expect(`${item}${name}`).not.toMatch(/[\d%°]/);
  });
});
