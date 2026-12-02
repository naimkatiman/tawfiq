/**
 * A bevelled extrusion with exact normals: a flat outline with holes, pushed along z, with a
 * rounded edge where each cap meets the wall.
 *
 * three's `ExtrudeGeometry` makes the same solid but gives every triangle its own flat
 * normal, so a bevel renders as separate bands and a curved wall as facets. Here the cap
 * keeps a true face normal, each bevel ring carries the normal of the fillet it stands for,
 * and a curve of the outline is shaded as a curve. That is what lets a strip light draw one
 * unbroken line down a bevel (spec section 3.3).
 */
import { ShapeUtils, Vector2 } from 'three';
import { collectMesh, WHITE, type MeshCollector, type MeshData, type Rgb, type Vec2 } from './mesh';
import { clockwise, counterClockwise } from './shapes';

/** How an edge between a cap and the wall is finished. A bevel of zero leaves it square. */
export interface EdgeFinish {
  readonly bevel: number;
  readonly segments: number;
}

export const SQUARE_EDGE: EdgeFinish = { bevel: 0, segments: 0 };

export interface ExtrudeTints {
  readonly front?: Rgb;
  readonly back?: Rgb;
  readonly wall?: Rgb;
  /** Round 12: the outer wall where it meets the back cap. Given, the wall darkens with depth from `wall` to this. */
  readonly wallDeep?: Rgb;
  /** The wall of each hole where it meets the front cap. */
  readonly holeWall?: Rgb;
  /**
   * The wall of each hole where it meets the back cap. Given, the hole wall darkens with
   * depth from `holeWall` to this, the way a pierced or inlaid cut falls into its own shade.
   */
  readonly holeWallDeep?: Rgb;
}

export interface ExtrudeSpec {
  readonly outline: readonly Vec2[];
  readonly holes?: readonly (readonly Vec2[])[];
  /** z of the back cap and of the front cap. */
  readonly back: number;
  readonly front: number;
  readonly frontEdge?: EdgeFinish;
  readonly backEdge?: EdgeFinish;
  readonly holeFrontEdge?: EdgeFinish;
  readonly holeBackEdge?: EdgeFinish;
  /** A cap that lies against another part can be left out. */
  readonly capFront?: boolean;
  readonly capBack?: boolean;
  readonly tints?: ExtrudeTints;
  /** World units per tile of the glaze grain. */
  readonly uvTile: number;
  /** A corner sharper than this keeps a hard edge. A gentler one is shaded as part of a curve. */
  readonly creaseDeg?: number;
  /** How far a bevel may push a sharp corner, as a multiple of the bevel. */
  readonly miterLimit?: number;
  /**
   * The same for the holes. A star's points need the full miter: clamped, the chamfer at each
   * point turns askew and the cut reads as torn rather than cut.
   */
  readonly holeMiterLimit?: number;
}

const DEFAULT_CREASE_DEG = 28;
const DEFAULT_MITER_LIMIT = 1.6;
const QUARTER_TURN = Math.PI / 2;

interface Corner {
  readonly point: Vec2;
  /** Unit step into the material per unit of inset, already scaled for the corner. */
  readonly inward: Vec2;
  /** Normal to use where an edge arrives at this corner, and where one leaves it. */
  readonly arriving: Vec2;
  readonly leaving: Vec2;
  /** Distance along the contour from its first corner. */
  readonly along: number;
  readonly edgeLength: number;
}

/** One ring of the wall: how far it is pulled in, its height, and the tilt of its normal. */
interface Ring {
  readonly inset: number;
  readonly z: number;
  readonly side: number;
  readonly up: number;
}

const unit = (x: number, y: number): Vec2 => {
  const length = Math.hypot(x, y);
  if (length === 0) throw new RangeError('An outline has two corners at the same place');
  return [x / length, y / length];
};

/**
 * The corners of one closed contour. The material lies to the left of the direction of
 * travel, so the outward normal of an edge is the edge turned a quarter to the right.
 */
function cornersOf(contour: readonly Vec2[], creaseDeg: number, miterLimit: number): readonly Corner[] {
  const count = contour.length;
  if (count < 3) throw new RangeError(`An outline needs at least three corners, got ${count}`);
  const at = (i: number): Vec2 => {
    const point = contour[((i % count) + count) % count];
    if (point === undefined) throw new RangeError('Outline index out of range');
    return point;
  };
  const edgeNormal = (i: number): Vec2 => {
    const [x0, y0] = at(i);
    const [x1, y1] = at(i + 1);
    const [dx, dy] = unit(x1 - x0, y1 - y0);
    return [dy, -dx];
  };
  const creaseCos = Math.cos((creaseDeg * Math.PI) / 180);
  let along = 0;
  return contour.map((point, i) => {
    const before = edgeNormal(i - 1);
    const after = edgeNormal(i);
    const turnCos = before[0] * after[0] + before[1] * after[1];
    const sumX = before[0] + after[0];
    const sumY = before[1] + after[1];
    const bisector = Math.hypot(sumX, sumY) < 1e-9 ? before : unit(sumX, sumY);
    const halfCos = Math.max(bisector[0] * before[0] + bisector[1] * before[1], 1 / miterLimit);
    const smooth = turnCos >= creaseCos;
    const [nx, ny] = at(i + 1);
    const edgeLength = Math.hypot(nx - point[0], ny - point[1]);
    const corner: Corner = {
      point,
      inward: [-bisector[0] / halfCos, -bisector[1] / halfCos],
      arriving: smooth ? bisector : before,
      leaving: smooth ? bisector : after,
      along,
      edgeLength,
    };
    along += edgeLength;
    return corner;
  });
}

function ringsOf(front: number, back: number, frontEdge: EdgeFinish, backEdge: EdgeFinish): readonly Ring[] {
  if (front - back < frontEdge.bevel + backEdge.bevel) {
    throw new RangeError(`Extrusion from ${back} to ${front} is thinner than its bevels`);
  }
  const rings: Ring[] = [];
  if (frontEdge.bevel > 0 && frontEdge.segments > 0) {
    for (let k = 0; k <= frontEdge.segments; k += 1) {
      const turn = (k / frontEdge.segments) * QUARTER_TURN;
      rings.push({
        inset: frontEdge.bevel * (1 - Math.sin(turn)),
        z: front - frontEdge.bevel * (1 - Math.cos(turn)),
        side: Math.sin(turn),
        up: Math.cos(turn),
      });
    }
  } else {
    rings.push({ inset: 0, z: front, side: 1, up: 0 });
  }
  if (backEdge.bevel > 0 && backEdge.segments > 0) {
    for (let k = backEdge.segments; k >= 0; k -= 1) {
      const turn = (k / backEdge.segments) * QUARTER_TURN;
      rings.push({
        inset: backEdge.bevel * (1 - Math.sin(turn)),
        z: back + backEdge.bevel * (1 - Math.cos(turn)),
        side: Math.sin(turn),
        up: -Math.cos(turn),
      });
    }
  } else {
    rings.push({ inset: 0, z: back, side: 1, up: 0 });
  }
  return rings;
}

/** A wall tint: one color, or one per ring height. */
type WallTint = Rgb | ((z: number) => Rgb);

/** Linear blend from `front` at the front cap to `back` at the back cap. */
function depthTint(front: Rgb, back: Rgb, frontZ: number, backZ: number): (z: number) => Rgb {
  return (z) => {
    const t = Math.min(1, Math.max(0, (frontZ - z) / (frontZ - backZ)));
    return [front[0] + (back[0] - front[0]) * t, front[1] + (back[1] - front[1]) * t, front[2] + (back[2] - front[2]) * t];
  };
}

function addWall(mesh: MeshCollector, corners: readonly Corner[], rings: readonly Ring[], tint: WallTint, uvTile: number): void {
  const tints = rings.map((ring) => (typeof tint === 'function' ? tint(ring.z) : tint));
  const column = (corner: Corner, normal: Vec2, along: number): readonly number[] =>
    rings.map((ring, r) => {
      const length = Math.hypot(normal[0] * ring.side, normal[1] * ring.side, ring.up);
      return mesh.add({
        position: [corner.point[0] + corner.inward[0] * ring.inset, corner.point[1] + corner.inward[1] * ring.inset, ring.z],
        normal: [(normal[0] * ring.side) / length, (normal[1] * ring.side) / length, ring.up / length],
        uv: [along / uvTile, ring.z / uvTile],
        color: tints[r] ?? WHITE,
      });
    });
  corners.forEach((corner, i) => {
    const next = corners[(i + 1) % corners.length];
    if (next === undefined) return;
    const start = column(corner, corner.leaving, corner.along);
    const end = column(next, next.arriving, corner.along + corner.edgeLength);
    for (let r = 0; r + 1 < rings.length; r += 1) {
      const a = start[r];
      const b = end[r];
      const c = end[r + 1];
      const d = start[r + 1];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      mesh.quad(a, b, c, d);
    }
  });
}

function addCap(
  mesh: MeshCollector,
  contours: readonly (readonly Corner[])[],
  insets: readonly number[],
  z: number,
  facing: 1 | -1,
  tint: Rgb,
  uvTile: number,
): void {
  const rings = contours.map((corners, c) =>
    corners.map((corner) => {
      const inset = insets[c] ?? 0;
      return new Vector2(corner.point[0] + corner.inward[0] * inset, corner.point[1] + corner.inward[1] * inset);
    }),
  );
  const [outline, ...holes] = rings;
  if (outline === undefined) return;
  const flat = rings.flat();
  const indices = flat.map((point) =>
    mesh.add({ position: [point.x, point.y, z], normal: [0, 0, facing], uv: [point.x / uvTile, point.y / uvTile], color: tint }),
  );
  // triangulateShape drops a repeated end point from the arrays it is given, so it gets copies.
  const faces = ShapeUtils.triangulateShape([...outline], holes.map((hole) => [...hole]));
  for (const face of faces) {
    const a = indices[face[0] ?? -1];
    const b = indices[face[1] ?? -1];
    const c = indices[face[2] ?? -1];
    if (a === undefined || b === undefined || c === undefined) continue;
    mesh.triangle(a, b, c);
  }
}

/** The solid between `back` and `front` under an outline, as triangles with normals, grain coordinates and tints. */
export function extrude(spec: ExtrudeSpec): MeshData {
  const crease = spec.creaseDeg ?? DEFAULT_CREASE_DEG;
  const miter = spec.miterLimit ?? DEFAULT_MITER_LIMIT;
  const frontEdge = spec.frontEdge ?? SQUARE_EDGE;
  const backEdge = spec.backEdge ?? SQUARE_EDGE;
  const holeFrontEdge = spec.holeFrontEdge ?? SQUARE_EDGE;
  const holeBackEdge = spec.holeBackEdge ?? SQUARE_EDGE;
  const tints = spec.tints ?? {};

  const outline = cornersOf(counterClockwise(spec.outline), crease, miter);
  // A hole runs the other way round, so the same rule puts its material on the left as well.
  const holes = (spec.holes ?? []).map((hole) => cornersOf(clockwise(hole), crease, spec.holeMiterLimit ?? miter));

  const mesh = collectMesh();
  const wall = tints.wall ?? WHITE;
  const wallTint = tints.wallDeep === undefined ? wall : depthTint(wall, tints.wallDeep, spec.front, spec.back);
  addWall(mesh, outline, ringsOf(spec.front, spec.back, frontEdge, backEdge), wallTint, spec.uvTile);
  const holeRings = ringsOf(spec.front, spec.back, holeFrontEdge, holeBackEdge);
  const holeWall = tints.holeWall ?? tints.wall ?? WHITE;
  const holeTint = tints.holeWallDeep === undefined ? holeWall : depthTint(holeWall, tints.holeWallDeep, spec.front, spec.back);
  for (const hole of holes) addWall(mesh, hole, holeRings, holeTint, spec.uvTile);

  const contours = [outline, ...holes];
  if (spec.capFront ?? true) {
    const insets = [frontEdge.bevel, ...holes.map(() => holeFrontEdge.bevel)];
    addCap(mesh, contours, insets, spec.front, 1, tints.front ?? WHITE, spec.uvTile);
  }
  if (spec.capBack ?? true) {
    const insets = [backEdge.bevel, ...holes.map(() => holeBackEdge.bevel)];
    addCap(mesh, contours, insets, spec.back, -1, tints.back ?? WHITE, spec.uvTile);
  }
  return mesh.finish();
}
