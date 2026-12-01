import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODEL_PATH, POSE_ASSETS, WASM_LOADER_URL, WASM_PATH, loadedFraction } from './poseAssets';
import { LOAD_TIMEOUT_MS, PoseLoadError, createPose, type VideoLike } from './poseEngine';
import { ALL_BYTES, MODEL_BYTES, VIDEO, WASM_BYTES, harness, settle } from './poseEngine.testkit';

afterEach(() => {
  vi.useRealTimers();
});

describe('where the pose files live', () => {
  it('uses the self-hosted paths the spec names, with the package version in the WASM path', () => {
    expect(WASM_PATH).toBe('/mediapipe/1.2.3/');
    expect(MODEL_PATH).toBe('/models/pose_landmarker_lite.task');
    expect(POSE_ASSETS.model.url).toBe('/models/pose_landmarker_lite.task');
    expect(POSE_ASSETS.wasm.url).toBe('/mediapipe/1.2.3/vision_wasm_internal.wasm');
    expect(WASM_LOADER_URL).toBe('/mediapipe/1.2.3/vision_wasm_internal.js');
  });

  it('knows the size of each file it downloads', () => {
    expect(POSE_ASSETS.model.bytes).toBe(MODEL_BYTES);
    expect(POSE_ASSETS.wasm.bytes).toBe(WASM_BYTES);
  });
});

describe('loadedFraction', () => {
  it('is the share of all bytes that have arrived', () => {
    expect(loadedFraction({ model: 0, wasm: 0 })).toBe(0);
    expect(loadedFraction({ model: MODEL_BYTES, wasm: 0 })).toBeCloseTo(MODEL_BYTES / ALL_BYTES, 9);
    expect(loadedFraction({ model: MODEL_BYTES / 2, wasm: WASM_BYTES / 2 })).toBeCloseTo(0.5, 9);
    expect(loadedFraction({ model: MODEL_BYTES, wasm: WASM_BYTES })).toBe(1);
  });

  it('never counts a file for more than its size, nor for less than nothing', () => {
    expect(loadedFraction({ model: MODEL_BYTES * 3, wasm: 0 })).toBeCloseTo(MODEL_BYTES / ALL_BYTES, 9);
    expect(loadedFraction({ model: -50, wasm: Number.NaN })).toBe(0);
  });
});

describe('loading the pose runtime', () => {
  it('refuses when the filmed path is not built in, and touches nothing', async () => {
    const { pose, asked, imports } = harness({ enabled: false });
    const progress = vi.fn();
    await expect(pose.load(progress)).rejects.toMatchObject({ name: 'PoseLoadError', reason: 'disabled' });
    expect(asked).toEqual([]);
    expect(imports).not.toHaveBeenCalled();
    expect(progress).not.toHaveBeenCalled();
  });

  it('downloads the model and the WASM, each once, and imports the runtime', async () => {
    const { pose, asked, imports, arriveAll } = harness();
    const loading = pose.load(() => undefined);
    expect([...asked].sort()).toEqual([POSE_ASSETS.wasm.url, POSE_ASSETS.model.url].sort());
    expect(imports).toHaveBeenCalledTimes(1);
    arriveAll();
    await expect(loading).resolves.toBeUndefined();
  });

  it('hands the downloaded model to the runtime as bytes, so it is not fetched twice', async () => {
    const { pose, arrive, starts } = harness();
    const loading = pose.load(() => undefined);
    arrive(POSE_ASSETS.model.url, 1234);
    arrive(POSE_ASSETS.wasm.url, 5678);
    await loading;
    expect(starts).toHaveLength(1);
    expect(starts[0]?.model.byteLength).toBe(1234);
  });

  it('reports progress as bytes arrive: rising, from 0 to 1', async () => {
    const { pose, need, arriveAll } = harness();
    const seen: number[] = [];
    const loading = pose.load((fraction) => seen.push(fraction));
    need(POSE_ASSETS.model.url).onBytes(MODEL_BYTES / 2);
    need(POSE_ASSETS.wasm.url).onBytes(WASM_BYTES / 2);
    expect(seen.at(-1)).toBeCloseTo(0.5, 9);
    need(POSE_ASSETS.model.url).onBytes(MODEL_BYTES);
    expect(seen.at(-1)).toBeCloseTo((MODEL_BYTES + WASM_BYTES / 2) / ALL_BYTES, 9);
    arriveAll();
    await loading;
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(1);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('does not flood the caller: a thousand byte events are a hundred reports or so', async () => {
    const { pose, need, arriveAll } = harness();
    const progress = vi.fn();
    const loading = pose.load(progress);
    for (let step = 1; step <= 1000; step += 1) need(POSE_ASSETS.wasm.url).onBytes((WASM_BYTES * step) / 1000);
    arriveAll();
    await loading;
    expect(progress.mock.calls.length).toBeLessThanOrEqual(102);
  });

  it('counts a finished file in full even when the browser reported fewer bytes for it', async () => {
    const { pose, need, arriveAll } = harness();
    const seen: number[] = [];
    const loading = pose.load((fraction) => seen.push(fraction));
    // A compressed transfer can report the bytes on the wire, which are fewer than the file.
    need(POSE_ASSETS.wasm.url).onBytes(3_311_997);
    arriveAll();
    await loading;
    expect(seen.at(-1)).toBe(1);
  });

  it('fails as a runtime failure when the model cannot be started', async () => {
    const { pose, arriveAll } = harness({ createFails: true });
    const loading = pose.load(() => undefined);
    arriveAll();
    await expect(loading).rejects.toMatchObject({ name: 'PoseLoadError', reason: 'runtime' });
  });

  it('fails as a runtime failure when the runtime chunk cannot be imported', async () => {
    const { pose, arriveAll } = harness({ importFails: true });
    const loading = pose.load(() => undefined);
    arriveAll();
    await expect(loading).rejects.toMatchObject({ reason: 'runtime' });
  });

  it('fails as a download failure when a file does not arrive, as when offline', async () => {
    const { pose, need } = harness();
    const loading = pose.load(() => undefined);
    need(POSE_ASSETS.wasm.url).reject(new Error('offline'));
    const error: unknown = await loading.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PoseLoadError);
    expect(error).toMatchObject({ reason: 'download' });
    expect((error as PoseLoadError).cause).toMatchObject({ message: 'offline' });
  });

  it('fails as a download failure when the browser cannot make the request at all', async () => {
    const pose = createPose<VideoLike>({
      enabled: () => true,
      importRuntime: async () => ({ create: async () => ({ detect: () => null, close: () => undefined }) }),
      download: () => {
        throw new ReferenceError('XMLHttpRequest is not defined');
      },
    });
    await expect(pose.load(() => undefined)).rejects.toMatchObject({ name: 'PoseLoadError', reason: 'download' });
  });

  it('asks again only for the file that failed, and joins the one still on the wire', async () => {
    const { pose, need, arriveAll, asked } = harness();
    const first = pose.load(() => undefined);
    need(POSE_ASSETS.wasm.url).onBytes(WASM_BYTES / 4);
    need(POSE_ASSETS.model.url).reject(new Error('offline'));
    await expect(first).rejects.toMatchObject({ reason: 'download' });

    const seen: number[] = [];
    const second = pose.load((fraction) => seen.push(fraction));
    expect(asked.filter((url) => url === POSE_ASSETS.model.url)).toHaveLength(2);
    expect(asked.filter((url) => url === POSE_ASSETS.wasm.url)).toHaveLength(1);
    expect(seen[0]).toBeCloseTo(WASM_BYTES / 4 / ALL_BYTES, 9);
    arriveAll();
    await expect(second).resolves.toBeUndefined();
  });

  it('gives up after the timeout of screen S23 when the files are slow', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pose } = harness();
    const outcome = pose.load(() => undefined).catch((caught: unknown) => caught);
    let settled = false;
    void outcome.then(() => {
      settled = true;
    });
    vi.advanceTimersByTime(19_999);
    await settle();
    expect(settled).toBe(false);
    vi.advanceTimersByTime(1);
    expect(await outcome).toMatchObject({ reason: 'timeout' });
    expect(LOAD_TIMEOUT_MS).toBe(20_000);
  });

  it('keeps the slow download going after a timeout, so the next call picks it up where it is', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pose, need, arriveAll, asked } = harness();
    const first = pose.load(() => undefined).catch((caught: unknown) => caught);
    need(POSE_ASSETS.wasm.url).onBytes(WASM_BYTES / 2);
    vi.advanceTimersByTime(LOAD_TIMEOUT_MS);
    expect(await first).toMatchObject({ reason: 'timeout' });

    const seen: number[] = [];
    const second = pose.load((fraction) => seen.push(fraction));
    expect(asked).toHaveLength(2);
    expect(seen[0]).toBeCloseTo(WASM_BYTES / 2 / ALL_BYTES, 9);
    arriveAll();
    await expect(second).resolves.toBeUndefined();
  });

  it('finishes loading in the background after a timeout even when nobody asks again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pose, arriveAll } = harness();
    const first = pose.load(() => undefined).catch((caught: unknown) => caught);
    vi.advanceTimersByTime(LOAD_TIMEOUT_MS);
    expect(await first).toMatchObject({ reason: 'timeout' });
    arriveAll();
    await settle();
    expect(pose.detect(VIDEO, 0).kind).toBe('pose');
  });

  it('shares one load between two callers', async () => {
    const { pose, arriveAll, asked, starts } = harness();
    const first = pose.load(() => undefined);
    const second = pose.load(() => undefined);
    arriveAll();
    await Promise.all([first, second]);
    expect(asked).toHaveLength(2);
    expect(starts).toHaveLength(1);
  });

  it('answers at once, with full progress, when the runtime is already loaded', async () => {
    const { pose, arriveAll, asked } = harness();
    const first = pose.load(() => undefined);
    arriveAll();
    await first;
    const progress = vi.fn();
    await expect(pose.load(progress)).resolves.toBeUndefined();
    expect(progress.mock.calls).toEqual([[1]]);
    expect(asked).toHaveLength(2);
  });

  it('serves a load asked for after a close, while the load from before it ends as closed', async () => {
    const { pose, arriveAll, asked, starts, landmarker } = harness();
    const before = pose.load(() => undefined).catch((caught: unknown) => caught);
    pose.close();
    const after = pose.load(() => undefined);
    expect(asked).toHaveLength(2);
    arriveAll();
    expect(await before).toMatchObject({ reason: 'closed' });
    await expect(after).resolves.toBeUndefined();
    expect(starts).toHaveLength(1);
    expect(landmarker.closed).toBe(0);
    expect(pose.detect(VIDEO, 0).kind).toBe('pose');
  });

  it('keeps the newer load joinable when the load from before the close ends', async () => {
    const { pose, arriveAll, asked, starts, openGate } = harness({ gateCreate: true });
    const before = pose.load(() => undefined).catch((caught: unknown) => caught);
    pose.close();
    const after = pose.load(() => undefined);
    arriveAll();
    expect(await before).toMatchObject({ reason: 'closed' });
    await settle();
    // The newer load is now starting the model. A third caller joins it and starts nothing of its own.
    const third = pose.load(() => undefined);
    openGate();
    await Promise.all([after, third]);
    expect(asked).toHaveLength(2);
    expect(starts).toHaveLength(1);
  });

  it('does not start the model for a load that was closed while its files were arriving', async () => {
    const { pose, arriveAll, starts } = harness();
    const loading = pose.load(() => undefined);
    pose.close();
    arriveAll();
    await expect(loading).rejects.toMatchObject({ reason: 'closed' });
    expect(starts).toEqual([]);
    expect(pose.detect(VIDEO, 0)).toEqual({ kind: 'skipped', reason: 'unloaded' });
  });

  it('frees a model that finishes starting after the close', async () => {
    const { pose, arriveAll, starts, landmarker, openGate } = harness({ gateCreate: true });
    const loading = pose.load(() => undefined).catch((caught: unknown) => caught);
    arriveAll();
    await settle();
    expect(starts).toHaveLength(1);
    pose.close();
    openGate();
    expect(await loading).toMatchObject({ reason: 'closed' });
    expect(landmarker.closed).toBe(1);
    expect(pose.detect(VIDEO, 0)).toEqual({ kind: 'skipped', reason: 'unloaded' });
  });
});
