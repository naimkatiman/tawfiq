/**
 * Loading the pose model and pacing its inferences, with the browser and the runtime passed
 * in. `pose.ts` binds this to the real ones; the tests bind it to stand-ins.
 */
import { LANDMARK_COUNT, type Landmark, type Landmarks } from './landmarks';
import { NOTHING_LOADED, POSE_ASSETS, loadedFraction, type LoadedBytes, type PoseAssetName } from './poseAssets';

/** A landmark as the model gives it: x and y each as a share of its own axis. */
export interface RawLandmark {
  readonly x: number;
  readonly y: number;
  readonly visibility?: number;
}

export interface Landmarker<Video> {
  /** The landmarks of the one person in the frame, or null when there is nobody. `timeMs` must rise from call to call. */
  detect(video: Video, timeMs: number): readonly RawLandmark[] | null;
  close(): void;
}

export interface PoseRuntime<Video> {
  /** Starts the model from its bytes. */
  create(model: Uint8Array): Promise<Landmarker<Video>>;
}

/** Everything `createPose` needs from outside. */
export interface PoseDeps<Video> {
  /** Whether the filmed path is built in. */
  enabled(): boolean;
  importRuntime(): Promise<PoseRuntime<Video>>;
  download(url: string, onBytes: (loaded: number) => void): Promise<ArrayBuffer>;
}

/**
 * `disabled`: the build has no filmed path. `timeout`: this caller waited long enough; the
 * load goes on. `download`: a file did not arrive, as when offline. `runtime`: the files
 * arrived and the model could not be started. `closed`: `close` was called meanwhile.
 */
export type PoseLoadFailure = 'disabled' | 'timeout' | 'download' | 'runtime' | 'closed';

export class PoseLoadError extends Error {
  override readonly name = 'PoseLoadError';
  readonly reason: PoseLoadFailure;

  constructor(reason: PoseLoadFailure, cause?: unknown) {
    super(`Pose runtime did not load: ${reason}`, { cause });
    this.reason = reason;
  }
}

/** The part of a video element `detect` reads. */
export interface VideoLike {
  readonly readyState: number;
  readonly videoWidth: number;
  readonly videoHeight: number;
}

export type Detection =
  /** No inference ran: nothing is loaded, the video has no frame, or the next one is not due. */
  | { readonly kind: 'skipped'; readonly reason: 'unloaded' | 'no-frame' | 'throttled' }
  /** The model ran and found nobody. */
  | { readonly kind: 'none'; readonly timeMs: number }
  | { readonly kind: 'pose'; readonly timeMs: number; readonly landmarks: Landmarks }
  /** The runtime threw. The caller should end the session. */
  | { readonly kind: 'failed'; readonly timeMs: number; readonly message: string };

export interface Pose<Video> {
  load(onProgress: (fraction: number) => void): Promise<void>;
  detect(video: Video, now: number): Detection;
  close(): void;
}

/** Screen S23 falls back to S09 after this long (PROPOSAL). */
export const LOAD_TIMEOUT_MS = 20_000;
/** Twelve inferences a second (spec 6.2). A prayer moves slowly, and the door has its own frame loop. */
export const INFERENCE_INTERVAL_MS = 1000 / 12;
/** A progress report is passed on once it has grown by this much, so a download is a hundred reports at most. */
const PROGRESS_STEP = 0.01;
/** `HTMLMediaElement.HAVE_CURRENT_DATA`: the first state in which a frame can be read. */
const HAVE_CURRENT_DATA = 2;

/**
 * When the next inference is due. On time, the beat is kept, so the average rate is exact
 * even though the caller ticks on display frames. More than an interval late, a new beat
 * starts from now: a stalled tab does not burst to catch up.
 */
export function scheduleNext(dueMs: number, nowMs: number, intervalMs: number): number {
  const next = dueMs + intervalMs;
  return next > nowMs ? next : nowMs + intervalMs;
}

/**
 * Converts the model's per-axis coordinates to units of the image height. Null when the
 * model returned less than a whole body or the frame has no size.
 */
export function toLandmarks(raw: readonly RawLandmark[], videoWidth: number, videoHeight: number): Landmarks | null {
  if (raw.length < LANDMARK_COUNT || !(videoWidth > 0) || !(videoHeight > 0)) return null;
  const width = videoWidth / videoHeight;
  const points = raw.map((point): Landmark => ({ x: point.x * width, y: point.y, visibility: point.visibility ?? 0 }));
  return { points, width };
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function createPose<Video extends VideoLike>(deps: PoseDeps<Video>): Pose<Video> {
  let landmarker: Landmarker<Video> | null = null;
  let attempt: Promise<void> | null = null;
  /** Bumped by `close`, so a load that finishes afterwards knows it is no longer wanted. */
  let generation = 0;
  let bytes: LoadedBytes = NOTHING_LOADED;
  let watchers: ReadonlyArray<(fraction: number) => void> = [];
  /** Downloads still on the wire. A call that follows a timeout or a failure joins them and does not start a second copy. */
  let inFlight: Partial<Record<PoseAssetName, Promise<ArrayBuffer>>> = {};
  /** Always later than the last inference, so the times handed to the model can only rise. */
  let nextDueMs = Number.NEGATIVE_INFINITY;

  function count(name: PoseAssetName, loadedBytes: number): void {
    bytes = { ...bytes, [name]: loadedBytes };
    const fraction = loadedFraction(bytes);
    for (const watcher of watchers) watcher(fraction);
  }

  function fetchAsset(name: PoseAssetName): Promise<ArrayBuffer> {
    const running = inFlight[name];
    if (running !== undefined) return running;
    const { url, bytes: size } = POSE_ASSETS[name];
    const forget = (): void => {
      inFlight = { ...inFlight, [name]: undefined };
    };
    let request: Promise<ArrayBuffer>;
    try {
      request = deps.download(url, (loadedBytes) => count(name, loadedBytes));
    } catch (error) {
      // A browser with no way to make the request fails like a download that did not arrive.
      request = Promise.reject(error);
    }
    const started = request.then(
      (body) => {
        forget();
        // Counted in full whatever the browser reported: a compressed transfer can report the bytes on the wire.
        count(name, size);
        return body;
      },
      (error: unknown) => {
        forget();
        count(name, 0);
        throw new PoseLoadError('download', error);
      },
    );
    inFlight = { ...inFlight, [name]: started };
    return started;
  }

  async function start(): Promise<void> {
    const startedIn = generation;
    const closedSince = (): boolean => startedIn !== generation;
    const runtimeImport = deps.importRuntime().catch((error: unknown) => {
      throw new PoseLoadError('runtime', error);
    });
    // The model goes to the runtime as the bytes downloaded here. The WASM cannot: the runtime
    // fetches it itself. It is asked for here to count its bytes and to put it in the cache the
    // runtime then reads (spec 9.5), and its body is dropped.
    const [runtime, model] = await Promise.all([runtimeImport, fetchAsset('model'), fetchAsset('wasm')]);
    if (closedSince()) throw new PoseLoadError('closed');
    const made = await runtime.create(new Uint8Array(model)).catch((error: unknown) => {
      throw new PoseLoadError('runtime', error);
    });
    if (closedSince()) {
      made.close();
      throw new PoseLoadError('closed');
    }
    landmarker = made;
  }

  function begin(): Promise<void> {
    const running: Promise<void> = start()
      .catch((error: unknown) => {
        throw error instanceof PoseLoadError ? error : new PoseLoadError('runtime', error);
      })
      .finally(() => {
        // A close may have started a newer attempt by now, and that one is not this one's to clear.
        if (attempt === running) attempt = null;
      });
    // Each caller hears of a failure through its own promise. This stops the same failure
    // being reported again as unhandled once every caller has timed out.
    running.catch(() => undefined);
    return running;
  }

  function load(onProgress: (fraction: number) => void): Promise<void> {
    if (!deps.enabled()) return Promise.reject(new PoseLoadError('disabled'));
    if (landmarker !== null) {
      onProgress(1);
      return Promise.resolve();
    }

    let reported = Number.NEGATIVE_INFINITY;
    const watcher = (fraction: number): void => {
      const whole = fraction >= 1 && reported < 1;
      if (!whole && fraction < reported + PROGRESS_STEP) return;
      reported = fraction;
      onProgress(fraction);
    };
    watchers = [...watchers, watcher];
    watcher(loadedFraction(bytes));
    attempt ??= begin();

    const running = attempt;
    let timer: ReturnType<typeof setTimeout> | undefined;
    return new Promise<void>((resolve, reject) => {
      // Only this caller gives up. The load itself goes on, so a slow link gets there on a later call.
      timer = setTimeout(() => reject(new PoseLoadError('timeout')), LOAD_TIMEOUT_MS);
      running.then(resolve, reject);
    }).finally(() => {
      clearTimeout(timer);
      watchers = watchers.filter((entry) => entry !== watcher);
    });
  }

  function detect(video: Video, now: number): Detection {
    if (landmarker === null) return { kind: 'skipped', reason: 'unloaded' };
    if (video.readyState < HAVE_CURRENT_DATA || !(video.videoWidth > 0) || !(video.videoHeight > 0)) {
      return { kind: 'skipped', reason: 'no-frame' };
    }
    if (!Number.isFinite(now) || now < nextDueMs) return { kind: 'skipped', reason: 'throttled' };
    nextDueMs = scheduleNext(nextDueMs, now, INFERENCE_INTERVAL_MS);

    let raw: readonly RawLandmark[] | null;
    try {
      raw = landmarker.detect(video, now);
    } catch (error) {
      return { kind: 'failed', timeMs: now, message: messageOf(error) };
    }
    const landmarks = raw === null ? null : toLandmarks(raw, video.videoWidth, video.videoHeight);
    return landmarks === null ? { kind: 'none', timeMs: now } : { kind: 'pose', timeMs: now, landmarks };
  }

  function close(): void {
    // A load still running ends as 'closed' for whoever asked for it. A load asked for after this starts afresh.
    generation += 1;
    attempt = null;
    landmarker?.close();
    landmarker = null;
    bytes = NOTHING_LOADED;
    nextDueMs = Number.NEGATIVE_INFINITY;
  }

  return { load, detect, close };
}
