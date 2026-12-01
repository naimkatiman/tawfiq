import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  OFF_FIELDS,
  isFoodAnswer,
  isFoodRecord,
  normalizeOff,
  readOff,
  type FoodRecord,
} from './normalize';

/**
 * Hand-written in the two shapes the Open Food Facts product API answers with. They are not
 * captures of a live call: nothing in this leaf may reach the network.
 */
const PRODUCT = {
  code: '4006381333931',
  product_name: 'Gummy bears',
  brands: 'Example Sweets',
  ingredients_text: 'Gula, sirap glukosa, gelatin (lembu), asid sitrik',
  ingredients_text_en: 'Sugar, glucose syrup, gelatine (beef), citric acid',
  labels_tags: ['en:halal', 'en:no-artificial-colours'],
  states_tags: ['en:to-be-checked', 'en:complete', 'en:ingredients-completed'],
};

const V3_FOUND = {
  code: '4006381333931',
  errors: [],
  product: PRODUCT,
  result: { id: 'product_found', lc_name: 'Product found', name: 'Product found' },
  status: 'success',
  warnings: [],
};

const V3_MISSING = {
  code: '4006381333931',
  errors: [
    {
      field: { id: 'code', value: '4006381333931' },
      impact: { id: 'failure', lc_name: 'Failure', name: 'Failure' },
      message: { id: 'product_not_found', lc_name: 'Product not found', name: 'Product not found' },
    },
  ],
  result: { id: 'product_not_found', lc_name: 'Product not found', name: 'Product not found' },
  status: 'failure',
  warnings: [],
};

const V2_FOUND = { code: '4006381333931', product: PRODUCT, status: 1, status_verbose: 'product found' };
const V2_MISSING = { code: '4006381333931', status: 0, status_verbose: 'product not found' };

const EXPECTED: FoodRecord = {
  code: '4006381333931',
  name: 'Gummy bears',
  brands: 'Example Sweets',
  ingredients: ['Gula, sirap glukosa, gelatin (lembu), asid sitrik', 'Sugar, glucose syrup, gelatine (beef), citric acid'],
  labels: ['en:halal', 'en:no-artificial-colours'],
  states: ['en:to-be-checked', 'en:complete', 'en:ingredients-completed'],
};

const withProduct = (product: Record<string, unknown>): unknown => ({ ...V3_FOUND, product: { ...PRODUCT, ...product } });

function recordOf(json: unknown): FoodRecord {
  const record = normalizeOff(json);
  if (record === null) throw new Error('expected a record');
  return record;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

describe('normalizeOff', () => {
  it('reads a found product in the v3 shape', () => {
    expect(normalizeOff(V3_FOUND)).toEqual(EXPECTED);
  });

  it('reads a found product in the v2 shape to the same record', () => {
    expect(normalizeOff(V2_FOUND)).toEqual(EXPECTED);
  });

  it('accepts the v3 status that carries warnings', () => {
    expect(normalizeOff({ ...V3_FOUND, status: 'success_with_warnings', warnings: [{ message: { id: 'x' } }] })).toEqual(EXPECTED);
  });

  it('gives null for a product that is not found, in both shapes', () => {
    expect(normalizeOff(V3_MISSING)).toBeNull();
    expect(normalizeOff(V2_MISSING)).toBeNull();
  });

  it('gives null for anything it cannot read', () => {
    for (const junk of [null, undefined, 'text', 7, [], {}, { product: PRODUCT }, { error: 'too many requests' }]) {
      expect(normalizeOff(junk), JSON.stringify(junk)).toBeNull();
    }
  });

  it('does not change what it was given', () => {
    const frozen = deepFreeze(structuredClone(V3_FOUND));
    expect(() => normalizeOff(frozen)).not.toThrow();
    expect(frozen).toEqual(V3_FOUND);
  });

  it('returns a record that shares no array with the input', () => {
    const input = structuredClone(V3_FOUND);
    const record = recordOf(input);
    input.product.labels_tags.push('en:added-later');
    expect(record.labels).toEqual(EXPECTED.labels);
  });
});

describe('readOff', () => {
  it('tells found, missing and unreadable apart', () => {
    expect(readOff(V3_FOUND)).toEqual({ kind: 'found', record: EXPECTED });
    expect(readOff(V2_FOUND)).toEqual({ kind: 'found', record: EXPECTED });
    expect(readOff(V3_MISSING)).toEqual({ kind: 'missing' });
    expect(readOff(V2_MISSING)).toEqual({ kind: 'missing' });
  });

  it('calls an answer unreadable unless it says found or not found in so many words', () => {
    const unreadable = [
      null,
      'html',
      [],
      {},
      { error: 'too many requests' },
      // A product with no word on whether it was found.
      { code: '4006381333931', product: PRODUCT },
      // A v3 failure that is not "not found": a bad code, a server fault.
      { code: 'x', status: 'failure', result: { id: 'invalid_code' }, errors: [] },
      // Found, but nothing to read.
      { code: '4006381333931', status: 1, status_verbose: 'product found' },
      { ...V3_FOUND, product: 'not an object' },
      { ...V3_FOUND, product: [] },
    ];
    for (const json of unreadable) {
      expect(readOff(json), JSON.stringify(json)).toEqual({ kind: 'unreadable' });
    }
  });

  it('does not let an answer that says both win as found', () => {
    expect(readOff({ ...V2_FOUND, status: 0 })).toEqual({ kind: 'unreadable' });
    expect(readOff({ ...V3_FOUND, result: { id: 'product_not_found' } })).toEqual({ kind: 'unreadable' });
  });

  it('does not let an answer that says both pass as missing either: missing is cached and sealed', () => {
    expect(readOff({ code: '4006381333931', status: 0, status_verbose: 'product found' })).toEqual({ kind: 'unreadable' });
    expect(readOff({ code: '4006381333931', status: 1, result: { id: 'product_not_found' } })).toEqual({ kind: 'unreadable' });
  });
});

describe('the code of a record', () => {
  it('comes from the product, and from the envelope when the product has none', () => {
    expect(recordOf(withProduct({ code: '5901234123457' })).code).toBe('5901234123457');
    expect(recordOf({ ...V3_FOUND, product: { ...PRODUCT, code: undefined } }).code).toBe('4006381333931');
  });

  it('must be digits, or the answer is unreadable', () => {
    for (const code of ['', 'abc', '4006 381333931', null, {}, 4006381333931.5, -1]) {
      const json = { ...V3_FOUND, code, product: { ...PRODUCT, code } };
      expect(readOff(json), JSON.stringify(code)).toEqual({ kind: 'unreadable' });
    }
  });

  it('may arrive as a whole number', () => {
    expect(recordOf(withProduct({ code: 4006381333931 })).code).toBe('4006381333931');
  });
});

describe('the name and the brands of a record', () => {
  it('are trimmed and their inner white space collapsed', () => {
    const record = recordOf(withProduct({ product_name: '  Gummy\n\tbears  ', brands: ' Example   Sweets ' }));
    expect(record.name).toBe('Gummy bears');
    expect(record.brands).toBe('Example Sweets');
  });

  it('are null when empty, blank, missing or not text', () => {
    for (const value of ['', '   ', '\n', undefined, null, 5, ['Gummy bears'], { en: 'Gummy bears' }]) {
      const record = recordOf(withProduct({ product_name: value, brands: value }));
      expect(record.name, JSON.stringify(value)).toBeNull();
      expect(record.brands, JSON.stringify(value)).toBeNull();
    }
  });

  it('lose control characters, which no pack prints', () => {
    expect(recordOf(withProduct({ product_name: 'Gummy\u0000 \u0007bears\u{200B}' })).name).toBe('Gummy bears');
  });

  it('are cut to a bounded length', () => {
    const long = 'a'.repeat(LIMITS.name * 3);
    const record = recordOf(withProduct({ product_name: long }));
    expect(record.name?.length).toBe(LIMITS.name);
    expect(long.startsWith(record.name ?? 'x')).toBe(true);
  });
});

describe('the ingredient texts of a record', () => {
  it('put the text in the product language first and the English text second', () => {
    expect(recordOf(V3_FOUND).ingredients).toEqual([PRODUCT.ingredients_text, PRODUCT.ingredients_text_en]);
  });

  it('hold one text when both fields say the same', () => {
    const record = recordOf(withProduct({ ingredients_text: 'Sugar, salt', ingredients_text_en: ' Sugar, salt ' }));
    expect(record.ingredients).toEqual(['Sugar, salt']);
  });

  it('leave out a text that is empty, blank, missing or not text', () => {
    for (const value of ['', '  \n ', undefined, null, 3, ['Sugar']]) {
      expect(recordOf(withProduct({ ingredients_text: value })).ingredients, JSON.stringify(value)).toEqual([PRODUCT.ingredients_text_en]);
      expect(recordOf(withProduct({ ingredients_text_en: value })).ingredients, JSON.stringify(value)).toEqual([PRODUCT.ingredients_text]);
    }
    expect(recordOf(withProduct({ ingredients_text: '', ingredients_text_en: undefined })).ingredients).toEqual([]);
  });

  it('keep line breaks, which separate ingredients on some records', () => {
    expect(recordOf(withProduct({ ingredients_text: 'Sugar\r\nSalt\nLard', ingredients_text_en: '' })).ingredients).toEqual(['Sugar\nSalt\nLard']);
  });

  it('are cut to a bounded length', () => {
    const long = 'sugar, '.repeat(LIMITS.text);
    const [text] = recordOf(withProduct({ ingredients_text: long, ingredients_text_en: '' })).ingredients;
    expect(text?.length).toBeLessThanOrEqual(LIMITS.text);
    expect(long.startsWith(text ?? 'x')).toBe(true);
  });
});

describe('the tags of a record', () => {
  it('are lower case and trimmed, in the order given', () => {
    const record = recordOf(withProduct({ labels_tags: [' EN:Halal ', 'en:organic'], states_tags: ['en:Ingredients-Completed'] }));
    expect(record.labels).toEqual(['en:halal', 'en:organic']);
    expect(record.states).toEqual(['en:ingredients-completed']);
  });

  it('are empty when the field is missing or not a list', () => {
    for (const value of [undefined, null, 'en:halal', { 0: 'en:halal' }, 4]) {
      const record = recordOf(withProduct({ labels_tags: value, states_tags: value }));
      expect(record.labels, JSON.stringify(value)).toEqual([]);
      expect(record.states, JSON.stringify(value)).toEqual([]);
    }
  });

  it('drop entries that are not text or are blank', () => {
    expect(recordOf(withProduct({ labels_tags: ['en:halal', 3, null, '', '  ', ['en:x'], 'en:organic'] })).labels).toEqual(['en:halal', 'en:organic']);
  });

  it('are bounded in number and in length', () => {
    const many = Array.from({ length: LIMITS.tags * 2 }, (_, index) => `en:label-${index}`);
    expect(recordOf(withProduct({ labels_tags: many })).labels).toEqual(many.slice(0, LIMITS.tags));
    const longTag = `en:${'x'.repeat(LIMITS.tag * 2)}`;
    expect(recordOf(withProduct({ labels_tags: [longTag, 'en:halal'] })).labels).toEqual(['en:halal']);
  });
});

describe('isFoodRecord', () => {
  it('accepts what normalizeOff returns', () => {
    expect(isFoodRecord(EXPECTED)).toBe(true);
    expect(isFoodRecord(recordOf(withProduct({ product_name: '', brands: '', ingredients_text: '', ingredients_text_en: '', labels_tags: [], states_tags: [] })))).toBe(true);
  });

  it('survives a trip through JSON', () => {
    expect(isFoodRecord(JSON.parse(JSON.stringify(EXPECTED)))).toBe(true);
  });

  it('rejects every record with one field of the wrong type', () => {
    const wrong: readonly Partial<Record<keyof FoodRecord, unknown>>[] = [
      { code: 4006381333931 },
      { code: '' },
      { code: '40063813x3931' },
      { name: undefined },
      { name: 4 },
      { brands: undefined },
      { brands: [] },
      { ingredients: 'Sugar' },
      { ingredients: ['Sugar', 4] },
      { ingredients: null },
      { labels: 'en:halal' },
      { labels: [null] },
      { states: undefined },
      { states: [{}] },
    ];
    for (const change of wrong) {
      expect(isFoodRecord({ ...EXPECTED, ...change }), JSON.stringify(change)).toBe(false);
    }
    for (const junk of [null, undefined, 'record', [], 3]) {
      expect(isFoodRecord(junk)).toBe(false);
    }
  });

  it('rejects a record with a field missing', () => {
    for (const key of Object.keys(EXPECTED)) {
      const { [key as keyof FoodRecord]: _dropped, ...rest } = EXPECTED;
      expect(isFoodRecord(rest), key).toBe(false);
    }
  });
});

describe('isFoodAnswer', () => {
  it('accepts the two answers of the Worker', () => {
    expect(isFoodAnswer({ found: true, record: EXPECTED })).toBe(true);
    expect(isFoodAnswer({ found: false })).toBe(true);
  });

  it('rejects everything else', () => {
    const wrong = [null, [], 'found', {}, { found: true }, { found: 'true', record: EXPECTED }, { found: true, record: { ...EXPECTED, code: 1 } }, { found: 0 }, { record: EXPECTED }];
    for (const json of wrong) {
      expect(isFoodAnswer(json), JSON.stringify(json)).toBe(false);
    }
  });
});

describe('OFF_FIELDS', () => {
  it('lists the fields of spec section 9.6, which are the ones normalizeOff reads', () => {
    expect(OFF_FIELDS).toBe('code,product_name,brands,ingredients_text,ingredients_text_en,labels_tags,states_tags');
    for (const field of OFF_FIELDS.split(',')) {
      expect(Object.keys(PRODUCT)).toContain(field);
    }
  });
});
