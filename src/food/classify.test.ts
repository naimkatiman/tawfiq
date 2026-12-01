import { describe, expect, it } from 'vitest';
import { isFoodObservation, type FoodFact, type FoodObservation } from '../contract';
import { ITEM_MAX_CHARS, classifyFood, productName, type LookupResult } from './classify';
import type { FoodRecord } from './normalize';
import { GELATINE_TERMS, PORK_TERMS, SOURCE_WORDS } from './terms';

const COMPLETE = ['en:complete', 'en:ingredients-completed'];

/** A named record with a finished ingredient list and nothing in it to flag. */
function record(change: Partial<FoodRecord> = {}): FoodRecord {
  return {
    code: '4006381333931',
    name: 'Example product',
    brands: 'Example',
    ingredients: ['Sugar, wheat flour, palm oil, salt'],
    labels: [],
    states: COMPLETE,
    ...change,
  };
}

const found = (change: Partial<FoodRecord> = {}): LookupResult => ({ status: 'found', record: record(change) });
/** A found record whose one ingredient text is `text`. */
const listing = (text: string, change: Partial<FoodRecord> = {}): LookupResult => found({ ingredients: [text], ...change });
const classifyText = (text: string): FoodObservation => classifyFood(listing(text));

const FAILED: FoodObservation = { check: 'food', kind: 'lookup_failed' };
const NO_RECORD: FoodObservation = { check: 'food', kind: 'no_record', reason: 'norecord' };
const INCOMPLETE: FoodObservation = { check: 'food', kind: 'no_record', reason: 'incomplete' };
const MARKED: FoodObservation = { check: 'food', kind: 'mark_recorded' };
const CLEAN: FoodObservation = { check: 'food', kind: 'nothing_flagged' };
const listed = (item: string): FoodObservation => ({ check: 'food', kind: 'prohibited_listed', item });
const unstated = (item: string): FoodObservation => ({ check: 'food', kind: 'unstated_source', item });

describe('classifyFood: lookups with nothing to read', () => {
  it('gives lookup_failed for a failed lookup', () => {
    expect(classifyFood({ status: 'failed' })).toEqual(FAILED);
  });

  it('gives no_record for a product that is not on record', () => {
    expect(classifyFood({ status: 'missing' })).toEqual(NO_RECORD);
  });

  it('gives no_record for a record with no product name, whatever else it holds', () => {
    expect(classifyFood(found({ name: null }))).toEqual(NO_RECORD);
    expect(classifyFood(found({ name: null, ingredients: ['pork, lard'], labels: ['en:halal'] }))).toEqual(NO_RECORD);
  });

  it('hands back a cached fact as it was classified the first time', () => {
    const facts: readonly FoodFact[] = [NO_RECORD, INCOMPLETE, MARKED, CLEAN, listed('lard'), unstated('gelatine')].filter(
      (fact): fact is FoodFact => fact.kind !== 'lookup_failed',
    );
    for (const fact of facts) {
      expect(classifyFood({ status: 'cached', fact, name: 'Example product' })).toEqual(fact);
    }
  });
});

describe('classifyFood: a listed pork term', () => {
  it('flags every term of the list as a whole word, in any letter case', () => {
    for (const term of PORK_TERMS) {
      expect(classifyText(`Sugar, ${term}, salt`), term).toEqual(listed(term));
      expect(classifyText(`Sugar, ${term.toUpperCase()} (5%), salt`), term).toEqual(listed(`${term.toUpperCase()} (5%)`));
    }
  });

  it('gives the whole ingredient as the record prints it, not the matched word', () => {
    expect(classifyText('Sugar, Glucose Syrup, Pork Gelatine (5%), Citric Acid')).toEqual(listed('Pork Gelatine (5%)'));
    expect(classifyText('Gula, daging babi cincang, garam')).toEqual(listed('daging babi cincang'));
    expect(classifyText('Tepung gandum, lemak babi, garam')).toEqual(listed('lemak babi'));
  });

  it('still catches pork ham and bacon (pork) through the word pork', () => {
    expect(classifyText('Water, pork ham, salt')).toEqual(listed('pork ham'));
    expect(classifyText('Water, bacon (pork), salt')).toEqual(listed('bacon (pork)'));
  });

  it('does not flag the fixtures that hold ham, bacon or a pork term only as part of a longer word', () => {
    const innocent = ['chicken ham', 'turkey ham', 'turkey bacon', 'beef bacon', 'graham flour', 'ayam', 'mallard duck', 'collard greens', 'lardons vegetarian', 'babirusa', 'porkless'];
    for (const item of innocent) {
      expect(classifyText(`Water, ${item}, salt`), item).toEqual(CLEAN);
      expect(classifyText(item), item).toEqual(CLEAN);
    }
  });

  it('reads through the underscores Open Food Facts puts around allergens, and does not print them', () => {
    expect(classifyText('Sugar, _pork_ fat, _milk_ powder')).toEqual(listed('pork fat'));
  });

  it('treats punctuation and digits as word boundaries', () => {
    expect(classifyText('Sugar, pork-gelatine, salt')).toEqual(listed('pork-gelatine'));
    expect(classifyText('Sugar, gelatin(babi), salt')).toEqual(listed('gelatin(babi)'));
    expect(classifyText('Sugar, E441/pork, salt')).toEqual(listed('E441/pork'));
    expect(classifyText('Sugar, 5%lard, salt')).toEqual(listed('5%lard'));
  });

  it('gives the first listed pork ingredient when there are several', () => {
    expect(classifyText('Lard, pork gelatine, swine fat')).toEqual(listed('Lard'));
  });

  it('wins over an unfinished ingredient list: what is listed is listed', () => {
    expect(classifyFood(listing('Sugar, lard', { states: ['en:ingredients-to-be-completed'] }))).toEqual(listed('lard'));
  });

  it('wins over a halal label and over gelatine', () => {
    expect(classifyFood(listing('Gelatine, lard', { labels: ['en:halal'] }))).toEqual(listed('lard'));
  });

  it('looks in every ingredient text, the product language first', () => {
    expect(classifyFood(found({ ingredients: ['Gula, lemak babi', 'Sugar, lard'] }))).toEqual(listed('lemak babi'));
    // A text in a script the lists cannot read, then its English text.
    expect(classifyFood(found({ ingredients: ['砂糖, 豚脂', 'Sugar, lard'] }))).toEqual(listed('lard'));
  });
});

describe('classifyFood: what counts as one ingredient', () => {
  it('splits on commas, semicolons, line breaks and bullets', () => {
    expect(classifyText('Sugar; pork fat; salt')).toEqual(listed('pork fat'));
    expect(classifyText('Sugar\npork fat\nsalt')).toEqual(listed('pork fat'));
    expect(classifyText('Sugar • pork fat • salt')).toEqual(listed('pork fat'));
  });

  it('does not split a number at its decimal comma', () => {
    expect(classifyText('Sugar, pork fat 12,5%, salt')).toEqual(listed('pork fat 12,5%'));
    expect(classifyText('Sugar 12,5%, lard')).toEqual(listed('lard'));
  });

  it('closes a bracket that the comma inside it cut open, and drops one it cut shut', () => {
    expect(classifyText('Flavourings (Pork Gelatine, Citric Acid), salt')).toEqual(listed('Flavourings (Pork Gelatine)'));
    expect(classifyText('Capsule [gelatine, lard], salt')).toEqual(listed('lard'));
    expect(classifyText('Filling (sugar, emulsifier (E471, lard)), salt')).toEqual(listed('lard'));
  });

  it('drops the full stop that ends the list and the white space around an ingredient', () => {
    expect(classifyText('Sugar,   lard .')).toEqual(listed('lard'));
    expect(classifyText('Sugar,\tpork   fat  ,salt.')).toEqual(listed('pork fat'));
  });

  it('never gives an empty item', () => {
    for (const text of [',,lard,,', ';lard;', '(lard)', '_lard_', 'lard']) {
      const observation = classifyText(text);
      expect(observation.kind, text).toBe('prohibited_listed');
      if (observation.kind === 'prohibited_listed') expect(observation.item.length, text).toBeGreaterThan(0);
    }
  });
});

describe('classifyFood: an entry too long for one line', () => {
  // A list typed or scanned with no separator at all is one entry as long as the list.
  const RUN_ON =
    'INGREDIENTS WHEAT FLOUR PALM OIL SUGAR SALT YEAST MILK POWDER COCOA BUTTER PORK FAT SOY LECITHIN VANILLA FLAVOUR RAISING AGENT WATER GELATINE COLOUR';

  const itemOf = (observation: FoodObservation): string =>
    observation.kind === 'prohibited_listed' || observation.kind === 'unstated_source' ? observation.item : '';

  it('gives the words around the listed term, so the person can see what is asked', () => {
    const observation = classifyText(RUN_ON);
    expect(observation.kind).toBe('prohibited_listed');
    const item = itemOf(observation);
    expect(item).toContain('PORK FAT');
    expect(item.length).toBeLessThanOrEqual(ITEM_MAX_CHARS);
    // A run of whole words, as the record prints them.
    expect(` ${RUN_ON} `).toContain(` ${item} `);
  });

  it('uses the room it has, on both sides of the term', () => {
    const item = itemOf(classifyText(RUN_ON));
    expect(item.length).toBeGreaterThan(ITEM_MAX_CHARS / 2);
    expect(item.startsWith('PORK')).toBe(false);
    expect(item.endsWith('FAT')).toBe(false);
  });

  it('does the same around gelatine', () => {
    const item = itemOf(classifyText(RUN_ON.replace('PORK FAT ', '')));
    expect(item).toContain('GELATINE');
    expect(item.length).toBeLessThanOrEqual(ITEM_MAX_CHARS);
  });

  it('keeps a term whole when it stands at either end of the entry', () => {
    const filler = 'wheat flour palm oil sugar salt yeast milk powder cocoa butter soy lecithin vanilla';
    expect(itemOf(classifyText(`lemak babi ${filler}`)).startsWith('lemak babi')).toBe(true);
    expect(itemOf(classifyText(`${filler} lemak babi`)).endsWith('lemak babi')).toBe(true);
  });

  it('leaves an entry of exactly the limit whole, and shortens one a character longer', () => {
    const atLimit = `pork ${'a'.repeat(ITEM_MAX_CHARS - 'pork '.length)}`;
    expect(atLimit).toHaveLength(ITEM_MAX_CHARS);
    expect(itemOf(classifyText(atLimit))).toBe(atLimit);
    expect(itemOf(classifyText(`${atLimit}a`))).toBe('pork');
  });

  it('cuts a single unbroken run that holds the term, as a last resort', () => {
    const item = itemOf(classifyText(`pork/${'1234567890/'.repeat(40)}`));
    expect(item.startsWith('pork/')).toBe(true);
    expect(item.length).toBeLessThanOrEqual(ITEM_MAX_CHARS);
  });

  it('gives the same item for the same entry every time, since the doubt key is built from it', () => {
    expect(classifyText(RUN_ON)).toEqual(classifyText(RUN_ON));
  });
});

describe('classifyFood: an unfinished ingredient list', () => {
  it('gives no_record with reason incomplete when the record does not mark its ingredients completed', () => {
    for (const states of [[], ['en:complete'], ['en:ingredients-to-be-completed'], ['fr:ingredients-completed']]) {
      expect(classifyFood(found({ states })), JSON.stringify(states)).toEqual(INCOMPLETE);
    }
  });

  it('comes before the halal label and the gelatine rule', () => {
    expect(classifyFood(listing('Sugar, gelatine', { states: [], labels: ['en:halal'] }))).toEqual(INCOMPLETE);
  });

  it('also covers a record that says completed and carries no ingredient text: an empty list proves nothing', () => {
    expect(classifyFood(found({ ingredients: [] }))).toEqual(INCOMPLETE);
    expect(classifyFood(found({ ingredients: [], labels: ['en:halal'] }))).toEqual(INCOMPLETE);
  });
});

describe('classifyFood: a recorded halal mark', () => {
  it('gives mark_recorded for en:halal', () => {
    expect(classifyFood(found({ labels: ['en:organic', 'en:halal'] }))).toEqual(MARKED);
  });

  it('gives mark_recorded for a label under it, read by its name', () => {
    for (const label of ['en:halal-food-authority', 'ms:halal-jakim', 'en:halal-certified']) {
      expect(classifyFood(found({ labels: [label] })), label).toEqual(MARKED);
    }
  });

  it('does not take other labels for a halal mark', () => {
    for (const label of ['en:non-halal', 'en:not-halal', 'en:halalish', 'en:kosher', 'halal', 'en:', 'en:organic']) {
      expect(classifyFood(found({ labels: [label] })), label).toEqual(CLEAN);
    }
  });

  it('comes before the gelatine rule', () => {
    expect(classifyFood(listing('Sugar, gelatine', { labels: ['en:halal'] }))).toEqual(MARKED);
  });
});

describe('classifyFood: gelatine with no stated source', () => {
  it('flags every spelling of gelatine that stands alone', () => {
    for (const term of GELATINE_TERMS) {
      expect(classifyText(`Sugar, ${term}, citric acid`), term).toEqual(unstated(term));
      expect(classifyText(`Sugar, ${term.toUpperCase()} (E441), citric acid`), term).toEqual(unstated(`${term.toUpperCase()} (E441)`));
    }
  });

  it('does not flag the fixtures that state the source', () => {
    for (const item of ['beef gelatine', 'gelatin (fish)']) {
      expect(classifyText(`Sugar, ${item}, citric acid`), item).toEqual(CLEAN);
    }
  });

  it('accepts every source word beside gelatine in the same ingredient', () => {
    const sources = SOURCE_WORDS.filter((word) => !(PORK_TERMS as readonly string[]).includes(word));
    expect(sources.length).toBeGreaterThan(0);
    for (const word of sources) {
      expect(classifyText(`Sugar, ${word} gelatine, salt`), word).toEqual(CLEAN);
      expect(classifyText(`Sugar, gelatin (${word.toUpperCase()}), salt`), word).toEqual(CLEAN);
    }
  });

  it('does not accept a source word that sits in another ingredient', () => {
    expect(classifyText('Sugar, gelatine, beef extract, fish oil')).toEqual(unstated('gelatine'));
    expect(classifyText('Capsule (gelatine, glycerol), fish oil')).toEqual(unstated('Capsule (gelatine)'));
  });

  it('flags the unsourced one when a sourced one is listed too', () => {
    expect(classifyText('Beef gelatine, sugar, gelatine')).toEqual(unstated('gelatine'));
  });

  it('matches gelatine as a whole word only', () => {
    for (const item of ['gelatinised starch', 'gelatinized starch', 'pregelatinized flour']) {
      expect(classifyText(`Sugar, ${item}, salt`), item).toEqual(CLEAN);
    }
  });

  it('lets the first text that names gelatine decide', () => {
    // The pack states the source, the English text dropped it.
    expect(classifyFood(found({ ingredients: ['Gula, gelatin lembu', 'Sugar, gelatine'] }))).toEqual(CLEAN);
    // The pack does not state it, whatever the English text adds.
    expect(classifyFood(found({ ingredients: ['Gula, gelatin', 'Sugar, beef gelatine'] }))).toEqual(unstated('gelatin'));
    // The first text has no word the lists can read.
    expect(classifyFood(found({ ingredients: ['砂糖, ゼラチン', 'Sugar, gelatine'] }))).toEqual(unstated('gelatine'));
  });
});

describe('classifyFood: nothing to flag', () => {
  it('gives nothing_flagged for a finished list with none of the words', () => {
    expect(classifyFood(found())).toEqual(CLEAN);
  });
});

describe('classifyFood: one fact, first match wins', () => {
  it('follows the order of spec section 6.1 as one rule after another is taken away', () => {
    const everything: FoodRecord = record({ name: null, ingredients: ['Gelatine, lard'], labels: ['en:halal'], states: [] });
    const steps: readonly (readonly [Partial<FoodRecord>, FoodObservation])[] = [
      [{}, NO_RECORD],
      [{ name: 'Example product' }, listed('lard')],
      [{ ingredients: ['Gelatine, sugar'] }, INCOMPLETE],
      [{ states: COMPLETE }, MARKED],
      [{ labels: [] }, unstated('Gelatine')],
      [{ ingredients: ['Beef gelatine, sugar'] }, CLEAN],
    ];
    let current = everything;
    for (const [change, expected] of steps) {
      current = { ...current, ...change };
      expect(classifyFood({ status: 'found', record: current }), JSON.stringify(change)).toEqual(expected);
    }
  });

  it('returns an observation the contract accepts for every kind of lookup', () => {
    const lookups: readonly LookupResult[] = [
      { status: 'failed' },
      { status: 'missing' },
      { status: 'cached', fact: MARKED as FoodFact, name: null },
      found(),
      found({ name: null }),
      found({ states: [] }),
      found({ labels: ['en:halal'] }),
      listing('lard'),
      listing('gelatine'),
      listing(''),
      listing(',;\n•'),
      listing('(((('),
      listing('))))'),
      listing('_'),
    ];
    for (const lookup of lookups) {
      expect(isFoodObservation(classifyFood(lookup)), JSON.stringify(lookup)).toBe(true);
    }
  });

  it('does not change the lookup it was given', () => {
    const lookup = found({ ingredients: ['Sugar, gelatine'], labels: ['en:halal'] });
    const copy = structuredClone(lookup);
    const frozen = Object.freeze({ ...lookup });
    if (frozen.status === 'found') {
      Object.freeze(frozen.record);
      Object.freeze(frozen.record.ingredients);
      Object.freeze(frozen.record.labels);
      Object.freeze(frozen.record.states);
    }
    expect(() => classifyFood(frozen)).not.toThrow();
    expect(frozen).toEqual(copy);
  });

  it('gives the same fact for the same record every time', () => {
    const lookup = listing('Sugar, pork gelatine');
    expect(classifyFood(lookup)).toEqual(classifyFood(structuredClone(lookup)));
  });
});

describe('productName', () => {
  it('is the name of the record, or the name the cache kept', () => {
    expect(productName(found())).toBe('Example product');
    expect(productName(found({ name: null }))).toBeNull();
    expect(productName({ status: 'cached', fact: CLEAN as FoodFact, name: 'Cached name' })).toBe('Cached name');
    expect(productName({ status: 'cached', fact: CLEAN as FoodFact, name: null })).toBeNull();
  });

  it('is null when there is no record', () => {
    expect(productName({ status: 'missing' })).toBeNull();
    expect(productName({ status: 'failed' })).toBeNull();
  });
});
