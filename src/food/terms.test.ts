import { describe, expect, it } from 'vitest';
import { GELATINE_TERMS, HALAL_LABEL, INGREDIENTS_COMPLETED, PORK_TERMS, SOURCE_WORDS } from './terms';

/** The lists as spec section 6.1 writes them. A word that is not in the spec is not in the app. */
const SPEC_PORK = ['pork', 'porcine', 'swine', 'lard', 'babi', 'lemak babi', 'khinzir'];
const SPEC_SOURCE_ONLY = ['bovine', 'beef', 'fish', 'halal', 'lembu', 'ikan'];
const SPEC_GELATINE = ['gelatine', 'gelatin', 'gelatina'];

const sorted = (list: readonly string[]): string[] => [...list].sort();

describe('the hand-written word lists', () => {
  it('hold exactly the pork terms of the spec', () => {
    expect(sorted(PORK_TERMS)).toEqual(sorted(SPEC_PORK));
  });

  it('leave out ham and bacon, and every alcohol term', () => {
    for (const cut of ['ham', 'bacon', 'alcohol', 'ethanol', 'wine', 'rum', 'arak']) {
      expect(PORK_TERMS).not.toContain(cut);
      expect(SOURCE_WORDS).not.toContain(cut);
    }
  });

  it('hold exactly the source words of the spec, pork terms included', () => {
    expect(sorted(SOURCE_WORDS)).toEqual(sorted([...SPEC_SOURCE_ONLY, ...SPEC_PORK]));
  });

  it('hold exactly the three spellings of gelatine', () => {
    expect(sorted(GELATINE_TERMS)).toEqual(sorted(SPEC_GELATINE));
  });

  it('are lower case, trimmed and free of duplicates, so matching can compare folded words', () => {
    for (const list of [PORK_TERMS, SOURCE_WORDS, GELATINE_TERMS]) {
      expect(new Set(list).size).toBe(list.length);
      for (const term of list) {
        expect(term).toBe(term.toLowerCase().trim());
        expect(term).toMatch(/^[a-z]+( [a-z]+)*$/);
      }
    }
  });

  it('name the two record tags the classifier reads', () => {
    expect(HALAL_LABEL).toBe('en:halal');
    expect(INGREDIENTS_COMPLETED).toBe('en:ingredients-completed');
  });
});
