/**
 * The door's picture while the box it is drawn in changes (glide.ts). Before it the picture jumped: by 8% in the
 * frame a question came or went, and by up to 391 px at the end of a travel to the source view or back, when the
 * canvas at last took the size of a box that had moved for 600 ms without it. These tests hold the picture to one
 * continuous move: it stands where it stood in the frame the zone changes, and it ends exactly on its new zone.
 */
import { describe, expect, it } from 'vitest';
import { CANVAS, height, width, type Box } from '../contract/stage';
import { canvasOf, carryOf, covers, glideBetween, gliding, homing, land, pictureIn, pictureOf, rezone, standing, stepGlide, stray, type Glide, type Picture } from './glide';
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

/** The picture's height on the reference canvas, in px: what a question's smaller zone takes from it. */
const tall = (glide: Glide): number => pictureOf(glide, 0).scale * REFERENCE_VIEWPORT.height;

/** How far a value travelled from each frame to the next. */
const travelOf = (frames: readonly number[]): readonly number[] => frames.slice(1).map((at, i) => Math.abs(at - (frames[i] ?? at)));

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

  it('ends a glide still in flight when a dissolve comes onto the zone it is gliding to (L13: a sealed repeat pressed as home comes back)', () => {
    // Out of a question: the wider canvas is held and the picture is a third of the way home.
    const mid = fromEnd(run(rezone(standing(AIR, false), travels(CANVAS), 0)).slice(0, 7), 1);
    expect(gliding(mid)).toBe(true);
    expect(canvasOf(mid)).toBe(AIR);
    expect(apart(pictureOf(mid, 0), pictureIn(CANVAS))).toBeGreaterThan(5);
    // The same zone again, by a dissolve: the picture stands on it at once, on the zone's own canvas, and no frame more is asked for.
    expect(rezone(mid, dissolves({ ...CANVAS }), 0)).toEqual(standing(CANVAS, false));
    // A travel onto the same zone changes nothing: the glide carries on.
    expect(rezone(mid, travels({ ...CANVAS }), 0)).toBe(mid);
    // A picture at rest is left alone by a dissolve.
    const still = standing(CANVAS, false);
    expect(rezone(still, dissolves({ ...CANVAS }), 0)).toBe(still);
  });

  it('does nothing when the zone is the one it has', () => {
    const still = standing(CANVAS, false);
    expect(rezone(still, travels({ ...CANVAS }), 0)).toBe(still);
    expect(stepGlide(still, 2)).toBe(still);
    expect(land(still, 0)).toBe(still);
  });

  it('is drawn between two steps as far as the frame stands past the first, so a 90 Hz screen sees even travel', () => {
    const start = stepGlide(rezone(standing(CANVAS, false), travels(AIR), 0), 12);
    const [here, ahead] = [tall(start), tall(stepGlide(start, 1))];
    expect(glideBetween(start, 0)).toBe(start);
    expect(tall(glideBetween(start, 0.25))).toBeCloseTo(here + (ahead - here) * 0.25, 9);
    expect(tall(glideBetween(start, 1))).toBeCloseTo(ahead, 9);
    // Three frames of a 90 Hz screen pay for one step, one step and two. Drawn on whole steps the last frame travels twice what the others do; drawn between them the three travel alike.
    const drawnAt = (steps: number): number => tall(glideBetween(stepGlide(start, Math.floor(steps + 1e-9)), steps - Math.floor(steps + 1e-9)));
    const onSteps = travelOf([0, 1, 2, 4].map((steps) => tall(stepGlide(start, steps))));
    const between = travelOf([0, 4 / 3, 8 / 3, 4].map(drawnAt));
    expect(Math.max(...onSteps) / Math.min(...onSteps)).toBeGreaterThan(1.8);
    expect(Math.min(...between)).toBeGreaterThan(0.5);
    expect(Math.max(...between) / Math.min(...between)).toBeLessThan(1.2);
    // A landed picture is drawn as it stands, and what is drawn never counts as landed while the spring has steps to take.
    const still = standing(AIR, false);
    expect(glideBetween(still, 0.5)).toBe(still);
    expect(gliding(glideBetween(start, 0.5))).toBe(true);
  });
});

describe('a travel to the source view and back', () => {
  const opened = rezone(standing(CANVAS, false), travels(SOURCE, true), 0);

  it('takes the source view canvas in the frame it is asked for, with the picture where it stood', () => {
    expect(canvasOf(opened)).toBe(SOURCE);
    expect(apart(pictureOf(opened, 0), pictureIn(CANVAS))).toBeLessThan(1e-9);
    // The camera alone carries it: nothing is left for the spring, so nothing of the page is carried for a frame.
    expect(gliding(opened)).toBe(false);
    expect(gliding(rezone(opened, travels(CANVAS, false), 1))).toBe(false);
  });

  it('keeps the source canvas on the way home on a real phone, whose boxes are measured to a sixty-fourth of a px', () => {
    // A 360 px phone: the standard zone and the source view's, as the page measures them.
    const zone: Box = { left: 0, top: 166.6875, right: 360, bottom: 166.6875 + 483.703125 };
    const source: Box = { left: -140.359375, top: 97.265625, right: -140.359375 + 640.6875, bottom: 97.265625 + 860.90625 };
    expect(covers(source, zone)).toBe(true);
    expect(covers(zone, source)).toBe(true);
    const closing = rezone(standing(source, true), travels(zone, false), 1);
    expect(canvasOf(closing)).toBe(source);
    expect(canvasOf(land(closing, 0.4))).toBe(source);
  });

  it('gives a question asked for on the way home the question canvas at once, which shows the room at its sides', () => {
    const closing = rezone(stepGlide(opened, 2), travels(CANVAS, false), 1);
    const asked = rezone(closing, travels(AIR, false), 0.1);
    expect(apart(pictureOf(asked, 0.1), pictureOf(closing, 0.1))).toBeLessThan(1e-9);
    // The source canvas shows the standard zone's room and no more: carried down to a question's size it would end inside the screen.
    expect(covers(SOURCE, AIR)).toBe(false);
    expect(canvasOf(asked)).toBe(AIR);
    // On every frame from there the canvas, carried onto the picture, reaches both edges of the zone.
    let glide = asked;
    for (const travel of [0.1, 0.06, 0.03, 0.01, 0, 0, 0, 0]) {
      glide = land(stepGlide(glide, 2), travel);
      const carry = carryOf(pictureOf(glide, travel), canvasOf(glide));
      const [middle, half] = [(canvasOf(glide).left + canvasOf(glide).right) / 2 + (carry?.x ?? 0), (width(canvasOf(glide)) * (carry?.scale ?? 1)) / 2];
      expect(middle - half, `travel ${travel}`).toBeLessThanOrEqual(AIR.left + 1e-9);
      expect(middle + half, `travel ${travel}`).toBeGreaterThanOrEqual(AIR.right - 1e-9);
    }
    // Home again while the camera is still on its way and the picture still smaller than the standard zone draws it:
    // the wider canvas is kept until the spring has landed, where the source canvas would again end inside the screen.
    const early = land(stepGlide(asked, 2), 0.06);
    const back = rezone(early, travels(CANVAS, false), 0.06);
    expect(pictureOf(back, 0.06).scale).toBeLessThan(pictureOf(land(closing, 0.06), 0.06).scale);
    expect(canvasOf(back)).toBe(AIR);
    expect(fromEnd(run(back), 1)).toEqual(standing(CANVAS, false));
  });

  it('has the words of the page wait while the door is on its way home and not yet near, and at no other time', () => {
    const closing = rezone(stepGlide(opened, 2), travels(CANVAS, false), 1);
    expect([1, 0.6, 0.3, 0.04].map((travel) => homing(closing, travel))).toEqual([true, true, true, true]);
    expect([0.03, 0.01, 0, -0.01].map((travel) => homing(closing, travel))).toEqual([false, false, false, false]);
    // Not on the way there, however far the camera is, and not once the camera is home and the travel is over.
    expect([0, 0.5, 1].map((travel) => homing(opened, travel))).toEqual([false, false, false]);
    expect(homing(land(closing, 0), 0.5)).toBe(false);
    expect(homing(standing(CANVAS, false), 0.5)).toBe(false);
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

  it('lets go of a travel home the camera has left for the dial: the picture where it stood, the spring closing the rest on the same canvas', () => {
    const closing = rezone(stepGlide(opened, 2), travels(CANVAS, false), 1);
    const left = stray(closing, 0.08);
    expect(apart(pictureOf(left, 0.08), pictureOf(closing, 0.08))).toBeLessThan(1e-9);
    expect(left.arc).toBeNull();
    expect(canvasOf(left)).toBe(SOURCE);
    // From here the camera's distance says nothing of the picture: it lands on its zone wherever the camera stands.
    const frames = run(left, 0.075);
    expect(frames.length).toBeGreaterThan(10);
    expect(fromEnd(frames, 1)).toEqual(standing(CANVAS, false));
    // Nothing to let go of on the way there, in the source view or with no travel at all.
    expect(stray(opened, 0.5)).toBe(opened);
    const still = standing(CANVAS, false);
    expect(stray(still, 0.075)).toBe(still);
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
