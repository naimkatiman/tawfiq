/**
 * The pose model at the edge of the app: `loadPose`, `detect` and `closePose`, bound to the
 * browser and to `@mediapipe/tasks-vision`.
 *
 * Filmed build only. The runtime is reached through a dynamic import, so no byte of it is in
 * the initial bundle, and `loadPose` refuses outright unless the build was made with
 * `VITE_FILMED=1` (spec section 2: the path is off until a clinician answers C3).
 *
 * No frame leaves the phone: the model runs here, in WASM, and the runtime's own usage
 * metrics are turned off before it sees a frame (`metrics.ts`).
 */
import { download } from './download';
import { silenceMetrics } from './metrics';
import { POSE_ASSETS, WASM_LOADER_URL } from './poseAssets';
import { createPose, type PoseRuntime } from './poseEngine';

export { LOAD_TIMEOUT_MS, PoseLoadError, type Detection, type PoseLoadFailure } from './poseEngine';
export { MODEL_PATH, WASM_PATH } from './poseAssets';

/** `VITE_FILMED=1` adds the filmed prayer path to a build. Without it nothing here downloads or runs. */
export function isFilmedBuild(): boolean {
  return import.meta.env.VITE_FILMED === '1';
}

/** Side of the blank square the model is run on once before it is handed over. */
const WARM_UP_SIDE = 256;
const WARM_UP_TIME_MS = 0;
/** Added to every later frame time, so each one is past the warm-up's, whatever clock the caller uses. */
const AFTER_WARM_UP_MS = 1;

async function importRuntime(): Promise<PoseRuntime<HTMLVideoElement>> {
  const vision = await import('@mediapipe/tasks-vision');
  return {
    async create(model) {
      const landmarker = await vision.PoseLandmarker.createFromOptions(
        // Written out and not taken from FilesetResolver, which joins its base path with a second slash.
        { wasmLoaderPath: WASM_LOADER_URL, wasmBinaryPath: POSE_ASSETS.wasm.url },
        // The CPU delegate on every phone, where the spec asks for it on iOS only: it is the
        // runtime's default, it needs no second graphics context beside the door's, and a GPU
        // delegate that fails half way leaves a task behind that cannot be reached to silence.
        { baseOptions: { modelAssetBuffer: model, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 },
      );
      if (silenceMetrics(landmarker) === 0) {
        // Closing makes the runtime try its post once. The header policy refuses that request.
        landmarker.close();
        throw new Error('The usage metrics of the pose runtime could not be turned off');
      }

      // The first inference builds the graph and takes many times longer than the rest. It is
      // spent here, on a blank frame behind the loading screen, and not on the first frame of the person.
      const blank = document.createElement('canvas');
      blank.width = WARM_UP_SIDE;
      blank.height = WARM_UP_SIDE;
      blank.getContext('2d');
      landmarker.detectForVideo(blank, WARM_UP_TIME_MS);

      return {
        detect: (video, timeMs) => landmarker.detectForVideo(video, timeMs + AFTER_WARM_UP_MS).landmarks[0] ?? null,
        close: () => landmarker.close(),
      };
    },
  };
}

const pose = createPose<HTMLVideoElement>({ enabled: isFilmedBuild, importRuntime, download });

/**
 * Downloads the pose runtime and model and starts the model. `onProgress` gets the share of
 * the bytes that have arrived, 0 to 1, rising. Rejects with a `PoseLoadError`; a `timeout`
 * leaves the download running, and the next call picks it up.
 */
export const loadPose = pose.load;

/**
 * One inference on the current frame of `video`, at most twelve a second however often it is
 * called. `now` is the frame clock in milliseconds and must not be negative.
 */
export const detect = pose.detect;

/** Frees the model. Call it when the filmed session ends, or when the person backs out of loading. */
export const closePose = pose.close;
