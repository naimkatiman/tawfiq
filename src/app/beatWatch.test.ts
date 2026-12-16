/**
 * The one clock of a verdict (beatWatch.ts): what is held for the door's beat is let go by the door, in the frame of
 * its answer, and all of it together. A slow door is waited for. Only a door that has stopped drawing is given up on,
 * and a page out of sight is not counted as one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BEATS, BEAT_GRACE_MS } from '../door/beat';
import { drive, startDriver, tick, type Driver } from '../door/driver';
import { HELD, STOP, standing, travel } from '../door/fixture';
import { PHASES } from '../door/motion';
import { createBeatWatch, tokenOpens, waitOf, type BeatWatch } from './beatWatch';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** A watch with a vibration and a sound held for the stop, and a hearer that notes what is owed each time it is told. */
function held(): { readonly watch: BeatWatch; readonly given: string[]; readonly heard: (string | null)[] } {
  const watch = createBeatWatch();
  const given: string[] = [];
  const heard: (string | null)[] = [];
  watch.subscribe(() => heard.push(watch.owed()));
  watch.hold('stop', () => given.push('vibrate'));
  watch.hold('stop', () => given.push('sound'));
  return { watch, given, heard };
}

/**
 * A door at rest sent to a stop and drawn one frame every `frameMs` of wall time until it rests. Returns where the
 * cues were let go: in which frame, or by a timer between two frames, which is not the door's doing.
 */
function drawStop(watch: BeatWatch, given: readonly string[], frameMs: number): readonly string[] {
  const options = { reducedMotion: false };
  let driver: Driver = drive(tick(startDriver({ kind: 'live', state: standing(HELD) }, options), 0).driver, { kind: 'live', state: travel(HELD, STOP) }, options);
  const gave: string[] = [];
  for (let frame = 0; frame < 5000; frame += 1) {
    let had = given.length;
    const ticked = tick(driver, frame * frameMs);
    driver = ticked.driver;
    watch.frame();
    if (ticked.beat !== null) watch.reached(ticked.beat);
    if (given.length > had) gave.push(`frame ${frame}`);
    if (!ticked.again) return gave;
    had = given.length;
    vi.advanceTimersByTime(frameMs);
    if (given.length > had) gave.push(`a timer after frame ${frame}`);
  }
  throw new Error('The door never came to rest');
}

describe('createBeatWatch', () => {
  it('owes the beat from the first cue held for it, and lets the words and every cue go in the one call the door reports it', () => {
    const { watch, given, heard } = held();
    expect(watch.owed()).toBe('stop');
    expect(heard).toEqual(['stop']);
    expect(given).toEqual([]);
    watch.reached('stop');
    expect(given).toEqual(['vibrate', 'sound']);
    expect(heard).toEqual(['stop', null]);
    expect(watch.owed()).toBeNull();
    // Once: a second report and any length of quiet after it give nothing more.
    watch.reached('stop');
    vi.advanceTimersByTime(60_000);
    expect(given).toEqual(['vibrate', 'sound']);
    expect(heard).toEqual(['stop', null]);
  });

  it.each([
    ['60 Hz', 1000 / 60, 33],
    ['20 frames a second', 50, 17],
    ['15 frames a second', 1000 / 15, 17],
    ['5 frames a second', 200, 17],
  ])('waits for a door that draws slowly: at %s the cues go in the frame that draws the lock and not before', (_rate, frameMs, lockFrame) => {
    const { watch, given } = held();
    // A frame pays for 1/30 s of the door's clock at most, so a slow door locks later than 550 ms: on its own frame all the same.
    expect(drawStop(watch, given, frameMs)).toEqual([`frame ${lockFrame}`]);
    expect(given).toEqual(['vibrate', 'sound']);
    if (frameMs > 1000 / 30) expect(lockFrame * frameMs).toBeGreaterThan(BEATS.stop.answer + BEAT_GRACE_MS);
  });

  it('gives up on a door that has stopped drawing, a grace after its last frame: late and never lost', () => {
    const { watch, given, heard } = held();
    // A door that never draws at all (a lost context) is given the grace from the tap.
    vi.advanceTimersByTime(BEAT_GRACE_MS - 1);
    expect(given).toEqual([]);
    watch.frame();
    vi.advanceTimersByTime(BEAT_GRACE_MS - 1);
    expect(given).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(given).toEqual(['vibrate', 'sound']);
    expect(heard).toEqual(['stop', null]);
  });

  it('counts nothing while the page is out of sight, and starts the count again when it is back', () => {
    const { watch, given, heard } = held();
    vi.advanceTimersByTime(BEAT_GRACE_MS - 1);
    watch.seen(false);
    vi.advanceTimersByTime(60_000);
    expect(given).toEqual([]);
    expect(watch.owed()).toBe('stop');
    watch.seen(true);
    vi.advanceTimersByTime(BEAT_GRACE_MS - 1);
    expect(given).toEqual([]);
    // The door draws again on the page that is back, and delivers.
    watch.frame();
    watch.reached('stop');
    expect(given).toEqual(['vibrate', 'sound']);
    expect(heard).toEqual(['stop', null]);
  });

  it('puts down what it holds when told to forget: nothing is given, and the words are told the wait is over', () => {
    const { watch, given, heard } = held();
    watch.forget();
    expect(watch.owed()).toBeNull();
    expect(heard).toEqual(['stop', null]);
    watch.reached('stop');
    vi.advanceTimersByTime(60_000);
    expect(given).toEqual([]);
    // Nothing held: forgetting again tells no one.
    watch.forget();
    expect(heard).toEqual(['stop', null]);
  });

  it('lets nothing go for a beat that is not the one it owes, and drops the cues of a beat the door was sent on from', () => {
    const { watch, given } = held();
    watch.reached('ask');
    expect(given).toEqual([]);
    watch.hold('ask', () => given.push('vibrate ask'));
    expect(watch.owed()).toBe('ask');
    watch.reached('ask');
    expect(given).toEqual(['vibrate ask']);
  });

  it('stops telling a hearer that has stopped listening', () => {
    const watch = createBeatWatch();
    let told = 0;
    const stop = watch.subscribe(() => {
      told += 1;
    });
    watch.hold('stop', () => undefined);
    stop();
    watch.reached('stop');
    expect(told).toBe(1);
  });
});

describe('waitOf', () => {
  it('reads how long the words follow the answer off the motion table of the door, and types no time of its own', () => {
    expect(waitOf('stop')).toEqual({ followMs: PHASES.stop.bounce - PHASES.stop.recoil, struck: true });
    expect(waitOf('proceed')).toEqual({ followMs: PHASES.proceed.settle - PHASES.proceed.back, struck: true });
    expect(waitOf('ask')).toEqual({ followMs: BEATS.ask.settle - BEATS.ask.answer, struck: true });
    // The estimate strikes nothing and nothing rebounds: its words follow at once, and its key phrase eases in.
    expect(waitOf('estimate')).toEqual({ followMs: 0, struck: false });
  });
});

describe('tokenOpens', () => {
  it('opens the routes from an answer the door has given, and from nowhere else', () => {
    expect((['verdict', 'sealed', 'handover', 'home', 'question', 'source'] as const).filter((at) => tokenOpens(at, null))).toEqual(['verdict', 'sealed', 'handover']);
  });

  it('opens nothing while the door still owes its answer: the token is on its way, and the verdict has not been shown', () => {
    expect(tokenOpens('verdict', 'ask')).toBe(false);
    expect(tokenOpens('verdict', 'stop')).toBe(false);
  });
});
