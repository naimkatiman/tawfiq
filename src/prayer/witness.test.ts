import { describe, expect, it } from 'vitest';
import { RAKAAT_COUNTS, type RakaatCount, type Witness } from '../contract';
import { DEFAULT_COUNTER_CONFIG, initialPrayerState, reducePrayer, type Posture, type PrayerState } from './counter';
import { initialFramingState, reduceFraming } from './framing';
import { classifyPosture } from './posture';
import {
  SIDE_VIEW,
  THREE_QUARTER_VIEW,
  blend,
  bowing,
  project,
  prostrating,
  sitting,
  standing,
  type Skeleton,
  type View,
} from './stick.testkit';
import { initialWitnessLatch, reduceWitness, witnessOf, type WitnessLatch } from './witness';

const FRAME_MS = 100;

type Script = ReadonlyArray<readonly [Posture, number]>;

interface Session {
  readonly prayer: PrayerState;
  readonly latch: WitnessLatch;
  readonly clock: number;
}

const START: Session = { prayer: initialPrayerState(), latch: initialWitnessLatch(), clock: 0 };

/** Plays postures through the counter at 10 samples a second and shows every state to the latch. */
function play(script: Script, intended: RakaatCount, from: Session = START): Session {
  let { prayer, latch, clock } = from;
  for (const [posture, durationMs] of script) {
    for (let elapsed = 0; elapsed < durationMs; elapsed += FRAME_MS) {
      clock += FRAME_MS;
      prayer = reducePrayer(prayer, { posture, confidence: 0.9, timeMs: clock });
      latch = reduceWitness(latch, prayer, intended);
    }
  }
  return { prayer, latch, clock };
}

const RAKAAT: Script = [
  ['standing', 4000],
  ['bowing', 1500],
  ['standing', 800],
  ['prostrating', 1500],
  ['sitting', 800],
  ['prostrating', 1500],
];
const FINAL_SITTING: Script = [['sitting', 6000]];

/** A whole prayer of `count` rakaat, with the middle sitting where a longer prayer has one. */
function prayerOf(count: number): Script {
  const cycles = Array.from({ length: count }, (_, index): Script => {
    const middleSitting: Script = index === 1 && count > 2 ? [['sitting', 4000]] : [];
    return [...RAKAAT, ...middleSitting];
  });
  return [...cycles.flat(), ...FINAL_SITTING];
}

const witnessed = (session: Session, framingPassed = true): Witness => witnessOf(session.latch, framingPassed);

describe('the witness latch against counter.ts', () => {
  it('is none before the camera has seen any posture', () => {
    expect(witnessOf(initialWitnessLatch(), true)).toBe('none');
    expect(witnessOf(initialWitnessLatch(), false)).toBe('none');
    expect(witnessed(play([['unknown', 5000]], 4))).toBe('none');
  });

  it('confirms a full prayer of each length that ends sitting', () => {
    for (const intended of RAKAAT_COUNTS) {
      const session = play(prayerOf(intended), intended);
      expect(session.prayer.prostrations, `${intended} rakaat`).toBe(2 * intended);
      expect(witnessed(session), `${intended} rakaat`).toBe('confirmed');
    }
  });

  it('stays confirmed when the person stands up, walks to the phone and leaves the frame', () => {
    // The spec's own case (6.2): the touch that ends the session comes after the latch.
    const session = play([...prayerOf(4), ['standing', 1500], ['unknown', 3500]], 4);
    expect(session.prayer.posture).toBe('standing');
    expect(session.prayer.certain).toBe(false);
    expect(witnessed(session)).toBe('confirmed');
  });

  it('is unconfirmed after one more prostration than the prayer has', () => {
    const session = play([...prayerOf(4), ['prostrating', 1500]], 4);
    expect(witnessed(session)).toBe('unconfirmed');
  });

  it('is unconfirmed after the two extra prostrations of a prayer that was lengthened at its end', () => {
    const session = play([...prayerOf(3), ['prostrating', 1500], ['sitting', 800], ['prostrating', 1500], ['sitting', 3000]], 3);
    expect(witnessed(session)).toBe('unconfirmed');
  });

  it('never returns to confirmed once a further prostration was seen', () => {
    const over = play([...prayerOf(2), ['prostrating', 1500]], 2);
    const later = play([['sitting', 5000], ['standing', 2000]], 2, over);
    expect(witnessed(later)).toBe('unconfirmed');
  });

  it('is unconfirmed for a prayer that came up short', () => {
    for (const intended of RAKAAT_COUNTS) {
      const session = play(prayerOf(intended - 1), intended);
      expect(witnessed(session), `${intended - 1} of ${intended}`).toBe('unconfirmed');
    }
  });

  it('is unconfirmed when the first sitting of a longer prayer is all the camera saw of the count', () => {
    // Four prostrations and a sitting is a whole prayer of two, and half a prayer of four.
    const session = play([...RAKAAT, ...RAKAAT, ['sitting', 4000]], 4);
    expect(witnessed(session)).toBe('unconfirmed');
  });

  it('is unconfirmed when a prayer of four was filmed under an intended count of two', () => {
    const session = play(prayerOf(4), 2);
    expect(witnessed(session)).toBe('unconfirmed');
  });

  it('is unconfirmed when the session ends in the last prostration, before the sitting', () => {
    const session = play([...RAKAAT, ...RAKAAT], 2);
    expect(session.prayer.prostrations).toBe(4);
    expect(session.prayer.posture).toBe('prostrating');
    expect(witnessed(session)).toBe('unconfirmed');
  });

  it('is unconfirmed when the person was lost from view before the count was reached', () => {
    const lost: Script = [['unknown', DEFAULT_COUNTER_CONFIG.lostAfterMs + 500]];
    const session = play([...RAKAAT, ...lost, ...RAKAAT, ...FINAL_SITTING], 2);
    expect(session.prayer.prostrations).toBe(4);
    expect(session.prayer.posture).toBe('sitting');
    expect(session.prayer.certain).toBe(false);
    expect(witnessed(session)).toBe('unconfirmed');
  });

  it('reads certainty at the latch, not at the end of the session', () => {
    const latchedThenLost = play([...prayerOf(2), ['unknown', DEFAULT_COUNTER_CONFIG.lostAfterMs + 500]], 2);
    expect(latchedThenLost.prayer.certain).toBe(false);
    expect(witnessed(latchedThenLost)).toBe('confirmed');
  });

  it('is unconfirmed, whatever was seen, when the framing check had not passed', () => {
    for (const intended of RAKAAT_COUNTS) {
      expect(witnessed(play(prayerOf(intended), intended), false)).toBe('unconfirmed');
    }
  });

  it('latches on the first sitting sample after the last prostration, not later', () => {
    const upToLastProstration = play([...RAKAAT, ...RAKAAT], 2);
    expect(witnessed(upToLastProstration)).toBe('unconfirmed');
    const sat = play([['sitting', DEFAULT_COUNTER_CONFIG.minHoldMs + 2 * FRAME_MS]], 2, upToLastProstration);
    expect(sat.prayer.posture).toBe('sitting');
    expect(witnessed(sat)).toBe('confirmed');
  });

  it('does not change the latch or the prayer state it reads', () => {
    const session = play(prayerOf(2), 2);
    const before = JSON.stringify([session.latch, session.prayer]);
    reduceWitness(session.latch, { ...session.prayer, prostrations: 5 }, 2);
    expect(JSON.stringify([session.latch, session.prayer])).toBe(before);
  });

  it('returns the same latch when a sample changes nothing', () => {
    const session = play(prayerOf(2), 2);
    expect(reduceWitness(session.latch, session.prayer, 2)).toBe(session.latch);
  });
});

describe('the whole filmed path on synthetic figures', () => {
  const INFERENCE_MS = 1000 / 12;
  const BRIGHT = 0.5;

  type Key = readonly [Skeleton | null, number];

  /** One rakaat as key postures and how long each is held. A null skeleton is the body out of the model's reach. */
  const rakaatKeys = (): readonly Key[] => [
    [standing(), 4000],
    [bowing(88), 1500],
    [standing(3), 800],
    [null, 400],
    [prostrating(118, -5), 1500],
    [sitting(4), 900],
    [prostrating(122, 0), 1500],
  ];

  function prayerKeys(count: number): readonly Key[] {
    const cycles = Array.from({ length: count }, (_, index): readonly Key[] => {
      const rising: readonly Key[] = index < count - 1 && !(index === 1 && count > 2) ? [[null, 400]] : [];
      const middleSitting: readonly Key[] = index === 1 && count > 2 ? [[sitting(6), 4000], [null, 400]] : [];
      return [...rakaatKeys(), ...middleSitting, ...rising];
    });
    return [...cycles.flat(), [sitting(5), 6000]];
  }

  /** Runs framing, then the keys with a half-second glide between two figures of the same footing. */
  function film(keys: readonly Key[], view: View, intended: RakaatCount) {
    let framing = initialFramingState();
    let clock = 0;
    while (!framing.ready) {
      clock += INFERENCE_MS;
      if (clock > 10_000) throw new Error('The framing check never passed');
      framing = reduceFraming(framing, project(standing(), view), BRIGHT, clock);
    }
    const calibration = framing.calibration;
    if (calibration === null) throw new Error('A passed framing check has a calibration');

    let prayer = initialPrayerState();
    let latch = initialWitnessLatch();
    const GLIDE_MS = 500;
    let previous: Skeleton | null = null;
    for (const [figure, durationMs] of keys) {
      for (let elapsed = 0; elapsed < durationMs; elapsed += INFERENCE_MS) {
        clock += INFERENCE_MS;
        const gliding = figure !== null && previous !== null && elapsed < GLIDE_MS;
        const shown = figure === null ? null : gliding && previous !== null ? blend(previous, figure, elapsed / GLIDE_MS) : figure;
        const sample = classifyPosture(shown === null ? null : project(shown, view), calibration, clock);
        prayer = reducePrayer(prayer, sample);
        latch = reduceWitness(latch, prayer, intended);
      }
      previous = figure;
    }
    return { prayer, witness: witnessOf(latch, framing.ready) };
  }

  for (const [name, view] of [
    ['side-on', SIDE_VIEW],
    ['turned 60 degrees', { ...SIDE_VIEW, yaw: 60 }],
  ] as const) {
    for (const intended of RAKAAT_COUNTS) {
      it(`counts and confirms a prayer of ${intended}, ${name}`, () => {
        const { prayer, witness } = film(prayerKeys(intended), view, intended);
        expect(prayer.prostrations).toBe(2 * intended);
        expect(prayer.rakaatCompleted).toBe(intended);
        expect(prayer.posture).toBe('sitting');
        expect(witness).toBe('confirmed');
      });
    }
  }

  it('does not pass the framing check from a three-quarter view, so nothing is filmed from there', () => {
    expect(() => film(prayerKeys(2), THREE_QUARTER_VIEW, 2)).toThrow('The framing check never passed');
  });

  it('does not confirm a prayer of three under an intended count of four', () => {
    expect(film(prayerKeys(3), SIDE_VIEW, 4).witness).toBe('unconfirmed');
  });
});
