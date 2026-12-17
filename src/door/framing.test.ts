/**
 * The framing on a page (framing.ts), run with the door's own driver and camera at 60 frames a second against two
 * stand-in elements. What it holds: the picture the canvas draws on the screen never jumps when the zone changes, the
 * renderer takes a new size once for a whole move and only in a frame where the picture is the same on both sides of
 * it, and at rest nothing is left on the page: no transform, no held box, no frame asked for (G13).
 */
import { describe, expect, it } from 'vitest';
import type { DoorSetting, DoorStance, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { CANVAS, height, width, type Box, type StageCarry } from '../contract/stage';
import { drive, startDriver, tick, type Driver } from './driver';
import { startFraming, type Framing, type FramingAsk } from './framing';
import { pictureIn, type Picture } from './glide';
import { REFERENCE_VIEWPORT, sourceTravel, type Viewport } from './layout';

const setting = (stance: DoorStance, patch: Partial<DoorSetting> = {}): DoorSetting => ({
  stance,
  form: 'live',
  token: 'hollow',
  view: 'standard',
  backing: 'ink',
  corridor: false,
  steps: null,
  roundel: null,
  visible: true,
  ...patch,
});
const STOP = setting(STANCES.stop);
const STOP_SOURCE = setting(STANCES.stop, { view: 'source' });
const HELD = setting(STANCES.held);
const standingAt = (to: DoorSetting): DoorState => ({ ...to, from: null, arrival: 'travel' });
const travelTo = (from: DoorSetting, to: DoorSetting): DoorState => ({ ...to, from, arrival: 'travel' });

/** The stage zone of a question and of the source view (src/screens/place.ts `airOf`, src/screens/targets.ts `SOURCE_VIEW`). */
const AIR: Box = { left: 0, right: 390, top: 200.62, bottom: 200.62 + 524 * 0.92 };
const SOURCE: Box = { left: 195 - 195 * 1.78, right: 195 + 195 * 1.78, top: 104.88, bottom: 104.88 + 524 * 1.78 };

const FRAME_MS = 1000 / 60;
/** The door takes a new state this many frames after the screen has it: its props reach the scene after the page's. */
const LAG = 2;

const rectOf = (box: Box): DOMRect => {
  const rect = { left: box.left, top: box.top, right: box.right, bottom: box.bottom, x: box.left, y: box.top, width: width(box), height: height(box) };
  return { ...rect, toJSON: () => rect };
};

/** The largest difference between two pictures in px, the scale counted over the reference canvas's height. */
const apart = (a: Picture, b: Picture): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.scale - b.scale) * REFERENCE_VIEWPORT.height);

/** A stage on a page: the zone its parent gives it, the wrapper, the canvas at the size it was last fitted to, and a door. */
function stage(zone: Box, start: DoorSetting, reducedMotion = false) {
  let zoneNow = zone;
  const style = { left: '', top: '', width: '100%', height: '100%' };
  const canvasStyle = { transform: '' };
  const fits: Viewport[] = [];
  const carries: (StageCarry | null)[] = [];
  const held = (): boolean => style.width !== '100%';
  const wrapperBox = (): Box => {
    if (!held()) return zoneNow;
    const [left, top] = [zoneNow.left + Number.parseFloat(style.left), zoneNow.top + Number.parseFloat(style.top)];
    return { left, top, right: left + Number.parseFloat(style.width), bottom: top + Number.parseFloat(style.height) };
  };
  const container = { getBoundingClientRect: () => rectOf(wrapperBox()) };
  let fitted: Viewport = { width: width(zone), height: height(zone) };
  const framing: Framing = startFraming({
    wrapper: { style, parentElement: { getBoundingClientRect: () => rectOf(zoneNow) }, getBoundingClientRect: container.getBoundingClientRect },
    canvas: { style: canvasStyle, parentElement: container },
    source: start.view === 'source',
    fit: (viewport) => {
      fitted = viewport;
      fits.push(viewport);
    },
    follow: (carry) => carries.push(carry),
    invalidate: () => undefined,
  });
  const options = { reducedMotion };
  let driver: Driver = startDriver({ kind: 'live', state: standingAt(start) }, options);
  let nowMs = 0;
  let pending: { readonly inFrames: number; readonly state: DoorState } | null = null;

  /** The picture on the screen: what a canvas of the fitted size draws at the wrapper's corner, carried by its transform. */
  const drawn = (): Picture => {
    const corner = wrapperBox();
    const own = pictureIn({ left: corner.left, top: corner.top, right: corner.left + fitted.width, bottom: corner.top + fitted.height });
    const carry = /^translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\((-?[\d.e-]+)\)$/.exec(canvasStyle.transform);
    if (canvasStyle.transform !== '' && carry === null) throw new Error(`Not a carry: ${canvasStyle.transform}`);
    return carry === null ? own : { x: own.x + Number(carry[1]), y: own.y + Number(carry[2]), scale: own.scale * Number(carry[3]) };
  };

  return {
    fits,
    carries,
    held,
    drawn,
    transform: (): string => canvasStyle.transform,
    /** The screen commits: the zone changes now, and the door has its new state `LAG` frames later. */
    commit(next: Box, state: DoorState, ask: FramingAsk): void {
      zoneNow = next;
      framing.rezone(ask);
      pending = { inFrames: LAG, state };
    },
    resize(next: Box): void {
      zoneNow = next;
      framing.resize();
    },
    /** One frame. Returns the camera's travel in it and whether another frame is asked for. */
    frame(): { readonly travel: number; readonly again: boolean } {
      if (pending !== null) {
        if (pending.inFrames === 0) driver = drive(driver, { kind: 'live', state: pending.state }, options);
        pending = pending.inFrames === 0 ? null : { ...pending, inFrames: pending.inFrames - 1 };
      }
      const ticked = tick(driver, nowMs);
      driver = ticked.driver;
      const gliding = framing.frame(ticked.pose.camera, nowMs);
      nowMs += FRAME_MS;
      return { travel: sourceTravel(ticked.pose.camera), again: ticked.again || gliding || pending !== null };
    },
  };
}

type Stage = ReturnType<typeof stage>;

/** Runs frames until none is asked for. Each row is one frame as drawn. */
function play(on: Stage): readonly { readonly picture: Picture; readonly travel: number; readonly fits: number; readonly held: boolean }[] {
  const rows = [];
  for (let again = true; again; ) {
    const frame = on.frame();
    rows.push({ picture: on.drawn(), travel: frame.travel, fits: on.fits.length, held: on.held() });
    again = frame.again;
    if (rows.length > 2000) throw new Error('The stage never came to rest');
  }
  return rows;
}

const largestStep = (rows: readonly { readonly picture: Picture }[], from: Picture): number =>
  rows.reduce((state, row) => ({ worst: Math.max(state.worst, apart(row.picture, state.last)), last: row.picture }), { worst: 0, last: from }).worst;

const TRAVELS: FramingAsk = { source: false, travels: true };
const TO_SOURCE: FramingAsk = { source: true, travels: true };

describe('the source view opens and closes as one move', () => {
  it('opens: one new canvas in the frame it is asked for, the picture where it stood, then in step with the camera to the end', () => {
    const on = stage(CANVAS, STOP);
    play(on);
    const before = on.drawn();
    expect(before).toEqual(pictureIn(CANVAS));

    on.commit(SOURCE, travelTo(STOP, STOP_SOURCE), TO_SOURCE);
    expect(on.fits).toEqual([{ width: width(SOURCE), height: height(SOURCE) }]);
    expect(apart(on.drawn(), before)).toBeLessThan(1e-6);

    const rows = play(on);
    const [from, to] = [pictureIn(CANVAS), pictureIn(SOURCE)];
    for (const row of rows) {
      expect(row.picture.scale).toBeCloseTo(from.scale + (to.scale - from.scale) * row.travel, 6);
      expect(row.picture.y).toBeCloseTo(from.y + (to.y - from.y) * row.travel, 4);
    }
    // No frame of it is a jump: the largest step is the camera's own at its fastest, a tenth of the way.
    expect(largestStep(rows, before)).toBeLessThan(apart(from, to) / 8);
    expect(rows.length).toBeGreaterThan(20);
    // One canvas for the whole move, and nothing left on the page at its end.
    expect(on.fits).toHaveLength(1);
    expect(on.transform()).toBe('');
    expect(on.held()).toBe(false);
    expect(on.drawn()).toEqual(pictureIn(SOURCE));
  });

  it('closes: the source canvas is kept for the whole way back and let go in the frame the camera is home', () => {
    const on = stage(SOURCE, STOP_SOURCE);
    play(on);
    const before = on.drawn();
    expect(before).toEqual(pictureIn(SOURCE));

    on.commit(CANVAS, travelTo(STOP_SOURCE, STOP), TRAVELS);
    expect(on.fits).toEqual([]);
    expect(on.held()).toBe(true);
    expect(apart(on.drawn(), before)).toBeLessThan(1e-6);

    const rows = play(on);
    expect(largestStep(rows, before)).toBeLessThan(apart(pictureIn(CANVAS), pictureIn(SOURCE)) / 8);
    // Every frame but the last is drawn on the source canvas; the last is the zone's own, with the camera home.
    expect(rows.slice(0, -1).every((row) => row.fits === 0 && row.held)).toBe(true);
    expect(rows.at(-1)).toMatchObject({ fits: 1, held: false, travel: 0 });
    expect(on.fits).toEqual([{ width: width(CANVAS), height: height(CANVAS) }]);
    expect(on.transform()).toBe('');
    expect(on.drawn()).toEqual(pictureIn(CANVAS));
  });

  it('turns round as one move when it is closed while still opening', () => {
    const on = stage(CANVAS, STOP);
    play(on);
    on.commit(SOURCE, travelTo(STOP, STOP_SOURCE), TO_SOURCE);
    const opening = Array.from({ length: 10 }, () => {
      const frame = on.frame();
      return { picture: on.drawn(), travel: frame.travel };
    });
    const turnedAt = opening.at(-1);
    expect(turnedAt?.travel).toBeGreaterThan(0.2);
    expect(turnedAt?.travel).toBeLessThan(0.8);

    on.commit(CANVAS, travelTo(STOP_SOURCE, STOP), TRAVELS);
    expect(apart(on.drawn(), turnedAt?.picture ?? on.drawn())).toBeLessThan(1e-6);
    const rows = play(on);
    expect(largestStep(rows, turnedAt?.picture ?? on.drawn())).toBeLessThan(apart(pictureIn(CANVAS), pictureIn(SOURCE)) / 8);
    // The canvas it opened on carries the whole of it: one fit going out, one in the frame the camera is home.
    expect(on.fits.map((fit) => fit.width)).toEqual([width(SOURCE), width(CANVAS)]);
    expect(rows.at(-1)).toMatchObject({ held: false, travel: 0 });
    expect(on.drawn()).toEqual(pictureIn(CANVAS));
  });

  it('under reduced motion cuts the picture in the frame the camera cuts, not a frame before', () => {
    const on = stage(CANVAS, STOP, true);
    play(on);
    on.commit(SOURCE, travelTo(STOP, STOP_SOURCE), { source: true, travels: false });
    expect(apart(on.drawn(), pictureIn(CANVAS))).toBeLessThan(1e-6);
    const rows = play(on);
    // Each frame shows one of the two settled pictures, the one its camera stands in: nothing between, nothing mismatched.
    for (const row of rows) expect(row.picture).toEqual(row.travel === 0 ? rows[0]?.picture : pictureIn(SOURCE));
    expect(rows.slice(0, LAG).every((row) => row.travel === 0)).toBe(true);
    expect(rows.at(-1)?.travel).toBe(1);
    expect(on.fits).toHaveLength(1);
  });
});

describe('a question gives the door a smaller box', () => {
  it('eases the picture there on the door clock where it jumped 8% in one frame, and comes to rest', () => {
    const on = stage(CANVAS, HELD);
    play(on);
    on.commit(AIR, standingAt(HELD), TRAVELS);
    // The wider canvas at once, drawn large enough to leave the picture where it stood.
    expect(on.fits).toEqual([{ width: width(AIR), height: height(AIR) }]);
    expect(apart(on.drawn(), pictureIn(CANVAS))).toBeLessThan(1e-6);

    const rows = play(on);
    expect(rows.length).toBeGreaterThan(20);
    expect(largestStep(rows, pictureIn(CANVAS))).toBeLessThan(4);
    expect(on.fits).toHaveLength(1);
    expect(on.transform()).toBe('');
    expect(on.drawn()).toEqual(pictureIn(AIR));
    // At rest it asks for nothing more (G13).
    expect(on.frame().again).toBe(false);
  });

  it('keeps the wider canvas on the way out and takes the standard one in the frame the picture lands', () => {
    const on = stage(AIR, HELD);
    play(on);
    on.commit(CANVAS, standingAt(HELD), TRAVELS);
    expect(on.fits).toEqual([]);
    expect(apart(on.drawn(), pictureIn(AIR))).toBeLessThan(1e-6);
    const rows = play(on);
    expect(largestStep(rows, pictureIn(AIR))).toBeLessThan(4);
    expect(rows.slice(0, -1).every((row) => row.fits === 0 && row.held)).toBe(true);
    expect(rows.at(-1)).toMatchObject({ fits: 1, held: false });
    expect(on.drawn()).toEqual(pictureIn(CANVAS));
  });

  it('stands the picture in the new box at once under a cross-dissolve (L13, reduced motion)', () => {
    const on = stage(CANVAS, HELD, true);
    play(on);
    on.commit(AIR, standingAt(HELD), { source: false, travels: false });
    expect(on.transform()).toBe('');
    expect(on.drawn()).toEqual(pictureIn(AIR));
    expect(play(on).every((row) => apart(row.picture, pictureIn(AIR)) === 0)).toBe(true);
  });
});

describe('the viewport changes size', () => {
  it('stands the picture in the zone as it now is, whatever was on its way', () => {
    const on = stage(CANVAS, HELD);
    play(on);
    on.commit(AIR, standingAt(HELD), TRAVELS);
    on.frame();
    on.frame();
    const turned: Box = { left: 0, top: 40, right: 844, bottom: 330 };
    on.resize(turned);
    expect(on.transform()).toBe('');
    expect(on.held()).toBe(false);
    expect(on.fits.at(-1)).toEqual({ width: 844, height: 290 });
    expect(on.drawn()).toEqual(pictureIn(turned));
  });
});
