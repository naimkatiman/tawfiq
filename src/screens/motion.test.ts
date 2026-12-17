/**
 * The DOM's share of the motion table (spec 3.4). The expected values are worked out by hand
 * from the closed form of a damped spring, with k = (2π/response)² and c = 4πζ/response.
 */
import { describe, expect, it } from 'vitest';
import { MODELS } from '../contract/samples.models';
import { MOTION, followVars, settleMs, springAt, springEasing, stagedWait, stagingOf, swapKey, waitKept, type DoorWait } from './motion';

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
    expect(MOTION.pressHoldMs).toBe(80);
    expect(MOTION.source).toEqual({ response: 0.45, zeta: 0.8 });
    expect(MOTION.followStepMs).toBe(50);
  });
});

// The door speaks first: the words of a verdict wait while the door has yet to deliver it (src/app/beatWatch.ts).
const STRUCK: DoorWait = { followMs: 75, struck: true };
const EASED: DoorWait = { followMs: 0, struck: false };

describe('stagedWait', () => {
  it('is the wait of the door for a verdict that mounts in it, and nothing for every other screen', () => {
    for (const model of Object.values(MODELS)) expect(stagedWait(model.layout, STRUCK), model.screen).toBe(model.layout === 'verdict' ? STRUCK : null);
  });

  it('is nothing once the door owes nothing: a sealed repeat, a quiet verdict, a verdict met again after its answer (L13)', () => {
    expect(stagedWait('verdict', null)).toBeNull();
  });
});

describe('stagingOf', () => {
  it('marks nothing on words that mounted in no wait, whatever the door owes later', () => {
    expect(stagingOf(null, null)).toEqual([]);
    expect(stagingOf(null, STRUCK)).toEqual([]);
  });

  it('holds staged words back while the door owes its answer, and lands them from the render in which it does not', () => {
    expect(stagingOf(STRUCK, STRUCK)).toEqual(['is-staged']);
    expect(stagingOf(STRUCK, null)).toEqual(['is-staged', 'is-landed']);
  });

  it('eases the key phrase in where the door strikes nothing', () => {
    expect(stagingOf(EASED, EASED)).toEqual(['is-staged', 'is-eased']);
    expect(stagingOf(EASED, null)).toEqual(['is-staged', 'is-landed', 'is-eased']);
  });
});

describe('waitKept', () => {
  it('follows the door while the words are on show: they land in the render the door owes nothing more', () => {
    expect(waitKept(false, STRUCK, STRUCK)).toBe(STRUCK);
    expect(waitKept(false, STRUCK, null)).toBeNull();
  });

  it('keeps the wait the words left in: a verdict left before the door answered stays staged and does not land on its way out', () => {
    // The door was sent on another move by the leaving, so it owes nothing more in the very render the words leave in.
    expect(stagingOf(STRUCK, waitKept(true, STRUCK, null))).toEqual(['is-staged']);
    // Words that had landed stay landed, whatever the door is sent for next.
    expect(stagingOf(STRUCK, waitKept(true, null, EASED))).toEqual(['is-staged', 'is-landed']);
  });
});

describe('followVars', () => {
  it('hands the wait it was told to the stylesheet, with the one step between the parts that follow', () => {
    expect(followVars(STRUCK)).toEqual({ '--follow-ms': '75ms', '--follow-step-ms': `${MOTION.followStepMs}ms` });
    expect(followVars(EASED)['--follow-ms']).toBe('0ms');
  });
});

describe('the press hold', () => {
  it('outlasts a lift by at least four frames at 60 Hz, and lasts no longer than the words take to leave', () => {
    expect(MOTION.pressHoldMs).toBeGreaterThanOrEqual((4 * 1000) / 60);
    // The pressed control leaves after the rest of its screen: a longer hold would keep the next screen waiting on it.
    expect(MOTION.pressHoldMs).toBeLessThanOrEqual(MOTION.textOutMs);
    // Under the 150 ms of the quiet dissolve, where nothing is held at all (L13).
    expect(MOTION.pressHoldMs).toBeLessThan(MOTION.dissolveMs);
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
