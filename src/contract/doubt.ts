/**
 * A doubt is the unit the app answers once (law 4): one observation, the answers given to it
 * so far, and the key the guards file it under (spec section 8).
 */
import type { Answer } from './decision';
import type { CompassAccuracy } from './device';
import type { Check } from './ids';
import { memberOf } from './member';
import type { FoodFact, FoodObservation, PrayerObservation, QiblaObservation, RakaatCount } from './observation';

/** Checks whose doubt is keyed by a time window, not by what was observed. */
export const WINDOW_CHECKS = ['prayer', 'qibla'] as const satisfies readonly Check[];
export type WindowCheck = (typeof WINDOW_CHECKS)[number];

const FOOD_KEY_PREFIX = 'food:';

/** `'food:' + hash16([gtin14, factKind, item, ruleset.version].join(':'))`, built in `src/guard/key.ts`. */
export type FoodKey = `food:${string}`;

/** Names the check and nothing else: neither the prayer, nor the person, nor a place. */
export type WindowKey = `${WindowCheck}:window`;

export type DoubtKey = FoodKey | WindowKey;

export const WINDOW_KEY: { readonly [C in WindowCheck]: `${C}:window` } = {
  prayer: 'prayer:window',
  qibla: 'qibla:window',
};

export const isWindowKey = memberOf<WindowKey>(Object.values(WINDOW_KEY));

export function isFoodKey(value: unknown): value is FoodKey {
  return typeof value === 'string' && value.startsWith(FOOD_KEY_PREFIX) && value.length > FOOD_KEY_PREFIX.length;
}

export function isDoubtKey(value: unknown): value is DoubtKey {
  return isFoodKey(value) || isWindowKey(value);
}

export function checkOfKey(key: DoubtKey): Check {
  if (isFoodKey(key)) return 'food';
  return key === WINDOW_KEY.prayer ? 'prayer' : 'qibla';
}

/**
 * How the digits arrived. A scan leaves a camera still behind the door. Typed digits (S26)
 * leave none, so the question and the verdict then stand on the Ink stage.
 */
export const DIGITS_VIAS = ['scan', 'typed'] as const;
export type DigitsVia = (typeof DIGITS_VIAS)[number];

/** The one form of a barcode's digits: `toGtin14` left-pads every valid code to this length. */
export const GTIN14_LENGTH = 14;

interface FoodDoubtBase {
  readonly check: 'food';
  /** The one form of the digits used for the key, the index, the cache and the snapshot. */
  readonly gtin14: string;
  readonly via: DigitsVia;
  /** Product name from the record: record data, shown on one line with an ellipsis. */
  readonly name: string | null;
  readonly answers: readonly Answer[];
}

/** A food doubt about a classified fact. It has a key, so it can be sealed, cached and counted. */
export interface KeyedFoodDoubt extends FoodDoubtBase {
  readonly observation: FoodFact;
  readonly key: FoodKey;
}

/**
 * A lookup that failed. The `null` key is what keeps a wifi timeout from becoming "Already
 * answered.": every guard write asks for a key or a keyed doubt, and this has neither.
 */
export interface FailedFoodDoubt extends FoodDoubtBase {
  readonly observation: Extract<FoodObservation, { readonly kind: 'lookup_failed' }>;
  readonly key: null;
}

export type FoodDoubt = KeyedFoodDoubt | FailedFoodDoubt;

export interface PrayerDoubt {
  readonly check: 'prayer';
  readonly observation: PrayerObservation;
  readonly answers: readonly Answer[];
}

export interface QiblaDoubt {
  readonly check: 'qibla';
  readonly observation: QiblaObservation;
  /**
   * What the heading was trusted on. It never reaches `decide`: it is here for the source
   * view, which says that the phone gives no accuracy figure when it is `undeclared`.
   */
  readonly accuracy: CompassAccuracy;
  readonly answers: readonly Answer[];
}

export type Doubt = FoodDoubt | PrayerDoubt | QiblaDoubt;

/** A doubt the guards may seal: every doubt except a failed lookup. */
export type SealableDoubt = Exclude<Doubt, FailedFoodDoubt>;

/**
 * The key a doubt is filed under. A sealable doubt always has one, so a guard write never
 * has a null to handle. Only a caller that may hold a failed lookup gets `null` back.
 */
export function keyOfDoubt(doubt: SealableDoubt): DoubtKey;
export function keyOfDoubt(doubt: Doubt): DoubtKey | null;
export function keyOfDoubt(doubt: Doubt): DoubtKey | null {
  return doubt.check === 'food' ? doubt.key : WINDOW_KEY[doubt.check];
}

/** Whether the guards may file this doubt: true for every doubt except a failed lookup. */
export function hasKey(doubt: Doubt): doubt is SealableDoubt {
  return keyOfDoubt(doubt) !== null;
}

/**
 * Local wall-clock time of the first answer, as the sealed screen prints it ("4:41 pm").
 * A seal stores the instant (`at`, epoch ms). The machine turns it into this once, through
 * the clock in its `ctx`, when it builds the sealed phase. `describeScreen` then needs no
 * clock and no time zone, which keeps the sealed still identical on every machine.
 */
export interface WallTime {
  /** 0 to 23. */
  readonly hour: number;
  /** 0 to 59. */
  readonly minute: number;
}

/** What the person asked to open, carried through consent, the browser prompt and a refusal. */
export type Opening =
  | { readonly check: 'food' }
  /** Filmed build only: the count tapped on S09 before the camera starts. */
  | { readonly check: 'prayer'; readonly intended: RakaatCount }
  | { readonly check: 'qibla' };

/** Qibla uses no camera, so a refusal there goes to S19 and never to S17. */
export type CameraOpening = Exclude<Opening, { readonly check: 'qibla' }>;
