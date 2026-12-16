/**
 * The beat of a verdict (beat.ts), held against the simulation: `answer` is the step of the door's physical event
 * and `settle` the step from which it only comes to rest. The words and the cues of a verdict wait on these, so a
 * beat that drifted off the door's event would put the answer in words before the door had given it.
 */
import { describe, expect, it } from 'vitest';
import { BEATS, BEAT_GRACE_MS, beatDeadlineMs, beatOf, createBeatFeed, dueBeat, strikes } from './beat';
import { ASK, DIAL, ESTIMATE, HELD, HELD_ON_INK, PROCEED, REST, SEALED_STOP, STOP, dissolve, setting, standing, trace, travel } from './fixture';
import { stepsOfMs } from './spring';

const stepOf = (ms: number): number => stepsOfMs(ms);
/** The step with the greatest value of one channel, from `from` on. */
const peak = (values: readonly number[], from = 0): number => values.reduce((best, value, step) => (step >= from && value > (values[best] ?? 0) ? step : best), from);
/** A frame at 60 Hz, in steps of the simulation. */
const FRAME_STEPS = 2;

describe('BEATS: the answer of each verdict falls on the event of the door itself', () => {
  it('stop: the step the leading bar first reaches level, with the glaze whole on that step and not before', () => {
    const poses = trace(travel(HELD, STOP));
    const lock = poses.findIndex((pose) => pose.boltDeg >= 90);
    expect(stepOf(BEATS.stop.answer)).toBe(lock);
    expect(poses[lock]?.fire).toBe(1);
    expect(poses[lock - 1]?.fire).toBeLessThan(1);
    // From their deepest the bars only seat on the pins.
    expect(stepOf(BEATS.stop.settle)).toBe(peak(poses.map((pose) => pose.boltDeg)));
  });

  it('ask: the step the token first reaches its stop, blue; it settles from the far point of its swing', () => {
    const poses = trace(travel(HELD_ON_INK, ASK));
    const land = poses.findIndex((pose) => pose.arm >= 1);
    expect(stepOf(BEATS.ask.answer)).toBe(land);
    expect(poses[land]?.fire).toBe(1);
    const far = peak(poses.map((pose) => pose.arm));
    expect(far).toBeGreaterThan(land);
    expect(Math.abs(stepOf(BEATS.ask.settle) - far)).toBeLessThanOrEqual(FRAME_STEPS);
  });

  it('proceed: the top of the swing, with the glaze whole; it settles from the bottom of the swing back', () => {
    const poses = trace(travel(HELD_ON_INK, PROCEED));
    const leaves = poses.map((pose) => pose.leafDeg);
    const top = peak(leaves);
    const answer = stepOf(BEATS.proceed.answer);
    expect(Math.abs(answer - top)).toBeLessThanOrEqual(1);
    expect(poses[answer]?.fire).toBe(1);
    expect(poses[answer - 1]?.fire).toBeLessThan(1);
    const back = leaves.reduce((low, value, step) => (step > top && value < (leaves[low] ?? 0) ? step : low), top);
    expect(stepOf(BEATS.proceed.settle)).toBe(back);
  });

  it('estimate: the step the light starts up through the doorway, with the door most of the way round and open, and nothing rebounds after it', () => {
    const poses = trace(travel(DIAL, ESTIMATE));
    const answer = stepOf(BEATS.estimate.answer);
    // The last step before the light moves: the eye has the turn and the opening to watch until here, and the light after.
    expect(answer).toBe(poses.findIndex((pose) => pose.beyond > (poses[0]?.beyond ?? 0)) - 1);
    const turned = (step: number): number => 1 - Math.abs(poses[step]?.yawRad ?? 0) / Math.abs(poses[0]?.yawRad ?? 1);
    const opened = (step: number): number => (poses[step]?.leafDeg ?? 0) / (poses.at(-1)?.leafDeg ?? 1);
    expect(turned(answer)).toBeGreaterThan(0.75);
    expect(opened(answer)).toBeGreaterThan(0.75);
    expect(BEATS.estimate.settle).toBe(BEATS.estimate.answer);
    expect(poses.some((pose) => pose.fire > 0)).toBe(false);
  });

  it('strikes on a stop, an ask and a proceed, where a rebound follows the answer, and not on the estimate', () => {
    expect([strikes('stop'), strikes('ask'), strikes('proceed'), strikes('estimate')]).toEqual([true, true, true, false]);
  });

  it('puts every settle at or after its answer and before the door is at rest', () => {
    const rests = { proceed: trace(travel(HELD_ON_INK, PROCEED)), stop: trace(travel(HELD, STOP)), ask: trace(travel(HELD_ON_INK, ASK)), estimate: trace(travel(DIAL, ESTIMATE)) } as const;
    for (const beat of ['proceed', 'stop', 'ask', 'estimate'] as const) {
      expect(BEATS[beat].settle).toBeGreaterThanOrEqual(BEATS[beat].answer);
      expect(stepOf(BEATS[beat].settle)).toBeLessThan(rests[beat].length - 1);
      expect(beatDeadlineMs(beat)).toBe(BEATS[beat].answer + BEAT_GRACE_MS);
    }
  });
});

describe('beatOf: which change of door delivers an answer', () => {
  it('is the stance a live door travels into, for each of the four verdicts', () => {
    expect(beatOf(HELD, travel(HELD, STOP))).toBe('stop');
    expect(beatOf(HELD_ON_INK, travel(HELD_ON_INK, PROCEED))).toBe('proceed');
    expect(beatOf(HELD_ON_INK, travel(HELD_ON_INK, ASK))).toBe('ask');
    expect(beatOf(DIAL, travel(DIAL, ESTIMATE))).toBe('estimate');
  });

  it('is nothing for a sealed repeat or any dissolve: one cross-dissolve and no more (L13)', () => {
    expect(beatOf(HELD, dissolve(HELD, SEALED_STOP))).toBeNull();
    expect(beatOf(HELD, dissolve(HELD, STOP))).toBeNull();
    expect(beatOf(HELD, travel(HELD, SEALED_STOP))).toBeNull();
  });

  it('is nothing when the door is already in the stance, when it leaves one, and when nothing stood before', () => {
    const source = setting(STOP.stance, { view: 'source', backing: STOP.backing });
    expect(beatOf(source, travel(source, STOP))).toBeNull();
    expect(beatOf(STOP, travel(STOP, REST))).toBeNull();
    expect(beatOf(REST, travel(REST, HELD))).toBeNull();
    expect(beatOf(null, standing(STOP))).toBeNull();
  });
});

describe('dueBeat: the step of the simulation a beat falls on', () => {
  it('counts from the step the door was sent on', () => {
    expect(dueBeat(HELD, travel(HELD, STOP), false, 0)).toEqual({ beat: 'stop', step: 66 });
    expect(dueBeat(HELD, travel(HELD, STOP), false, 240)).toEqual({ beat: 'stop', step: 306 });
    expect(dueBeat(HELD, travel(HELD, REST), false, 0)).toBeNull();
  });

  it('under reduced motion is the swap of the one cross-dissolve, where the end door stands', () => {
    // 75 ms of the 150 ms dissolve: nine steps.
    expect(dueBeat(HELD, travel(HELD, STOP), true, 0)).toEqual({ beat: 'stop', step: 9 });
  });
});

describe('createBeatFeed', () => {
  it('counts each beat and tells whoever listens, until they stop listening', () => {
    const feed = createBeatFeed();
    let heard = 0;
    const stop = feed.subscribe(() => {
      heard += 1;
    });
    expect(feed.count()).toBe(0);
    feed.strike();
    expect([feed.count(), heard]).toEqual([1, 1]);
    stop();
    feed.strike();
    expect([feed.count(), heard]).toEqual([2, 1]);
  });
});
