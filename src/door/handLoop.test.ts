/**
 * The hand's loop on a canvas: which pointers take hold of the door, when a frame is asked for, and how the door is
 * given up. The canvas here is an event target with a box; the pointers are the events a browser sends.
 */
import { describe, expect, it } from 'vitest';
import type { Touched } from './hand';
import { startHandLoop, type HandCanvas, type HandLoop } from './handLoop';
import { HAND } from './motion';

const BOX = { left: 0, top: 180, width: 390, height: 524 };
const FRAME_MS = 1000 / 60;

interface PointerFacts {
  readonly pointerId?: number;
  readonly isPrimary?: boolean;
  readonly button?: number;
  readonly clientX: number;
  readonly clientY?: number;
}

/** A stage with a canvas, and a count of what the loop asked of them. */
function stage(setup: { readonly free?: () => boolean; readonly under?: Touched; readonly box?: typeof BOX } = {}) {
  const asked = { frames: 0, under: [] as (readonly [number, number])[], captured: [] as number[] };
  const target = new EventTarget();
  const canvas = Object.assign(target, {
    getBoundingClientRect: () => setup.box ?? BOX,
    setPointerCapture: (pointerId: number) => {
      asked.captured.push(pointerId);
    },
  }) as unknown as HandCanvas;
  const loop = startHandLoop({
    free: setup.free ?? (() => true),
    under: (x, y) => {
      asked.under.push([x, y]);
      return setup.under ?? { kind: 'door' };
    },
    invalidate: () => {
      asked.frames += 1;
    },
  });
  const stop = loop.listen(canvas);
  const send = (type: string, facts: PointerFacts): void => {
    target.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, isPrimary: true, button: 0, clientY: 400, ...facts }));
  };
  return { loop, asked, send, stop };
}

/** Draws frames at 60 Hz until the hand asks for no more. Returns the turn drawn on each. */
function run(loop: HandLoop, fromMs: number, most = 600): readonly number[] {
  const yaws: number[] = [];
  for (let frame = 0; frame < most; frame += 1) {
    const drawn = loop.frame(fromMs + frame * FRAME_MS);
    yaws.push(drawn.offsets?.yawRad ?? 0);
    if (!drawn.again) return yaws;
  }
  throw new Error('The hand never came to rest');
}

describe('the hand on a canvas', () => {
  it('draws nothing and asks for nothing until a pointer takes the door', () => {
    const { loop, asked } = stage();
    expect(loop.frame(0)).toEqual({ offsets: null, again: false });
    expect(asked.frames).toBe(0);
  });

  it('takes the door for a finger, keeps the finger wherever it goes, and turns the door with it', () => {
    const { loop, asked, send } = stage();
    send('pointerdown', { clientX: 195, clientY: 180 + 131 });
    expect(asked.captured).toEqual([1]);
    // The point under the finger is given in the camera's own square: the middle across, a quarter down from the top.
    expect(asked.under).toEqual([[0, 0.5]]);
    send('pointermove', { clientX: 255 });
    expect(asked.frames).toBeGreaterThan(0);
    const yaws = run(loop, 1000);
    expect(yaws.at(-1)).toBeGreaterThan(0.15);
    // Held still, the door is drawn where it stands and no further frame is asked for (G13).
    const before = asked.frames;
    expect(loop.frame(5000)).toEqual({ offsets: { yawRad: yaws.at(-1), leafDeg: { left: 0, right: 0 } }, again: false });
    expect(asked.frames).toBe(before);
  });

  it('pushes the leaf under the finger', () => {
    const { loop, send } = stage({ under: { kind: 'leaf', side: 'right', lever: 1 } });
    send('pointerdown', { clientX: 230 });
    let last = loop.frame(0);
    for (let frame = 1; last.again; frame += 1) last = loop.frame(frame * FRAME_MS);
    expect(last.offsets?.leafDeg.right).toBeCloseTo(HAND.pushDeg, 1);
    expect(last.offsets?.leafDeg.left).toBe(0);
  });

  it('takes nothing where a hand may not move the door: no frame, no capture, nothing looked for (L13, L14)', () => {
    const { loop, asked, send } = stage({ free: () => false });
    send('pointerdown', { clientX: 195 });
    send('pointermove', { clientX: 300 });
    send('pointerup', { clientX: 300 });
    expect(asked).toEqual({ frames: 0, under: [], captured: [] });
    expect(loop.frame(0)).toEqual({ offsets: null, again: false });
  });

  it('asks whether a hand may move the door at the moment the pointer goes down, not before', () => {
    let free = false;
    const { asked, send } = stage({ free: () => free });
    send('pointerdown', { clientX: 195 });
    expect(asked.captured).toEqual([]);
    free = true;
    send('pointerdown', { clientX: 195 });
    expect(asked.captured).toEqual([1]);
  });

  it('takes nothing for a second finger, for another button, or on a roundel or the token (L16)', () => {
    for (const refused of [{ isPrimary: false, pointerId: 2 }, { button: 2 }]) {
      const { asked, send } = stage();
      send('pointerdown', { clientX: 195, ...refused });
      send('pointermove', { clientX: 300, ...refused });
      expect(asked).toEqual({ frames: 0, under: [], captured: [] });
    }
    const { loop, asked, send } = stage({ under: { kind: 'control' } });
    send('pointerdown', { clientX: 195 });
    send('pointermove', { clientX: 300 });
    expect(asked.frames).toBe(0);
    expect(asked.captured).toEqual([]);
    expect(loop.frame(0).offsets).toBeNull();
  });

  it('takes nothing on a canvas with no size', () => {
    const { asked, send } = stage({ box: { ...BOX, width: 0 } });
    send('pointerdown', { clientX: 195 });
    expect(asked).toEqual({ frames: 0, under: [], captured: [] });
  });

  it('lets the door go when the finger lifts, is cancelled or loses its capture, and the door comes back to rest', () => {
    for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      const { loop, asked, send } = stage();
      send('pointerdown', { clientX: 195 });
      send('pointermove', { clientX: 255 });
      const held = run(loop, 0).at(-1) ?? 0;
      const before = asked.frames;
      send(ending, { clientX: 255 });
      expect(asked.frames, ending).toBe(before + 1);
      const yaws = run(loop, 2000);
      // It runs past square once on its way back, which only a door let go does.
      expect(Math.min(...yaws), ending).toBeLessThan(-held * 0.05);
      expect(loop.frame(9000), ending).toEqual({ offsets: null, again: false });
      // The finger gone, its moves turn nothing.
      send('pointermove', { clientX: 100 });
      expect(asked.frames, ending).toBe(before + 1);
    }
  });

  it('is not let go by the lift of a finger that does not hold it', () => {
    const { loop, asked, send } = stage();
    send('pointerdown', { clientX: 195 });
    send('pointermove', { clientX: 255 });
    const held = run(loop, 0).at(-1);
    const before = asked.frames;
    send('pointerup', { clientX: 300, pointerId: 2, isPrimary: false });
    expect(asked.frames).toBe(before);
    expect(loop.frame(3000).offsets?.yawRad).toBe(held);
  });

  it('gives the hand up when told the door may no longer be moved: square at once, or squaring up with no run past', () => {
    const dropped = stage();
    dropped.send('pointerdown', { clientX: 195 });
    dropped.send('pointermove', { clientX: 255 });
    run(dropped.loop, 0);
    const before = dropped.asked.frames;
    dropped.loop.leave('drop');
    expect(dropped.asked.frames).toBe(before + 1);
    expect(dropped.loop.frame(1000)).toEqual({ offsets: null, again: false });
    // The finger still down turns nothing more.
    dropped.send('pointermove', { clientX: 100 });
    expect(dropped.loop.frame(1100).offsets).toBeNull();

    const settled = stage();
    settled.send('pointerdown', { clientX: 195 });
    settled.send('pointermove', { clientX: 255 });
    const held = run(settled.loop, 0).at(-1) ?? 0;
    settled.loop.leave('settle');
    const yaws = run(settled.loop, 2000);
    expect(yaws[0]).toBeLessThan(held);
    expect(Math.min(...yaws)).toBeGreaterThan(-0.004);
    expect(settled.loop.frame(9000)).toEqual({ offsets: null, again: false });
  });

  it('asks for no frame when it is told to give up a door no hand has touched', () => {
    const { loop, asked } = stage();
    loop.leave('settle');
    loop.leave('drop');
    expect(asked.frames).toBe(0);
  });

  it('draws one step of a move on its first frame, however long the door stood still before it', () => {
    const firstFrameAt = (nowMs: number): number => {
      const { loop, send } = stage();
      send('pointerdown', { clientX: 195 });
      send('pointermove', { clientX: 255 });
      return loop.frame(nowMs).offsets?.yawRad ?? 0;
    };
    expect(firstFrameAt(0)).toBeGreaterThan(0);
    expect(firstFrameAt(60_000)).toBe(firstFrameAt(0));
  });

  it('hears nothing once it has stopped listening', () => {
    const { asked, send, stop } = stage();
    stop();
    send('pointerdown', { clientX: 195 });
    send('pointermove', { clientX: 255 });
    expect(asked).toEqual({ frames: 0, under: [], captured: [] });
  });
});
