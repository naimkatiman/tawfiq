/**
 * What a sensing module hands to `decide` (spec section 6). An observation is a classified
 * fact, never a frame, a landmark or a heading: sensing modules do not see the ruleset and
 * the ruleset does not see raw sensor data (L8).
 */
import type { Reason } from './ids';

/**
 * In the first-match order of `classifyFood` (section 6.1). Step 4 of that list, an
 * unfinished ingredient list, is `no_record` again with its own reason.
 */
export const FOOD_KINDS = [
  'lookup_failed',
  'no_record',
  'prohibited_listed',
  'mark_recorded',
  'unstated_source',
  'nothing_flagged',
] as const;
export type FoodKind = (typeof FOOD_KINDS)[number];

/** The two ways a record can be missing. Each is also a `Reason`, shown on S06. */
export const NO_RECORD_REASONS = ['norecord', 'incomplete'] as const satisfies readonly Reason[];
export type NoRecordReason = (typeof NO_RECORD_REASONS)[number];

export type FoodObservation =
  /** Abort, 502 or non-JSON. Never cached, never sealed, never counted (section 6.1). */
  | { readonly check: 'food'; readonly kind: 'lookup_failed' }
  | { readonly check: 'food'; readonly kind: 'no_record'; readonly reason: NoRecordReason }
  /** `item` is the whole ingredient as the record prints it, not the matched word. */
  | { readonly check: 'food'; readonly kind: 'prohibited_listed'; readonly item: string }
  | { readonly check: 'food'; readonly kind: 'mark_recorded' }
  | { readonly check: 'food'; readonly kind: 'unstated_source'; readonly item: string }
  | { readonly check: 'food'; readonly kind: 'nothing_flagged' };

/**
 * A food observation that states something about a product. Only these get a doubt key, a
 * place in the facts cache and a seal: a failed lookup states nothing.
 */
export type FoodFact = Exclude<FoodObservation, { readonly kind: 'lookup_failed' }>;

export const RAKAAT_COUNTS = [2, 3, 4] as const;
export type RakaatCount = (typeof RAKAAT_COUNTS)[number];

/** What the person said the prayer was meant to be. `null` when nothing was filmed. */
export const INTENDED_COUNTS = [...RAKAAT_COUNTS, null] as const;
export type IntendedCount = (typeof INTENDED_COUNTS)[number];

/** The latch of `src/prayer/witness.ts` (section 6.2). It never changes a verdict (L15). */
export const WITNESSES = ['confirmed', 'unconfirmed', 'none'] as const;
export type Witness = (typeof WITNESSES)[number];

export const FILMED_VALUES = [false, true] as const;

export interface PrayerObservation {
  readonly check: 'prayer';
  /** Always false in the default build. The filmed path is off until C3 is answered. */
  readonly filmed: boolean;
  readonly intended: IntendedCount;
  readonly witness: Witness;
}

export const QIBLA_KINDS = ['aligned', 'unsettled'] as const;
export type QiblaKind = (typeof QIBLA_KINDS)[number];

export interface QiblaObservation {
  readonly check: 'qibla';
  readonly kind: QiblaKind;
}

export type Observation = FoodObservation | PrayerObservation | QiblaObservation;

/** The observation of a prayer that was not filmed, which is every prayer in the default build. */
export const UNFILMED_PRAYER: PrayerObservation = { check: 'prayer', filmed: false, intended: null, witness: 'none' };

/**
 * The whole prayer observation space, 2 x 4 x 3. The laws quantify over it ("for all
 * observations"), so the enumeration is written once, next to the type it enumerates.
 */
export const PRAYER_OBSERVATIONS: readonly PrayerObservation[] = FILMED_VALUES.flatMap((filmed) =>
  INTENDED_COUNTS.flatMap((intended) =>
    WITNESSES.map((witness): PrayerObservation => ({ check: 'prayer', filmed, intended, witness })),
  ),
);

export const QIBLA_OBSERVATIONS: readonly QiblaObservation[] = QIBLA_KINDS.map(
  (kind): QiblaObservation => ({ check: 'qibla', kind }),
);

/**
 * One food observation per kind and reason. `item` is free text from a record, so the space
 * is finite only up to that string: the caller supplies the ingredient to enumerate with.
 */
export function foodObservations(item: string): readonly FoodObservation[] {
  return [
    { check: 'food', kind: 'lookup_failed' },
    ...NO_RECORD_REASONS.map((reason): FoodObservation => ({ check: 'food', kind: 'no_record', reason })),
    { check: 'food', kind: 'prohibited_listed', item },
    { check: 'food', kind: 'mark_recorded' },
    { check: 'food', kind: 'unstated_source', item },
    { check: 'food', kind: 'nothing_flagged' },
  ];
}
