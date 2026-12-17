/**
 * The door's picture while the box it is drawn in changes (glide.ts). Before it the picture jumped: by 8% in the
 * frame a question came or went, and by up to 391 px at the end of a travel to the source view or back, when the
 * canvas at last took the size of a box that had moved for 600 ms without it. These tests hold the picture to one
 * continuous move: it stands where it stood in the frame the zone changes, and it ends exactly on its new zone.
 */
import { describe, expect, it } from 'vitest';
import { CANVAS, height, width, type Box } from '../contract/stage';
import { canvasOf, carryOf, covers, gliding, land, pictureIn, pictureOf, rezone, standing, stepGlide, type Glide, type Picture } from './glide';
import { REFERENCE_VIEWPORT } from './layout';

/** The stage zone of a question: the canvas's full width, 0.92 as tall (src/screens/place.ts `airOf`). */
const AIR: Box = { left: 0, right: 390, top: 200.62, bottom: 200.62 + 524 * 0.92 };
/** The source view's zone: the standard one grown 1.78 about a point on the axis (src/screens/targets.ts `SOURCE_VIEW`). */
const SOURCE: Box = { left: 195 - 195 * 1.78, right: 195 + 195 * 1.78, top: 104.88, bottom: 104.88 + 524 * 1.78 };

const travels = (zone: Box, source = false) => ({ zone, source, travels: true });
const dissolves = (zone: Box, source = false) => ({ zone, source, travels: false });

/** The largest difference between two pictures, the scale counted over the reference canvas's height. */
const apart = (a: Picture, b: Picture): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.scale - b.scale) * REFERENCE_VIEWPORT.height);

/** An item counted from the end of a list of frames. */
function fromEnd<T>(list: readonly T[], back: number): T {
  const item = list.at(-back);
  if (item === undefined) throw new Error(`No frame ${back} from the end of ${list.length}`);
  return item;
}

/** Steps a glide two steps a frame, as a 60 Hz screen does, until it has landed. */
function run(start: Glide, travel = 0): readonly Glide[] {
  const frames = [start];
  for (let current = start; gliding(current); ) {
    current = land(stepGlide(current, 2), travel);
    frames.push(current);
    if (frames.length > 600) throw new Error('The glide never landed');
  }
  return frames;
}

describe('the picture a canvas draws', () => {
  it('fills the reference canvas at scale 1, centred', () => {
    expect(pictureIn(CANVAS)).toEqual({ x: 195, y: 442, scale: 1 });
  });

  it('is scaled by the height of a wider canvas and by the width of a narrower one (layout.ts `fitFov`)', () => {
    expect(pictureIn(AIR).scale).toBeCloseTo(0.92, 12);
    expect(pictureIn(SOURCE).scale).toBeCloseTo(1.78, 12);
    expect(pictureIn({ left: 0, right: 195, top: 0, bottom: 524 }).scale).toBeCloseTo(0.5, 12);
  });

  it('shows more room at the sides in a question than in the standard zone, and the same room in the source view', () => {
    expect(covers(AIR, CANVAS)).toBe(true);
    expect(covers(CANVAS, AIR)).toBe(false);
    expect(covers(SOURCE, CANVAS)).toBe(true);
    expect(covers(CANVAS, SOURCE)).toBe(true);
  });
});

describe('a question comes and goes', () => {
  it('leaves the picture where it stood in the frame the zone changes', () => {
    const before = standing(CANVAS, false);
    const after = rezone(before, travels(AIR), 0);
    expect(apart(pictureOf(after, 0), pictureOf(before, 0))).toBeLessThan(1e-9);
    const back = rezone(standing(AIR, false), travels(CANVAS), 0);
    expect(apart(pictureOf(back, 0), pictureIn(AIR))).toBeLessThan(1e-9);
  });

  it('eases the picture onto its new zone and lands exactly on it', () => {
    const frames = run(rezone(standing(CANVAS, false), travels(AIR), 0));
    const scales = frames.map((frame) => pictureOf(frame, 0).scale);
    // An 8% change that took one frame now takes more than twenty, none of them a jump, and never passes its end.
    expect(frames.length).toBeGreaterThan(20);
    const steps = scales.slice(1).map((scale, i) => (scales[i] ?? scale) - scale);
    expect(Math.max(...steps) * REFERENCE_VIEWPORT.height).toBeLessThan(4);
    expect(Math.min(...scales)).toBeGreaterThanOrEqual(pictureIn(AIR).scale);
    expect(fromEnd(frames, 1)).toEqual(standing(AIR, false));
  });

  it('draws the whole move on the canvas with the wider view: the new one at once going in, the old one until it lands coming out', () => {
    const into = rezone(standing(CANVAS, false), travels(AIR), 0);
    expect(run(into).map(canvasOf)).toEqual(run(into).map(() => AIR));
    const out = run(rezone(standing(AIR, false), travels(CANVAS), 0));
    expect(out.slice(0, -1).map(canvasOf)).toEqual(out.slice(0, -1).map(() => AIR));
    expect(canvasOf(fromEnd(out, 1))).toBe(CANVAS);
    // The frame the canvas is let go, the old canvas and the new one draw the same picture, to a quarter of a px.
    expect(apart(pictureOf(fromEnd(out, 2), 0), pictureOf(fromEnd(out, 1), 0))).toBeLessThan(0.25);
  });

  it('keeps its speed when the zone changes again before it has landed', () => {
    const going = run(rezone(standing(CANVAS, false), travels(AIR), 0)).slice(0, 8);
    const [earlier, turning] = [fromEnd(going, 2), fromEnd(going, 1)];
    const speed = pictureOf(turning, 0).scale - pictureOf(earlier, 0).scale;
    const turned = rezone(turning, travels(CANVAS), 0);
    expect(apart(pictureOf(turned, 0), pictureOf(turning, 0))).toBeLessThan(1e-9);
    const next = stepGlide(turned, 2);
    // Still shrinking in the frame after the turn, and by less: the spring takes the speed off, it is not thrown away.
    const carried = pictureOf(next, 0).scale - pictureOf(turned, 0).scale;
    expect(carried).toBeLessThan(0);
    expect(carried).toBeGreaterThan(speed);
    expect(fromEnd(run(turned), 1)).toEqual(standing(CANVAS, false));
  });

  it('stands in its new zone at once when the door arrives by its cross-dissolve (L13, reduced motion)', () => {
    expect(rezone(standing(CANVAS, false), dissolves(AIR), 0)).toEqual(standing(AIR, false));
    const mid = fromEnd(run(rezone(standing(CANVAS, false), travels(AIR), 0)).slice(0, 7), 1);
    expect(rezone(mid, dissolves(CANVAS), 0)).toEqual(standing(CANVAS, false));
  });

  it('does nothing when the zone is the one it has', () => {
    const still = standing(CANVAS, false);
    expect(rezone(still, travels({ ...CANVAS }), 0)).toBe(still);
    expect(stepGlide(still, 2)).toBe(still);
    expect(land(still, 0)).toBe(still);
  });
});

describe('a travel to the source view and back', () => {
  const opened = rezone(standing(CANVAS, false), travels(SOURCE, true), 0);

  it('takes the source view canvas in the frame it is asked for, with the picture where it stood', () => {
    expect(canvasOf(opened)).toBe(SOURCE);
    expect(apart(pictureOf(opened, 0), pictureIn(CANVAS))).toBeLessThan(1e-9);
  });

  it('stands the picture between the two zones as far as the camera stands between its two views', () => {
    const settled = stepGlide(opened, 2);
    expect(gliding(settled)).toBe(false);
    const [from, to] = [pictureIn(CANVAS), pictureIn(SOURCE)];
    for (const travel of [0, 0.25, 0.5, 0.75, 1, 1.02]) {
      const picture = pictureOf(settled, travel);
      expect(picture.scale).toBeCloseTo(from.scale + (to.scale - from.scale) * travel, 12);
      expect(picture.y).toBeCloseTo(from.y + (to.y - from.y) * travel, 9);
      expect(picture.x).toBeCloseTo(195, 9);
    }
    // At the end of the travel the canvas draws it with no help.
    expect(carryOf(pictureOf(settled, 1), canvasOf(settled))).toBeNull();
  });

  it('keeps that canvas all the way back, and lets go of it only when the camera is home', () => {
    const closing = rezone(stepGlide(opened, 2), travels(CANVAS, false), 1);
    expect(apart(pictureOf(closing, 1), pictureIn(SOURCE))).toBeLessThan(1e-9);
    for (const travel of [1, 0.6, 0.2, 0.001, -0.004]) {
      const frame = land(stepGlide(closing, 2), travel);
      expect(canvasOf(frame), `travel ${travel}`).toBe(SOURCE);
    }
    const home = land(stepGlide(closing, 2), 0);
    expect(home).toEqual(standing(CANVAS, false));
    // The picture is the same in the last frame of the source canvas and the first of the zone's own.
    expect(apart(pictureOf(stepGlide(closing, 2), 0), pictureOf(home, 0))).toBeLessThan(1e-9);
  });

  it('turns round with the camera when it is closed half way, with no jump and no new canvas', () => {
    const half = stepGlide(opened, 2);
    const turned = rezone(half, travels(CANVAS, false), 0.4);
    expect(apart(pictureOf(turned, 0.4), pictureOf(half, 0.4))).toBeLessThan(1e-9);
    expect(canvasOf(turned)).toBe(SOURCE);
    const again = rezone(stepGlide(turned, 2), travels(SOURCE, true), 0.3);
    expect(apart(pictureOf(again, 0.3), pictureOf(turned, 0.3))).toBeLessThan(1e-9);
    expect(canvasOf(again)).toBe(SOURCE);
  });

  it('follows the camera under a cross-dissolve too, where the camera stands in its new view from the first frame', () => {
    const cut = rezone(standing(CANVAS, false), dissolves(SOURCE, true), 0);
    expect(gliding(cut)).toBe(false);
    // Until the door has taken the new state its camera stands where it stood, and so does the picture.
    expect(apart(pictureOf(cut, 0), pictureIn(CANVAS))).toBeLessThan(1e-9);
    expect(carryOf(pictureOf(cut, 1), canvasOf(cut))).toBeNull();
    const back = rezone(cut, dissolves(CANVAS, false), 1);
    expect(apart(pictureOf(back, 1), pictureIn(SOURCE))).toBeLessThan(1e-9);
    expect(land(back, 0)).toEqual(standing(CANVAS, false));
  });
});

describe('what carries a canvas onto a picture', () => {
  it('is nothing when the canvas already draws it, and a move and a scale about its centre otherwise', () => {
    expect(carryOf(pictureIn(CANVAS), CANVAS)).toBeNull();
    const carry = carryOf(pictureIn(CANVAS), SOURCE);
    expect(carry?.scale).toBeCloseTo(1 / 1.78, 12);
    expect(carry?.x).toBeCloseTo(0, 9);
    expect(carry?.y).toBeCloseTo(442 - (104.88 + (524 * 1.78) / 2), 9);
    // Carried so, the source canvas covers the standard zone exactly.
    expect(width(SOURCE) * (carry?.scale ?? 0)).toBeCloseTo(width(CANVAS), 9);
    expect(height(SOURCE) * (carry?.scale ?? 0)).toBeCloseTo(height(CANVAS), 9);
  });
});
