import { describe, expect, it } from 'vitest';
import { QIBLA_OBSERVATIONS } from '../contract';
import { qiblaBearing, type Coordinates } from './bearing';
import { circularStdDeg, initialQiblaGate, reduceQibla, type QiblaGateResult, type QiblaInput } from './gate';
import type { OrientationReading } from './heading';

const KUALA_LUMPUR: Coordinates = { latitude: 3.139, longitude: 101.687 };
const BEARING = qiblaBearing(KUALA_LUMPUR);

const wrap = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** A flat phone whose screen top points at `heading`. Flat: alpha = 360 - heading (heading.ts, flat branch). */
const androidReading = (heading: number, beta = 0, gamma = 0): OrientationReading => ({
  alpha: wrap(360 - heading),
  beta,
  gamma,
});
const iosReading = (heading: number, beta = 0, gamma = 0): OrientationReading => ({
  alpha: null,
  beta,
  gamma,
  webkitCompassHeading: wrap(heading),
});

const orient = (reading: OrientationReading, compassAccuracy: number | null = null): QiblaInput => ({
  kind: 'orientation',
  reading,
  compassAccuracy,
});
const located = (position: Coordinates = KUALA_LUMPUR): QiblaInput => ({ kind: 'location', position });
const TICK: QiblaInput = { kind: 'tick' };

/** Feeds the inputs in order, each at its own time, from a gate started at 0. */
function run(steps: readonly (readonly [number, QiblaInput])[]): readonly QiblaGateResult[] {
  let state = initialQiblaGate(0);
  return steps.map(([at, input]) => {
    const result = reduceQibla(state, input, at);
    state = result.state;
    return result;
  });
}

/** Location at 0, then one reading every 100 ms up to and including `until`. */
function stream(until: number, make: (at: number) => QiblaInput): readonly (readonly [number, QiblaInput])[] {
  const steps: (readonly [number, QiblaInput])[] = [[0, located()]];
  for (let at = 0; at <= until; at += 100) steps.push([at, make(at)]);
  return steps;
}

const at = (results: readonly QiblaGateResult[], steps: readonly (readonly [number, QiblaInput])[], time: number) => {
  const index = steps.findIndex(([when, input], i) => when === time && input.kind !== 'location' && i >= 0);
  const result = results[index];
  if (result === undefined) throw new Error(`no step at ${time}`);
  return result;
};

describe('circularStdDeg', () => {
  it('matches the ordinary standard deviation for a tight spread', () => {
    // Population std of [10, 12] is 1.
    expect(circularStdDeg([10, 12])).toBeCloseTo(1, 1);
    expect(circularStdDeg([8, 12, 8, 12])).toBeCloseTo(2, 1);
  });

  it('does not care where the 0 to 360 seam falls', () => {
    expect(circularStdDeg([359, 1])).toBeCloseTo(circularStdDeg([9, 11]), 6);
  });

  it('is 0 for identical headings and unbounded for opposite ones', () => {
    expect(circularStdDeg([123, 123, 123])).toBe(0);
    expect(circularStdDeg([0, 180])).toBe(Number.POSITIVE_INFINITY);
    expect(circularStdDeg([])).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('reduceQibla bearing and delta', () => {
  it('sanity: the bearing from Kuala Lumpur is about 292.5 degrees', () => {
    expect(BEARING).toBeGreaterThan(292);
    expect(BEARING).toBeLessThan(293.5);
  });

  it('has no delta before a position and a heading are both known', () => {
    const [first, second] = run([
      [0, orient(androidReading(10))],
      [100, located()],
    ]);
    expect(first?.deltaDeg).toBeNull();
    expect(second?.deltaDeg).not.toBeNull();
    const [onlyPosition] = run([[0, located()]]);
    expect(onlyPosition?.deltaDeg).toBeNull();
    expect(onlyPosition?.observation).toBeNull();
  });

  it('reports the shortest signed turn from the heading to the qibla', () => {
    const [, ahead] = run([
      [0, located()],
      [10, orient(androidReading(BEARING - 20))],
    ]);
    expect(ahead?.deltaDeg).toBeCloseTo(20, 6);
    const [, behind] = run([
      [0, located()],
      [10, orient(androidReading(BEARING + 30))],
    ]);
    expect(behind?.deltaDeg).toBeCloseTo(-30, 6);
  });

  it('wraps across north', () => {
    // Heading 5, bearing about 292.6: the qibla is about 72.4 degrees anticlockwise.
    const [, result] = run([
      [0, located()],
      [10, orient(androidReading(5))],
    ]);
    expect(result?.deltaDeg).toBeCloseTo(BEARING - 5 - 360, 6);
  });

  it('ignores a reading that has no earth-referenced heading', () => {
    const [, result] = run([
      [0, located()],
      [10, orient({ alpha: null, beta: 0, gamma: 0 })],
    ]);
    expect(result?.deltaDeg).toBeNull();
    expect(result?.accuracy).toBe('unread');
  });
});

describe('reduceQibla aligned', () => {
  it('settles aligned after readings of 500 ms and then a hold of 800 ms, on an iPhone', () => {
    const steps = stream(1500, () => orient(iosReading(BEARING + 2), 3));
    const results = run(steps);
    expect(at(results, steps, 1200).observation).toBeNull();
    expect(at(results, steps, 1300).observation).toEqual({ check: 'qibla', kind: 'aligned' });
  });

  it('settles aligned on an Android phone that holds steady', () => {
    // Jitter of one degree either side: a standard deviation of 1.
    const steps = stream(1500, (time) => orient(androidReading(BEARING + (time % 200 === 0 ? 1 : -1))));
    const results = run(steps);
    expect(at(results, steps, 1200).observation).toBeNull();
    expect(at(results, steps, 1300).observation).toEqual({ check: 'qibla', kind: 'aligned' });
  });

  it('stays settled with the same observation after the person moves away', () => {
    const steps: (readonly [number, QiblaInput])[] = [...stream(1300, () => orient(iosReading(BEARING), 2))];
    steps.push([1400, orient(iosReading(BEARING + 90), 2)]);
    const results = run(steps);
    expect(results[results.length - 1]?.observation).toEqual({ check: 'qibla', kind: 'aligned' });
  });

  it('never starts a hold while the phone is more than 5 degrees off', () => {
    const steps = stream(5000, () => orient(iosReading(BEARING + 7), 2));
    const results = run(steps);
    expect(results.every((result) => result.observation === null)).toBe(true);
  });

  it('keeps a hold through a drift to 7 degrees but breaks it above 8', () => {
    // Hold starts at 500 (first ok reading, inside 5). A 7 degree drift does not break it.
    const drift = stream(1300, (time) => orient(iosReading(BEARING + (time >= 700 && time <= 900 ? 7 : 1)), 2));
    expect(at(run(drift), drift, 1300).observation).toEqual({ check: 'qibla', kind: 'aligned' });

    // A 9 degree reading at 900 breaks it: the hold restarts at 1000 and settles at 1800.
    const broken = stream(2000, (time) => orient(iosReading(BEARING + (time === 900 ? 9 : 1)), 2));
    const results = run(broken);
    expect(at(results, broken, 1300).observation).toBeNull();
    expect(at(results, broken, 1700).observation).toBeNull();
    expect(at(results, broken, 1800).observation).toEqual({ check: 'qibla', kind: 'aligned' });
  });

  it('does not count a hold across a gap in the readings', () => {
    // Readings stop after 600. The ticks that follow must not finish the hold from stale data.
    const steps: (readonly [number, QiblaInput])[] = [...stream(600, () => orient(iosReading(BEARING), 2))];
    for (let time = 700; time <= 2000; time += 100) steps.push([time, TICK]);
    const results = run(steps);
    expect(results.every((result) => result.observation === null)).toBe(true);
  });

  it('does not count a hold across a gap even when no tick arrived during it', () => {
    // The hold starts at 500. The next reading is 800 ms later, so 1300 ms after the hold began.
    const steps: (readonly [number, QiblaInput])[] = [...stream(600, () => orient(iosReading(BEARING), 2))];
    steps.push([1400, orient(iosReading(BEARING), 2)]);
    const results = run(steps);
    expect(results[results.length - 1]?.observation).toBeNull();
  });
});

describe('reduceQibla trust', () => {
  const alignedFor = (make: (time: number) => QiblaInput) => {
    const steps = stream(3000, make);
    const results = run(steps);
    return { results, settledAligned: results.some((r) => r.observation?.kind === 'aligned') };
  };

  it('trusts an iPhone only when it declares an accuracy of 0 to 5 degrees', () => {
    expect(alignedFor(() => orient(iosReading(BEARING), 0)).settledAligned).toBe(true);
    expect(alignedFor(() => orient(iosReading(BEARING), 5)).settledAligned).toBe(true);
    for (const accuracy of [5.5, 6, 15, -1]) {
      const { results, settledAligned } = alignedFor(() => orient(iosReading(BEARING), accuracy));
      expect(settledAligned).toBe(false);
      expect(results[results.length - 1]?.trusted).toBe(false);
    }
  });

  it('does not trust an iPhone that declares no accuracy', () => {
    expect(alignedFor(() => orient(iosReading(BEARING), null)).settledAligned).toBe(false);
  });

  it('does not trust an Android heading that swings, and shows the hint', () => {
    // Alternating 4 degrees either side: a standard deviation of about 4, over the limit of 3.
    const { results, settledAligned } = alignedFor((time) =>
      orient(androidReading(BEARING + (time % 200 === 0 ? 4 : -4))),
    );
    expect(settledAligned).toBe(false);
    expect(results[results.length - 1]?.trusted).toBe(false);
  });

  it('accepts a heading that jitters by 2.5 degrees', () => {
    expect(
      alignedFor((time) => orient(androidReading(BEARING + (time % 200 === 0 ? 2.5 : -2.5)))).settledAligned,
    ).toBe(true);
  });

  it('judges no compass untrustworthy before there is anything to judge', () => {
    const [first] = run([
      [0, located()],
      [10, orient(androidReading(BEARING + 40))],
    ]).slice(1);
    expect(first?.trusted).toBe(true);
    expect(first?.observation).toBeNull();
  });

  it('needs the phone flat: beta and gamma inside 30 degrees', () => {
    for (const [beta, gamma] of [
      [40, 0],
      [-35, 0],
      [0, 31],
      [0, -45],
      [80, 0],
    ] as const) {
      expect(alignedFor(() => orient(iosReading(BEARING, beta, gamma), 2)).settledAligned).toBe(false);
    }
    expect(alignedFor(() => orient(iosReading(BEARING, 25, -25), 2)).settledAligned).toBe(true);
  });
});

describe('reduceQibla unsettled', () => {
  it('is unsettled at once for a position outside Malaysia', () => {
    const jeddah: Coordinates = { latitude: 21.54, longitude: 39.17 };
    const london: Coordinates = { latitude: 51.5, longitude: -0.12 };
    for (const position of [jeddah, london]) {
      const [result] = run([[0, located(position)]]);
      expect(result?.observation).toEqual({ check: 'qibla', kind: 'unsettled' });
    }
  });

  it('treats the region edges as inside and just beyond them as outside', () => {
    const inside: Coordinates[] = [
      { latitude: 0.5, longitude: 99 },
      { latitude: 7.5, longitude: 120 },
    ];
    const outside: Coordinates[] = [
      { latitude: 0.49, longitude: 101 },
      { latitude: 7.51, longitude: 101 },
      { latitude: 3, longitude: 98.9 },
      { latitude: 3, longitude: 120.1 },
      { latitude: Number.NaN, longitude: 101 },
      { latitude: 3, longitude: Number.POSITIVE_INFINITY },
    ];
    for (const position of inside) expect(run([[0, located(position)]])[0]?.observation).toBeNull();
    for (const position of outside) {
      expect(run([[0, located(position)]])[0]?.observation).toEqual({ check: 'qibla', kind: 'unsettled' });
    }
  });

  it('gives up after 12 seconds without an aligned hold', () => {
    const steps: (readonly [number, QiblaInput])[] = [
      [0, located()],
      [11_999, TICK],
      [12_000, TICK],
    ];
    const [, before, after] = run(steps);
    expect(before?.observation).toBeNull();
    expect(after?.observation).toEqual({ check: 'qibla', kind: 'unsettled' });
  });

  it('gives up even while the person is turning through readings', () => {
    const steps = stream(12_000, (time) => orient(iosReading(time / 30), 2));
    const results = run(steps);
    expect(at(results, steps, 11_900).observation).toBeNull();
    expect(results[results.length - 1]?.observation).toEqual({ check: 'qibla', kind: 'unsettled' });
  });

  it('keeps unsettled once it has settled, whatever comes next', () => {
    const steps = [
      [0, located({ latitude: 51.5, longitude: -0.12 })],
      ...stream(1500, () => orient(iosReading(BEARING), 2)).slice(1),
    ] as const;
    const results = run(steps);
    expect(results.every((result) => result.observation?.kind === 'unsettled')).toBe(true);
  });
});

describe('reduceQibla accuracy kind and purity', () => {
  it('records what the gate could test on this phone', () => {
    expect(run([[0, orient(iosReading(10), 3)]])[0]?.accuracy).toBe('declared');
    expect(run([[0, orient(androidReading(10))]])[0]?.accuracy).toBe('undeclared');
    expect(run([[0, located()]])[0]?.accuracy).toBe('unread');
    // iOS with an invalid figure states none.
    expect(run([[0, orient(iosReading(10), -1)]])[0]?.accuracy).toBe('undeclared');
  });

  it('never returns an observation outside the contract', () => {
    const results = run(stream(2000, () => orient(iosReading(BEARING), 2)));
    for (const result of results) {
      if (result.observation !== null) expect(QIBLA_OBSERVATIONS).toContainEqual(result.observation);
    }
  });

  it('does not change the state it is given', () => {
    const state = initialQiblaGate(0);
    const frozen = JSON.stringify(state);
    const first = reduceQibla(state, located(), 0);
    reduceQibla(first.state, orient(iosReading(BEARING), 2), 100);
    expect(JSON.stringify(state)).toBe(frozen);
    expect(first.state).not.toBe(state);
  });
});
