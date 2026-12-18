/**
 * What the door stands on and what lies around it (spec section 4.1): the plinth with its
 * sockets, the roundels, the hollow steps, the ground disc, the contact shadow and the two
 * unlit surfaces that are the light through the doorway.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, ShapeUtils, Vector2 } from 'three';
import type { PlinthDoor, RakaatCount } from '../contract';
import {
  BACKING,
  BEYOND,
  BEZEL,
  BLOB,
  CORRIDOR,
  CORRIDOR_FALL_LIGHT,
  DIAL_INSTRUMENT,
  DIAL_RING,
  DIAL_SOLID_FORM,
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
import { BEZEL_CREST, DIAL_LEAVES, ENV_LIGHTS, FLOOR_CAST, FLOOR_KEY, FLOOR_NEAR, INLAY_TINT, PALETTE } from './look';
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
    bezelRelief(revolve(collar.lip, { segments: BEZEL.segments, uvTile: GRAIN_TILE }), BEZEL.height + SOCKET_ROOT),
  ]);
  const sockets = Object.values(ROUNDEL.x).map((x) => translateMesh(bezel, x, ROUNDEL.y, PLINTH_FRONT_Z - SOCKET_ROOT));
  // Round 13: the sill is laid in the plinth top, so it costs no draw call of its own.
  return toGeometry(mergeMeshes([body, ...sockets, translateMesh(sillMesh(), 0, DOOR_BASE_Y, 0)]));
}

/** The way to the soft key on the upper left, as the viewer sees it (fire.ts `edgeToKey`). */
const KEY_WAY = [-0.57, 0.82] as const;

/**
 * Round 47: the lip of a bezel, standing `height` out of the plinth, made a lit button's rim. Its crest, where its
 * way out from the disc centre turns toward the key, takes a neutral albedo (look.ts `BEZEL_CREST`), so a thin lit
 * arc runs along its top; its inner edge takes the inner wall's tint, so the recess the disc sits in reads darker
 * and a step wider. Vertex values only: positions and normals keep theirs.
 */
export function bezelRelief(lip: MeshData, height: number): MeshData {
  const { albedo, arc } = BEZEL_CREST;
  const slate = new Color(PALETTE.plinth);
  const lift = [albedo / slate.r, albedo / slate.g, albedo / slate.b] as const;
  const colors = [...lip.colors];
  for (let i = 0; i < lip.positions.length; i += 3) {
    const [x, y, z] = [lip.positions[i] ?? 0, lip.positions[i + 1] ?? 0, lip.positions[i + 2] ?? 0];
    const r = Math.hypot(x, y);
    if (Math.abs(r - BEZEL.inner) < 1e-6) {
      for (let c = 0; c < 3; c += 1) colors[i + c] = BEZEL.wallTint;
      continue;
    }
    if (Math.abs(z - height) > 1e-6 || r === 0) continue;
    const toKey = (x * KEY_WAY[0] + y * KEY_WAY[1]) / (r * Math.hypot(KEY_WAY[0], KEY_WAY[1]));
    const on = smoothStep((toKey - arc[0]) / (arc[1] - arc[0]));
    for (let c = 0; c < 3; c += 1) colors[i + c] = 1 + ((lift[c] ?? 1) - 1) * on;
  }
  return { ...lip, colors };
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
export function buildRoundel(check: PlinthDoor): BufferGeometry {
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
  // Round 18: the light inside the opening stops short of its edge (`inside`); the band out to the edge is its rim (`rim`).
  // Cook round 58: a wider band, over which the opening dims to its edge (dims `CORRIDOR_FALL_LIGHT.far`).
  const insideOf = (width: number): readonly Vec2Like[] => archOutline(offsetArch(arch, -width), far.arcSegments).map(([x, y]) => ({ x, y }));
  const inside = insideOf(CORRIDOR_FALL_LIGHT.far.rimWidth);
  const base = positions.length / 3;
  positions.push(...inside.flatMap((p) => [p.x, p.y + floorY, far.z]));
  indices.push(...fanIndices(inside).map((i) => i + base));
  const rim = positions.length / 3;
  const outline = archOutline(arch, far.arcSegments);
  // Round 17: a band round its sides and head out to the same arch moved out by `far.feather`. Not along its foot, where
  // the floor is.
  const outer = archOutline(offsetArch(arch, far.feather), far.arcSegments);
  const laid = (line: readonly (readonly [number, number])[]): readonly number[] => line.flatMap(([x, y]) => [x, y + floorY, far.z]);
  const reveal = laid(insideOf(far.rim.width).map((p) => [p.x, p.y] as const));
  // Cook round 59 (dims `CORRIDOR_FALL_LIGHT.far.revealEdge`): the band dims to `far.rim.width` short of the edge, where
  // the rim's ring stands, and the lit reveal rises from there to the feather's ring, its hard outer edge. The same
  // triangles as round 58; from the dial view the rim's ring goes back to round 49's place on the edge (`farRestDial`).
  positions.push(...reveal);
  indices.push(...featherIndices(inside.length, base, rim));
  const ring = positions.length / 3;
  positions.push(...laid(outer));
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
  // Cook round 49: where the far opening was laid, so the dial view can draw it in (`setBeyondRise`).
  geometry.userData.farRest = Float32Array.from(positions.slice(base * 3, wallBase * 3));
  // Cook round 58: and round 49's narrow rim, which the opening goes back to as the camera rises to the dial view.
  // Cook round 59: its rim and feather on the edge and past it again too.
  const dial = Float32Array.from(positions.slice(base * 3, wallBase * 3));
  dial.set([...reveal, ...laid(outline), ...laid(outer)]);
  geometry.userData.farRestDial = dial;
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
  // Cook round 49: the floor's own fall from the far opening, a step under it. Cook round 58: the steeper fall, so the
  // walls nearest the opening catch its light (dims `CORRIDOR_FALL_LIGHT.walls`).
  const along = CORRIDOR_FALL_LIGHT.walls.share * corridorLightAt(Math.min(1, Math.max(0, t)));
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

/**
 * Cook round 49 (dims `CORRIDOR_FALL_LIGHT.floor`): the share of the way up the screen from the threshold to the far
 * opening that a point `t` of the way along the path stands at, as the standard view sees it: the reciprocal of its
 * distance from the eye, 0 at the threshold and 1 at the opening.
 */
export function corridorScreenShare(t: number): number {
  const eye = VIEWS.standard.position[2];
  const { near, far } = BEYOND.floor;
  const reciprocal = (z: number): number => 1 / (eye - z);
  const z = near + (far - near) * Math.min(1, Math.max(0, t));
  return (reciprocal(near) - reciprocal(z)) / (reciprocal(near) - reciprocal(far));
}

/** Cook round 49: the floor's light `t` of the way along the path, rising up the screen to the far opening. */
export function corridorLightAt(t: number): number {
  // Cook round 58: dark over the near half and gathering toward the opening (dims `CORRIDOR_FALL_LIGHT.floor`).
  const { alphaNear, alphaFar, power } = CORRIDOR_FALL_LIGHT.floor;
  return alphaNear + (alphaFar - alphaNear) * corridorScreenShare(t) ** power;
}

/** Cook round 49: the share of its light the runner keeps `t` of the way along, the floor's own fall. */
const corridorRunnerAt = (t: number): number => {
  const { runner, power } = CORRIDOR_FALL_LIGHT.floor;
  return runner * corridorScreenShare(t) ** power;
};

/** 0 at the path's edge, 1 from `soft` of its half width in, eased between. */
const sideOf = (x: number, half: number, soft: number): number => 1 - smoothFall(0, soft, 1 - Math.abs(x) / half);

/**
 * How opaque the light beyond is at a point, for a camera that has risen `rise` of the way to
 * the dial view. From the standard view (round 9) a path of light runs away from the threshold
 * with soft sides to the far light; from the dial view (round 7) the floor fades out by
 * `dial.reach` behind the plinth with soft sides. Cook round 49: the far opening is the source of
 * the corridor's light and the floor rises toward it from the dark at the threshold; from the
 * dial view a door that faces you sees the floor run on to it and it stays as a faint end shape.
 */
export function beyondAlphaAt(x: number, y: number, z: number, isFloor: boolean, rise = 0, facing = 1): number {
  const { floor, far } = BEYOND;
  const r = Math.min(1, Math.max(0, rise));
  if (!isFloor) {
    const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
    // Cook round 49: the source of the corridor's light, and a faint end shape from the dial view (dims `CORRIDOR.far`).
    // Cook round 58: brightest at its foot and dim at its point, going back to round 49's as the camera rises.
    return farFallAt((y - floorY) / far.height, r) * farSeenAt(r);
  }
  const t = Math.min(1, Math.max(0, (z - floor.near) / (floor.far - floor.near)));
  const half = floor.nearHalfWidth + (floor.farHalfWidth - floor.nearHalfWidth) * t;
  // Cook round 49: dark at the threshold and rising up the screen to the far opening (dims `CORRIDOR_FALL_LIGHT.floor`); and
  // none beside the path at the far end.
  const depth = corridorLightAt(t);
  const besides = floor.besides * (1 - t);
  // Round 17: its sides fall over less of it toward the far opening, so it is lit out to the walls at the opening's foot.
  const soft = floor.softEdge + (floor.softEdgeFar - floor.softEdge) * t;
  // Round 18: the runner down the middle, and the plinth's shade where the floor comes out from under it.
  const { sill } = floor;
  const shade = sill.floor + (1 - sill.floor) * smoothStep((t - sill.from) / (sill.to - sill.from));
  const runner = runnerAt(x, half, t) * corridorRunnerAt(t);
  const standard = (depth * (besides + (1 - besides) * sideOf(x, half, soft)) + runner) * shade;
  const f = Math.min(1, Math.max(0, facing));
  const { dial: seen } = floor;
  const reach = seen.turnedReach + (seen.reach - seen.turnedReach) * f ** 3;
  // Round 12: a turned door's floor, lit at the threshold, into shade, up again toward the far light, then gone behind the door.
  const d = floor.near - z;
  const dialRamp = d < seen.midAt ? seen.alphaNear + (seen.alphaMid - seen.alphaNear) * smoothStep(d / seen.midAt) : seen.alphaMid + (seen.alphaFar - seen.alphaMid) * smoothStep((d - seen.midAt) / (seen.farAt - seen.midAt));
  const turned = (dialRamp + runnerAt(x, half, d / seen.reach)) * smoothFall(Math.min(reach - seen.fade, reach * 0.5), reach, d) * sideOf(x, half, seen.softEdge);
  // Cook round 49: an aligned door's floor runs on to the far opening, lit toward it (dims `CORRIDOR.dial`).
  const dial = turned + (corridorDialAt(x, half, d) - turned) * f ** 3;
  return standard + (dial - standard) * r;
}

/**
 * Cook round 49 (dims `CORRIDOR.dial`): from the dial view, the floor of an aligned door `d` behind the plinth's
 * back edge: dark at the threshold and lit toward the far opening's foot, its lit width drawn in to the opening's.
 */
function corridorDialAt(x: number, half: number, d: number): number {
  const { near, far } = BEYOND.floor;
  const end = near - far;
  const { alphaNear, alphaFar, power, narrow } = CORRIDOR.dial;
  const u = Math.min(1, Math.max(0, d / end)) ** power;
  const width = half * (1 - (1 - narrow) * Math.min(1, Math.max(0, d / end)));
  return (alphaNear + (alphaFar - alphaNear) * u + runnerAt(x, half, d / end) * u) * sideOf(x, width, BEYOND.floor.dial.softEdge);
}

/**
 * The share of its light the far opening keeps for a camera that has risen `r` of the way to the dial view. Cook round
 * 49: `CORRIDOR.far.dial` of it from the dial view, a faint end shape, where round 7 drew none.
 */
const farSeenAt = (r: number): number => 1 - r * (1 - CORRIDOR.far.dial);

/**
 * Cook round 58 (dims `CORRIDOR_FALL_LIGHT.far`): the far opening's light `h` of the way up it, inside its band, for a
 * camera that has risen `r` of the way to the dial view, where it is round 49's again.
 */
function farFallAt(h: number, r: number): number {
  const { alphaBottom, alphaTop } = CORRIDOR.far;
  const fall = CORRIDOR_FALL_LIGHT.far;
  const now = fall.alphaBottom + (fall.alphaTop - fall.alphaBottom) * h;
  return now + (alphaBottom + (alphaTop - alphaBottom) * h - now) * r;
}

/**
 * Cook round 58: the far opening's edge, `rimShare` of its light at that height, going back to round 49's lit rim as the
 * camera rises. Cook round 59: this ring now stands just inside the lit reveal (`buildBeyond`).
 */
function farEdgeAt(h: number, r: number): number {
  const fall = CORRIDOR_FALL_LIGHT.far;
  const { alphaBottom, alphaTop } = fall;
  const now = fall.rimShare * (alphaBottom + (alphaTop - alphaBottom) * h);
  return now + (CORRIDOR.far.rim - now) * r;
}

/** Cook round 58: where the far opening lies before it is drawn in, its wide band going back to round 49's narrow rim as the camera rises. */
function farRestAt(geometry: BufferGeometry, rise: number): Float32Array | undefined {
  const rest = geometry.userData.farRest as Float32Array | undefined;
  const dial = geometry.userData.farRestDial as Float32Array | undefined;
  const r = Math.min(1, Math.max(0, rise));
  if (rest === undefined || dial === undefined || r === 0) return rest;
  return rest.map((v, k) => v + ((dial[k] ?? v) - v) * r);
}

/**
 * Cook round 49 (dims `CORRIDOR.far.dialScale`): the far opening, its rim and its feather drawn in about the
 * middle of its foot for a camera that has risen `rise` of the way to the dial view, from the places `buildBeyond` laid.
 */
function drawInFarOpening(geometry: BufferGeometry, rise: number): void {
  const position = geometry.getAttribute('position');
  const rest = farRestAt(geometry, rise);
  const from = Number(geometry.userData.floorVertices ?? 0);
  if (rest === undefined) return;
  const s = 1 - Math.min(1, Math.max(0, rise)) * (1 - CORRIDOR.far.dialScale);
  const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
  for (let k = 0; k < rest.length / 3; k += 1) {
    position.setXYZ(from + k, (rest[k * 3] ?? 0) * s, floorY + ((rest[k * 3 + 1] ?? floorY) - floorY) * s, rest[k * 3 + 2] ?? 0);
  }
  position.needsUpdate = true;
}

/**
 * Round 7: lays the alphas of the light beyond for a camera that has risen `rise` of the way to
 * the dial view. Round 8: and for a door that faces the viewer by `facing` (look.ts `dialFacingOf`).
 */
export function setBeyondRise(geometry: BufferGeometry, rise: number, facing = 1): void {
  const position = geometry.getAttribute('position');
  drawInFarOpening(geometry, rise);
  const color = geometry.getAttribute('color');
  const floorVertices = Number(geometry.userData.floorVertices ?? 0);
  const featherVertices = Number(geometry.userData.featherVertices ?? position.count);
  const rimVertices = Number(geometry.userData.rimVertices ?? featherVertices);
  const wallVertices = Number(geometry.userData.wallVertices ?? position.count);
  const { floor, walls } = BEYOND;
  const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
  // Cook round 49: the far opening's light is laid by where it rests (`farRestAt`) before the dial view draws it in.
  const rest = farRestAt(geometry, rise);
  const heightOf = (i: number): number => (rest !== undefined && i >= floorVertices && i < wallVertices ? rest[(i - floorVertices) * 3 + 1] ?? floorY : position.getY(i));
  for (let i = 0; i < position.count; i += 1) {
    const alpha =
      i >= featherVertices && i < wallVertices
        ? // Cook round 59: the feather's ring is the lit reveal's hard edge, and the feather again as the camera rises.
          CORRIDOR_FALL_LIGHT.far.revealEdge * (1 - Math.min(1, Math.max(0, rise))) * farSeenAt(Math.min(1, Math.max(0, rise)))
        : i >= rimVertices && i < featherVertices
        ? farEdgeAt((heightOf(i) - floorY) / BEYOND.far.height, Math.min(1, Math.max(0, rise))) * farSeenAt(Math.min(1, Math.max(0, rise)))
        : i >= wallVertices
        ? wallAlphaAt((position.getZ(i) - floor.near) / (floor.far - floor.near), (position.getY(i) - floorY) / walls.height, rise)
        : beyondAlphaAt(position.getX(i), heightOf(i), position.getZ(i), i < floorVertices, rise, facing);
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
  const pool = seenPoolAt(x, z, GROUND.pool) * (1 - far) + seenPoolAt(x, z, GROUND.sourcePool) * far;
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
 */
export function setGroundRise(geometry: BufferGeometry, rise: number, source = 0): void {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const cast = geometry.userData.cast as readonly number[];
  const standard = 1 - Math.min(1, Math.max(0, rise));
  const share = FLOOR_CAST.strength * standard;
  for (let i = 0; i < position.count; i += 1) {
    // Round 35: the floor in front of the plinth a step lighter from the standard view (look.ts `FLOOR_KEY`).
    const lift = 1 + FLOOR_KEY.lift * standard * (1 - smoothFall(FLOOR_KEY.from, FLOOR_KEY.to, position.getZ(i)));
    // Cook round 43: and the whole floor round the plinth a step lighter again, all but the band the doorway sees (look.ts `FLOOR_NEAR`).
    const [x, z] = [position.getX(i), position.getZ(i)];
    const beside = (1 - smoothFall(FLOOR_NEAR.inner, FLOOR_NEAR.outer, Math.abs(x))) * (1 - smoothFall(FLOOR_NEAR.from, FLOOR_NEAR.to, z));
    // Not from the source view (S08), far back above the sheet, where a lighter floor beside the plinth read as a glow.
    const near = 1 + FLOOR_NEAR.lift * standard * (1 - Math.min(1, Math.max(0, source))) * beside * (1 - throughDoorwayAt(x, z));
    const value = (1 - share * (cast[i] ?? 0)) * lift * near;
    color.setXYZW(i, value, value, value, groundAlphaAt(position.getX(i), position.getZ(i), rise, source));
  }
  color.needsUpdate = true;
}

/** The floor: a grid on the ground, opaque round the plinth and falling to nothing at its edges. */
export function buildGround(): BufferGeometry {
  const xs: number[] = [];
  // Cook round 43: the column either side just inside `besideX` stands at it, in the strip of floor the standard view sees
  // beside the plinth, so the triangle budget holds.
  const columns = Math.round((2 * GROUND.halfWidth) / GROUND.stepX);
  for (let k = 0; k <= columns; k += 1) {
    const x = -GROUND.halfWidth + k * GROUND.stepX;
    const inside = Math.abs(x) < GROUND.besideX && Math.abs(x) > GROUND.besideX - GROUND.stepX;
    xs.push(inside ? Math.sign(x) * GROUND.besideX : x);
  }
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
  const geometry = flatGeometry(positions, alphas, indices, [0, 1, 0]);
  geometry.userData.cast = zs.flatMap((z) => xs.map((x) => floorCastAt(x, z)));
  setGroundRise(geometry, 0);
  return geometry;
}

/** Cook round 53: the height of the dial's rim over the floor at an angle from +z (dims `DIAL_INSTRUMENT.height`). */
export function dialTopAt(angle: number): number {
  const { front, back, lowDeg, highDeg } = DIAL_INSTRUMENT.height;
  const off = (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) * 180) / Math.PI;
  return front + (back - front) * (1 - smoothFall(lowDeg, highDeg, off));
}

/** Cook round 60: how far a column of the dial ring, `deg` round from +z (0 to 360), stands off +z either way. */
const offOf = (deg: number): number => Math.min(deg, 360 - deg);

/** Cook round 60: adds a flat convex face to the dial ring (`buildDialRing`), its alpha one for all corners or one for each. */
type DialFace = (corners: readonly Rgb3[], value: number, toward: Rgb3, alpha?: number | readonly number[], lean?: { readonly normal: Rgb3; readonly share: number }) => void;

/** Cook round 61: the convex hull of points (x, z, alpha) on a plane, in order round it (Andrew's monotone chain). */
function hullOf(points: readonly (readonly [number, number, number])[]): readonly (readonly [number, number, number])[] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: readonly number[], a: readonly number[], b: readonly number[]): number => ((a[0] ?? 0) - (o[0] ?? 0)) * ((b[1] ?? 0) - (o[1] ?? 0)) - ((a[1] ?? 0) - (o[1] ?? 0)) * ((b[0] ?? 0) - (o[0] ?? 0));
  const half = (run: readonly (readonly [number, number, number])[]): (readonly [number, number, number])[] => {
    const chain: (readonly [number, number, number])[] = [];
    for (const p of run) {
      while (chain.length >= 2 && turn(chain[chain.length - 2] ?? p, chain[chain.length - 1] ?? p, p) <= 1e-12) chain.pop();
      chain.push(p);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

/**
 * Cook round 60 (dims `DIAL_SOLID_FORM`): the dial's pointer as a finished needle lying across the rim, built at +z on a rim
 * `top` over the ring's floor: an arrowhead, its two back corners `baseHalf` either side at `baseFrom`, a notch between
 * them forward to `DIAL_SOLID_FORM.needle.notch` and its point at `tip`. A ridge runs from the notch up to its highest
 * point at `apexAt` and down to the point, between four facets: the front pair `lit` on the key's side and `shade` on the
 * other, the rear pair `litBack` and `shadeBack`. A low wall stands round its edge down to the rim.
 * Cook round 61: the ridge stands lower (dims `DIAL_INSTRUMENT.pointer.ridge`), so the front facet away from the camera
 * still faces it out to 75 degrees either way, where round 60's turned its back from about 35; the edge falls from
 * `pointer.height` at the back to `DIAL_SOLID_FORM.needle.tipHeight` at the point; each pair of facets takes the normal
 * the two share in place of its own (`needle.even` 1), so its two sides take the light alike and their albedo alone
 * splits them, the same at every reading. Its shade is built before the needle, in three pieces, each the needle's
 * outline over a run swept `dx`, `dz` away from the key, dark where it meets the needle and clear at the far edge: first
 * two on the floor, from the outer wall's foot to the point and from the back corners to `dz` short of the inner wall's
 * foot, then one on the rim's top, from its inner edge to `dz` short of its outer edge. The number of the floor pieces'
 * vertices is returned: they stay on the floor, where the rest rides the rim whole, lifted to the rim's height under the
 * needle's axis (`turnDialPointer`).
 */
function addNeedle(top: number, face: DialFace): number {
  const { inner, outer, innerRun, lip, outerRun, pointer: mark } = DIAL_INSTRUMENT;
  const { notch, apexAt, litBack, shadeBack, even, tipHeight } = DIAL_SOLID_FORM.needle;
  const { baseFrom: back, baseHalf: half, tip } = mark;
  const edge = top + mark.height;
  const { dx, dz, level: dark, alpha } = mark.shadow;
  const halfAt = (r: number): number => (half * Math.min(tip - back, tip - r)) / (tip - back);
  let floorVertices = 0;
  // The needle's outline from `from` to `to` out, and the same swept away from the key, `up` over the ring's floor.
  const cast = (from: number, to: number, up: number): void => {
    if (to <= from) return;
    const outline: readonly (readonly [number, number])[] = [[-halfAt(from), from], [-halfAt(to), to], [halfAt(to), to], [halfAt(from), from]];
    const hull = hullOf([...outline.map(([x, z]) => [x, z, alpha] as const), ...outline.map(([x, z]) => [x + dx, z + dz, 0] as const)]);
    face(hull.map(([x, z]): Rgb3 => [x, up, z]), dark, [0, 1, 0], hull.map(([, , a]) => a));
    if (up < top) floorVertices += hull.length;
  };
  // On the floor: past the outer wall's foot out beyond the point, and under its back, short of the inner wall's foot.
  cast(outer + lip + outerRun, tip, 0.004);
  cast(back, inner - innerRun - dz, 0.004);
  // Over the rim the needle is past its notch, so its slice there is a plain taper to the point.
  cast(Math.max(inner, notch), Math.min(outer - dz, tip), top + 0.004);
  // Cook round 61: its edge stands `pointer.height` over the rim at the back, falling to `tipHeight` at the point.
  const [rear, front, left, right, ridge]: readonly [Rgb3, Rgb3, Rgb3, Rgb3, Rgb3] = [[0, edge, notch], [0, top + tipHeight, tip], [-half, edge, back], [half, edge, back], [0, edge + mark.ridge, apexAt]];
  // Cook round 61: each pair of facets either side of the ridge leans `even` of the way to the normal they share, so the
  // scene's light falls on the two nearly alike at every reading and their albedo splits them by side of the ridge.
  const upOf = (a: Rgb3, b: Rgb3, c: Rgb3): Rgb3 => {
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as const;
    const n: Rgb3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) * Math.sign(n[1]);
    return [n[0] / length, n[1] / length, n[2] / length];
  };
  const shared = (one: Rgb3, other: Rgb3): { readonly normal: Rgb3; readonly share: number } => ({ normal: [one[0] + other[0], one[1] + other[1], one[2] + other[2]], share: even });
  const frontPair = shared(upOf(left, front, ridge), upOf(right, ridge, front));
  const rearPair = shared(upOf(left, ridge, rear), upOf(right, rear, ridge));
  face([left, front, ridge], mark.lit, [-1, 1, 0], 1, frontPair);
  face([left, ridge, rear], litBack, [-1, 1, 0], 1, rearPair);
  face([right, ridge, front], mark.shade, [1, 1, 0], 1, frontPair);
  face([right, rear, ridge], shadeBack, [1, 1, 0], 1, rearPair);
  const down = ([x, , z]: Rgb3): Rgb3 => [x, top, z];
  const centre = (back + tip) / 2;
  const wall = (a: Rgb3, b: Rgb3, value: number): void => face([a, b, down(b), down(a)], value, [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2 - centre]);
  wall(left, front, mark.wallLit);
  wall(rear, left, mark.wallLit);
  wall(front, right, mark.wallShade);
  wall(right, rear, mark.wallShade);
  return floorVertices;
}

/**
 * Round 10: the dial ring about the plinth, fixed to the world, its qibla mark toward the viewer (+z); rounds 11 to 27
 * cut it in the floor as a groove, then a raised bezel with a porcelain notch. Cook round 53, from the split test's
 * variant B: the dial as an instrument the door stands on (dims `DIAL_INSTRUMENT`).
 * Cook round 61, promoted: first the soft contact shadow on the floor round the near side of the housing's foot, then a
 * raised round housing about the plinth, whole round the circle and clear of the plinth at every reading: its inner
 * wall, its dark top carrying the scale, its lit lip and its outer wall a step lighter than the top, the far arc under
 * the plinth's soft shade. On the top the porcelain scale, minors and majors, and the qibla mark at +z, fixed to the
 * world, across the top and on down the lip and the outer wall. Last, the needle across the rim at the door's heading
 * with its shade, built at +z and turned with the door (`turnDialPointer`). In index order, so later triangles lie over
 * earlier ones.
 */
export function buildDialRing(): BufferGeometry {
  const { inner, outer, innerRun, lip, lipDrop, outerRun, tilt, level, ticks, qibla, plinthShade, columns } = DIAL_INSTRUMENT;
  const y = GROUND.y + DIAL_RING.lift;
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
  const quad = (a: number, b: number, c: number, d: number): void => {
    indices.push(a, b, c, a, c, d);
  };
  // Cook round 60: a flat convex face from its corners (x, height over the ring's floor, z), wound to face its own normal,
  // the one that leans `toward`, and lit by it; cook round 61: or by the normal `lean` mixes in.
  const face: DialFace = (corners, value, toward, alpha = 1, lean) => {
    const [o = [0, 0, 0], p = [0, 0, 0], q = [0, 0, 0]] = corners;
    const [u, v] = [[p[0] - o[0], p[1] - o[1], p[2] - o[2]], [q[0] - o[0], q[1] - o[1], q[2] - o[2]]] as const;
    const cross: Rgb3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const flip = cross[0] * toward[0] + cross[1] * toward[1] + cross[2] * toward[2] < 0;
    const length = Math.hypot(...cross) * (flip ? -1 : 1);
    const own: Rgb3 = [cross[0] / length, cross[1] / length, cross[2] / length];
    // Cook round 61: a face may lean its normal part way to a shared one (`add` makes it unit length again).
    const mix = (i: 0 | 1 | 2): number => (lean === undefined ? own[i] : own[i] * (1 - lean.share) + lean.normal[i] * lean.share);
    const normal: Rgb3 = [mix(0), mix(1), mix(2)];
    const alphaOf = (k: number): number => (typeof alpha === 'number' ? alpha : (alpha[k] ?? 1));
    const order = corners.map((_, k) => (flip ? corners.length - 1 - k : k));
    const ids = order.map((k) => {
      const [x, up, z] = corners[k] ?? [0, 0, 0];
      return add(x, up, z, normal, value, alphaOf(k));
    });
    for (let k = 1; k + 1 < ids.length; k += 1) indices.push(ids[0] ?? 0, ids[k] ?? 0, ids[k + 1] ?? 0);
  };
  // The plinth's soft shade on the far arc, by the angle from +z toward +x.
  const centre = (plinthShade.centreDeg * Math.PI) / 180;
  const half = (plinthShade.halfDeg * Math.PI) / 180;
  const shadeAt = (angle: number): number => {
    const off = Math.abs(Math.atan2(Math.sin(angle - centre), Math.cos(angle - centre)));
    return 1 - plinthShade.strength * smoothFall(0, half, off);
  };

  // The housing: radius, height, slope of the normal (radial, out positive), value, alpha and whether the shade takes it.
  // Across it, from the plinth out: the inner wall, the top (its edges hard, one vertex for each face), the lit lip
  // rolling over and the outer wall falling to the floor, a step lighter than the top under the lip (cook round 61) and
  // darkest at its foot where it meets the floor.
  const lipEnd = outer + lip;
  const foot = lipEnd + outerRun;
  const bandsAt = (top: number): readonly (readonly [number, number, number, number, number, boolean])[] => [
    [inner - innerRun, 0, tilt.inner, level.innerFoot, 1, true],
    [inner, top, tilt.inner, level.inner, 1, true],
    [inner, top, 0, level.top, 1, true],
    [outer, top, 0, level.top, 1, true],
    [outer, top, tilt.lip, level.lip, 1, true],
    [lipEnd, top - lipDrop, tilt.outer, level.outer, 1, true],
    // Cook round 61 (dims `DIAL_SOLID_FORM.wall`): the outer wall starts again at the lip's foot with its own value, a
    // step over the top's, so it reads as a side wall under the lip; the lip keeps its own.
    [lipEnd, top - lipDrop, tilt.outer, DIAL_SOLID_FORM.wall.top, 1, true],
    [foot, 0, tilt.outer, DIAL_SOLID_FORM.wall.foot, 1, true],
  ];
  const faces: readonly (readonly [number, number])[] = [[0, 1], [2, 3], [4, 5], [6, 7]];
  const across = bandsAt(0).length;
  // Columns: fine round the near side, coarser round the far side, foreshortened and mostly behind the door, at the
  // steps of `columns` from +z to the back, mirrored. Every mark of the scale stands on a column, so none overhangs.
  const run: number[] = [0];
  for (const { toDeg, stepDeg } of columns) while ((run[run.length - 1] ?? 0) + stepDeg <= toDeg + 1e-9) run.push((run[run.length - 1] ?? 0) + stepDeg);
  const degrees = [...run, ...run.slice(1, -1).toReversed().map((deg) => 360 - deg), 360];
  // Cook round 60 (dims `DIAL_SOLID_FORM`): faces the dial camera only ever sees from behind are left out, so the skirt
  // fits the triangle budget: the inner wall round the near side and the outer wall round the far side.
  const { skirt, culled } = DIAL_SOLID_FORM;
  // Cook round 61: and the lip round the far side short of the doorway's arc, which rolls away from the camera there.
  const lipCulled = (from: number, to: number): boolean => Math.min(offOf(from), offOf(to)) >= culled.lipFromDeg - 1e-9 && Math.max(offOf(from), offOf(to)) <= culled.lipToDeg + 1e-9;
  const drawn = (band: number, from: number, to: number): boolean =>
    band === 0 ? Math.max(offOf(from), offOf(to)) > culled.innerWithinDeg : band === faces.length - 1 ? Math.min(offOf(from), offOf(to)) < culled.outerFromDeg : band === 2 ? !lipCulled(from, to) : true;
  // Cook round 60 (dims `DIAL_SOLID_FORM.skirt`): the contact shadow on the floor round the housing's foot, laid first so
  // the housing lies over it, on its own coarser columns out to `goneByDeg` either side of +z and no further.
  const start = positions.length / 3;
  const n = skirt.rows.length;
  skirt.columnsDeg.forEach((deg, c) => {
    const angle = (deg * Math.PI) / 180;
    const fade = smoothFall(skirt.fullToDeg, skirt.goneByDeg, Math.abs(deg));
    for (const { by, alpha } of skirt.rows) add((foot + by) * Math.sin(angle), 0, (foot + by) * Math.cos(angle), [0, 1, 0], 0, alpha * fade);
    // Each quad faces up: wound from the smaller radius to the larger, and toward the larger angle.
    if (c > 0) for (let r = 1; r < n; r += 1) quad(start + (c - 1) * n + r - 1, start + (c - 1) * n + r, start + c * n + r, start + c * n + r - 1);
  });
  const first = positions.length / 3;
  degrees.forEach((deg, i) => {
    const angle = (deg * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const shade = shadeAt(angle);
    bandsAt(dialTopAt(angle)).forEach(([radius, up, slope, value, alpha, shaded]) => add(radius * sin, up, radius * cos, [slope * sin, 1, slope * cos], shaded ? value * shade : value, alpha));
    if (i > 0) {
      for (const [k, [from, to]] of faces.entries()) {
        if (!drawn(k, degrees[i - 1] ?? 0, deg)) continue;
        const a = first + (i - 1) * across + from;
        const b = first + (i - 1) * across + to;
        quad(a, b, b + across, a + across);
      }
    }
  });

  // The scale: radial marks on the top, in from the outer edge, a hair over it; none at the qibla, which has its own.
  const up: Rgb3 = [0, 1, 0];
  const lift = 0.002;
  const markAt = (angle: number, from: number, to: number, wide: number, value: number, height: number, normal: Rgb3 = up): void => {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const corners = [from, to].flatMap((radius) =>
      [-1, 1].map((side) => {
        const halfWide = (side * wide) / 2;
        return add(radius * sin + halfWide * cos, height, radius * cos - halfWide * sin, normal, value, 1);
      }),
    );
    const [a = 0, b = 0, c = 0, d = 0] = corners;
    indices.push(a, d, b, a, c, d);
  };
  for (let deg = ticks.everyDeg; deg < 360; deg += ticks.everyDeg) {
    // None on the far arc, behind the door at every reading and given way through its doorway.
    if (Math.min(deg, 360 - deg) > ticks.uptoDeg) continue;
    const major = deg % ticks.majorEveryDeg === 0;
    const kind = major ? ticks.major : ticks.minor;
    const angle = (deg * Math.PI) / 180;
    markAt(angle, outer - ticks.inset - kind.length, outer - ticks.inset, kind.width, kind.level * shadeAt(angle), dialTopAt(angle) + lift);
  }
  const top = dialTopAt(0);
  // The qibla mark: across the whole top. Cook round 60 (dims `DIAL_SOLID_FORM.qiblaWall`): it runs on down the lip and
  // the outer wall to the floor, part of the housing, and the floor past it is bare.
  markAt(0, inner + ticks.inset, outer - ticks.inset, qibla.width, qibla.level, dialTopAt(0) + lift);
  const [w, proud, value] = [qibla.width / 2, 0.002, DIAL_SOLID_FORM.qiblaWall.level];
  face([[-w, top, outer + proud], [w, top, outer + proud], [w, top - lipDrop, lipEnd + proud], [-w, top - lipDrop, lipEnd + proud]], value, [0, 1, tilt.lip]);
  face([[-w, top - lipDrop, lipEnd + proud], [w, top - lipDrop, lipEnd + proud], [w, 0, foot + proud], [-w, 0, foot + proud]], value, [0, 1, tilt.outer]);

  // The pointer, built at +z: its shade, then the needle.
  const pointerFirst = positions.length / 3;
  // Cook round 61: the needle's vertices that lie on the floor, which stay there as it rides the rim (`turnDialPointer`).
  const grounded = addNeedle(top, face);
  const pointerCount = positions.length / 3 - pointerFirst;

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: positions.length / 3 }, () => [0, 0]).flat(), 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  // The far arc that shows through the open doorway while the door faces the viewer (`turnDialPointer`).
  const far = Array.from({ length: pointerFirst }, (_, i) => i).filter((i) => {
    const off = Math.abs(Math.atan2(positions[i * 3] ?? 0, positions[i * 3 + 2] ?? 0));
    return off > (DIAL_INSTRUMENT.doorway.fromDeg * Math.PI) / 180;
  });
  geometry.userData.far = {
    indices: far,
    alphas: far.map((i) => colors[i * 4 + 3] ?? 0),
    heights: far.map((i) => (positions[i * 3 + 1] ?? y) - y),
    floor: y,
    weights: far.map((i) => 1 - smoothFall((DIAL_INSTRUMENT.doorway.fromDeg * Math.PI) / 180, (DIAL_INSTRUMENT.doorway.toDeg * Math.PI) / 180, Math.abs(Math.atan2(positions[i * 3] ?? 0, positions[i * 3 + 2] ?? 0)))),
  };
  geometry.userData.pointer = {
    first: pointerFirst,
    count: pointerCount,
    grounded,
    positions: positions.slice(pointerFirst * 3),
    normals: normals.slice(pointerFirst * 3),
    yaw: Number.NaN,
  };
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The far arc of `buildDialRing`: its vertices, their alpha and height over the ring's floor as built, and how far each gives way. */
interface DialFar {
  readonly indices: readonly number[];
  readonly alphas: readonly number[];
  readonly heights: readonly number[];
  readonly floor: number;
  readonly weights: readonly number[];
}

interface DialPointer {
  readonly first: number;
  readonly count: number;
  /** Cook round 61: the first `grounded` of them lie on the floor and do not ride the rim. */
  readonly grounded: number;
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  yaw: number;
}

/**
 * Cook round 53: turns the dial's pointer (built at +z by `buildDialRing`) to the door's heading, the same turn about y
 * as the door's own (assembly.ts `rig.turn.rotation.y`), and lets the far arc give way where the open doorway shows
 * it. It writes only those vertices, and only when the yaw has changed, so a dial at rest uploads nothing.
 */
export function turnDialPointer(geometry: BufferGeometry, yawRad: number): void {
  const pointer = geometry.userData.pointer as DialPointer;
  if (pointer.yaw === yawRad) return;
  pointer.yaw = yawRad;
  // The far arc stands behind the shut door, but wherever the leaves stand open the doorway shows it, where it read as a
  // seam across the corridor (round 12). There it gives way, and it is whole again once the door is shut and turned off.
  // It sinks as well as fades: the ring writes depth (materials.ts `dialRing`), so a wall faded to nothing at its full
  // height still hid the corridor behind it, a dark slab across the doorway (r85 S14b). Sunk, it lies on the floor
  // behind the plinth, out of the doorway's view.
  const far = geometry.userData.far as DialFar;
  const through = smoothFall(DIAL_LEAVES.shutByDeg, DIAL_INSTRUMENT.doorway.turnedDeg, Math.abs((yawRad * 180) / Math.PI));
  const color = geometry.getAttribute('color') as Float32BufferAttribute;
  const position = geometry.getAttribute('position') as Float32BufferAttribute;
  far.indices.forEach((index, k) => {
    color.setW(index, (far.alphas[k] ?? 0) * (1 - through * (far.weights[k] ?? 0)));
    // Every column past `fromDeg` goes down whole: one left part way up still stood over the plinth in the doorway's corners.
    position.setY(index, far.floor + (far.heights[k] ?? 0) * (1 - through));
  });
  color.needsUpdate = true;
  const [cos, sin] = [Math.cos(yawRad), Math.sin(yawRad)];
  // It rides on the rim, which stands higher round the far side; its shade on the floor stays on the floor.
  const riseOnRim = dialTopAt(yawRad) - dialTopAt(0);
  const normal = geometry.getAttribute('normal') as Float32BufferAttribute;
  for (let k = 0; k < pointer.count; k += 1) {
    const [x = 0, py = 0, z = 0] = pointer.positions.slice(k * 3, k * 3 + 3);
    const [nx = 0, ny = 0, nz = 0] = pointer.normals.slice(k * 3, k * 3 + 3);
    position.setXYZ(pointer.first + k, x * cos + z * sin, py + (k < pointer.grounded ? 0 : riseOnRim), -x * sin + z * cos);
    normal.setXYZ(pointer.first + k, nx * cos + nz * sin, ny, -nx * sin + nz * cos);
  }
  position.needsUpdate = true;
  normal.needsUpdate = true;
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
