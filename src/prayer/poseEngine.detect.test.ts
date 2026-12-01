import { describe, expect, it } from 'vitest';
import { LANDMARK_COUNT } from './landmarks';
import { INFERENCE_INTERVAL_MS, scheduleNext, toLandmarks } from './poseEngine';
import { VIDEO, harness, loadedHarness, rawBody } from './poseEngine.testkit';

describe('detecting a pose', () => {
  it('skips when nothing is loaded', () => {
    expect(harness().pose.detect(VIDEO, 0)).toEqual({ kind: 'skipped', reason: 'unloaded' });
  });

  it('skips while the video has no frame to read', async () => {
    const { pose, landmarker } = await loadedHarness();
    expect(pose.detect({ ...VIDEO, readyState: 1 }, 0)).toEqual({ kind: 'skipped', reason: 'no-frame' });
    expect(pose.detect({ ...VIDEO, videoWidth: 0 }, 10)).toEqual({ kind: 'skipped', reason: 'no-frame' });
    expect(pose.detect({ ...VIDEO, videoHeight: 0 }, 20)).toEqual({ kind: 'skipped', reason: 'no-frame' });
    expect(landmarker.calls).toEqual([]);
  });

  it('returns the landmarks in units of the image height, with the time of the frame', async () => {
    const { pose } = await loadedHarness();
    const detection = pose.detect(VIDEO, 250);
    expect(detection.kind).toBe('pose');
    if (detection.kind !== 'pose') return;
    expect(detection.timeMs).toBe(250);
    expect(detection.landmarks.width).toBeCloseTo(0.75, 9);
    expect(detection.landmarks.points).toHaveLength(LANDMARK_COUNT);
    expect(detection.landmarks.points[0]).toEqual({ x: 0.375, y: 0, visibility: 0.9 });
  });

  it('says so when the model finds nobody', async () => {
    const { pose, landmarker } = await loadedHarness();
    landmarker.result = null;
    expect(pose.detect(VIDEO, 5)).toEqual({ kind: 'none', timeMs: 5 });
  });

  it('reports a failure of the runtime and does not throw', async () => {
    const { pose, landmarker } = await loadedHarness();
    landmarker.fails = true;
    expect(pose.detect(VIDEO, 5)).toEqual({ kind: 'failed', timeMs: 5, message: 'runtime aborted' });
  });

  it('runs twelve inferences a second when asked on every display frame', async () => {
    const { pose, landmarker } = await loadedHarness();
    const DISPLAY_FRAME_MS = 1000 / 60;
    for (let frame = 0; frame < 600; frame += 1) pose.detect(VIDEO, frame * DISPLAY_FRAME_MS);
    expect(landmarker.calls.length).toBeGreaterThanOrEqual(119);
    expect(landmarker.calls.length).toBeLessThanOrEqual(121);
  });

  it('never hands the model a time that does not move forward', async () => {
    const { pose, landmarker } = await loadedHarness();
    pose.detect(VIDEO, 1000);
    expect(pose.detect(VIDEO, 1000)).toEqual({ kind: 'skipped', reason: 'throttled' });
    expect(pose.detect(VIDEO, 400)).toEqual({ kind: 'skipped', reason: 'throttled' });
    expect(pose.detect(VIDEO, Number.NaN)).toEqual({ kind: 'skipped', reason: 'throttled' });
    expect(landmarker.calls).toEqual([1000]);
  });

  it('does not burst to catch up after a stall', async () => {
    const { pose, landmarker } = await loadedHarness();
    pose.detect(VIDEO, 0);
    pose.detect(VIDEO, 5000);
    pose.detect(VIDEO, 5001);
    pose.detect(VIDEO, 5002);
    expect(landmarker.calls).toEqual([0, 5000]);
  });

  it('closes the runtime once and then skips', async () => {
    const { pose, landmarker } = await loadedHarness();
    pose.close();
    expect(landmarker.closed).toBe(1);
    expect(pose.detect(VIDEO, 0)).toEqual({ kind: 'skipped', reason: 'unloaded' });
    pose.close();
    expect(landmarker.closed).toBe(1);
  });

  it('loads again after a close, from zero', async () => {
    const { pose, arriveAll, asked } = await loadedHarness();
    pose.close();
    const seen: number[] = [];
    const again = pose.load((fraction) => seen.push(fraction));
    expect(seen).toEqual([0]);
    arriveAll();
    await again;
    expect(asked).toHaveLength(4);
    expect(pose.detect(VIDEO, 0).kind).toBe('pose');
  });
});

describe('toLandmarks', () => {
  it('scales x by the shape of the frame and leaves y alone', () => {
    const converted = toLandmarks([{ x: 1, y: 1, visibility: 0.5 }, ...rawBody().slice(1)], 1280, 720);
    expect(converted?.width).toBeCloseTo(16 / 9, 9);
    expect(converted?.points[0]).toEqual({ x: 16 / 9, y: 1, visibility: 0.5 });
  });

  it('reads a missing visibility as not visible', () => {
    const converted = toLandmarks([{ x: 0.2, y: 0.2 }, ...rawBody().slice(1)], 480, 640);
    expect(converted?.points[0]?.visibility).toBe(0);
  });

  it('has no answer for fewer landmarks than a body has, or for a frame with no size', () => {
    expect(toLandmarks(rawBody().slice(0, 20), 480, 640)).toBeNull();
    expect(toLandmarks(rawBody(), 480, 0)).toBeNull();
    expect(toLandmarks(rawBody(), 0, 640)).toBeNull();
  });
});

describe('scheduleNext', () => {
  it('keeps the beat when the caller is on time', () => {
    expect(scheduleNext(1000, 1010, INFERENCE_INTERVAL_MS)).toBeCloseTo(1000 + 1000 / 12, 9);
  });

  it('starts a new beat from now when the caller is more than one interval late', () => {
    expect(scheduleNext(1000, 3000, INFERENCE_INTERVAL_MS)).toBeCloseTo(3000 + 1000 / 12, 9);
  });

  it('is twelve a second', () => {
    expect(INFERENCE_INTERVAL_MS).toBeCloseTo(1000 / 12, 9);
  });
});
