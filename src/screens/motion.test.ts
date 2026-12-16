/**
 * The DOM's share of the motion table (spec 3.4). The expected values are worked out by hand
 * from the closed form of a damped spring, with k = (2π/response)² and c = 4πζ/response.
 */
import { describe, expect, it } from 'vitest';
import { MODELS } from '../contract/samples.models';
import { BEATS } from '../door/beat';
import { PHASES } from '../door/motion';
import { MOTION, followVars, settleMs, springAt, springEasing, stagedBeat, swapKey } from './motion';

describe('springAt', () => {
  it('starts at 0 and comes to rest at 1', () => {
    expect(springAt(0.2, 1, 0)).toBe(0);
    expect(springAt(0.2, 1, 5)).toBeCloseTo(1, 9);
    expect(springAt(0.45, 0.8, 5)).toBeCloseTo(1, 9);
  });

  it('a critically damped spring is at 1 - e^(-2π)(1 + 2π) after one response time', () => {
    const expected = 1 - Math.exp(-2 * Math.PI) * (1 + 2 * Math.PI);
    expect(springAt(0.2, 1, 0.2)).toBeCloseTo(expected, 9);
    expect(springAt(0.38, 1, 0.38)).toBeCloseTo(expected, 9);
    // 0.9864: almost home, and never past it.
    expect(expected).toBeCloseTo(0.9864, 4);
    for (let t = 0; t < 1; t += 0.01) expect(springAt(0.2, 1, t)).toBeLessThanOrEqual(1);
  });

  it('at damping 0.8 it overshoots once, by e^(-πζ/√(1-ζ²)), half a damped period in', () => {
    // ζ = 0.8 gives √(1-ζ²) = 0.6: the peak is at (response / 2) / 0.6 and stands e^(-4π/3) over.
    const peakAt = 0.45 / 2 / 0.6;
    const over = Math.exp((-4 * Math.PI) / 3);
    expect(springAt(0.45, 0.8, peakAt)).toBeCloseTo(1 + over, 9);
    expect(over).toBeCloseTo(0.0152, 4);
    for (let t = 0; t < 2; t += 0.005) expect(springAt(0.45, 0.8, t)).toBeLessThanOrEqual(1 + over + 1e-9);
  });

  it('refuses a spring that would never settle or has no time base', () => {
    expect(() => springAt(0, 1, 0.1)).toThrow(RangeError);
    expect(() => springAt(0.2, 0, 0.1)).toThrow(RangeError);
    expect(() => springAt(0.2, 1.5, 0.1)).toThrow(RangeError);
    expect(() => springAt(0.2, 1, -1)).toThrow(RangeError);
  });
});

describe('settleMs', () => {
  it('matches the two settle times the spec computes, to within a frame', () => {
    // Section 3.4: "response 0.22 s settles in about 204 ms and 0.38 s in about 353 ms".
    expect(Math.abs(settleMs(0.22, 1, 0.02) - 204)).toBeLessThan(9);
    expect(Math.abs(settleMs(0.38, 1, 0.02) - 353)).toBeLessThan(9);
  });

  it('is longer for a tighter tolerance and scales with the response', () => {
    expect(settleMs(0.2, 1, 0.005)).toBeGreaterThan(settleMs(0.2, 1, 0.02));
    // Twice the response is twice the time, give or take the 1/120 s steps both are rounded up to.
    expect(Math.abs(settleMs(0.4, 1, 0.02) - 2 * settleMs(0.2, 1, 0.02))).toBeLessThanOrEqual(1000 / 120 + 1e-9);
  });
});

describe('springEasing', () => {
  it('is a CSS linear() curve from 0 to 1 that follows the spring', () => {
    const { easing, ms } = springEasing(0.45, 0.8);
    expect(easing.startsWith('linear(0, ')).toBe(true);
    expect(easing.endsWith(', 1)')).toBe(true);
    const stops = easing.slice('linear('.length, -1).split(', ').map(Number);
    expect(stops.every(Number.isFinite)).toBe(true);
    expect(stops.length).toBeGreaterThanOrEqual(12);
    // The curve passes its end value once and comes back: the overshoot survives the sampling.
    expect(Math.max(...stops)).toBeGreaterThan(1);
    expect(Math.max(...stops)).toBeLessThan(1.02);
    stops.slice(1, -1).forEach((value, i) => {
      const t = ((i + 1) / (stops.length - 1)) * (ms / 1000);
      expect(value).toBeCloseTo(springAt(0.45, 0.8, t), 3);
    });
  });

  it('never overshoots at critical damping', () => {
    const stops = springEasing(0.2, 1).easing.slice('linear('.length, -1).split(', ').map(Number);
    expect(Math.max(...stops)).toBe(1);
    expect([...stops].sort((a, b) => a - b)).toEqual(stops);
  });
});

describe('MOTION', () => {
  it('holds the DOM rows of the motion table', () => {
    expect(MOTION.textInMs).toBe(120);
    expect(MOTION.textOutMs).toBe(80);
    expect(MOTION.textRisePx).toBe(6);
    expect(MOTION.dissolveMs).toBe(150);
    expect(MOTION.stageMs).toBe(240);
    expect(MOTION.pressScale).toBe(0.96);
    expect(MOTION.press).toEqual({ response: 0.2, zeta: 1 });
    expect(MOTION.source).toEqual({ response: 0.45, zeta: 0.8 });
    expect(MOTION.followStepMs).toBe(50);
  });
});

// The door speaks first: the words of a verdict the door is delivering wait for its beat (src/door/beat.ts).
describe('stagedBeat', () => {
  it('is the beat of the door for each verdict that arrives from its question or its dial', () => {
    expect(stagedBeat(MODELS.S03, MODELS.S04)).toBe('proceed');
    expect(stagedBeat(MODELS.S03, MODELS.S05)).toBe('stop');
    expect(stagedBeat(MODELS.S03, MODELS.S06)).toBe('ask');
    expect(stagedBeat(MODELS.S14, MODELS.S15)).toBe('estimate');
  });

  it('is nothing for a sealed repeat, a quiet verdict and the handover: they keep the one cross-dissolve (L13)', () => {
    expect(stagedBeat(MODELS.S02, MODELS.S07)).toBeNull();
    expect(stagedBeat(MODELS.S03, MODELS.S21)).toBeNull();
    expect(stagedBeat(MODELS.S08, MODELS.S16)).toBeNull();
  });

  it('is nothing when the door already stands in the answer, and for any screen that is no verdict', () => {
    // Back from the source view, and the same verdict in the other language.
    expect(stagedBeat(MODELS.S08, MODELS.S05)).toBeNull();
    expect(stagedBeat(MODELS.S05, { ...MODELS.S05, lang: 'ms' })).toBeNull();
    expect(stagedBeat(MODELS.S05, MODELS.S01)).toBeNull();
    expect(stagedBeat(MODELS.S02, MODELS.S03)).toBeNull();
    expect(stagedBeat(null, MODELS.S05)).toBeNull();
  });
});

describe('followVars', () => {
  it('reads the wait of the following words off the motion table of the door, and types no time of its own', () => {
    expect(followVars('stop')).toEqual({ '--follow-ms': `${PHASES.stop.bounce - PHASES.stop.recoil}ms`, '--follow-step-ms': '50ms' });
    expect(followVars('proceed')).toEqual({ '--follow-ms': `${PHASES.proceed.settle - PHASES.proceed.back}ms`, '--follow-step-ms': '50ms' });
    expect(followVars('ask')['--follow-ms']).toBe(`${BEATS.ask.settle - BEATS.ask.answer}ms`);
    // The estimate has no rebound: its words follow the light at once.
    expect(followVars('estimate')['--follow-ms']).toBe('0ms');
  });
});

describe('swapKey', () => {
  it('is the same while only a passing word changes, so the screen does not blink', () => {
    const look = MODELS.S02;
    if (look.layout !== 'sense') throw new Error('S02 sample must be a sense screen');
    expect(swapKey({ ...look, note: null })).toBe(swapKey(look));
    expect(swapKey({ ...look, hint: 'More light' })).toBe(swapKey(look));
    const stop = MODELS.S05;
    if (stop.layout !== 'verdict') throw new Error('S05 sample must be a verdict');
    expect(swapKey({ ...stop, dimmed: true })).toBe(swapKey(stop));
    const type = MODELS.S26;
    if (type.layout !== 'type') throw new Error('S26 sample must be the number screen');
    expect(swapKey({ ...type, error: null })).toBe(swapKey(type));
  });

  it('differs between any two of the 26 screens, and between two languages', () => {
    const keys = Object.values(MODELS).map(swapKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(swapKey({ ...MODELS.S01, lang: 'ms' })).not.toBe(swapKey(MODELS.S01));
  });

  it('differs between two questions on one screen and two entries on one screen', () => {
    const first = MODELS.S12;
    if (first.layout !== 'question') throw new Error('S12 sample must be a question');
    expect(swapKey({ ...first, questionId: 'prayer.q.sure', question: { text: 'Sure you missed something?', item: null } })).not.toBe(swapKey(first));
    const stop = MODELS.S05;
    if (stop.layout !== 'verdict') throw new Error('S05 sample must be a verdict');
    expect(swapKey({ ...stop, entryId: 'food.real-doubt' })).not.toBe(swapKey(stop));
  });
});
