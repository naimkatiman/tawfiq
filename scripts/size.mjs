// Bundle budgets for gate G10 (spec section 10). Run after a build.
//
//   node scripts/size.mjs [--dist <dir>]
//
// initial  : the entry chunk plus every chunk it statically imports, plus their CSS, gzip.
//            Read from Vite's manifest (build.manifest), so a dynamic import() stays out.
// precache : every URL the service worker precaches, brotli at quality 11.
// A chunk whose source map lists @mediapipe, barcode-detector or zxing-wasm may not be initial.
// One KB is 1000 bytes, the stricter reading of the budget.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KB = 1000;
const INITIAL_BUDGET_KB = 450;
const PRECACHE_BUDGET_KB = 1500;
const ZXING_WASM = 'zxing/3.1.8/zxing_reader.wasm';
const LAZY_PACKAGES = ['@mediapipe', 'barcode-detector', 'zxing-wasm'];

function fail(message) {
  process.stderr.write(`size FAIL: ${message}\n`);
  process.exit(1);
}

function distDir(args) {
  const at = args.indexOf('--dist');
  const given = at >= 0 ? args[at + 1] : undefined;
  if (at >= 0 && (given === undefined || given.startsWith('--'))) fail('--dist needs a directory');
  return given === undefined ? join(ROOT, 'dist') : resolve(process.cwd(), given);
}

function read(dist, file) {
  const path = join(dist, file);
  if (!existsSync(path)) fail(`${file} is not in ${dist}. Run pnpm build:review first.`);
  return readFileSync(path);
}

const gzipBytes = (buffer) => gzipSync(buffer, { level: 9 }).length;
const brotliBytes = (buffer) =>
  brotliCompressSync(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY } }).length;

/** Files of the initial graph, from Vite's manifest. Pure: takes the parsed manifest. */
export function initialFiles(manifest) {
  const entries = Object.entries(manifest).filter(([, chunk]) => chunk.isEntry && chunk.src?.endsWith('.html'));
  const roots = entries.length > 0 ? entries : Object.entries(manifest).filter(([, chunk]) => chunk.isEntry);
  if (roots.length === 0) throw new Error('manifest has no entry chunk');
  const seen = new Set();
  const files = new Set();
  const visit = (key) => {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    if (chunk === undefined) throw new Error(`manifest has no chunk ${key}`);
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    for (const child of chunk.imports ?? []) visit(child);
  };
  for (const [key] of roots) visit(key);
  return [...files];
}

/** Precached URLs from the Workbox-generated service worker. */
export function precacheUrls(swSource) {
  const urls = [];
  for (const match of swSource.matchAll(/\{[^{}]*?url:\s*"([^"]+)"[^{}]*?\}/g)) urls.push(match[1]);
  return [...new Set(urls)];
}

function lazyPackagesIn(dist, file) {
  if (!file.endsWith('.js')) return [];
  const mapPath = join(dist, `${file}.map`);
  if (!existsSync(mapPath)) fail(`${file}.map is missing, so the initial graph cannot be checked. Build with sourcemap on.`);
  const { sources = [] } = JSON.parse(readFileSync(mapPath, 'utf8'));
  return LAZY_PACKAGES.filter((name) => sources.some((source) => source.includes(`node_modules/${name}`) || source.includes(`/${name}@`)));
}

function main(args) {
  const dist = distDir(args);

  let manifest;
  try {
    manifest = JSON.parse(read(dist, '.vite/manifest.json').toString('utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) fail(`.vite/manifest.json is not valid JSON: ${error.message}`);
    throw error;
  }
  let initial;
  try {
    initial = initialFiles(manifest);
  } catch (error) {
    fail(error.message);
  }
  const initialBytes = initial.reduce((sum, file) => sum + gzipBytes(read(dist, file)), 0);
  for (const file of initial) {
    const heavy = lazyPackagesIn(dist, file);
    if (heavy.length > 0) fail(`initial chunk ${file} contains ${heavy.join(', ')}. Load it with import().`);
  }

  if (!existsSync(join(dist, ZXING_WASM))) fail(`${ZXING_WASM} is not in dist. Run node scripts/copy-assets.mjs, then build.`);

  const urls = precacheUrls(read(dist, 'sw.js').toString('utf8'));
  if (urls.length === 0) fail('no precache entries found in sw.js');
  if (!urls.includes(ZXING_WASM)) fail(`${ZXING_WASM} is not in the precache list`);
  const precacheBytes = urls.reduce((sum, url) => sum + brotliBytes(read(dist, url.split('?')[0])), 0);

  const initialKb = Math.round((initialBytes / KB) * 10) / 10;
  const precacheKb = Math.round((precacheBytes / KB) * 10) / 10;
  if (initialKb > INITIAL_BUDGET_KB) fail(`initial ${initialKb} KB gzip is over ${INITIAL_BUDGET_KB} KB`);
  if (precacheKb > PRECACHE_BUDGET_KB) fail(`precache ${precacheKb} KB brotli is over ${PRECACHE_BUDGET_KB} KB`);
  process.stdout.write(`size ok: initial ${initialKb} KB, precache ${precacheKb} KB\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
