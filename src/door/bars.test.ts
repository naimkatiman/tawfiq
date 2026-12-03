/**
 * Round 26, lead decision: the stop's bars never cross the arch's silhouette. The built door is posed at every
 * 1/120 s step of the stop as the strip shows it, from the held door to rest, both bars at their own angles, and
 * every vertex of both bars is projected through the standard view and kept inside the outline of the frame as seen.
 */
import { describe, expect, it } from 'vitest';
import type { Mesh } from 'three';
import type { Point } from '../contract/stage';
import { applyPose, buildDoorRig } from './assembly';
import { HELD, STOP, traceFrames, travel } from './fixture';
import { makeCamera, projectPoint, worldVertices } from './layout';
import { MOVES } from './motion';

const cross = (o: Point, a: Point, b: Point): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** The convex hull of a set of points on the canvas (Andrew's monotone chain), counter-clockwise on screen axes. */
function hullOf(points: readonly Point[]): readonly Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: readonly Point[]): Point[] => {
    const chain: Point[] = [];
    for (const point of from) {
      while (chain.length >= 2 && cross(chain[chain.length - 2] as Point, chain[chain.length - 1] as Point, point) <= 0) chain.pop();
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** How far a point lies outside a convex hull, in px: negative inside. */
function outsideBy(hull: readonly Point[], point: Point): number {
  return hull.reduce((worst, a, i) => {
    const b = hull[(i + 1) % hull.length] as Point;
    return Math.max(worst, -cross(a, b, point) / Math.hypot(b.x - a.x, b.y - a.y));
  }, -Infinity);
}

describe('the stop bars and the arch silhouette (round 26)', () => {
  it('keeps both bars inside the frame outline, with a pixel to spare, at every step of the stop', () => {
    const rig = buildDoorRig('mid');
    const frameMesh = rig.root.getObjectByName('frame') as Mesh;
    const bars = [rig.bolts.left, rig.bolts.right].map((bolt) => bolt.children[0] as Mesh);
    const frames = traceFrames(travel(HELD, STOP));
    expect(frames.length).toBeGreaterThan(100);
    let worst = -Infinity;
    for (const frame of frames) {
      applyPose(rig, frame.pose, { tier: 'mid', cameraBehind: true, pressed: null, trailBoltDeg: frame.trailDeg });
      const camera = makeCamera(frame.pose.camera);
      // The frame above the plinth top: what stands against the stage as its outline.
      const hull = hullOf(worldVertices(frameMesh, (_x, y) => y >= 0).map((point) => projectPoint(camera, point)));
      for (const point of bars.flatMap((bar) => worldVertices(bar))) worst = Math.max(worst, outsideBy(hull, projectPoint(camera, point)));
    }
    expect(worst).toBeLessThan(-1);
  });

  it('still winds the bars up away from the leaves before they drop', () => {
    const wound = Math.min(...traceFrames(travel(HELD, STOP)).map((frame) => frame.pose.boltDeg));
    expect(wound).toBeLessThan(MOVES.boltBraceDeg * 0.85);
    expect(MOVES.boltBraceDeg).toBeLessThanOrEqual(-8);
  });
});
