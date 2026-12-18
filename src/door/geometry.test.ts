/**
 * The built geometry against spec section 4.1. Every expected size, hole count and height
 * below is a number the spec states for the part. They are measured on the triangles the
 * builders return, through `probe.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { BufferAttribute, BufferGeometry } from 'three';
import {
  buildArm,
  buildAstragal,
  buildBeyond,
  buildBlobQuad,
  buildBolt,
  buildSealPin,
  buildDialRing,
  buildFrame,
  buildGrain,
  buildGround,
  buildLeaf,
  buildPlinth,
  buildRoundel,
  buildSill,
  buildSpill,
  buildStars,
  buildSteel,
  buildSteps,
  buildToken,
  mirrorLeaf,
} from './geometry';
import { bezelRelief, dialTopAt, turnDialPointer } from './geometry.stage';
import { Color } from 'three';
import { BEYOND, BEZEL, BOLT, DIAL_INSTRUMENT, DIAL_RING, DIAL_SOLID_FORM, FRAME_FRONT_Z, GROUND, PLINTH, PLINTH_FRONT_Z, ROUNDEL, SOCKET, SPILL, THRESHOLD, TOKEN_LANDED, TOKEN_SEAT } from './dims';
import { BEZEL_CREST, PALETTE } from './look';
import { FIRE_ATTRIBUTE, type MeshData } from './mesh';
import { capTJunctions, extentOf, frontHeightAt, outlineLoopsAt, signedVolume, triangleTotal, trianglesOf } from './probe';

const close = (actual: number, expected: number, tolerance = 1e-3): void => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
};

/** The value of a ring of the token's cup at its point on the key's side of the axis and at the point opposite. */
const ends = (ring: readonly { readonly along: number; readonly value: number }[]): readonly [number, number] => {
  const sorted = ring.toSorted((a, b) => b.along - a.along);
  return [sorted[0]?.value ?? Number.NaN, sorted[sorted.length - 1]?.value ?? Number.NaN];
};

/** Spec 4.1 sizes, world units. */
const SPEC = {
  frame: { halfWidth: 1.1, apex: 3.2, depth: 0.35, seat: { y: 2.88, radius: 0.11 } },
  doorway: { halfWidth: 0.7 },
  baseBlock: { height: 0.12, proud: 0.02 },
  leaf: { width: 0.7, height: 2.5, thickness: 0.08, railProud: 0.024, fieldSunk: 0.012, inset: 0.01 },
  stars: { columns: [0.2, 0.5], rows: [0.22, 0.52, 0.82, 1.42, 1.72], outer: 0.11, ligament: 0.08 },
  lockRail: { from: 0.93, to: 1.31 },
  /* Round 23, lead decision: 0.23 wide, 15% over the spec's 0.2 (dims `BOLT.width`). */
  bolt: { length: 0.82, width: 0.23, depth: 0.16 },
  token: { radius: 0.25, thickness: 0.06, hole: 0.11 },
  plinth: { width: 2.6, height: 0.56, depth: 1.2 },
  roundel: { radius: 0.224, thickness: 0.05 },
  steps: { riser: 0.14, widest: 1.2 },
  /** "About 10,500 triangles": read as within 15 percent. */
  triangles: 10_500 * 1.15,
} as const;

const solids: readonly (readonly [string, () => BufferGeometry])[] = [
  ['frame', buildFrame],
  ['leaf', buildLeaf],
  ['star inlays', buildStars],
  ['astragal', buildAstragal],
  ['bolt', buildBolt],
  ['hollow token', () => buildToken(true)],
  ['solid token', () => buildToken(false)],
  ['arm', buildArm],
  ['steel', buildSteel],
  ['plinth', buildPlinth],
  ['sill', buildSill],
  ['food roundel', () => buildRoundel('food')],
  ['prayer roundel', () => buildRoundel('prayer')],
  ['qibla roundel', () => buildRoundel('qibla')],
  ['two steps', () => buildSteps(2)],
  ['four steps', () => buildSteps(4)],
];

const flats: readonly (readonly [string, () => BufferGeometry])[] = [
  ['ground', buildGround],
  ['dial ring', buildDialRing],
  ['blob', buildBlobQuad],
  ['beyond', buildBeyond],
  ['spill', buildSpill],
];

describe('every geometry', () => {
  it.each([...solids, ...flats])('%s has clean triangles, unit normals and grain coordinates', (_name, build) => {
    const geometry = build();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    expect(position.count).toBeGreaterThan(2);
    expect(normal.count).toBe(position.count);
    expect(geometry.getAttribute('uv').count).toBe(position.count);
    expect(geometry.getAttribute('color').count).toBe(position.count);
    for (let i = 0; i < position.count; i += 1) {
      expect(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i))).toBe(true);
      close(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)), 1, 1e-4);
    }
    const index = geometry.getIndex();
    expect(index).not.toBeNull();
    for (let i = 0; i < (index?.count ?? 0); i += 1) expect(index?.getX(i)).toBeLessThan(position.count);
    const triangles = trianglesOf(geometry);
    expect(triangles.length).toBeGreaterThan(0);
    // No degenerate triangle: none thinner than a millionth of a square unit.
    expect(Math.min(...triangles.map((t) => t.area))).toBeGreaterThan(1e-9);
  });

  it.each(solids)('%s has no corner in the middle of an edge of one of its flat faces', (_name, build) => {
    expect(capTJunctions(build())).toBe(0);
  });

  it.each(solids)('%s is wound to face outward', (_name, build) => {
    expect(signedVolume(build())).toBeGreaterThan(0);
  });

  it.each(solids)('%s is shaded the way it faces: every vertex normal agrees with its triangle', (_name, build) => {
    const geometry = build();
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex();
    trianglesOf(geometry).forEach((triangle, t) => {
      for (let corner = 0; corner < 3; corner += 1) {
        const i = index?.getX(t * 3 + corner) ?? 0;
        const facing = normal.getX(i) * triangle.normal[0] + normal.getY(i) * triangle.normal[1] + normal.getZ(i) * triangle.normal[2];
        expect(facing).toBeGreaterThan(0);
      }
    });
  });

  it('builds the same geometry twice', () => {
    expect([...buildLeaf().getAttribute('position').array]).toEqual([...buildLeaf().getAttribute('position').array]);
  });
});

describe('frame', () => {
  const frame = buildFrame();
  const extent = extentOf(frame);

  it('is 2.2 wide and 3.2 tall, with the base blocks 0.02 proud of it', () => {
    close(extent.max[1], SPEC.frame.apex);
    close(extent.max[0], SPEC.frame.halfWidth + SPEC.baseBlock.proud);
    close(extent.min[0], -(SPEC.frame.halfWidth + SPEC.baseBlock.proud));
    // The front face itself stands at half the depth.
    close(frontHeightAt(frame, 0.95, 1) ?? Number.NaN, SPEC.frame.depth / 2);
    close(extent.max[2], SPEC.frame.depth / 2 + SPEC.baseBlock.proud);
  });

  // Round 13: the threshold is a slate sill (`buildSill`), laid in the plinth and drawn in its material: it carries no glaze and never fires.
  it('leaves the threshold out of the glazed frame and lays it as a sill in the plinth top', () => {
    const position = frame.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      expect(Math.abs(position.getX(i)) <= SPEC.doorway.halfWidth - 1e-6 && position.getY(i) < 0.01).toBe(false);
    }
    expect(frame.getAttribute(FIRE_ATTRIBUTE)).toBeDefined();
    const sill = extentOf(buildSill());
    close(sill.max[0] - sill.min[0], 2 * SPEC.doorway.halfWidth);
    expect(sill.max[1]).toBeGreaterThan(0);
    // Proud of the plinth top by less than the leaves' inset, so they swing clear of it.
    expect(sill.max[1]).toBeLessThan(SPEC.leaf.inset);
    expect(buildSill().getAttribute(FIRE_ATTRIBUTE)).toBeUndefined();
  });

  it('leaves the doorway open and has exactly one hole in its face, the token seat', () => {
    expect(frontHeightAt(frame, 0, 1)).toBeNull();
    // Round 11: the seat is a shallow socket, its floor a little behind the face, not a hole through the frame.
    close(frontHeightAt(frame, 0, SPEC.frame.seat.y) ?? Number.NaN, SPEC.frame.depth / 2 - SOCKET.foot[1]);
    expect(frontHeightAt(frame, SPEC.frame.seat.radius + 0.06, SPEC.frame.seat.y)).not.toBeNull();
    // Counted above the base blocks: the face itself, which is one loop round the open doorway, and the seat.
    expect(outlineLoopsAt(frame, SPEC.frame.depth / 2, SPEC.baseBlock.height)).toBe(2);
  });

  // Cook round 53, from the split test's variant A: the vacated seat is a finished porcelain cup, in round 19's lid's triangles.
  describe('the porcelain cup (round 53)', () => {
    const socket = frame;
    const seat = { x: TOKEN_SEAT.x, y: TOKEN_SEAT.y, r: TOKEN_SEAT.radius };
    const front = SPEC.frame.depth / 2;
    const inCup = (x: number, y: number, z: number): boolean => Math.hypot(x - seat.x, y - seat.y) <= seat.r + 1e-6 && z <= front + 1e-6 && z >= front - SOCKET.foot[1] - 1e-6;

    it('costs the 140 triangles of the lid it replaced: a floor fan and two bands, five a segment', () => {
      const cup = trianglesOf(socket).filter((t) => [t.a, t.b, t.c].every(([x, y, z]) => inCup(x, y, z)));
      expect(cup.length).toBe(TOKEN_SEAT.segments * 5);
      expect(cup.length).toBe(140);
    });

    it('keeps every point of the cup inside the hole, so the seated token covers all of it', () => {
      const position = socket.getAttribute('position');
      for (let i = 0; i < position.count; i += 1) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        // Behind the face, within the cup's depth, near the seat: inside the hole's rim.
        if (z >= front - 1e-6 || z < front - SOCKET.foot[1] - 1e-6 || Math.hypot(x - seat.x, y - seat.y) > seat.r * 1.5) continue;
        expect(Math.hypot(x - seat.x, y - seat.y)).toBeLessThanOrEqual(seat.r + 1e-6);
      }
    });

    /** Every vertex of the cup: its radius off the seat's axis, its depth behind the face, its value and normal. */
    const cupVertices = (): readonly { readonly r: number; readonly depth: number; readonly along: number; readonly value: number; readonly flat: boolean }[] => {
      const position = socket.getAttribute('position');
      const color = socket.getAttribute('color');
      const normal = socket.getAttribute('normal');
      const floorDepth = front - (frontHeightAt(socket, seat.x, seat.y) ?? Number.NaN);
      const [keyX, keyY] = SOCKET.key;
      return Array.from({ length: position.count }, (_, i) => i).flatMap((i) => {
        const [x, y, depth] = [position.getX(i) - seat.x, position.getY(i) - seat.y, front - position.getZ(i)];
        const r = Math.hypot(x, y);
        if (r > seat.r + 1e-6 || depth < -1e-6 || depth > floorDepth + 1e-6) return [];
        // How far round toward the key this vertex stands, from the axis: 1 on the cup's upper left, -1 on its lower right.
        const along = r < 1e-6 ? 0 : (x * keyX + y * keyY) / r;
        return [{ r, depth, along, value: color.getX(i), flat: normal.getZ(i) > 0.999 }];
      });
    };

    it('lays a floor about a third of round 52 deep, the groove between it and the face, the lip at the face', () => {
      const floorDepth = front - (frontHeightAt(socket, seat.x, seat.y) ?? Number.NaN);
      close(front - (frontHeightAt(socket, seat.x + seat.r * 0.35, seat.y) ?? Number.NaN), floorDepth);
      // Round 52's cavity was 0.052 deep; the cup is a shallow seat, not a hole.
      expect(floorDepth).toBeGreaterThan(0.012);
      expect(floorDepth).toBeLessThan(0.024);
      const cup = cupVertices();
      // The lip: every point of the cup at the hole's rim lies on the face.
      const rim = cup.filter((v) => v.r > seat.r - 1e-6);
      expect(rim.length).toBeGreaterThanOrEqual(TOKEN_SEAT.segments);
      for (const v of rim) expect(v.depth).toBeCloseTo(0, 6);
      // The groove: a ring of points under the face and above the floor, inside the rim and outside the floor's edge.
      const groove = cup.filter((v) => v.depth > 1e-6 && v.depth < floorDepth - 1e-6);
      expect(groove.length).toBe(TOKEN_SEAT.segments);
      const floorEdge = Math.max(...cup.filter((v) => v.depth > floorDepth - 1e-6).map((v) => v.r));
      for (const v of groove) expect(v.r > floorEdge && v.r < seat.r).toBe(true);
      // A cup, not a ridge: nothing nearer the axis stands shallower than a point further out.
      for (const inner of cup) for (const outer of cup) if (inner.r < outer.r - 1e-6) expect(inner.depth).toBeGreaterThanOrEqual(outer.depth - 1e-6);
    });

    it('turns its values with the key: the groove darker where it faces it, the foot even, the floor edge darker under the wall turned from it', () => {
      const cup = cupVertices();
      const floorDepth = Math.max(...cup.map((v) => v.depth));
      const [grooveFrom, grooveFacing] = ends(cup.filter((v) => v.depth > 1e-6 && v.depth < floorDepth - 1e-6));
      // The groove on the upper left turns from the key; on the lower right it faces it, and is darker there.
      expect(grooveFacing).toBeLessThan(grooveFrom - 0.1);
      const foot = cup.filter((v) => v.depth > floorDepth - 1e-6 && !v.flat && v.r > 1e-6);
      expect(new Set(foot.map((v) => v.value)).size).toBe(1);
      const [edgeUnderTurned, edgeUnderFacing] = ends(cup.filter((v) => v.depth > floorDepth - 1e-6 && v.flat && v.r > 1e-6));
      expect(edgeUnderTurned).toBeLessThan(edgeUnderFacing);
    });

    it('is porcelain all through: grey, never dark, the floor a step under the face, the walls leaning to the axis', () => {
      const position = socket.getAttribute('position');
      const color = socket.getAttribute('color');
      const normal = socket.getAttribute('normal');
      const floorZ = front - SOCKET.foot[1];
      let [floorMax, darkest, walls] = [-Infinity, Infinity, 0];
      for (let i = 0; i < position.count; i += 1) {
        const [x, y, z] = [position.getX(i) - seat.x, position.getY(i) - seat.y, position.getZ(i)];
        if (Math.hypot(x, y) > seat.r + 1e-6 || z > front + 1e-6 || z < floorZ - 1e-6) continue;
        // Grey: no hue of its own.
        expect(color.getX(i)).toBe(color.getY(i));
        expect(color.getY(i)).toBe(color.getZ(i));
        darkest = Math.min(darkest, color.getX(i));
        if (Math.abs(z - floorZ) < 1e-6 && normal.getZ(i) > 0.999) {
          floorMax = Math.max(floorMax, color.getX(i));
          continue;
        }
        if (Math.hypot(x, y) < 1e-6 || z > front - 1e-6) continue;
        // A wall or the groove: its normal leans toward the axis.
        expect(normal.getX(i) * x + normal.getY(i) * y).toBeLessThan(0);
        walls += 1;
      }
      expect(walls).toBe(TOKEN_SEAT.segments * 2);
      // Round 52's dark floor (0.2) read as a second eye beside the token's bore: nothing here comes near it.
      expect(darkest).toBeGreaterThanOrEqual(0.6);
      expect(floorMax).toBeLessThan(SOCKET.tint.lip);
      expect(floorMax).toBeGreaterThanOrEqual(0.6);
    });
  });

  it('steps the inner order back 0.12 from the face, between the doorway and its 0.10 offset', () => {
    const innerFace = frontHeightAt(frame, SPEC.doorway.halfWidth + 0.05, 1);
    close(innerFace ?? Number.NaN, SPEC.frame.depth / 2 - 0.12);
    expect(frontHeightAt(frame, SPEC.doorway.halfWidth - 0.03, 1)).toBeNull();
  });

  it('carries the fire coordinate of the door, with no baked shade on the frame', () => {
    const fire = frame.getAttribute('firePos');
    const position = frame.getAttribute('position');
    expect(fire.count).toBe(position.count);
    for (let i = 0; i < fire.count; i += 97) {
      close(fire.getX(i), position.getX(i), 1e-6);
      close(fire.getY(i), position.getY(i), 1e-6);
      expect(fire.getZ(i)).toBe(0);
    }
  });
});

describe('leaf', () => {
  const leaf = buildLeaf();
  const extent = extentOf(leaf);
  /** The leaf is built about its hinge edge: x runs from the hinge toward the centre line. */
  const fromCentre = (distance: number): number => SPEC.doorway.halfWidth - SPEC.leaf.inset - distance;

  it('is a half doorway inset 0.01: about 0.7 by 2.5', () => {
    close(extent.min[0], 0);
    close(extent.max[0], SPEC.leaf.width - 2 * SPEC.leaf.inset);
    close(extent.min[1], SPEC.leaf.inset);
    expect(extent.max[1]).toBeGreaterThan(SPEC.leaf.height - 0.03);
    expect(extent.max[1]).toBeLessThan(SPEC.leaf.height);
  });

  /** Height of the front surface above the back of the leaf. */
  const above = (x: number, y: number): number => (frontHeightAt(leaf, x, y) ?? Number.NaN) - extent.min[2];

  it('is 0.08 thick at its face, with the border rail 0.024 proud (round 11) and the star field 0.012 sunk', () => {
    close(above(fromCentre(0.35), 1.12), SPEC.leaf.thickness);
    close(above(0.025, 0.5), SPEC.leaf.thickness + SPEC.leaf.railProud);
    close(above(fromCentre(0.35), 0.37), SPEC.leaf.thickness - SPEC.leaf.fieldSunk);
    // Round 20: the round 19 landing seat is gone, so the border rail is the part that stands furthest off the face.
    close(extent.max[2] - extent.min[2], SPEC.leaf.thickness + SPEC.leaf.railProud);
  });

  // Round 19: a landing seat under the landed token. Round 20, lead decision: removed (r19: "a crescent seam" on every shut door).
  it('carries no landing seat: under the landed token the shut leaf is its plain face', () => {
    const meeting = SPEC.leaf.width - 2 * SPEC.leaf.inset;
    for (const drop of [0.2, 0.3, 0.36]) expect(above(meeting - 0.03, TOKEN_LANDED.y - drop)).toBeLessThan(SPEC.leaf.thickness + SPEC.leaf.railProud + 1e-6);
  });

  it('hinges on the outer edge of its face: the face is the plane it turns in', () => {
    close(frontHeightAt(leaf, fromCentre(0.35), 1.12) ?? Number.NaN, 0);
  });

  it('carries 2 columns of 5 star inlays standing on its solid field, under the rails (round 3: inlays, not piercings)', () => {
    const stars = buildStars();
    const field = extent.min[2] + SPEC.leaf.thickness - SPEC.leaf.fieldSunk;
    for (const column of SPEC.stars.columns) {
      for (const row of SPEC.stars.rows) {
        // The field is whole under every star, and the inlay stands proud of it.
        close(frontHeightAt(leaf, fromCentre(column), row) ?? Number.NaN, field - extent.min[2] - SPEC.leaf.thickness);
        const top = frontHeightAt(stars, fromCentre(column), row) ?? Number.NaN;
        expect(top - (field - extent.min[2] - SPEC.leaf.thickness)).toBeGreaterThan(0.004);
        expect(top).toBeLessThan(SPEC.leaf.railProud);
      }
    }
    // One face for each of the 10 stars, on their tops, and nothing else in the mesh (round 5: no hinge straps).
    const starTop = frontHeightAt(stars, fromCentre(SPEC.stars.columns[0] ?? 0), SPEC.stars.rows[0] ?? 0) ?? Number.NaN;
    expect(outlineLoopsAt(stars, starTop)).toBe(10);
    // Each inlay is a star of the spec's outer radius, and keeps clear of the next one.
    expect(frontHeightAt(stars, fromCentre(SPEC.stars.columns[0]), SPEC.stars.rows[0] + SPEC.stars.outer + 0.005)).toBeNull();
    expect(frontHeightAt(stars, fromCentre(SPEC.stars.columns[0]), (SPEC.stars.rows[0] + SPEC.stars.rows[1]) / 2)).toBeNull();
  });

  it('closes the seam: the astragal reaches past the centre line behind the shut leaves and stays under their head', () => {
    const astragal = buildAstragal();
    const strip = extentOf(astragal);
    // The left leaf's meeting edge is at x 0.68 about its hinge, the centre line at 0.69 and the right leaf's edge at 0.70.
    expect(strip.max[0]).toBeGreaterThan(SPEC.leaf.width + 0.01);
    expect(strip.min[0]).toBeLessThan(SPEC.leaf.width - 2 * SPEC.leaf.inset);
    // Behind the back of the leaf, so the shut right leaf never meets it.
    expect(strip.max[2]).toBeLessThan(extent.min[2]);
    expect(strip.min[1]).toBeLessThanOrEqual(SPEC.leaf.inset + 1e-6);
    expect(strip.max[1]).toBeLessThan(extent.max[1]);
    expect(strip.max[1]).toBeGreaterThan(SPEC.leaf.height - 0.1);
  });

  it('keeps a solid ligament between neighbouring stars and a solid lock rail from 0.93 to 1.31', () => {
    const [near, far] = SPEC.stars.columns;
    // Between two rows 0.30 apart, stars of radius 0.11 leave 0.08.
    for (const column of SPEC.stars.columns) expect(frontHeightAt(leaf, fromCentre(column), 0.37)).not.toBeNull();
    expect(frontHeightAt(leaf, fromCentre((near + far) / 2), 0.52)).not.toBeNull();
    for (const y of [SPEC.lockRail.from + 0.04, 1.12, SPEC.lockRail.to - 0.04]) {
      for (const column of [0.08, ...SPEC.stars.columns, 0.62]) expect(frontHeightAt(leaf, fromCentre(column), y)).not.toBeNull();
    }
  });

  it('marks its vertices for the baked shade and places them in door space', () => {
    const fire = leaf.getAttribute('firePos');
    const position = leaf.getAttribute('position');
    for (let i = 0; i < fire.count; i += 53) {
      expect(fire.getZ(i)).toBe(1);
      // The left leaf: its hinge edge is at -(0.7 - 0.01) in door space.
      close(fire.getX(i), position.getX(i) - (SPEC.doorway.halfWidth - SPEC.leaf.inset), 1e-6);
      close(fire.getY(i), position.getY(i), 1e-6);
    }
  });

  it('shares its triangles with the mirrored leaf, which sits on the other side of the door', () => {
    const right = mirrorLeaf(leaf);
    expect(right.getAttribute('position')).toBe(leaf.getAttribute('position'));
    expect(right.getIndex()).toBe(leaf.getIndex());
    const fire = right.getAttribute('firePos');
    for (let i = 0; i < fire.count; i += 53) {
      close(fire.getX(i), -leaf.getAttribute('firePos').getX(i), 1e-6);
      expect(fire.getX(i)).toBeGreaterThan(0);
    }
  });
});

describe('bolt', () => {
  const extent = extentOf(buildBolt());

  it('is 0.23 wide and 0.16 deep, and reaches 0.82 from its hinge plus the lap over the centre line', () => {
    close(extent.max[0] - extent.min[0], SPEC.bolt.width);
    // Round 12: and the head of a pivot pin on each face (dims BOLT.pin).
    close(extent.max[2] - extent.min[2], SPEC.bolt.depth + 2 * BOLT.pin.proud);
    close(extent.min[1], 0);
    expect(extent.max[1]).toBeGreaterThan(SPEC.bolt.length);
    expect(extent.max[1]).toBeLessThanOrEqual(SPEC.bolt.length + 0.05);
  });

  it('ends in a tongue in the front middle quarter, so two bolts can lap', () => {
    const bolt = buildBolt();
    const tip = trianglesOf(bolt).filter((t) => Math.min(t.a[1], t.b[1], t.c[1]) > SPEC.bolt.length);
    expect(tip.length).toBeGreaterThan(0);
    const depths = tip.flatMap((t) => [t.a[2], t.b[2], t.c[2]]);
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(SPEC.bolt.depth / 2 - 1e-6);
    expect(Math.max(...depths)).toBeLessThanOrEqual((SPEC.bolt.depth * 3) / 4 + 1e-6);
  });

  it('looks the same from its front and its back but for the lap, so the turned right bolt matches the left at rest', () => {
    const bolt = buildBolt();
    const position = bolt.getAttribute('position');
    const outer = (front: boolean): readonly string[] =>
      Array.from({ length: position.count }, (_, i) => i)
        .map((i) => [position.getX(i), position.getY(i), front ? position.getZ(i) : SPEC.bolt.depth - position.getZ(i)] as const)
        .filter(([, , z]) => z > (SPEC.bolt.depth * 3) / 4 + 1e-6)
        .map(([x, y, z]) => `${Math.round(Math.abs(x) * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`);
    expect(new Set(outer(true))).toEqual(new Set(outer(false)));
  });

  it('meets the other bolt on the centre line without overlap: its tenon fills the mortise of the turned one', () => {
    // Per quarter of the depth, back to front: how far the walls of that quarter reach, and
    // how short they stop inside the width of the tenon.
    const quarter = SPEC.bolt.depth / 4;
    const walls = trianglesOf(buildBolt()).filter((t) => Math.abs(t.normal[2]) < 0.5);
    const inQuarter = (q: number) =>
      walls.filter((t) => [t.a, t.b, t.c].every((p) => p[2] >= q * quarter - 1e-6 && p[2] <= (q + 1) * quarter + 1e-6));
    const reach = (q: number): number => Math.max(...inQuarter(q).flatMap((t) => [t.a[1], t.b[1], t.c[1]]));
    const centreStop = (q: number): number =>
      Math.min(...inQuarter(q).flatMap((t) => [t.a, t.b, t.c]).filter((p) => Math.abs(p[0]) <= 0.05 + 1e-6 && p[1] > 0.5).map((p) => p[1]));
    const lap = 0.08;
    close(reach(0), SPEC.bolt.length);
    close(reach(3), SPEC.bolt.length);
    close(reach(2), SPEC.bolt.length + lap / 2);
    close(centreStop(1), SPEC.bolt.length - lap / 2);
    // Down, the left bolt's tenon (third quarter) runs lap/2 past the centre line, and the
    // turned right bolt's third quarter is this bolt's second: it stops lap/2 short of it.
    close(reach(2) - SPEC.bolt.length, SPEC.bolt.length - centreStop(1));
  });
});

describe('token', () => {
  const radial = (geometry: BufferGeometry): readonly number[] => {
    const position = geometry.getAttribute('position');
    return Array.from({ length: position.count }, (_, i) => Math.hypot(position.getX(i), position.getY(i)));
  };

  it.each([true, false])('is a disc of radius 0.25 and thickness 0.06 (hollow: %s)', (hollow) => {
    const extent = extentOf(buildToken(hollow));
    close(extent.max[0], SPEC.token.radius);
    close(extent.min[1], -SPEC.token.radius);
    close(extent.max[2] - extent.min[2], SPEC.token.thickness);
  });

  it('is a washer with a hole of radius 0.11 as a draft, and solid once signed', () => {
    const hollow = buildToken(true);
    const color = hollow.getAttribute('color');
    // The glazed body, without the dark web across its bore.
    const glazed = radial(hollow).filter((_, i) => color.getX(i) === 1);
    close(Math.min(...glazed), SPEC.token.hole);
    expect(Math.min(...radial(buildToken(false)))).toBe(0);
  });

  it('closes the draft bore with a thin web in Inlay at mid-depth, so the hole reads dark whatever is behind it', () => {
    const hollow = buildToken(true);
    const color = hollow.getAttribute('color');
    const position = hollow.getAttribute('position');
    const web = Array.from({ length: position.count }, (_, i) => i).filter((i) => color.getX(i) < 1);
    expect(web.length).toBeGreaterThan(0);
    for (const i of web) {
      expect(Math.hypot(position.getX(i), position.getY(i))).toBeLessThanOrEqual(SPEC.token.hole + 1e-6);
      expect(Math.abs(position.getZ(i))).toBeLessThan(SPEC.token.thickness / 4);
      // Inlay on the token's own albedo: under a tenth of it in every channel.
      expect(Math.max(color.getX(i), color.getY(i), color.getZ(i))).toBeLessThan(0.1);
    }
    expect(frontHeightAt(hollow, 0, 0)).not.toBeNull();
  });
});

describe('plinth, roundels and steps', () => {
  it('makes the plinth 2.6 by 0.56 by 1.2', () => {
    const extent = extentOf(buildPlinth());
    close(extent.max[0] - extent.min[0], SPEC.plinth.width);
    close(extent.min[1], 0);
    // Round 13: the slate sill is laid in the plinth top and stands its 0.006 proud of it.
    close(extent.max[1], SPEC.plinth.height + THRESHOLD.proud);
    close(extent.min[2], -SPEC.plinth.depth / 2);
    // The three bezels stand proud of the front, a little past the face of a standing roundel (round 9).
    expect(extent.max[2]).toBeGreaterThan(SPEC.plinth.depth / 2 + ROUNDEL.proud + ROUNDEL.thickness);
    expect(extent.max[2]).toBeLessThanOrEqual(SPEC.plinth.depth / 2 + BEZEL.height + 1e-6);
  });

  it.each([
    ['food', 5],
    ['prayer', 1],
    ['qibla', 1],
    ['daily', 1],
  ] as const)('gives the %s roundel a radius of 0.224, a face 0.05 thick and %i inlays', (check, inlays) => {
    const roundel = buildRoundel(check);
    const extent = extentOf(roundel);
    close(extent.max[0], SPEC.roundel.radius);
    close(extent.max[2], SPEC.roundel.thickness);
    expect(outlineLoopsAt(roundel, SPEC.roundel.thickness)).toBe(1 + inlays);
  });

  it.each([2, 3, 4] as const)('stacks %i steps with a riser of 0.14, the lowest 1.2 wide', (count) => {
    const extent = extentOf(buildSteps(count));
    close(extent.max[1] - extent.min[1], count * SPEC.steps.riser);
    close(extent.max[0] - extent.min[0], SPEC.steps.widest);
  });

  it('refuses a step count the prayer does not have', () => {
    expect(() => buildSteps(5 as never)).toThrow(RangeError);
    expect(() => buildSteps(1 as never)).toThrow(RangeError);
  });
});

describe('budget', () => {
  it('draws the whole scene in about 10,500 triangles', () => {
    const drawn = [
      buildFrame(),
      buildLeaf(),
      buildLeaf(),
      buildStars(),
      buildStars(),
      buildAstragal(),
      buildBolt(),
      buildBolt(),
      buildSteel(),
      buildArm(),
      buildToken(true),
      buildPlinth(),
      buildRoundel('food'),
      buildRoundel('prayer'),
      buildRoundel('qibla'),
      buildRoundel('daily'),
      buildGround(),
      buildBlobQuad(),
      buildBeyond(),
      buildSpill(),
    ];
    // Round 10: the ring in the floor, drawn only on the dial with a reading. Round 26: the pin through the meeting bars,
    // drawn only on a sealed stop. Round 27: no frame shows both (assembly.ts), so a frame carries the larger of the two.
    const ring = triangleTotal(buildDialRing());
    const pin = triangleTotal(buildSealPin());
    const total = drawn.reduce((sum, geometry) => sum + triangleTotal(geometry), 0) + Math.max(ring, pin);
    expect(total).toBeLessThanOrEqual(SPEC.triangles);
    expect(total).toBeGreaterThan(4000);
  });
});

describe('the dial ring and the spill (round 14)', () => {
  const floor = new Color(PALETTE.ground);
  /** The albedo a vertex renders: its tint on the floor's colour, channel by channel. */
  const albedoAt = (geometry: BufferGeometry, i: number): readonly [number, number, number] => {
    const color = geometry.getAttribute('color');
    return [color.getX(i) * floor.r, color.getY(i) * floor.g, color.getZ(i) * floor.b];
  };

  // Cook round 53, from the split test's variant B: the dial as an instrument the door stands on.
  describe('the instrument (round 53)', () => {
    const ring = buildDialRing();
    const position = ring.getAttribute('position');
    const { inner, outer, ticks, pointer, height } = DIAL_INSTRUMENT;
    const GROUND_Y = GROUND.y + DIAL_RING.lift;

    it('draws every band, mark and the pointer as neutral greys', () => {
      for (let i = 0; i < position.count; i += 1) {
        const [r, g, b] = albedoAt(ring, i);
        expect(Math.abs(r - g)).toBeLessThan(1e-6);
        expect(Math.abs(g - b)).toBeLessThan(1e-6);
      }
    });

    it('stands its rim low round the near side and high round the far side, whole round the circle', () => {
      expect(dialTopAt(0)).toBeCloseTo(height.front, 6);
      expect(dialTopAt(Math.PI)).toBeCloseTo(height.back, 6);
      expect(dialTopAt((height.lowDeg * Math.PI) / 180)).toBeCloseTo(height.front, 6);
      expect(dialTopAt((height.highDeg * Math.PI) / 180)).toBeCloseTo(height.back, 6);
      // A rim point on columns all the way round (dims DIAL_INSTRUMENT.columns).
      for (const deg of [0, 15, 30, 45, 60, 75, 100, 125, 150, 180, 210, 235, 260, 285, 300, 330]) {
        const angle = (deg * Math.PI) / 180;
        const found = Array.from({ length: position.count }, (_, i) => i).some(
          (i) => Math.abs(position.getX(i) - outer * Math.sin(angle)) < 1e-4 && Math.abs(position.getZ(i) - outer * Math.cos(angle)) < 1e-4 && Math.abs(position.getY(i) - GROUND_Y - dialTopAt(angle)) < 1e-3,
        );
        expect(found, `rim at ${deg}`).toBe(true);
      }
      expect(inner - DIAL_INSTRUMENT.innerRun).toBeGreaterThan(Math.hypot(PLINTH.width / 2, PLINTH.depth / 2));
    });

    it('marks its scale with majors at least twice the minors, and the qibla the widest and brightest of all', () => {
      expect(ticks.major.length).toBeGreaterThanOrEqual(2 * ticks.minor.length);
      expect(ticks.major.width).toBeGreaterThan(ticks.minor.width);
      expect(ticks.major.level).toBeGreaterThan(ticks.minor.level);
      expect(DIAL_INSTRUMENT.qibla.width).toBeGreaterThanOrEqual(ticks.minor.width * 2);
      expect(DIAL_INSTRUMENT.qibla.level).toBeGreaterThan(ticks.major.level);
      expect(ticks.major.level).toBeGreaterThan(DIAL_INSTRUMENT.level.top * 10);
      expect(outer - inner).toBeGreaterThan(ticks.major.length + ticks.inset);
    });

    it('turns the pointer with the door: its tip on the door axis at every reading, the rest of the ring left alone', () => {
      const turned = buildDialRing();
      const before = [...turned.getAttribute('position').array];
      const { first, count } = turned.userData.pointer as { first: number; count: number };
      // Facing the viewer the far arc gives way, its height too (tested below); every other coordinate stays.
      const sinks = new Set((turned.userData.far as { indices: readonly number[] }).indices.map((i) => i * 3 + 1));
      for (const deg of [0, 40, -40, 85]) {
        const yaw = (deg * Math.PI) / 180;
        turnDialPointer(turned, yaw);
        const at = turned.getAttribute('position');
        const tips = Array.from({ length: count }, (_, k) => first + k).filter(
          (i) => Math.abs(Math.hypot(at.getX(i), at.getZ(i)) - pointer.tip) < 1e-4,
        );
        expect(tips.length).toBeGreaterThan(0);
        for (const i of tips) {
          expect(at.getX(i)).toBeCloseTo(pointer.tip * Math.sin(yaw), 4);
          expect(at.getZ(i)).toBeCloseTo(pointer.tip * Math.cos(yaw), 4);
        }
        for (let i = 0; i < first * 3; i += 1) if (deg !== 0 || !sinks.has(i)) expect(at.array[i]).toBe(before[i]);
      }
      // At rest nothing is uploaded again.
      const attribute = turned.getAttribute('position') as BufferAttribute;
      const version = attribute.version;
      turnDialPointer(turned, (85 * Math.PI) / 180);
      expect(attribute.version).toBe(version);
    });

    // The ring is drawn front faces only (materials.ts `floor`): a face wound against its normal is culled where it should
    // show.
    it('winds every face of the pointer the way its normals face, at every reading', () => {
      const turned = buildDialRing();
      const index = turned.getIndex();
      const { first, count } = turned.userData.pointer as { first: number; count: number };
      for (const deg of [0, 40, -85, 85]) {
        turnDialPointer(turned, (deg * Math.PI) / 180);
        const normal = turned.getAttribute('normal');
        const triangles = trianglesOf(turned);
        const tint = turned.getAttribute('color');
        let checked = 0;
        let cast = 0;
        triangles.forEach((triangle, t) => {
          const corners = [0, 1, 2].map((corner) => index?.getX(t * 3 + corner) ?? 0);
          if (corners.some((i) => i < first || i >= first + count)) return;
          checked += 1;
          if (corners.some((i) => tint.getW(i) < 1)) cast += 1;
          for (const i of corners) {
            const facing = normal.getX(i) * triangle.normal[0] + normal.getY(i) * triangle.normal[1] + normal.getZ(i) * triangle.normal[2];
            expect(facing, `${deg} degrees, triangle ${t}`).toBeGreaterThan(0);
          }
        });
        // Cook round 60: four facets and four walls of two triangles each, and the shade. Cook round 61: its shade is cast
        // in three pieces.
        expect(checked).toBe(12 + cast);
        expect(cast).toBeGreaterThanOrEqual(6);
      }
    });

    it('lets the far arc give way only while the door faces the viewer, where the doorway shows it', () => {
      const turned = buildDialRing();
      const color = turned.getAttribute('color');
      const far = turned.userData.far as { indices: readonly number[]; alphas: readonly number[] };
      const at = turned.getAttribute('position');
      const heights = [...at.array].filter((_, i) => i % 3 === 1);
      const back = far.indices.filter((i) => at.getZ(i) < -outer + 0.05);
      expect(back.length).toBeGreaterThan(0);
      expect(Math.max(...back.map((i) => at.getY(i)))).toBeGreaterThan(GROUND_Y + height.back / 2);
      turnDialPointer(turned, 0);
      for (const i of back) expect(color.getW(i)).toBe(0);
      // Sunk as well as faded: the ring writes depth, so a wall faded at full height still hid the corridor (r85 S14b).
      for (const i of far.indices) expect(at.getY(i)).toBeCloseTo(GROUND_Y, 6);
      turnDialPointer(turned, (40 * Math.PI) / 180);
      far.indices.forEach((i, k) => expect(color.getW(i)).toBe(far.alphas[k]));
      for (const i of far.indices) expect(at.getY(i)).toBeCloseTo(heights[i] ?? Number.NaN, 6);
    });

    // Cook round 60, promoted in round 61: a solid instrument lying on the ground.
    const radiusOf = (i: number): number => Math.hypot(position.getX(i), position.getZ(i));
    const offOf = (i: number): number => (Math.abs(Math.atan2(position.getX(i), position.getZ(i))) * 180) / Math.PI;
    describe('the solid dial (cook round 60)', () => {
      const foot = DIAL_INSTRUMENT.outer + DIAL_INSTRUMENT.lip + DIAL_INSTRUMENT.outerRun;
      const color = ring.getAttribute('color');
      const { first } = ring.userData.pointer as { first: number; count: number };
      const { skirt } = DIAL_SOLID_FORM;
      const skirtRows = Array.from({ length: first }, (_, i) => i).filter((i) => color.getW(i) < 1 && radiusOf(i) > foot - 1e-6 && Math.abs(position.getY(i) - GROUND_Y) < 1e-6);

      it('lays a soft black shadow on the floor round the housing foot, falling off outward, gone short of the far arc', () => {
        expect(skirtRows.length).toBe(skirt.columnsDeg.length * skirt.rows.length);
        for (const i of skirtRows) {
          expect(albedoAt(ring, i)).toEqual([0, 0, 0]);
          expect(radiusOf(i)).toBeLessThanOrEqual(foot + (skirt.rows.at(-1)?.by ?? 0) + 1e-6);
          expect(offOf(i)).toBeLessThan(DIAL_INSTRUMENT.doorway.fromDeg);
        }
        // Darkest at the foot, nothing at its outer edge, and whole round the near side.
        const front = skirtRows.filter((i) => offOf(i) < 1).toSorted((a, b) => radiusOf(a) - radiusOf(b)).map((i) => color.getW(i));
        expect(front).toEqual(skirt.rows.map(({ alpha }) => expect.closeTo(alpha, 6)));
        for (const i of skirtRows.filter((k) => offOf(k) > skirt.goneByDeg - 1e-6)) expect(color.getW(i)).toBe(0);
      });

      it('runs the qibla mark down the outer wall to the floor, with nothing of the ring drawn whole on the floor past its foot', () => {
        const whole = Array.from({ length: first }, (_, i) => i).filter((i) => color.getW(i) === 1);
        for (const i of whole) expect(radiusOf(i)).toBeLessThan(foot + 0.003);
        const qibla = whole.filter((i) => Math.abs(position.getX(i)) <= DIAL_INSTRUMENT.qibla.width / 2 + 1e-6 && radiusOf(i) > foot - 1e-6 && albedoAt(ring, i)[0] > 0.5);
        expect(Math.min(...qibla.map((i) => position.getY(i)))).toBeCloseTo(GROUND_Y, 6);
      });

      it('shapes the pointer as a raised arrowhead across the rim, lit on one side and shaded on the other, its shade on the rim', () => {
        const fresh = buildDialRing();
        turnDialPointer(fresh, 0);
        const at = fresh.getAttribute('position');
        const tint = fresh.getAttribute('color');
        const needle = Array.from({ length: at.count - first }, (_, k) => first + k);
        const shadeOf = needle.filter((i) => tint.getW(i) < 1);
        const body = needle.filter((i) => tint.getW(i) === 1);
        // Its point on the axis past the rim's lip, its back corners and notch inside the rim, its ridge higher than its edge.
        const zs = body.map((i) => at.getZ(i));
        expect(Math.max(...zs)).toBeCloseTo(pointer.tip, 6);
        expect(pointer.tip).toBeGreaterThan(outer);
        // Cook round 61: its edge falls to `tipHeight` at the point.
        const point = body.filter((k) => Math.abs(at.getZ(k) - pointer.tip) < 1e-6).map((i) => at.getY(i) - GROUND_Y - dialTopAt(0));
        expect(Math.max(...point)).toBeCloseTo(DIAL_SOLID_FORM.needle.tipHeight, 6);
        expect(Math.min(...zs)).toBeCloseTo(pointer.baseFrom, 6);
        expect(DIAL_SOLID_FORM.needle.notch).toBeGreaterThan(pointer.baseFrom);
        expect(Math.max(...body.map((i) => at.getY(i))) - GROUND_Y - dialTopAt(0)).toBeCloseTo(pointer.height + pointer.ridge, 6);
        const values = body.map((i) => albedoAt(fresh, i)[0]);
        expect(Math.max(...values)).toBeCloseTo(pointer.lit, 6);
        expect(pointer.lit).toBeGreaterThanOrEqual(1.8 * pointer.shade);
        // The contact shade lies on the rim's top and nowhere off it. Cook round 61: and on the floor past the outer wall's
        // foot and inside the inner wall's, never under the housing; dark where it meets the needle and clear at its far edge.
        const { innerRun, lip, outerRun } = DIAL_INSTRUMENT;
        const { grounded } = fresh.userData.pointer as { grounded: number };
        const onFloor = shadeOf.filter((i) => at.getY(i) < GROUND_Y + dialTopAt(0) / 2);
        expect(onFloor).toEqual(needle.slice(0, grounded));
        for (const i of onFloor) {
          expect(at.getY(i)).toBeCloseTo(GROUND_Y + 0.004, 6);
          expect(at.getZ(i) >= outer + lip + outerRun - 1e-6 || at.getZ(i) <= inner - innerRun + 1e-6, `floor shade at ${at.getZ(i)}`).toBe(true);
        }
        expect(onFloor.some((i) => at.getZ(i) > outer)).toBe(true);
        expect(onFloor.some((i) => at.getZ(i) < inner)).toBe(true);
        for (const i of shadeOf.filter((k) => !onFloor.includes(k))) {
          expect(at.getZ(i)).toBeGreaterThanOrEqual(inner - 1e-6);
          expect(at.getZ(i)).toBeLessThanOrEqual(outer + 1e-6);
          expect(at.getY(i)).toBeGreaterThan(GROUND_Y + dialTopAt(0));
        }
        for (const i of shadeOf) expect([0, Math.fround(pointer.shadow.alpha)]).toContain(tint.getW(i));
        expect(shadeOf.filter((i) => tint.getW(i) === 0).length).toBeGreaterThan(0);
        // Turned round to the far side the needle rides the higher rim, and its shade on the floor stays on the floor.
        turnDialPointer(fresh, (85 * Math.PI) / 180);
        for (const i of onFloor) expect(at.getY(i)).toBeCloseTo(GROUND_Y + 0.004, 6);
        expect(Math.max(...body.map((i) => at.getY(i))) - GROUND_Y).toBeCloseTo(dialTopAt((85 * Math.PI) / 180) + pointer.height + pointer.ridge, 6);
      });

      // Cook round 61: r76 S14 read the needle as "a flat white triangle": the facet away from the camera had turned its
      // back on it. Each pair of facets now shares its normal, so the scene lights the two alike and the albedo alone
      // splits them by side of the ridge, the same at every reading.
      it('lights the two facets either side of the ridge alike and splits them by albedo alone', () => {
        const fresh = buildDialRing();
        turnDialPointer(fresh, (40 * Math.PI) / 180);
        const tint = fresh.getAttribute('color');
        const normal = fresh.getAttribute('normal');
        const body = Array.from({ length: fresh.getAttribute('position').count - first }, (_, k) => first + k).filter((i) => tint.getW(i) === 1);
        const front = [pointer.lit, pointer.shade].map((level) => body.filter((i) => Math.abs(albedoAt(fresh, i)[0] - level) < 1e-6));
        for (const facet of front) expect(facet.length).toBe(3);
        const [one = 0, other = 0] = front.map((facet) => facet[0] ?? 0);
        const unit = (i: number): readonly number[] => {
          const n = [normal.getX(i), normal.getY(i), normal.getZ(i)];
          const length = Math.hypot(...n);
          return n.map((v) => v / length);
        };
        expect(DIAL_SOLID_FORM.needle.even).toBe(1);
        unit(one).forEach((v, k) => expect(v).toBeCloseTo(unit(other)[k] ?? Number.NaN, 6));
      });

      // Cook round 60 (dims DIAL_SOLID_FORM.culled): faces of the housing turned away from the dial camera (layout.test.ts) are
      // left out to pay for the skirt, the inner wall within `innerWithinDeg` of +z and the outer wall from `outerFromDeg` round. Cook
      // round 61: and the lip from `lipFromDeg` to `lipToDeg` round, to pay for the needle's shade on the floor, only over
      // outer wall left out too and short of the doorway's arc. Counted on the built triangles, band by band, on each span
      // between two columns either side of +z (dims DIAL_INSTRUMENT.columns).
      it('leaves out the inner wall round the near side, the outer wall round the far side and the lip between, nothing else', () => {
        const { innerRun, lip, outerRun, columns, doorway } = DIAL_INSTRUMENT;
        const { culled } = DIAL_SOLID_FORM;
        // Each band by the radii of its two edges (geometry.stage.ts `bandsAt`), and whether it stands on a span lo to hi off +z.
        const bands: readonly (readonly [string, number, number, (lo: number, hi: number) => boolean])[] = [
          ['inner wall', inner - innerRun, inner, (_lo, hi) => hi > culled.innerWithinDeg],
          ['top', inner, outer, () => true],
          ['lip', outer, outer + lip, (lo, hi) => lo < culled.lipFromDeg || hi > culled.lipToDeg],
          ['outer wall', outer + lip, outer + lip + outerRun, (lo) => lo < culled.outerFromDeg],
        ];
        const index = ring.getIndex();
        const built: Record<string, number> = {};
        for (let t = 0; t < (index?.count ?? 0); t += 3) {
          const corners = [0, 1, 2].map((k) => index?.getX(t + k) ?? 0);
          if (corners.some((i) => i >= first)) continue;
          const radii = corners.map(radiusOf);
          const band = bands.find(([, from, to]) => radii.every((r) => Math.min(Math.abs(r - from), Math.abs(r - to)) < 1e-5) && radii.some((r) => Math.abs(r - from) < 1e-5) && radii.some((r) => Math.abs(r - to) < 1e-5));
          if (band === undefined) continue;
          const [lo = Number.NaN, hi = Number.NaN] = [...new Set(corners.map((i) => Math.round(offOf(i) * 100) / 100))].toSorted((a, b) => a - b);
          built[`${band[0]} ${lo} to ${hi}`] = (built[`${band[0]} ${lo} to ${hi}`] ?? 0) + 1;
        }
        // The columns off +z, mirrored either side, so each span drawn is a quad of two triangles on each side.
        const edges = [0];
        for (const { toDeg, stepDeg } of columns) while ((edges.at(-1) ?? 0) + stepDeg <= toDeg + 1e-9) edges.push((edges.at(-1) ?? 0) + stepDeg);
        const spans = edges.slice(1).map((hi, k) => [edges[k] ?? 0, hi] as const);
        const expected: Record<string, number> = {};
        for (const [lo, hi] of spans) for (const [name, , , stands] of bands) if (stands(lo, hi)) expected[`${name} ${lo} to ${hi}`] = 4;
        expect(built).toEqual(expected);
        // Some of each of the three is left out, never the top; the lip only over outer wall left out too, short of the doorway's arc.
        const leftOut = (name: string): readonly (readonly [number, number])[] => spans.filter(([lo, hi]) => built[`${name} ${lo} to ${hi}`] === undefined);
        for (const name of ['inner wall', 'lip', 'outer wall']) expect(leftOut(name).length, name).toBeGreaterThan(0);
        expect(leftOut('top')).toEqual([]);
        for (const [lo, hi] of leftOut('lip')) {
          expect(built[`outer wall ${lo} to ${hi}`], `outer wall under the lip, ${lo} to ${hi}`).toBeUndefined();
          expect(hi).toBeLessThan(doorway.fromDeg);
        }
      });
    });
  });

  it('holds the spill over the band in front of the threshold and lets it fall to nothing at the plinth edge', () => {
    const spill = buildSpill();
    const position = spill.getAttribute('position');
    const color = spill.getAttribute('color');
    const mid = FRAME_FRONT_Z + (PLINTH_FRONT_Z - PLINTH.topBevel - FRAME_FRONT_Z) * SPILL.midAt;
    const alphas = Array.from({ length: position.count }, (_, i) => i).filter((i) => Math.abs(position.getZ(i) - mid) < 1e-6).map((i) => color.getW(i));
    expect(Math.max(...alphas)).toBeCloseTo(SPILL.alphaMid, 6);
    expect(SPILL.alphaMid).toBeGreaterThan(SPILL.alphaNear * SPILL.midAt);
    expect(SPILL.alphaMid).toBeLessThan(SPILL.alphaNear);
  });

});

describe('grain', () => {
  const grain = buildGrain();

  it('is a 256 by 256 data texture for each map, with no color space', () => {
    for (const texture of [grain.roughness, grain.normal]) {
      expect(texture.image.width).toBe(256);
      expect(texture.image.height).toBe(256);
      expect(texture.colorSpace).toBe('');
    }
  });

  it('moves the roughness by 0.06 either side of 0.62 and no further', () => {
    const data = grain.roughness.image.data as Uint8Array;
    const greens = Array.from({ length: 256 * 256 }, (_, i) => (data[i * 4 + 1] ?? 0) / 255);
    // The material carries the top of the range, 0.68, and the map scales it down to 0.56 at most.
    const top = 0.62 + 0.06;
    expect(Math.min(...greens) * top).toBeGreaterThanOrEqual(0.62 - 0.06 - 0.003);
    expect(Math.max(...greens) * top).toBeLessThanOrEqual(top + 1e-9);
    expect(Math.max(...greens) - Math.min(...greens)).toBeGreaterThan(0.05);
  });

  it('tiles without a seam and is the same on every build', () => {
    const data = grain.roughness.image.data as Uint8Array;
    const at = (x: number, y: number): number => data[(y * 256 + x) * 4 + 1] ?? 0;
    let acrossSeam = 0;
    let inside = 0;
    for (let y = 0; y < 256; y += 1) {
      acrossSeam += Math.abs(at(255, y) - at(0, y));
      inside += Math.abs(at(128, y) - at(127, y));
    }
    expect(acrossSeam).toBeLessThan(inside * 2 + 256);
    const head = (data: unknown): readonly number[] => Array.from((data as Uint8Array).subarray(0, 4096));
    expect(head(buildGrain().normal.image.data)).toEqual(head(grain.normal.image.data));
  });
});

// Round 22, lead decision: the corridor's flagstone grid runs on over the threshold, faint (r21 S13, S15).
describe('the fire and grid coordinates of round 22', () => {
  it('reads the flagstone map at the corridor floor\'s own coordinates, so its joints run on from the corridor\'s', () => {
    const spill = buildSpill();
    const position = spill.getAttribute('position');
    const uv = spill.getAttribute('uv');
    for (let i = 0; i < position.count; i += 1) {
      expect(uv.getX(i)).toBeCloseTo(position.getX(i) / (2 * BEYOND.floor.stone.length), 6);
      expect(uv.getY(i)).toBeCloseTo(position.getZ(i) / (2 * BEYOND.floor.stone.depth), 6);
    }
  });

  it('carries the roundel\'s own x and y in its fire coordinate and never the leaf mark', () => {
    const roundel = buildRoundel('food');
    const position = roundel.getAttribute('position');
    const fire = roundel.getAttribute(FIRE_ATTRIBUTE);
    for (let i = 0; i < position.count; i += 1) {
      expect([fire.getX(i), fire.getY(i), fire.getZ(i)]).toEqual([position.getX(i), position.getY(i), 0]);
    }
  });
});

// Round 47: the bezel's lit crest and darker recess are vertex values only, never a position, an index or a triangle.
describe('the bezel relief of round 47', () => {
  it('lights the crest of a bezel toward the key in one neutral albedo and darkens its inner edge to the wall', () => {
    const height = 1;
    const crest = BEZEL.inner + BEZEL.lip;
    const toKey = [-0.57, 0.82].map((v) => (v / Math.hypot(0.57, 0.82)) * crest);
    const lip: MeshData = {
      // On the crest toward the key, on the crest away from it, on the inner edge, and on the outer foot.
      positions: [toKey[0] ?? 0, toKey[1] ?? 0, height, 0, -crest, height, BEZEL.inner, 0, height - BEZEL.lip, 0, BEZEL.outer, 0],
      normals: [0, 0, 1, 0, 0, 1, -1, 0, 0, 0, 1, 0],
      uvs: [0, 0, 0, 0, 0, 0, 0, 0],
      colors: Array.from({ length: 12 }, () => 1),
      indices: [0, 1, 2, 1, 2, 3],
    };
    const lit = bezelRelief(lip, height);
    expect(lit.positions).toEqual(lip.positions);
    expect(lit.normals).toEqual(lip.normals);
    const slate = new Color(PALETTE.plinth);
    const albedo = [0, 1, 2].map((c) => (lit.colors[c] ?? 0) * [slate.r, slate.g, slate.b][c]!);
    for (const channel of albedo) expect(channel).toBeCloseTo(BEZEL_CREST.albedo, 9);
    expect(lit.colors.slice(3, 6)).toEqual([1, 1, 1]);
    expect(lit.colors.slice(6, 9)).toEqual([BEZEL.wallTint, BEZEL.wallTint, BEZEL.wallTint]);
    expect(lit.colors.slice(9)).toEqual([1, 1, 1]);
  });
});
