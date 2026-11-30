import { describe, expect, it } from 'vitest';
import { DEFAULT_COUNTER_CONFIG, initialPrayerState, reducePrayer, type Posture, type PrayerState } from './counter';

const FRAME_MS = 100;

/** Feeds `posture` for `durationMs` at 10 samples per second and returns the new state and clock. */
function hold(state: PrayerState, clock: number, posture: Posture, durationMs: number, confidence = 0.9) {
  let next = state;
  let time = clock;
  for (let elapsed = 0; elapsed < durationMs; elapsed += FRAME_MS) {
    time += FRAME_MS;
    next = reducePrayer(next, { posture, confidence, timeMs: time });
  }
  return { state: next, clock: time };
}

function play(script: ReadonlyArray<readonly [Posture, number]>, start = initialPrayerState()) {
  let cursor = { state: start, clock: 0 };
  for (const [posture, durationMs] of script) cursor = hold(cursor.state, cursor.clock, posture, durationMs);
  return cursor.state;
}

const RAKAAT: ReadonlyArray<readonly [Posture, number]> = [
  ['standing', 4000],
  ['bowing', 1500],
  ['standing', 800],
  ['prostrating', 1500],
  ['sitting', 800],
  ['prostrating', 1500],
];

describe('reducePrayer', () => {
  it('starts with nothing counted', () => {
    const state = initialPrayerState();
    expect(state.rakaatCompleted).toBe(0);
    expect(state.inRakaat).toBeNull();
    expect(state.certain).toBe(true);
  });

  it('is in the first rakaat once the person stands', () => {
    const state = play([['standing', 1000]]);
    expect(state.inRakaat).toBe(1);
    expect(state.rakaatCompleted).toBe(0);
  });

  it('completes a rakaat on the second prostration, not the first', () => {
    const afterFirst = play(RAKAAT.slice(0, 5));
    expect(afterFirst.prostrations).toBe(1);
    expect(afterFirst.rakaatCompleted).toBe(0);
    expect(afterFirst.inRakaat).toBe(1);

    const afterSecond = play(RAKAAT);
    expect(afterSecond.prostrations).toBe(2);
    expect(afterSecond.rakaatCompleted).toBe(1);
  });

  it('counts a full four rakaat prayer with both sittings', () => {
    const state = play([
      ...RAKAAT,
      ...RAKAAT,
      ['sitting', 5000],
      ...RAKAAT,
      ...RAKAAT,
      ['sitting', 8000],
    ]);
    expect(state.rakaatCompleted).toBe(4);
    expect(state.inRakaat).toBeNull();
    expect(state.certain).toBe(true);
  });

  it('moves to the next rakaat when the person stands again', () => {
    const state = play([...RAKAAT, ['standing', 1000]]);
    expect(state.rakaatCompleted).toBe(1);
    expect(state.inRakaat).toBe(2);
  });

  it('counts one long prostration once', () => {
    const state = play([['standing', 1000], ['prostrating', 20000]]);
    expect(state.prostrations).toBe(1);
  });

  it('ignores a flicker shorter than the hold time', () => {
    const state = play([
      ['standing', 1000],
      ['prostrating', 1500],
      ['sitting', DEFAULT_COUNTER_CONFIG.minHoldMs - FRAME_MS],
      ['prostrating', 1500],
    ]);
    expect(state.prostrations).toBe(1);
  });

  it('ignores samples below the confidence gate', () => {
    let cursor = hold(initialPrayerState(), 0, 'standing', 1000);
    cursor = hold(cursor.state, cursor.clock, 'prostrating', 2000, DEFAULT_COUNTER_CONFIG.minConfidence - 0.01);
    expect(cursor.state.prostrations).toBe(0);
    expect(cursor.state.posture).toBe('standing');
  });

  it('marks the count uncertain after losing the person mid prayer, and keeps the lower count', () => {
    const state = play([...RAKAAT, ['standing', 1000], ['unknown', DEFAULT_COUNTER_CONFIG.lostAfterMs + 500], ['standing', 1000]]);
    expect(state.certain).toBe(false);
    expect(state.rakaatCompleted).toBe(1);
  });

  it('stays certain when tracking is lost before the prayer starts', () => {
    const state = play([['unknown', DEFAULT_COUNTER_CONFIG.lostAfterMs + 500], ['standing', 1000]]);
    expect(state.certain).toBe(true);
  });

  it('treats a long silence between samples as lost tracking', () => {
    const started = play([...RAKAAT, ['standing', 1000]]);
    const later = reducePrayer(started, {
      posture: 'standing',
      confidence: 0.9,
      timeMs: started.lastSampleMs + DEFAULT_COUNTER_CONFIG.lostAfterMs + 1,
    });
    expect(later.certain).toBe(false);
  });

  it('does not mutate the previous state', () => {
    const before = play([['standing', 1000]]);
    const snapshot = JSON.stringify(before);
    reducePrayer(before, { posture: 'prostrating', confidence: 0.9, timeMs: before.lastSampleMs + 5000 });
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it('rejects a sample that goes back in time', () => {
    const state = play([['standing', 1000]]);
    expect(() => reducePrayer(state, { posture: 'standing', confidence: 0.9, timeMs: state.lastSampleMs - 1 })).toThrow(RangeError);
  });
});
