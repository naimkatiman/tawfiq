/**
 * Solids of revolution about the z axis, with a normal for every point of the profile: the
 * token, the pins and the roundel bezels. A profile point on the axis becomes a pole, closed
 * with single triangles, so no zero-area triangle is left there.
 */
import { collectMesh, WHITE, type MeshData, type Rgb } from './mesh';

export interface ProfilePoint {
  readonly r: number;
  readonly z: number;
  /** Normal in the profile plane: its radial and its axial part. */
  readonly nr: number;
  readonly nz: number;
}

export interface RevolveOptions {
  readonly segments: number;
  readonly uvTile: number;
  readonly tint?: Rgb;
  /** Joins the last profile point back to the first: a ring-shaped cross-section. */
  readonly closed?: boolean;
}

const TAU = Math.PI * 2;
const QUARTER_TURN = Math.PI / 2;

export function revolve(profile: readonly ProfilePoint[], options: RevolveOptions): MeshData {
  if (profile.length < 2) throw new RangeError(`A profile needs at least two points, got ${profile.length}`);
  if (options.segments < 3) throw new RangeError(`A revolve needs at least three segments, got ${options.segments}`);
  const mesh = collectMesh();
  const tint = options.tint ?? WHITE;
  const widest = Math.max(...profile.map((point) => point.r));
  const path = options.closed === true ? [...profile, ...profile.slice(0, 1)] : profile;
  let along = 0;
  const lengths = path.map((point, j) => {
    const before = path[j - 1];
    if (before !== undefined) along += Math.hypot(point.r - before.r, point.z - before.z);
    return along;
  });

  const columns: number[][] = [];
  for (let i = 0; i <= options.segments; i += 1) {
    const angle = (TAU * i) / options.segments;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    columns.push(
      path.map((point, j) => {
        const length = Math.hypot(point.nr, point.nz);
        if (length === 0) throw new RangeError('A profile point has no normal');
        return mesh.add({
          position: [point.r * cos, point.r * sin, point.z],
          normal: [(point.nr / length) * cos, (point.nr / length) * sin, point.nz / length],
          uv: [(angle * widest) / options.uvTile, (lengths[j] ?? 0) / options.uvTile],
          color: tint,
        });
      }),
    );
  }
  for (let i = 0; i < options.segments; i += 1) {
    const here = columns[i];
    const there = columns[i + 1];
    if (here === undefined || there === undefined) continue;
    for (let j = 0; j + 1 < path.length; j += 1) {
      const a = here[j];
      const b = there[j];
      const c = there[j + 1];
      const d = here[j + 1];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      // At a pole one of the two triangles has no area, and the collector drops it.
      mesh.quad(a, b, c, d);
    }
  }
  return mesh.finish();
}

/** Points on a quarter-round fillet, from one angle to another, in the profile plane. */
function fillet(cr: number, cz: number, radius: number, from: number, to: number, segments: number): readonly ProfilePoint[] {
  const points: ProfilePoint[] = [];
  for (let k = 0; k <= segments; k += 1) {
    const angle = from + ((to - from) * k) / segments;
    points.push({ r: cr + radius * Math.cos(angle), z: cz + radius * Math.sin(angle), nr: Math.cos(angle), nz: Math.sin(angle) });
  }
  return points;
}

export interface DiscSpec {
  readonly radius: number;
  readonly thickness: number;
  readonly fillet: number;
  readonly filletSegments: number;
  /** How much the front face rises from its edge to its centre. */
  readonly dome: number;
  readonly domeSegments: number;
  /** A washer when given: the radius of the hole and the fillet of its edges. */
  readonly hole?: { readonly radius: number; readonly fillet: number };
}

/**
 * The cross-section of a disc centred on z 0, front face toward positive z: a slightly domed
 * face, a rounded rim and a flat back. With a hole it is a closed ring to pass with `closed`.
 */
export function discProfile(spec: DiscSpec): readonly ProfilePoint[] {
  const half = spec.thickness / 2;
  const inner = spec.hole === undefined ? 0 : spec.hole.radius + spec.hole.fillet;
  const outer = spec.radius - spec.fillet;
  if (outer <= inner) throw new RangeError('A disc is too small for its fillets');
  // The face is highest at its inner edge, the centre of a solid disc, and falls by `dome` to the rim.
  const span = outer - inner;
  const faceAt = (r: number): number => half - spec.dome * ((r - inner) / span) ** 2;
  const face: ProfilePoint[] = [];
  for (let k = 0; k <= spec.domeSegments; k += 1) {
    const r = inner + (span * k) / spec.domeSegments;
    face.push({ r, z: faceAt(r), nr: (2 * spec.dome * (r - inner)) / span ** 2, nz: 1 });
  }
  const rimTop = fillet(outer, faceAt(outer) - spec.fillet, spec.fillet, QUARTER_TURN, 0, spec.filletSegments);
  const rimBottom = fillet(outer, -half + spec.fillet, spec.fillet, 0, -QUARTER_TURN, spec.filletSegments);
  const back: ProfilePoint = { r: inner, z: -half, nr: 0, nz: -1 };
  // Each fillet starts where the run before it ended, so its first point is left out.
  const solid = [...face, ...rimTop.slice(1), ...rimBottom, back];
  if (spec.hole === undefined) return solid;
  const holeFillet = spec.hole.fillet;
  const holeBottom = fillet(inner, -half + holeFillet, holeFillet, -QUARTER_TURN, -2 * QUARTER_TURN, spec.filletSegments);
  const holeTop = fillet(inner, faceAt(inner) - holeFillet, holeFillet, 2 * QUARTER_TURN, QUARTER_TURN, spec.filletSegments);
  // The ring closes on the first face point, which the last fillet point would repeat.
  return [...solid, ...holeBottom.slice(1), ...holeTop.slice(0, -1)];
}

/**
 * A collar standing on a surface at z 0, round a hole of radius `inner`: its inner wall, and
 * its lip rounded over at both edges down its outer wall. Two profiles, so the wall can carry
 * its own tint. No underside, which nothing can see.
 */
export function collarProfiles(inner: number, outer: number, height: number, lip: number, segments: number): { readonly wall: readonly ProfilePoint[]; readonly lip: readonly ProfilePoint[] } {
  if (lip * 2 > outer - inner || lip >= height) throw new RangeError('A collar is too small for its lip');
  const wall: ProfilePoint[] = [
    { r: inner, z: 0, nr: -1, nz: 0 },
    { r: inner, z: height - lip, nr: -1, nz: 0 },
  ];
  const innerRound = fillet(inner + lip, height - lip, lip, 2 * QUARTER_TURN, QUARTER_TURN, segments);
  const outerRound = fillet(outer - lip, height - lip, lip, QUARTER_TURN, 0, segments);
  const flat = outer - inner > lip * 2 ? outerRound : outerRound.slice(1);
  return { wall, lip: [...innerRound, ...flat, { r: outer, z: 0, nr: 1, nz: 0 }] };
}

/** A pin standing from z 0 to `length`, its end edges eased by `bevel`. */
export function pinProfile(radius: number, length: number, bevel: number): readonly ProfilePoint[] {
  if (bevel * 2 >= length || bevel >= radius) throw new RangeError('A pin is too small for its bevel');
  return [
    { r: 0, z: length, nr: 0, nz: 1 },
    { r: radius - bevel, z: length, nr: 0, nz: 1 },
    { r: radius, z: length - bevel, nr: 1, nz: 0 },
    { r: radius, z: bevel, nr: 1, nz: 0 },
    { r: radius - bevel, z: 0, nr: 0, nz: -1 },
    { r: 0, z: 0, nr: 0, nz: -1 },
  ];
}
