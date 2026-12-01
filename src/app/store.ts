/**
 * The one place the app's state lives and changes.
 *
 * `dispatch` runs `step` and then carries out every effect before it returns: in the same
 * call stack as the DOM `click` handler that sent the event, before any `await` and before
 * React draws again. A permission prompt, a speech request and a focus call are refused
 * outside a user gesture, and no laptop gate can see that (L24, spec 9.3).
 *
 * Guard writes are applied here to the live guard store and written to storage. A write that
 * fails turns the guards quiet from that moment (section 8, "Storage unavailable").
 */
import { isStoreEffect, type AppEvent, type AppState, type Effect, type Ruleset, type WallTime } from '../contract';
import { markUnavailable, type GuardStore } from '../guard/types';
import { applyStoreEffect } from './guardEffects';
import { step } from './machine';

export interface StoreOptions {
  readonly initial: AppState;
  /** The guard store as loaded and pruned at startup. */
  readonly guard: GuardStore;
  readonly ruleset: Ruleset;
  readonly filmed: boolean;
  /** Epoch milliseconds. */
  readonly clock: () => number;
  readonly wallTime?: (at: number) => WallTime;
  /** Carries out one effect. It is called for every effect, guard writes included, in order. */
  readonly run: (effect: Effect) => void;
  /** Writes the guard store. `available: false` means the write failed. */
  readonly save: (store: GuardStore) => { readonly available: boolean };
}

export interface AppStore {
  getState(): AppState;
  getGuard(): GuardStore;
  /** Calls `listener` after every event that changed the state. Returns the way to stop. */
  subscribe(listener: () => void): () => void;
  dispatch(event: AppEvent): void;
}

/** The clock time of an instant on this phone. */
export function localWallTime(at: number): WallTime {
  const date = new Date(at);
  return { hour: date.getHours(), minute: date.getMinutes() };
}

export function createStore(options: StoreOptions): AppStore {
  const { ruleset, filmed, clock, run, save } = options;
  const wallTime = options.wallTime ?? localWallTime;
  let state = options.initial;
  let guard = options.guard;
  /** When the app entered the phase it is in. An idle tick is measured from here. */
  let since = clock();
  const listeners = new Set<() => void>();
  /** Events sent while one is being handled: a device can answer from inside an effect. */
  const queue: AppEvent[] = [];
  let busy = false;

  function handle(event: AppEvent): void {
    const now = clock();
    const before = state;
    const out = step(before, event, { now, phaseMs: Math.max(0, now - since), store: guard, ruleset, filmed, wallTime });
    state = out.state;
    if (state.phase.at !== before.phase.at) since = now;

    let wrote = false;
    for (const effect of out.effects) {
      if (isStoreEffect(effect)) {
        guard = applyStoreEffect(guard, effect);
        wrote = true;
      }
      run(effect);
    }
    // One write for the whole transition, and none for an event that changed no guard.
    if (wrote && guard.available && !save(guard).available) guard = markUnavailable(guard);

    if (state !== before) for (const listener of [...listeners]) listener();
  }

  return {
    getState: () => state,
    getGuard: () => guard,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(event) {
      queue.push(event);
      if (busy) return;
      busy = true;
      try {
        for (let next = queue.shift(); next !== undefined; next = queue.shift()) handle(next);
      } finally {
        queue.length = 0;
        busy = false;
      }
    },
  };
}
