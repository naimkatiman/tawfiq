import { describe, expect, it } from 'vitest';
import { hasConsent, markMaxim, maximShown, saveConsent, saveLang, saveSound } from './prefs';
import { emptyStore } from './types';
import { deepFreeze } from './fixtures';

describe('prefs', () => {
  it('marks a maxim once', () => {
    const once = markMaxim(emptyStore(), 'food.real-doubt');
    expect(maximShown(once, 'food.real-doubt')).toBe(true);
    expect(maximShown(once, 'food.logo-seen')).toBe(false);
    expect(markMaxim(once, 'food.real-doubt')).toBe(once);
  });

  it('remembers consent per check', () => {
    const store = saveConsent(emptyStore(), 'food');
    expect(hasConsent(store, 'food')).toBe(true);
    expect(hasConsent(store, 'prayer')).toBe(false);
    expect(saveConsent(store, 'food').consent).toEqual(['food']);
  });

  it('stores the language and the sound switch, off by default', () => {
    expect(emptyStore().sound).toBe(false);
    expect(emptyStore().lang).toBeNull();
    const store = saveSound(saveLang(emptyStore(), 'ms'), true);
    expect(store.lang).toBe('ms');
    expect(store.sound).toBe(true);
  });

  it('never changes the store it is given', () => {
    const store = deepFreeze(emptyStore());
    expect(() => {
      markMaxim(store, 'food.real-doubt');
      saveConsent(store, 'food');
      saveLang(store, 'en');
      saveSound(store, true);
    }).not.toThrow();
  });
});
