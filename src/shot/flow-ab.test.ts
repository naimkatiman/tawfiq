/**
 * The blind pairing of two flow captures, scripts/flow-ab.mjs: which build is X is settled by the seed
 * and the scenario's name and by nothing else, and the paired table calls two numbers the same only
 * when they are. A capture paired with itself must tie on every line.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { aIsX, cell, inSheets, pairRows, pairWindow, parseArgs, placesOf, sameFrames, tableOf, tilesOf, turnRows } from '../../scripts/flow-ab.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const NAMES: string[] = JSON.parse(readFileSync(resolve(ROOT, 'scripts/flow.config.json'), 'utf8')).scenarios.map((scenario: { name: string }) => scenario.name);

/** The measures of one film, as scripts/flow.mjs writes them, written by hand. */
const report = () => ({
  name: 'prayer-ask',
  title: 'Prayer question, answer Still praying, the ask verdict',
  frames: 91,
  touch: {
    firstChangeAfterDown: { frame: 12, frames: 6, ms: 117 },
    presses: [{ changeWhileHeld: null, changeAfterRelease: { frame: 12, frames: 0, ms: 17 }, screenBefore: 'S12', screenAfter: 'S20', wordsChanged: true }],
  },
  order: { wordsSettleMs: 183, doorSettleMs: 717, doorColourMs: 433, wordsLeadDoorSettleMs: 533, wordsLeadDoorColourMs: 250 },
  pops: [] as { frame: number }[],
  cuts: [] as number[],
  doorJumps: [{ frame: 12, fromPx: 282, toPx: 306 }],
  wordlessFrames: [16],
  wordOverlapFrames: [] as number[],
  doorlessFrames: [] as number[],
  blankFrames: [] as number[],
  doorEdgeFrames: [] as number[],
  stageSizes: [{ frame: 0, size: '585x723 css 390x482.1' }, { frame: 12, size: '585x786 css 390x524' }],
  screens: [{ frame: 0, screen: 'S12' }, { frame: 12, screen: 'S20' }],
  vibrate: [{ frame: 12, pattern: [12, 60, 24] }],
  sound: [] as { frame: number }[],
  idle: { draws: 0, atRest: true },
  errors: [] as string[],
  busy: { from: 4, to: 58 },
  tier: { realTime: 'mid', film: 'mid', nowStepMs: 0 },
});

describe('the command line', () => {
  it('needs both captures and a place to write', () => {
    expect(parseArgs(['--a', 'base', '--b', 'cand', '--out', 'ab', '--seed', 'round-3', '--only', 'prayer-ask'])).toEqual({ a: 'base', b: 'cand', out: 'ab', seed: 'round-3', only: ['prayer-ask'] });
    expect(parseArgs(['--a', 'base', '--b', 'cand', '--out', 'ab']).seed).toBe('flow');
    expect(() => parseArgs(['--a', 'base', '--out', 'ab'])).toThrow(/--b/);
    expect(() => parseArgs(['--a', 'base', '--b', 'cand'])).toThrow(/--out/);
    expect(() => parseArgs(['--key', 'x'])).toThrow(/Unknown option/);
  });
});

describe('which capture is X', () => {
  it('is the same for the same seed and scenario, every time', () => {
    for (const name of NAMES) expect(aIsX('flow', name)).toBe(aIsX('flow', name));
    expect(NAMES.map((name) => aIsX('round-3', name))).toEqual(NAMES.map((name) => aIsX('round-3', name)));
  });

  it('puts each capture on top for some scenarios, so the top row tells a critic nothing', () => {
    const sides = NAMES.map((name) => aIsX('flow', name));
    expect(sides.filter(Boolean).length).toBeGreaterThanOrEqual(8);
    expect(sides.filter((side) => !side).length).toBeGreaterThanOrEqual(8);
  });

  it('changes with the seed, and a full film and its reduced one are decided apart', () => {
    expect(NAMES.map((name) => aIsX('flow', name))).not.toEqual(NAMES.map((name) => aIsX('another', name)));
    expect(NAMES.some((name) => aIsX('flow', name) !== aIsX('flow', `${name}-reduced`))).toBe(true);
  });
});

describe('the paired table', () => {
  it('ties on every measure when a capture is paired with itself', () => {
    const rows = pairRows(report(), report());
    expect(rows.length).toBeGreaterThanOrEqual(20);
    expect(rows.filter((row: { tie: boolean }) => !row.tie)).toEqual([]);
  });

  it('marks the one measure that moved and no other', () => {
    const later = report();
    later.order.doorColourMs = 150;
    const moved = pairRows(report(), later).filter((row: { tie: boolean }) => !row.tie);
    expect(moved).toEqual([{ measure: 'door takes its colour, ms', a: 433, b: 150, tie: false }]);
  });

  it('sees a held control start to answer, a pop appear and a buzz change', () => {
    const other = report();
    other.touch.presses[0] = { ...other.touch.presses[0]!, changeWhileHeld: { frame: 7, frames: 1, ms: 33 } as never };
    other.pops = [{ frame: 20 }];
    other.vibrate = [{ frame: 30, pattern: [12, 60, 24] }];
    const moved = pairRows(report(), other).filter((row: { tie: boolean }) => !row.tie).map((row: { measure: string }) => row.measure);
    expect(moved).toEqual(['change while held, ms per touch', 'pop frames', 'vibration']);
  });

  it('counts the frames that are the same picture at the same number', () => {
    expect(sameFrames(['a', 'b', 'c'], ['a', 'b', 'c'])).toEqual({ same: 3, of: 3 });
    expect(sameFrames(['a', 'b', 'c'], ['a', 'x', 'c', 'd'])).toEqual({ same: 2, of: 4 });
  });

  it('writes a value as a reader expects it', () => {
    expect([cell(null), cell([]), cell([16, 17]), cell(true), cell(false), cell(183)]).toEqual(['none', 'none', '16, 17', 'yes', 'no', '183']);
  });

  it('sees a canvas that draws after the film, a page not at rest and another tier', () => {
    const other = report();
    other.idle = { draws: 3, atRest: false };
    other.tier = { realTime: 'high', film: 'high', nowStepMs: 0.001 };
    const moved = pairRows(report(), other).filter((row: { tie: boolean }) => !row.tie);
    expect(moved).toEqual([
      { measure: 'frames drawn after the film', a: 0, b: 3, tie: false },
      { measure: 'at rest after the film', a: true, b: false, tie: false },
      { measure: 'tier the film ran at', a: 'mid', b: 'high', tie: false },
    ]);
  });

  /** One pair as the pairing keeps it: capture A measured 91 frames, capture B 80. */
  const pairOf = (first: boolean) => ({ name: 'prayer-ask', title: 'Prayer question', first, identical: { same: 12, of: 91 }, rows: pairRows(report(), { ...report(), frames: 80 }), startup: [null, null] });

  it('puts under X the capture the key says is X, and capture A on the left of the keyed table', () => {
    const framesRow = (pairs: { rows: { measure: string; left: unknown; right: unknown }[] }[]) => pairs[0]?.rows.find((row) => row.measure === 'frames');
    expect(framesRow(turnRows([pairOf(true)], true))).toMatchObject({ left: 91, right: 80 });
    expect(framesRow(turnRows([pairOf(false)], true))).toMatchObject({ left: 80, right: 91 });
    expect(framesRow(turnRows([pairOf(false)], false))).toMatchObject({ left: 91, right: 80 });
  });

  it('turns the start-up times with the rows, prints them, and does not count them', () => {
    const startup = (wordsMs: number) => ({ wordsMs, doorMs: wordsMs + 900, wordsBeforeDoorMs: 900 });
    const pair = { ...pairOf(false), startup: [startup(500), startup(120)] };
    const blind = tableOf(turnRows([pair], true), ['X', 'Y']);
    expect(blind).toContain('X: first words at 120 ms, door at 1020 ms, words before door 900 ms. Y: first words at 500 ms');
    expect(blind).toContain('| prayer-ask | 1 of ');
    expect(tableOf(turnRows([pairOf(true)], true), ['X', 'Y'])).not.toContain('real clock');
  });

  it('writes inside the folder a critic is handed only what is blind', () => {
    const places = placesOf(resolve(ROOT, 'out/ab'));
    expect(inSheets(places, places.blind)).toBe(true);
    for (const named of [places.key, places.table, places.numbers]) expect(inSheets(places, named)).toBe(false);
    expect(inSheets(places, resolve(places.sheets, 'prayer-ask-01.jpg'))).toBe(true);
  });

  it('finds the tile of a frame in a film, and gives a film that has ended its last one', () => {
    const { first, last, at } = tilesOf([4, 6, 8, 12, 13, 14, 16], 14);
    expect([first, last]).toEqual([4, 13]);
    // Every frame from 4 to 13 is cut, so a frame's tile is its distance from the first.
    expect([4, 8, 13, 14, 16].map(at)).toEqual([0, 4, 9, 9, 9]);
  });

  it('prints both columns under the names it is given and says same or differs, never better', () => {
    const rows = pairRows(report(), { ...report(), frames: 80 }).map((row: { a: unknown; b: unknown }) => ({ ...row, left: row.a, right: row.b }));
    const text = tableOf([{ name: 'prayer-ask', title: 'Prayer question', identical: { same: 12, of: 91 }, rows, startup: [null, null] }], ['X', 'Y']);
    expect(text).toContain('| measure | X | Y | |');
    expect(text).toContain('| frames | 91 | 80 | differs |');
    expect(text).toContain('| words stop changing, ms | 183 | 183 | same |');
    expect(text).toContain('| prayer-ask | 1 of ');
    expect(text).toContain('12 of 91 frames');
    expect(text).not.toMatch(/better|worse|wins/);
    expect(text).not.toContain(String.fromCharCode(0x2014));
  });

  it('shows on a pair sheet every busy frame of either film', () => {
    expect(pairWindow({ busy: { from: 4, to: 58 } }, { busy: { from: 2, to: 40 } })).toEqual({ from: 2, to: 58 });
  });
});
