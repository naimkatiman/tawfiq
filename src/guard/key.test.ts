import { describe, expect, it } from 'vitest';
import { isFoodKey, isWindowKey, type FoodFact, type WindowCheck } from '../contract';
import { hash16 } from './hash';
import { CLEAN, LISTED, VERSION, gtinOf } from './fixtures';
import { foodKey, windowKey } from './key';

describe('foodKey', () => {
  const gtin = gtinOf(12345678905);

  it("is 'food:' plus hash16 of gtin14, fact kind, item and version joined with colons", () => {
    expect(foodKey(gtin, LISTED, VERSION)).toBe(`food:${hash16(`${gtin}:prohibited_listed:lard (pork fat):${VERSION}`)}`);
    expect(foodKey(gtin, CLEAN, VERSION)).toBe(`food:${hash16(`${gtin}:nothing_flagged::${VERSION}`)}`);
  });

  it('passes the contract guard for a food key', () => {
    expect(isFoodKey(foodKey(gtin, LISTED, VERSION))).toBe(true);
  });

  it('is the same for the same fact, and changes with each of gtin, kind, item and version', () => {
    const base = foodKey(gtin, LISTED, VERSION);
    expect(foodKey(gtin, { ...LISTED }, VERSION)).toBe(base);
    expect(foodKey(gtinOf(1), LISTED, VERSION)).not.toBe(base);
    expect(foodKey(gtin, { check: 'food', kind: 'unstated_source', item: LISTED.kind === 'prohibited_listed' ? LISTED.item : '' }, VERSION)).not.toBe(base);
    expect(foodKey(gtin, { check: 'food', kind: 'prohibited_listed', item: 'lard' }, VERSION)).not.toBe(base);
    expect(foodKey(gtin, LISTED, '2026.12.01-draft3')).not.toBe(base);
  });

  it('tells every fact kind apart for one product', () => {
    const facts: readonly FoodFact[] = [
      { check: 'food', kind: 'no_record', reason: 'norecord' },
      { check: 'food', kind: 'no_record', reason: 'incomplete' },
      LISTED,
      { check: 'food', kind: 'mark_recorded' },
      { check: 'food', kind: 'unstated_source', item: 'gelatine' },
      CLEAN,
    ];
    expect(new Set(facts.map((fact) => foodKey(gtin, fact, VERSION))).size).toBe(facts.length);
  });

  it('rejects digits that are not the 14 digit form', () => {
    expect(() => foodKey('1234567890128', LISTED, VERSION)).toThrow(RangeError);
    expect(() => foodKey('1234567890123a', LISTED, VERSION)).toThrow(RangeError);
    expect(() => foodKey('', LISTED, VERSION)).toThrow(RangeError);
  });

  it('rejects an empty ruleset version', () => {
    expect(() => foodKey(gtin, LISTED, '')).toThrow(RangeError);
  });
});

describe('windowKey', () => {
  it('names the check and nothing else', () => {
    expect(windowKey('prayer')).toBe('prayer:window');
    expect(windowKey('qibla')).toBe('qibla:window');
    expect(isWindowKey(windowKey('prayer'))).toBe(true);
  });

  it('rejects a check that has no window', () => {
    expect(() => windowKey('food' as WindowCheck)).toThrow(RangeError);
  });
});
