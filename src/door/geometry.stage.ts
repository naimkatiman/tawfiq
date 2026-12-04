/**
 * What the door stands on and what lies around it (spec section 4.1): the plinth with its
 * sockets, the roundels, the hollow steps, the ground disc, the contact shadow and the two
 * unlit surfaces that are the light through the doorway.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, ShapeUtils, Vector2 } from 'three';
import type { Check, RakaatCount } from '../contract';
import {
  BACKING,
  BEYOND,
  BEZEL,
  BLOB,
  DIAL_RING,
  DOOR_BASE_Y,
  DOORWAY,
  FEED_SHADE,
  FLOOR_SPILL,
  FRAME,
  FRAME_BACK_Z,
  FRAME_FRONT_Z,
  GRAIN_TILE,
  GROUND,
  PLINTH,
  PLINTH_FRONT_Z,
  ROOM,
  ROUNDEL,
  SPILL,
  STEPS,
  THRESHOLD,
  VIEWS,
  offsetArch,
  type Arch,
} from './dims';
import { extrude } from './extrude';
import { glyphOutlines } from './glyphs';
import { ENV_LIGHTS, FLOOR_CAST, FLOOR_KEY, INLAY_TINT, PALETTE, ROOM_TONE } from './look';
import { mergeMeshes, toGeometry, transformMesh, translateMesh, type MeshData } from './mesh';
import { collarProfiles, pinProfile, revolve } from './revolve';
import { archOutline, circleOutline, rectOutline, roundedRect } from './shapes';

type Rgb3 = readonly [number, number, number];
const STAND_UP = new Matrix4().makeRotationX(-Math.PI / 2);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const grey = (level: number): readonly [number, number, number] => [level, level, level];
const NO_FIRE = (): readonly [number, number, number] => [0, 0, 0];
/** How far a bezel is sunk into the plinth front, so no seam shows at its foot. */
const SOCKET_ROOT = 0.01;
/** The top of a glyph's wall, where the chamfer meets it: a little under the face, as a side face reads. */
/* Round 21: 0.96, from 0.8, so the wider rounded chamfer reads as the face's own lit lip falling into the cut, not a grey outline. */
const INLAY_WALL_TOP = [0.96, 0.96, 0.96] as const;

/** The plinth standing on the ground, with a socket boss for each roundel on its front. */
export function buildPlinth(): BufferGeometry {
  const halfWidth = PLINTH.width / 2;
  const halfDepth = PLINTH.depth / 2;
  const body = transformMesh(
    extrude({
      outline: roundedRect(-halfWidth, -halfDepth, halfWidth, halfDepth, PLINTH.cornerRadius, PLINTH.cornerSegments),
      back: 0,
      front: PLINTH.height,
      frontEdge: { bevel: PLINTH.topBevel, segments: PLINTH.topBevelSegments },
      backEdge: { bevel: PLINTH.bottomBevel, segments: 1 },
      uvTile: GRAIN_TILE,
    }),
    STAND_UP,
  );
  // Round 9: the bezel each roundel sits in is its socket: its inner wall is the dark ring round
  // the disc. The boss that stood behind the disc is gone; inside the bezel nothing could see it.
  const collar = collarProfiles(BEZEL.inner, BEZEL.outer, BEZEL.height + SOCKET_ROOT, BEZEL.lip, BEZEL.lipSegments);
  const wallTint = [BEZEL.wallTint, BEZEL.wallTint, BEZEL.wallTint] as const;
  const bezel = mergeMeshes([
    revolve(collar.wall, { segments: BEZEL.segments, uvTile: GRAIN_TILE, tint: wallTint }),
    revolve(collar.lip, { segments: BEZEL.segments, uvTile: GRAIN_TILE }),
  ]);
  const sockets = Object.values(ROUNDEL.x).map((x) => translateMesh(bezel, x, ROUNDEL.y, PLINTH_FRONT_Z - SOCKET_ROOT));
  // Round 13: the sill is laid in the plinth top, so it costs no draw call of its own.
  return toGeometry(mergeMeshes([body, ...sockets, translateMesh(sillMesh(), 0, DOOR_BASE_Y, 0)]));
}

/**
 * The threshold, lying in the plinth top between the base blocks, in door space.
 *
 * Round 13, lead decision: a slate sill, the plinth's own stone, laid in the plinth and drawn in its
 * material. It is not glazed and never fires. Kept in the rest glaze (round 12) it lay at the foot
 * of every fired door as a pale slab that read as an unfinished part (r12 S05, S07, S13); fired
 * (round 11) it read as the frame's colour bleeding onto the plinth. Its top is a shade under the
 * plinth top and its edges a shade under that (`SILL_TINT`), so it reads as a stone set into it.
 */
function sillMesh(): MeshData {
  return transformMesh(
    extrude({
      outline: rectOutline(-THRESHOLD.width / 2, -THRESHOLD.depth / 2, THRESHOLD.width / 2, THRESHOLD.depth / 2),
      back: THRESHOLD.proud - THRESHOLD.height,
      front: THRESHOLD.proud,
      frontEdge: { bevel: THRESHOLD.bevel, segments: 1 },
      tints: { front: grey(SILL_TINT.top), wall: grey(SILL_TINT.edge) },
      uvTile: GRAIN_TILE,
    }),
    STAND_UP,
  );
}

const SILL_TINT = { top: 0.86, edge: 0.7 } as const;

/** The sill alone, in door space, for its tests: `buildPlinth` lays it in the plinth top. */
export function buildSill(): BufferGeometry {
  return toGeometry(sillMesh());
}

/**
 * One roundel about the centre of its back, face toward the viewer: a disc with its glyph
 * cut 0.03 into the face and filled with Inlay, on a stem that runs back into the plinth.
 */
export function buildRoundel(check: Check): BufferGeometry {
  const disc = circleOutline(0, 0, ROUNDEL.radius, ROUNDEL.segments);
  const floor = ROUNDEL.thickness - ROUNDEL.inlay.depth;
  const base = extrude({
    outline: disc,
    back: 0,
    front: floor,
    tints: { front: INLAY_TINT },
    uvTile: GRAIN_TILE,
  });
  const face = extrude({
    outline: disc,
    holes: glyphOutlines(check),
    back: floor,
    front: ROUNDEL.thickness,
    frontEdge: { bevel: ROUNDEL.bevel, segments: ROUNDEL.bevelSegments },
    holeFrontEdge: { bevel: ROUNDEL.inlay.bevel, segments: ROUNDEL.inlay.bevelSegments },
    capBack: false,
    // The chamfer keeps the glaze and the wall falls into the Inlay of the floor, so the
    // glyph reads as cut 0.03 into the face and not printed on it.
    tints: { holeWall: INLAY_WALL_TOP, holeWallDeep: INLAY_TINT },
    uvTile: GRAIN_TILE,
  });
  const stem = translateMesh(
    revolve(pinProfile(ROUNDEL.stem.radius, ROUNDEL.stem.length, ROUNDEL.bevel / 4), { segments: ROUNDEL.stem.segments, uvTile: GRAIN_TILE }),
    0,
    0,
    -ROUNDEL.stem.length,
  );
  // Round 22: the roundel's own x and y ride in the fire coordinate (never a leaf, never fired), so the active
  // roundel's lit lip and contact line can find its rim (fire.ts `uRim`).
  return toGeometry(mergeMeshes([base, domed(face), stem]), (x, y) => [x, y, 0]);
}

/**
 * Round 15, lead decision: the roundel's face is a shallow porcelain dome seated in its bezel, not
 * a flat sticker (r14 S01, S02, S05, S06, S07, S14, S14b: "flat white stickers, no bevel, unlit").
 * The face's normals roll outward toward its rim (`ROUNDEL.dome.tilt` at the rim), so the key from
 * the upper left lights its upper half and its lower half turns away into shade, under the same
 * light as the plinth face it sits on, on the tilted dial plinth too. Toward the rim the glaze darkens
 * by `ROUNDEL.dome.seat`, the inner shadow where the dome meets its seat. The glyph cuts and the
 * rim bevel keep their own normals.
 */
function domed(face: MeshData): MeshData {
  const { tilt, seat, seatFrom } = ROUNDEL.dome;
  const normals = [...face.normals];
  const colors = [...face.colors];
  for (let i = 0; i < face.positions.length; i += 3) {
    const onFace = Math.abs((face.positions[i + 2] ?? 0) - ROUNDEL.thickness) < 1e-6 && (face.normals[i + 2] ?? 0) > 0.999;
    if (!onFace) continue;
    const [x, y] = [(face.positions[i] ?? 0) / ROUNDEL.radius, (face.positions[i + 1] ?? 0) / ROUNDEL.radius];
    const length = Math.hypot(x * tilt, y * tilt, 1);
    normals[i] = (x * tilt) / length;
    normals[i + 1] = (y * tilt) / length;
    normals[i + 2] = 1 / length;
    const shade = 1 - seat * smoothStep((Math.hypot(x, y) - seatFrom) / (1 - seatFrom));
    colors[i] = (colors[i] ?? 1) * shade;
    colors[i + 1] = (colors[i + 1] ?? 1) * shade;
    colors[i + 2] = (colors[i + 2] ?? 1) * shade;
  }
  return { ...face, normals, colors };
}

/**
 * The intended rak'ahs as hollow steps on the plinth top, in front of the threshold (filmed
 * build only). Each step is an outline with its face set back and filled with Inlay, so it
 * reads as a dark inset and never as a filled count (L15).
 */
export function buildSteps(count: RakaatCount): BufferGeometry {
  if (![2, 3, 4].includes(count)) throw new RangeError(`Steps are built for 2, 3 or 4 rak'ahs, got ${String(count)}`);
  const steps: MeshData[] = [];
  for (let i = 0; i < count; i += 1) {
    const halfWidth = (STEPS.widths[i] ?? STEPS.widths[0]) / 2;
    const bottom = DOOR_BASE_Y + i * STEPS.riser;
    const front = STEPS.backZ + (count - i) * STEPS.tread;
    const outline = rectOutline(-halfWidth, bottom, halfWidth, bottom + STEPS.riser);
    steps.push(
      // The backs stand against the door and are never seen, so they are left open.
      extrude({ outline, back: STEPS.backZ, front: front - STEPS.recess, capBack: false, tints: { front: INLAY_TINT }, uvTile: GRAIN_TILE }),
      extrude({
        outline,
        holes: [rectOutline(-halfWidth + STEPS.wall, bottom + STEPS.wall, halfWidth - STEPS.wall, bottom + STEPS.riser - STEPS.wall)],
        back: front - STEPS.recess,
        front,
        frontEdge: { bevel: STEPS.bevel, segments: 1 },
        capBack: false,
        tints: { holeWall: INLAY_TINT },
        uvTile: GRAIN_TILE,
      }),
    );
  }
  return toGeometry(mergeMeshes(steps), NO_FIRE);
}

/** A flat geometry with a white vertex color whose alpha is given per vertex. */
function flatGeometry(positions: readonly number[], alphas: readonly number[], indices: readonly number[], normal: readonly [number, number, number]): BufferGeometry {
  const count = positions.length / 3;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: count }, () => normal).flat(), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: count }, () => [0, 0]).flat(), 2));
  geometry.setAttribute('color', new Float32BufferAttribute(alphas.flatMap((alpha) => [1, 1, 1, alpha]), 4));
  geometry.setIndex([...indices]);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Triangles of a polygon, all wound counter-clockwise as seen from the side its normal points to. */
function fanIndices(outline: readonly Vec2Like[]): readonly number[] {
  const faces = ShapeUtils.triangulateShape(outline.map((p) => new Vector2(p.x, p.y)), []);
  return faces.flatMap((face) => {
    const [a, b, c] = [face[0] ?? 0, face[1] ?? 0, face[2] ?? 0];
    const pa = outline[a];
    const pb = outline[b];
    const pc = outline[c];
    if (pa === undefined || pb === undefined || pc === undefined) return [];
    const twiceArea = (pb.x - pa.x) * (pc.y - pa.y) - (pc.x - pa.x) * (pb.y - pa.y);
    return twiceArea >= 0 ? [a, b, c] : [a, c, b];
  });
}

interface Vec2Like {
  readonly x: number;
  readonly y: number;
}

/**
 * The Beyond plane, in door space: a pointed surface behind the sweep of the leaves, fully
 * opaque at its foot and fading toward its point. It is pointed so that no corner of it can
 * show past the shoulder of the frame.
 */
export function buildBeyond(): BufferGeometry {
  const { floor, far } = BEYOND;
  const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
  // The floor beyond: rows of a trapezoid, its alpha rising with depth toward the far light.
  // Four columns, so the dial view can soften its sides (`beyondAlphaAt`).
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= floor.rows; row += 1) {
    const t = (row / floor.rows) ** floor.rowPower;
    const z = floor.near + (floor.far - floor.near) * t;
    const half = floor.nearHalfWidth + (floor.farHalfWidth - floor.nearHalfWidth) * t;
    const wide = floor.wideNear + (floor.wideFar - floor.wideNear) * t;
    positions.push(-wide, floorY, z);
    for (const share of BEYOND_ACROSS) positions.push(share * half, floorY, z);
    positions.push(wide, floorY, z);
    if (row > 0) {
      const across = BEYOND_ACROSS.length + 2;
      for (let column = 0; column + 1 < across; column += 1) {
        const a = (row - 1) * across + column;
        const c = a + across;
        // Seen from above, with z toward the viewer, these run counter-clockwise.
        indices.push(a, a + 1, c + 1, a, c + 1, c);
      }
    }
  }
  // The far light, standing on the floor where it ends: a pointed surface, so no corner of it shows past the shoulder of the frame.
  const halfWidth = far.width / 2;
  const spring = far.height * far.springShare;
  const rise = far.height - spring;
  // The arcs of a pointed arch that is `rise` tall over `halfWidth`.
  const centre = (rise ** 2 - halfWidth ** 2) / (2 * halfWidth);
  const arch: Arch = { halfWidth, spring, radius: halfWidth + centre, centre };
  // Round 18: the light inside the opening stops `far.rim.width` short of its edge (`inside`); the band
  // out to the edge is its lit rim (`rim`), and the feather past it falls to nothing (`setBeyondRise`).
  const inside = archOutline(offsetArch(arch, -far.rim.width), far.arcSegments).map(([x, y]) => ({ x, y }));
  const base = positions.length / 3;
  positions.push(...inside.flatMap((p) => [p.x, p.y + floorY, far.z]));
  indices.push(...fanIndices(inside).map((i) => i + base));
  const rim = positions.length / 3;
  const outline = archOutline(arch, far.arcSegments);
  positions.push(...outline.flatMap(([x, y]) => [x, y + floorY, far.z]));
  indices.push(...featherIndices(inside.length, base, rim));
  // Round 17: its soft edge, a band round its sides and head out to the same arch moved out by
  // `far.feather`, its outer edge at nothing (`setBeyondRise`). Not along its foot, where the floor is.
  const ring = positions.length / 3;
  const outer = archOutline(offsetArch(arch, far.feather), far.arcSegments);
  positions.push(...outer.flatMap(([x, y]) => [x, y + floorY, far.z]));
  indices.push(...featherIndices(outline.length, rim, ring));
  const wallBase = positions.length / 3;
  positions.push(...corridorWalls(floorY, indices, wallBase));
  const geometry = flatGeometry(positions, Array.from({ length: positions.length / 3 }, () => 1), indices, [0, 0, 1]);
  // The floor faces up, the far light toward the viewer, each wall in toward the path. Round 11:
  // the floor carries the flagstones (textures.ts FLAGS), two stones by two courses to a tile; the
  // far light and the walls read the tile's white origin.
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < base; i += 1) {
    normal.setXYZ(i, 0, 1, 0);
    uv.setXY(i, (positions[i * 3] ?? 0) / (2 * floor.stone.length), (positions[i * 3 + 2] ?? 0) / (2 * floor.stone.depth));
  }
  for (let i = wallBase; i < positions.length / 3; i += 1) normal.setXYZ(i, -Math.sign(positions[i * 3] ?? 1), 0, 0);
  geometry.userData.floorVertices = base;
  geometry.userData.rimVertices = rim;
  geometry.userData.featherVertices = ring;
  geometry.userData.wallVertices = wallBase;
  setBeyondRise(geometry, 0);
  return geometry;
}

/**
 * Round 17: the triangles of the band between an outline of `count` points (numbered from `inner`)
 * and the same outline moved out (from `outer`), round every edge but the first, its foot. Each faces the viewer.
 */
function featherIndices(count: number, inner: number, outer: number): readonly number[] {
  // The outline runs counter-clockwise, so the band lies to the right of each edge, and a, outer a,
  // outer b turns counter-clockwise as the outline does.
  return Array.from({ length: count - 1 }, (_, k) => {
    const a = k + 1;
    const b = (k + 2) % count;
    return [inner + a, outer + a, outer + b, inner + a, outer + b, inner + b];
  }).flat();
}

/**
 * Round 13, lead decision: the side walls of the corridor beyond (r12 S13, S15, S21: "still a flat
 * grey gradient"). One wall stands on each edge of the path and runs with it to the far opening, so
 * the two converge on it in perspective. They are light lying on a wall, not surfaces: dim near the
 * door, lit through the middle of the corridor and gone by the far opening, in shade where they
 * meet the floor, lit a little above it and gone by their top (`BEYOND.walls`), so neither has an
 * edge, a crease or a horizon. Rows as the floor's; the indices are appended to `indices`,
 * numbered from `first`, each triangle wound to face the path.
 */
function corridorWalls(floorY: number, indices: number[], first: number): readonly number[] {
  const { floor, walls } = BEYOND;
  const levels = [0, walls.knee, 1] as const;
  const positions: number[] = [];
  for (const side of [-1, 1] as const) {
    const start = first + positions.length / 3;
    // Round 38: from `walls.fromRow`, where a wall first comes out from behind the jambs (dims `BEYOND.walls`).
    for (let row = walls.fromRow; row <= floor.rows; row += 1) {
      const t = (row / floor.rows) ** floor.rowPower;
      const z = floor.near + (floor.far - floor.near) * t;
      const half = floor.nearHalfWidth + (floor.farHalfWidth - floor.nearHalfWidth) * t;
      for (const level of levels) positions.push(side * half, floorY + level * walls.height, z);
      if (row === walls.fromRow) continue;
      for (let level = 0; level + 1 < levels.length; level += 1) {
        const a = start + (row - walls.fromRow - 1) * levels.length + level;
        const c = a + levels.length;
        // a and a + 1 are nearer the viewer than c and c + 1. Seen from the path, counter-clockwise.
        if (side < 0) indices.push(a, c, c + 1, a, c + 1, a + 1);
        else indices.push(a, c + 1, c, a, a + 1, c + 1);
      }
    }
  }
  return positions;
}

/**
 * Round 13: how opaque the light on a corridor wall is, `t` of the way along the path and `h` of the
 * way up the wall, for a camera that has risen `rise` of the way to the dial view, where no wall shows.
 */
export function wallAlphaAt(t: number, h: number, rise = 0): number {
  const { walls } = BEYOND;
  const u = Math.min(1, Math.max(0, t));
  const along = u < walls.midAt ? walls.alphaNear + (walls.alphaMid - walls.alphaNear) * smoothStep(u / walls.midAt) : walls.alphaMid + (walls.alphaFar - walls.alphaMid) * smoothStep((u - walls.midAt) / (1 - walls.midAt));
  const up = h <= walls.knee ? walls.footShare + (1 - walls.footShare) * (h / walls.knee) : 1 - (h - walls.knee) / (1 - walls.knee);
  return along * Math.max(0, up) * (1 - Math.min(1, Math.max(0, rise)));
}

/**
 * Across the path beyond, as shares of its half width. Round 9: the outer columns carry the
 * soft sides of both views, the standard view's wide fall and the dial view's narrow one. Each
 * row also runs out to the floor's full width either side (`BEYOND.floor.wideNear`), the dim
 * floor beside the path.
 */
/* Round 18: and the runner's edges either side of the centre line and its middle (`BEYOND.floor.runner`). */
const BEYOND_ACROSS = [
  -1,
  -(1 - BEYOND.floor.dial.softEdge),
  -(1 - BEYOND.floor.softEdge),
  -BEYOND.floor.runner.edge,
  0,
  BEYOND.floor.runner.edge,
  1 - BEYOND.floor.softEdge,
  1 - BEYOND.floor.dial.softEdge,
  1,
] as const;

/** Round 18: the runner's light at a point, `t` of the way along the path (`BEYOND.floor.runner`). */
function runnerAt(x: number, half: number, t: number): number {
  const { alpha, edge, from } = BEYOND.floor.runner;
  const across = 1 - Math.min(1, Math.abs(x) / (half * edge));
  return alpha * across * smoothStep((t - from * 0.6) / (from * 0.4));
}

/** 0 at the path's edge, 1 from `soft` of its half width in, eased between. */
const sideOf = (x: number, half: number, soft: number): number => 1 - smoothFall(0, soft, 1 - Math.abs(x) / half);

/**
 * How opaque the light beyond is at a point, for a camera that has risen `rise` of the way to
 * the dial view. From the standard view (round 9) a path of light runs away from the threshold,
 * dimming a little into the depth, with soft sides, and meets the far light at a horizon; from
 * the dial view (round 7) the floor fades out by `dial.reach` behind the plinth with soft sides,
 * and the far light is gone.
 */
export function beyondAlphaAt(x: number, y: number, z: number, isFloor: boolean, rise = 0, facing = 1): number {
  const { floor, far } = BEYOND;
  const r = Math.min(1, Math.max(0, rise));
  if (!isFloor) {
    const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
    return (far.alphaBottom + (far.alphaTop - far.alphaBottom) * ((y - floorY) / far.height)) * (1 - r);
  }
  const t = Math.min(1, Math.max(0, (z - floor.near) / (floor.far - floor.near)));
  const half = floor.nearHalfWidth + (floor.farHalfWidth - floor.nearHalfWidth) * t;
  // Round 11: lit at the threshold, into shade, then lit again by the far opening; and none beside the path at the far end.
  const depth = t < floor.midAt ? floor.alphaNear + (floor.alphaMid - floor.alphaNear) * smoothStep(t / floor.midAt) : floor.alphaMid + (floor.alphaFar - floor.alphaMid) * smoothStep((t - floor.midAt) / (1 - floor.midAt));
  const besides = floor.besides * (1 - t);
  // Round 17: its sides fall over less of it toward the far opening, so it is lit out to the walls at the opening's foot.
  const soft = floor.softEdge + (floor.softEdgeFar - floor.softEdge) * t;
  // Round 18: the runner down the middle, and the plinth's shade where the floor comes out from under it.
  const { sill } = floor;
  const shade = sill.floor + (1 - sill.floor) * smoothStep((t - sill.from) / (sill.to - sill.from));
  const standard = (depth * (besides + (1 - besides) * sideOf(x, half, soft)) + runnerAt(x, half, t)) * shade;
  const f = Math.min(1, Math.max(0, facing));
  const { dial: seen } = floor;
  const reach = seen.turnedReach + (seen.reach - seen.turnedReach) * f ** 3;
  // Round 12: lit at the threshold, into shade, up again toward the far light, then gone behind the door.
  const d = floor.near - z;
  const dialRamp = d < seen.midAt ? seen.alphaNear + (seen.alphaMid - seen.alphaNear) * smoothStep(d / seen.midAt) : seen.alphaMid + (seen.alphaFar - seen.alphaMid) * smoothStep((d - seen.midAt) / (seen.farAt - seen.midAt));
  const dial = (dialRamp + runnerAt(x, half, d / seen.reach)) * smoothFall(Math.min(reach - seen.fade, reach * 0.5), reach, d) * sideOf(x, half, seen.softEdge);
  return standard + (dial - standard) * r;
}

/**
 * Round 7: lays the alphas of the light beyond for a camera that has risen `rise` of the way to
 * the dial view. Round 8: and for a door that faces the viewer by `facing` (look.ts `dialFacingOf`).
 */
export function setBeyondRise(geometry: BufferGeometry, rise: number, facing = 1): void {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const floorVertices = Number(geometry.userData.floorVertices ?? 0);
  const featherVertices = Number(geometry.userData.featherVertices ?? position.count);
  const rimVertices = Number(geometry.userData.rimVertices ?? featherVertices);
  const wallVertices = Number(geometry.userData.wallVertices ?? position.count);
  const { floor, walls } = BEYOND;
  const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
  for (let i = 0; i < position.count; i += 1) {
    const alpha =
      i >= featherVertices && i < wallVertices
        ? 0
        : i >= rimVertices && i < featherVertices
        ? BEYOND.far.rim.alpha * (1 - Math.min(1, Math.max(0, rise)))
        : i >= wallVertices
        ? wallAlphaAt((position.getZ(i) - floor.near) / (floor.far - floor.near), (position.getY(i) - floorY) / walls.height, rise)
        : beyondAlphaAt(position.getX(i), position.getY(i), position.getZ(i), i < floorVertices, rise, facing);
    color.setW(i, alpha);
  }
  color.needsUpdate = true;
}

/**
 * The spill: light on the threshold and on the plinth top in front of it, out to the front edge
 * of the plinth. Round 8: its sides fall to nothing over `SPILL.softSide` either side of its
 * edge, so on the turned dial (r07 S14) the light on the plinth reads as light and not as a cut
 * shape; full across the middle as before.
 */
export function buildSpill(): BufferGeometry {
  const y = DOOR_BASE_Y + SPILL.lift;
  // Round 38: `runner`, the share of the corridor's runner each row carries (dims `SPILL.runner`).
  const rows = [
    { z: -PLINTH.depth / 2 + PLINTH.topBevel, half: SPILL.nearWidth / 2, alpha: SPILL.alphaNear, runner: 1 },
    { z: FRAME_FRONT_Z, half: SPILL.nearWidth / 2, alpha: SPILL.alphaNear, runner: 1 },
    // Round 14: held further out over the band in front of the threshold (dims `SPILL.alphaMid`).
    { z: lerp(FRAME_FRONT_Z, PLINTH_FRONT_Z - PLINTH.topBevel, SPILL.midAt), half: lerp(SPILL.nearWidth, SPILL.farWidth, SPILL.midAt) / 2, alpha: SPILL.alphaMid, runner: 0 },
    { z: PLINTH_FRONT_Z - PLINTH.topBevel, half: SPILL.farWidth / 2, alpha: SPILL.alphaFar, runner: 0 },
  ];
  // Across: nothing, full, full, nothing, from `softSide` outside each edge to as far inside it.
  // Round 38: and the runner's edges either side of the centre line and its middle, as shares of the half width.
  const { runner } = SPILL;
  const across = [-1, -1, -runner.edge, 0, runner.edge, 1, 1] as const;
  const pad = [1, -1, 0, 0, 0, -1, 1] as const;
  const sideAlpha = [0, 1, 1, 1, 1, 1, 0] as const;
  const positions: number[] = [];
  const alphas: number[] = [];
  const indices: number[] = [];
  rows.forEach((row, r) => {
    across.forEach((side, column) => {
      positions.push(side * row.half + side * (pad[column] ?? 0) * SPILL.softSide, y, row.z);
      alphas.push(row.alpha * (sideAlpha[column] ?? 0) + runner.alpha * row.runner * (1 - Math.min(1, Math.abs(side) / runner.edge)));
    });
    if (r > 0) {
      for (let column = 0; column + 1 < across.length; column += 1) {
        const a = (r - 1) * across.length + column;
        const c = a + across.length;
        // Row + 1 is nearer the viewer. Seen from above these run counter-clockwise.
        indices.push(a, c + 1, a + 1, a, c, c + 1);
      }
    }
  });
  const geometry = flatGeometry(positions, alphas, indices, [0, 1, 0]);
  // Round 22: the corridor's flagstone grid (`buildBeyond`), carried out over the threshold: the spill lies at
  // the same x and z in the turn as the floor beyond does in the door, so its joints run on from the corridor's.
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, (positions[i * 3] ?? 0) / (2 * BEYOND.floor.stone.length), (positions[i * 3 + 2] ?? 0) / (2 * BEYOND.floor.stone.depth));
  }
  return geometry;
}

/**
 * Round 7: the light that carries on past the plinth's front edge and lies on the floor in
 * front of it, a path that widens and fades as it leaves the door (dims `FLOOR_SPILL`).
 * Round 8: laid from its near edge at z 0, so the mesh stands at the plinth's front edge and
 * is shortened and narrowed by its scale on a turned dial (assembly.ts).
 */
export function buildFloorSpill(): BufferGeometry {
  const { length, nearHalfWidth, farHalfWidth, alphaNear, alphaFar, rise, hold, gone, rows, lift, softEdge } = FLOOR_SPILL;
  const y = GROUND.y + lift;
  // Across the path: nothing at each side, rising eased to full `softEdge` of the half width in.
  const across = Array.from({ length: FLOOR_SPILL.columns + 1 }, (_, column) => (2 * column) / FLOOR_SPILL.columns - 1);
  const sideAlpha = across.map((share) => 1 - smoothFall(0, softEdge, 1 - Math.abs(share)));
  const columns = across.length;
  const positions: number[] = [];
  const alphas: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const z = length * t;
    const half = nearHalfWidth + (farHalfWidth - nearHalfWidth) * t;
    // Eased out, so the path has no edge where it ends.
    const f = Math.min(1, Math.max(0, (t - hold) / (gone - hold)));
    const fade = 1 - f * f * (3 - 2 * f);
    // Round 10: it rises from nothing too, so it has no edge where it lands.
    const up = Math.min(1, t / rise);
    const alpha = (alphaFar + (alphaNear - alphaFar) * fade) * up * up * (3 - 2 * up);
    across.forEach((share, column) => {
      positions.push(share * half, y, z);
      alphas.push(alpha * (sideAlpha[column] ?? 0));
    });
    if (row > 0) {
      for (let column = 0; column + 1 < columns; column += 1) {
        const a = (row - 1) * columns + column;
        const c = a + columns;
        // Row + 1 is nearer the viewer. Seen from above these run counter-clockwise.
        indices.push(a, c + 1, a + 1, a, c, c + 1);
      }
    }
  }
  return flatGeometry(positions, alphas, indices, [0, 1, 0]);
}

/**
 * Round 21: the shade round the opening over a camera image (dims `FEED_SHADE`), in the coordinates of the
 * doorway at the back of the frame; assembly.ts lays it on its plane. Round 22: one outline of the doorway for each
 * of `FEED_SHADE.rings`, from the apron outside it to the clear middle, each a ring of the same points, so the bands
 * between them are quads.
 * Their x is laid by `setFeedShade` for the open leaves.
 */
export function buildFeedShade(): BufferGeometry {
  const count = archOutline(DOORWAY, FEED_SHADE.segments).length;
  const alphas = FEED_SHADE.rings.flatMap(({ alpha }) => Array.from({ length: count }, () => alpha));
  const indices: number[] = [];
  for (let ring = 0; ring + 1 < FEED_SHADE.rings.length; ring += 1) {
    for (let i = 0; i < count; i += 1) {
      const next = (i + 1) % count;
      const [outer, outerNext, inner, innerNext] = [ring * count + i, ring * count + next, (ring + 1) * count + i, (ring + 1) * count + next];
      // Each outline runs counter-clockwise, so these face the viewer.
      indices.push(outer, outerNext, innerNext, outer, innerNext, inner);
    }
  }
  const geometry = flatGeometry(Array.from({ length: alphas.length * 3 }, () => 0), alphas, indices, [0, 0, 1]);
  setFeedShade(geometry, DOORWAY.halfWidth);
  return geometry;
}

/** The outlines of the shade for an opening `edge` either side of the centre line (the jambs, or the open leaves' edges). */
export function feedShadeOutlines(edge: number): readonly (readonly Vec2Like[])[] {
  return FEED_SHADE.rings.map(({ by }) => {
    const limit = Math.max(0, edge + by);
    // Inside the opening each ring's foot stands on the sill line as seen (dims `FEED_SHADE.sill`); the apron runs on under it.
    const base = by <= 0 ? FEED_SHADE.sill - by : -by;
    return archOutline(offsetArch(DOORWAY, by), FEED_SHADE.segments, base).map(([x, y]) => ({ x: Math.min(limit, Math.max(-limit, x)), y }));
  });
}

/** Round 21: lays the shade's outlines for an opening `edge` wide each side. Only the positions change: no buffer is replaced. */
export function setFeedShade(geometry: BufferGeometry, edge: number): void {
  const position = geometry.getAttribute('position');
  feedShadeOutlines(edge).flat().forEach((point, i) => position.setXYZ(i, point.x, point.y, 0));
  position.needsUpdate = true;
  geometry.computeBoundingSphere();
}

/** Round 14: the dark behind the doorway while a stop opens over a camera image (dims `BACKING`), in door space. Round 16: restored. */
export function buildBacking(): BufferGeometry {
  const { z, halfWidth: x, top, bottom } = BACKING;
  return flatGeometry([-x, bottom, z, x, bottom, z, x, top, z, -x, top, z], [1, 1, 1, 1], [0, 1, 2, 0, 2, 3], [0, 0, 1]);
}

const smoothStep = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

const smoothFall = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return 1 - t * t * (3 - 2 * t);
};

/**
 * Round 31: how far the standard camera stands from a point of the floor on the centre line, along the floor, as the
 * pinhole sees it: its own distance plus the reach of its downward look to the floor. A point `z` toward the viewer is
 * seen `SEEN_EYE / (SEEN_EYE - z)` times larger than one at the plinth's centre.
 */
const SEEN_EYE = ((): number => {
  const [, y, z] = VIEWS.standard.position;
  const [, lookY, lookZ] = VIEWS.standard.lookAt;
  return z + (y * (y - lookY)) / (z - lookZ);
})();

/** A point of the floor as the standard camera sees it, in floor units at the plinth centre's depth. */
const seen = (value: number, z: number): number => (value * SEEN_EYE) / (SEEN_EYE - z);

type Pool = { readonly across: number; readonly widest: number; readonly back: number; readonly core: number; readonly power: number };

/**
 * Round 31, lead decision: the standard view's floor is an ellipse round the plinth as the camera sees it (dims
 * `GROUND.pool`): whole out to `core` of its radius and falling to nothing at its rim, on every side by the same
 * smooth step, so no edge of it runs straight across the screen (r30, S01 to S15: "the pool behind the plinth ends in
 * a hard horizontal edge at the label row").
 */
function seenPoolAt(x: number, z: number, pool: Pool): number {
  const { across, widest, back, core, power } = pool;
  const centre = seen(widest, widest);
  const depth = seen(z, z) - centre;
  const reach = depth < 0 ? centre - seen(back, back) : seen(GROUND.frontTo, GROUND.frontTo) - centre;
  // Cook round 43: a rounder square in front of the widest line only (`power`); behind it the round 31 ellipse.
  const p = depth < 0 ? 2 : power;
  return smoothFall(core, 1, (Math.abs(seen(x, z) / across) ** p + Math.abs(depth / reach) ** p) ** (1 / p));
}

/**
 * How opaque the floor is at a point: its fall away from the plinth times its fall toward the
 * viewer. Round 4: past the plinth's sides the fall toward the viewer comes sooner, so its
 * edge curves round the plinth instead of running across the screen as a straight seam.
 * Round 10: the fall away is measured from the plinth's footprint, across and behind on their
 * own scales, so the floor is a pool round the plinth (dims `GROUND`). Round 21: from the standard
 * view on the plane's far longer scales (`GROUND.plane`), the pool's as the camera rises to the dial.
 * Round 31: from the standard view it is the seen ellipse (`seenPoolAt`) except where only the doorway sees it, and it
 * goes over to the dial's pool as the camera rises.
 */
export function groundAlphaAt(x: number, z: number, rise = 0, source = 0): number {
  const r = Math.min(1, Math.max(0, rise));
  // Cook round 43: the source view (S08) keeps the round 31 ellipse (dims `GROUND.sourcePool`).
  const far = Math.min(1, Math.max(0, source));
  // Cook round 44: from the standard view the room's floor (dims `ROOM`), but where only the doorway sees the floor.
  const room = roomShareAt(x, z);
  const seenPool = seenPoolAt(x, z, GROUND.pool) * (1 - room) + roomAlphaAt(x, z) * room;
  const pool = seenPool * (1 - far) + seenPoolAt(x, z, GROUND.sourcePool) * far;
  const beyond = (side: number, back: number): number =>
    Math.hypot(Math.max(0, Math.abs(x) - GROUND.footprint.halfX) / side, Math.max(0, -z - GROUND.footprint.halfZ) / back);
  const beside = Math.max(0, Math.abs(x) - GROUND.dial.curveFrom);
  const dial = smoothFall(0, 1, beyond(GROUND.fall.side, GROUND.fall.back)) * smoothFall(GROUND.dial.frontFrom, GROUND.dial.frontTo, z + GROUND.dial.bend * beside * beside);
  // Round 30: the floor seen only through the doorway keeps the round 21 plane's light (`GROUND.throughDoorway`).
  const kept = GROUND.throughDoorway;
  const throughDoorway = throughDoorwayAt(x, z);
  const doorway = kept.share * smoothFall(0, 1, beyond(kept.side, kept.back)) * throughDoorway;
  // Round 31: behind the door, where the frame hides the floor from everywhere but the doorway, the round 30 plane
  // stays, so the doorway's value (G17) does not move.
  const plane = smoothFall(0, 1, beyond(GROUND.plane.side, GROUND.plane.back));
  const standard = pool + (plane - pool) * throughDoorway;
  return Math.max(standard + (dial - standard) * r, (1 - r) * doorway);
}

const ramp = (from: number, to: number, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

/**
 * Cook round 44: how far a point of the floor is the room's (dims `ROOM.from`), 0 to 1: all of it out from 1.56 across
 * or forward of -0.8, none of it at 1.44 and in behind -1.4, where the doorway sees the floor and round 43's stays.
 */
export function roomShareAt(x: number, z: number): number {
  const { from } = ROOM;
  return Math.max(ramp(from.x[0], from.x[1], Math.abs(x)), ramp(from.z[0], from.z[1], z));
}

/** Cook round 44: a share the room's floor loses toward the canvas sides (dims `ROOM.side`), laid straight between columns. */
function sideFallAt(x: number, points: readonly (readonly [number, number])[]): number {
  const s = Math.abs(x);
  const first = points[0] ?? [0, 0];
  if (s <= first[0]) return first[1];
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1] ?? first, points[i] ?? first];
    if (s <= b[0]) return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]);
  }
  return points[points.length - 1]?.[1] ?? 1;
}

/**
 * Cook round 44: the room's floor from the standard view (dims `ROOM`): round 43's fall toward the viewer on the centre
 * line and the fall toward the wall, times what is left of the falls toward the canvas sides, whole back to the wall's
 * foot and gone behind it. Each changes little across a cell where another changes much, and the floor goes to nothing
 * by the fall along z, never by a clamp across a cell, so no diagonal of a cell shows.
 */
export function roomAlphaAt(x: number, z: number): number {
  if (z < ROOM.wallZ - 1e-6) return 0;
  const { from, fall, power } = ROOM.toWall;
  const toward = z > 0 ? seenPoolAt(0, z, GROUND.pool) : 1 - fall * ramp(from, ROOM.wallZ, z) ** power;
  const front = sideFallAt(x, ROOM.front.side) * ramp(ROOM.front.from, ROOM.front.to, z);
  return toward * Math.min(1, Math.max(0, 1 - sideFallAt(x, ROOM.side) - front));
}

/** Cook round 44: the value of the room's floor (look.ts `ROOM_TONE.floor`), along z alone, so no cell shows its diagonal. */
export function roomValueAt(z: number): number {
  const { near, nearZ, wall, power } = ROOM_TONE.floor;
  const t = ramp(nearZ, ROOM.wallZ, z);
  return near + (wall - near) * t ** power;
}

/** Round 30: how far a point of the floor lies in the band behind the door that only the doorway sees, 0 to 1 (dims `GROUND.throughDoorway`). */
export function throughDoorwayAt(x: number, z: number): number {
  const kept = GROUND.throughDoorway;
  return smoothFall(kept.halfX, kept.halfX + kept.edge, Math.abs(x)) * smoothFall(-kept.full, -kept.from, -z);
}

/** Round 30: the height of the door frame's outline at `x` above its base: the jambs, then the pointed arch. */
function frameHeightAt(x: number): number {
  const { halfWidth, spring, radius, centre } = FRAME.arch;
  if (Math.abs(x) > halfWidth) return -1;
  return spring + Math.sqrt(Math.max(0, radius * radius - (Math.abs(x) + centre) ** 2));
}

/** Whether the segment from a point of the floor to a point of the key passes through the plinth or the door frame. */
function hidden(x: number, z: number, light: readonly [number, number, number]): boolean {
  const [lx, ly, lz] = light;
  // The plinth: the slab test on its box.
  const halfX = PLINTH.width / 2;
  const halfZ = PLINTH.depth / 2;
  let near = 0;
  let far = 1;
  for (const [from, to, low, high] of [[x, lx, -halfX, halfX], [0, ly, 0, PLINTH.height], [z, lz, -halfZ, halfZ]] as const) {
    const step = to - from;
    if (Math.abs(step) < 1e-9) {
      if (from < low || from > high) far = -1;
      continue;
    }
    const [a, b] = [(low - from) / step, (high - from) / step];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  if (near <= far) return true;
  // The door frame, its leaves shut in it: its front and back faces.
  for (const face of [FRAME_FRONT_Z, FRAME_BACK_Z]) {
    const t = (face - z) / (lz - z);
    if (t <= 0 || t >= 1) continue;
    const [hx, hy] = [x + (lx - x) * t, ly * t - DOOR_BASE_Y];
    if (hy >= 0 && hy <= frameHeightAt(hx)) return true;
  }
  return false;
}

/**
 * Round 30: how much of the key (look.ts `ENV_LIGHTS.key`, front left above) the plinth and the door frame hide from a
 * point of the floor, 0 to 1: the share of a grid of points over `FLOOR_CAST.size` of the key's area. So the shadow
 * falls away from the key, back and to the right, soft as an area light throws it.
 */
export function floorCastAt(x: number, z: number): number {
  const { position, size } = ENV_LIGHTS.key;
  const { samples } = FLOOR_CAST;
  let blocked = 0;
  for (let i = 0; i < samples; i += 1) {
    for (let j = 0; j < samples; j += 1) {
      const [u, v] = [((i + 0.5) / samples - 0.5) * size[0] * FLOOR_CAST.size, ((j + 0.5) / samples - 0.5) * size[1] * FLOOR_CAST.size];
      if (hidden(x, z, [position[0] + u, position[1] + v, position[2]])) blocked += 1;
    }
  }
  return blocked / (samples * samples);
}

/**
 * Round 6: lays the floor's falloff for a camera that has risen `rise` of the way to the dial
 * view (assembly.ts). Only the alpha of each vertex changes: no buffer is replaced.
 * Round 30: and the value of each, the cast shadow (`floorCastAt`) from the standard view, gone on the dial.
 * Cook round 44: and the room's (dims `ROOM`): its floor's value from the standard view, and its wall (`setRoomWall`),
 * gone as the camera rises to the dial or travels back to the source view. Where the floor is drawn, so is the wall: over
 * the Ink, and under a stop over the scrimmed still, which lands with the floor (assembly.ts).
 */
export function setGroundRise(geometry: BufferGeometry, rise: number, source = 0): void {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const cast = geometry.userData.cast as readonly number[];
  const floorCount = geometry.userData.floorCount as number;
  const standard = 1 - Math.min(1, Math.max(0, rise));
  const far = Math.min(1, Math.max(0, source));
  const share = FLOOR_CAST.strength * standard;
  for (let i = 0; i < floorCount; i += 1) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    // Round 35: the floor in front of the plinth a step lighter from the standard view (look.ts `FLOOR_KEY`).
    const lift = 1 + FLOOR_KEY.lift * standard * (1 - smoothFall(FLOOR_KEY.from, FLOOR_KEY.to, z));
    const kept = (1 - share * (cast[i] ?? 0)) * lift;
    // Cook round 44: the room's floor from the standard view, its value along z alone (look.ts `ROOM_TONE`).
    const room = roomShareAt(x, z) * standard * (1 - far);
    const value = kept + (roomValueAt(z) - kept) * room;
    color.setXYZW(i, value, value, value, groundAlphaAt(x, z, rise, source));
  }
  color.needsUpdate = true;
  setRoomWall(geometry, standard * (1 - far), (geometry.userData.wallLight as number | undefined) ?? 1);
}

/**
 * Cook round 44: lays the room's wall (dims `ROOM`), each row whole across, at `shown` of its opacity and `light` times
 * its value (look.ts `ROOM_TONE.wall`): assembly.ts gives it the room light of rest over the light of the stage, so the
 * wall stands a step above the Ink under every verdict, as the roundels keep the room light of rest. Twelve vertices.
 */
export function setRoomWall(geometry: BufferGeometry, shown: number, light: number): void {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  geometry.userData.wallLight = light;
  for (let i = geometry.userData.floorCount as number; i < position.count; i += 1) {
    const row = ROOM.rows.find((candidate) => Math.abs(GROUND.y + candidate.height - position.getY(i)) < 1e-6);
    const value = ROOM_TONE.wall.value * light;
    color.setXYZW(i, value, value, value, (row?.alpha ?? 0) * Math.min(1, Math.max(0, shown)));
  }
  color.needsUpdate = true;
}

/**
 * The floor: a grid on the ground, opaque round the plinth and falling to nothing at its edges.
 * Cook round 44: and the room's back wall standing on it either side of the door (dims `ROOM`), after it in the index
 * order so it is laid over the floor, facing the viewer.
 */
export function buildGround(): BufferGeometry {
  const xs = [...GROUND.columns.map((x) => -x).toReversed(), ...GROUND.columns];
  const zs: number[] = [];
  // Round 21: coarse behind `near`, where only the floor seen through the doorway lies and it falls slowly.
  for (let z = GROUND.back; z < GROUND.near.back - 1e-9; z += GROUND.farStep) zs.push(z);
  for (let z = GROUND.near.back; z < GROUND.frontFrom - 1e-9; z += GROUND.stepBack) zs.push(z);
  // The fall toward the viewer is laid finely out to where the farther of its two views ends.
  const frontEnd = Math.max(GROUND.frontTo, GROUND.dial.frontTo);
  for (let z = GROUND.frontFrom; z <= frontEnd + 1e-9; z += GROUND.stepFront) zs.push(z);
  const positions: number[] = [];
  const alphas: number[] = [];
  for (const z of zs) {
    for (const x of xs) {
      positions.push(x, GROUND.y, z);
      alphas.push(groundAlphaAt(x, z));
    }
  }
  const at = (row: number, column: number): number => row * xs.length + column;
  const indices: number[] = [];
  for (let row = 0; row + 1 < zs.length; row += 1) {
    for (let column = 0; column + 1 < xs.length; column += 1) {
      // Row + 1 is nearer the viewer. Seen from above these run counter-clockwise.
      indices.push(at(row + 1, column), at(row + 1, column + 1), at(row, column + 1));
      indices.push(at(row + 1, column), at(row, column + 1), at(row, column));
    }
  }
  const floorCount = positions.length / 3;
  // The wall's panels: each row a pair of vertices, inner edge first, and the quads between rows facing the viewer.
  const outer = GROUND.columns[GROUND.columns.length - 1] ?? GROUND.halfWidth;
  for (const side of [-1, 1]) {
    const first = positions.length / 3;
    for (const { height } of ROOM.rows) {
      positions.push(side * ROOM.inner, GROUND.y + height, ROOM.wallZ, side * outer, GROUND.y + height, ROOM.wallZ);
      alphas.push(0, 0);
    }
    for (let row = 0; row + 1 < ROOM.rows.length; row += 1) {
      const [a, b, c, d] = [first + 2 * row, first + 2 * row + 1, first + 2 * row + 3, first + 2 * row + 2];
      // Counter-clockwise as the viewer sees them: on the right the outer edge is to the right, on the left to the left.
      if (side > 0) indices.push(a, b, c, a, c, d);
      else indices.push(a, c, b, a, d, c);
    }
  }
  const geometry = flatGeometry(positions, alphas, indices, [0, 1, 0]);
  const normal = geometry.getAttribute('normal');
  for (let i = floorCount; i < normal.count; i += 1) normal.setXYZ(i, 0, 0, 1);
  geometry.userData.floorCount = floorCount;
  geometry.userData.cast = zs.flatMap((z) => xs.map((x) => floorCastAt(x, z)));
  setGroundRise(geometry, 0);
  return geometry;
}

/**
 * Round 10: the dial ring in the floor (dims `DIAL_RING`), flat on the ground about the plinth's
 * centre, fixed to the world with its qibla notch toward the viewer (+z). Its vertex colour is a
 * value on the floor's colour; its alpha is the ring's. Round 12: every edge is hard
 * (`DIAL_RING.edge`), and the ring carries its ticks.
 *
 * Round 19, lead decision: a raised bezel with depth, and the notch a porcelain wedge with thickness
 * (r18 S14, S14b: "a thin outline", "a paper plane off the dial"). Across the bezel, from the plinth
 * out: its inner wall rising to its top, the top with a darker groove cut in it, the lit outer lip
 * rounding over, the outer wall falling to the floor in shade and the tight contact shadow. Each band
 * carries a normal sloped as its face is (`DIAL_RING.tilt`), so the key lights the lip. In index
 * order, so later triangles lie over earlier ones: the notch's shadow, the bezel, the ticks, the notch.
 */
export function buildDialRing(): BufferGeometry {
  const { inner, outer, bevel, lip, edge: hard, height, groove, wall, tilt, segments, lift, level, shadow: rim } = DIAL_RING;
  const y = GROUND.y + lift;
  const step = (2 * Math.PI) / segments;
  // Round 14: a neutral albedo in linear light, as a tint on the floor's own colour, channel by channel.
  const floor = new Color(PALETTE.ground);
  const neutral = (value: number): Rgb3 => [value / floor.r, value / floor.g, value / floor.b];
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const add = (x: number, up: number, z: number, normal: Rgb3, value: number, alpha: number): number => {
    const length = Math.hypot(...normal);
    positions.push(x, y + up, z);
    normals.push(normal[0] / length, normal[1] / length, normal[2] / length);
    colors.push(...neutral(value), alpha);
    return positions.length / 3 - 1;
  };
  // Seen from above, counter-clockwise.
  const quad = (a: number, b: number, c: number, d: number): void => {
    indices.push(a, b, c, a, c, d);
  };

  // The notch's shadow on the floor, first, so the bezel lies over it where they meet.
  const mark = DIAL_RING.notchMark;
  const base = outer - mark.baseInset;
  const tip = outer + DIAL_RING.notch.depth;
  const up: Rgb3 = [0, 1, 0];
  {
    const { dx, dz, level: dark, alpha } = mark.shadow;
    const a = add(-mark.baseHalf + dx, 0, base + dz, up, dark, alpha);
    const b = add(mark.baseHalf + dx, 0, base + dz, up, dark, alpha);
    const c = add(dx, 0, tip + dz, up, dark, alpha);
    indices.push(a, c, b);
  }

  // The bezel: radius, height, slope of the normal (radial, out positive), value and alpha across it.
  const lipTop = outer + lip;
  const foot = lipTop + wall;
  const bands: readonly (readonly [number, number, number, number, number])[] = [
    [inner - bevel, 0, tilt.wall, level.bevel, 1],
    [inner, height, 0, level.top, 1],
    // The groove: a V cut in the top, darkest at its root.
    [inner + groove.from, height, 0, level.top, 1],
    [inner + (groove.from + groove.to) / 2, height - groove.depth, 0, level.groove, 1],
    [inner + groove.to, height, 0, level.top, 1],
    [outer, height, tilt.lip, level.lip, 1],
    [lipTop, height * 0.8, tilt.outer, level.outer, 1],
    [foot, 0, tilt.outer, level.outer, 1],
    // Round 18: a tight dark contact shadow outside the ring, falling to nothing (dims `DIAL_RING.shadow`).
    [foot + hard, 0, 0, rim.level, rim.alpha],
    [foot + hard + rim.width, 0, 0, rim.level, 0],
  ];
  const across = bands.length;
  const reach = Math.floor((DIAL_RING.reachDeg * Math.PI) / 180 / step + 1e-9);
  const fadeFrom = (DIAL_RING.fadeDeg * Math.PI) / 180;
  const fadeTo = reach * step;
  const first = positions.length / 3;
  // Column 0 is at +z, nearest the viewer; the angle runs from +z toward +x.
  for (let i = -reach; i <= reach; i += 1) {
    const angle = i * step;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const fade = smoothFall(fadeFrom, fadeTo, Math.abs(angle));
    // Round 20: the far side of the bezel a step lighter, so it does not thin to a wire (dims `DIAL_RING.far`).
    const far = 1 + DIAL_RING.far.lift * (1 - smoothFall((DIAL_RING.far.fromDeg * Math.PI) / 180, (DIAL_RING.far.toDeg * Math.PI) / 180, Math.abs(angle)));
    bands.forEach(([radius, rise, slope, value, alpha], band) => {
      // The contact shadow outside the ring (the last two bands) keeps its dark.
      const lit = band < across - 2 ? value * far : value;
      add(radius * sin, rise, radius * cos, [slope * sin, 1, slope * cos], lit, alpha * fade);
    });
    if (i > -reach) {
      const column = i + reach;
      for (let band = 0; band + 1 < across; band += 1) {
        const a = first + (column - 1) * across + band;
        const c = a + across;
        quad(a, a + 1, c + 1, c);
      }
    }
  }

  // The ticks: thin radial quads on the floor outside the bezel, evenly round, none near the notch.
  const { everyDeg, clearDeg, gap, length, width } = DIAL_RING.ticks;
  const tick = (deg: number, from: number, long: number, wide: number, value: number): void => {
    const angle = (deg * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const corners = [from, from + long].flatMap((radius) =>
      [-1, 1].map((side) => {
        const half = (side * wide) / 2;
        return add(radius * sin + half * cos, 0, radius * cos - half * sin, up, value, 1);
      }),
    );
    const [a = 0, b = 0, c = 0, d = 0] = corners;
    indices.push(a, d, b, a, c, d);
  };
  for (let deg = 0; deg < 360; deg += everyDeg) {
    const fromNotch = Math.min(deg, 360 - deg);
    if (fromNotch <= clearDeg || fromNotch > DIAL_RING.fadeDeg) continue;
    tick(deg, foot + gap, length, width, level.tick);
  }
  // Round 23: the tick at the notch, from under it on past its tip, longer and heavier than the rest (dims `DIAL_RING.qiblaTick`).
  const qibla = DIAL_RING.qiblaTick;
  tick(0, foot + gap, tip + qibla.reach - (foot + gap), qibla.width, level.lip);

  // The notch: a porcelain wedge on the bezel, its ridge down the centre line, its side walls down to the floor.
  const top = height + mark.height;
  const left = [-mark.baseHalf, base] as const;
  const right = [mark.baseHalf, base] as const;
  const point = [0, tip] as const;
  const facet = (corner: readonly [number, number], value: number, side: number): void => {
    const normal: Rgb3 = [side * 0.35, 1, 0];
    const a = add(corner[0], top, corner[1], normal, value, 1);
    const b = add(0, top + mark.ridge, base, normal, value, 1);
    const c = add(point[0], top, point[1], normal, value, 1);
    if (side < 0) indices.push(a, c, b);
    else indices.push(a, b, c);
  };
  facet(left, mark.lit, -1);
  facet(right, mark.shade, 1);
  const side = (corner: readonly [number, number], value: number, sign: number): void => {
    const [ex, ez] = [point[0] - corner[0], point[1] - corner[1]];
    const normal: Rgb3 = [sign * ez, 0.3, -sign * ex];
    const a = add(corner[0], top, corner[1], normal, value, 1);
    const b = add(point[0], top, point[1], normal, value, 1);
    const c = add(point[0], 0, point[1], normal, value, 1);
    const d = add(corner[0], 0, corner[1], normal, value, 1);
    if (sign < 0) quad(a, d, c, b);
    else quad(a, b, c, d);
  };
  side(left, mark.wallLit, -1);
  side(right, mark.wallShade, 1);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: positions.length / 3 }, () => [0, 0]).flat(), 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The quad the contact shadow is drawn on, just above the ground, under the plinth. */
export function buildBlobQuad(): BufferGeometry {
  const halfWidth = BLOB.width / 2;
  const halfDepth = BLOB.depth / 2;
  const positions = [
    -halfWidth, BLOB.y, BLOB.z - halfDepth,
    halfWidth, BLOB.y, BLOB.z - halfDepth,
    halfWidth, BLOB.y, BLOB.z + halfDepth,
    -halfWidth, BLOB.y, BLOB.z + halfDepth,
  ];
  const geometry = flatGeometry(positions, [1, 1, 1, 1], [0, 2, 1, 0, 3, 2], [0, 1, 0]);
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  return geometry;
}
