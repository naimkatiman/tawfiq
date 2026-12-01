/**
 * `projectBounds` and the camera of spec section 4.3, checked against a pinhole worked by
 * hand. The gate that uses them on the built door is `layout.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contract';
import { CANVAS, height, width } from '../contract/stage';
import { fitFov, frameCamera, makeCamera, projectBounds, projectPoint } from './layout';

const VIEWPORT = { width: width(CANVAS), height: height(CANVAS) };

describe('projectBounds and the camera', () => {
  it('uses the lens of section 4.3: 30 degrees over the 390 by 524 canvas', () => {
    const camera = makeCamera({ position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] }, VIEWPORT);
    expect(camera.fov).toBe(30);
    expect(camera.aspect).toBeCloseTo(390 / 524, 12);
  });

  it('puts the point the camera looks at in the middle of the canvas', () => {
    const camera = makeCamera({ position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0] }, VIEWPORT);
    const centre = projectPoint(camera, [0, 1.75, 0], VIEWPORT);
    expect(centre.x).toBeCloseTo(195, 6);
    expect(centre.y).toBeCloseTo(262, 6);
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
