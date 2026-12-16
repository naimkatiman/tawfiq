/**
 * The flow harness, scripts/flow.mjs: the parts of it that need no browser. What a film is made of
 * (the scenario list, the frame clock, the touches of a gesture) and what is read off one (pops,
 * cuts, size jumps, the order of words and door, a control that shows nothing while held). A wrong
 * number here is a wrong verdict on a build, so each reading is pinned on a film written by hand.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FRAME_MS,
  STANDINS,
  alphaFor,
  bearing,
  captionOf,
  closeUpPlan,
  densePlan,
  doorShare,
  findCuts,
  findJumps,
  findPops,
  firstActive,
  frameEnd,
  gestureFrames,
  halfWay,
  headline,
  lastActive,
  measureFilm,
  measurePixels,
  overviewPlan,
  parseArgs,
  selectFilms,
  setupOf,
  validateConfig,
} from '../../scripts/flow.mjs';
import { CANVAS, DOOR } from '../contract/stage';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG = JSON.parse(readFileSync(resolve(ROOT, 'scripts/flow.config.json'), 'utf8'));

/** What the motion review asks to be filmed, by the scenario that films it. */
const REQUIRED = [
  'cold-start',
  'home-to-prayer-question',
  'question-to-question',
  'prayer-ask',
  'prayer-proceed',
  'food-stop',
  'food-ask',
  'food-proceed',
  'food-typed-to-ask',
  'verdict-to-source',
  'source-close',
  'source-navigate',
  'source-interrupted',
  'verdict-to-home',
  'sealed-repeat',
  'home-to-food-look',
  'food-lock-lookup',
  'home-to-qibla-find',
  'qibla-sweep',
  'door-drag-home',
  'door-flick-home',
  'door-drag-verdict',
  'press-roundel',
  'press-label',
  'press-chip',
  'press-tile',
  'press-pill',
  'press-icon',
  'press-row',
  'press-toggle',
];

describe('the scenario list', () => {
  it('can be walked as it is tracked', () => {
    expect(validateConfig(CONFIG)).toEqual([]);
  });

  it('films every scenario the motion review names, each under both motion settings', () => {
    const names = CONFIG.scenarios.map((scenario: { name: string }) => scenario.name);
    expect(names).toEqual(expect.arrayContaining(REQUIRED));
    for (const scenario of CONFIG.scenarios) expect(scenario.motions).toEqual(['full', 'reduced']);
    expect(selectFilms(CONFIG.scenarios, [], 'both')).toHaveLength(CONFIG.scenarios.length * 2);
  });

  it('opens the live app and never shot mode', () => {
    const urls = CONFIG.scenarios.flatMap((scenario: { url?: string }) => (scenario.url === undefined ? [] : [scenario.url]));
    expect(urls).toEqual(['/?review=1']);
    expect(JSON.stringify(CONFIG.scenarios)).not.toMatch(/shot=/);
  });

  it('finds every control it touches by role and name or by a door part, never by a screen position', () => {
    const steps = [...Object.values(CONFIG.starts as Record<string, { steps: object[] }>).flatMap((start) => start.steps), ...CONFIG.scenarios.flatMap((scenario: { setup: object[]; film: object[] }) => [...scenario.setup, ...scenario.film])];
    expect(JSON.stringify(steps)).not.toMatch(/"at":/);
    const taps = steps.flatMap((step: { tap?: object; press?: object }) => [step.tap, step.press].filter((target) => target !== undefined));
    expect(taps.length).toBeGreaterThan(40);
    for (const target of taps) expect(Object.keys(target as object).some((key) => key === 'role' || key === 'door')).toBe(true);
  });

  it('holds each press 300 ms and slides off, and taps 33 ms after it, on every kind of control', () => {
    const presses = CONFIG.scenarios.filter((scenario: { name: string }) => scenario.name.startsWith('press-'));
    expect(presses).toHaveLength(8);
    for (const scenario of presses) {
      const press = scenario.film.find((step: { press?: object }) => step.press !== undefined);
      const tap = scenario.film.find((step: { tap?: object }) => step.tap !== undefined);
      expect(Math.round(press.hold * FRAME_MS)).toBe(300);
      expect(Math.hypot(press.slide[0], press.slide[1])).toBeGreaterThanOrEqual(60);
      expect(Math.round(tap.hold * FRAME_MS)).toBe(33);
    }
  });

  it('says what is wrong with a list that cannot be walked', () => {
    const broken = structuredClone(CONFIG);
    broken.scenarios[1].start = 'nowhere';
    broken.scenarios[2].film.push({ tap: { role: 'button', name: 'Done' }, hold: 6, run: 3 });
    broken.scenarios[3].film.push({ pack: 'missing' });
    broken.scenarios[4].url = 'https://elsewhere.example/';
    broken.scenarios[5].film.push({ tap: { role: 'button' }, hold: 6 });
    broken.starts.home.from = 'home';
    const problems = validateConfig(broken).join('\n');
    expect(problems).toMatch(/start "nowhere" is not a start/);
    expect(problems).toMatch(/found tap and run/);
    expect(problems).toMatch(/pack "missing" is not in standins\.packs/);
    expect(problems).toMatch(/url must be a path on the build/);
    expect(problems).toMatch(/needs a role with one of name \(exact\) or matching/);
    expect(problems).toMatch(/start home: from "home" leads back to itself/);
  });

  it('walks a start from the first one it builds on, then the scenario\'s own setup', () => {
    const config = { starts: { one: { steps: [{ run: 1 }] }, two: { from: 'one', steps: [{ run: 2 }] } } };
    expect(setupOf(config, { start: 'two', setup: [{ run: 3 }] })).toEqual([{ run: 1 }, { run: 2 }, { run: 3 }]);
    expect(setupOf(config, { start: null, setup: [] })).toEqual([]);
  });

  it('names every stand-in a film has in place of a phone', () => {
    const text = STANDINS.join('\n');
    for (const word of ['camera', 'barcode', '/api/food', 'typed number', 'compass', 'location', 'clock', 'tier']) expect(text).toContain(word);
  });
});

describe('the command line', () => {
  it('reads its options and keeps the origin of the base', () => {
    expect(parseArgs(['--base', 'http://localhost:4471/x?y=1', '--out', 'films', '--only', 'cold-start, prayer-ask', '--motion', 'reduced', '--keep-frames'])).toEqual({
      base: 'http://localhost:4471',
      out: 'films',
      only: ['cold-start', 'prayer-ask'],
      motion: 'reduced',
      keepFrames: true,
      list: false,
    });
  });

  it('refuses what it does not know', () => {
    expect(() => parseArgs(['--motion', 'slow'])).toThrow(/full, reduced or both/);
    expect(() => parseArgs(['--base', 'file:///C:/dist'])).toThrow(/http/);
    expect(() => parseArgs(['--out'])).toThrow(/needs a value/);
    expect(() => parseArgs(['--shot', 'S01'])).toThrow(/Unknown option/);
  });

  it('films a scenario once per motion setting asked for, the reduced one under its own name', () => {
    const scenarios = [{ name: 'a', motions: ['full', 'reduced'] }, { name: 'b', motions: ['full'] }];
    expect(selectFilms(scenarios, [], 'both').map((film: { name: string }) => film.name)).toEqual(['a', 'a-reduced', 'b']);
    expect(selectFilms(scenarios, ['a'], 'reduced').map((film: { name: string }) => film.name)).toEqual(['a-reduced']);
    expect(() => selectFilms(scenarios, ['c'], 'both')).toThrow(/No scenario named c/);
  });
});

describe('the frame clock', () => {
  it('ends frame n at n sixtieths of a second, to the whole millisecond the page clock moves in', () => {
    expect([1, 2, 3, 4, 5, 6].map(frameEnd)).toEqual([17, 33, 50, 67, 83, 100]);
    expect(frameEnd(60)).toBe(1000);
    expect(frameEnd(3600)).toBe(60_000);
    for (let frame = 0; frame < 600; frame += 1) expect([16, 17]).toContain(frameEnd(frame + 1) - frameEnd(frame));
  });
});

describe('the touches of a gesture', () => {
  const at: [number, number] = [100, 200];

  it('taps by going down, staying, and lifting on the same point', () => {
    const frames = gestureFrames({ tap: {}, hold: 2 }, at);
    expect(frames).toEqual([[{ type: 'down', x: 100, y: 200 }], [], [{ type: 'up', x: 100, y: 200 }]]);
    expect(gestureFrames({ tap: {}, hold: 18 }, at)).toHaveLength(19);
  });

  it('slides a press off its control and lifts outside it', () => {
    const frames = gestureFrames({ press: {}, hold: 18, slide: [0, -120], slideFrames: 6 }, at);
    expect(frames).toHaveLength(18 + 6 + 1);
    expect(frames[0]).toEqual([{ type: 'down', x: 100, y: 200 }]);
    expect(frames.slice(1, 18).every((list: unknown[]) => list.length === 0)).toBe(true);
    expect(frames.slice(18, 24).map((list: { y: number }[]) => list[0]?.y)).toEqual([180, 160, 140, 120, 100, 80]);
    expect(frames.at(-1)).toEqual([{ type: 'up', x: 100, y: 80 }]);
  });

  it('drags one step a frame and lifts where it ends', () => {
    const frames = gestureFrames({ drag: { frames: 4, hold: 2 } }, at, [140, 200]);
    expect(frames.map((list: { type: string; x: number }[]) => list.map((touch) => `${touch.type} ${touch.x}`).join())).toEqual(['down 100', '', '', 'move 110', 'move 120', 'move 130', 'move 140', '', '', 'up 140']);
  });

  it('puts a finger on a door part where the stage contract seats it', () => {
    const [x = 0, y = 0] = doorShare('roundel-prayer');
    expect(x).toBeCloseTo(0.5, 5);
    expect(CANVAS.top + y * (CANVAS.bottom - CANVAS.top)).toBeCloseTo(DOOR.roundels[1].y, 5);
    expect(doorShare('roundel-food')[0] ?? 1).toBeLessThan(doorShare('roundel-qibla')[0] ?? 0);
    expect(() => doorShare('handle')).toThrow(/No door part/);
  });
});

describe('the synthetic compass', () => {
  it('turns to the qibla of the config fix', () => {
    const qibla = bearing({ latitude: 3.0661, longitude: 101.602 }, { latitude: 21.4225, longitude: 39.8262 });
    expect(qibla).toBeGreaterThan(292);
    expect(qibla).toBeLessThan(293);
    expect(bearing({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 10 })).toBeCloseTo(90, 5);
  });

  it('reports the alpha of a phone held so many degrees clockwise of it', () => {
    expect(alphaFor(292, 0)).toBe(68);
    expect(alphaFor(292, 80)).toBe(348);
    expect(alphaFor(10, -20)).toBe(10);
  });
});

describe('what is read off a change series', () => {
  it('calls one frame that jumps and falls back a pop, and a ramp no pop', () => {
    expect(findPops([0, 0, 0.3, 0.01, 0])).toEqual([2]);
    expect(findPops([0, 0.1, 0.2, 0.3, 0.2, 0.1, 0])).toEqual([]);
    expect(findPops([0, 0.25, 0.02, 0.02, 0.37, 0])).toEqual([1, 4]);
  });

  it('does not call the last creep of a slide a pop', () => {
    expect(findPops([0.08, 0.009, 0.041, 0.003, 0.001, 0.037, 0.002, 0.041, 0])).toEqual([]);
  });

  it('calls half the screen replaced between two frames a cut, not a pop', () => {
    expect(findCuts([0, 0.1, 0.62, 0])).toEqual([2]);
    expect(findPops([0, 0.1, 0.62, 0])).toEqual([]);
  });

  it('finds the door changing size in one frame and lets a glide pass', () => {
    expect(findJumps([306, 306, 282, 282, 282])).toEqual([{ frame: 2, from: 306, to: 282 }]);
    expect(findJumps([306, 300, 294, 288, 282])).toEqual([]);
    expect(findJumps([306, 290, 274, 258, 242, 242])).toEqual([]);
    expect(findJumps([null, null, 306, 306])).toEqual([]);
    expect(findJumps([262, 258, 34, null, 258, 260])).toEqual([]);
    expect(findJumps([260, 104, 102, 214, 214])).toEqual([{ frame: 1, from: 260, to: 104 }, { frame: 3, from: 102, to: 214 }]);
  });

  it('times the door taking its colour at half the way, and says nothing when the colour holds', () => {
    expect(halfWay([8.8, 8.8, 8.6, 9.8, 11.1, 12.3, 12.6, 12.5], 1)).toBe(4);
    expect(halfWay([8.8, 8.9, 8.8, 8.7, 8.8], 0)).toBeNull();
    expect(halfWay([null, null], 0)).toBeNull();
  });

  it('finds the first and the last frame something moved', () => {
    expect(lastActive([false, true, true, false])).toBe(2);
    expect(lastActive([false, false])).toBeNull();
    expect(firstActive([false, true, false, true], 2)).toBe(3);
    expect(firstActive([true, false], 1)).toBeNull();
  });
});

describe('the pixels of a film', () => {
  /** A 4 x 4 film on black Ink. Every frame is a list of lit pixels as [x, y]. */
  const filmOf = (frames: [number, number][][]): Buffer => {
    const raw = Buffer.alloc(frames.length * 4 * 4 * 3);
    frames.forEach((lit, i) => lit.forEach(([x, y]) => raw.fill(255, i * 48 + (y * 4 + x) * 3, i * 48 + (y * 4 + x) * 3 + 3)));
    return raw;
  };
  const fact = (box: number[] | null) => ({ viewportWidth: 4, feed: false, stage: box === null ? null : { box, shown: true } });

  it('measures how much of the screen changed, how much of it on the stage, and a blank frame', () => {
    const raw = filmOf([[], [[1, 1], [2, 1], [1, 2], [2, 2]], [[1, 1], [2, 1], [1, 2], [2, 2], [0, 3]]]);
    const pixels = measurePixels(raw, [4, 4], [fact(null), fact([1, 1, 2, 2]), fact([1, 1, 2, 2])], [0, 0, 0]);
    expect(pixels.change).toEqual([0, 0.25, 0.0625]);
    expect(pixels.door).toEqual([0, 0.25, 0]);
    expect(pixels.drawn).toEqual([0, 0.25, 0.3125]);
    expect(pixels.doorDrawn).toEqual([0, 1, 1]);
    expect(pixels.doorWidth).toEqual([null, 2, 2]);
    expect(pixels.edge).toEqual([false, false, false]);
  });

  it('keeps the outline of a door dimmed whole, and reads no door in a stage gone dark', () => {
    const lit = (level: number): Buffer => {
      const raw = Buffer.alloc(48);
      for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2]] as const) raw.fill(level, (y * 4 + x) * 3, (y * 4 + x) * 3 + 3);
      return raw;
    };
    const film = Buffer.concat([lit(255), lit(120), lit(40)]);
    const pixels = measurePixels(film, [4, 4], [fact([0, 0, 4, 4]), fact([0, 0, 4, 4]), fact([0, 0, 4, 4])], [0, 0, 0]);
    expect(pixels.doorWidth).toEqual([2, 2, null]);
    expect(pixels.doorDrawn).toEqual([0.25, 0.25, 0]);
  });

  it('sees the door meet the edge of the screen', () => {
    const raw = filmOf([[[0, 1], [1, 1], [0, 2], [1, 2]]]);
    expect(measurePixels(raw, [4, 4], [fact([-1, 1, 3, 2])], [0, 0, 0]).edge).toEqual([true]);
  });
});

describe('the measures of a film', () => {
  const word = (text: string, opacity = 1, bar = false) => ({ text, bar, opacity, box: [0, 0, 100, 20] });
  const stage = { backing: '585x786', box: [0, 180, 390, 524], shown: true };
  const still = { words: [word('Melayu', 1, true), word('Still praying'), word('After salam')], stage, draws: 10, drawsBefore: 10, screen: 'S12', feed: false };
  const verdict = [word('Melayu', 1, true), word('Ask in person.')];

  /**
   * A tap on an answer tile, written by hand: down at 2, up at 5, nothing moves while held. On release the
   * old words go (frame 6 has none), the verdict's words are whole at 8, the door draws until 12 and takes
   * its colour at 10. One buzz on the release.
   */
  const facts = [
    still,
    still,
    still,
    still,
    still,
    { ...still, words: [word('Melayu', 1, true), word('Still praying', 0.4)], draws: 11, screen: 'S20' },
    { ...still, words: [word('Melayu', 1, true)], draws: 12, screen: 'S20' },
    { ...still, words: [word('Melayu', 1, true), word('Ask in person.', 0.5)], draws: 13, screen: 'S20' },
    { ...still, words: verdict, draws: 14, screen: 'S20' },
    { ...still, words: verdict, draws: 15, screen: 'S20' },
    { ...still, words: verdict, draws: 16, screen: 'S20' },
    { ...still, words: verdict, draws: 17, screen: 'S20' },
    { ...still, words: verdict, draws: 18, screen: 'S20' },
    { ...still, words: verdict, draws: 18, screen: 'S20' },
    { ...still, words: verdict, draws: 18, screen: 'S20' },
  ];
  const touches = facts.map((_, i) => (i === 2 ? [{ type: 'down', x: 97, y: 760 }] : i === 5 ? [{ type: 'up', x: 97, y: 760 }] : []));
  const change = [0, 0, 0, 0, 0, 0.36, 0.15, 0.1, 0.09, 0.02, 0.02, 0.01, 0.01, 0, 0];
  const pixels = {
    change,
    door: [0, 0, 0, 0, 0, 0.25, 0.04, 0.03, 0.02, 0.02, 0.02, 0.01, 0.01, 0, 0],
    drawn: change.map(() => 0.4),
    doorDrawn: change.map(() => 0.5),
    doorWidth: [282, 282, 282, 282, 282, 306, 306, 306, 306, 306, 306, 306, 306, 306, 306],
    chroma: [8.8, 8.8, 8.8, 8.8, 8.8, 8.8, 8.7, 8.6, 8.6, 9.8, 11.1, 12.5, 12.6, 12.6, 12.6],
    edge: change.map(() => false),
  };
  const idle = { frames: 180, draws: 0, wordChanges: 0, animations: 0, atRest: true };
  const measures = measureFilm({ facts, touches, pixels, idle });

  it('times the answer to a touch, and says when a held control showed nothing', () => {
    expect(measures.touch.downFrames).toEqual([2]);
    expect(measures.touch.upFrames).toEqual([5]);
    expect(measures.touch.firstChangeAfterDown).toEqual({ frame: 5, frames: 3, ms: 67 });
    expect(measures.touch.presses).toEqual([
      { downFrame: 2, upFrame: 5, at: [97, 760], heldFrames: 3, moved: false, changeWhileHeld: null, changeAfterRelease: { frame: 5, frames: 0, ms: 17 }, screenBefore: 'S12', screenAfter: 'S20', wordsChanged: true },
    ]);
    expect(headline({ ...measures, name: 'tap', vibrate: [] }).heldWithNoChange).toBe(1);
  });

  it('sees that a press slid off its control sent nothing', () => {
    const slid = facts.map(() => still);
    const moves = facts.map((_, i) => (i === 2 ? [{ type: 'down', x: 97, y: 760 }] : i === 4 ? [{ type: 'move', x: 97, y: 600 }] : i === 5 ? [{ type: 'up', x: 97, y: 600 }] : []));
    const [press] = measureFilm({ facts: slid, touches: moves, pixels: { ...pixels, change: change.map(() => 0), door: change.map(() => 0) }, idle }).touch.presses;
    expect(press).toMatchObject({ moved: true, changeWhileHeld: null, changeAfterRelease: null, screenAfter: 'S12', wordsChanged: false });
  });

  it('counts the order from the last release, and gives none when nothing moved after it', () => {
    const again = facts.map((_, i) => (i === 2 ? [{ type: 'down', x: 97, y: 760 }] : i === 5 ? [{ type: 'up', x: 97, y: 760 }] : i === 13 ? [{ type: 'down', x: 9, y: 9 }] : i === 14 ? [{ type: 'up', x: 9, y: 9 }] : []));
    const { order, touch } = measureFilm({ facts, touches: again, pixels, idle });
    expect(order).toMatchObject({ countedFrom: 14, wordsSettleFrame: null, doorSettleFrame: null, wordsSettleMs: null, doorSettleMs: null, wordsLeadDoorSettleMs: null });
    expect(touch.presses[1]).toMatchObject({ downFrame: 13, upFrame: 14, changeWhileHeld: null, changeAfterRelease: null, wordsChanged: false });
  });

  it('counts a change inside the hold as the control answering', () => {
    const held = measureFilm({ facts, touches, pixels: { ...pixels, change: change.map((share, i) => (i === 3 ? 0.004 : share)) }, idle });
    expect(held.touch.presses[0].changeWhileHeld).toEqual({ frame: 3, frames: 1, ms: 33 });
    expect(held.touch.firstChangeAfterDown?.ms).toBe(33);
  });

  it('puts the order of words and door into numbers, counted from the release', () => {
    expect(measures.order).toEqual({
      countedFrom: 5,
      wordsSettleFrame: 8,
      doorSettleFrame: 12,
      doorColourFrame: 10,
      wordsSettleMs: 50,
      doorSettleMs: 117,
      doorColourMs: 83,
      wordsLeadDoorSettleMs: 67,
      wordsLeadDoorColourMs: 33,
    });
  });

  it('names the frames with no words, the size jump, the pop and the screens', () => {
    expect(measures.wordlessFrames).toEqual([6]);
    expect(measures.wordOverlapFrames).toEqual([]);
    const piled = facts.map((one, i) => (i === 7 || i === 8 ? { ...one, overlaps: 2 } : one));
    expect(measureFilm({ facts: piled, touches, pixels, idle }).wordOverlapFrames).toEqual([7, 8]);
    expect(measures.doorJumps).toEqual([{ frame: 5, fromPx: 282, toPx: 306 }]);
    expect(measures.pops).toEqual([]);
    expect(measures.cuts).toEqual([]);
    expect(measures.screens).toEqual([{ frame: 0, screen: 'S12' }, { frame: 5, screen: 'S20' }]);
    expect(measures.busy).toEqual({ from: 0, to: 14 });
    expect(measures.idle).toEqual(idle);
  });

  it('writes what was measured under the frame it was measured on', () => {
    const report = { ...measures, vibrate: [{ frame: 5, pattern: [12, 60, 24] }] };
    expect(captionOf(2, report)).toEqual({ caption: '2 down', mark: 'touch' });
    expect(captionOf(5, report)).toEqual({ caption: '5 up jump buzz', mark: 'flag' });
    expect(captionOf(9, report)).toEqual({ caption: '9', mark: undefined });
  });
});

describe('the contact sheets', () => {
  it('gives every frame of a short busy window a tile, 36 to a page', () => {
    const plan = densePlan(4, 58);
    expect(plan.step).toBe(1);
    expect(plan.pages.map((page: number[]) => page.length)).toEqual([36, 19]);
    expect(plan.pages[0]?.[0]).toBe(4);
    expect(plan.pages[1]?.at(-1)).toBe(58);
  });

  it('thins a long window evenly, so a scenario is never more than 8 sheets', () => {
    const plan = densePlan(0, 599);
    expect(plan.step).toBe(3);
    expect(plan.pages.length).toBeLessThanOrEqual(8);
    expect(plan.pages.flat().every((frame: number) => frame % 3 === 0)).toBe(true);
  });

  it('closes in on a touch: the square around the finger, from just before it lands to just after it lifts', () => {
    const viewport = { width: 390, height: 844 };
    const tap = closeUpPlan({ downFrame: 6, upFrame: 8, at: [195, 638] }, 60, viewport);
    expect(tap).toEqual({ from: 4, to: 17, step: 1, frames: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17], square: { x: 120, y: 563, size: 150 } });
    const hold = closeUpPlan({ downFrame: 6, upFrame: 30, at: [20, 830] }, 60, viewport);
    expect(hold.step).toBe(2);
    expect(hold.frames.length).toBeLessThanOrEqual(24);
    expect(hold.frames).toContain(6);
    expect(hold.square).toEqual({ x: 0, y: 694, size: 150 });
    expect(closeUpPlan({ downFrame: 1, upFrame: null, at: [195, 400] }, 10, viewport)).toMatchObject({ from: 0, to: 9 });
  });

  it('spreads the overview over the whole film, first and last frame in it', () => {
    const frames = overviewPlan(241);
    expect(frames).toHaveLength(24);
    expect(frames[0]).toBe(0);
    expect(frames.at(-1)).toBe(240);
    expect(overviewPlan(5)).toEqual([0, 1, 2, 3, 4]);
  });
});
