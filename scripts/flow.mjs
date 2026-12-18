// Flow harness: films the LIVE app of a review build, frame by frame, so motion is judged as motion.
// It never opens ?shot=. System Chrome through playwright-core, as scripts/shots.mjs does.
//   --base <url> --out <dir> [--only name,...] [--motion full|reduced|both] [--keep-frames] [--list]
//
// How a film is made. The page clock is installed and paused before the app loads, so time moves only
// when the harness says so. One frame is 1/60 s of timers, then one round of animation-frame callbacks,
// then every CSS animation set to its time by hand, then a photograph. Touches are real touch events
// over the DevTools protocol, sent at the start of a frame, so pointerdown and click are the browser's
// own. The pressed state (:active) is not: the DevTools touch raises it only after a tap and for a
// length of real time, so the harness keeps it in film time, as a phone browser does (see PRESS).
// Work the browser does in real time (a script loading, a promise settling, a layout pass, a resize)
// is waited for until two reads of the page agree before the clock moves again, so two runs of one
// build are given the same time and the same touches and give the same frames. What the GPU makes of
// one draw is the build's own: two faces at one depth can come out either way from one draw to the
// next, and measures.json keeps the sha256 of every frame (frameHashes) so that two runs can be told
// apart to the pixel.
//
// What a paused clock cannot film is measured beside it, in real time, once per capture: the page is
// loaded a few times on the real clock, which gives the tier the build picks on this machine (the
// films are then made at that tier) and how long the first words stand before the door is drawn.
//
// A scenario of scripts/flow.config.json finds what it touches by role and accessible name, or by a
// part of the door carried by the stage canvas, and waits for a control or for rest, never for a time.
// So the same list walks a build whose door answers a drag or whose words arrive later.
//
// Per scenario it writes <out>/<name>/: the film (mp4, every frame), dense-NN.jpg (one tile per frame
// over the busy window), overview.jpg (the whole film, sparse) and measures.json: touch to first
// change, the change of every frame with its pops, cuts and size jumps, the frames with no words or
// no door, when the words and when the door stop changing, vibration and sound by frame, the stage's
// sizes, and whether anything still draws once the film is over. <out>/flow.json lists every film.
// scripts/flow-ab.mjs pairs two such folders blind.
//
// What is a stand-in (a film of this harness is not a phone): the camera image, the barcode reader,
// the Worker's /api/food answer, the compass and its permission, the latency of each, and the pressed
// state. See STANDINS.
// Exit code 1 on a page error, a console error or a scenario that could not be walked.
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CANVAS, DOOR, height, width } from '../src/contract/stage.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_FILE = join(ROOT, 'scripts', 'flow.config.json');
const DEFAULT_BASE = 'http://localhost:4173';
const NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,48}$/;
const MOTIONS = ['full', 'reduced'];
/** The four flags of scripts/shots.mjs, so a film and a still come from the same browser set-up. */
const CHROME_ARGS = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
/** One film frame: a phone draws at 60 Hz. */
export const FRAME_MS = 1000 / 60;
/**
 * The page clock moves in whole milliseconds, so frame n ends at n / 60 s rounded to one: steps of 17, 17
 * and 16 ms, exact every third frame and never more than half a millisecond off.
 */
export const frameEnd = (frame) => Math.round(frame * FRAME_MS);
/** A scene is at rest when this many frames in a row drew nothing and moved no word (0.2 s). */
const QUIET_FRAMES = 12;
/**
 * Rest also waits for a timer the page set before the quiet began and that is due this soon: words a
 * build holds back for a moment after its door is still are part of the film. A timer set during the
 * quiet is a tick that repeats (the reader's, the idle clock's) and is not waited for.
 */
const SETTLE_AHEAD_MS = 1000;
/** After the film the page is watched this long with no picture taken (3 s). */
const IDLE_FRAMES = 180;
/**
 * At rest means the last second of that watch saw nothing draw, animate or move a word. A change the app
 * makes once by its own clock (a note that leaves, a verdict that dims) is counted and is not a loop: when
 * one falls in that last second the watch goes on until a second has passed still, 10 s at the most.
 */
const IDLE_TAIL_FRAMES = 60;
const IDLE_LIMIT_FRAMES = 600;
/** A real-time wait that never ends is a broken page, not a slow one. */
const DRAIN_TIMEOUT_MS = 20_000;
const DRAIN_POLL_MS = 5;
const LOAD_TIMEOUT_MS = 30_000;
/** Real time one film may take, several times the longest on a loaded machine. A browser whose GPU stalls stops answering without failing. */
const FILM_TIMEOUT_MS = 300_000;
/** A control the scenario names is on the page already or the scenario is wrong: no long wait for it. */
const FIND_TIMEOUT_MS = 2000;
/** The click of a tap comes within a few ms of its release; a tap is not waited on longer than this. */
const TAP_TIMEOUT_MS = 2000;
/** The clock is paused this far after the instant it is installed at: a pause may not reach back in time. */
const PAUSE_AHEAD_MS = 1000;
/**
 * The pressed state of a phone browser, in film frames. Chrome on Android raises :active when its
 * show-press fires, 100 ms after the finger lands (the platform's tap timeout), or at the release of a
 * shorter tap, keeps it at least 150 ms, and drops it at once when the finger moves past the touch slop
 * (8 px). Modelled on that browser's rules, not measured on a phone.
 */
const PRESS = { showFrames: 6, minFrames: 9, slopPx: 8 };
/** The page is loaded this many times on the real clock; the tier is the one most of them picked. */
const REAL_LOADS = 3;
/** A real load is given this long after its door shows, so a tier that steps down has done so. */
const REAL_SETTLE_MS = 1500;
/**
 * When the paused clock alone does not give the tier of the real loads, performance.now() moves this
 * much with every call inside one task, so a frame the app times reads as fast, not as no time at all.
 */
const NOW_STEP_MS = 0.001;
/** On the film the tier is read this many frames after the stage first shows. */
const TIER_FRAMES = 12;
/** A page that has not shown its stage after this many frames has none to read a tier from (10 s). */
const START_FRAMES = 600;
/** The film is encoded at this width, the clip width of scripts/shots.mjs. */
const FILM_WIDTH = 780;
/** Pixels are measured on the frame scaled to half its CSS size: 195 x 422 for the 390 x 844 frame. */
const ANALYSIS_SCALE = 0.5;
/** Two renders of one pose differ by a code or two; a channel must move more than this to count as changed. */
const CHANGE_THRESHOLD = 8;
/** A pixel this far from the page's Ink in any channel belongs to something drawn. */
const OBJECT_THRESHOLD = 36;
/**
 * A pixel on the stage is the door's glazed ceramic (its frame, its token, its roundels) when a channel of
 * it reaches this share of the stage's brightest pixel in that frame. The page's sheets and the plinth's
 * shadow stay far under the glaze, so a sheet drawn over the stage is not read as door, and a door dimmed
 * whole keeps its outline. Under CERAMIC_PEAK the stage is too dark to hold a door that can be read.
 */
const CERAMIC_SHARE = 0.45;
const CERAMIC_PEAK = 96;
/** Two lines of words lie over each other when their boxes share this much of the smaller one and each is this visible. */
const OVERLAP_SHARE = 0.3;
const OVERLAP_OPACITY = 0.2;
/** Under this share of changed pixels a frame counts as still (a dithered edge, the last creep of a glide). */
const STILL_SHARE = 0.001;
/**
 * A touch is answered by a smaller change than that: the close control is 36 px across, and its dip
 * changes 0.0009 of the screen. A frame with no answer in it is the frame before it to the bit, so this
 * floor (an 8 px square of a 390 x 844 screen) keeps nothing out but the rounding of one edge.
 */
const ANSWER_SHARE = 0.0002;
/**
 * A pop: one frame that changes at least this share of the screen and at least POP_RATIO times each neighbour.
 * The last frames of a slide, where a sheet creeps under a pixel a frame and its text snaps to the next one,
 * change up to 4 percent every other frame; a pop is larger than that.
 */
const POP_SHARE = 0.05;
const POP_RATIO = 3;
/** A cut: half the screen replaced between two frames. */
const CUT_SHARE = 0.5;
/** A frame with less than this share of drawn pixels is blank. */
const BLANK_SHARE = 0.005;
/** A frame has no words when its word ink is under this share of the ink of the film's resting frames. */
const WORDLESS_SHARE = 0.05;
/** A word is on the screen, for the log of words and for a real load, from this opacity. */
const WORD_SHOWN = 0.5;
/** A pop is the door's when this share of its changed pixels lies on the stage. */
const POP_DOOR_SHARE = 0.6;
/**
 * The door's outline is read from the columns and rows where at least this share of the stage is ceramic.
 * A leg of the arch fills a third of its column; the white text of a sheet drawn over the stage never fills an eighth.
 */
const OUTLINE_SHARE = 0.12;
/**
 * The door is cut by an edge when a run of its ceramic this long, as a share of the screen's width, lies
 * on a border line of the stage as far as the screen shows it (12 of 390 px: the arch is wider wherever a
 * line cuts it). That border is the screen's edge where the stage runs past it and the canvas's own edge
 * where it does not: a door sliced by its canvas a few px inside the screen is cut all the same. A door
 * that is whole keeps clear of every border; a line of a sheet's text is a few px at most.
 */
const EDGE_RUN_SHARE = 0.03;
/** The border is read on this many lines from each edge: the outermost can be half background once a frame is scaled down. */
const EDGE_LINES = 2;
/** The door changes size in one frame when its width moves this much while both neighbours move a quarter of it or less. */
const JUMP_SHARE = 0.03;
/**
 * The door has taken its colour when its mean chroma is half way from where it stood to where it rests.
 * Two settled doors with the same glaze differ by 0.1 of a code; a token that fires moves the mean by 3 or more.
 */
const HUE_MIN = 2;
/** A frame that took this much real time to prepare did real work a phone would show as a stall. Real time is this machine's and is never the same twice. */
const SLOW_FRAME_MS = 250;
/** Dense sheets: tiles per row and rows per page, so a page is one viewable image about 1560 px wide. */
const SHEET = { columns: 12, rows: 3, tile: 126, gap: 4, maxPages: 8 };
const OVERVIEW_TILES = 24;
const SHEET_QUALITY = 86;
/** The width of the X and Y labels at the left of a paired sheet. */
const SHEET_LABEL_WIDTH = 28;
/** A sheet is photographed whole, whatever its height; the browser window it is laid out in starts this tall. */
const SHEET_WINDOW_HEIGHT = 600;
/** The JPEG quality ffmpeg cuts a tile at (2 is the best, 31 the worst): no block shows on a tile. */
export const TILE_QUALITY = 3;
/** The film's x264 quality: 18 is visually lossless, so a judge who plays the film sees the frames. */
const FILM_CRF = 18;
/**
 * A close-up of a touch: the square of the screen around the finger (CSS px, a roundel whole and most of
 * a tile), from just before the finger lands to just after it lifts, in at most two rows of a sheet.
 * A press that answers by a few pixels cannot be seen on a whole-screen tile; here it can.
 */
const CLOSE_UP = { around: 150, before: 2, after: 9, tiles: 24, sourcePx: 252 };
/** The Kaaba, for the bearing the synthetic compass turns to. */
const KAABA = { latitude: 21.4225, longitude: 39.8262 };
/** The compass speaks every second frame: 30 events a second, the rate the dial follows at most. */
const COMPASS_EVERY = 2;

/** What a film of this harness replaces, printed into every measures.json. */
export const STANDINS = [
  'camera image: a still procedural picture through getUserMedia, not a camera; it starts after standins.cameraMs of film time',
  'barcode reader: a BarcodeDetector class that reports the digits of the config pack from the frame a scenario says the pack is in view',
  'food record: /api/food/<digits> is answered by the harness from standins.packs after standins.lookupMs of film time; no Worker runs',
  'typed number: the digits are written into the number field by the harness, not typed on a phone keyboard, and no text caret is drawn (a caret blinks on real time)',
  'compass: DeviceOrientationEvent.requestPermission answers granted and the harness sends deviceorientationabsolute events',
  'location: the browser context reports the config fix after standins.locationMs of film time',
  'clock: film time, 1/60 s a frame; real frame pacing, dropped frames and start-up cost are not in a film (start-up is timed apart, on the real clock, in realTime.startup of the cold film)',
  'pressed state: :active is raised and dropped by the harness in film time by the rules of Chrome on Android (100 ms after the finger lands or at the release of a shorter tap, kept 150 ms at least, dropped past 8 px of movement), not by a phone',
  'tier: hidden frames take no time on a paused clock, so the tier is the one the build picks on this machine on the real clock (tier in every measures.json says which, and how the film was brought to it)',
];

function baseOf(value) {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url === null || (url.protocol !== 'http:' && url.protocol !== 'https:')) throw new Error(`--base must be an http(s) URL, received "${value}"`);
  return url.origin;
}

export function parseArgs(argv) {
  const args = { base: DEFAULT_BASE, out: null, only: [], motion: 'both', keepFrames: false, list: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const take = () => {
      const value = argv[i + 1];
      if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`${flag} needs a value`);
      i += 1;
      return value;
    };
    if (flag === '--base') args.base = baseOf(take());
    else if (flag === '--out') args.out = take();
    else if (flag === '--only') args.only = take().split(',').map((part) => part.trim()).filter((part) => part.length > 0);
    else if (flag === '--motion') {
      const value = take();
      if (value !== 'both' && !MOTIONS.includes(value)) throw new Error(`--motion takes full, reduced or both, received "${value}"`);
      args.motion = value;
    } else if (flag === '--keep-frames') args.keepFrames = true;
    else if (flag === '--list') args.list = true;
    else throw new Error(`Unknown option ${flag}`);
  }
  return args;
}

const isCount = (value) => Number.isInteger(value) && value >= 0;
const isPoint = (value) => Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
const DOOR_PARTS = ['roundel-food', 'roundel-prayer', 'roundel-qibla', 'token', 'token-offered', 'leaves'];
const STEP_KINDS = ['tap', 'press', 'drag', 'run', 'settle', 'until', 'type', 'pack', 'compass'];

/** Why `target` does not say where a finger goes, or null when it does. */
function targetProblem(target) {
  if (target === null || typeof target !== 'object') return 'is not a target';
  if (typeof target.role === 'string') {
    const named = [target.name, target.matching].filter((text) => typeof text === 'string' && text !== '');
    return named.length === 1 ? null : 'needs a role with one of name (exact) or matching (a pattern)';
  }
  if (typeof target.door === 'string') return DOOR_PARTS.includes(target.door) ? null : `names no door part (${DOOR_PARTS.join(', ')})`;
  if (target.stage !== undefined) return isPoint(target.stage) && target.stage.every((n) => n >= 0 && n <= 1) ? null : 'stage needs two shares from 0 to 1';
  if (target.at !== undefined) return isPoint(target.at) ? null : 'at needs x and y in CSS px';
  return 'has none of role, door, stage, at';
}

function stepProblems(step) {
  const kinds = STEP_KINDS.filter((kind) => step?.[kind] !== undefined);
  if (kinds.length !== 1) return [`a step needs one of ${STEP_KINDS.join(', ')}, found ${kinds.length === 0 ? 'none' : kinds.join(' and ')}`];
  const [kind] = kinds;
  const problems = [];
  const target = (value, what) => {
    const problem = targetProblem(value);
    if (problem !== null) problems.push(`${kind}: ${what} ${problem}`);
  };
  if (kind === 'tap' || kind === 'press') {
    target(step[kind], 'target');
    if (!isCount(step.hold) || step.hold < 1) problems.push(`${kind}: hold must be a whole number of frames, at least 1`);
    if (kind === 'press' && (!isPoint(step.slide) || !isCount(step.slideFrames) || step.slideFrames < 1)) problems.push('press: needs slide [dx, dy] and slideFrames');
  } else if (kind === 'drag') {
    target(step.drag?.from, 'from');
    target(step.drag?.to, 'to');
    if (!isCount(step.drag?.frames) || step.drag.frames < 1) problems.push('drag: frames must be at least 1');
    if (!isCount(step.drag?.hold)) problems.push('drag: hold must be a whole number of frames');
  } else if (kind === 'run' || kind === 'settle') {
    if (!isCount(step[kind]) || step[kind] < 1) problems.push(`${kind}: needs a number of frames`);
  } else if (kind === 'until') {
    target(step.until, 'target');
    if (!isCount(step.max) || step.max < 1) problems.push('until: needs max frames');
  } else if (kind === 'type') {
    if (typeof step.type !== 'string' || step.type === '') problems.push('type: needs text');
    target(step.into, 'into');
  } else if (kind === 'pack') {
    if (step.pack !== null && typeof step.pack !== 'string') problems.push('pack: needs the name of a config pack, or null for an empty view');
  } else if (kind === 'compass') {
    const { from, to, frames } = step.compass ?? {};
    if (![from, to].every((n) => typeof n === 'number' && Number.isFinite(n)) || !isCount(frames) || frames < 1) problems.push('compass: needs from, to (degrees off the qibla) and frames');
  }
  return problems;
}

/** Every way the config can be wrong, as sentences. Empty when every scenario can be walked. */
export function validateConfig(config) {
  const problems = [];
  if (!(config?.viewport?.width > 0 && config?.viewport?.height > 0 && config?.deviceScaleFactor > 0)) problems.push('viewport and deviceScaleFactor must be positive');
  if (typeof config?.clock !== 'string' || Number.isNaN(Date.parse(config.clock))) problems.push('clock must be an ISO date, the instant every film starts at');
  if (!(Number.isFinite(config?.geolocation?.latitude) && Number.isFinite(config?.geolocation?.longitude))) problems.push('geolocation needs latitude and longitude');
  if (typeof config?.locale !== 'string' || typeof config?.timezone !== 'string') problems.push('locale and timezone must be named, so a time on the screen reads the same on every machine');
  const standins = config?.standins ?? {};
  for (const key of ['cameraMs', 'lookupMs', 'locationMs']) if (!isCount(standins[key])) problems.push(`standins.${key} must be a whole number of ms`);
  const packs = standins.packs ?? {};
  for (const [name, pack] of Object.entries(packs)) {
    if (typeof pack?.digits !== 'string' || !/^\d{8,14}$/.test(pack.digits)) problems.push(`pack ${name}: digits must be 8 to 14 digits`);
    if (typeof pack?.answer?.found !== 'boolean') problems.push(`pack ${name}: answer must be the Worker's shape, with found`);
  }
  const starts = config?.starts ?? {};
  for (const [name, start] of Object.entries(starts)) {
    if (!Array.isArray(start?.steps)) problems.push(`start ${name}: steps is not a list`);
    else for (const step of start.steps) problems.push(...stepProblems(step).map((problem) => `start ${name}: ${problem}`));
    const chain = [name];
    for (let from = start?.from; from !== undefined && from !== null; from = starts[from]?.from) {
      if (starts[from] === undefined || chain.includes(from)) {
        problems.push(`start ${name}: from "${from}" ${starts[from] === undefined ? 'is not a start' : 'leads back to itself'}`);
        break;
      }
      chain.push(from);
    }
  }
  if (!Array.isArray(config?.scenarios) || config.scenarios.length === 0) return [...problems, 'scenarios is not a list'];
  const names = new Set();
  for (const scenario of config.scenarios) {
    const name = scenario?.name ?? '(no name)';
    if (typeof scenario?.name !== 'string' || !NAME_PATTERN.test(scenario.name)) problems.push(`${name}: name is not a scenario name`);
    else if (names.has(scenario.name)) problems.push(`duplicate scenario ${scenario.name}`);
    names.add(scenario?.name);
    if (typeof scenario?.title !== 'string' || scenario.title === '') problems.push(`${name}: needs a title`);
    const motions = Array.isArray(scenario?.motions) ? scenario.motions : [];
    if (motions.length === 0 || !motions.every((motion) => MOTIONS.includes(motion))) problems.push(`${name}: motions must list full, reduced or both`);
    if (scenario?.start !== null && starts[scenario?.start] === undefined) problems.push(`${name}: start "${scenario?.start}" is not a start (null films from the first frame of the page)`);
    if (scenario?.url !== undefined && !(typeof scenario.url === 'string' && scenario.url.startsWith('/'))) problems.push(`${name}: url must be a path on the build, starting with /`);
    for (const list of ['setup', 'film']) {
      if (!Array.isArray(scenario?.[list])) problems.push(`${name}: ${list} is not a list of steps`);
      else for (const step of scenario[list]) problems.push(...stepProblems(step).map((problem) => `${name} ${list}: ${problem}`));
    }
    if (Array.isArray(scenario?.film) && scenario.film.length === 0) problems.push(`${name}: film has no step`);
  }
  const everyStep = [...Object.values(starts).flatMap((start) => start?.steps ?? []), ...config.scenarios.flatMap((scenario) => [...(scenario?.setup ?? []), ...(scenario?.film ?? [])])];
  for (const step of everyStep) if (typeof step?.pack === 'string' && packs[step.pack] === undefined) problems.push(`pack "${step.pack}" is not in standins.packs`);
  return problems;
}

/** The steps walked before the film, with no picture taken: the scenario's start, from the first one it builds on, then its own setup. */
export function setupOf(config, scenario) {
  const chain = [];
  for (let name = scenario.start; name !== null && name !== undefined; name = config.starts[name].from) chain.unshift(...config.starts[name].steps);
  return [...chain, ...scenario.setup];
}

/** The films of a run: each chosen scenario once per motion setting it differs under. */
export function selectFilms(scenarios, only, motion) {
  const unknown = only.filter((name) => !scenarios.some((scenario) => scenario.name === name));
  if (unknown.length > 0) throw new Error(`No scenario named ${unknown.join(', ')}`);
  const chosen = only.length === 0 ? scenarios : scenarios.filter((scenario) => only.includes(scenario.name));
  return chosen.flatMap((scenario) =>
    scenario.motions.filter((one) => motion === 'both' || motion === one).map((one) => ({ scenario, motion: one, name: one === 'reduced' ? `${scenario.name}-reduced` : scenario.name })),
  );
}

const rad = (deg) => (deg * Math.PI) / 180;

/** Initial bearing from `from` to `to` in degrees clockwise from north, on a sphere. */
export function bearing(from, to) {
  const [lat1, lat2, dLon] = [rad(from.latitude), rad(to.latitude), rad(to.longitude - from.longitude)];
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** The compass alpha (counter-clockwise from north) of a phone whose top points `offDeg` clockwise of the qibla. */
export const alphaFor = (qiblaDeg, offDeg) => (((360 - (qiblaDeg + offDeg)) % 360) + 360) % 360;

/** Where a door part stands on the stage canvas, as shares of its width and height (src/contract/stage.ts). */
export function doorShare(part) {
  const leaves = { x: (DOOR.doorway.left + DOOR.doorway.right) / 2, y: (DOOR.doorway.top + DOOR.doorway.bottom) / 2 };
  const points = { 'roundel-food': DOOR.roundels[0], 'roundel-prayer': DOOR.roundels[1], 'roundel-qibla': DOOR.roundels[2], 'roundel-daily': DOOR.roundels[3], token: DOOR.tokenSeat, 'token-offered': DOOR.tokenOffered, leaves };
  const point = points[part];
  if (point === undefined) throw new Error(`No door part named ${part}`);
  return [(point.x - CANVAS.left) / width(CANVAS), (point.y - CANVAS.top) / height(CANVAS)];
}

const lerp = (a, b, t) => a + (b - a) * t;
const pointer = (type, [x, y]) => ({ type, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });

/**
 * The touch events of one gesture, frame by frame: entry n is sent before film frame n of the gesture is run.
 * A tap goes down, stays `hold` frames and lifts where it went down, so the browser sends its click. A press
 * stays down `hold` frames, slides off over `slideFrames` and lifts outside, which must send none (L16). A
 * drag goes down, rests `hold` frames, moves one step a frame, rests again and lifts at its end.
 */
export function gestureFrames(step, from, to = from) {
  if (step.tap !== undefined) return [[pointer('down', from)], ...Array.from({ length: step.hold - 1 }, () => []), [pointer('up', from)]];
  if (step.press !== undefined) {
    const off = [from[0] + step.slide[0], from[1] + step.slide[1]];
    const slide = Array.from({ length: step.slideFrames }, (_, i) => [pointer('move', [lerp(from[0], off[0], (i + 1) / step.slideFrames), lerp(from[1], off[1], (i + 1) / step.slideFrames)])]);
    return [[pointer('down', from)], ...Array.from({ length: step.hold - 1 }, () => []), ...slide, [pointer('up', off)]];
  }
  const { frames, hold } = step.drag;
  const rest = Array.from({ length: hold }, () => []);
  const moves = Array.from({ length: frames }, (_, i) => [pointer('move', [lerp(from[0], to[0], (i + 1) / frames), lerp(from[1], to[1], (i + 1) / frames)])]);
  return [[pointer('down', from)], ...rest, ...moves, ...rest, [pointer('up', to)]];
}

/** The frames at which `series` rises in one step and falls back: a pop. `series[i]` is the share of the screen frame i changed. */
export function findPops(series) {
  const pops = [];
  for (let i = 1; i < series.length; i += 1) {
    const [before, here, after] = [series[i - 1] ?? 0, series[i], series[i + 1] ?? 0];
    if (here >= POP_SHARE && here < CUT_SHARE && here >= POP_RATIO * Math.max(before, after)) pops.push(i);
  }
  return pops;
}

export const findCuts = (series) => series.flatMap((share, i) => (share >= CUT_SHARE ? [i] : []));

/** The last frame at which something still changed, or null when nothing ever did. */
export function lastActive(flags) {
  const at = flags.lastIndexOf(true);
  return at < 0 ? null : at;
}

/** The first frame at or after `from` at which something changed, or null. */
export function firstActive(flags, from = 0) {
  const at = flags.indexOf(true, from);
  return at < 0 ? null : at;
}

/**
 * Frames at which the door's drawn width changes by JUMP_SHARE or more while the frames around it hold
 * still. The new width has to be read again on the next frame: a door that goes dark for one frame of a
 * dissolve has no outline to compare, and is not a jump.
 */
export function findJumps(widths) {
  const jumps = [];
  const known = (i) => widths[i] !== null && widths[i] !== undefined;
  const step = (i) => (known(i) && known(i - 1) && widths[i - 1] !== 0 ? Math.abs(widths[i] - widths[i - 1]) / widths[i - 1] : 0);
  for (let i = 1; i < widths.length; i += 1) {
    const here = step(i);
    const held = i + 1 === widths.length || known(i + 1);
    const around = Math.max(i > 1 ? step(i - 1) : 0, i + 1 < widths.length ? step(i + 1) : 0);
    if (here >= JUMP_SHARE && held && around <= here / 4) jumps.push({ frame: i, from: widths[i - 1], to: widths[i] });
  }
  return jumps;
}

/** The first frame from `from` on at which `series` is half way from its value at `from` to its last value. */
export function halfWay(series, from) {
  const [start, end] = [series[from], series.at(-1)];
  if (start === null || end === null || start === undefined || Math.abs(end - start) < HUE_MIN) return null;
  const mid = (start + end) / 2;
  for (let i = from; i < series.length; i += 1) {
    if (series[i] !== null && (end > start ? series[i] >= mid : series[i] <= mid)) return i;
  }
  return null;
}

/** Every frame a caption marks: a touch landing or lifting, a pop, a cut, a size jump, a buzz, and the frames with no words. */
export function flaggedFrames(measures) {
  const { touch, pops, cuts, doorJumps, vibrate, wordlessFrames } = measures;
  const frames = [...touch.downFrames, ...touch.upFrames, ...pops.map((pop) => pop.frame), ...cuts, ...doorJumps.map((jump) => jump.frame), ...vibrate.map((cue) => cue.frame), ...wordlessFrames];
  return [...new Set(frames)].toSorted((a, b) => a - b);
}

/**
 * The frames a dense sheet shows: every `step`th frame of the busy window, `maxPages` pages of them at
 * most, and whatever the thinning would drop of the `flagged` frames, each with the frame before and
 * after it. A frame the measures name is on a sheet, however long the film.
 */
export function densePlan(from, to, sheet = SHEET, flagged = []) {
  const perPage = sheet.columns * sheet.rows;
  const span = Math.max(1, to - from + 1);
  const step = Math.max(1, Math.ceil(span / (perPage * sheet.maxPages)));
  const chosen = new Set();
  for (let frame = from; frame <= to; frame += step) chosen.add(frame);
  for (const frame of flagged) for (const near of [frame - 1, frame, frame + 1]) if (near >= from && near <= to) chosen.add(near);
  const frames = [...chosen].toSorted((a, b) => a - b);
  const pages = [];
  for (let i = 0; i < frames.length; i += perPage) pages.push(frames.slice(i, i + perPage));
  return { step, frames, pages };
}

/** 2 as "2nd", 3 as "3rd": how a sheet says which frames it shows. */
export function ordinal(n) {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/** How far apart in time the tiles of a sheet are. */
export const paceOf = (step) => `${Math.round(step * FRAME_MS)} ms a tile${step === 1 ? '' : ', less around a marked one'}`;

/** What a sheet says of the frames it shows: all of them, or every nth and the marked ones. */
export const shownAs = (step) => (step === 1 ? 'every frame' : `every ${ordinal(step)} frame and every marked one with its neighbours`);

/** At most `count` frames spread evenly over a film of `total`, the first and the last among them. */
export function overviewPlan(total, count = OVERVIEW_TILES) {
  if (total <= count) return Array.from({ length: total }, (_, i) => i);
  return Array.from({ length: count }, (_, i) => Math.round((i * (total - 1)) / (count - 1)));
}

/**
 * Runs in every page before its own scripts and before the clock is installed, so the functions it
 * keeps are the browser's own. It counts what the door draws, notes vibration and sound, and puts
 * the stand-ins in place. Real-time work it starts is counted in `pending`, which the harness waits on.
 */
function installPage({ standins, limits }) {
  const realFrame = window.requestAnimationFrame.bind(window);
  const flow = { frame: 0, pending: 0, draws: 0, lost: 0, posts: 0, clicks: 0, ran: 0, canvases: [], vibrate: [], sound: [], pack: null, callbacks: new Map(), timers: new Map(), nextId: 1, animations: new Map() };
  window.__flow = flow;

  // A click the browser sends after a tap, counted so that the harness knows the tap has landed.
  window.addEventListener('click', () => {
    flow.clicks += 1;
  }, true);
  // Work a page hands to a later task goes through a message port (React's scheduler does). A read of the
  // page with more posts than the read before it was taken while such work was under way.
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function counted(...args) {
    flow.posts += 1;
    return post.apply(this, args);
  };

  for (const Context of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (Context === undefined) continue;
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const draw = Context.prototype[name];
      if (typeof draw !== 'function') continue;
      Context.prototype[name] = function counted(...args) {
        flow.draws += 1;
        return draw.apply(this, args);
      };
    }
  }
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function noted(kind, ...rest) {
    const context = getContext.call(this, kind, ...rest);
    if (context !== null && (kind === 'webgl' || kind === 'webgl2') && !flow.canvases.includes(this)) {
      flow.canvases.push(this);
      this.addEventListener('webglcontextlost', () => {
        flow.lost += 1;
      });
    }
    return context;
  };
  /** The WebGL canvas that is on the page: the door's stage. */
  flow.stageCanvas = () => flow.canvases.find((canvas) => canvas.isConnected) ?? null;

  if (typeof Navigator !== 'undefined') {
    Navigator.prototype.vibrate = function vibrate(pattern) {
      flow.vibrate.push({ frame: flow.frame, pattern: Array.isArray(pattern) ? [...pattern] : [pattern] });
      return true;
    };
  }
  if (typeof AudioScheduledSourceNode !== 'undefined') {
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function started(...args) {
      flow.sound.push({ frame: flow.frame });
      return start.apply(this, args);
    };
  }

  /** Resolves with what `real` resolves with, `ms` of film time after the call, however long the real work took. */
  const gated = (real, ms) => {
    const gate = new Promise((done) => setTimeout(done, ms));
    flow.pending += 1;
    const settled = () => {
      flow.pending -= 1;
    };
    real.then(settled, settled);
    return gate.then(() => real);
  };

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => (String(input?.url ?? input).includes('/api/food/') ? gated(realFetch(input, init), standins.lookupMs) : realFetch(input, init));

  /** The camera stand-in: a shelf in soft light with one pack held up to it. It never changes, so every frame of it is the same. */
  const paint = (canvas) => {
    const context = canvas.getContext('2d');
    const { width: w, height: h } = canvas;
    const light = context.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, '#5d564d');
    light.addColorStop(1, '#2f2b27');
    context.fillStyle = light;
    context.fillRect(0, 0, w, h);
    context.fillStyle = '#7a7166';
    context.fillRect(0, h * 0.72, w, h * 0.02);
    context.fillStyle = '#d9d2c4';
    context.fillRect(w * 0.3, h * 0.34, w * 0.4, h * 0.3);
    context.fillStyle = '#f4f1ea';
    context.fillRect(w * 0.36, h * 0.47, w * 0.28, h * 0.1);
    context.fillStyle = '#1c1a18';
    for (let bar = 0; bar < 30; bar += 1) context.fillRect(w * (0.375 + bar * 0.0088), h * 0.48, w * (bar % 3 === 0 ? 0.0052 : 0.0026), h * 0.07);
  };
  if (navigator.mediaDevices !== undefined) {
    navigator.mediaDevices.getUserMedia = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      paint(canvas);
      const stream = canvas.captureStream();
      const [track] = stream.getVideoTracks();
      // A capture stream sends a frame when its canvas is drawn to. The same picture is drawn again every real frame
      // while the track lives, so a video given the stream late still gets one.
      const sent = new Promise((done) => {
        const again = () => {
          if (track.readyState !== 'live') return;
          paint(canvas);
          done();
          realFrame(again);
        };
        realFrame(again);
      });
      return gated(sent.then(() => stream), standins.cameraMs);
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function counted() {
      const playing = play.call(this);
      flow.pending += 1;
      const settled = () => {
        flow.pending -= 1;
      };
      playing.then(settled, settled);
      return playing;
    };
  }

  class StandInDetector {
    static getSupportedFormats() {
      return Promise.resolve(['ean_13', 'ean_8', 'upc_a']);
    }
    detect() {
      return Promise.resolve(flow.pack === null ? [] : [{ rawValue: flow.pack, format: 'ean_13', boundingBox: { x: 216, y: 600, width: 288, height: 128 }, cornerPoints: [] }]);
    }
  }
  window.BarcodeDetector = StandInDetector;

  if (typeof DeviceOrientationEvent !== 'undefined') DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted');
  if (navigator.geolocation !== undefined) {
    const locate = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    Geolocation.prototype.getCurrentPosition = function gatedFix(found, failed, options) {
      const fix = new Promise((done) => locate((position) => done({ position }), (error) => done({ error }), options));
      gated(fix, standins.locationMs).then(({ position, error }) => (position === undefined ? failed?.(error) : found(position)));
    };
  }

  /** One round of animation-frame callbacks, as a display would call them at the top of a frame. */
  flow.callFrame = () => {
    const due = [...flow.callbacks.values()];
    flow.callbacks.clear();
    const now = performance.now();
    for (const callback of due) callback(now);
  };

  /** Lets real-time work land: one real frame (style, layout, resize observers), then the tasks queued before it ended. */
  flow.breathe = () =>
    new Promise((done) => {
      realFrame(() => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
          channel.port1.close();
          done();
        };
        post.call(channel.port2, null);
      });
    });

  /** Sets every CSS animation and transition to its film time. One first seen now began inside this frame. */
  flow.stepAnimations = (frameMs) => {
    for (const animation of document.getAnimations()) {
      const seen = flow.animations.get(animation) ?? { from: Number(animation.currentTime ?? 0), frame: flow.frame };
      flow.animations.set(animation, seen);
      animation.currentTime = seen.from + (flow.frame + 1 - seen.frame) * frameMs;
    }
    for (const animation of flow.animations.keys()) if (animation.playState === 'finished' || animation.playState === 'idle') flow.animations.delete(animation);
  };

  /** What is on the page now: the stage canvas, every drawn word with its box and opacity, and what is still moving. */
  flow.read = () => {
    const round = (n) => Math.round(n * 10) / 10;
    const opacity = new Map();
    const opacityOf = (element) => {
      if (element === null) return 1;
      if (!opacity.has(element)) opacity.set(element, Number(getComputedStyle(element).opacity) * opacityOf(element.parentElement));
      return opacity.get(element);
    };
    const words = [];
    const elements = [];
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const element = node.parentElement;
      if (element === null || seen.has(element) || node.textContent.trim() === '') continue;
      seen.add(element);
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      const box = element.getBoundingClientRect();
      // A box under 2 px is a line only a screen reader hears.
      if (box.width < 2 || box.height < 2) continue;
      const text = [...element.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE).map((child) => child.textContent.trim()).filter(Boolean).join(' ');
      if (text === '') continue;
      words.push({
        text: text.slice(0, 80),
        bar: element.closest('header') !== null,
        opacity: Math.round(opacityOf(element) * 1000) / 1000,
        box: [box.left, box.top, box.width, box.height].map(round),
      });
      elements.push(element);
    }
    // Two lines of words over each other, neither inside the other: the words of two screens drawn at once.
    let overlaps = 0;
    for (let a = 0; a < words.length; a += 1) {
      for (let b = a + 1; b < words.length; b += 1) {
        if (words[a].opacity < limits.overlapOpacity || words[b].opacity < limits.overlapOpacity) continue;
        if (elements[a].contains(elements[b]) || elements[b].contains(elements[a])) continue;
        const [ax, ay, aw, ah] = words[a].box;
        const [bx, by, bw, bh] = words[b].box;
        const shared = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx)) * Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
        if (shared > limits.overlapShare * Math.min(aw * ah, bw * bh)) overlaps += 1;
      }
    }
    const stage = flow.stageCanvas();
    const stageBox = stage?.getBoundingClientRect();
    const now = Date.now();
    const feed = [...document.querySelectorAll('video')].some((video) => video.readyState >= 2 && video.checkVisibility({ visibilityProperty: true }));
    const still = [...document.querySelectorAll('canvas')].some((canvas) => canvas !== stage && canvas.width > 0 && canvas.checkVisibility({ visibilityProperty: true }));
    return {
      draws: flow.draws,
      lost: flow.lost,
      pending: flow.pending + (document.fonts.status === 'loading' ? 1 : 0),
      posts: flow.posts,
      clicks: flow.clicks,
      queued: flow.callbacks.size,
      // The root is never given the harness's pressed state, so on it :active is the browser's own.
      pressed: document.documentElement.matches(':active'),
      timers: [...flow.timers.values()].map((timer) => ({ inMs: timer.due - now, frame: timer.frame })),
      words,
      overlaps,
      stage:
        stage === null
          ? null
          : {
              backing: `${stage.width}x${stage.height}`,
              box: [stageBox.left, stageBox.top, stageBox.width, stageBox.height].map(round),
              shown: stage.checkVisibility({ visibilityProperty: true }),
              opacity: Math.round(opacityOf(stage) * 1000) / 1000,
            },
      // The tier as the build names it, where it does; else the stage's px to the CSS px tells one tier from another.
      tier: document.querySelector('[data-door-tier]')?.getAttribute('data-door-tier') ?? (stage === null || stageBox.width === 0 ? null : `${Math.round((stage.width / stageBox.width) * 100) / 100} px to the CSS px`),
      feed: feed || still,
      animations: document.getAnimations().filter((animation) => animation.playState === 'running').length,
      screen: document.querySelector('[data-screen]')?.getAttribute('data-screen') ?? null,
      ink: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null,
    };
  };
}

/**
 * Runs after the clock is installed: the page's animation frames are called by the harness, once a
 * film frame. The clock's own stand-in fires on a 16 ms grid, which against 1/60 s frames calls a
 * frame twice about every 24th frame (seen: twice every 16th under steps of 17 ms). Timeouts are the
 * clock's, noted here with when they are due so that rest can wait for one, and every callback the
 * clock runs is counted so that the harness knows a step of the clock ran one. With a `nowStepMs`,
 * performance.now() reads that much later at every call inside one task and starts again with the
 * next task: a frame the app times takes a little time, the same little on every run.
 */
function installFrames({ nowStepMs }) {
  const flow = window.__flow;
  window.requestAnimationFrame = (callback) => {
    const id = flow.nextId;
    flow.nextId += 1;
    flow.callbacks.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    flow.callbacks.delete(id);
  };
  const [setClockTimeout, clearClockTimeout] = [window.setTimeout, window.clearTimeout];
  window.setTimeout = (callback, delay = 0, ...args) => {
    const id = setClockTimeout(() => {
      flow.timers.delete(id);
      flow.ran += 1;
      callback(...args);
    }, delay);
    flow.timers.set(id, { due: Date.now() + delay, frame: flow.frame });
    return id;
  };
  window.clearTimeout = (id) => {
    flow.timers.delete(id);
    clearClockTimeout(id);
  };
  const [setClockInterval, askClockIdle] = [window.setInterval, window.requestIdleCallback];
  window.setInterval = (callback, delay = 0, ...args) =>
    setClockInterval(() => {
      flow.ran += 1;
      callback(...args);
    }, delay);
  window.requestIdleCallback = (callback, options) =>
    askClockIdle((deadline) => {
      flow.ran += 1;
      callback(deadline);
    }, options);
  if (nowStepMs > 0) {
    const clockNow = performance.now.bind(performance);
    let calls = 0;
    const startAgain = () => {
      calls = 0;
    };
    performance.now = () => {
      if (calls === 0) queueMicrotask(startAgain);
      calls += 1;
      return clockNow() + calls * nowStepMs;
    };
  }
}

/**
 * Runs in a page on the real clock: notes when the first words stand and when the door is first drawn
 * and shown, in ms from the start of the load. A real load is this machine's and never the same twice.
 */
function watchStart({ wordShown }) {
  const flow = window.__flow;
  flow.start = { wordsMs: null, doorMs: null };
  const look = () => {
    if (document.body !== null) {
      const facts = flow.read();
      const now = Math.round(performance.now());
      if (flow.start.wordsMs === null && facts.words.some((word) => !word.bar && word.opacity > wordShown)) flow.start.wordsMs = now;
      if (flow.start.doorMs === null && facts.draws > 0 && facts.stage !== null && facts.stage.shown && facts.stage.opacity > wordShown) flow.start.doorMs = now;
    }
    if (flow.start.wordsMs === null || flow.start.doorMs === null) window.requestAnimationFrame(look);
  };
  window.requestAnimationFrame(look);
}

/** The browser context of a film and of a real load: the same phone, the same stand-ins. */
async function openContext(browser, config, motion) {
  const { viewport, deviceScaleFactor, geolocation, standins } = config;
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
    permissions: ['geolocation'],
    geolocation,
    locale: config.locale,
    timezoneId: config.timezone,
    reducedMotion: motion === 'reduced' ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  });
  await context.addInitScript(installPage, {
    standins: { cameraMs: standins.cameraMs, lookupMs: standins.lookupMs, locationMs: standins.locationMs },
    limits: { overlapShare: OVERLAP_SHARE, overlapOpacity: OVERLAP_OPACITY },
  });
  return context;
}

/** What two reads of a page must agree on for it to be quiet: what is drawn, what is queued for the next frame, what was handed to a later task. */
const quietMark = (facts) => JSON.stringify([facts.words, facts.stage, facts.draws, facts.queued, facts.posts, facts.clicks, facts.pressed]);

/**
 * The frame a press shows from and until, by the rules of PRESS. `down` and `up` are the frames the
 * finger lands and lifts at (`up` null while it is down), `slid` the frame it moved past the slop at, or
 * null. A press not yet shown has `from` null; one whose end is not yet known has `until` null.
 */
export function pressSpan({ down, up, slid }) {
  const due = down + PRESS.showFrames;
  // A finger that moves before the show-press is due cancels the tap with nothing shown; one that moves later drops the press at once.
  if (slid !== null) return slid < due ? { from: null, until: null } : { from: due, until: slid };
  if (up === null) return { from: due, until: null };
  // A tap shorter than the show-press is shown from its release.
  const from = Math.min(up, due);
  return { from, until: Math.max(up, from + PRESS.minFrames) };
}

/** One page under the paused clock, and the ways to move it one frame, touch it and read it. */
export async function openStage(browser, config, base, motion, path = '/', nowStepMs = 0) {
  const { viewport, deviceScaleFactor, geolocation, standins } = config;
  const context = await openContext(browser, config, motion);
  const byDigits = new Map(Object.values(standins.packs).map((pack) => [pack.digits, pack.answer]));
  await context.route('**/api/food/**', (route) => {
    const digits = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const answer = [...byDigits].find(([known]) => digits.endsWith(known) || known.endsWith(digits))?.[1];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer ?? { found: false }) });
  });
  const page = await context.newPage();
  const errors = [];
  let inFlight = 0;
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && errors.push(`console error: ${message.text()}`));
  page.on('request', () => {
    inFlight += 1;
  });
  const landed = () => {
    inFlight -= 1;
  };
  page.on('requestfinished', landed);
  page.on('requestfailed', landed);

  const start = Date.parse(config.clock);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + PAUSE_AHEAD_MS);
  await context.addInitScript(installFrames, { nowStepMs });
  const cdp = await context.newCDPSession(page);
  // The photographs are taken through this session. It carries the context's own screen, so a photograph is
  // the viewport at the device pixel ratio; without it this session photographs at 1 px to the CSS px.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: viewport.width, height: viewport.height, deviceScaleFactor, mobile: true });
  // The rate holds for every document of the page: no CSS animation moves until `stepAnimations` moves it.
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  // The pressed state is forced through the CSS domain, which needs the DOM one.
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');

  const stage = { page, cdp, errors, frame: 0, compass: null, qiblaDeg: bearing(geolocation, KAABA), packs: standins.packs, viewport };

  /**
   * Waits, in real time and with the clock stopped, until the page has nothing under way, then reads it.
   * Quiet is two reads in a row that agree, with nothing pending: a resize the browser delivers a real
   * frame late, or a render React finishes in a later task, shows in the second read and is waited out,
   * so it lands in the same film frame on every run however busy the machine is.
   */
  stage.drain = async () => {
    const started = Date.now();
    for (let before = null; ; ) {
      const facts = await page.evaluate(() => window.__flow.breathe().then(() => window.__flow.read()));
      const busy = facts.pending > 0 || inFlight > 0;
      const mark = quietMark(facts);
      if (!busy && mark === before) return facts;
      before = busy ? null : mark;
      if (Date.now() - started > DRAIN_TIMEOUT_MS) throw new Error(`the page was not quiet after ${DRAIN_TIMEOUT_MS} ms of real time (pending ${facts.pending}, requests ${inFlight})`);
      if (busy) await new Promise((done) => setTimeout(done, DRAIN_POLL_MS));
    }
  };

  /** The nodes a finger at this point presses: the element under it and every ancestor but the root. */
  const nodesAt = async ([x, y]) => {
    await cdp.send('DOM.getDocument', { depth: 0 });
    const chain = `(() => { const chain = []; for (let el = document.elementFromPoint(${x}, ${y}); el !== null && el !== document.documentElement; el = el.parentElement) chain.push(el); return chain; })()`;
    const { result } = await cdp.send('Runtime.evaluate', { expression: chain });
    const { result: items } = await cdp.send('Runtime.getProperties', { objectId: result.objectId, ownProperties: true });
    const nodes = [];
    for (const item of items) {
      if (!/^\d+$/.test(item.name)) continue;
      const { nodeId } = await cdp.send('DOM.requestNode', { objectId: item.value.objectId });
      nodes.push(nodeId);
    }
    await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
    return nodes;
  };
  /** Raises or drops :active on `nodes`. A node the page has since removed has no state left to change. */
  const press = async (nodes, on) => {
    for (const nodeId of nodes) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: on ? ['active'] : [] }).catch(() => undefined);
  };
  // The finger now down, if any, and the press now shown, if any: see pressSpan.
  let finger = null;
  let shown = null;
  const show = async (span) => {
    if (shown === null && span.from !== null && span.from <= stage.frame && (span.until === null || span.until > stage.frame)) {
      await press(finger.nodes, true);
      shown = { nodes: finger.nodes, until: span.until };
    } else if (shown !== null) shown.until = span.until;
    if (shown !== null && shown.until !== null && shown.until <= stage.frame) {
      await press(shown.nodes, false);
      shown = null;
    }
  };
  /**
   * A tap ends in a click, and in a pressed state of the browser's own that lasts a length of real time.
   * Both are waited out, under the state the harness holds, so neither falls into a later frame. A page
   * that takes the touch for itself gets no click, and the wait ends at its limit.
   */
  const tapLanded = async (clicksBefore) => {
    const started = Date.now();
    for (;;) {
      const facts = await page.evaluate(() => window.__flow.breathe().then(() => window.__flow.read()));
      if ((facts.clicks > clicksBefore && !facts.pressed) || Date.now() - started > TAP_TIMEOUT_MS) return;
    }
  };
  const touch = async (sent) => {
    const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    if (sent.type === 'down') {
      if (shown !== null) await press(shown.nodes, false);
      shown = null;
      await send('touchStart', [{ x: sent.x, y: sent.y, id: 1 }]);
      const clicks = await page.evaluate(() => window.__flow.clicks);
      finger = { down: stage.frame, up: null, slid: null, nodes: await nodesAt([sent.x, sent.y]), at: [sent.x, sent.y], clicks };
    } else if (sent.type === 'move') {
      await send('touchMove', [{ x: sent.x, y: sent.y, id: 1 }]);
      if (finger !== null && finger.slid === null && Math.hypot(sent.x - finger.at[0], sent.y - finger.at[1]) > PRESS.slopPx) finger.slid = stage.frame;
    } else if (finger === null) {
      await send('touchEnd', []);
    } else {
      finger.up = stage.frame;
      // A tap shorter than the show-press is shown from its release: raised before the release is sent, so no frame is between.
      if (finger.slid === null) await show(pressSpan(finger));
      await send('touchEnd', []);
      if (finger.slid === null) await tapLanded(finger.clicks);
    }
  };

  /**
   * One film frame: the touches due now, 1/60 s of timers, one round of frame callbacks, CSS time, then the
   * facts. A browser finishes the tasks one of these sets going (a render React hands to a later task, a
   * promise of the camera) before it starts the next, so the page is waited quiet after a touch, and after
   * the clock where it ran a callback. Without that wait a render begun by a timer lands before the frame
   * callbacks on a free machine and after them on a busy one, and what it starts is a frame late.
   */
  let ran = 0;
  stage.step = async (touches = []) => {
    for (const sent of touches) await touch(sent);
    if (finger !== null) {
      await show(pressSpan(finger));
      if (finger.up !== null && shown === null) finger = null;
    }
    const turned = stage.compass !== null && stage.frame % COMPASS_EVERY === 0;
    if (turned) {
      const { from, to, frames, since } = stage.compass;
      const off = lerp(from, to, Math.min(1, (stage.frame - since) / frames));
      await page.evaluate((alpha) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha, beta: 1, gamma: 1, absolute: true })), alphaFor(stage.qiblaDeg, off));
    }
    if (touches.length > 0 || turned) await stage.drain();
    await page.clock.runFor(frameEnd(stage.frame + 1) - frameEnd(stage.frame));
    const before = ran;
    ran = await page.evaluate(() => window.__flow.ran);
    if (ran > before) await stage.drain();
    await page.evaluate(
      (frameMs) => {
        window.__flow.callFrame();
        window.__flow.stepAnimations(frameMs);
        // From here on a cue belongs to the next frame: its touches are sent before its timers run.
        window.__flow.frame += 1;
      },
      FRAME_MS,
    );
    const facts = await stage.drain();
    stage.frame += 1;
    return facts;
  };

  await page.goto(`${base}${path}`, { waitUntil: 'load', timeout: LOAD_TIMEOUT_MS });
  // A text caret blinks on real time, so no film could show it the same way twice.
  await page.addStyleTag({ content: '* { caret-color: transparent !important; }' });
  await stage.drain();
  return { stage, close: () => context.close() };
}

/** The element a role target names: by its role and its accessible name, exact or by pattern. Words on their way out are not in the tree. */
const located = (page, target) => page.getByRole(target.role, { name: target.matching === undefined ? target.name : new RegExp(target.matching), exact: true }).first();
const described = (target) => `${target.role} ${target.matching === undefined ? `named "${target.name}"` : `matching /${target.matching}/`}`;

/** The CSS point a target names, read from the page as it stands. */
async function pointOf(stage, target) {
  const { page, viewport } = stage;
  if (target.at !== undefined) return target.at;
  if (target.role !== undefined) {
    const box = await located(page, target).boundingBox({ timeout: FIND_TIMEOUT_MS }).catch(() => null);
    if (box === null) throw new Error(`no ${described(target)} on the page`);
    const point = [box.x + box.width / 2, box.y + box.height / 2];
    if (point[0] < 0 || point[0] >= viewport.width || point[1] < 0 || point[1] >= viewport.height) throw new Error(`the ${described(target)} is off the screen: no finger reaches it`);
    return point;
  }
  const box = await page.evaluate(() => {
    const canvas = window.__flow.stageCanvas();
    if (canvas === null) return null;
    const rect = canvas.getBoundingClientRect();
    return [rect.left, rect.top, rect.width, rect.height];
  });
  if (box === null) throw new Error('the page has no stage canvas');
  const [fx, fy] = target.stage ?? doorShare(target.door);
  // The roundels and the token are given on the reference frame; a stage of another size carries them with it.
  return [Math.min(viewport.width - 1, Math.max(0, box[0] + fx * box[2])), Math.min(viewport.height - 1, Math.max(0, box[1] + fy * box[3]))];
}

const signature = (facts) => JSON.stringify([facts.words, facts.stage?.box ?? null, facts.stage?.shown ?? null]);

/** Walks `steps`, calling `onFrame(facts, touches)` after every frame. */
export async function walk(stage, steps, onFrame) {
  let last = null;
  let quiet = 0;
  const frame = async (touches = []) => {
    const facts = await stage.step(touches);
    const still = last !== null && facts.draws === last.draws && facts.animations === 0 && signature(facts) === signature(last);
    quiet = still ? quiet + 1 : 0;
    last = facts;
    await onFrame(facts, touches);
    return facts;
  };
  for (const step of steps) {
    if (step.tap !== undefined || step.press !== undefined) {
      const from = await pointOf(stage, step.tap ?? step.press);
      for (const touches of gestureFrames(step, from)) await frame(touches);
    } else if (step.drag !== undefined) {
      const [from, to] = [await pointOf(stage, step.drag.from), await pointOf(stage, step.drag.to)];
      for (const touches of gestureFrames(step, from, to)) await frame(touches);
    } else if (step.run !== undefined) {
      for (let i = 0; i < step.run; i += 1) await frame();
    } else if (step.settle !== undefined) {
      quiet = 0;
      // A timer set before the quiet began and due soon is the page about to move again: see SETTLE_AHEAD_MS.
      const waiting = () => last !== null && last.timers.some((timer) => timer.frame < stage.frame - quiet && timer.inMs <= SETTLE_AHEAD_MS);
      for (let i = 0; quiet < QUIET_FRAMES || waiting(); i += 1) {
        if (i >= step.settle) throw new Error(`not at rest after ${step.settle} frames: something still draws, animates or moves a word`);
        await frame();
      }
    } else if (step.until !== undefined) {
      for (let i = 0; !(await located(stage.page, step.until).isVisible()); i += 1) {
        if (i >= step.max) throw new Error(`no ${described(step.until)} after ${step.max} frames`);
        await frame();
      }
    } else if (step.type !== undefined) {
      await located(stage.page, step.into).fill(step.type, { timeout: FIND_TIMEOUT_MS });
      await stage.drain();
    } else if (step.pack !== undefined) {
      const digits = step.pack === null ? null : stage.packs[step.pack].digits;
      await stage.page.evaluate((value) => {
        window.__flow.pack = value;
      }, digits);
    } else if (step.compass !== undefined) {
      stage.compass = { ...step.compass, since: stage.frame };
    }
  }
}

function ffmpeg(args, options = {}) {
  const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { maxBuffer: 2 ** 31 - 1, ...options });
  if (run.error) throw new Error(`ffmpeg could not run: ${run.error.message}`);
  if (run.status !== 0) throw new Error(`ffmpeg failed: ${String(run.stderr).trim()}`);
  return run.stdout;
}

export const frameFile = (folder, frame) => join(folder, `f${String(frame).padStart(5, '0')}.png`);
const FRAME_INPUT = 'f%05d.png';

/** The sha256 of every decoded frame of a folder of PNGs, in order. */
function hashFrames(folder) {
  const text = ffmpeg(['-i', join(folder, FRAME_INPUT), '-f', 'framehash', '-hash', 'sha256', '-'], { encoding: 'utf8' });
  return text.split('\n').filter((line) => line !== '' && !line.startsWith('#')).map((line) => line.split(',').at(-1).trim());
}

const parseHex = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

const inside = (rect, x, y) => rect !== null && x >= rect.x0 && x < rect.x1 && y >= rect.y0 && y < rect.y1;

/**
 * Reads every frame at the analysis size and measures it against the frame before it: the share of the
 * screen that changed, the share that changed inside the stage canvas, and the door as drawn (the
 * outline of its ceramic, its mean chroma, whether it meets a screen edge). `facts[i]` is the page as
 * frame i was taken.
 */
export function measurePixels(raw, size, facts, ink) {
  const [w, h] = size;
  const bytes = w * h * 3;
  const count = Math.floor(raw.length / bytes);
  const scale = w / facts[0].viewportWidth;
  const out = { change: [], door: [], drawn: [], doorDrawn: [], doorWidth: [], chroma: [], edge: [] };
  const edgeRun = Math.max(1, Math.round(w * EDGE_RUN_SHARE));
  const rectOf = (fact) => {
    if (fact.stage === null || !fact.stage.shown) return null;
    const [x, y, bw, bh] = fact.stage.box;
    const rect = { x0: Math.max(0, Math.floor(x * scale)), y0: Math.max(0, Math.floor(y * scale)), x1: Math.min(w, Math.ceil((x + bw) * scale)), y1: Math.min(h, Math.ceil((y + bh) * scale)) };
    return rect.x1 > rect.x0 && rect.y1 > rect.y0 ? rect : null;
  };
  for (let i = 0; i < count; i += 1) {
    const at = i * bytes;
    const rect = rectOf(facts[i]);
    const before = i === 0 ? null : rectOf(facts[i - 1]);
    let peak = 0;
    if (rect !== null) {
      for (let y = rect.y0; y < rect.y1; y += 1) {
        for (let x = rect.x0; x < rect.x1; x += 1) {
          const p = at + (y * w + x) * 3;
          peak = Math.max(peak, raw[p], raw[p + 1], raw[p + 2]);
        }
      }
    }
    const level = peak < CERAMIC_PEAK ? Infinity : peak * CERAMIC_SHARE;
    let [changed, changedDoor, drawn, drawnDoor, chroma] = [0, 0, 0, 0, 0];
    const columns = new Uint32Array(w);
    const ceramicAt = (x, y) => Math.max(raw[at + (y * w + x) * 3], raw[at + (y * w + x) * 3 + 1], raw[at + (y * w + x) * 3 + 2]) >= level;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = at + (y * w + x) * 3;
        const [r, g, b] = [raw[p], raw[p + 1], raw[p + 2]];
        const isDrawn = Math.max(Math.abs(r - ink[0]), Math.abs(g - ink[1]), Math.abs(b - ink[2])) > OBJECT_THRESHOLD;
        if (isDrawn) drawn += 1;
        const onStage = inside(rect, x, y);
        if (onStage && Math.max(r, g, b) >= level) {
          drawnDoor += 1;
          columns[x] += 1;
          chroma += Math.max(r, g, b) - Math.min(r, g, b);
        }
        if (i > 0) {
          const q = p - bytes;
          if (Math.max(Math.abs(r - raw[q]), Math.abs(g - raw[q + 1]), Math.abs(b - raw[q + 2])) > CHANGE_THRESHOLD) {
            changed += 1;
            if (onStage || inside(before, x, y)) changedDoor += 1;
          }
        }
      }
    }
    const area = w * h;
    out.change.push(changed / area);
    out.door.push(changedDoor / area);
    out.drawn.push(drawn / area);
    // Over a camera image the drawn pixels are the feed's as much as the door's: the door is not read there.
    const readable = rect !== null && !facts[i].feed && drawnDoor > 0;
    const stageArea = rect === null ? 0 : (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
    out.doorDrawn.push(rect === null ? 0 : drawnDoor / stageArea);
    if (!readable) {
      out.doorWidth.push(null);
      out.chroma.push(null);
      out.edge.push(false);
      continue;
    }
    const tall = (rect.y1 - rect.y0) * OUTLINE_SHARE;
    let [left, right] = [-1, -1];
    for (let x = rect.x0; x < rect.x1; x += 1) {
      if (columns[x] < tall) continue;
      if (left < 0) left = x;
      right = x;
    }
    out.doorWidth.push(left < 0 ? null : (right - left + 1) / scale);
    out.chroma.push(chroma / drawnDoor);
    // The longest run of ceramic along one line of the stage, a column or a row of it.
    const runAlong = (length, lit) => {
      let [longest, run] = [0, 0];
      for (let i = 0; i < length; i += 1) {
        run = lit(i) ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
      return longest;
    };
    const column = (x) => runAlong(rect.y1 - rect.y0, (i) => ceramicAt(x, rect.y0 + i));
    const row = (y) => runAlong(rect.x1 - rect.x0, (i) => ceramicAt(rect.x0 + i, y));
    const lines = Array.from({ length: EDGE_LINES }, (_, inset) => [column(rect.x0 + inset), column(rect.x1 - 1 - inset), row(rect.y0 + inset), row(rect.y1 - 1 - inset)]).flat();
    // The door is cut where a run of its ceramic lies on a border line of the stage: the edge goes through it there.
    out.edge.push(Math.max(...lines) >= edgeRun);
  }
  return out;
}

const framesOf = (flags) => flags.flatMap((flag, i) => (flag ? [i] : []));
const round4 = (n) => (n === null ? null : Math.round(n * 10000) / 10000);
const ms = (frames) => (frames === null ? null : Math.round(frames * FRAME_MS));

/** Body words drawn, weighted by how visible they are: the ink of a frame's words. */
const wordInk = (facts) => facts.words.filter((word) => !word.bar).reduce((sum, word) => sum + word.text.length * word.opacity, 0);

/** Every number of a film that needs no eye, from the page facts and the pixel series. */
export function measureFilm({ facts, touches, pixels, idle }) {
  const total = facts.length;
  const downs = framesOf(touches.map((list) => list.some((touch) => touch.type === 'down')));
  const ups = framesOf(touches.map((list) => list.some((touch) => touch.type === 'up')));
  const changed = pixels.change.map((share) => share > STILL_SHARE);
  const wordsMoved = facts.map((fact, i) => i > 0 && JSON.stringify(fact.words) !== JSON.stringify(facts[i - 1].words));
  const boxMoved = facts.map((fact, i) => i > 0 && JSON.stringify(fact.stage?.box ?? null) !== JSON.stringify(facts[i - 1].stage?.box ?? null));
  const drew = facts.map((fact, i) => fact.draws > (i === 0 ? fact.drawsBefore : facts[i - 1].draws));
  // The door changed when the canvas drew or its box moved, and pixels on the stage changed with it.
  const doorMoved = pixels.door.map((share, i) => share > STILL_SHARE && (drew[i] || boxMoved[i]));
  const [firstDown, lastUp] = [downs[0] ?? null, ups.at(-1) ?? null];
  const origin = lastUp ?? firstDown ?? 0;
  const firstChange = firstActive(changed, 1);
  const answered = pixels.change.map((share) => share > ANSWER_SHARE);
  // A touch is sent at the start of its frame and the picture is taken at its end: a change 0 frames later is one seen within 1/60 s.
  const answer = (from, until) => {
    const at = firstActive(answered, from);
    return at === null || at >= until ? null : { frame: at, frames: at - from, ms: ms(at - from + 1) };
  };
  const presses = downs.map((down, i) => {
    const up = ups.find((frame) => frame > down) ?? total;
    const moved = touches.slice(down + 1, up).some((list) => list.some((touch) => touch.type === 'move'));
    const at = (frame) => facts[Math.min(total - 1, Math.max(0, frame))];
    const textsAt = (frame) => JSON.stringify(at(frame).words.map((word) => word.text));
    const [before, after] = [down - 1, (downs[i + 1] ?? total) - 1];
    const landed = touches[down].find((touch) => touch.type === 'down');
    return {
      downFrame: down,
      upFrame: up === total ? null : up,
      at: [landed.x, landed.y],
      heldFrames: up - down,
      moved,
      // While the finger is down and before it lifts: does the control show it is held.
      changeWhileHeld: answer(down, up),
      changeAfterRelease: up === total ? null : answer(up, downs[i + 1] ?? total),
      screenBefore: at(before).screen,
      screenAfter: at(after).screen,
      // Whether the touch sent anything: the words on the page before it and once it is over. A slide-off must leave them (L16).
      wordsChanged: textsAt(before) !== textsAt(after),
    };
  });
  // Counted from the last release: what moved before it is the answer to an earlier touch.
  const settled = (flags) => {
    const at = lastActive(flags);
    return at === null || at < origin ? null : at;
  };
  const [doorSettle, wordsSettle] = [settled(doorMoved), settled(wordsMoved)];
  const hue = facts.some((fact) => fact.feed) ? null : halfWay(pixels.chroma, origin);
  const inks = facts.map(wordInk);
  // The resting ink is the lesser of the first frame's and the last's; a film that opens on no words (a cold start) rests on its last.
  const floor = WORDLESS_SHARE * (inks[0] > 0 ? Math.min(inks[0], inks.at(-1)) : inks.at(-1));
  // A blank frame is listed as blank: a frame with no words is one with something drawn and nothing to read.
  const wordless = framesOf(inks.map((ink, i) => floor > 0 && ink < floor && pixels.drawn[i] >= BLANK_SHARE));
  const stageShown = facts.map((fact) => fact.stage !== null && fact.stage.shown);
  const doorless = framesOf(pixels.doorDrawn.map((share, i) => inks[i] > 0 && (!stageShown[i] || share < BLANK_SHARE)));
  const sizes = [];
  facts.forEach((fact, i) => {
    const key = fact.stage === null ? 'none' : `${fact.stage.backing} css ${fact.stage.box[2]}x${fact.stage.box[3]}`;
    if (i === 0 || key !== sizes.at(-1).size) sizes.push({ frame: i, size: key });
  });
  const screens = [];
  facts.forEach((fact, i) => {
    if (i === 0 || fact.screen !== screens.at(-1).screen) screens.push({ frame: i, screen: fact.screen });
  });
  const wordLog = [];
  facts.forEach((fact, i) => {
    const texts = fact.words.filter((word) => !word.bar && word.opacity > WORD_SHOWN).map((word) => word.text);
    if (i === 0 || JSON.stringify(texts) !== JSON.stringify(wordLog.at(-1).texts)) wordLog.push({ frame: i, texts });
  });
  const pops = findPops(pixels.change).map((frame) => ({ frame, share: round4(pixels.change[frame]), where: pixels.door[frame] >= POP_DOOR_SHARE * pixels.change[frame] ? 'door' : 'screen' }));
  const busyFrom = Math.max(0, Math.min(firstChange ?? 0, firstDown ?? total) - 2);
  const busyTo = Math.min(total - 1, Math.max(lastActive(changed) ?? 0, lastUp ?? 0) + 3);
  return {
    frames: total,
    frameMs: round4(FRAME_MS),
    touch: {
      downFrames: downs,
      upFrames: ups,
      firstChangeAfterDown: firstDown === null ? null : answer(firstDown, total),
      presses,
    },
    order: {
      countedFrom: origin,
      wordsSettleFrame: wordsSettle,
      doorSettleFrame: doorSettle,
      doorColourFrame: hue,
      wordsSettleMs: wordsSettle === null ? null : ms(wordsSettle - origin),
      doorSettleMs: doorSettle === null ? null : ms(doorSettle - origin),
      doorColourMs: hue === null ? null : ms(hue - origin),
      wordsLeadDoorSettleMs: wordsSettle === null || doorSettle === null ? null : ms(doorSettle - wordsSettle),
      wordsLeadDoorColourMs: wordsSettle === null || hue === null ? null : ms(hue - wordsSettle),
    },
    pops,
    cuts: findCuts(pixels.change),
    blankFrames: framesOf(pixels.drawn.map((share) => share < BLANK_SHARE)),
    wordlessFrames: wordless,
    wordOverlapFrames: framesOf(facts.map((fact) => fact.overlaps > 0)),
    doorlessFrames: doorless,
    doorEdgeFrames: framesOf(pixels.edge),
    doorJumps: findJumps(pixels.doorWidth).map((jump) => ({ frame: jump.frame, fromPx: Math.round(jump.from), toPx: Math.round(jump.to) })),
    stageSizes: sizes,
    screens,
    words: wordLog,
    busy: { from: busyFrom, to: busyTo },
    idle,
    series: {
      change: pixels.change.map(round4),
      door: pixels.door.map(round4),
      wordsMoved: framesOf(wordsMoved),
      doorDrew: framesOf(drew),
      doorWidth: pixels.doorWidth.map((n) => (n === null ? null : Math.round(n))),
      chroma: pixels.chroma.map((n) => (n === null ? null : Math.round(n * 10) / 10)),
    },
  };
}

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Writes one contact sheet as a JPEG. `bands` are rows of tiles under an optional label; a tile is
 * `{ file, caption, mark }`, where a mark tints the caption (a touch, a pop). Drawn by the browser,
 * so the captions need no font file and the sheet is laid out in CSS px, one viewable image.
 */
export async function writeSheet(browser, { file, title, bands, sheet = SHEET }) {
  const tileWidth = sheet.tile;
  const pageWidth = sheet.columns * (tileWidth + sheet.gap) + sheet.gap + (bands.some((band) => band.label) ? SHEET_LABEL_WIDTH : 0);
  const cell = (tile) =>
    `<figure><img src="${pathToFileURL(tile.file).href}" width="${tileWidth}"><figcaption class="${tile.mark ?? ''}">${escapeHtml(tile.caption)}</figcaption></figure>`;
  const row = (band) => `<div class="band">${band.label ? `<div class="label">${escapeHtml(band.label)}</div>` : ''}<div class="tiles">${band.tiles.map(cell).join('')}</div></div>`;
  const html = `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; background: #202428; color: #e8e8e8; font: 11px/14px Arial, sans-serif; width: ${pageWidth}px; }
    h1 { font: 13px/20px Arial, sans-serif; margin: 0; padding: 2px ${sheet.gap}px; }
    .band { display: flex; align-items: stretch; margin-bottom: ${sheet.gap}px; }
    .label { width: ${SHEET_LABEL_WIDTH}px; font: bold 20px/1 Arial, sans-serif; display: flex; align-items: center; justify-content: center; }
    .tiles { display: grid; grid-template-columns: repeat(${sheet.columns}, ${tileWidth}px); gap: ${sheet.gap}px; padding-left: ${sheet.gap}px; }
    figure { margin: 0; } img { display: block; }
    figcaption { text-align: center; background: #101214; }
    figcaption.touch { background: #e8e8e8; color: #101214; font-weight: bold; }
    figcaption.flag { background: #7a2a1c; font-weight: bold; }
  </style><h1>${escapeHtml(title)}</h1>${bands.map(row).join('')}`;
  const source = `${file}.html`;
  await writeFile(source, html);
  const context = await browser.newContext({ viewport: { width: pageWidth, height: SHEET_WINDOW_HEIGHT }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(source).href, { waitUntil: 'load' });
    await page.screenshot({ path: file, type: 'jpeg', quality: SHEET_QUALITY, fullPage: true });
  } finally {
    await context.close();
    await rm(source, { force: true });
  }
}

/** The caption of a film frame on a sheet: its number, and what was measured on it. A flag tints it, a touch lights it. */
export function captionOf(frame, measures) {
  const { touch, pops, cuts, doorJumps, vibrate } = measures;
  const flags = [cuts.includes(frame) && 'cut', pops.some((pop) => pop.frame === frame) && 'pop', doorJumps.some((jump) => jump.frame === frame) && 'jump'].filter(Boolean);
  const touches = [touch.downFrames.includes(frame) && 'down', touch.upFrames.includes(frame) && 'up'].filter(Boolean);
  const cues = vibrate.some((cue) => cue.frame === frame) ? ['buzz'] : [];
  const mark = flags.length > 0 ? 'flag' : touches.length > 0 ? 'touch' : undefined;
  return { caption: [frame, ...touches, ...flags, ...cues].join(' '), mark };
}

/** The frames of the close-up of one touch and the square of the screen it shows, in CSS px. */
export function closeUpPlan(press, total, viewport) {
  const from = Math.max(0, press.downFrame - CLOSE_UP.before);
  const to = Math.min(total - 1, (press.upFrame ?? total - 1) + CLOSE_UP.after);
  const step = Math.max(1, Math.ceil((to - from + 1) / CLOSE_UP.tiles));
  const edge = (centre, limit) => Math.round(Math.min(limit - CLOSE_UP.around, Math.max(0, centre - CLOSE_UP.around / 2)));
  const frames = [];
  for (let frame = from; frame <= to; frame += step) frames.push(frame);
  return { from, to, step, frames, square: { x: edge(press.at[0], viewport.width), y: edge(press.at[1], viewport.height), size: CLOSE_UP.around } };
}

/**
 * Cuts the close-up tiles of one touch out of a film, or out of a numbered run of frames, whose pictures
 * are `scale` px to the CSS px. Returns the file of a frame of the plan.
 */
export function cutCloseUp(input, plan, scale, folder) {
  mkdirSync(folder, { recursive: true });
  const { from, to, step, square } = plan;
  const [x, y, size] = [square.x, square.y, square.size].map((css) => Math.round(css * scale));
  const chosen = `select=between(n\\,${from}\\,${to})*not(mod(n-${from}\\,${step})),crop=${size}:${size}:${x}:${y},scale=${CLOSE_UP.sourcePx}:${CLOSE_UP.sourcePx}`;
  ffmpeg(['-i', input, '-vf', chosen, '-fps_mode', 'passthrough', '-q:v', String(TILE_QUALITY), join(folder, 'c%05d.jpg')]);
  return (frame) => join(folder, `c${String((frame - from) / step + 1).padStart(5, '0')}.jpg`);
}

/** How a sheet of close-ups says what it shows. */
export const closeUpNote = `the ${CLOSE_UP.around} px around the finger, from ${CLOSE_UP.before} frames before it lands to ${CLOSE_UP.after} after it lifts`;

async function writeSheets(browser, folder, outDir, one, measures, config) {
  const tile = (frame) => ({ file: frameFile(folder, frame), ...captionOf(frame, measures) });
  const { step, pages } = densePlan(measures.busy.from, measures.busy.to, SHEET, flaggedFrames(measures));
  const head = `${one.name}: ${one.scenario.title} (${one.motion} motion)`;
  for (const [i, frames] of pages.entries()) {
    const title = `${head}. Dense ${i + 1} of ${pages.length}: ${shownAs(step)} from ${frames[0]} to ${frames.at(-1)}, ${paceOf(step)}.`;
    await writeSheet(browser, { file: join(outDir, `dense-${String(i + 1).padStart(2, '0')}.jpg`), title, bands: [{ tiles: frames.map(tile) }] });
  }
  const sparse = overviewPlan(measures.frames);
  await writeSheet(browser, { file: join(outDir, 'overview.jpg'), title: `${head}. Overview: ${sparse.length} of ${measures.frames} frames, whole film.`, bands: [{ tiles: sparse.map(tile) }] });
  if (measures.touch.presses.length > 0) {
    const cuts = join(folder, 'touch');
    const bands = measures.touch.presses.map((press, i) => {
      const plan = closeUpPlan(press, measures.frames, config.viewport);
      // The photographs are the viewport at the device pixel ratio: that many px to the CSS px.
      const file = cutCloseUp(join(folder, FRAME_INPUT), plan, config.deviceScaleFactor, join(cuts, String(i + 1)));
      return { label: String(i + 1), tiles: plan.frames.map((frame) => ({ file: file(frame), ...captionOf(frame, measures) })) };
    });
    await writeSheet(browser, { file: join(outDir, 'touch.jpg'), title: `${head}. Close-up of each touch, one band a touch: ${closeUpNote}.`, bands });
    await rm(cuts, { recursive: true, force: true });
  }
  return pages.length;
}

/** Whether the last second of a watch was still. `changed` is one flag a frame, set when the canvas drew, a word moved or an animation ran. */
const stillAtEnd = (changed) => changed.lastIndexOf(true) < changed.length - IDLE_TAIL_FRAMES;

/** Whether the watch after a film has seen enough: its 3 s, and then a still last second or the limit. */
export const watchOver = (changed) => changed.length >= IDLE_FRAMES && (stillAtEnd(changed) || changed.length >= IDLE_LIMIT_FRAMES);

/** What the watch after a film saw. */
export function idleOf(changed, draws, wordChanges, animations) {
  const last = changed.lastIndexOf(true);
  return { frames: changed.length, draws, wordChanges, animations, lastChangeFrame: last < 0 ? null : last, atRest: stillAtEnd(changed) };
}

/** Films one scenario under one motion setting and writes its folder. `real` is what the real clock gave this capture. */
async function film(browser, config, args, one, outRoot, real) {
  const outDir = join(outRoot, one.name);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const folder = args.keepFrames ? join(outDir, 'frames') : await mkdtemp(join(tmpdir(), 'tawfiq-flow-'));
  await mkdir(folder, { recursive: true });
  const facts = [];
  const touches = [];
  const realMs = [];
  const errors = [];
  let idle = null;
  let cues = { vibrate: [], sound: [] };
  try {
    const { stage, close } = await openStage(browser, config, args.base, one.motion, one.scenario.url, real.tier.nowStepMs);
    try {
      await walk(stage, setupOf(config, one.scenario), () => undefined);
      const filmedFrom = stage.frame;
      let drawsBefore = await stage.page.evaluate(() => window.__flow.draws);
      let since = Date.now();
      await walk(stage, one.scenario.film, async (fact, sent) => {
        realMs.push(Date.now() - since);
        const { data } = await stage.cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
        await writeFile(frameFile(folder, facts.length), Buffer.from(data, 'base64'));
        facts.push({ ...fact, drawsBefore, viewportWidth: config.viewport.width });
        drawsBefore = fact.draws;
        touches.push(sent);
        since = Date.now();
      });
      // After the film: does anything still draw, animate or move a word with no touch.
      const rest = { changed: [], draws: 0, wordChanges: 0, animations: 0 };
      let last = facts.at(-1);
      const watch = (fact) => {
        const [drew, worded] = [fact.draws > last.draws, JSON.stringify(fact.words) !== JSON.stringify(last.words)];
        if (drew) rest.draws += 1;
        if (worded) rest.wordChanges += 1;
        rest.animations = Math.max(rest.animations, fact.animations);
        rest.changed.push(drew || worded || fact.animations > 0);
        last = fact;
      };
      while (!watchOver(rest.changed)) await walk(stage, [{ run: 1 }], watch);
      idle = idleOf(rest.changed, rest.draws, rest.wordChanges, rest.animations);
      // A cue of the walk to the start is not the film's: only cues from the first filmed frame on are kept.
      const inFilm = (list) => list.map((cue) => ({ ...cue, frame: cue.frame - filmedFrom })).filter((cue) => cue.frame >= 0 && cue.frame < facts.length);
      const heard = await stage.page.evaluate(() => ({ vibrate: window.__flow.vibrate, sound: window.__flow.sound }));
      cues = { vibrate: inFilm(heard.vibrate), sound: inFilm(heard.sound) };
      // A machine short of GPU memory takes the context away mid-film: what was filmed after that is not the build.
      if (last.lost > 0) errors.push('the stage lost its WebGL context: this film is the machine, not the build');
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    } finally {
      errors.push(...stage.errors);
      await close();
    }
    if (facts.length === 0 || facts.at(-1).lost > 0) return { name: one.name, ok: false, errors: errors.length > 0 ? errors : ['no frame was filmed'] };
    ffmpeg(['-framerate', '60', '-i', join(folder, FRAME_INPUT), '-vf', `scale=${FILM_WIDTH}:-2,format=yuv420p`, '-c:v', 'libx264', '-crf', String(FILM_CRF), join(outDir, `${one.name}.mp4`)]);
    const size = [Math.round(config.viewport.width * ANALYSIS_SCALE), Math.round(config.viewport.height * ANALYSIS_SCALE)];
    const raw = ffmpeg(['-i', join(folder, FRAME_INPUT), '-vf', `scale=${size[0]}:${size[1]}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    const ink = parseHex(facts[0].ink ?? '#000000');
    const measures = { ...measureFilm({ facts, touches, pixels: measurePixels(raw, size, facts, ink), idle }), ...cues };
    const sheets = await writeSheets(browser, folder, outDir, one, measures, config);
    const slowFrames = realMs.flatMap((took, frame) => (took >= SLOW_FRAME_MS ? [{ frame, ms: took }] : []));
    // A film from the first frame of the page is a start-up: what the real clock made of the same load goes with it.
    const startup = one.scenario.start === null ? { startup: real.startup } : {};
    const realTime = { note: 'real time on this machine, never the same twice and no part of a comparison', slowFrames, ...startup };
    const made = { name: one.name, title: one.scenario.title, motion: one.motion, base: args.base, viewport: config.viewport, filmWidth: FILM_WIDTH, standins: STANDINS, tier: real.tier };
    const report = { ...made, ...measures, errors, realTime, frameHashes: hashFrames(folder) };
    await writeFile(join(outDir, 'measures.json'), JSON.stringify(report, null, 1));
    return { name: one.name, ok: errors.length === 0, errors, sheets, report };
  } catch (error) {
    return { name: one.name, ok: false, errors: [...errors, error instanceof Error ? error.message : String(error)] };
  } finally {
    if (!args.keepFrames) await rm(folder, { recursive: true, force: true });
  }
}

/** One line a person reads in the terminal, and one row of flow.json. */
export function headline(report) {
  const { order, touch } = report;
  return {
    name: report.name,
    frames: report.frames,
    touchToChangeMs: touch.firstChangeAfterDown?.ms ?? null,
    heldWithNoChange: touch.presses.filter((press) => press.changeWhileHeld === null).length,
    wordsSettleMs: order.wordsSettleMs,
    doorSettleMs: order.doorSettleMs,
    doorColourMs: order.doorColourMs,
    pops: report.pops.map((pop) => pop.frame),
    cuts: report.cuts,
    doorJumps: report.doorJumps.map((jump) => jump.frame),
    wordless: report.wordlessFrames.length,
    wordOverlap: report.wordOverlapFrames.length,
    doorless: report.doorlessFrames.length,
    blank: report.blankFrames.length,
    doorAtEdge: report.doorEdgeFrames.length,
    vibrate: report.vibrate.map((cue) => cue.frame),
    stageSizes: report.stageSizes.length,
    atRest: report.idle?.atRest ?? null,
  };
}

const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: CHROME_ARGS });

const middle = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

/** The value most of `values` share; the earliest of them when none leads. */
export function mostOf(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/** What REAL_LOADS loads on the real clock say of a start-up: each load's times and the middle one of each. */
export function startupOf(loads) {
  const holes = loads.map((load) => load.doorMs - load.wordsMs);
  return {
    note: `the page loaded ${loads.length} times on the real clock of this machine: ms from the start of the load to the first words and to the door drawn and shown`,
    loads: loads.map(({ wordsMs, doorMs }) => ({ wordsMs, doorMs })),
    wordsMs: middle(loads.map((load) => load.wordsMs)),
    doorMs: middle(loads.map((load) => load.doorMs)),
    wordsBeforeDoorMs: middle(holes),
  };
}

/** Loads the page on the real clock, with no film made: when its first words and its door show, and the tier it picks. */
async function realLoad(browser, config, base) {
  const context = await openContext(browser, config, 'full');
  try {
    await context.addInitScript(watchStart, { wordShown: WORD_SHOWN });
    const page = await context.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load', timeout: LOAD_TIMEOUT_MS });
    const seen = await page.waitForFunction(() => (window.__flow.start.wordsMs !== null && window.__flow.start.doorMs !== null ? window.__flow.start : null), null, { timeout: LOAD_TIMEOUT_MS });
    await page.waitForTimeout(REAL_SETTLE_MS);
    return { ...(await seen.jsonValue()), tier: await page.evaluate(() => window.__flow.read().tier) };
  } finally {
    await context.close();
  }
}

/** The tier a film of this build runs at when performance.now() moves `nowStepMs` a call: read once the stage has shown. */
async function tierOnFilm(browser, config, base, nowStepMs) {
  const { stage, close } = await openStage(browser, config, base, 'full', '/', nowStepMs);
  try {
    let facts = await stage.step();
    for (let i = 0; !(facts.stage !== null && facts.stage.shown && facts.draws > 0); i += 1) {
      if (i >= START_FRAMES) throw new Error(`no stage shown after ${START_FRAMES} frames: the build did not start`);
      facts = await stage.step();
    }
    for (let i = 0; i < TIER_FRAMES; i += 1) facts = await stage.step();
    return facts.tier;
  } finally {
    await close();
  }
}

/**
 * What the real clock gives a capture: the start-up times of REAL_LOADS loads, and the tier most of them
 * picked with the performance.now() step that brings a film to it. A film whose tier cannot be brought to
 * the real one says so in `tier.film`.
 */
async function realClock(browser, config, base) {
  const loads = [];
  for (let i = 0; i < REAL_LOADS; i += 1) loads.push(await realLoad(browser, config, base));
  const realTime = mostOf(loads.map((load) => load.tier));
  let [nowStepMs, onFilm] = [0, await tierOnFilm(browser, config, base, 0)];
  if (onFilm !== realTime) {
    const stepped = await tierOnFilm(browser, config, base, NOW_STEP_MS);
    if (stepped === realTime) [nowStepMs, onFilm] = [NOW_STEP_MS, stepped];
  }
  return { startup: startupOf(loads), tier: { realTime, film: onFilm, nowStepMs } };
}

/** Films one scenario with a limit on real time: past it the browser is closed, which fails whatever the film was waiting on. */
async function filmInTime(browser, config, args, one, outRoot, real) {
  let stalled = false;
  const watchdog = setTimeout(() => {
    stalled = true;
    browser.close().catch(() => undefined);
  }, FILM_TIMEOUT_MS);
  try {
    const result = await film(browser, config, args, one, outRoot, real);
    return stalled ? { ...result, ok: false, errors: [`the browser stopped answering: no end after ${FILM_TIMEOUT_MS} ms of real time`, ...result.errors] } : result;
  } finally {
    clearTimeout(watchdog);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
  const problems = validateConfig(config);
  if (problems.length > 0) throw new Error(`scripts/flow.config.json: ${problems.join('; ')}`);
  const films = selectFilms(config.scenarios, args.only, args.motion);
  if (args.list) {
    for (const one of films) console.log(`${one.name}: ${one.scenario.title}`);
    return;
  }
  if (args.out === null) throw new Error('A capture needs --out <directory>');
  const outRoot = resolve(args.out);
  await mkdir(outRoot, { recursive: true });
  let browser = await launch();
  const reports = new Map();
  const failures = [];
  let real = null;
  try {
    real = await realClock(browser, config, args.base);
    const { tier, startup } = real;
    console.log(`real clock: first words ${startup.wordsMs} ms, door ${startup.doorMs} ms, tier ${tier.realTime}; films at tier ${tier.film}${tier.film === tier.realTime ? '' : ' (the real one could not be reached)'}`);
    for (const one of films) {
      const started = Date.now();
      let result = await filmInTime(browser, config, args, one, outRoot, real);
      // A browser that died, stalled or lost its GPU does not get it back: it is started again and the film is tried once more.
      if (result.report === undefined) {
        await browser.close().catch(() => undefined);
        browser = await launch();
        result = await filmInTime(browser, config, args, one, outRoot, real);
      }
      if (!result.ok) failures.push(`${one.name}: ${result.errors.join(' | ')}`);
      if (result.report === undefined) {
        console.log(`${one.name}: not filmed`);
        continue;
      }
      reports.set(one.name, result.report);
      const row = headline(result.report);
      const seconds = ((Date.now() - started) / 1000).toFixed(0);
      const timing = `touch to change ${row.touchToChangeMs ?? 'none'} ms, held with no change ${row.heldWithNoChange}, words ${row.wordsSettleMs ?? 'none'} ms, door ${row.doorSettleMs ?? 'none'} ms`;
      const flags = `pops ${row.pops.length}, cuts ${row.cuts.length}, jumps ${row.doorJumps.length}, at rest ${row.atRest}`;
      console.log(`${one.name}: ${row.frames} frames, ${timing}, ${flags} (${seconds} s)`);
    }
  } finally {
    await browser.close();
  }
  // flow.json lists the whole capture: a run of --only keeps the films it did not make again, read back from their folders.
  for (const one of selectFilms(config.scenarios, [], 'both')) {
    const kept = join(outRoot, one.name, 'measures.json');
    if (!reports.has(one.name) && !films.some((made) => made.name === one.name) && existsSync(kept)) reports.set(one.name, JSON.parse(await readFile(kept, 'utf8')));
  }
  const rows = selectFilms(config.scenarios, [], 'both').flatMap((one) => {
    const report = reports.get(one.name);
    if (report === undefined) return [];
    const full = one.motion === 'reduced' ? reports.get(one.scenario.name)?.frameHashes : undefined;
    // A reduced film that matches its full one frame for frame shows nothing the full one does not.
    return [{ ...headline(report), ...(full === undefined ? {} : { sameAsFullMotion: full.length === report.frameHashes.length && full.every((hash, i) => hash === report.frameHashes[i]) }) }];
  });
  await writeFile(join(outRoot, 'flow.json'), JSON.stringify({ base: args.base, clock: config.clock, frameMs: FRAME_MS, standins: STANDINS, realClock: real, films: rows }, null, 1));
  console.log(failures.length === 0 ? `films written: ${reports.size}, clean` : `films written: ${reports.size}, ${failures.length} with errors`);
  for (const failure of failures) console.error(`FAIL ${failure}`);
  if (failures.length > 0) process.exit(1);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
