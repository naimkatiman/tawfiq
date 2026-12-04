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
import { bezelRelief, inlaidGlyph } from './geometry.stage';
import { extrude } from './extrude';
import { Color } from 'three';
import { BEYOND, BEZEL, BOLT, DIAL_RING, FRAME_FRONT_Z, GLYPH_INLAY, PLINTH, PLINTH_FRONT_Z, ROUNDEL, SPILL, THRESHOLD, TOKEN_LANDED, TOKEN_SEAT } from './dims';
import { BEZEL_CREST, GLAZE, GLYPH_CUT, PALETTE } from './look';
import { FIRE_ATTRIBUTE, type MeshData } from './mesh';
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
    close(frontHeightAt(frame, 0, SPEC.frame.seat.y) ?? Number.NaN, SPEC.frame.depth / 2 - TOKEN_SEAT.capDepth);
    close(frontHeightAt(frame, SPEC.frame.seat.radius - 0.02, SPEC.frame.seat.y) ?? Number.NaN, SPEC.frame.depth / 2 - TOKEN_SEAT.capDepth);
    expect(frontHeightAt(frame, SPEC.frame.seat.radius + 0.06, SPEC.frame.seat.y)).not.toBeNull();
    // Counted above the base blocks: the face itself, which is one loop round the open doorway, and the seat.
    expect(outlineLoopsAt(frame, SPEC.frame.depth / 2, SPEC.baseBlock.height)).toBe(2);
  });

  // Round 16: a lit shallow recess. Round 18: a darker recess with a seam. Round 19, lead decision: a closed lid,
  // the crown's own porcelain, flush, one hairline seam and a tiny lit lip (r18 S06, S06b, F03, strip food-ask).
  it('closes the seat with a flush lid of the crown porcelain, one hairline seam at its edge and a lip leaning out', () => {
    const position = frame.getAttribute('position');
    const color = frame.getAttribute('color');
    const normal = frame.getAttribute('normal');
    const floorZ = SPEC.frame.depth / 2 - TOKEN_SEAT.capDepth;
    expect(TOKEN_SEAT.capDepth).toBeLessThanOrEqual(0.002);
    let [seamCount, lipCount, plain] = [0, 0, Infinity];
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i) - TOKEN_SEAT.x, position.getY(i) - TOKEN_SEAT.y, position.getZ(i)];
      const r = Math.hypot(x, y);
      if (Math.abs(z - floorZ) > 1e-6 || r > TOKEN_SEAT.radius + 1e-6) continue;
      const level = color.getX(i);
      if (Math.abs(r - TOKEN_SEAT.radius) < 1e-6) {
        expect(level).toBeCloseTo(TOKEN_SEAT.seam.level, 6);
        seamCount += 1;
      } else {
        // No shade and no ring of another value: the lid is the porcelain itself.
        plain = Math.min(plain, level);
        if (Math.abs(r - TOKEN_SEAT.radius * TOKEN_SEAT.seam.from) < 1e-6) {
          // The lip's normal leans out toward the rim, so the key lights its own side.
          expect((normal.getX(i) * x + normal.getY(i) * y) / r).toBeGreaterThan(0.2);
          lipCount += 1;
        }
      }
    }
    expect(plain).toBe(1);
    expect(TOKEN_SEAT.capTint).toBe(1);
    expect(seamCount).toBe(TOKEN_SEAT.segments);
    expect(lipCount).toBe(TOKEN_SEAT.segments);
    // A hairline: the seam band is under a twentieth of the lid's radius.
    expect(1 - TOKEN_SEAT.seam.from).toBeLessThan(0.05);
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
  ] as const)('gives the %s roundel a radius of 0.224, a face 0.05 thick and %i inlays', (check, inlays) => {
    const roundel = buildRoundel(check);
    const extent = extentOf(roundel);
    close(extent.max[0], SPEC.roundel.radius);
    close(extent.max[2], SPEC.roundel.thickness);
    expect(outlineLoopsAt(roundel, SPEC.roundel.thickness)).toBe(1 + inlays);
  });

  it.each(['food', 'prayer', 'qibla'] as const)('builds the %s roundel the dims constant asks for, and the round 48 inlay moves no vertex and adds no triangle', (check) => {
    const plain = buildRoundel(check, false);
    const inlaid = buildRoundel(check, true);
    expect(buildRoundel(check).getAttribute('color').array).toEqual(buildRoundel(check, GLYPH_INLAY).getAttribute('color').array);
    expect(triangleTotal(inlaid)).toBe(triangleTotal(plain));
    expect(inlaid.getAttribute('position').array).toEqual(plain.getAttribute('position').array);
    expect(inlaid.getIndex()?.array).toEqual(plain.getIndex()?.array);
    expect(outlineLoopsAt(inlaid, SPEC.roundel.thickness)).toBe(outlineLoopsAt(plain, SPEC.roundel.thickness));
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

describe('the glyph inlay (round 48, variant A, dims GLYPH_INLAY)', () => {
  /** A square cut through a slab, and a floor under it: the same shape `buildRoundel` cuts, made small. */
  const disc: readonly (readonly [number, number])[] = Array.from({ length: 12 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 12;
    return [ROUNDEL.radius * Math.cos(angle), ROUNDEL.radius * Math.sin(angle)] as const;
  });
  const floorZ = ROUNDEL.thickness - ROUNDEL.inlay.depth;
  const floor = extrude({ outline: disc, back: 0, front: floorZ, tints: { front: [0.1, 0.1, 0.1] }, uvTile: 1 });
  const face = extrude({
    outline: disc,
    holes: [[[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]]],
    back: floorZ,
    front: ROUNDEL.thickness,
    holeFrontEdge: { bevel: ROUNDEL.inlay.bevel, segments: ROUNDEL.inlay.bevelSegments },
    capBack: false,
    tints: { holeWall: [0.96, 0.96, 0.96], holeWallDeep: [0.07, 0.07, 0.07] },
    uvTile: 1,
  });
  const [inlaidFloor, inlaidFace] = inlaidGlyph(floor, face);
  const vertices = (mesh: MeshData) =>
    Array.from({ length: mesh.positions.length / 3 }, (_, v) => ({
      position: mesh.positions.slice(v * 3, v * 3 + 3),
      normal: mesh.normals.slice(v * 3, v * 3 + 3),
      color: mesh.colors.slice(v * 3, v * 3 + 3),
    }));

  it('keeps every position, index and uv, and the face and its edge at the outline as they were', () => {
    expect(inlaidFace.positions).toEqual(face.positions);
    expect(inlaidFace.indices).toEqual(face.indices);
    expect(inlaidFace.normals).toEqual(face.normals);
    expect(inlaidFloor.positions).toEqual(floor.positions);
    expect(inlaidFloor.indices).toEqual(floor.indices);
    vertices(face).forEach((vertex, v) => {
      if ((vertex.normal[2] ?? 0) > 0.999) expect(inlaidFace.colors.slice(v * 3, v * 3 + 3)).toEqual(vertex.color);
    });
  });

  it('gives the floor the dome of the face and a deep fill of the disc\'s own neutral, matte under the cut threshold', () => {
    const onFloor = vertices(inlaidFloor).filter((vertex) => Math.abs((vertex.position[2] ?? 0) - floorZ) < 1e-6 && (vertex.normal[2] ?? 0) > 0);
    expect(onFloor.length).toBeGreaterThan(0);
    for (const vertex of onFloor) {
      expect(vertex.color).toEqual([GLYPH_CUT.fill, GLYPH_CUT.fill, GLYPH_CUT.fill]);
      // At the rim the normal leans out as far as the face's dome does there.
      const lean = Math.hypot(vertex.normal[0] ?? 0, vertex.normal[1] ?? 0) / (vertex.normal[2] ?? 1);
      close(lean, ROUNDEL.dome.tilt, 1e-6);
      const out = ((vertex.normal[0] ?? 0) * (vertex.position[0] ?? 0) + (vertex.normal[1] ?? 0) * (vertex.position[1] ?? 0)) / ROUNDEL.radius;
      expect(out).toBeGreaterThan(0);
    }
    expect(GLYPH_CUT.fill).toBeLessThan(GLAZE.cut.full);
    expect(GLYPH_CUT.shadow).toBeLessThan(GLYPH_CUT.fill);
  });

  it('darkens the chamfer that turns from the key (upper left) and lights the one that turns to it (lower right)', () => {
    // The ring of the chamfer under the face's edge, on the cut's top wall (facing down) and bottom wall (facing up).
    const chamfer = vertices(inlaidFace).filter((vertex) => (vertex.normal[2] ?? 0) < 0.999 && (vertex.normal[2] ?? 0) > 0.5 && Math.hypot(vertex.position[0] ?? 0, vertex.position[1] ?? 0) < 0.1);
    const facingDown = chamfer.filter((vertex) => (vertex.normal[1] ?? 0) < -0.5);
    const facingUp = chamfer.filter((vertex) => (vertex.normal[1] ?? 0) > 0.5);
    expect(facingDown.length).toBeGreaterThan(0);
    expect(facingUp.length).toBeGreaterThan(0);
    for (const vertex of facingDown) expect(vertex.color[0]).toBeCloseTo(GLYPH_CUT.shadow, 6);
    for (const vertex of facingUp) expect(vertex.color[0]).toBeCloseTo(GLYPH_CUT.lit, 6);
    // Every channel the same: no hue.
    for (const vertex of chamfer) expect(new Set(vertex.color).size).toBe(1);
  });

  it('meets the floor with the fill at the foot of every wall, so no seam lies round the glyph', () => {
    const foot = vertices(inlaidFace).filter((vertex) => Math.abs((vertex.position[2] ?? 0) - floorZ) < 1e-6 && Math.hypot(vertex.position[0] ?? 0, vertex.position[1] ?? 0) < 0.1);
    expect(foot.length).toBeGreaterThan(0);
    for (const vertex of foot) expect(vertex.color[0]).toBeCloseTo(GLYPH_CUT.fill, 6);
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

  // Round 15: a lit wedge in the notch. Round 18: a pointer turning with the door. Round 19, lead decision: the pointer
  // is gone; the qibla mark is a porcelain notch with thickness, fixed to the world, clearly larger than a tick.
  it('models the qibla notch as a porcelain wedge with thickness, a lit facet and its shadow, pointing at the viewer', () => {
    const ring = buildDialRing();
    const position = ring.getAttribute('position');
    const mark = DIAL_RING.notchMark;
    const tipZ = DIAL_RING.outer + DIAL_RING.notch.depth;
    const all = Array.from({ length: position.count }, (_, i) => i);
    // Its shadow is the first triangle: the wedge on the floor, moved away from the key and toward the viewer.
    expect(albedoAt(ring, 0)[0]).toBeCloseTo(mark.shadow.level, 6);
    expect(position.getZ(2)).toBeCloseTo(tipZ + mark.shadow.dz, 6);
    expect(position.getX(2)).toBeCloseTo(mark.shadow.dx, 6);
    // Its top stands over the bezel, with the lit facet toward the key brighter than the shaded one.
    const top = DIAL_RING.height + mark.height;
    const raised = all.filter((i) => position.getY(i) - position.getY(0) > top - 1e-6);
    const levels = new Set(raised.map((i) => albedoAt(ring, i)[0].toFixed(3)));
    // The two facets of its top and the top edges of its two walls.
    expect([...levels].toSorted()).toEqual([mark.lit, mark.shade, mark.wallLit, mark.wallShade].map((v) => v.toFixed(3)).toSorted());
    expect(mark.lit).toBeGreaterThan(mark.shade);
    // Its side walls run down to the floor: it has thickness.
    const walls = all.filter((i) => [mark.wallLit, mark.wallShade].some((v) => Math.abs(albedoAt(ring, i)[0] - v) < 1e-6));
    expect(Math.min(...walls.map((i) => position.getY(i) - position.getY(0)))).toBeCloseTo(0, 6);
    // Fixed at +z, the viewer's side, its point outside the bezel; far larger than a tick.
    const tip = raised.find((i) => Math.abs(position.getZ(i) - tipZ) < 1e-6);
    expect(tip).toBeDefined();
    expect(position.getX(tip ?? 0)).toBeCloseTo(0, 6);
    expect(2 * mark.baseHalf).toBeGreaterThan(5 * DIAL_RING.ticks.width);
    expect(DIAL_RING.notch.depth + mark.baseInset).toBeGreaterThan(4 * DIAL_RING.ticks.length);
  });

  // Round 19, lead decision: a raised bezel with depth, a lit outer lip and a darker inner groove, not one thin line.
  it('raises the ring as a bezel: a darker groove cut in its top and a lit lip brighter than any other band', () => {
    const ring = buildDialRing();
    const position = ring.getAttribute('position');
    const normal = ring.getAttribute('normal');
    const radiusOf = (i: number): number => Math.hypot(position.getX(i), position.getZ(i));
    const all = Array.from({ length: position.count }, (_, i) => i);
    const floorY = position.getY(0);
    const at = (r: number): readonly number[] => all.filter((i) => Math.abs(radiusOf(i) - r) < 1e-6);
    const height = (r: number): number => position.getY(at(r)[0] ?? 0) - floorY;
    expect(height(DIAL_RING.outer)).toBeCloseTo(DIAL_RING.height, 6);
    const root = DIAL_RING.inner + (DIAL_RING.groove.from + DIAL_RING.groove.to) / 2;
    expect(height(root)).toBeCloseTo(DIAL_RING.height - DIAL_RING.groove.depth, 6);
    const near = (r: number): number => at(r).find((i) => Math.abs(position.getX(i)) < 1e-6 && position.getZ(i) > 0) ?? 0;
    expect(albedoAt(ring, near(root))[0]).toBeCloseTo(DIAL_RING.level.groove, 6);
    // Round 20: the far side of the bezel a step lighter than the near side, its shape the same (dims `DIAL_RING.far`).
    const farthest = (r: number): number => at(r).reduce((best, i) => (position.getZ(i) < position.getZ(best) ? i : best), near(r));
    expect(albedoAt(ring, farthest(DIAL_RING.outer))[0]).toBeGreaterThan(albedoAt(ring, near(DIAL_RING.outer))[0] * 1.5);
    expect(albedoAt(ring, farthest(DIAL_RING.outer))[0]).toBeLessThanOrEqual(albedoAt(ring, near(DIAL_RING.outer))[0] * (1 + DIAL_RING.far.lift) + 1e-9);
    expect(height(DIAL_RING.outer)).toBeCloseTo(position.getY(farthest(DIAL_RING.outer)) - floorY, 9);
    // The lip's normal leans out, toward the viewer on the near side.
    const lip = at(DIAL_RING.outer + DIAL_RING.lip).find((i) => Math.abs(position.getX(i)) < 1e-6) ?? 0;
    expect(normal.getZ(lip)).toBeGreaterThan(0.3);
    const { level } = DIAL_RING;
    expect(level.lip).toBeGreaterThan(Math.max(level.bevel, level.top, level.groove, level.outer, level.tick));
    expect(level.groove).toBeLessThan(level.top / 2);
  });

  // Round 18, lead decision: a tight dark contact shadow round the outside of the ring, in place of a light halo.
  it('lays a dark contact shadow outside the lit lip that falls to nothing', () => {
    const ring = buildDialRing();
    const position = ring.getAttribute('position');
    const color = ring.getAttribute('color');
    const radiusOf = (i: number): number => Math.hypot(position.getX(i), position.getZ(i));
    // Round every column, outside the foot of the bezel's outer wall.
    const outer = DIAL_RING.outer + DIAL_RING.lip + DIAL_RING.wall + DIAL_RING.edge;
    const all = Array.from({ length: position.count }, (_, i) => i);
    const starts = all.filter((i) => Math.abs(radiusOf(i) - outer) < 1e-5);
    // Each column's next vertex is the shadow's far edge.
    const ends = starts.map((i) => i + 1);
    expect(starts.length).toBeGreaterThan(15);
    for (const i of ends) expect(radiusOf(i)).toBeCloseTo(outer + DIAL_RING.shadow.width, 5);
    for (const i of starts) {
      expect(albedoAt(ring, i)[0]).toBeCloseTo(DIAL_RING.shadow.level, 6);
      expect(color.getW(i)).toBeLessThanOrEqual(DIAL_RING.shadow.alpha + 1e-6);
    }
    expect(Math.max(...starts.map((i) => color.getW(i)))).toBeCloseTo(DIAL_RING.shadow.alpha, 6);
    for (const i of ends) expect(color.getW(i)).toBe(0);
    expect(DIAL_RING.shadow.level).toBeLessThan(0.01);
  });

  it('draws every band, the ticks and the notch as neutral greys', () => {
    const ring = buildDialRing();
    for (let i = 0; i < ring.getAttribute('position').count; i += 1) {
      const [r, g, b] = albedoAt(ring, i);
      expect(Math.abs(r - g)).toBeLessThan(1e-6);
      expect(Math.abs(g - b)).toBeLessThan(1e-6);
    }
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
