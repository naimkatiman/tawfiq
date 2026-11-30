/**
 * Turns a stream of body postures into a rakaat count.
 *
 * A rakaat is complete on its second prostration, so the count never depends on detecting the
 * bow or the standing. When the camera loses the person mid prayer the count is marked
 * uncertain: a prostration may have been missed, so what remains is the lower, certain number.
 * That mirrors the ruling for a worshipper in doubt, who builds on the lesser count.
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
