/**
 * Keeps the screen on while a prayer is filmed (S11), where nothing is touched for minutes.
 * The browser drops the lock whenever the tab is hidden, so a `visibilitychange` back to
 * visible asks again for as long as the caller still wants it.
 *
 * Nothing here throws. A phone with no Wake Lock API, or one that refuses (low battery),
 * answers `false` and the app carries on: the screen may dim, the verdict logic is unaffected.
 */

export interface SentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
  removeEventListener(type: 'release', listener: () => void): void;
}

export interface WakeLockLike {
  request(type: 'screen'): Promise<SentinelLike>;
}

export interface DocumentLike {
  readonly visibilityState: 'visible' | 'hidden';
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface Wake {
  /** Resolves true when the lock is held on return. False is unsupported, refused or hidden. */
  hold(): Promise<boolean>;
  release(): void;
  readonly held: boolean;
}

export function createWake(getLock: () => WakeLockLike | undefined, doc: DocumentLike): Wake {
  let wanted = false;
  let sentinel: SentinelLike | null = null;
  let pending: Promise<boolean> | null = null;
  // Bumped by release, so a request that was in flight when the caller let go is given back.
  let epoch = 0;
  let listening = false;

  const onSentinelReleased = (): void => {
    sentinel = null;
  };

  function dropSentinel(target: SentinelLike): void {
    target.removeEventListener('release', onSentinelReleased);
    // Rejects only when it is already released. Nothing left to do either way.
    target.release().catch(() => undefined);
  }

  async function request(lock: WakeLockLike, mine: number): Promise<boolean> {
    let granted: SentinelLike;
    try {
      granted = await lock.request('screen');
    } catch {
      return false;
    }
    if (mine !== epoch) {
      dropSentinel(granted);
      return false;
    }
    granted.addEventListener('release', onSentinelReleased);
    sentinel = granted;
    return true;
  }

  function acquire(): Promise<boolean> {
    if (!wanted) return Promise.resolve(false);
    if (sentinel !== null) return Promise.resolve(true);
    if (pending !== null) return pending;
    const lock = getLock();
    // A hidden page is refused by the browser, so wait for the next visible event instead.
    if (lock === undefined || doc.visibilityState !== 'visible') return Promise.resolve(false);

    const attempt = request(lock, epoch).finally(() => {
      if (pending === attempt) pending = null;
    });
    pending = attempt;
    return attempt;
  }

  const onVisibility = (): void => {
    if (doc.visibilityState === 'visible') void acquire();
  };

  return {
    hold(): Promise<boolean> {
      wanted = true;
      if (!listening) {
        doc.addEventListener('visibilitychange', onVisibility);
        listening = true;
      }
      return acquire();
    },
    release(): void {
      wanted = false;
      epoch += 1;
      pending = null;
      if (listening) {
        doc.removeEventListener('visibilitychange', onVisibility);
        listening = false;
      }
      const current = sentinel;
      sentinel = null;
      if (current !== null) dropSentinel(current);
    },
    get held(): boolean {
      return sentinel !== null;
    },
  };
}

let browserWake: Wake | null = null;

/** Built on first use, so importing this module on a server or in a test touches no global. */
function browser(): Wake {
  browserWake ??= createWake(
    () => (typeof navigator !== 'undefined' && 'wakeLock' in navigator ? navigator.wakeLock : undefined),
    document,
  );
  return browserWake;
}

export function holdWake(): Promise<boolean> {
  return browser().hold();
}

export function releaseWake(): void {
  browser().release();
}
