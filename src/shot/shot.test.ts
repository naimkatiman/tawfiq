import { describe, expect, it } from 'vitest';
import { parseShot } from './shot';

describe('parseShot', () => {
  it('is off without a shot parameter', () => {
    expect(parseShot('')).toBeNull();
    expect(parseShot('?foo=1')).toBeNull();
  });

  it('reads the state and the frozen time', () => {
    expect(parseShot('?shot=prayer-live&t=1800')).toEqual({ state: 'prayer-live', timeMs: 1800 });
  });

  it('defaults the time to zero and ignores junk', () => {
    expect(parseShot('?shot=home')).toEqual({ state: 'home', timeMs: 0 });
    expect(parseShot('?shot=home&t=abc')).toEqual({ state: 'home', timeMs: 0 });
    expect(parseShot('?shot=home&t=-5')).toEqual({ state: 'home', timeMs: 0 });
  });

  it('rejects state names that are not plain slugs', () => {
    expect(parseShot('?shot=%3Cscript%3E')).toBeNull();
    expect(parseShot('?shot=')).toBeNull();
    expect(parseShot('?shot=Has Space')).toBeNull();
  });
});
