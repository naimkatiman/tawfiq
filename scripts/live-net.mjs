// Gate G12b: no request leaves the origin with the real camera path loaded.
//
//   node scripts/live-net.mjs [--base http://localhost:4173] [--filmed]
//
// It writes a short Y4M clip of an EAN-13 barcode, starts system Chrome with that clip as its
// fake camera, opens /?live=food-look (the review build sends openCheck and consent with no tap),
// and waits for the real startCamera, the real detector and the gate to lock on the digits.
// On the Windows laptop Chrome has no native BarcodeDetector, so this is the ponyfill path an
// iPhone takes. --filmed also opens /?live=prayer-framing, for a build made with VITE_FILMED=1.
// Every request of the run is checked against the page's origin.
import { chromium } from 'playwright-core';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isCrossOrigin, watchCsp } from './shots.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The EAN-13 of the GS1 and Wikipedia worked example: a real check digit, no real product needed. */
const LIVE_DIGITS = '4006381333931';
const GTIN14_LENGTH = 14;
const CLIP = { width: 640, height: 480, frames: 10, fps: 30 };
/** Bars take this share of the frame height; the quiet zone is the 11 modules GS1 asks for, each side. */
const BAR_HEIGHT_SHARE = 0.5;
const QUIET_MODULES = 11;
const WHITE = 255;
const BLACK = 0;
const NEUTRAL_CHROMA = 128;
const DECODE_TIMEOUT_MS = 30_000;
/** After the lock the lookup runs: this long is left for any request it makes to show. */
const AFTER_LOCK_MS = 3_000;
const FILMED_HOLD_MS = 5_000;
const DEFAULT_BASE = 'http://localhost:4173';

// GS1 General Specifications, EAN/UPC symbol: number sets A (L), B (G) and C (R), and the
// parity pattern of the six left digits chosen by the first digit.
const SET_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const SET_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const SET_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const GUARD = '101';
const CENTRE = '01010';

function checkDigitOf(first12) {
  const sum = [...first12].reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

/** The 95 modules of an EAN-13, '1' for a bar. Throws for anything but 13 digits with a valid check digit. */
export function ean13Modules(digits) {
  if (!/^\d{13}$/.test(digits)) throw new Error(`An EAN-13 is 13 digits, received "${digits}"`);
  if (checkDigitOf(digits.slice(0, 12)) !== digits[12]) throw new Error(`${digits} has a wrong check digit`);
  const parity = PARITY[Number(digits[0])];
  const left = [...digits.slice(1, 7)].map((d, i) => (parity[i] === 'L' ? SET_L : SET_G)[Number(d)]);
  const right = [...digits.slice(7)].map((d) => SET_R[Number(d)]);
  return GUARD + left.join('') + CENTRE + right.join('') + GUARD;
}

/** One grey frame (Y plane, full range) with the barcode in the middle on white. */
export function barcodeLuma(digits, width, height) {
  const row = '0'.repeat(QUIET_MODULES) + ean13Modules(digits) + '0'.repeat(QUIET_MODULES);
  const module = Math.floor(width / row.length);
  if (module < 1) throw new Error(`A frame ${width} px wide cannot hold ${row.length} modules`);
  const left = Math.floor((width - module * row.length) / 2);
  const top = Math.round((height * (1 - BAR_HEIGHT_SHARE)) / 2);
  const bottom = top + Math.round(height * BAR_HEIGHT_SHARE);
  const luma = new Uint8Array(width * height).fill(WHITE);
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < left + module * row.length; x += 1) {
      if (row[Math.floor((x - left) / module)] === '1') luma[y * width + x] = BLACK;
    }
  }
  return luma;
}

/** A 4:2:0 Y4M clip that repeats one grey frame, the format of --use-file-for-fake-video-capture. */
export function y4mClip(luma, width, height, frames) {
  if (width % 2 !== 0 || height % 2 !== 0) throw new Error(`4:2:0 needs an even width and height, received ${width} x ${height}`);
  if (!(Number.isInteger(frames) && frames >= 1)) throw new Error(`A clip needs at least one frame, received ${frames}`);
  if (luma.length !== width * height) throw new Error(`Luma of ${luma.length} bytes does not fill ${width} x ${height}`);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F${CLIP.fps}:1 Ip A1:1 C420jpeg\n`, 'latin1');
  const chroma = Buffer.alloc((width / 2) * (height / 2), NEUTRAL_CHROMA);
  const frame = Buffer.concat([Buffer.from('FRAME\n', 'latin1'), Buffer.from(luma), chroma, chroma]);
  return Buffer.concat([header, ...Array.from({ length: frames }, () => frame)]);
}

export function liveLine({ crossOrigin, detector, decoded }) {
  return `live cross-origin requests: ${crossOrigin}, detector=${detector ?? 'none'} decoded=${decoded ?? 'none'}`;
}

function parseArgs(argv) {
  const args = { base: DEFAULT_BASE, filmed: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--filmed') args.filmed = true;
    else if (argv[i] === '--base' && argv[i + 1] !== undefined) {
      args.base = new URL(argv[i + 1]).origin;
      i += 1;
    } else throw new Error(`Unknown option ${argv[i]}. Usage: node scripts/live-net.mjs [--base <url>] [--filmed]`);
  }
  return args;
}

/** Opens one ?live= address and returns what crossed the origin while `wait` ran. */
async function openLive(context, base, opening, wait) {
  const crossed = [];
  const notes = [];
  const listen = (request) => {
    if (isCrossOrigin(request.url(), base)) crossed.push(request.url());
  };
  context.on('request', listen);
  const page = await context.newPage();
  page.on('pageerror', (error) => notes.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') notes.push(`console error: ${message.text()}`);
  });
  try {
    await page.goto(`${base}/?live=${opening}`, { waitUntil: 'load' });
    const live = await wait(page);
    const csp = await page.evaluate(() => window.__cspViolations ?? []);
    return { crossed, notes, csp, live };
  } finally {
    await page.close();
    context.off('request', listen);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(await readFile(join(ROOT, 'scripts', 'shots.config.json'), 'utf8'));
  const clipPath = join(tmpdir(), `tawfiq-live-${process.pid}.y4m`);
  await writeFile(clipPath, y4mClip(barcodeLuma(LIVE_DIGITS, CLIP.width, CLIP.height), CLIP.width, CLIP.height, CLIP.frames));
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${clipPath}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const failures = [];
  try {
    const context = await browser.newContext({ viewport: config.viewport, deviceScaleFactor: config.deviceScaleFactor, isMobile: true, hasTouch: true, permissions: ['camera'] });
    await context.addInitScript(watchCsp);

    const food = await openLive(context, args.base, 'food-look', async (page) => {
      const locked = await page.waitForFunction(() => window.__live?.decoded != null, null, { timeout: DECODE_TIMEOUT_MS }).then(() => true, () => false);
      if (locked) await page.waitForTimeout(AFTER_LOCK_MS);
      return page.evaluate(() => (window.__live === undefined ? null : { ...window.__live }));
    });
    const expected = LIVE_DIGITS.padStart(GTIN14_LENGTH, '0');
    console.log(liveLine({ crossOrigin: food.crossed.length, detector: food.live?.detector, decoded: food.live?.decoded }));
    console.log(`live csp violations: ${food.csp.length}, ended at ${food.live?.at ?? 'unknown'}`);
    for (const note of food.notes) console.log(`  note: ${note}`);
    if (food.live === null) failures.push('window.__live is missing: is this the review build?');
    if (food.live?.decoded !== expected) failures.push(`decoded ${food.live?.decoded ?? 'nothing'}, expected ${expected}`);
    if (food.live?.detector !== 'ponyfill') failures.push(`detector ${food.live?.detector ?? 'none'}, expected ponyfill on this laptop`);
    failures.push(...food.crossed.map((url) => `cross-origin: ${url}`), ...food.csp.map((v) => `csp: ${v}`));

    if (args.filmed) {
      const prayer = await openLive(context, args.base, 'prayer-framing', async (page) => {
        await page.waitForFunction(() => window.__live?.at === 'prayerFraming', null, { timeout: DECODE_TIMEOUT_MS }).catch(() => undefined);
        await page.waitForTimeout(FILMED_HOLD_MS);
        return page.evaluate(() => (window.__live === undefined ? null : { ...window.__live }));
      });
      console.log(`live cross-origin requests: ${prayer.crossed.length} (prayer-framing), csp violations: ${prayer.csp.length}, at=${prayer.live?.at ?? 'unknown'}`);
      for (const note of prayer.notes) console.log(`  note: ${note}`);
      if (prayer.live?.at !== 'prayerFraming') failures.push(`prayer-framing never reached framing (at ${prayer.live?.at}): is this a VITE_FILMED=1 build?`);
      failures.push(...prayer.crossed.map((url) => `cross-origin: ${url}`), ...prayer.csp.map((v) => `csp: ${v}`));
    }
  } finally {
    await browser.close();
    await rm(clipPath, { force: true });
  }
  for (const failure of failures) console.error(`FAIL ${failure}`);
  if (failures.length > 0) process.exit(1);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
