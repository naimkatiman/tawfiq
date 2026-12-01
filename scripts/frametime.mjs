// Perf mode on the laptop (gates G13 and G15; the G14 line as a smoke check with no budget).
//
//   node scripts/frametime.mjs --idle home                 G13: draws nothing at rest
//   node scripts/frametime.mjs --state food-proceed        G15 and the frametime line
//        [--base http://localhost:4173] [--canvas full] [--device laptop]
//
// It opens /?perf=<slug> in system Chrome (SwiftShader, so the numbers are not a phone's) and
// reads window.__perf.report() and window.__perfFrames() that src/app/review/PerfApp.tsx sets.
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_BASE = 'http://localhost:4173';
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,48}$/;
const DEVICE_PATTERN = /^[A-Za-z0-9._-]{1,24}$/;
const IDLE_WINDOW_MS = 5_000;
/** Startup frames end before the idle window opens: the count must hold still this long first. */
const STARTUP_QUIET_MS = 1_000;
const STARTUP_LIMIT_MS = 10_000;
/** Perf mode holds 400 ms between moves and does not record the way back: a longer silence ends the runs. */
const RUNS_QUIET_MS = 2_500;
const RUNS_LIMIT_MS = 60_000;
/** These states record a fixed span (G14: 5 s) and never fall quiet on their own. */
const TIMED_STATES = new Set(['food-look', 'qibla-find', 'prayer-framing']);
const TIMED_MS = 5_500;
const POLL_MS = 250;
const READY_TIMEOUT_MS = 30_000;
const NEUTRAL = 'Neutral';

export function parseArgs(argv) {
  const args = { base: DEFAULT_BASE, idle: null, state: null, canvas: 'stage', device: 'laptop' };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    const known = ['--idle', '--state', '--base', '--canvas', '--device'];
    if (!known.includes(flag)) throw new Error(`Unknown option ${flag}`);
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} needs a value`);
    i += 1;
    if (flag === '--base') args.base = new URL(value).origin;
    else if (flag === '--canvas') {
      if (value !== 'stage' && value !== 'full') throw new Error(`--canvas takes stage or full, received "${value}"`);
      args.canvas = value;
    } else if (flag === '--device') {
      if (!DEVICE_PATTERN.test(value)) throw new Error(`--device "${value}" is not a short label`);
      args.device = value;
    } else {
      if (!SLUG_PATTERN.test(value)) throw new Error(`${flag} "${value}" is not a state slug`);
      args[flag.slice(2)] = value;
    }
  }
  if ((args.idle === null) === (args.state === null)) throw new Error('Give one of --idle or --state');
  return args;
}

export const idleLine = (renders, windowMs) => `idle renders=${renders} over ${windowMs}ms`;

/** G15 from the perf report: no program made after startup, and Neutral tone mapping. */
export function g15Lines(report) {
  const { programs, toneMapping } = report;
  const programsOk = programs !== null && programs.before > 0 && programs.after === programs.before;
  const toneOk = toneMapping === NEUTRAL;
  return {
    ok: programsOk && toneOk,
    lines: [
      programs === null ? 'programs not reported FAIL' : `programs before=${programs.before} after=${programs.after} ${programsOk ? 'ok' : 'FAIL'}`,
      toneMapping === null ? 'toneMapping not reported FAIL' : `toneMapping=${toneMapping} ${toneOk ? 'ok' : 'FAIL'}`,
    ],
  };
}

/** Polls `read` until its value has not changed for `quietMs`, or `limitMs` passes. */
async function untilQuiet(page, read, quietMs, limitMs) {
  const started = Date.now();
  let last = await read();
  let since = Date.now();
  while (Date.now() - started < limitMs) {
    await page.waitForTimeout(POLL_MS);
    const now = await read();
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= quietMs) return { value: now, quiet: true };
  }
  return { value: last, quiet: false };
}

const framesDrawn = (page) => () => page.evaluate(() => window.__perfFrames?.() ?? -1);
const framesRecorded = (page) => () =>
  page.evaluate(() => {
    const report = window.__perf?.report();
    return report === undefined ? -1 : (report.first?.frames ?? 0) + (report.steady?.frames ?? 0);
  });

async function idle(page) {
  const startup = await untilQuiet(page, framesDrawn(page), STARTUP_QUIET_MS, STARTUP_LIMIT_MS);
  if (!startup.quiet) console.log(`note: the door was still drawing after ${STARTUP_LIMIT_MS} ms of startup`);
  const before = await framesDrawn(page)();
  await page.waitForTimeout(IDLE_WINDOW_MS);
  const renders = (await framesDrawn(page)()) - before;
  console.log(idleLine(renders, IDLE_WINDOW_MS));
  return renders === 0;
}

async function state(page, slug) {
  if (TIMED_STATES.has(slug)) await page.waitForTimeout(TIMED_MS);
  else {
    const runs = await untilQuiet(page, framesRecorded(page), RUNS_QUIET_MS, RUNS_LIMIT_MS);
    if (!runs.quiet) console.log(`note: frames were still being recorded after ${RUNS_LIMIT_MS} ms`);
  }
  const { report, line } = await page.evaluate(() => ({ report: window.__perf.report(), line: window.__perf.line() }));
  for (const text of line.split('\n')) console.log(text);
  const g15 = g15Lines(report);
  for (const text of g15.lines) console.log(text);
  return g15.ok && report.headline.frames > 0;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(await readFile(join(ROOT, 'scripts', 'shots.config.json'), 'utf8'));
  const slug = args.idle ?? args.state;
  const query = new URLSearchParams({ perf: slug, device: args.device });
  if (args.canvas === 'full') query.set('canvas', 'full');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  const errors = [];
  let ok = false;
  try {
    const context = await browser.newContext({ viewport: config.viewport, deviceScaleFactor: config.deviceScaleFactor, isMobile: true, hasTouch: true, permissions: ['camera'] });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
    });
    await page.goto(`${args.base}/?${query.toString()}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__perf !== undefined && document.querySelector('[data-door-stage="ready"]') !== null, null, { timeout: READY_TIMEOUT_MS });
    ok = args.idle !== null ? await idle(page) : await state(page, slug);
  } finally {
    await browser.close();
  }
  for (const error of errors) console.error(`FAIL ${error}`);
  if (!ok || errors.length > 0) process.exit(1);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
