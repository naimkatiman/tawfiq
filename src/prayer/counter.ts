/**
 * Counts prostrations in a stream of body postures.
 *
 * What is counted: there is one counter, `prostrations`. It goes up by one each time
 * `prostrating` becomes the current posture, and a posture becomes current once it has been
 * seen without a break for `minHoldMs`. `rakaatCompleted` is that counter halved and rounded
 * down, so a rakaat completes on its second prostration. Standing, bowing and sitting change
 * the current posture and add nothing to the count.
 *
 * When `certain` turns false: once a first posture has been held, the person going unseen for
 * `lostAfterMs` does it, whether as samples under `minConfidence` for that long or as no
 * sample at all for longer than that. A prostration may have gone by unseen in that time, so
 * the counter may be short. `certain` stays false for the rest of the prayer. Going unseen
 * before the first posture leaves it true.
 */

export type Posture = 'standing' | 'bowing' | 'prostrating' | 'sitting' | 'unknown';

export interface PostureSample {
  readonly posture: Posture;
  /** Classifier confidence, 0 to 1. */
  readonly confidence: number;
  /** Monotonic clock in milliseconds. */
  readonly timeMs: number;
}

export interface CounterConfig {
  /** A posture must hold this long before it counts, which filters single-frame flicker. */
  readonly minHoldMs: number;
  /** Samples below this confidence are treated as "cannot see". */
  readonly minConfidence: number;
  /** Not seeing the person for this long mid prayer makes the count uncertain. */
  readonly lostAfterMs: number;
}

export const DEFAULT_COUNTER_CONFIG: CounterConfig = {
  minHoldMs: 400,
  minConfidence: 0.6,
  lostAfterMs: 3000,
};

export interface PrayerState {
  /** Last posture that held long enough to count. `unknown` only before the first one. */
  readonly posture: Posture;
  readonly candidate: Posture;
  readonly candidateSinceMs: number;
  readonly prostrations: number;
  readonly rakaatCompleted: number;
  /** The rakaat in progress, or null when none is (before starting, or sitting after a completed one). */
  readonly inRakaat: number | null;
  /** False once tracking was lost mid prayer. It never returns to true within the same prayer. */
  readonly certain: boolean;
  readonly unknownSinceMs: number | null;
  readonly lastSampleMs: number;
}

export function initialPrayerState(): PrayerState {
  return {
    posture: 'unknown',
    candidate: 'unknown',
    candidateSinceMs: 0,
    prostrations: 0,
    rakaatCompleted: 0,
    inRakaat: null,
    certain: true,
    unknownSinceMs: null,
    lastSampleMs: 0,
  };
}

const hasStarted = (state: PrayerState): boolean => state.posture !== 'unknown';

function enter(state: PrayerState, posture: Exclude<Posture, 'unknown'>, timeMs: number): PrayerState {
  const prostrations = state.prostrations + (posture === 'prostrating' ? 1 : 0);
  const rakaatCompleted = Math.floor(prostrations / 2);
  const midRakaat = prostrations % 2 === 1;
  const upright = posture === 'standing' || posture === 'bowing';
  return {
    ...state,
    posture,
    candidate: posture,
    candidateSinceMs: timeMs,
    prostrations,
    rakaatCompleted,
    inRakaat: midRakaat || upright ? rakaatCompleted + 1 : null,
  };
}

export function reducePrayer(
  state: PrayerState,
  sample: PostureSample,
  config: CounterConfig = DEFAULT_COUNTER_CONFIG,
): PrayerState {
  if (!Number.isFinite(sample.timeMs) || sample.timeMs < state.lastSampleMs) {
    throw new RangeError(`Sample time ${sample.timeMs} is earlier than the previous sample ${state.lastSampleMs}`);
  }

  const silentTooLong = hasStarted(state) && sample.timeMs - state.lastSampleMs > config.lostAfterMs;
  const seen: Posture = sample.confidence >= config.minConfidence ? sample.posture : 'unknown';
  const base: PrayerState = {
    ...state,
    lastSampleMs: sample.timeMs,
    certain: state.certain && !silentTooLong,
  };

  if (seen === 'unknown') {
    const unknownSinceMs = state.unknownSinceMs ?? sample.timeMs;
    const lost = hasStarted(state) && sample.timeMs - unknownSinceMs >= config.lostAfterMs;
    // A gap breaks any hold in progress: a posture has to be seen continuously to count.
    return { ...base, unknownSinceMs, candidate: state.posture, certain: base.certain && !lost };
  }

  const visible: PrayerState = { ...base, unknownSinceMs: null };
  if (seen === state.posture) return { ...visible, candidate: seen };
  if (seen !== state.candidate) return { ...visible, candidate: seen, candidateSinceMs: sample.timeMs };
  if (sample.timeMs - state.candidateSinceMs < config.minHoldMs) return visible;
  return enter(visible, seen, sample.timeMs);
}
