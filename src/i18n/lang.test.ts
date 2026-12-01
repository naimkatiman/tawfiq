import { describe, expect, it } from 'vitest';
import { detectLang, toggleLabel } from './lang';

describe('detectLang', () => {
  it.each(['ms', 'ms-MY', 'ms-SG', 'MS', 'Ms-my', 'ms_MY', ' ms-MY '])('picks Malay for the tag %j', (tag) => {
    expect(detectLang(tag, null)).toBe('ms');
  });

  it.each(['en', 'en-GB', 'en-US', 'ar', 'id', 'id-ID', 'fr', 'zh-Hans-MY', 'mt', 'm', ''])(
    'picks English for the tag %j',
    (tag) => {
      expect(detectLang(tag, null)).toBe('en');
    },
  );

  it('picks English when the browser gives no tag', () => {
    expect(detectLang(undefined, null)).toBe('en');
    expect(detectLang(null, undefined)).toBe('en');
  });

  it('lets a stored choice win over the browser tag, in both directions', () => {
    expect(detectLang('ms-MY', 'en')).toBe('en');
    expect(detectLang('en-US', 'ms')).toBe('ms');
  });

  it('ignores a stored value that is not a language, whatever it is', () => {
    expect(detectLang('ms-MY', 'fr')).toBe('ms');
    expect(detectLang('en-US', '')).toBe('en');
    expect(detectLang('en-US', 'constructor')).toBe('en');
    expect(detectLang('en-US', 'MS')).toBe('en');
  });

  it('does not throw on a value of the wrong type from storage', () => {
    expect(detectLang('ms', 42 as unknown as string)).toBe('ms');
  });
});

describe('toggleLabel', () => {
  it('names the other language, never the current one', () => {
    expect(toggleLabel('en')).toBe('Melayu');
    expect(toggleLabel('ms')).toBe('English');
  });
});
