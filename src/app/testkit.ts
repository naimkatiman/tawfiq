/**
 * Test support for the app leaf: a store on a clock a test moves by hand, with a run function
 * that only writes down what it was asked to do. Imported by tests and by nothing else.
 */
import { initialState, type AppEvent, type AppState, type Effect, type EffectOf, type EffectType, type Ruleset, type WallTime } from '../contract';
import { emptyStore, type GuardStore } from '../guard/types';
import { RULESET } from '../ruleset/ruleset';
import { createStore, type AppStore } from './store';

export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * Four in the morning UTC on the spec's own date. It is the middle of the day somewhere in
 * every time zone band the tests could run in, so an hour added to it stays on one local day.
 */
export const T0 = Date.UTC(2026, 10, 30, 4, 0, 0);

/** The clock time of an instant in UTC, so a sealed time is the same on every machine. */
export function utcWall(at: number): WallTime {
  const date = new Date(at);
  return { hour: date.getUTCHours(), minute: date.getUTCMinutes() };
}

/** A valid UPC-A and the one form of it the app uses. */
export const UPC = '012345678905';
export const GTIN = '00012345678905';
/** Further valid 13 digit codes, for the tests that need several products. */
export const MORE_GTINS = [
  '04006381333931',
  '05901234123457',
  '04003994155486',
  '08710398503961',
  '05000159407236',
  '07622210449283',
  '03017620422003',
  '08000500310427',
  '05449000000996',
  '04008400401621',
  '08076809513722',
  '09555000000013',
] as const;

export interface RigOptions {
  readonly guard?: GuardStore;
  readonly filmed?: boolean;
  readonly review?: boolean;
  readonly ruleset?: Ruleset;
  readonly sound?: boolean;
  /** What a write of the guard store answers. Default: it worked. */
  readonly save?: (store: GuardStore) => { readonly available: boolean };
}

export interface Rig {
  readonly store: AppStore;
  /** Every effect handed to the run function, in order. */
  readonly ran: Effect[];
  /** Sends the events in order and returns the effects they produced. */
  send(...events: readonly AppEvent[]): readonly Effect[];
  /** Moves the clock forward. */
  wait(ms: number): void;
  now(): number;
  state(): AppState;
  guard(): GuardStore;
}

export function rig(options: RigOptions = {}): Rig {
  let now = T0;
  const ran: Effect[] = [];
  const store = createStore({
    initial: { ...initialState('en'), review: options.review ?? false, sound: options.sound ?? false },
    guard: options.guard ?? emptyStore(),
    ruleset: options.ruleset ?? RULESET,
    filmed: options.filmed ?? false,
    clock: () => now,
    wallTime: utcWall,
    run: (effect) => {
      ran.push(effect);
    },
    save: options.save ?? (() => ({ available: true })),
  });
  return {
    store,
    ran,
    send(...events) {
      const from = ran.length;
      for (const event of events) store.dispatch(event);
      return ran.slice(from);
    },
    wait(ms) {
      now += ms;
    },
    now: () => now,
    state: () => store.getState(),
    guard: () => store.getGuard(),
  };
}

export function ofType<T extends EffectType>(effects: readonly Effect[], type: T): readonly EffectOf<T>[] {
  return effects.filter((effect): effect is EffectOf<T> => effect.type === type);
}

export const typesOf = (effects: readonly Effect[]): readonly EffectType[] => effects.map((effect) => effect.type);

/** Freezes a value all the way down, so a function that writes to its input throws. */
export function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(frozen);
  }
  return value;
}
