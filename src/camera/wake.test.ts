import { describe, expect, it } from 'vitest';
import { createWake, type DocumentLike, type SentinelLike, type WakeLockLike } from './wake';

class FakeSentinel implements SentinelLike {
  released = false;
  private listeners = new Set<() => void>();
  release(): Promise<void> {
    this.fireRelease();
    return Promise.resolve();
  }
  addEventListener(_type: 'release', listener: () => void): void {
    this.listeners.add(listener);
  }
  removeEventListener(_type: 'release', listener: () => void): void {
    this.listeners.delete(listener);
  }
  /** The system took the lock: the tab was hidden, or the battery ran low. */
  fireRelease(): void {
    if (this.released) return;
    this.released = true;
    for (const listener of [...this.listeners]) listener();
  }
}

class FakeDocument implements DocumentLike {
  visibilityState: 'visible' | 'hidden' = 'visible';
  private listeners = new Set<() => void>();
  addEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.add(listener);
  }
  removeEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.delete(listener);
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
  setVisibility(state: 'visible' | 'hidden'): void {
    this.visibilityState = state;
    for (const listener of [...this.listeners]) listener();
  }
}

function lockThatGrants() {
  const sentinels: FakeSentinel[] = [];
  const lock: WakeLockLike = {
    request() {
      const sentinel = new FakeSentinel();
      sentinels.push(sentinel);
      return Promise.resolve(sentinel);
    },
  };
  return { lock, sentinels };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('createWake hold', () => {
  it('reports unsupported, without throwing, when the browser has no wake lock', async () => {
    const wake = createWake(() => undefined, new FakeDocument());
    expect(await wake.hold()).toBe(false);
    expect(wake.held).toBe(false);
    expect(() => wake.release()).not.toThrow();
  });

  it('takes the lock and reports it held', async () => {
    const { lock, sentinels } = lockThatGrants();
    const wake = createWake(() => lock, new FakeDocument());
    expect(await wake.hold()).toBe(true);
    expect(sentinels).toHaveLength(1);
    expect(wake.held).toBe(true);
  });

  it('does not request twice while one is held or in flight', async () => {
    const { lock, sentinels } = lockThatGrants();
    const wake = createWake(() => lock, new FakeDocument());
    await Promise.all([wake.hold(), wake.hold()]);
    await wake.hold();
    expect(sentinels).toHaveLength(1);
  });

  it('answers false when the request is refused, and keeps wanting it', async () => {
    const doc = new FakeDocument();
    let attempts = 0;
    const sentinels: FakeSentinel[] = [];
    const lock: WakeLockLike = {
      request() {
        attempts += 1;
        if (attempts === 1) {
          return Promise.reject(Object.assign(new Error('low battery'), { name: 'NotAllowedError' }));
        }
        const s = new FakeSentinel();
        sentinels.push(s);
        return Promise.resolve(s);
      },
    };
    const wake = createWake(() => lock, doc);

    expect(await wake.hold()).toBe(false);
    expect(wake.held).toBe(false);

    // A later visible tab is a fresh chance: the refusal was not permanent.
    doc.setVisibility('hidden');
    doc.setVisibility('visible');
    await flush();
    expect(wake.held).toBe(true);
  });

  it('survives request throwing synchronously', async () => {
    const lock: WakeLockLike = {
      request() {
        throw new Error('boom');
      },
    };
    const wake = createWake(() => lock, new FakeDocument());
    expect(await wake.hold()).toBe(false);
  });

  it('does not request while the page is hidden (the browser would reject it)', async () => {
    const { lock, sentinels } = lockThatGrants();
    const doc = new FakeDocument();
    doc.visibilityState = 'hidden';
    const wake = createWake(() => lock, doc);
    expect(await wake.hold()).toBe(false);
    expect(sentinels).toHaveLength(0);

    doc.setVisibility('visible');
    await flush();
    expect(sentinels).toHaveLength(1);
    expect(wake.held).toBe(true);
  });
});

describe('createWake visibility', () => {
  it('requests again when the tab returns after the system released the lock', async () => {
    const { lock, sentinels } = lockThatGrants();
    const doc = new FakeDocument();
    const wake = createWake(() => lock, doc);
    await wake.hold();

    // Browsers release the lock on hide, then fire visibilitychange.
    sentinels[0]?.fireRelease();
    doc.setVisibility('hidden');
    expect(wake.held).toBe(false);
    doc.setVisibility('visible');
    await flush();

    expect(sentinels).toHaveLength(2);
    expect(wake.held).toBe(true);
  });

  it('does not request again on visible while the lock is still held', async () => {
    const { lock, sentinels } = lockThatGrants();
    const doc = new FakeDocument();
    const wake = createWake(() => lock, doc);
    await wake.hold();
    doc.setVisibility('hidden');
    doc.setVisibility('visible');
    await flush();
    expect(sentinels).toHaveLength(1);
  });

  it('does not request on a hidden event', async () => {
    const { lock, sentinels } = lockThatGrants();
    const doc = new FakeDocument();
    const wake = createWake(() => lock, doc);
    await wake.hold();
    sentinels[0]?.fireRelease();
    doc.setVisibility('hidden');
    await flush();
    expect(sentinels).toHaveLength(1);
  });
});

describe('createWake release', () => {
  it('releases the sentinel and stops listening, so a later visible tab takes nothing', async () => {
    const { lock, sentinels } = lockThatGrants();
    const doc = new FakeDocument();
    const wake = createWake(() => lock, doc);
    await wake.hold();

    wake.release();
    expect(sentinels[0]?.released).toBe(true);
    expect(wake.held).toBe(false);
    expect(doc.listenerCount).toBe(0);

    doc.setVisibility('hidden');
    doc.setVisibility('visible');
    await flush();
    expect(sentinels).toHaveLength(1);
  });

  it('releases a lock that is granted after release was called', async () => {
    const sentinel = new FakeSentinel();
    let grant: (s: SentinelLike) => void = () => undefined;
    const lock: WakeLockLike = {
      request: () =>
        new Promise<SentinelLike>((resolve) => {
          grant = resolve;
        }),
    };
    const wake = createWake(() => lock, new FakeDocument());

    const holding = wake.hold();
    wake.release();
    grant(sentinel);

    expect(await holding).toBe(false);
    expect(sentinel.released).toBe(true);
    expect(wake.held).toBe(false);
  });

  it('can hold again after a release', async () => {
    const { lock, sentinels } = lockThatGrants();
    const wake = createWake(() => lock, new FakeDocument());
    await wake.hold();
    wake.release();
    expect(await wake.hold()).toBe(true);
    expect(sentinels).toHaveLength(2);
  });

  it('adds one visibility listener however often it is held', async () => {
    const { lock } = lockThatGrants();
    const doc = new FakeDocument();
    const wake = createWake(() => lock, doc);
    await wake.hold();
    await wake.hold();
    expect(doc.listenerCount).toBe(1);
  });
});
