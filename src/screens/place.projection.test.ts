/**
 * The finder's opening (place.ts `finderOpening`, cook round 62) against the door it is drawn under. The opening is a
 * fit in frame px to one render of S02, and nothing else ties it to the 3D door: a retune of the camera, the looking
 * angle or a leaf could move the door and leave the finder's shade where it was (gate G16, from the screens' side).
 *
 * The door S02 draws is built, posed and seen through its own camera as `src/door/layout.test.ts` does it, and every
 * `STEP` px along the opening's edges the door's own edge is found on the line across the finder's. Both of the finder's
 * layers end on its apron (`finderApron`), which the frame and the plinth have to cover all round, its blur with it.
 */
import type { Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { DoorSetting, DoorStance, DoorState } from '../contract';
import { CANVAS, CENTRE_X, DOOR, height, width, type Point } from '../contract/stage';
import { applyPose, buildDoorRig, visibleMeshes } from '../door/assembly';
import { makeCamera, projectBounds, projectPoint, worldVertices } from '../door/layout';
import { LEAF_DEG, SPRINGS } from '../door/motion';
import { poseAt } from '../door/poses';
import { extentOf } from '../door/probe';
import { RULESET } from '../ruleset/ruleset';
import { stateForSlug } from '../shot/fixtures';
import { describeScreen } from './model';
import { FINDER, SCAN_SHOW, finderApron, finderOpening, findsOver, leafEdgeAt } from './place';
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

/*
 * Cook round 64. The corners against the open door: the leaves' edges the corners' clip is timed by (place.ts
 * `leafEdgeAt`), and the clip itself against the leaves as the door's own motion moves them (`poseAt`, the semi-implicit
 * springs of src/door/motion.ts at 1/120 s steps).
 */
const under = (object: Object3D | null, root: Object3D): boolean => object !== null && (object === root || under(object.parent, root));

/** The open leaves' triangles in frame px with the leaves at `deg`, the rest of S02's end pose kept. */
function leavesAt(deg: number): readonly Triangle[] {
  applyPose(rig, { ...pose, leafDeg: deg }, { tier: 'mid', cameraBehind: true, pressed: null });
  const triangles = visibleMeshes(rig)
    .filter((mesh) => under(mesh, rig.leaves.left) || under(mesh, rig.leaves.right))
    .flatMap((mesh) => {
      const points = worldVertices(mesh).map((point): Point => {
        const onCanvas = projectPoint(camera, point, VIEWPORT);
        return { x: onCanvas.x + CANVAS.left, y: onCanvas.y + CANVAS.top };
      });
      const index = mesh.geometry.getIndex();
      const corner = (i: number): Point => points[index === null ? i : index.getX(i)] ?? { x: Number.NaN, y: Number.NaN };
      const count = (index === null ? points.length : index.count) / 3;
      return Array.from({ length: count }, (_, t): Triangle => [corner(3 * t), corner(3 * t + 1), corner(3 * t + 2)]);
    });
  applyPose(rig, pose, { tier: 'mid', cameraBehind: door.backing === 'camera', pressed: null });
  return triangles;
}

/** From the axis out, how far the first leaf point stands at height `y` on one side, to a hundredth of a px; 0 where the leaves meet. */
function leafGap(triangles: readonly Triangle[], y: number, side: -1 | 1): number {
  const covered = (d: number): boolean => triangles.some((triangle) => inTriangle(triangle, { x: CENTRE_X + side * d, y }));
  if (covered(0)) return 0;
  let d = 0;
  while (d < 90 && !covered(d + 0.5)) d += 0.5;
  let [open, shut] = [d, d + 0.5];
  while (shut - open > 0.01) {
    const middle = (open + shut) / 2;
    if (covered(middle)) shut = middle;
    else open = middle;
  }
  return open;
}

/** The corners' ink from the axis out: their outer edge, and its run along each edge, their reach. */
const CORNERS_OUT = CENTRE_X - SCAN.box.left;
const CORNERS_REACH = SCAN.arm + SCAN.stroke;
const FRAME_MS = 1000 / 60;

describe('the scan corners behind the leaves (cook round 64, round 62 review M2)', () => {
  // Every degree from where the leaves part to their stop: each projection of the leaves is a few tens of ms, so the
  // run is given time for a full suite's load.
  it('times its clip by where the leaves stand at each angle, to a tenth of a px, never outside them', () => {
    const heights = [SCAN.box.top, (SCAN.box.top + SCAN.box.bottom) / 2, SCAN.box.bottom];
    for (let deg = 36; deg <= 89.5; deg += deg < 89 ? 1 : 0.5) {
      const triangles = leavesAt(deg);
      const nearest = Math.min(...heights.flatMap((y) => [leafGap(triangles, y, -1), leafGap(triangles, y, 1)]));
      expect(Math.abs(leafEdgeAt(deg) - nearest), `${deg} degrees`).toBeLessThanOrEqual(0.1);
    }
  }, 60_000);

  // Each move that can show or hide the corners, as the door runs it from its settled origin, frame by frame. The door
  // starts its move on the first frame it draws after the change and the corners' transition on the first style pass
  // after it, which is that frame or, when the change lands after the canvas has drawn, the one before: so each move is
  // also checked with the corners a frame further along than the door. The door's first frame draws one step of its
  // move (door spring.ts `FIRST_FRAME_S`), so each is checked with the door a step further along than the corners too.
  const S02_FIRST = describeScreen({ ...stateForSlug('food-look'), phase: { at: 'foodLook', read: 'first', fresh: true } }, 'en', RULESET).door;
  const origin = (stance: DoorStance): DoorSetting => ({ ...S02.door, stance });
  const leaving = (state: Parameters<typeof describeScreen>[0]): DoorState => ({ ...describeScreen(state, 'en', RULESET).door, from: S02.door });
  const moves: readonly { readonly name: string; readonly door: DoorState; readonly clip: 'wipe' | 'reveal' }[] = [
    { name: 'a first read, from the settled looking stance', door: { ...S02_FIRST, from: S02.door }, clip: 'wipe' },
    // The screen leaving with its door on the way (styles/frame.css, `.is-leaving`): to the number (held), Home (rest) and,
    // when the camera fails under the person, to the shut door of S17.
    { name: 'the way to the number, the door to held', door: leaving({ ...stateForSlug('food-look'), phase: { at: 'foodType', invalid: false } }), clip: 'wipe' },
    { name: 'the way Home, the door to rest', door: leaving(stateForSlug('home')), clip: 'wipe' },
    { name: 'the camera failing, the door shut (S17)', door: leaving(stateForSlug('denied')), clip: 'wipe' },
    { name: 'the arrival from rest (Home)', door: S02.door, clip: 'reveal' },
    { name: 'the arrival from held (back from the number)', door: { ...S02.door, from: origin({ pose: 'held' }) }, clip: 'reveal' },
    { name: 'the arrival from shut', door: { ...S02.door, from: origin({ pose: 'shut' }) }, clip: 'reveal' },
    { name: 'a lost read, from 40 back to 88', door: { ...S02.door, from: S02_FIRST }, clip: 'reveal' },
  ];
  const BOX_WIDTH = SCAN.box.right - SCAN.box.left;
  /** How far out of the axis the corners' ink still shows at a time into their run, or null when the clip has them all. */
  const shown = (clip: 'wipe' | 'reveal', ms: number): number | null => {
    const run = clip === 'wipe' ? SCAN_SHOW.wipe.at(ms) : 1 - SCAN_SHOW.reveal.at(ms);
    const inset = SCAN_SHOW.closed * BOX_WIDTH * run;
    return inset >= CORNERS_REACH - 1e-9 ? null : CORNERS_OUT - inset;
  };

  for (const move of moves) {
    it(`never draws a corner over a leaf through ${move.name}`, () => {
      expect(move.door.arrival).toBe('travel');
      const misses: string[] = [];
      for (let step = 0; step <= 72; step += 1) {
        const ms = (step * 1000) / 120;
        const ink = shown(move.clip, ms);
        if (ink === null) continue;
        for (const behind of [0, FRAME_MS, -FRAME_MS / 2]) {
          const edge = leafEdgeAt(poseAt(move.door, Math.max(0, ms - behind)).leafDeg);
          // The table stands within a tenth of a px of the posed leaves (the test above), so the ink keeps that much clear.
          if (!(ink <= edge - 0.1)) misses.push(`${ms.toFixed(1)} ms (door ${behind === 0 ? 'in step' : behind > 0 ? 'a frame behind' : 'a step ahead'}): ink to ${ink.toFixed(2)} px, leaf edge ${edge.toFixed(2)} px`);
        }
      }
      expect(misses).toEqual([]);
    });
  }

  it('hides the corners for good on a first read and shows them whole once the door looks again', () => {
    const settled = 600;
    expect(shown('wipe', settled)).toBeNull();
    expect(shown('reveal', settled)).toBe(CORNERS_OUT);
    expect(poseAt({ ...S02_FIRST, from: S02.door }, settled).leafDeg).toBeCloseTo(LEAF_DEG.firstRead, 1);
    // The clip is timed on the door's own springs: the first read's seat and the looking stance's swing.
    expect([SPRINGS.seat, SPRINGS.swing]).toEqual([
      { response: 0.22, zeta: 1 },
      { response: 0.38, zeta: 1 },
    ]);
    expect([LEAF_DEG.looking, LEAF_DEG.firstRead]).toEqual([88, 40]);
  });
});
