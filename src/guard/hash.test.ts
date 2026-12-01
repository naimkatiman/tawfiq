import { describe, expect, it } from 'vitest';
import { fnv1a32, hash16 } from './hash';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('fnv1a32', () => {
  // Published FNV-1a 32 bit test vectors (the reference page of Fowler, Noll and Vo).
  it.each([
    ['', 0x811c9dc5],
    ['a', 0xe40c292c],
    ['foobar', 0xbf9cf968],
  ])('matches the published vector for %j', (text, expected) => {
    expect(fnv1a32(bytes(text))).toBe(expected);
  });
});

describe('hash16', () => {
  it('is 16 lowercase hex digits', () => {
    for (const text of ['', 'a', 'food:0001', 'lemak babi', 'ا']) {
      expect(hash16(text)).toMatch(/^[0-9a-f]{16}$/);
    }
  });

  it('is deterministic', () => {
    expect(hash16('00012345678905:prohibited_listed:lard:v1')).toBe(hash16('00012345678905:prohibited_listed:lard:v1'));
  });

  it('starts with the plain FNV-1a pass', () => {
    expect(hash16('foobar').slice(0, 8)).toBe('bf9cf968');
  });

  it('hashes the UTF-8 bytes, so non Latin text differs from lookalikes', () => {
    expect(hash16('babi')).not.toBe(hash16('babı'));
    expect(hash16('ا')).not.toBe(hash16('a'));
  });

  it('separates 5000 distinct inputs', () => {
    const seen = new Set(Array.from({ length: 5000 }, (_, n) => hash16(`item ${n}`)));
    expect(seen.size).toBe(5000);
  });

  it('changes when one character changes or the order of fields changes', () => {
    expect(hash16('a:b')).not.toBe(hash16('b:a'));
    expect(hash16('2026.11.30-draft2')).not.toBe(hash16('2026.11.30-draft3'));
  });
});
