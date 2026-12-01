// Copies the WASM the app self-hosts out of node_modules and checks the pose model.
// The policy is connect-src 'self', so neither ZXing nor MediaPipe may load from a CDN.
// Targets are gitignored (public/zxing/, public/mediapipe/, public/models/*.task).
//
//   node scripts/copy-assets.mjs            copy, verify, warn when the model is absent
//   node scripts/copy-assets.mjs --strict   an absent model is an error too
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ZXING_VERSION = '3.1.8';
const MEDIAPIPE_VERSION = '1.2.3';
const ZXING_READER_BYTES = 946_307; // spec 9.5, read from the installed package by research T B.2
const MODEL_FILE = 'public/models/pose_landmarker_lite.task';
const MODEL_BYTES = 5_777_746;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
const MEDIAPIPE_FILES = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];

class AssetError extends Error {}

function readVersion(packageDir) {
  const manifest = join(packageDir, 'package.json');
  if (!existsSync(manifest)) throw new AssetError(`missing ${manifest}, run pnpm install`);
  return JSON.parse(readFileSync(manifest, 'utf8')).version;
}

function requireVersion(packageDir, wanted, label) {
  const found = readVersion(packageDir);
  if (found !== wanted) throw new AssetError(`${label} is ${found}, the self-hosted path assumes ${wanted}`);
}

/** zxing-wasm is a transitive dependency, so pnpm keeps it next to barcode-detector, not at the top. */
function zxingPackageDir() {
  const barcodeDetector = join(ROOT, 'node_modules', 'barcode-detector');
  if (!existsSync(barcodeDetector)) throw new AssetError('barcode-detector is not installed, run pnpm install');
  return join(dirname(realpathSync(barcodeDetector)), 'zxing-wasm');
}

/** Copies when the target is missing or a different size. Returns what happened. */
function copyOne(from, to, expectedBytes) {
  if (!existsSync(from)) throw new AssetError(`source missing: ${from}`);
  const sourceBytes = statSync(from).size;
  if (expectedBytes !== undefined && sourceBytes !== expectedBytes) {
    throw new AssetError(`${from} is ${sourceBytes} bytes, expected ${expectedBytes}`);
  }
  if (existsSync(to) && statSync(to).size === sourceBytes) return { bytes: sourceBytes, copied: false };
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  return { bytes: sourceBytes, copied: true };
}

function report(result, targetLabel) {
  const verb = result.copied ? 'copied' : 'up to date';
  process.stdout.write(`${verb}: ${targetLabel} (${result.bytes.toLocaleString('en-US')} bytes)\n`);
}

function copyZxing() {
  const packageDir = zxingPackageDir();
  requireVersion(packageDir, ZXING_VERSION, 'zxing-wasm');
  const target = `public/zxing/${ZXING_VERSION}/zxing_reader.wasm`;
  report(copyOne(join(packageDir, 'dist', 'reader', 'zxing_reader.wasm'), join(ROOT, target), ZXING_READER_BYTES), target);
}

function copyMediapipe() {
  const packageDir = join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision');
  requireVersion(packageDir, MEDIAPIPE_VERSION, '@mediapipe/tasks-vision');
  for (const file of MEDIAPIPE_FILES) {
    const target = `public/mediapipe/${MEDIAPIPE_VERSION}/${file}`;
    report(copyOne(join(packageDir, 'wasm', file), join(ROOT, target)), target);
  }
}

/** @returns {boolean} false when the model is wrong or, with strict, absent */
function checkModel(strict) {
  const path = join(ROOT, MODEL_FILE);
  if (!existsSync(path)) {
    process.stdout.write(
      `${strict ? 'ERROR' : 'WARN'}: ${MODEL_FILE} is absent. Only the filmed prayer build needs it.\n` +
        `  fetch it (once, by hand): ${MODEL_URL}\n` +
        `  save as ${MODEL_FILE}, expected ${MODEL_BYTES.toLocaleString('en-US')} bytes\n`,
    );
    return !strict;
  }
  const bytes = statSync(path).size;
  if (bytes !== MODEL_BYTES) {
    process.stderr.write(
      `ERROR: ${MODEL_FILE} is ${bytes} bytes, expected ${MODEL_BYTES}. It may be a partial download.\n  fetch again: ${MODEL_URL}\n`,
    );
    return false;
  }
  process.stdout.write(`model ok: ${MODEL_FILE} (${bytes.toLocaleString('en-US')} bytes)\n`);
  return true;
}

function main(args) {
  try {
    copyZxing();
    copyMediapipe();
  } catch (error) {
    if (!(error instanceof AssetError)) throw error;
    process.stderr.write(`copy-assets FAIL: ${error.message}\n`);
    return 1;
  }
  return checkModel(args.includes('--strict')) ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
