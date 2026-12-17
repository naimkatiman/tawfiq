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
import { askOf, startFraming, watchViewport, type Framing, type FramingAsk } from './framing';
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
const REST = setting(STANCES.rest);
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
  const waits: boolean[] = [];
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
    wait: (homing) => waits.push(homing),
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

  /** The left and right edges of the canvas as it is drawn: its box, carried by its transform about its centre. */
  const sides = (): { readonly left: number; readonly right: number } => {
    const corner = wrapperBox();
    const carry = /^translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\((-?[\d.e-]+)\)$/.exec(canvasStyle.transform);
    const [middle, half] = [corner.left + fitted.width / 2 + Number(carry?.[1] ?? 0), (fitted.width * Number(carry?.[3] ?? 1)) / 2];
    return { left: middle - half, right: middle + half };
  };

  return {
    fits,
    carries,
    waits,
    held,
    drawn,
    sides,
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

  it('carries nothing of the page on a travel the camera makes alone, there or back', () => {
    const on = stage(CANVAS, STOP);
    play(on);
    on.commit(SOURCE, travelTo(STOP, STOP_SOURCE), TO_SOURCE);
    play(on);
    on.commit(CANVAS, travelTo(STOP_SOURCE, STOP), TRAVELS);
    play(on);
    expect(on.carries).toEqual([]);
  });

  it('has the words wait from the frame the travel home is asked for until the door is near, and tells them once that it is', () => {
    const on = stage(SOURCE, STOP_SOURCE);
    play(on);
    on.commit(CANVAS, travelTo(STOP_SOURCE, STOP), TRAVELS);
    // Told in the commit itself, before the frame that shows the new words is painted.
    expect(on.waits).toEqual([true]);
    const rows = play(on);
    const told = on.waits.length;
    expect(on.waits.slice(0, -1).every(Boolean)).toBe(true);
    expect(on.waits.at(-1)).toBe(false);
    // One word a frame while it waits, and the last of them in the first frame the camera is as good as home.
    const near = rows.findIndex((row) => row.travel <= 0.03);
    expect(near).toBeGreaterThan(12);
    expect(told).toBe(1 + near + 1);
    // Going there nothing waits: the door leaves the words it stood under.
    const out = stage(CANVAS, STOP);
    play(out);
    out.commit(SOURCE, travelTo(STOP, STOP_SOURCE), TO_SOURCE);
    play(out);
    expect(out.waits).toEqual([]);
  });

  it('makes nothing wait when the door comes home by its cross-dissolve, and ends a wait when a dissolve comes during it (L13)', () => {
    const quiet = stage(SOURCE, STOP_SOURCE, true);
    play(quiet);
    quiet.commit(CANVAS, travelTo(STOP_SOURCE, STOP), { source: false, travels: false });
    play(quiet);
    expect(quiet.waits).toEqual([]);

    const on = stage(SOURCE, STOP_SOURCE);
    play(on);
    on.commit(CANVAS, travelTo(STOP_SOURCE, STOP), TRAVELS);
    on.frame();
    on.frame();
    expect(on.waits.every(Boolean)).toBe(true);
    // A sealed repeat is pressed on the screen the door is coming home to: same zone, by a dissolve.
    on.commit(CANVAS, { ...STOP, from: STOP_SOURCE, arrival: 'dissolve' }, { source: false, travels: false });
    expect(on.waits.at(-1)).toBe(false);
    const told = on.waits.length;
    play(on);
    expect(on.waits).toHaveLength(told);
  });

  it('moves the picture in the first frame after the zone changes, as the door moves in its own first frame', () => {
    const on = stage(CANVAS, REST);
    play(on);
    on.commit(AIR, travelTo(REST, HELD), TRAVELS);
    const before = on.drawn();
    on.frame();
    // One step of the spring from rest: a start, and far from a jump.
    expect(apart(on.drawn(), before)).toBeGreaterThan(0.1);
    expect(apart(on.drawn(), before)).toBeLessThan(1);
  });

  it('takes the question canvas at once when a question is asked for on the way home, so no edge of the canvas comes inside the screen', () => {
    const on = stage(SOURCE, setting(STANCES.rest, { view: 'source' }));
    play(on);
    on.commit(CANVAS, travelTo(setting(STANCES.rest, { view: 'source' }), REST), TRAVELS);
    for (let i = 0; i < 22; i += 1) on.frame();
    const before = on.drawn();
    on.commit(AIR, travelTo(REST, HELD), TRAVELS);
    expect(on.fits).toEqual([{ width: width(AIR), height: height(AIR) }]);
    expect(apart(on.drawn(), before)).toBeLessThan(1e-6);
    const rows = [];
    for (let again = true; again; ) {
      again = on.frame().again;
      rows.push({ picture: on.drawn(), sides: on.sides() });
      if (rows.length > 2000) throw new Error('The stage never came to rest');
    }
    expect(largestStep(rows, before)).toBeLessThan(4);
    for (const row of rows) {
      expect(row.sides.left).toBeLessThanOrEqual(AIR.left + 1e-6);
      expect(row.sides.right).toBeGreaterThanOrEqual(AIR.right - 1e-6);
    }
    // The one canvas from the press to rest.
    expect(on.fits).toHaveLength(1);
    expect(on.transform()).toBe('');
    expect(on.drawn()).toEqual(pictureIn(AIR));
  });

  it('lets go of the travel home when the camera is sent on to the dial before it is home, and eases the picture onto its zone', () => {
    const [resting, dial] = [setting(STANCES.rest, { view: 'source' }), setting({ pose: 'dial', deltaDeg: 40, hint: false })];
    const on = stage(SOURCE, resting);
    play(on);
    on.commit(CANVAS, travelTo(resting, REST), TRAVELS);
    for (let i = 0; i < 20; i += 1) on.frame();
    const before = on.drawn();
    expect(apart(before, pictureIn(CANVAS))).toBeGreaterThan(2);
    // The same zone, and a door that now travels to the dial: its camera never stands in the standard view on the way.
    on.commit(CANVAS, travelTo(REST, dial), TRAVELS);
    const rows = play(on);
    expect(rows.every((row) => row.travel !== 0)).toBe(true);
    expect(largestStep(rows, before)).toBeLessThan(4);
    // At rest on the dial the picture is the zone's own, on the zone's own canvas.
    expect(on.held()).toBe(false);
    expect(on.transform()).toBe('');
    expect(on.drawn()).toEqual(pictureIn(CANVAS));
    expect(on.fits.at(-1)).toEqual({ width: width(CANVAS), height: height(CANVAS) });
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

describe('a sealed repeat pressed while the picture is still gliding (L13)', () => {
  it('ends the glide in the frame the sealed screen comes: no transform, no held canvas, nothing carried, and no frame of motion after', () => {
    const on = stage(AIR, HELD);
    play(on);
    // Home comes back from a question, and six frames into the glide a sealed roundel is pressed: the same zone, by a dissolve.
    on.commit(CANVAS, standingAt(REST), TRAVELS);
    for (let i = 0; i < 6; i += 1) on.frame();
    expect(on.transform()).not.toBe('');
    expect(on.held()).toBe(true);
    expect(apart(on.drawn(), pictureIn(CANVAS))).toBeGreaterThan(5);
    expect(on.carries.at(-1)).not.toBeNull();

    const sealed: DoorSetting = setting(STANCES.stop, { form: 'sealed' });
    on.commit(CANVAS, { ...sealed, from: REST, arrival: 'dissolve' }, { source: false, travels: false });
    expect(on.transform()).toBe('');
    expect(on.held()).toBe(false);
    expect(on.carries.at(-1)).toBeNull();
    expect(on.drawn()).toEqual(pictureIn(CANVAS));
    expect(on.fits.at(-1)).toEqual({ width: width(CANVAS), height: height(CANVAS) });
    const [fits, carries] = [on.fits.length, on.carries.length];
    // Whatever the door's own dissolve still draws, the picture does not move again and nothing more is put on the page.
    for (const row of play(on)) expect(row.picture).toEqual(pictureIn(CANVAS));
    expect(on.fits).toHaveLength(fits);
    expect(on.carries).toHaveLength(carries);
  });
});

/** A door standing at a stop, with what a case changes of it. */
const state = (patch: Partial<DoorState>): DoorState => ({ ...standingAt(STOP), ...patch });

describe('what a stage asks of its framing', () => {
  it('carries a live door that travels, to the source view or anywhere else', () => {
    expect(askOf(state({}), undefined, false)).toEqual({ source: false, travels: true });
    expect(askOf(state({ view: 'source' }), undefined, false)).toEqual({ source: true, travels: true });
  });

  it('carries nothing under a cross-dissolve (L13), under reduced motion, in a still, or with no state at all', () => {
    expect(askOf(state({ arrival: 'dissolve' }), undefined, false).travels).toBe(false);
    expect(askOf(state({}), undefined, true).travels).toBe(false);
    expect(askOf(state({}), 0, false).travels).toBe(false);
    expect(askOf(state({ view: 'source' }), 400, false)).toEqual({ source: true, travels: false });
    expect(askOf(undefined, undefined, false)).toEqual({ source: false, travels: false });
  });
});

/**
 * A window with the canvas's own measurer on it: on every `resize` it reads the box the wrapper has at that moment,
 * and the renderer is given what it read last (react-use-measure inside the fiber canvas).
 */
function resized(order: 'measurer first' | 'framing first') {
  const on = stage(AIR, HELD);
  play(on);
  on.commit(CANVAS, standingAt(HELD), TRAVELS);
  on.frame();
  on.frame();
  expect(on.held()).toBe(true);
  const turned: Box = { left: 0, top: 40, right: 844, bottom: 330 };
  const target = new EventTarget();
  const measured: boolean[] = [];
  const measurer = (): void => void measured.push(on.held());
  let resizes = 0;
  const framing = { rezone: () => undefined, frame: () => false, resize: () => ((resizes += 1), on.resize(turned)) };
  if (order === 'measurer first') target.addEventListener('resize', measurer);
  const stop = watchViewport(target, () => framing);
  if (order === 'framing first') target.addEventListener('resize', measurer);
  target.dispatchEvent(new Event('resize'));
  return { on, target, measured, turned, stop, resizes: () => resizes };
}

describe('the viewport changes size', () => {
  it.each(['measurer first', 'framing first'] as const)('has the canvas measured last with its hold let go, whichever listener the window calls first (%s)', (order) => {
    const { on, target, measured, turned, stop, resizes } = resized(order);
    // The framing took the resize once: its own second event, sent for the measurer, it lets pass.
    expect(resizes()).toBe(1);
    expect(measured.length).toBeGreaterThanOrEqual(2);
    expect(measured.at(-1)).toBe(false);
    expect(on.held()).toBe(false);
    expect(on.drawn()).toEqual(pictureIn(turned));
    // Stopped, it hears no more.
    stop();
    target.dispatchEvent(new Event('resize'));
    expect(resizes()).toBe(1);
  });

  it('takes the next resize too', () => {
    const { target, resizes } = resized('measurer first');
    target.dispatchEvent(new Event('resize'));
    expect(resizes()).toBe(2);
  });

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
