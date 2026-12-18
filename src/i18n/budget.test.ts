import { describe, expect, it } from 'vitest';
import { SCREEN_IDS, type ScreenId, type ScreenModel } from '../contract';
import { MODELS } from '../contract/samples.models';
import { BUDGET, countWords, countWordsIn, withinBudget } from './budget';

/** The "of N" under each screen in section 5, typed by hand from the spec. */
const SPEC_BUDGET: Readonly<Record<ScreenId, number>> = {
  S01: 6, S02: 12, S03: 24, S04: 30, S05: 30, S06: 30, S07: 32, S08: 90, S09: 6, S10: 12, S11: 4, S12: 24, S13: 30,
  S14: 12, S15: 30, S16: 52, S17: 13, S18: 12, S19: 24, S20: 30, S21: 30, S22: 30, S23: 3, S24: 4, S25: 6, S26: 12,
  S27: 90,
};

/** The "Total n" under each English screen in section 5, which includes the draft line. */
const SPEC_TOTAL: Readonly<Partial<Record<ScreenId, number>>> = {
  S01: 6, S02: 12, S03: 16, S04: 21, S05: 20, S06: 24, S07: 24, S09: 5, S10: 11, S11: 3, S12: 16, S13: 16,
  S14: 11, S15: 22, S16: 49, S17: 13, S18: 12, S19: 16, S20: 25, S21: 16, S22: 21, S23: 2, S24: 3, S25: 5, S26: 12,
};

describe('BUDGET', () => {
  it('has one entry per screen state and nothing else', () => {
    expect(Object.keys(BUDGET).sort()).toEqual([...SCREEN_IDS].sort());
  });

  it('matches section 5 for every state', () => {
    for (const id of SCREEN_IDS) expect(BUDGET[id], id).toBe(SPEC_BUDGET[id]);
  });
});

describe('countWordsIn', () => {
  it('counts whitespace tokens that hold a letter or a digit', () => {
    expect(countWordsIn('Leave it.')).toBe(2);
    expect(countWordsIn("Open Food Facts record. Not checked against JAKIM's register.")).toBe(9);
    expect(countWordsIn('4:41 pm. Nothing has changed.')).toBe(5);
  });

  it('does not count a bare separator', () => {
    expect(countWordsIn('Al-Kafi 2048 · draft')).toBe(3);
    expect(countWordsIn('Draft · sources')).toBe(2);
    expect(countWordsIn('- ... · —')).toBe(0);
  });

  it('counts a word in Arabic script and ignores extra whitespace', () => {
    expect(countWordsIn('  دَعْ   مَا  ')).toBe(2);
    expect(countWordsIn('a\n\tb')).toBe(2);
  });

  it('is zero for an empty string', () => {
    expect(countWordsIn('')).toBe(0);
    expect(countWordsIn('   ')).toBe(0);
  });

  it('leaves the record slot out, so a ruleset string counts the same with data in it', () => {
    expect(countWordsIn('Record lists {item}. On your pack?')).toBe(5);
  });
});

describe('countWords', () => {
  it('reproduces the total section 5 prints under each screen', () => {
    for (const id of SCREEN_IDS) {
      const expected = SPEC_TOTAL[id];
      if (expected !== undefined) expect(countWords(MODELS[id]), id).toBe(expected);
    }
  });

  it('keeps every sample model within the budget of its own screen', () => {
    for (const id of SCREEN_IDS) {
      expect(countWords(MODELS[id]), id).toBeLessThanOrEqual(BUDGET[id]);
      expect(withinBudget(MODELS[id]), id).toBe(true);
    }
  });

  it('leaves out record data, the language toggle and what is not drawn', () => {
    const base = MODELS.S03;
    if (base.layout !== 'question') throw new Error('S03 sample must be a question');
    const before = countWords(base);
    const noisy: ScreenModel = {
      ...base,
      subject: 'A product name of very many many words indeed',
      question: { ...base.question, item: 'lard with a long list of extra record words' },
      speak: 'Listen to the question aloud please',
      announce: 'A long line only a screen reader hears',
      top: base.top === null ? null : { ...base.top, toggle: { to: 'ms', label: 'Melayu Melayu Melayu' } },
    };
    expect(countWords(noisy)).toBe(before);
  });

  it('counts the draft line, so removing it lowers the count by its words', () => {
    const base = MODELS.S05;
    if (base.layout !== 'verdict' || base.draft === null) throw new Error('S05 sample must carry the draft line');
    const withoutDraft: ScreenModel = { ...base, draft: null };
    expect(countWords(base) - countWords(withoutDraft)).toBe(6);
  });

  it('flags a model that goes over its budget', () => {
    const base = MODELS.S01;
    if (base.layout !== 'home') throw new Error('S01 sample must be home');
    const long: ScreenModel = { ...base, sources: 'one two three four five six seven' };
    expect(withinBudget(long)).toBe(false);
  });

  it('does not change its input', () => {
    const before = JSON.stringify(MODELS.S08);
    countWords(MODELS.S08);
    expect(JSON.stringify(MODELS.S08)).toBe(before);
  });
});
