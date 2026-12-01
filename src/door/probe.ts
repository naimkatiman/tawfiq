/**
 * Test support: measurements taken from a built geometry, so the geometry tests and the
 * pixel gate judge the triangles that are drawn and not the numbers they were built from.
 * Nothing outside a test imports this file.
 */
import type { BufferGeometry } from 'three';

export interface Triangle {
  readonly a: readonly [number, number, number];
  readonly b: readonly [number, number, number];
  readonly c: readonly [number, number, number];
  /** Geometric normal, unit length, from the winding. */
  readonly normal: readonly [number, number, number];
  readonly area: number;
}

export function trianglesOf(geometry: BufferGeometry): readonly Triangle[] {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (index === null) throw new Error('Geometry has no index');
  const point = (i: number): readonly [number, number, number] => [position.getX(i), position.getY(i), position.getZ(i)];
  const triangles: Triangle[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = point(index.getX(i));
    const b = point(index.getX(i + 1));
    const c = point(index.getX(i + 2));
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const length = Math.hypot(cross[0], cross[1], cross[2]);
    const normal: readonly [number, number, number] = length === 0 ? [0, 0, 0] : [cross[0] / length, cross[1] / length, cross[2] / length];
    triangles.push({ a, b, c, normal, area: length / 2 });
  }
  return triangles;
}

/** Volume enclosed by the triangles, positive when they face outward. */
export function signedVolume(geometry: BufferGeometry): number {
  return trianglesOf(geometry).reduce((sum, { a, b, c }) => {
    const triple = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    return sum + triple / 6;
  }, 0);
}

function inside(px: number, py: number, t: Triangle): boolean {
  const sign = (x1: number, y1: number, x2: number, y2: number): number => (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
  const d1 = sign(t.a[0], t.a[1], t.b[0], t.b[1]);
  const d2 = sign(t.b[0], t.b[1], t.c[0], t.c[1]);
  const d3 = sign(t.c[0], t.c[1], t.a[0], t.a[1]);
  const negative = d1 < 0 || d2 < 0 || d3 < 0;
  const positive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(negative && positive);
}

const FACING_FRONT = 0.999;

/**
 * Height of the front surface above the point (x, y): the largest z of a flat, front-facing
 * triangle that covers it. `null` where the part is pierced, or where only a bevel covers.
 */
export function frontHeightAt(geometry: BufferGeometry, x: number, y: number): number | null {
  let height: number | null = null;
  for (const triangle of trianglesOf(geometry)) {
    if (triangle.normal[2] < FACING_FRONT || !inside(x, y, triangle)) continue;
    if (height === null || triangle.a[2] > height) height = triangle.a[2];
  }
  return height;
}

/**
 * Closed outlines of the flat front-facing surface at one height: 1 for a face with no hole,
 * plus one for each hole through it. Counted from the edges that only one triangle uses.
 */
export function outlineLoopsAt(geometry: BufferGeometry, z: number, above = Number.NEGATIVE_INFINITY): number {
  const tolerance = 1e-5;
  const key = (p: readonly [number, number, number]): string => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
  const uses = new Map<string, number>();
  const edgeKey = (p: readonly [number, number, number], q: readonly [number, number, number]): string => {
    const [first, second] = [key(p), key(q)].sort();
    return `${first}|${second}`;
  };
  for (const t of trianglesOf(geometry)) {
    if (t.normal[2] < FACING_FRONT || Math.abs(t.a[2] - z) > tolerance) continue;
    if (Math.min(t.a[1], t.b[1], t.c[1]) < above) continue;
    for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]] as const) {
      const edge = edgeKey(p, q);
      uses.set(edge, (uses.get(edge) ?? 0) + 1);
    }
  }
  const next = new Map<string, string[]>();
  for (const [edge, count] of uses) {
    if (count !== 1) continue;
    const [p, q] = edge.split('|');
    if (p === undefined || q === undefined) continue;
    next.set(p, [...(next.get(p) ?? []), q]);
    next.set(q, [...(next.get(q) ?? []), p]);
  }
  const seen = new Set<string>();
  let loops = 0;
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    loops += 1;
    const queue = [start];
    while (queue.length > 0) {
      const node = queue.pop();
      if (node === undefined || seen.has(node)) continue;
      seen.add(node);
      queue.push(...(next.get(node) ?? []));
    }
  }
  return loops;
}

/**
 * Corners of a flat face that sit in the middle of another triangle's edge on the same
 * face. Such a corner can open a one-pixel crack along that edge when the face is drawn.
 */
export function capTJunctions(geometry: BufferGeometry): number {
  const caps = trianglesOf(geometry).filter((t) => Math.abs(t.normal[2]) >= FACING_FRONT);
  const levels = new Map<string, Triangle[]>();
  for (const cap of caps) {
    // A front face and a back face at mirrored heights are two faces, so the side is part of the key.
    const level = `${Math.sign(cap.normal[2])}:${Math.round(cap.a[2] * 1e5)}`;
    levels.set(level, [...(levels.get(level) ?? []), cap]);
  }
  let junctions = 0;
  for (const face of levels.values()) {
    const corners = new Map<string, readonly [number, number, number]>();
    for (const t of face) for (const p of [t.a, t.b, t.c]) corners.set(`${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`, p);
    for (const t of face) {
      for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]] as const) {
        const ex = q[0] - p[0];
        const ey = q[1] - p[1];
        const length = Math.hypot(ex, ey);
        for (const corner of corners.values()) {
          const along = ((corner[0] - p[0]) * ex + (corner[1] - p[1]) * ey) / (length * length);
          if (along <= 1e-6 || along >= 1 - 1e-6) continue;
          const off = Math.abs((corner[0] - p[0]) * ey - (corner[1] - p[1]) * ex) / length;
          if (off < 1e-7) junctions += 1;
        }
      }
    }
  }
  return junctions;
}

export interface Extent {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export function extentOf(geometry: BufferGeometry): Extent {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) throw new Error('Geometry has no bounding box');
  return { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] };
}

export const triangleTotal = (geometry: BufferGeometry): number => (geometry.getIndex()?.count ?? 0) / 3;
