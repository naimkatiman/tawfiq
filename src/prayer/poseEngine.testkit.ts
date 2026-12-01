/**
 * A pose engine wired to stand-ins, for the engine tests: downloads that the test completes
 * by hand, and a model that returns what the test tells it to.
 */
import { vi } from 'vitest';
import { LANDMARK_COUNT } from './landmarks';
import { POSE_ASSETS } from './poseAssets';
import { createPose, type Landmarker, type PoseDeps, type RawLandmark, type VideoLike } from './poseEngine';

/** Sizes as the spec and the research state them (9.4, T A.2), written out here and not read from the module. */
export const MODEL_BYTES = 5_777_746;
export const WASM_BYTES = 14_665_716;
export const ALL_BYTES = MODEL_BYTES + WASM_BYTES;

/** A portrait camera frame that is ready to read. */
export const VIDEO: VideoLike = { readyState: 4, videoWidth: 480, videoHeight: 640 };

export const rawBody = (visibility = 0.9): RawLandmark[] =>
  Array.from({ length: LANDMARK_COUNT }, (_, index) => ({ x: 0.5, y: index / LANDMARK_COUNT, visibility }));

/** Lets pending promise callbacks run. Uses the real clock so it works beside faked timeouts. */
export const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

interface Pending {
  readonly onBytes: (loaded: number) => void;
  readonly resolve: (bytes: ArrayBuffer) => void;
  readonly reject: (error: Error) => void;
}

export interface HarnessOptions {
  readonly enabled?: boolean;
  readonly createFails?: boolean;
  readonly importFails?: boolean;
  /** Holds the start of the model until the test lets it go. */
  readonly gateCreate?: boolean;
}

export function harness(options: HarnessOptions = {}) {
  let openGate: () => void = () => undefined;
  const gate = options.gateCreate === true ? new Promise<void>((resolve) => (openGate = resolve)) : Promise.resolve();
  const pending = new Map<string, Pending>();
  const asked: string[] = [];
  const starts: Array<{ readonly model: Uint8Array }> = [];
  const landmarker = {
    result: rawBody() as readonly RawLandmark[] | null,
    fails: false,
    calls: [] as number[],
    closed: 0,
  };
  const made: Landmarker<VideoLike> = {
    detect(_video, timeMs) {
      landmarker.calls.push(timeMs);
      if (landmarker.fails) throw new Error('runtime aborted');
      return landmarker.result;
    },
    close() {
      landmarker.closed += 1;
    },
  };
  const imports = vi.fn(async () => {
    if (options.importFails === true) throw new Error('chunk failed to load');
    return {
      async create(model: Uint8Array) {
        starts.push({ model });
        if (options.createFails === true) throw new Error('model could not be started');
        await gate;
        return made;
      },
    };
  });
  const deps: PoseDeps<VideoLike> = {
    enabled: () => options.enabled ?? true,
    importRuntime: imports,
    download: (url, onBytes) =>
      new Promise<ArrayBuffer>((resolve, reject) => {
        asked.push(url);
        pending.set(url, { onBytes, resolve, reject });
      }),
  };
  const need = (url: string): Pending => {
    const entry = pending.get(url);
    if (entry === undefined) throw new Error(`Nothing asked for ${url}`);
    return entry;
  };
  const arrive = (url: string, bytes: number): void => need(url).resolve(new ArrayBuffer(bytes));
  const arriveAll = (): void => {
    arrive(POSE_ASSETS.model.url, 64);
    arrive(POSE_ASSETS.wasm.url, 64);
  };
  return { pose: createPose(deps), need, arrive, arriveAll, asked, starts, landmarker, imports, openGate: () => openGate() };
}

/** A harness whose runtime has finished loading. */
export async function loadedHarness(options: HarnessOptions = {}) {
  const rig = harness(options);
  const loading = rig.pose.load(() => undefined);
  rig.arriveAll();
  await loading;
  return rig;
}
