// Shot harness (spec section 5; gates G11, G12, G18, G19): system Chrome through playwright-core
// against the review build under the header policy. The app reads ?shot=<slug>&t=<ms>.
//   --out <dir> [--base <url>] [--only S04,S05] [--cvd achromatopsia] [--text off]   stills, layout pass
//   --strip [slug,...] | --clip <slug,...>   contact sheets and 1 s clips (default out: latest cook/stills/rNN)
// Exit code 1 on any error, policy violation, cross-origin request, missing font or text that does not fit.
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FRAME, QUESTION } from '../src/contract/stage.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_FILE = join(ROOT, 'scripts', 'shots.config.json');
const ROUNDS_DIR = join(ROOT, 'cook', 'stills');
/** Spec section 5: S01 to S26, three variants, three mid-fire frames and two Malay stills. */
export const SHOT_COUNT = 34;
const SCREEN_COUNT = 26;
const SHOT_KINDS = ['screen', 'variant', 'midfire', 'malay'];
const LANGS = ['en', 'ms'];
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,48}$/;
const ROUND_PATTERN = /^r(\d+)$/;
/** The colour vision types Chrome's DevTools protocol emulates (Emulation.setEmulatedVisionDeficiency). */
const CVD_TYPES = ['achromatopsia', 'protanopia', 'deuteranopia', 'tritanopia'];
const DEFAULT_BASE = 'http://localhost:4173';
const READY_TIMEOUT_MS = 30_000;
/** Layout rounds to whole pixels in places: one pixel is rounding, not overflow. */
const FIT_SLACK_PX = 1;
/** Round 14, lead decision: 12 frames, from 8, so a 50 ms overshoot has a frame; laid out as two rows of six. */
const STRIP_FRAMES = 12;
const STRIP_COLUMNS = 6;
/** Each strip tile and each clip frame is scaled to this width, so a sheet stays a viewable file. */
const STRIP_TILE_WIDTH = 585;
const CLIP_WIDTH = 780;
const CSP_MESSAGE = /Content Security Policy/i;
// Glyph fill only: borders, rings and discs that use the text colour stay drawn (G19, text hidden).
const TEXT_OFF_CSS = '*, *::before, *::after { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }';
const CHROME_ARGS = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];

function baseOf(value) {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url === null || (url.protocol !== 'http:' && url.protocol !== 'https:')) throw new Error(`--base must be an http(s) URL, received "${value}"`);
  return url.origin;
}

function listOf(value, flag) {
  const list = value.split(',').map((part) => part.trim()).filter((part) => part.length > 0);
  if (list.length === 0) throw new Error(`${flag} needs a value`);
  return list;
}

export function parseArgs(argv) {
  const args = { base: DEFAULT_BASE, out: null, only: [], cvd: null, strip: null, clip: [], text: true };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const flag = eq < 0 ? raw : raw.slice(0, eq);
    const inline = eq < 0 ? undefined : raw.slice(eq + 1);
    const peek = () => (inline !== undefined ? inline : argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined);
    const take = () => {
      const value = peek();
      if (value === undefined || value === '') throw new Error(`${flag} needs a value`);
      if (inline === undefined) i += 1;
      return value;
    };
    const takeList = () => listOf(take(), flag);
    const takeOne = (choices) => {
      const value = take();
      if (!choices.includes(value)) throw new Error(`${flag} takes one of ${choices.join(', ')}, received "${value}"`);
      return value;
    };
    if (flag === '--base') args.base = baseOf(take());
    else if (flag === '--out') args.out = take();
    else if (flag === '--only') args.only = takeList();
    else if (flag === '--clip') args.clip = takeList();
    else if (flag === '--strip') args.strip = peek() === undefined ? [] : takeList();
    else if (flag === '--cvd') args.cvd = takeOne(CVD_TYPES);
    else if (flag === '--text') args.text = takeOne(['on', 'off']) === 'on';
    else throw new Error(`Unknown option ${raw}`);
  }
  return args;
}

const isTime = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Every way the config can be wrong, as sentences. Empty when it is the shot list of section 5. */
export function validateConfig(config) {
  const shots = config?.shots;
  if (!Array.isArray(shots)) return ['shots is not a list'];
  const [problems, ids] = [[], new Set()];
  for (const shot of shots) {
    const name = shot?.id ?? '(no id)';
    if (typeof shot?.id !== 'string' || shot.id === '') problems.push('a shot has no id');
    else if (ids.has(shot.id)) problems.push(`duplicate id ${shot.id}`);
    ids.add(shot?.id);
    if (typeof shot?.slug !== 'string' || !SLUG_PATTERN.test(shot.slug)) problems.push(`${name}: slug "${shot?.slug}" is not a shot slug`);
    if (!isTime(shot?.t)) problems.push(`${name}: t ${shot?.t} is not a time in ms`);
    if (!SHOT_KINDS.includes(shot?.kind)) problems.push(`${name}: kind "${shot?.kind}" is not one of ${SHOT_KINDS.join(', ')}`);
    if (typeof shot?.compare !== 'boolean') problems.push(`${name}: compare must be true or false`);
    if (shot?.lang !== undefined && !LANGS.includes(shot.lang)) problems.push(`${name}: lang "${shot.lang}" is not en or ms`);
  }
  if (shots.length !== SHOT_COUNT) problems.push(`expected ${SHOT_COUNT} shots, found ${shots.length}`);
  const screenIds = Array.from({ length: SCREEN_COUNT }, (_, n) => `S${String(n + 1).padStart(2, '0')}`);
  for (const id of screenIds.filter((s) => !shots.some((shot) => shot?.id === s && shot.kind === 'screen'))) problems.push(`missing screen ${id}`);
  const slugs = new Set(shots.map((shot) => shot?.slug));
  for (const strip of Array.isArray(config.strips) ? config.strips : []) {
    if (!slugs.has(strip?.slug)) problems.push(`strip ${strip?.name}: slug "${strip?.slug}" has no shot`);
    if (!Array.isArray(strip?.t) || strip.t.length !== STRIP_FRAMES || !strip.t.every(isTime)) problems.push(`strip ${strip?.name}: needs ${STRIP_FRAMES} times in ms`);
  }
  if (!Array.isArray(config.strips)) problems.push('strips is not a list');
  if (!(config.viewport?.width > 0 && config.viewport?.height > 0 && config.deviceScaleFactor > 0)) problems.push('viewport and deviceScaleFactor must be positive');
  if (!Array.isArray(config.layoutPass?.langs) || !config.layoutPass.langs.every((lang) => LANGS.includes(lang))) problems.push('layoutPass.langs must list en and ms');
  if (!(isTime(config.clip?.fromMs) && config.clip?.toMs > config.clip?.fromMs && config.clip?.fps > 0)) problems.push('clip needs fromMs < toMs and fps');
  return problems;
}

/** The shots named by id or slug, in config order. A slug names every shot drawn from it. */
export function selectShots(shots, only) {
  if (only.length === 0) return shots;
  const unknown = only.filter((name) => !shots.some((shot) => shot.id === name || shot.slug === name));
  if (unknown.length > 0) throw new Error(`No shot named ${unknown.join(', ')}`);
  return shots.filter((shot) => only.includes(shot.id) || only.includes(shot.slug));
}

/** True for a request that would leave the page's origin. data: never leaves; an unreadable URL counts. */
export function isCrossOrigin(url, origin) {
  if (!URL.canParse(url)) return true;
  const parsed = new URL(url);
  return parsed.protocol !== 'data:' && parsed.protocol !== 'about:' && parsed.origin !== origin;
}

export function shotUrl(base, { slug, t, lang, longest }) {
  const query = new URLSearchParams({ shot: slug, t: String(t) });
  if (lang) query.set('lang', lang);
  if (longest) query.set('item', 'longest');
  return `${base}/?${query.toString()}`;
}

/** Door times from `fromMs` to `toMs` inclusive at `fps`, rounded to 0.01 ms. */
export function clipTimes(fromMs, toMs, fps) {
  if (!(fps > 0) || !(toMs > fromMs)) throw new RangeError(`A clip needs fps above 0 and toMs above fromMs, received ${fromMs} to ${toMs} at ${fps}`);
  const steps = Math.round(((toMs - fromMs) * fps) / 1000);
  return Array.from({ length: steps + 1 }, (_, i) => Number((fromMs + (i * (toMs - fromMs)) / steps).toFixed(2)));
}

/** The highest numbered rNN folder name, or r01 when there is none. */
export function latestRound(names) {
  const rounds = names.map((name) => ROUND_PATTERN.exec(name)).filter(Boolean);
  if (rounds.length === 0) return 'r01';
  return rounds.reduce((best, next) => (Number(next[1]) > Number(best[1]) ? next : best))[0];
}

/**
 * Problems with the measured text of one screen. Each measure is one element that holds text:
 * how many lines it takes and may take, whether it was cut with an ellipsis, and how far its
 * text runs past its own box or off the screen. Only record data may be cut (spec section 5).
 */
export function judgeFit(measures) {
  const problems = [];
  for (const m of measures) {
    const quoted = `"${m.text}"`;
    if (m.allowedLines !== null && m.lines > m.allowedLines) problems.push(`${quoted} takes ${m.lines} lines, allowed ${m.allowedLines}`);
    if (m.cut && !m.recordData) problems.push(`${quoted} is cut short with an ellipsis`);
    if (m.overflowPx > FIT_SLACK_PX) problems.push(`${quoted} overflows its box by ${Math.round(m.overflowPx)} px`);
    if (m.outsidePx > FIT_SLACK_PX) problems.push(`${quoted} runs ${Math.round(m.outsidePx)} px off the screen`);
  }
  return problems;
}

/** Runs in the page: one measure per element that holds text, read from layout after fonts. */
function measureText({ frameWidth, subject }) {
  const root = document.querySelector('.tq-root');
  if (root === null) return { error: 'no .tq-root on the page' };
  const u = root.getBoundingClientRect().width / frameWidth;
  const viewport = document.documentElement.clientWidth;
  const lineCount = (rects) => {
    const lines = [];
    for (const r of rects.toSorted((a, b) => a.top - b.top)) {
      const mid = (r.top + r.bottom) / 2;
      if (!lines.some((line) => mid >= line.top && mid <= line.bottom)) lines.push({ top: r.top, bottom: r.bottom });
    }
    return lines.length;
  };
  const measures = [];
  const seen = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const el = node.parentElement;
    if (el === null || seen.has(el) || node.textContent.trim() === '') continue;
    seen.add(el);
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('.tq-hidden') !== null) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    // The element's own text only: a child element is measured as its own box.
    const rects = [...el.childNodes]
      .filter((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== '')
      .flatMap((child) => {
        const range = document.createRange();
        range.selectNodeContents(child);
        return [...range.getClientRects()].filter((r) => r.width > 0);
      });
    if (rects.length === 0) continue;
    const style = getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight);
    const maxHeight = parseFloat(style.maxHeight);
    // A placed box carries its height in reference px as --h (src/screens/place.ts).
    const placed = parseFloat(el.style.getPropertyValue('--h'));
    let allowedLines = null;
    if (style.whiteSpace === 'nowrap' || style.whiteSpace === 'pre') allowedLines = 1;
    else if (lineHeight > 0 && Number.isFinite(maxHeight)) allowedLines = Math.max(1, Math.floor(maxHeight / lineHeight + 0.01));
    else if (lineHeight > 0 && Number.isFinite(placed)) allowedLines = Math.max(1, Math.floor((placed * u) / lineHeight + 0.01));
    const clipping = style.overflowX !== 'visible';
    // A clipping box hides what it cuts: only the part inside it can run off the screen.
    const left = Math.max(Math.min(...rects.map((r) => r.left)), clipping ? box.left : -Infinity);
    const right = Math.min(Math.max(...rects.map((r) => r.right)), clipping ? box.right : Infinity);
    // Record data (the product name on frame Q, the {item} phrase) may end in an ellipsis.
    const isSubject = root.dataset.layout === 'question' && Math.abs(box.top - subject.top * u) < 2 && Math.abs(box.bottom - subject.bottom * u) < 2;
    const recordData = el.classList.contains('tq-filled-item') || isSubject;
    const overflowPx = clipping ? 0 : Math.max(0, right - box.right, box.left - left);
    const cut = clipping && el.scrollWidth > el.clientWidth + 1;
    measures.push({ text: el.textContent.trim().slice(0, 60), lines: lineCount(rects), allowedLines, cut, recordData, overflowPx, outsidePx: Math.max(0, right - viewport, -left) });
  }
  return { measures, pageOverflow: Math.max(0, document.documentElement.scrollWidth - viewport) };
}

function fontsLoaded() {
  const loaded = (family) => [...document.fonts].some((face) => face.family.replaceAll('"', '') === family && face.status === 'loaded');
  return { latin: loaded('Plus Jakarta Sans Variable'), arabic: loaded('Noto Naskh Arabic Variable') };
}

/** Runs in every page before its own scripts: counts what the header policy refused. */
export function watchCsp() {
  window.__cspViolations = [];
  document.addEventListener('securitypolicyviolation', (event) => window.__cspViolations.push(`${event.effectiveDirective} ${event.blockedURI}`));
}

/** Errors and policy violations of every page of the run, by the name of what was rendered. */
function createTally() {
  const failures = [];
  const record = (name, { errors, csp }) => {
    tally.csp += csp;
    if (errors.length > 0) failures.push(`${name}: ${errors.join(' | ')}`);
  };
  const tally = { failures, csp: 0, record };
  return tally;
}

/** Opens one address in a fresh page, waits for the shot, runs `work` on it and closes it. */
async function visit(context, url, { cvd, text }, work) {
  const page = await context.newPage();
  const errors = [];
  let cspInConsole = 0;
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (CSP_MESSAGE.test(message.text())) cspInConsole += 1;
    errors.push(`console error: ${message.text()}`);
  });
  try {
    if (cvd !== null) await (await context.newCDPSession(page)).send('Emulation.setEmulatedVisionDeficiency', { type: cvd });
    await page.goto(url, { waitUntil: 'load' });
    const ready = await page.waitForFunction(() => window.__shotReady === true, null, { timeout: READY_TIMEOUT_MS }).then(() => true, () => false);
    if (!ready) errors.push(`shot never signalled ready within ${READY_TIMEOUT_MS} ms`);
    if (!text) await page.addStyleTag({ content: TEXT_OFF_CSS });
    const result = await work(page);
    return { errors, csp: Math.max(await page.evaluate(() => window.__cspViolations?.length ?? 0), cspInConsole), result };
  } catch (error) {
    return { errors: [...errors, `failed: ${error.message}`], csp: cspInConsole, result: null };
  } finally {
    await page.close();
  }
}

const screenshot = (path) => (page) => page.screenshot({ path, animations: 'disabled' });

/** Renders `times` of one slug to numbered PNGs, joins them into `file` with ffmpeg and drops the frames. */
async function sequence(context, args, tally, { slug, times, file, input = [], output }) {
  const folder = await mkdtemp(join(tmpdir(), 'tawfiq-frames-'));
  try {
    for (const [i, t] of times.entries()) {
      tally.record(`${slug} t=${t}`, await visit(context, shotUrl(args.base, { slug, t }), args, screenshot(join(folder, `f${String(i).padStart(3, '0')}.png`))));
    }
    const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...input, '-i', join(folder, 'f%03d.png'), ...output, file], { encoding: 'utf8' });
    if (run.error) throw new Error(`ffmpeg could not run: ${run.error.message}`);
    if (run.status !== 0) throw new Error(`ffmpeg failed: ${run.stderr.trim()}`);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function stills(context, config, args, outDir, tally) {
  const shots = selectShots(config.shots, args.only);
  const noFont = [];
  for (const shot of shots) {
    const file = join(outDir, `${shot.id}.png`);
    const visited = await visit(context, shotUrl(args.base, shot), args, async (page) => {
      await screenshot(file)(page);
      return page.evaluate(fontsLoaded);
    });
    tally.record(shot.id, visited);
    if (visited.result !== null && !(visited.result.latin && visited.result.arabic)) noFont.push(`${shot.id} ${visited.result.latin ? 'naskh' : 'jakarta'}`);
    console.log(`${shot.id} ${shot.slug} t=${shot.t} -> ${file}${visited.errors.length ? ` (${visited.errors.length} errors)` : ''}`);
  }
  console.log(tally.failures.length === 0 ? `shots rendered: ${shots.length}, clean` : `shots rendered: ${shots.length}, ${tally.failures.length} with errors`);
  console.log(noFont.length === 0 ? 'fonts ok' : `fonts FAIL: not loaded on ${noFont.join(', ')}`);
  return noFont.length === 0;
}

/** The layout pass: every screen state in both languages with the longest record phrase. */
async function layoutPass(context, config, args, outDir, tally) {
  const [screens, { langs, item }, problems] = [config.shots.filter((shot) => shot.kind === 'screen'), config.layoutPass, []];
  for (const shot of screens) {
    for (const lang of langs) {
      const visited = await visit(context, shotUrl(args.base, { ...shot, lang, longest: item === 'longest' }), args, async (page) => {
        const measured = await page.evaluate(measureText, { frameWidth: FRAME.width, subject: QUESTION.subject });
        // A still of every screen that fails, so the lead can see the problem without a rerun.
        if (measured.error || judgeFit(measured.measures).length > 0) await screenshot(join(outDir, `fit-${shot.id}-${lang}.png`))(page);
        return measured;
      });
      tally.record(`fit ${shot.id} ${lang}`, visited);
      const found = visited.result === null ? ['not measured'] : visited.result.error ? [visited.result.error] : judgeFit(visited.result.measures);
      if (visited.result?.pageOverflow > FIT_SLACK_PX) found.push(`page scrolls sideways by ${Math.round(visited.result.pageOverflow)} px`);
      problems.push(...found.map((problem) => `${shot.id} ${lang} ${shot.slug}: ${problem}`));
    }
  }
  console.log(problems.length === 0 ? `text fit ok: ${screens.length} states x ${langs.length} languages` : `text fit FAIL: ${problems.length} problems`);
  for (const problem of problems) console.error(`  ${problem}`);
  return problems.length === 0;
}

async function strips(context, config, args, outDir, tally) {
  const chosen = args.strip.length === 0 ? config.strips : config.strips.filter((s) => args.strip.includes(s.slug) || args.strip.includes(s.name));
  if (chosen.length === 0) throw new Error(`No strip named ${args.strip.join(', ')}`);
  for (const strip of chosen) {
    const file = join(outDir, `strip-${strip.slug}.png`);
    const output = ['-vf', `scale=${STRIP_TILE_WIDTH}:-2,tile=${STRIP_COLUMNS}x${STRIP_FRAMES / STRIP_COLUMNS}`, '-frames:v', '1'];
    await sequence(context, args, tally, { slug: strip.slug, times: strip.t, file, output });
    console.log(`strip ${strip.name} ${strip.slug} t=${strip.t.join(',')} -> ${file}`);
  }
  console.log(`strips written: ${chosen.length}`);
}

async function clips(context, config, args, outDir, tally) {
  const unknown = args.clip.filter((slug) => !config.shots.some((shot) => shot.slug === slug));
  if (unknown.length > 0) throw new Error(`No shot slug ${unknown.join(', ')}`);
  const { fromMs, toMs, fps } = config.clip;
  for (const slug of args.clip) {
    const file = join(outDir, `clip-${slug}${args.text ? '' : '-notext'}.mp4`);
    const output = ['-vf', `scale=${CLIP_WIDTH}:-2,format=yuv420p`, '-c:v', 'libx264', '-crf', '18'];
    await sequence(context, args, tally, { slug, times: clipTimes(fromMs, toMs, fps), file, input: ['-framerate', String(fps)], output });
    console.log(`clip ${slug} ${fromMs} to ${toMs} ms at ${fps} fps -> ${file}`);
  }
  console.log(`clips written: ${args.clip.length}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
  const problems = validateConfig(config);
  if (problems.length > 0) throw new Error(`scripts/shots.config.json: ${problems.join('; ')}`);
  const motion = args.strip !== null || args.clip.length > 0;
  if (!motion && args.out === null) throw new Error('Stills need --out <directory>');
  const outDir = resolve(args.out ?? join(ROUNDS_DIR, latestRound(await readdir(ROUNDS_DIR).catch(() => []))));
  await mkdir(outDir, { recursive: true });

  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: CHROME_ARGS });
  const tally = createTally();
  const crossOrigin = [];
  let ok = true;
  try {
    const { viewport, deviceScaleFactor, geolocation } = config;
    const context = await browser.newContext({ viewport, deviceScaleFactor, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation });
    await context.addInitScript(watchCsp);
    context.on('request', (request) => {
      if (isCrossOrigin(request.url(), args.base)) crossOrigin.push(request.url());
    });
    if (args.strip !== null) await strips(context, config, args, outDir, tally);
    if (args.clip.length > 0) await clips(context, config, args, outDir, tally);
    if (!motion) {
      ok = (await stills(context, config, args, outDir, tally)) && ok;
      const fullRun = args.only.length === 0 && args.cvd === null && args.text;
      if (fullRun) ok = (await layoutPass(context, config, args, outDir, tally)) && ok;
      else console.log('text fit: not run (it runs on a full run without --only, --cvd or --text off)');
    }
  } finally {
    await browser.close();
  }
  console.log(`csp violations: ${tally.csp}`);
  console.log(`cross-origin requests: ${crossOrigin.length}`);
  for (const url of [...new Set(crossOrigin)].slice(0, 10)) console.error(`  cross-origin: ${url}`);
  for (const failure of tally.failures) console.error(`FAIL ${failure}`);
  if (!ok || tally.failures.length > 0 || tally.csp > 0 || crossOrigin.length > 0) process.exit(1);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
