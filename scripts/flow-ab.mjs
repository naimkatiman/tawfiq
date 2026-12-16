// Blind pairs of two flow captures (scripts/flow.mjs): for every scenario both hold, the same frames of
// each, one row over the other as X and Y, so a critic scores both builds in one sitting without knowing
// which is which. Critic drift between sittings then cancels out of the difference.
//   --a <capture dir> --b <capture dir> --out <dir> [--seed <text>] [--only name,...]
//
// Which capture is X is decided per scenario from the seed and the scenario's name alone, so the same
// seed gives the same sheets and adding a scenario moves no other. A critic is handed <out>/sheets and
// nothing else: the pair sheets (<name>-NN.jpg, each one viewable image), the close-ups of each touch
// (<name>-touch.jpg, the square around the finger) and measures.md, the paired numbers under X and Y.
// The key (key.json) and the same numbers under the captures' own names (table.md, table.json) are
// written beside that folder, never inside it.
//
// The frames come out of the two films, so a capture needs no kept frames. A long scenario is thinned
// to every nth frame, but a frame either film marks (a touch, a pop, a cut, a size jump, a buzz, no
// words) is always on a sheet with the frame before and after it. A tie is an equal number; a
// difference is printed as it is, with no better or worse: that call is the critic's.
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FRAME_MS, TILE_QUALITY, captionOf, closeUpNote, closeUpPlan, cutCloseUp, densePlan, flaggedFrames, paceOf, shownAs, writeSheet } from './flow.mjs';

const DEFAULT_SEED = 'flow';
/** A pair sheet: 12 frames a row, two pairs of rows, so one page is about 1590 x 1190 px and every tile reads. */
const PAIR_SHEET = { columns: 12, rows: 2, tile: 126, gap: 4, maxPages: 4 };
/** Tiles are cut from the film at twice their drawn width, so the browser scales down and never up. */
const TILE_SOURCE_WIDTH = PAIR_SHEET.tile * 2;

export function parseArgs(argv) {
  const args = { a: null, b: null, out: null, seed: DEFAULT_SEED, only: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const take = () => {
      const value = argv[i + 1];
      if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`${flag} needs a value`);
      i += 1;
      return value;
    };
    if (flag === '--a') args.a = take();
    else if (flag === '--b') args.b = take();
    else if (flag === '--out') args.out = take();
    else if (flag === '--seed') args.seed = take();
    else if (flag === '--only') args.only = take().split(',').map((part) => part.trim()).filter((part) => part.length > 0);
    else throw new Error(`Unknown option ${flag}`);
  }
  for (const key of ['a', 'b', 'out']) if (args[key] === null) throw new Error(`A pairing needs --${key} <directory>`);
  return args;
}

/** Whether capture A is row X for this scenario. A hash of the seed and the name: the same answer on every machine, and a coin over many names. */
export function aIsX(seed, name) {
  return createHash('sha256').update(`${seed}\n${name}`).digest()[0] % 2 === 0;
}

const frames = (list) => list.map((item) => item.frame);
const cue = (item) => `${item.frame}: ${item.pattern.join(' ')}`;

/** Every number of a film that is compared, by its name on the table. Real time is left out: it is never the same twice. */
const MEASURES = [
  { measure: 'frames', pick: (r) => r.frames },
  { measure: 'touch to first change, ms', pick: (r) => r.touch.firstChangeAfterDown?.ms ?? null },
  { measure: 'change while held, ms per touch', pick: (r) => r.touch.presses.map((press) => press.changeWhileHeld?.ms ?? 'none') },
  { measure: 'change after release, ms per touch', pick: (r) => r.touch.presses.map((press) => press.changeAfterRelease?.ms ?? 'none') },
  { measure: 'screen after each touch', pick: (r) => r.touch.presses.map((press) => `${press.screenBefore} to ${press.screenAfter}`) },
  { measure: 'words changed by each touch', pick: (r) => r.touch.presses.map((press) => (press.wordsChanged ? 'yes' : 'no')) },
  { measure: 'words stop changing, ms', pick: (r) => r.order.wordsSettleMs },
  { measure: 'door stops changing, ms', pick: (r) => r.order.doorSettleMs },
  { measure: 'door takes its colour, ms', pick: (r) => r.order.doorColourMs },
  { measure: 'words done before door stops, ms', pick: (r) => r.order.wordsLeadDoorSettleMs },
  { measure: 'words done before door colour, ms', pick: (r) => r.order.wordsLeadDoorColourMs },
  { measure: 'pop frames', pick: (r) => frames(r.pops) },
  { measure: 'cut frames', pick: (r) => r.cuts },
  { measure: 'door size jump frames', pick: (r) => frames(r.doorJumps) },
  { measure: 'frames with no words', pick: (r) => r.wordlessFrames },
  { measure: 'frames with words over words', pick: (r) => r.wordOverlapFrames },
  { measure: 'frames with words and no door', pick: (r) => r.doorlessFrames.length },
  { measure: 'blank frames', pick: (r) => r.blankFrames.length },
  { measure: 'frames with the door at a screen edge', pick: (r) => r.doorEdgeFrames.length },
  { measure: 'stage sizes', pick: (r) => r.stageSizes.map((size) => `${size.frame}: ${size.size}`) },
  { measure: 'screens', pick: (r) => r.screens.map((screen) => `${screen.frame}: ${screen.screen}`) },
  { measure: 'vibration', pick: (r) => r.vibrate.map(cue) },
  { measure: 'sound frames', pick: (r) => frames(r.sound) },
  { measure: 'frames drawn after the film', pick: (r) => r.idle?.draws ?? null },
  { measure: 'at rest after the film', pick: (r) => r.idle?.atRest ?? null },
  { measure: 'errors', pick: (r) => r.errors.length },
  { measure: 'tier the film ran at', pick: (r) => r.tier?.film ?? null },
];

/** How many frames of two films are the same picture at the same number, of the longer film's count. */
export function sameFrames(a, b) {
  const shared = Math.min(a.length, b.length);
  let same = 0;
  for (let i = 0; i < shared; i += 1) if (a[i] === b[i]) same += 1;
  return { same, of: Math.max(a.length, b.length) };
}

/** One row per measure: what each capture measured and whether the two tie. */
export function pairRows(a, b) {
  return MEASURES.map(({ measure, pick }) => {
    const [left, right] = [pick(a), pick(b)];
    return { measure, a: left, b: right, tie: JSON.stringify(left) === JSON.stringify(right) };
  });
}

/** A measured value as a table cell. */
export function cell(value) {
  if (value === null || value === undefined) return 'none';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (Array.isArray(value)) return value.length === 0 ? 'none' : value.join(', ');
  return String(value);
}

/**
 * The pairs with their rows turned for a table: `left` and `right` are the two columns it prints. The
 * blind table puts X on the left, whichever capture that is for the scenario; the keyed one capture A.
 */
export function turnRows(pairs, blind) {
  return pairs.map((pair) => {
    const swap = blind && !pair.first;
    const turn = ([a, b]) => (swap ? [b, a] : [a, b]);
    return { ...pair, startup: turn(pair.startup), rows: pair.rows.map((row) => ({ ...row, left: turn([row.a, row.b])[0], right: turn([row.a, row.b])[1] })) };
  });
}

/**
 * Where a pairing is written. A critic is handed `sheets` and nothing else, so only what is blind is
 * inside it: the key and the tables that name the captures are beside it.
 */
export function placesOf(out) {
  const sheets = join(out, 'sheets');
  return { sheets, blind: join(sheets, 'measures.md'), key: join(out, 'key.json'), table: join(out, 'table.md'), numbers: join(out, 'table.json') };
}

/** Whether `file` is inside the folder a critic is handed. */
export const inSheets = (places, file) => !relative(places.sheets, file).startsWith('..');

/** A start-up on the real clock as one line of a table, or none where the film is no start-up. */
const startupLine = (name, startup) => (startup === null ? null : `${name}: first words at ${startup.wordsMs} ms, door at ${startup.doorMs} ms, words before door ${startup.wordsBeforeDoorMs} ms.`);

/** The paired numbers as Markdown. `pairs` hold rows already turned so that `left` and `right` are the two columns named. */
export function tableOf(pairs, [leftName, rightName]) {
  const lines = [`# Paired measures: ${leftName} and ${rightName}`, '', `One frame is ${FRAME_MS.toFixed(1)} ms of film time. "same" is an equal number, nothing more.`, ''];
  lines.push('| scenario | measures that differ | same pictures |', '|---|---|---|');
  for (const pair of pairs) lines.push(`| ${pair.name} | ${pair.rows.filter((row) => !row.tie).length} of ${pair.rows.length} | ${pair.identical.same} of ${pair.identical.of} frames |`);
  for (const pair of pairs) {
    lines.push('', `## ${pair.name}`, '', pair.title, '', `| measure | ${leftName} | ${rightName} | |`, '|---|---|---|---|');
    for (const row of pair.rows) lines.push(`| ${row.measure} | ${cell(row.left)} | ${cell(row.right)} | ${row.tie ? 'same' : 'differs'} |`);
    const startups = [startupLine(leftName, pair.startup[0]), startupLine(rightName, pair.startup[1])].filter((line) => line !== null);
    // Real time is the machine's as much as the build's and is never the same twice: printed, not compared.
    if (startups.length > 0) lines.push('', `Start-up on the real clock of the machine that filmed it (the middle of a few loads; not counted above). ${startups.join(' ')}`);
  }
  return `${lines.join('\n')}\n`;
}

/** The frames both rows of a pair sheet show: every busy frame of either film. */
export function pairWindow(a, b) {
  return { from: Math.min(a.busy.from, b.busy.from), to: Math.max(a.busy.to, b.busy.to) };
}

function ffmpeg(args) {
  const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (run.error) throw new Error(`ffmpeg could not run: ${run.error.message}`);
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${run.stderr.trim()}`);
}

/**
 * The run of a film of `total` frames that holds the frames of a plan, and for any frame of the plan its
 * place in that run: past the film's end, the place of the last frame the film has.
 */
export function tilesOf(frames, total) {
  const held = frames.filter((frame) => frame < total);
  const [first, last] = [held[0], held.at(-1)];
  return { first, last, at: (frame) => Math.min(frame, last) - first };
}

/**
 * Cuts the run of a plan out of a film, every frame of it: a list of single frames outgrows what ffmpeg
 * takes as one expression once a long film has many marked ones. Returns the file of a frame.
 */
async function cutTiles(film, frames, folder, total) {
  await mkdir(folder, { recursive: true });
  const { first, last, at } = tilesOf(frames, total);
  const run = `select=between(n\\,${first}\\,${last}),scale=${TILE_SOURCE_WIDTH}:-2`;
  ffmpeg(['-i', film, '-vf', run, '-fps_mode', 'passthrough', '-q:v', String(TILE_QUALITY), join(folder, 't%05d.jpg')]);
  return (frame) => join(folder, `t${String(at(frame) + 1).padStart(5, '0')}.jpg`);
}

async function readCapture(dir) {
  const reports = new Map();
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name, 'measures.json');
    if (entry.isDirectory() && existsSync(file)) reports.set(entry.name, JSON.parse(await readFile(file, 'utf8')));
  }
  if (reports.size === 0) throw new Error(`${dir} holds no capture of scripts/flow.mjs`);
  return reports;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [dirA, dirB, out] = [resolve(args.a), resolve(args.b), resolve(args.out)];
  const [a, b] = [await readCapture(dirA), await readCapture(dirB)];
  const unknown = args.only.filter((name) => !a.has(name) && !b.has(name));
  if (unknown.length > 0) throw new Error(`No scenario named ${unknown.join(', ')}`);
  const wanted = (name) => args.only.length === 0 || args.only.includes(name);
  const names = [...a.keys()].filter((name) => b.has(name) && wanted(name));
  const alone = [...a.keys(), ...b.keys()].filter((name) => wanted(name) && !(a.has(name) && b.has(name)));
  if (names.length === 0) throw new Error('The two captures share no scenario');
  const places = placesOf(out);
  const { sheets } = places;
  await rm(sheets, { recursive: true, force: true });
  await mkdir(sheets, { recursive: true });
  const scratch = await mkdtemp(join(tmpdir(), 'tawfiq-flow-ab-'));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const key = {};
  const pairs = [];
  let written = 0;
  try {
    for (const name of names) {
      const [ra, rb] = [a.get(name), b.get(name)];
      const first = aIsX(args.seed, name);
      key[name] = first ? { X: 'a', Y: 'b' } : { X: 'b', Y: 'a' };
      const window = pairWindow(ra, rb);
      const { step, frames: plan, pages } = densePlan(window.from, window.to, PAIR_SHEET, [...flaggedFrames(ra), ...flaggedFrames(rb)]);
      const rows = [
        { label: 'X', report: first ? ra : rb, dir: first ? dirA : dirB },
        { label: 'Y', report: first ? rb : ra, dir: first ? dirB : dirA },
      ];
      for (const row of rows) row.file = await cutTiles(join(row.dir, name, `${name}.mp4`), plan, join(scratch, name, row.label), row.report.frames);
      for (const [i, page] of pages.entries()) {
        const shown = `${shownAs(step)} from ${page[0]} to ${page.at(-1)}, ${paceOf(step)}`;
        const title = `${name}: ${ra.title} (${ra.motion} motion). Pair ${i + 1} of ${pages.length}: ${shown}. X over Y, the same frames.`;
        const bands = [];
        for (let at = 0; at < page.length; at += PAIR_SHEET.columns) {
          const line = page.slice(at, at + PAIR_SHEET.columns);
          for (const row of rows) {
            const under = (frame) => (frame < row.report.frames ? captionOf(frame, row.report) : { caption: `${frame} ended` });
            bands.push({ label: row.label, tiles: line.map((frame) => ({ file: row.file(frame), ...under(frame) })) });
          }
        }
        await writeSheet(browser, { file: join(sheets, `${name}-${String(i + 1).padStart(2, '0')}.jpg`), title, bands, sheet: PAIR_SHEET });
        written += 1;
      }
      const touches = Math.min(ra.touch.presses.length, rb.touch.presses.length);
      if (touches > 0) {
        const bands = [];
        for (let i = 0; i < touches; i += 1) {
          for (const row of rows) {
            const { report } = row;
            const close = closeUpPlan(report.touch.presses[i], report.frames, report.viewport);
            const file = cutCloseUp(join(row.dir, name, `${name}.mp4`), close, report.filmWidth / report.viewport.width, join(scratch, name, `touch-${row.label}-${i + 1}`));
            bands.push({ label: row.label, tiles: close.frames.map((frame) => ({ file: file(frame), ...captionOf(frame, report) })) });
          }
        }
        const title = `${name}: ${ra.title} (${ra.motion} motion). Close-up of each touch, X over Y, each row from its own touch: ${closeUpNote}.`;
        await writeSheet(browser, { file: join(sheets, `${name}-touch.jpg`), title, bands, sheet: PAIR_SHEET });
        written += 1;
      }
      const startup = [ra, rb].map((report) => report.realTime?.startup ?? null);
      pairs.push({ name, title: ra.title, first, identical: sameFrames(ra.frameHashes, rb.frameHashes), rows: pairRows(ra, rb), startup });
    }
  } finally {
    await browser.close();
    await rm(scratch, { recursive: true, force: true });
  }
  await writeFile(places.blind, tableOf(turnRows(pairs, true), ['X', 'Y']));
  await writeFile(places.table, tableOf(turnRows(pairs, false), [`A (${basename(dirA)})`, `B (${basename(dirB)})`]));
  await writeFile(places.numbers, JSON.stringify({ a: dirA, b: dirB, seed: args.seed, pairs: pairs.map(({ name, identical, rows }) => ({ name, identical, rows })) }, null, 1));
  await writeFile(places.key, JSON.stringify({ a: dirA, b: dirB, seed: args.seed, key }, null, 1));
  const tied = pairs.filter((pair) => pair.rows.every((row) => row.tie)).length;
  const differing = pairs.reduce((sum, pair) => sum + pair.rows.filter((row) => !row.tie).length, 0);
  console.log(`pairs written: ${pairs.length} scenarios on ${written} sheets in ${sheets}; key and table beside it in ${out}`);
  console.log(`measures: ${tied} of ${pairs.length} scenarios tie on every measure, ${differing} measures differ in all`);
  for (const name of alone) console.log(`only in one capture, not paired: ${name}`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
