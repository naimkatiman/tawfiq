import { afterEach, describe, expect, it } from 'vitest';
import { cacheFact, holdQuestion } from './index';
import { markHandover, recordOpening, recordRepeat, recordScan, recordStop } from './pattern';
import { markMaxim, saveConsent, saveLang, saveSound } from './prefs';
import { seal } from './seal';
import { STORAGE_KEYS, defaultArea, loadStore, saveStore, type StorageArea } from './storage';
import { emptyStore, type GuardStore } from './types';
import { CLEAN, MORNING, foodDoubt, foodSeal, gtinOf, prayerSeal, qiblaSeal } from './fixtures';

class FakeArea implements StorageArea {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/** An area where chosen calls throw, as a private window or blocked site data does. */
function throwingArea(failing: 'getItem' | 'setItem' | 'all'): StorageArea {
  const fail = (): never => {
    throw new DOMException('blocked', 'SecurityError');
  };
  const inner = new FakeArea();
  return {
    getItem: (key) => (failing === 'setItem' ? inner.getItem(key) : fail()),
    setItem: (key, value) => (failing === 'getItem' ? inner.setItem(key, value) : fail()),
    removeItem: (key) => (failing === 'getItem' ? inner.removeItem(key) : fail()),
  };
}

function fullStore(): GuardStore {
  const doubt = foodDoubt(1);
  let store = seal(emptyStore(), foodSeal(doubt), MORNING);
  store = seal(seal(store, prayerSeal, MORNING), qiblaSeal, MORNING);
  store = holdQuestion(store, { doubt: { ...foodDoubt(2), answers: ['hollow'] }, questionId: 'food.q.doubt' }, MORNING);
  store = cacheFact(store, { gtin14: gtinOf(3), fact: CLEAN, name: 'Kaya spread' }, MORNING);
  store = recordOpening(recordOpening(store, 'prayer', MORNING), 'prayer', MORNING + 1000);
  store = recordRepeat(store, 'food', MORNING);
  store = recordScan(recordStop(store, doubt.key, MORNING), doubt.key, MORNING);
  store = markHandover(store, 'qibla', MORNING);
  store = markMaxim(saveConsent(saveLang(saveSound(store, true), 'ms'), 'qibla'), 'food.real-doubt');
  return store;
}

describe('save and load', () => {
  it('round trip the whole store, index included', () => {
    const area = new FakeArea();
    const store = fullStore();
    expect(saveStore(store, area)).toEqual({ available: true });
    expect(loadStore(area)).toEqual(store);
  });

  it('read an empty area as a fresh store that is available', () => {
    expect(loadStore(new FakeArea())).toEqual(emptyStore(true));
  });

  it('write only the keys of the spec and leave no probe behind', () => {
    const area = new FakeArea();
    saveStore(fullStore(), area);
    loadStore(area);
    expect([...area.data.keys()].sort()).toEqual(Object.values(STORAGE_KEYS).sort());
    expect([...area.data.keys()].every((key) => key.startsWith('tawfiq.') && key.endsWith('.v1'))).toBe(true);
  });

  it('store no location, frame or free text field', () => {
    const area = new FakeArea();
    saveStore(fullStore(), area);
    const written = [...area.data.values()].join('');
    expect(written).not.toMatch(/latitude|longitude|heading|frame/i);
  });
});

describe('unavailable storage', () => {
  it('reports unavailable and an empty store when there is no storage', () => {
    expect(loadStore(null)).toEqual(emptyStore(false));
    expect(saveStore(fullStore(), null)).toEqual({ available: false });
  });

  it('survives reads that throw', () => {
    expect(loadStore(throwingArea('all'))).toEqual(emptyStore(false));
  });

  it('survives a private window that reads fine and throws on every write', () => {
    expect(loadStore(throwingArea('setItem'))).toEqual(emptyStore(false));
    expect(saveStore(fullStore(), throwingArea('setItem'))).toEqual({ available: false });
  });

  it('survives a write that fails half way', () => {
    const inner = new FakeArea();
    let writes = 0;
    const area: StorageArea = {
      getItem: (key) => inner.getItem(key),
      removeItem: (key) => inner.removeItem(key),
      setItem: (key, value) => {
        writes += 1;
        if (writes > 3) throw new DOMException('full', 'QuotaExceededError');
        inner.setItem(key, value);
      },
    };
    expect(saveStore(fullStore(), area)).toEqual({ available: false });
  });

  it('has no localStorage here, so the default area is null and the default load is unavailable', () => {
    expect(defaultArea()).toBeNull();
    expect(loadStore().available).toBe(false);
  });
});

describe('the default area', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'localStorage');
  });

  it('is null when the accessor throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    expect(defaultArea()).toBeNull();
    expect(loadStore().available).toBe(false);
  });

  it('is the global localStorage when it works', () => {
    const area = new FakeArea();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: area });
    expect(saveStore(fullStore())).toEqual({ available: true });
    expect(loadStore()).toEqual(fullStore());
  });
});

describe('values that did not come from this app', () => {
  const load = (entries: Record<string, string>): GuardStore => {
    const area = new FakeArea();
    for (const [key, value] of Object.entries(entries)) area.setItem(key, value);
    return loadStore(area);
  };

  it('are dropped when they are not JSON, without touching the other keys', () => {
    const area = new FakeArea();
    saveStore(fullStore(), area);
    area.setItem(STORAGE_KEYS.sealed, '{not json');
    const loaded = loadStore(area);
    expect(loaded.sealed).toEqual({});
    expect(loaded.available).toBe(true);
    expect(loaded.lang).toBe('ms');
  });

  it('are dropped when they have the wrong shape', () => {
    const store = load({
      [STORAGE_KEYS.sealed]: JSON.stringify([1, 2]),
      [STORAGE_KEYS.pending]: '"x"',
      [STORAGE_KEYS.food]: '7',
      [STORAGE_KEYS.repeat]: 'null',
      [STORAGE_KEYS.scans]: '[]',
      [STORAGE_KEYS.handover]: '"x"',
      [STORAGE_KEYS.maxims]: '{}',
      [STORAGE_KEYS.consent]: '{}',
      [STORAGE_KEYS.lang]: '"fr"',
      [STORAGE_KEYS.sound]: '"yes"',
    });
    expect(store).toEqual(emptyStore(true));
  });

  it('are dropped entry by entry: a seal under the wrong key, a bad record, a bad instant', () => {
    const good = foodDoubt(1);
    const other = foodDoubt(2);
    const goodRecord = foodSeal(good);
    const store = load({
      [STORAGE_KEYS.sealed]: JSON.stringify({
        [good.key]: { at: MORNING, record: goodRecord },
        [other.key]: { at: MORNING, record: goodRecord },
        'food:0000000000000001': { at: MORNING, record: { doubt: { check: 'food' }, decision: null } },
        'prayer:window': { at: 'noon', record: prayerSeal },
        'not a key': { at: MORNING, record: prayerSeal },
        __proto__: { at: MORNING, record: prayerSeal },
      }),
    });
    expect(Object.keys(store.sealed)).toEqual([good.key]);
    expect(Object.getPrototypeOf(store.sealed)).toBe(Object.prototype);
  });

  it('are dropped for a seal whose verdict belongs to another check', () => {
    const store = load({
      [STORAGE_KEYS.sealed]: JSON.stringify({
        'prayer:window': { at: MORNING, record: { doubt: prayerSeal.doubt, decision: qiblaSeal.decision } },
      }),
    });
    expect(store.sealed).toEqual({});
  });

  it('keep valid event times and drop invalid ones', () => {
    const key = foodDoubt(1).key;
    const store = load({
      [STORAGE_KEYS.repeat]: JSON.stringify({ prayer: { openings: [MORNING, 'x', null], repeats: [MORNING] }, bogus: {} }),
      [STORAGE_KEYS.scans]: JSON.stringify({ scans: [{ key, at: MORNING }, { key: 'nope', at: MORNING }, 5], stops: 'x' }),
      [STORAGE_KEYS.handover]: JSON.stringify({ food: MORNING, prayer: 'x', nowhere: 1 }),
      [STORAGE_KEYS.maxims]: JSON.stringify(['food.real-doubt', 'food.real-doubt', 'nope']),
      [STORAGE_KEYS.consent]: JSON.stringify(['qibla', 'camera']),
      [STORAGE_KEYS.lang]: '"en"',
      [STORAGE_KEYS.sound]: 'true',
    });
    expect(store.repeat.prayer).toEqual({ openings: [MORNING], repeats: [MORNING] });
    expect(store.repeat.food).toEqual({ openings: [], repeats: [] });
    expect(store.scans).toEqual({ scans: [{ key, at: MORNING }], stops: [] });
    expect(store.handover).toEqual({ food: MORNING });
    expect(store.maxims).toEqual(['food.real-doubt']);
    expect(store.consent).toEqual(['qibla']);
    expect(store.lang).toBe('en');
    expect(store.sound).toBe(true);
  });

  it('drop a pending question stored under a different key or with a bad abandon count', () => {
    const pending = { doubt: { ...foodDoubt(1), answers: [] }, questionId: 'food.q.listed' };
    const store = load({
      [STORAGE_KEYS.pending]: JSON.stringify({
        [foodDoubt(1).key]: { at: MORNING, pending, abandons: { day: '2026-11-30', count: 2 } },
        [foodDoubt(2).key]: { at: MORNING, pending, abandons: { day: '2026-11-30', count: 2 } },
        [foodDoubt(3).key]: { at: MORNING, pending, abandons: { day: '2026-11-30', count: 0 } },
      }),
    });
    expect(Object.keys(store.pending)).toEqual([foodDoubt(1).key]);
  });

  it('drop a cached fact stored under other digits', () => {
    const cached = { gtin14: gtinOf(3), fact: CLEAN, name: null };
    const store = load({
      [STORAGE_KEYS.food]: JSON.stringify({ [gtinOf(3)]: { at: MORNING, cached }, [gtinOf(4)]: { at: MORNING, cached } }),
    });
    expect(Object.keys(store.food)).toEqual([gtinOf(3)]);
  });
});
