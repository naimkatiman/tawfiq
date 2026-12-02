/**
 * Plain triangle data, before it becomes a `BufferGeometry`. Every builder of the door
 * returns one of these, so parts can be placed, mirrored and merged into a single draw call
 * with their normals, grain coordinates and vertex tints intact.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Vector3 } from 'three';

export type Vec2 = readonly [x: number, y: number];
export type Rgb = readonly [r: number, g: number, b: number];

export const WHITE: Rgb = [1, 1, 1];

export interface MeshData {
  /** x, y, z per vertex. */
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  /** Grain coordinates, in tiles. */
  readonly uvs: readonly number[];
  /** Linear multiplier on the material color: an inlay, or the shade of a recess. */
  readonly colors: readonly number[];
  readonly indices: readonly number[];
}

export interface Vertex {
  readonly position: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly uv: Vec2;
  readonly color: Rgb;
}

/** A triangle thinner than this in area is dropped as it is added. */
export const MIN_TRIANGLE_AREA = 1e-10;

/**
 * Collects vertices and triangles for one part. A builder owns its collector, fills it and
 * hands back the frozen result, so nothing outside ever sees a half-built mesh.
 */
export interface MeshCollector {
  readonly add: (vertex: Vertex) => number;
  /** Adds a triangle, wound so it faces the way its vertex normals point. */
  readonly triangle: (a: number, b: number, c: number) => void;
  readonly quad: (a: number, b: number, c: number, d: number) => void;
  readonly finish: () => MeshData;
}

export function collectMesh(): MeshCollector {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const component = (list: readonly number[], vertex: number, offset: number): number => {
    const value = list[vertex * 3 + offset];
    if (value === undefined) throw new RangeError(`Triangle refers to vertex ${vertex}, which was never added`);
    return value;
  };

  const add = (vertex: Vertex): number => {
    positions.push(...vertex.position);
    normals.push(...vertex.normal);
    uvs.push(...vertex.uv);
    colors.push(...vertex.color);
    return positions.length / 3 - 1;
  };

  const triangle = (a: number, b: number, c: number): void => {
    const ax = component(positions, a, 0);
    const ay = component(positions, a, 1);
    const az = component(positions, a, 2);
    const ux = component(positions, b, 0) - ax;
    const uy = component(positions, b, 1) - ay;
    const uz = component(positions, b, 2) - az;
    const vx = component(positions, c, 0) - ax;
    const vy = component(positions, c, 1) - ay;
    const vz = component(positions, c, 2) - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) / 2 < MIN_TRIANGLE_AREA) return;
    const facing =
      nx * (component(normals, a, 0) + component(normals, b, 0) + component(normals, c, 0)) +
      ny * (component(normals, a, 1) + component(normals, b, 1) + component(normals, c, 1)) +
      nz * (component(normals, a, 2) + component(normals, b, 2) + component(normals, c, 2));
    if (facing >= 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  };

  const quad = (a: number, b: number, c: number, d: number): void => {
    triangle(a, b, c);
    triangle(a, c, d);
  };

  return { add, triangle, quad, finish: () => ({ positions, normals, uvs, colors, indices }) };
}

/** Several parts as one mesh, in the order given. */
export function mergeMeshes(parts: readonly MeshData[]): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const part of parts) {
    const base = positions.length / 3;
    positions.push(...part.positions);
    normals.push(...part.normals);
    uvs.push(...part.uvs);
    colors.push(...part.colors);
    for (const index of part.indices) indices.push(index + base);
  }
  return { positions, normals, uvs, colors, indices };
}

/** The mesh moved by a matrix. A mirroring matrix also turns the triangles over, so they still face out. */
export function transformMesh(mesh: MeshData, matrix: Matrix4): MeshData {
  const normalMatrix = new Matrix3().getNormalMatrix(matrix);
  const mirrored = matrix.determinant() < 0;
  const positions: number[] = [];
  const normals: number[] = [];
  const point = new Vector3();
  for (let i = 0; i < mesh.positions.length; i += 3) {
    point.set(mesh.positions[i] ?? 0, mesh.positions[i + 1] ?? 0, mesh.positions[i + 2] ?? 0).applyMatrix4(matrix);
    positions.push(point.x, point.y, point.z);
    point.set(mesh.normals[i] ?? 0, mesh.normals[i + 1] ?? 0, mesh.normals[i + 2] ?? 0).applyMatrix3(normalMatrix).normalize();
    normals.push(point.x, point.y, point.z);
  }
  const indices: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0;
    const b = mesh.indices[i + 1] ?? 0;
    const c = mesh.indices[i + 2] ?? 0;
    if (mirrored) indices.push(a, c, b);
    else indices.push(a, b, c);
  }
  return { positions, normals, uvs: mesh.uvs, colors: mesh.colors, indices };
}

export const translateMesh = (mesh: MeshData, x: number, y: number, z: number): MeshData =>
  transformMesh(mesh, new Matrix4().makeTranslation(x, y, z));

/**
 * Where a vertex sits in door space, for the glaze ramp and the fired fall of value, and whether the baked
 * shade of the doorway may fall on it (1 on a leaf, 0 elsewhere, `UNFIRED_MARK` on a part that never fires). See `fire.ts`.
 */
export type FireCoordinate = (x: number, y: number, z: number) => readonly [x: number, y: number, shade: number];

export const FIRE_ATTRIBUTE = 'firePos';
/** Round 12: the shade mark of a part of the door that never takes a verdict's hue, the threshold (fire.ts). */
export const UNFIRED_MARK = -1;

/** Builds the fire attribute for a mesh: one coordinate per vertex. */
export function fireAttribute(mesh: MeshData, coordinate: FireCoordinate): Float32BufferAttribute {
  const values: number[] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    values.push(...coordinate(mesh.positions[i] ?? 0, mesh.positions[i + 1] ?? 0, mesh.positions[i + 2] ?? 0));
  }
  return new Float32BufferAttribute(values, 3);
}

/** The mesh as a geometry three can draw. `fire` adds the attribute the door material reads. */
export function toGeometry(mesh: MeshData, fire?: FireCoordinate): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(mesh.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(mesh.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(mesh.uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(mesh.colors, 3));
  if (fire !== undefined) geometry.setAttribute(FIRE_ATTRIBUTE, fireAttribute(mesh, fire));
  geometry.setIndex([...mesh.indices]);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
