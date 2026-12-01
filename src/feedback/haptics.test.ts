import { describe, expect, it } from 'vitest';
import { HAPTIC_CUES } from '../contract';
import { createHaptics, HAPTIC_PATTERNS, type VibratorLike } from './haptics';

function recorder(result: boolean | 'throw' = true) {
  const calls: Array<number | number[]> = [];
  const nav: VibratorLike = {
    vibrate(pattern) {
      calls.push(pattern);
      if (result === 'throw') throw new TypeError('not allowed');
      return result;
    },
  };
  return { nav, calls };
}

describe('haptics patterns (spec 9.2)', () => {
  it('sends the four listed patterns', () => {
    const expected: Record<string, number | number[]> = {
      lock: 8,
      proceed: 18,
      stop: [30, 40, 30],
      ask: [12, 60, 24],
    };
    for (const cue of HAPTIC_CUES) {
      const { nav, calls } = recorder();
      expect(createHaptics(() => nav).vibrate(cue)).toBe(true);
      expect(calls).toEqual([expected[cue]]);
    }
  });

  it('has a pattern for every cue in the contract', () => {
    expect(Object.keys(HAPTIC_PATTERNS).sort()).toEqual([...HAPTIC_CUES].sort());
  });

  it('hands the browser a copy, so a caller cannot change the table', () => {
    const { nav, calls } = recorder();
    createHaptics(() => nav).vibrate('stop');
    const sent = calls[0];
    expect(Array.isArray(sent)).toBe(true);
    (sent as number[]).push(999);
    const again = recorder();
    createHaptics(() => again.nav).vibrate('stop');
    expect(again.calls).toEqual([[30, 40, 30]]);
  });
});

describe('haptics where vibration is missing or refused', () => {
  it('returns false and does nothing when there is no navigator (iPhone, server)', () => {
    expect(createHaptics(() => undefined).vibrate('stop')).toBe(false);
  });

  it('returns false when the navigator has no vibrate member (iOS Safari)', () => {
    expect(createHaptics(() => ({}) as VibratorLike).vibrate('proceed')).toBe(false);
  });

  it('returns false when the browser declines, as it does without a prior tap', () => {
    const { nav, calls } = recorder(false);
    expect(createHaptics(() => nav).vibrate('lock')).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('returns false and does not throw when vibrate throws', () => {
    const { nav } = recorder('throw');
    expect(() => createHaptics(() => nav).vibrate('ask')).not.toThrow();
    expect(createHaptics(() => nav).vibrate('ask')).toBe(false);
  });
});
