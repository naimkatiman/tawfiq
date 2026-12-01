/**
 * The files the filmed path downloads on first use, and how much of them has arrived.
 *
 * All are self-hosted: the policy is connect-src 'self'. `scripts/copy-assets.mjs` puts them
 * under these paths, and the service worker caches both folders on first use and never
 * precaches them (spec 9.5).
 */

/** Must match the installed `@mediapipe/tasks-vision`: the WASM and the JS bundle are one build. */
export const MEDIAPIPE_VERSION = '1.2.3';
export const WASM_PATH = `/mediapipe/${MEDIAPIPE_VERSION}/`;
export const MODEL_PATH = '/models/pose_landmarker_lite.task';

/**
 * The script that boots the WASM. The runtime loads it itself, as a script, so it is not
 * downloaded here and its 336,624 bytes, under a fiftieth of the whole, are not in the
 * progress share.
 */
export const WASM_LOADER_URL = `${WASM_PATH}vision_wasm_internal.js`;

/**
 * The two files downloaded here and handed to the runtime as bytes, so each crosses the
 * network once. Sizes are on disk, uncompressed: the model from spec 9.4, the WASM from
 * research T A.2 and the installed package. They are the denominator of the progress share,
 * because a compressed response does not announce its full length.
 */
export const POSE_ASSETS = {
  model: { url: MODEL_PATH, bytes: 5_777_746 },
  wasm: { url: `${WASM_PATH}vision_wasm_internal.wasm`, bytes: 14_665_716 },
} as const;

export type PoseAssetName = keyof typeof POSE_ASSETS;
export const POSE_ASSET_NAMES = ['model', 'wasm'] as const satisfies readonly PoseAssetName[];

export type LoadedBytes = Readonly<Record<PoseAssetName, number>>;

export const NOTHING_LOADED: LoadedBytes = { model: 0, wasm: 0 };

const TOTAL_BYTES = POSE_ASSET_NAMES.reduce((sum, name) => sum + POSE_ASSETS[name].bytes, 0);

/** Share of all bytes that have arrived, 0 to 1. A count past a file's size, or a broken one, cannot push it out of range. */
export function loadedFraction(loaded: LoadedBytes): number {
  const arrived = POSE_ASSET_NAMES.reduce((sum, name) => {
    const count = loaded[name];
    return sum + (Number.isFinite(count) ? Math.min(POSE_ASSETS[name].bytes, Math.max(0, count)) : 0);
  }, 0);
  return arrived / TOTAL_BYTES;
}
