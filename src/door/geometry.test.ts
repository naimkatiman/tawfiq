/**
 * The built geometry against spec section 4.1. Every expected size, hole count and height
 * below is a number the spec states for the part. They are measured on the triangles the
 * builders return, through `probe.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import {
  buildArm,
  buildAstragal,
  buildBeyond,
  buildBlobQuad,
  buildBolt,
  buildDialPointer,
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
import { Color } from 'three';
import { BEZEL, BOLT, DIAL_RING, FRAME_FRONT_Z, PLINTH, PLINTH_FRONT_Z, ROUNDEL, SPILL, THRESHOLD, TOKEN_SEAT } from './dims';
import { PALETTE } from './look';
import { FIRE_ATTRIBUTE } from './mesh';
import { capTJunctions, extentOf, frontHeightAt, outlineLoopsAt, signedVolume, triangleTotal, trianglesOf } from './probe';

const close = (actual: number, expected: number, tolerance = 1e-3): void => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
};

/** Spec 4.1 sizes, world units. */
const SPEC = {
  frame: { halfWidth: 1.1, apex: 3.2, depth: 0.35, seat: { y: 2.88, radius: 0.11 } },
  doorway: { halfWidth: 0.7 },
  baseBlock: { height: 0.12, proud: 0.02 },
  leaf: { width: 0.7, height: 2.5, thickness: 0.08, railProud: 0.024, fieldSunk: 0.012, inset: 0.01 },
  stars: { columns: [0.2, 0.5], rows: [0.22, 0.52, 0.82, 1.42, 1.72], outer: 0.11, ligament: 0.08 },
  lockRail: { from: 0.93, to: 1.31 },
  bolt: { length: 0.82, width: 0.2, depth: 0.16 },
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
  ['dial pointer', buildDialPointer],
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
    close(frontHeightAt(frame, 0, SPEC.frame.seat.y) ?? Number.NaN, SPEC.frame.depth / 2 - TOKEN_SEAT.capDepth);
    close(frontHeightAt(frame, SPEC.frame.seat.radius - 0.02, SPEC.frame.seat.y) ?? Number.NaN, SPEC.frame.depth / 2 - TOKEN_SEAT.capDepth);
    expect(frontHeightAt(frame, SPEC.frame.seat.radius + 0.06, SPEC.frame.seat.y)).not.toBeNull();
    // Counted above the base blocks: the face itself, which is one loop round the open doorway, and the seat.
    expect(outlineLoopsAt(frame, SPEC.frame.depth / 2, SPEC.baseBlock.height)).toBe(2);
  });

  // Round 16, lead decision: the vacated seat is a lit shallow recess, not a flat grey stain (r15 S06, S22).
  // Round 18, lead decision: a clearly darker recess with a hairline seam round its edge (r17 S06, strip food-ask).
  it('shades the seat floor under the lip on the key side, a darker recess with a hairline seam at its edge', () => {
    const position = frame.getAttribute('position');
    const color = frame.getAttribute('color');
    const floorZ = SPEC.frame.depth / 2 - TOKEN_SEAT.capDepth;
    const key = (TOKEN_SEAT.recess.keyDeg * Math.PI) / 180;
    const shadeRadius = TOKEN_SEAT.radius * TOKEN_SEAT.seam.from;
    let [keySide, farSide, centre, seamMax, seamCount] = [1, 0, 0, 0, 0];
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i) - TOKEN_SEAT.x, position.getY(i) - TOKEN_SEAT.y, position.getZ(i)];
      if (Math.abs(z - floorZ) > 1e-6 || Math.hypot(x, y) > TOKEN_SEAT.radius + 1e-6) continue;
      const level = color.getX(i);
      const r = Math.hypot(x, y);
      if (r < 1e-6) centre = level;
      else if (Math.abs(r - shadeRadius) < 1e-6) {
        const toKey = Math.cos(Math.atan2(y, x) - key);
        if (toKey > 0.95) keySide = Math.min(keySide, level);
        if (toKey < -0.95) farSide = Math.max(farSide, level);
      } else if (Math.abs(r - TOKEN_SEAT.radius) < 1e-6) {
        seamMax = Math.max(seamMax, level);
        seamCount += 1;
      }
    }
    expect(centre).toBeCloseTo(TOKEN_SEAT.capTint, 6);
    // A clearly darker recess than the porcelain round it, never the dark hole of round 12.
    expect(centre).toBeLessThan(0.7);
    expect(centre).toBeGreaterThan(0.4);
    expect(keySide).toBeLessThan(centre * 0.6);
    expect(farSide).toBeGreaterThanOrEqual(centre);
    // The seam: a hairline ring at the edge, darker than any of the floor.
    expect(seamCount).toBe(TOKEN_SEAT.segments);
    expect(seamMax).toBeCloseTo(TOKEN_SEAT.seam.level, 6);
    expect(seamMax).toBeLessThan(keySide);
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
    close(extent.max[2] - extent.min[2], SPEC.leaf.thickness + SPEC.leaf.railProud);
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

  it('is 0.20 wide and 0.16 deep, and reaches 0.82 from its hinge plus the lap over the centre line', () => {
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
      buildGround(),
      // Round 10: the ring in the floor, drawn on the dial.
      buildDialRing(),
      // Round 18: its pointer, turning with the door.
      buildDialPointer(),
      buildBlobQuad(),
      buildBeyond(),
      buildSpill(),
    ];
    const total = drawn.reduce((sum, geometry) => sum + triangleTotal(geometry), 0);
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

  // Round 15, lead decision: a lit pointer, a ridge lit toward the key and shaded away from it, over its contact shadow.
  // Round 18, lead decision: larger, and its own mesh turning with the door, its tip at the point of the ring's notch.
  it('builds the pointer as a porcelain ridge along the door axis, value only, its tip in the notch and its shadow under it', () => {
    const pointer = buildDialPointer();
    const position = pointer.getAttribute('position');
    const color = pointer.getAttribute('color');
    expect(position.count).toBe(9);
    // Its contact shadow first, then the ridge's halves: lit (left, middle, tip) and shaded (middle, right, tip).
    const [left, mid, litTip, mid2, right, tip] = [3, 4, 5, 6, 7, 8];
    const halves = [
      [left, DIAL_RING.inlay.lit],
      [mid, DIAL_RING.inlay.lit],
      [litTip, DIAL_RING.inlay.lit],
      [mid2, DIAL_RING.inlay.shade],
      [right, DIAL_RING.inlay.shade],
      [tip, DIAL_RING.inlay.shade],
    ] as const;
    for (const [i, level] of halves) {
      const [r, g, b] = albedoAt(pointer, i);
      expect([r, g, b].map((v) => v.toFixed(4))).toEqual([level, level, level].map((v) => v.toFixed(4)));
      expect(color.getW(i)).toBe(1);
    }
    expect(DIAL_RING.inlay.lit).toBeGreaterThan(DIAL_RING.inlay.shade);
    expect(position.getX(left)).toBeCloseTo(-DIAL_RING.inlay.baseHalf, 6);
    expect(position.getX(right)).toBeCloseTo(DIAL_RING.inlay.baseHalf, 6);
    expect([position.getX(mid), position.getX(tip), position.getX(litTip)]).toEqual([0, 0, 0]);
    // Along +z, the door's facing: from in front of the plinth out to the point of the notch, inside it.
    expect(position.getZ(left)).toBeGreaterThan(PLINTH_FRONT_Z);
    expect(position.getZ(tip)).toBeLessThan(DIAL_RING.outer + DIAL_RING.notch.depth);
    expect(position.getZ(tip)).toBeGreaterThan(DIAL_RING.outer);
    // Larger than the round 17 wedge, which ran 0.3 from the groove to its tip.
    expect(position.getZ(tip) - position.getZ(left)).toBeGreaterThan(0.45);
    // Before them, its contact shadow: the same wedge, dark, moved away from the key and toward the viewer.
    for (const i of [0, 1, 2]) {
      expect(albedoAt(pointer, i)[0]).toBeCloseTo(DIAL_RING.inlay.shadow.level, 6);
      expect(color.getW(i)).toBeCloseTo(DIAL_RING.inlay.shadow.alpha, 6);
    }
    expect(position.getX(2)).toBeCloseTo(DIAL_RING.inlay.shadow.dx, 6);
    expect(position.getZ(2)).toBeCloseTo(position.getZ(tip) + DIAL_RING.inlay.shadow.dz, 6);
  });

  // Round 18, lead decision: a tight dark contact shadow round the outside of the ring, in place of a light halo.
  it('lays a dark contact shadow outside the lit lip that falls to nothing', () => {
    const ring = buildDialRing();
    const position = ring.getAttribute('position');
    const color = ring.getAttribute('color');
    const radiusOf = (i: number): number => Math.hypot(position.getX(i), position.getZ(i));
    // Round every column outside the notch, where the outer edge is the groove's own.
    const outer = DIAL_RING.outer + DIAL_RING.lip + DIAL_RING.edge;
    const all = Array.from({ length: position.count }, (_, i) => i);
    const starts = all.filter((i) => Math.abs(radiusOf(i) - outer) < 1e-5);
    // Each column's next vertex is the shadow's far edge.
    const ends = starts.map((i) => i + 1);
    expect(starts.length).toBeGreaterThan(20);
    for (const i of ends) expect(radiusOf(i)).toBeCloseTo(outer + DIAL_RING.shadow.width, 5);
    for (const i of starts) {
      expect(albedoAt(ring, i)[0]).toBeCloseTo(DIAL_RING.shadow.level, 6);
      expect(color.getW(i)).toBeLessThanOrEqual(DIAL_RING.shadow.alpha + 1e-6);
    }
    expect(Math.max(...starts.map((i) => color.getW(i)))).toBeCloseTo(DIAL_RING.shadow.alpha, 6);
    for (const i of ends) expect(color.getW(i)).toBe(0);
    expect(DIAL_RING.shadow.level).toBeLessThan(0.01);
  });

  it('draws the lit lip, the bevel and the ticks as neutral greys, the lip brightest', () => {
    const ring = buildDialRing();
    const levels = new Set<string>();
    for (let i = 0; i < ring.getAttribute('position').count; i += 1) {
      const [r, g, b] = albedoAt(ring, i);
      if (r < 0.05) continue;
      expect(Math.abs(r - g)).toBeLessThan(1e-6);
      expect(Math.abs(g - b)).toBeLessThan(1e-6);
      levels.add(r.toFixed(3));
    }
    expect([...levels].toSorted()).toEqual([DIAL_RING.level.tick, DIAL_RING.level.bevel, DIAL_RING.level.lip].map((level) => level.toFixed(3)).toSorted());
    expect(DIAL_RING.level.lip).toBeGreaterThan(Math.max(DIAL_RING.level.tick, DIAL_RING.level.bevel));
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
