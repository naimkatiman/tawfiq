/**
 * `runEffect` against stand-in devices: what it asks of the phone, in what order, and what it
 * tells the machine back. The first group is L24 seen from this side: a request that needs a
 * tap is made before `runEffect` returns. The sensors, the filmed path and sound are in
 * `effects.devices.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraErrorName } from '../contract';
import { ALL_EFFECTS } from '../contract/samples';
import { createEffectRunner } from './effects';
import { CACHED, flush, kit } from './effects.testkit';
import { GTIN, UPC } from './testkit';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('L24: a request that needs the tap is made before runEffect returns', () => {
  it('asks the camera, the sensors, the voice, the field and the vibration at once', () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    runEffect({ type: 'startCamera', facing: 'rear' });
    expect(k.calls).toContain('startCamera:rear');
    runEffect({ type: 'startSensors' });
    expect(k.calls).toContain('startSensors');
    runEffect({ type: 'speak', lang: 'en', texts: ['a', 'b'] });
    runEffect({ type: 'focusInput' });
    runEffect({ type: 'vibrate', cue: 'lock' });
    runEffect({ type: 'saveSound', on: true });
    expect(k.calls.slice(-4)).toEqual(['speak:en:2', 'focusDigits', 'vibrate:lock', 'sound:true']);
  });

  it('carries out every kind of effect without throwing', () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    for (const effect of ALL_EFFECTS) expect(() => runEffect(effect), effect.type).not.toThrow();
    expect(k.calls).toEqual(expect.arrayContaining(['holdWake', 'releaseWake', 'cue:stop', 'stopCamera', 'stopSensors']));
  });
});

describe('the camera and the barcode gate', () => {
  it('reports the start, then reads the feed one frame at a time until two reads agree', async () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    k.reads = [null, UPC, UPC, UPC];
    runEffect({ type: 'startCamera', facing: 'rear' });
    k.camera.resolve({ ok: true });
    await flush();
    expect(k.events[0]).toEqual({ type: 'cameraStarted' });
    for (let tick = 0; tick < 6; tick += 1) {
      k.clock += 100;
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(k.events.slice(1)).toEqual([
      { type: 'barcodeRead', gtin14: GTIN },
      { type: 'barcodeLocked', gtin14: GTIN },
    ]);
    expect(k.overlapped).toBe(false);
    // Locked is final: the fourth read is never asked for.
    expect(k.reads).toEqual([UPC]);
  });

  it('keeps reading through a detector that fails on a frame, and gives up when it keeps failing', async () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    k.reads = [new Error('frame'), UPC, UPC];
    runEffect({ type: 'startCamera', facing: 'rear' });
    k.camera.resolve({ ok: true });
    for (let tick = 0; tick < 6; tick += 1) {
      k.clock += 100;
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(k.events.map((event) => event.type)).toEqual(['cameraStarted', 'barcodeRead', 'barcodeLocked']);

    const broken = kit();
    const second = createEffectRunner(broken.host, broken.devices);
    broken.reads = Array.from({ length: 50 }, () => new Error('broken'));
    second.runEffect({ type: 'startCamera', facing: 'rear' });
    broken.camera.resolve({ ok: true });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(broken.reads.length).toBeGreaterThan(30);
    expect(broken.events).toEqual([{ type: 'cameraStarted' }]);
  });

  it('says nothing of a camera that was stopped before it started', async () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    runEffect({ type: 'startCamera', facing: 'rear' });
    runEffect({ type: 'stopCamera' });
    k.camera.resolve({ ok: true });
    await flush();
    expect(k.events).toEqual([]);
    expect(k.calls).toContain('stopCamera');
    expect(k.calls).not.toContain('createDetector');
  });

  it('reports a refusal by the name of its error, and a missing video as a camera that is not there', async () => {
    for (const name of ['NotAllowedError', 'NotReadableError'] satisfies CameraErrorName[]) {
      const k = kit();
      createEffectRunner(k.host, k.devices).runEffect({ type: 'startCamera', facing: 'rear' });
      k.camera.resolve({ ok: false, name });
      await flush();
      expect(k.events).toEqual([{ type: 'cameraFailed', name }]);
    }
    const k = kit();
    k.video = null;
    createEffectRunner(k.host, k.devices).runEffect({ type: 'startCamera', facing: 'front' });
    expect(k.events).toEqual([{ type: 'cameraFailed', name: 'NotFoundError' }]);
    expect(k.calls).not.toContain('startCamera:front');
  });

  it('reports a track that ended under a running camera', async () => {
    const k = kit();
    createEffectRunner(k.host, k.devices).runEffect({ type: 'startCamera', facing: 'rear' });
    k.camera.resolve({ ok: true });
    await flush();
    k.onEnded?.();
    expect(k.events.at(-1)).toEqual({ type: 'cameraFailed', name: 'AbortError' });
  });

  it('keeps the frame a rear camera stopped on, once, and never a frame of the front camera', async () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    runEffect({ type: 'startCamera', facing: 'rear' });
    expect(k.calls).toContain('dropStill');
    k.camera.resolve({ ok: true });
    await flush();
    runEffect({ type: 'stopCamera' });
    runEffect({ type: 'stopCamera' });
    expect(k.calls.filter((call) => call === 'holdStill')).toHaveLength(1);
    // The still is taken while the stream is still attached.
    expect(k.calls.indexOf('holdStill')).toBeLessThan(k.calls.indexOf('stopCamera'));

    const front = kit();
    const second = createEffectRunner(front.host, front.devices);
    second.runEffect({ type: 'startCamera', facing: 'front' });
    front.camera.resolve({ ok: true });
    await flush();
    second.runEffect({ type: 'stopCamera' });
    expect(front.calls).not.toContain('holdStill');
    expect(front.calls).not.toContain('createDetector');
  });
});

describe('the lookup', () => {
  it('hands the facts cache to the lookup and answers with the fact already classified', async () => {
    const k = kit();
    createEffectRunner(k.host, k.devices).runEffect({ type: 'lookup', gtin14: GTIN });
    expect(k.lookups).toHaveLength(1);
    expect(k.lookups[0]?.reader).toBe(k.host.cachedFact);
    k.lookups[0]?.answer.resolve({ status: 'cached', fact: CACHED.fact, name: CACHED.name });
    await flush();
    expect(k.events).toEqual([{ type: 'lookupDone', gtin14: GTIN, observation: CACHED.fact, name: 'Kaya spread' }]);
  });

  it('answers a lookup that threw as failed, and a missing record as no record', async () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    runEffect({ type: 'lookup', gtin14: GTIN });
    k.lookups[0]?.answer.reject(new Error('offline'));
    await flush();
    expect(k.events).toEqual([{ type: 'lookupDone', gtin14: GTIN, observation: { check: 'food', kind: 'lookup_failed' }, name: null }]);
    runEffect({ type: 'lookup', gtin14: GTIN });
    k.lookups[1]?.answer.resolve({ status: 'missing' });
    await flush();
    expect(k.events[1]).toEqual({ type: 'lookupDone', gtin14: GTIN, observation: { check: 'food', kind: 'no_record', reason: 'norecord' }, name: null });
  });

  it('aborts on request and then stays silent', async () => {
    const k = kit();
    const { runEffect } = createEffectRunner(k.host, k.devices);
    runEffect({ type: 'lookup', gtin14: GTIN });
    runEffect({ type: 'abortLookup' });
    expect(k.lookups[0]?.signal.aborted).toBe(true);
    k.lookups[0]?.answer.resolve({ status: 'failed' });
    await flush();
    expect(k.events).toEqual([]);
  });
});

