/**
 * `runEffect` against stand-in devices, continued: the sensors and the qibla gate, the filmed
 * prayer path, and sound.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QiblaInput } from '../qibla/gate';
import { createEffectRunner } from './effects';
import { KUALA_LUMPUR, deferred, flush, kit } from './effects.testkit';
import type { FilmedModule } from './ports';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the sensors and the qibla gate', () => {
  const reading = (alpha: number): QiblaInput => ({ kind: 'orientation', reading: { alpha, beta: 2, gamma: 1, screenAngle: 0 }, compassAccuracy: null });

  it('starts the gate when both permissions are in, and passes the dial at most thirty readings a second', async () => {
    const k = kit();
    createEffectRunner(k.host, k.devices).runEffect({ type: 'startSensors' });
    k.onReading?.(reading(10));
    k.sensors.resolve({ started: true, position: KUALA_LUMPUR });
    await flush();
    // A reading from before the start is not shown: the machine has no dial yet.
    expect(k.events).toEqual([{ type: 'sensorsStarted' }]);

    for (let i = 0; i < 10; i += 1) k.onReading?.(reading(10 + i));
    expect(k.events).toHaveLength(2);
    expect(k.events[1]).toMatchObject({ type: 'qiblaReading', observation: null });
    const first = k.events[1];
    expect(first?.type === 'qiblaReading' && typeof first.deltaDeg).toBe('number');

    k.clock += 1000;
    k.onReading?.(reading(30));
    expect(k.events).toHaveLength(3);
  });

  it('does not drop 30 Hz compass ticks rounded to 60 Hz integer milliseconds (33/34 ms spacing), while still capping 60 Hz input at 30/s', async () => {
    const steady = kit();
    createEffectRunner(steady.host, steady.devices).runEffect({ type: 'startSensors' });
    steady.sensors.resolve({ started: true, position: KUALA_LUMPUR });
    await flush();
    // 30 compass readings arriving every second 60 Hz frame (0, 33, 67, 100, 133, ... ms).
    for (let i = 0; i < 30; i += 1) {
      steady.clock = Math.round((i * 2 * 1000) / 60);
      steady.onReading?.(reading(10 + i));
    }
    expect(steady.events.filter((event) => event.type === 'qiblaReading')).toHaveLength(30);

    const fast = kit();
    createEffectRunner(fast.host, fast.devices).runEffect({ type: 'startSensors' });
    fast.sensors.resolve({ started: true, position: KUALA_LUMPUR });
    await flush();
    // 60 compass readings over one second (every 60 Hz frame): at most 30 pass to the dial.
    for (let i = 0; i < 60; i += 1) {
      fast.clock = Math.round((i * 1000) / 60);
      fast.onReading?.(reading(10 + i * 0.5));
    }
    expect(fast.events.filter((event) => event.type === 'qiblaReading')).toHaveLength(30);
  });

  it('reports a refusal, but not a session that was stopped', async () => {
    const refused = kit();
    createEffectRunner(refused.host, refused.devices).runEffect({ type: 'startSensors' });
    refused.sensors.resolve({ started: false, reason: 'location' });
    await flush();
    expect(refused.events).toEqual([{ type: 'sensorsRefused' }]);

    const stopped = kit();
    const { runEffect } = createEffectRunner(stopped.host, stopped.devices);
    runEffect({ type: 'startSensors' });
    runEffect({ type: 'stopSensors' });
    stopped.sensors.resolve({ started: true, position: KUALA_LUMPUR });
    await flush();
    stopped.onReading?.(reading(10));
    expect(stopped.events).toEqual([]);
    expect(stopped.calls).toContain('stopSensors');

    // The sensors module may answer 'stopped' on its own, with this session still the current one.
    const ended = kit();
    createEffectRunner(ended.host, ended.devices).runEffect({ type: 'startSensors' });
    ended.sensors.resolve({ started: false, reason: 'stopped' });
    await flush();
    expect(ended.events).toEqual([]);
  });

  it('gives the gate its settle and then stops listening: outside Malaysia the gate is unsettled at once', async () => {
    const k = kit();
    createEffectRunner(k.host, k.devices).runEffect({ type: 'startSensors' });
    k.sensors.resolve({ started: true, position: { latitude: 51.5, longitude: -0.12 } });
    await flush();
    expect(k.events).toEqual([
      { type: 'sensorsStarted' },
      { type: 'qiblaReading', deltaDeg: null, trusted: true, accuracy: 'unread', observation: { check: 'qibla', kind: 'unsettled' } },
    ]);
    k.clock += 1000;
    k.onReading?.(reading(10));
    expect(k.events).toHaveLength(2);
  });
});

describe('the filmed path', () => {
  it('fails the load in a build that has no pose module', () => {
    const k = kit();
    const runner = createEffectRunner(k.host, k.devices);
    runner.runEffect({ type: 'loadPose' });
    expect(k.events).toEqual([{ type: 'poseFailed' }]);
    expect(runner.readWitness()).toBe('none');
  });

  /** A pose module that loads when the test says so and writes down what it was asked. */
  function filmedKit(intended: 2 | 3 | 4 | null = 4) {
    const k = kit();
    const load = deferred<void>();
    const said: string[] = [];
    let progress: (fraction: number) => void = () => undefined;
    const filmed: FilmedModule = {
      loadPose: (onProgress) => {
        progress = onProgress;
        return load.promise;
      },
      closePose: () => {
        said.push('closePose');
      },
      startSession: (options) => {
        said.push(`session:${options.intended}`);
        return {
          stop: () => {
            said.push('stop');
          },
          witness: () => 'confirmed',
        };
      },
    };
    const runner = createEffectRunner({ ...k.host, intended: () => intended }, { ...k.devices, filmed: () => Promise.resolve(filmed) });
    return { k, load, said, runner, report: (fraction: number) => progress(fraction) };
  }

  it('passes the bytes on as they arrive, then starts watching once the machine has heard the model is ready', async () => {
    const { k, load, said, runner, report } = filmedKit(3);
    runner.runEffect({ type: 'loadPose' });
    await flush();
    report(0.25);
    report(0.75);
    expect(k.events).toEqual([
      { type: 'poseProgress', fraction: 0.25 },
      { type: 'poseProgress', fraction: 0.75 },
    ]);
    expect(runner.readWitness()).toBe('none');
    load.resolve();
    await flush();
    expect(k.events.at(-1)).toEqual({ type: 'poseReady' });
    expect(said).toEqual(['session:3']);
    expect(runner.readWitness()).toBe('confirmed');
    // The camera stopping ends the session, and the latch is gone with it.
    runner.runEffect({ type: 'stopCamera' });
    expect(said).toEqual(['session:3', 'stop']);
    expect(runner.readWitness()).toBe('none');
  });

  it('gives the model back when the person left while it loaded, and tells the machine nothing', async () => {
    const { k, load, said, runner } = filmedKit();
    runner.runEffect({ type: 'loadPose' });
    await flush();
    runner.runEffect({ type: 'stopCamera' });
    load.resolve();
    await flush();
    expect(k.events).toEqual([]);
    expect(said).toEqual(['closePose']);
  });

  it('reports a load that failed, and a load with no prayer in hand', async () => {
    const failing = filmedKit();
    failing.runner.runEffect({ type: 'loadPose' });
    await flush();
    failing.load.reject(new Error('timeout'));
    await flush();
    expect(failing.k.events).toEqual([{ type: 'poseFailed' }]);

    const lost = filmedKit(null);
    lost.runner.runEffect({ type: 'loadPose' });
    lost.load.resolve();
    await flush();
    expect(lost.k.events).toEqual([{ type: 'poseFailed' }]);
    // A model that loaded for nothing is given back too, or its memory stays taken.
    expect(lost.said).toEqual(['closePose']);
  });
});

describe('sound', () => {
  it('builds the audio context on the first cue, so a preference saved on an earlier visit still sounds', () => {
    const k = kit();
    createEffectRunner(k.host, k.devices).runEffect({ type: 'sound', cue: 'proceed' });
    expect(k.calls).toEqual(['sound:true', 'cue:proceed']);
  });
});
