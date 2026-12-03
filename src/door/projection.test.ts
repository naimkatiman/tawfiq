/**
 * `projectBounds` and the camera of spec section 4.3, checked against a pinhole worked by
 * hand. The gate that uses them on the built door is `layout.test.ts`.
 */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contract';
import { CANVAS, HOME_LIFT, height, width } from '../contract/stage';
import { HOME_VIEW_DROP, VIEW_DROP, VIEWS } from './dims';
import { fitFov, frameCamera, lensDropOf, makeCamera, placeCamera, projectBounds, projectPoint } from './layout';
import { arcView } from './poses';

const VIEWPORT = { width: width(CANVAS), height: height(CANVAS) };

describe('projectBounds and the camera', () => {
  it('uses the lens of section 4.3: 30 degrees over the 390 by 524 canvas', () => {
    const camera = makeCamera({ position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] }, VIEWPORT);
    expect(camera.fov).toBe(30);
    expect(camera.aspect).toBeCloseTo(390 / 524, 12);
  });

  it('puts the point the camera looks at in the middle of the canvas, the standard view lower by its lens drop', () => {
    const camera = makeCamera({ position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] }, VIEWPORT);
    const centre = projectPoint(camera, [0, 1.75, 0], VIEWPORT);
    expect(centre.x).toBeCloseTo(195, 6);
    expect(centre.y).toBeCloseTo(262 + VIEW_DROP.standard, 6);
    for (const view of [VIEWS.dial, VIEWS.source]) expect(projectPoint(makeCamera(view, VIEWPORT), view.lookAt, VIEWPORT).y).toBeCloseTo(262, 6);
  });

  it('moves the lens drop with the camera on every arc between the views, and never scales the picture', () => {
    expect(lensDropOf(VIEWS.standard)).toBe(VIEW_DROP.standard);
    expect(lensDropOf(VIEWS.dial)).toBe(0);
    expect(lensDropOf(VIEWS.source)).toBe(0);
    for (const t of [0.25, 0.5, 0.75]) {
      expect(lensDropOf(arcView(VIEWS.standard, VIEWS.dial, t))).toBeCloseTo(VIEW_DROP.standard * (1 - t), 6);
      expect(lensDropOf(arcView(VIEWS.source, VIEWS.standard, t))).toBeCloseTo(VIEW_DROP.standard * t, 6);
      expect(lensDropOf(arcView(VIEWS.dial, VIEWS.source, t))).toBeCloseTo(0, 6);
    }
    // A pure shift: two points on the door move by the same amount and stay the same distance apart.
    const shifted = makeCamera(VIEWS.standard, VIEWPORT);
    const level = new PerspectiveCamera(30, VIEWPORT.width / VIEWPORT.height, 1, 120);
    level.position.set(...VIEWS.standard.position);
    level.lookAt(...VIEWS.standard.lookAt);
    level.updateMatrixWorld(true);
    level.updateProjectionMatrix();
    for (const point of [[0, 3.76, 0.175], [-1.3, 0, 0.6], [0.7, 2.11, -0.045]] as const) {
      const a = projectPoint(shifted, point, VIEWPORT);
      const b = projectPoint(level, point, VIEWPORT);
      expect(a.x).toBeCloseTo(b.x, 6);
      expect(a.y - b.y).toBeCloseTo(VIEW_DROP.standard, 6);
    }
  });

  // Cook round 34, lead decision: home's picture is the standard view's lifted, a pure shift of the lens.
  it('lifts the standard view by HOME_LIFT at home, as a pure shift, and only on the standard view', () => {
    expect(HOME_VIEW_DROP).toBe(VIEW_DROP.standard - HOME_LIFT);
    expect(lensDropOf(VIEWS.standard, 1)).toBe(HOME_VIEW_DROP);
    expect(lensDropOf(VIEWS.standard, 0.5)).toBeCloseTo((VIEW_DROP.standard + HOME_VIEW_DROP) / 2, 6);
    expect(lensDropOf(VIEWS.dial, 1)).toBe(0);
    expect(lensDropOf(VIEWS.source, 1)).toBe(0);
    for (const t of [0.25, 0.5, 0.75]) expect(lensDropOf(arcView(VIEWS.standard, VIEWS.source, t), 1)).toBeCloseTo(HOME_VIEW_DROP * (1 - t), 6);
    const home = makeCamera(VIEWS.standard, VIEWPORT, 1);
    const standard = makeCamera(VIEWS.standard, VIEWPORT);
    expect(home.fov).toBe(standard.fov);
    for (const point of [[0, 3.76, 0.175], [-1.3, 0, 0.6], [0.7, 2.11, -0.045]] as const) {
      const a = projectPoint(home, point, VIEWPORT);
      const b = projectPoint(standard, point, VIEWPORT);
      expect(a.x).toBeCloseTo(b.x, 6);
      expect(b.y - a.y).toBeCloseTo(HOME_LIFT, 6);
    }
  });

  it('keeps the drop when the canvas is resized and when a stage box frames it', () => {
    const view = VIEWS.standard;
    const camera = makeCamera(view, VIEWPORT);
    frameCamera(camera, { width: 780, height: 1048 }, null);
    expect(projectPoint(camera, view.lookAt, { width: 780, height: 1048 }).y).toBeCloseTo(2 * (262 + VIEW_DROP.standard), 6);
    placeCamera(camera, VIEWS.dial);
    expect(projectPoint(camera, VIEWS.dial.lookAt, { width: 780, height: 1048 }).y).toBeCloseTo(524, 6);
  });

  it('agrees with a pinhole worked by hand: one unit across, at the distance of the target, is the focal length over that distance', () => {
    const view = { position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] } as const;
    const camera = makeCamera(view, VIEWPORT);
    const distance = Math.hypot(3.55 - 1.75, 8.2);
    const focal = 524 / 2 / Math.tan((30 * Math.PI) / 360);
    expect(projectPoint(camera, [1, 1.75, 0], VIEWPORT).x - 195).toBeCloseTo(focal / distance, 6);
  });

  it('boxes a set of points, each at its own depth', () => {
    const camera = makeCamera({ position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] }, VIEWPORT);
    const nearPoint: Vec3 = [1, 1.75, 2];
    const farPoint: Vec3 = [1, 1.75, -2];
    const box = projectBounds(camera, [nearPoint, farPoint, [-1, 1.75, 0]], VIEWPORT);
    expect(box.right).toBeCloseTo(projectPoint(camera, nearPoint, VIEWPORT).x, 9);
    expect(projectPoint(camera, farPoint, VIEWPORT).x).toBeLessThan(box.right - 10);
    expect(box.left).toBeLessThan(195);
    expect(() => projectBounds(camera, [], VIEWPORT)).toThrow(RangeError);
  });

  it('keeps 30 degrees on a wider canvas and opens the lens on a narrower one, so the door is never cut at the sides', () => {
    expect(fitFov({ width: 800, height: 524 })).toBe(30);
    expect(fitFov(VIEWPORT)).toBe(30);
    const narrow = { width: 320, height: 524 };
    expect(fitFov(narrow)).toBeGreaterThan(30);
    const edge = projectPoint(makeCamera({ position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] }, narrow), [1.3, 0.56, 0.6], narrow);
    expect(edge.x).toBeLessThan(narrow.width);
    expect(fitFov({ width: 0, height: 524 })).toBe(30);
  });

  it('shows a full-bleed canvas the same picture inside its stage zone', () => {
    const view = { position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] } as const;
    const full = { width: 390, height: 844 };
    const camera = makeCamera(view, full);
    frameCamera(camera, full, CANVAS);
    const reference = projectPoint(makeCamera(view, VIEWPORT), [0.7, 2.11, -0.045], VIEWPORT);
    const inFull = projectPoint(camera, [0.7, 2.11, -0.045], full);
    expect(inFull.x).toBeCloseTo(reference.x, 6);
    expect(inFull.y).toBeCloseTo(reference.y + CANVAS.top, 6);
  });
});
