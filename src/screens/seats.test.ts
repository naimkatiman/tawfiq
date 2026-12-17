/**
 * What a swap writes on the page (src/screens/parts/useSeats.ts), on stand-ins for the layers and
 * their pieces: the suite has no DOM. The stylesheet that draws what is written is read in
 * src/screens/styles.test.ts, and the films of the motion review show the two together.
 */
import { describe, expect, it } from 'vitest';
import { MOTION } from './motion';
import { arrivalOpacity, freezeBeforeUnmark, freezeSlabTransform, reducedMotion, unmark, writeSeating, type Markable } from './parts/useSeats';
import { LAP_MS, type Seating } from './swap';

interface Written extends Markable {
  readonly attributes: Map<string, string>;
  readonly properties: Map<string, string>;
}

function blank(attributes: Readonly<Record<string, string>> = {}, properties: Readonly<Record<string, string>> = {}): Written {
  const held = new Map(Object.entries(attributes));
  const styled = new Map(Object.entries(properties));
  return {
    attributes: held,
    properties: styled,
    setAttribute: (name, value) => void held.set(name, value),
    removeAttribute: (name) => void held.delete(name),
    toggleAttribute(name, force) {
      const on = force ?? !held.has(name);
      if (on) held.set(name, '');
      else held.delete(name);
      return on;
    },
    style: {
      setProperty: (name, value) => void styled.set(name, value),
      removeProperty(name) {
        const was = styled.get(name) ?? '';
        styled.delete(name);
        return was;
      },
    },
  };
}

const layer = (pieces: number) => ({ layer: blank(), pieces: Array.from({ length: pieces }, () => blank()) });

const HOLD = MOTION.pressHoldMs;
const WAIT = MOTION.textOutMs - LAP_MS;

/** A question answered by its second tile, and the next one asked. */
const ANSWERED: Seating = {
  mode: 'plain',
  over: true,
  going: [
    { part: 'gone', waitMs: 0 },
    { part: 'off', waitMs: 0 },
    { part: 'off', waitMs: HOLD },
  ],
  coming: [
    { part: 'stay', waitMs: 0 },
    { part: 'stand', waitMs: WAIT },
    { part: 'stand', waitMs: HOLD + WAIT },
  ],
  arrivalWaitMs: 0,
};

describe('what a seated swap writes', () => {
  it('marks both layers with the kind of swap, and the leaving one as drawn on top where a surface holds', () => {
    const going = layer(3);
    const coming = layer(3);
    writeSeating(ANSWERED, going, coming);
    expect(going.layer.attributes.get('data-seated')).toBe('plain');
    expect(coming.layer.attributes.get('data-seated')).toBe('plain');
    expect(going.layer.attributes.has('data-over')).toBe(true);
    writeSeating({ ...ANSWERED, mode: 'quiet', over: false }, going, coming);
    expect(going.layer.attributes.get('data-seated')).toBe('quiet');
    expect(going.layer.attributes.has('data-over')).toBe(false);
  });

  it('gives every piece its part and its wait', () => {
    const going = layer(3);
    const coming = layer(3);
    writeSeating(ANSWERED, going, coming);
    expect(going.pieces.map((piece) => piece.attributes.get('data-swap'))).toEqual(['gone', 'off', 'off']);
    expect(going.pieces.map((piece) => piece.properties.get('--wait'))).toEqual([undefined, undefined, `${HOLD}ms`]);
    expect(coming.pieces.map((piece) => piece.attributes.get('data-swap'))).toEqual(['stay', 'stand', 'stand']);
    expect(coming.pieces.map((piece) => piece.properties.get('--wait'))).toEqual([undefined, `${WAIT}ms`, `${HOLD + WAIT}ms`]);
  });

  it('takes a wait off a piece that has none now, though it had one arriving', () => {
    const going = { layer: blank(), pieces: [blank({ 'data-swap': 'in' }, { '--wait': '64ms' })] };
    writeSeating({ ...ANSWERED, going: [{ part: 'out', waitMs: 0 }] }, going, layer(0));
    expect(going.pieces[0]?.attributes.get('data-swap')).toBe('out');
    expect(going.pieces[0]?.properties.has('--wait')).toBe(false);
  });

  it('seats nothing of a verdict that keeps its own arrival, and tells its layer how long to wait', () => {
    const going = layer(2);
    const coming = layer(4);
    const wait = HOLD + WAIT;
    writeSeating({ mode: 'plain', over: false, going: [{ part: 'out', waitMs: 0 }, { part: 'out', waitMs: HOLD }], coming: null, arrivalWaitMs: wait }, going, coming);
    expect(going.layer.attributes.get('data-seated')).toBe('plain');
    expect(going.pieces.map((piece) => piece.attributes.get('data-swap'))).toEqual(['out', 'out']);
    expect(coming.layer.attributes.has('data-seated')).toBe(false);
    expect(coming.layer.properties.get('--after')).toBe(`${wait}ms`);
    for (const piece of coming.pieces) expect(piece.attributes.size).toBe(0);
  });
});

describe('what a swap takes off first', () => {
  it('is every part of the swap before: a word that came onto a held surface would stand at full while its screen leaves', () => {
    // A button whose bare text was brought in by its colour, and a tile's picture that came on as words after a wait.
    const button = blank({ class: 'tq-button', 'data-swap': 'stand', 'data-ink': '' }, { '--wait': '64ms' });
    const picture = blank({ class: 'tq-well', 'data-swap': 'words' }, { '--wait': '144ms', '--glyph': '56' });
    unmark(button);
    unmark(picture);
    expect([...button.attributes.keys()]).toEqual(['class']);
    expect(button.properties.size).toBe(0);
    expect([...picture.attributes.keys()]).toEqual(['class']);
    // What the piece was drawn with is not the swap's to take.
    expect([...picture.properties.keys()]).toEqual(['--glyph']);
  });

  it('freezes the opacity of pieces still arriving before unmarking them, so an interrupted swap never flashes un-arrived pieces', () => {
    const waiting = blank({ 'data-swap': 'in' }, { '--wait': '120ms' });
    const midRise = blank({ 'data-swap': 'in' }, { '--wait': '64ms' });
    const settled = blank({ 'data-swap': 'in' });
    // Simulates live computed opacity before unmark strips data-swap: waiting is at 0, midRise at 0.45, settled at 1.
    const liveOpacity = new Map<Markable, string>([
      [waiting, '0'],
      [midRise, '0.45'],
      [settled, '1'],
    ]);
    const readOpacity = (piece: Markable): string => {
      // Once data-swap is stripped without an inline opacity, CSS snaps back to 1.
      const inline = (piece as Written).properties.get('opacity');
      if (inline !== undefined) return inline;
      return (piece as Written).attributes.has('data-swap') ? (liveOpacity.get(piece) ?? '1') : '1';
    };
    freezeBeforeUnmark([waiting, midRise, settled], [waiting, midRise, settled], readOpacity);
    expect(waiting.attributes.has('data-swap')).toBe(false);
    expect(waiting.properties.get('opacity')).toBe('0');
    expect(midRise.properties.get('opacity')).toBe('0.45');
    expect(settled.properties.has('opacity')).toBe(false);
  });

  it('tracks arrival progress from start, wait and duration so a piece interrupted before its wait ends reads as 0', () => {
    const plain = { startedAt: 100, waitMs: 144, durationMs: 120, linear: false };
    expect(arrivalOpacity(plain, 100)).toBe(0);
    expect(arrivalOpacity(plain, 233)).toBe(0);
    expect(arrivalOpacity(plain, 244)).toBe(0);
    expect(arrivalOpacity(plain, 304)).toBeGreaterThan(0.5);
    expect(arrivalOpacity(plain, 304)).toBeLessThan(1);
    expect(arrivalOpacity(plain, 364)).toBe(1);
    const quiet = { startedAt: 100, waitMs: 60, durationMs: 90, linear: true };
    expect(arrivalOpacity(quiet, 160)).toBe(0);
    expect(arrivalOpacity(quiet, 205)).toBeCloseTo(0.5, 5);
    expect(arrivalOpacity(quiet, 250)).toBe(1);
  });

  it('freezes an in-flight slab transform before unmarking so closing a half-risen source sheet descends from where it stands', () => {
    const slab = blank({ class: 'tq-slab', 'data-source': '', 'data-swap': 'in' });
    const midRise = 'matrix(1, 0, 0, 1, 0, 180)';
    freezeSlabTransform([slab], (piece) => (piece === slab ? midRise : 'none'));
    freezeBeforeUnmark([slab], [slab], () => '1', 0);
    expect(slab.properties.get('transform')).toBe(midRise);
    expect(slab.attributes.has('data-swap')).toBe(false);
  });
});

describe('reduced motion', () => {
  it('is not asked for where there is no page to ask', () => {
    expect(reducedMotion()).toBe(false);
  });
});
