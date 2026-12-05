/**
 * The finder's opening (place.ts `finderOpening`, cook round 62) against the door it is drawn under. The opening is a
 * fit in frame px to one render of S02, and nothing else ties it to the 3D door: a retune of the camera, the looking
 * angle or a leaf could move the door and leave the finder's shade where it was (gate G16, from the screens' side).
 *
 * The door S02 draws is built, posed and seen through its own camera as `src/door/layout.test.ts` does it, and every
 * `STEP` px along the opening's edges the door's own edge is found on the line across the finder's. Both of the finder's
 * layers end on its apron (`finderApron`), which the frame and the plinth have to cover all round, its blur with it.
 */
import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CANVAS, CENTRE_X, DOOR, height, width, type Point } from '../contract/stage';
import { applyPose, buildDoorRig, visibleMeshes } from '../door/assembly';
import { makeCamera, projectBounds, projectPoint, worldVertices } from '../door/layout';
import { poseAt } from '../door/poses';
import { extentOf } from '../door/probe';
import { RULESET } from '../ruleset/ruleset';
import { stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { FINDER, finderApron, finderOpening, findsOver } from './place';
import { SCAN } from './targets';

const VIEWPORT = { width: width(CANVAS), height: height(CANVAS) };
/**
 * How far apart the finder's edge and the door's may stand, across the edge, in frame px. Down the right the frame's
 * shadow reaches only 1.5 px inside the finder's edge (`FINDER.shade`: its inset 4 less the key's 2.5), so a leaf's
 * edge that far inside it would hide that shadow.
 */
const SLACK = 1;
/** How far each side of the finder's edge the door's is looked for. */
const REACH = 4;
/** The finder's edges are sampled this many px apart. */
const STEP = 4;
/** How far past its edge a layer's Gaussian blur still darkens the image: three sigmas of the wider one, under 0.2% of its ink. */
const BLUR_REACH = 3 * Math.max(FINDER.window.soft, FINDER.shade.soft);

type Triangle = readonly [Point, Point, Point];
interface Part {
  readonly name: string;
  readonly triangles: readonly Triangle[];
}

const S02 = describeScreen(stateForSlug('food-look'), 'en', RULESET);
// The end pose of S02's door, as a still shows it.
const door = { ...S02.door, from: null };
const rig = buildDoorRig('mid');
const pose = poseAt(door, 0);
applyPose(rig, pose, { tier: 'mid', cameraBehind: door.backing === 'camera', pressed: null });
const camera = makeCamera(pose.camera, VIEWPORT);

/** The solid parts of the posed door as triangles in frame px. The camera image shows through the see-through ones. */
const SEE_THROUGH: readonly Mesh[] = [rig.backing, rig.feedShade, rig.ground, rig.dialRing, rig.blob, rig.beyond, rig.spill, rig.floorSpill];
const PARTS: readonly Part[] = visibleMeshes(rig)
  .filter((mesh) => !SEE_THROUGH.includes(mesh))
  .map((mesh) => {
    const corners = worldVertices(mesh).map((point): Point => {
      const onCanvas = projectPoint(camera, point, VIEWPORT);
      return { x: onCanvas.x + CANVAS.left, y: onCanvas.y + CANVAS.top };
    });
    const index = mesh.geometry.getIndex();
    const corner = (i: number): Point => corners[index === null ? i : index.getX(i)] ?? { x: Number.NaN, y: Number.NaN };
    const count = (index === null ? corners.length : index.count) / 3;
    return { name: mesh.name, triangles: Array.from({ length: count }, (_, t): Triangle => [corner(3 * t), corner(3 * t + 1), corner(3 * t + 2)]) };
  });

const inTriangle = ([a, b, c]: Triangle, point: Point): boolean => {
  const sides = [
    (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x),
    (c.x - b.x) * (point.y - b.y) - (c.y - b.y) * (point.x - b.x),
    (a.x - c.x) * (point.y - c.y) - (a.y - c.y) * (point.x - c.x),
  ];
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
};
/** The part of the door drawn over a point, or null where the camera image shows. */
const partAt = (point: Point): string | null => PARTS.find((part) => part.triangles.some((triangle) => inTriangle(triangle, point)))?.name ?? null;

/** Where the open leaves' free edges end, seen: under it each leaf's foot runs back to its hinge, under the finder's shade. */
const LEAVES_FOOT = Math.min(
  ...[rig.leaves.left, rig.leaves.right].map((leaf) => {
    const mesh = leaf.children[0] as Mesh;
    const { min, max } = extentOf(mesh.geometry);
    return projectBounds(camera, worldVertices(mesh, (x, y) => x >= max[0] - 0.02 && y <= min[1] + 0.02), VIEWPORT).top + CANVAS.top;
  }),
);

interface Crossing {
  /** A point on the finder's edge, and which edge: a side is cut by an open leaf, the arch is the doorway's. */
  readonly at: Point;
  readonly edge: 'side' | 'arch';
  /** How far outside the finder's edge the door's begins, across it; negative inside. Not a number when not found. */
  readonly gap: number;
  /** The part of the door met there, or what was found instead. */
  readonly part: string;
}

/** Halves the way from `REACH` inside the finder's edge, where the camera image shows, to `REACH` outside, where the door is. */
function crossing(at: Point, inward: Point, edge: Crossing['edge']): Crossing {
  const across = (by: number): Point => ({ x: at.x + inward.x * by, y: at.y + inward.y * by });
  if (partAt(across(REACH)) !== null) return { at, edge, gap: Number.NaN, part: `the door covers the opening ${REACH} px inside the finder's edge` };
  if (partAt(across(-REACH)) === null) return { at, edge, gap: Number.NaN, part: `no door within ${REACH} px outside the finder's edge` };
  let [open, shut] = [REACH, -REACH];
  for (let i = 0; i < 24; i += 1) {
    const middle = (open + shut) / 2;
    if (partAt(across(middle)) === null) open = middle;
    else shut = middle;
  }
  return { at, edge, gap: -shut, part: partAt(across(shut)) ?? 'none' };
}

const OPENING = finderOpening();
/** Every `STEP` px along the opening's edges, down to the leaves' feet: its foot lies under the plinth. */
const CROSSINGS: readonly Crossing[] = OPENING.flatMap((from, i) => {
  const to = OPENING[(i + 1) % OPENING.length] ?? from;
  const onFoot = [from, to].filter((point) => point.y === DOOR.doorway.bottom).length;
  if (onFoot === 2) return [];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  // Clockwise on a y-down screen, so inside is to the right of the way round.
  const inward = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
  const count = Math.max(1, Math.round(length / STEP));
  return Array.from({ length: count }, (_, k): Point => ({ x: from.x + ((to.x - from.x) * (k + 0.5)) / count, y: from.y + ((to.y - from.y) * (k + 0.5)) / count }))
    .filter((at) => at.y < LEAVES_FOOT)
    .map((at) => crossing(at, inward, onFoot === 1 ? 'side' : 'arch'));
});

const missesOf = (crossings: readonly Crossing[]): readonly string[] =>
  crossings
    .filter((one) => !(Math.abs(one.gap) <= SLACK))
    .map((one) => {
      const where = `(${one.at.x.toFixed(1)}, ${one.at.y.toFixed(1)})`;
      if (Number.isNaN(one.gap)) return `${where}: ${one.part}`;
      return `${where}: the door's edge (${one.part}) ${Math.abs(one.gap).toFixed(2)} px ${one.gap < 0 ? 'inside' : 'outside'} the finder's`;
    });

describe("the finder's opening against the door S02 draws (cook round 62, G16)", () => {
  it('is drawn over the camera image of the screen whose door stands in the looking stance', () => {
    expect(findsOver(S02.backdrop)).toBe(true);
    expect(door.stance).toEqual({ pose: 'looking', read: 'none' });
  });

  it("runs each side within 1 px of an open leaf's edge, from under the arch down to the leaves' feet", () => {
    const sides = CROSSINGS.filter((one) => one.edge === 'side');
    // Each side is followed from above the scan box down to the leaves' feet, under it.
    expect(LEAVES_FOOT).toBeGreaterThan(SCAN.box.bottom);
    for (const onLeft of [true, false]) {
      const ys = sides.filter((one) => (one.at.x < CENTRE_X) === onLeft).map((one) => one.at.y);
      expect(Math.min(...ys)).toBeLessThan(SCAN.box.top);
      expect(Math.max(...ys)).toBeGreaterThan(LEAVES_FOOT - STEP);
    }
    expect(missesOf(sides)).toEqual([]);
    expect(new Set(sides.map((one) => one.part))).toEqual(new Set(['leaf-left-mesh', 'leaf-right-mesh']));
  });

  it("runs its arch within 1 px of the frame's, from one leaf's edge over the apex to the other's", () => {
    const arch = CROSSINGS.filter((one) => one.edge === 'arch');
    const xs = arch.map((one) => one.at.x);
    expect(Math.min(...xs)).toBeLessThan(SCAN.box.left);
    expect(Math.max(...xs)).toBeGreaterThan(SCAN.box.right);
    expect(xs.some((x) => Math.abs(x - CENTRE_X) < STEP)).toBe(true);
    expect(missesOf(arch)).toEqual([]);
    expect(new Set(arch.map((one) => one.part))).toEqual(new Set(['frame']));
  });

  it('ends both layers under the frame and the plinth: all round the apron, and as far past it as their blur reaches', () => {
    const apron = finderApron();
    const found = apron.flatMap((from, i) => {
      const to = apron[(i + 1) % apron.length] ?? from;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      // Clockwise on a y-down screen, so outside is to the left of the way round.
      const outward = { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
      const count = Math.max(1, Math.round(length / STEP));
      return Array.from({ length: count }, (_, k): Point => ({ x: from.x + ((to.x - from.x) * (k + 0.5)) / count, y: from.y + ((to.y - from.y) * (k + 0.5)) / count }))
        .flatMap((at) => [0, BLUR_REACH].map((by): Point => ({ x: at.x + outward.x * by, y: at.y + outward.y * by })))
        .map((at) => ({ at, part: partAt(at) }));
    });
    const misses = found
      .filter(({ part }) => part !== 'frame' && part !== 'plinth')
      .map(({ at, part }) => `(${at.x.toFixed(1)}, ${at.y.toFixed(1)}): ${part ?? 'the camera image'}`);
    expect(misses).toEqual([]);
    expect(new Set(found.map(({ part }) => part))).toEqual(new Set(['frame', 'plinth']));
  });
});
