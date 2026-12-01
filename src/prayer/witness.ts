/**
 * The witness: whether the camera saw the whole of the prayer it was told to expect.
 *
 * It is a latch, not a reading taken when the session ends. By then the person has stood up
 * and walked to the phone, the counter's posture is `standing` and its `certain` may have
 * turned false on the way out of the frame (spec 6.2). So the latch closes at the one moment
 * that matters, the sitting after the last prostration, and afterwards only a further
 * prostration can undo it.
 *
 * `counter.ts` has one counter, so this is one line of evidence and not two that agree. The
 * witness never changes a verdict and is never shown before one (L15).
 */
import type { RakaatCount, Witness } from '../contract';
import type { PrayerState } from './counter';

export interface WitnessLatch {
  /** The counter held a posture at some sample: the camera saw something of a prayer. */
  readonly observed: boolean;
  /** At some sample the full count stood, the person sat, and the counter was still certain. */
  readonly latched: boolean;
  /** A prostration beyond the full count was entered. */
  readonly exceeded: boolean;
}

const INITIAL_LATCH: WitnessLatch = { observed: false, latched: false, exceeded: false };

export function initialWitnessLatch(): WitnessLatch {
  return INITIAL_LATCH;
}

const PROSTRATIONS_PER_RAKAAT = 2;

/** Shows the latch one state of the counter. Call it after every `reducePrayer`. */
export function reduceWitness(latch: WitnessLatch, prayerState: PrayerState, intended: RakaatCount): WitnessLatch {
  const full = PROSTRATIONS_PER_RAKAAT * intended;
  const observed = latch.observed || prayerState.posture !== 'unknown';
  const latched =
    latch.latched || (prayerState.prostrations === full && prayerState.posture === 'sitting' && prayerState.certain);
  const exceeded = latch.exceeded || prayerState.prostrations > full;

  const unchanged = observed === latch.observed && latched === latch.latched && exceeded === latch.exceeded;
  return unchanged ? latch : { observed, latched, exceeded };
}

/**
 * The latch as it stands, for whoever ends the session. `framingPassed` is `ready` of the
 * framing check: without it the counter had no calibrated body to read.
 *
 * `none` means the camera saw no posture at all. `confirmed` is the only value that ever shows
 * anything, and only after a verdict.
 */
export function witnessOf(latch: WitnessLatch, framingPassed: boolean): Witness {
  if (!latch.observed) return 'none';
  return framingPassed && latch.latched && !latch.exceeded ? 'confirmed' : 'unconfirmed';
}
