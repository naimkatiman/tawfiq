/**
 * What the door stands on and what lies around it (spec section 4.1): the plinth with its
 * sockets, the roundels, the hollow steps, the ground disc, the contact shadow and the two
 * unlit surfaces that are the light through the doorway.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix4, ShapeUtils, Vector2 } from 'three';
import type { Check, RakaatCount } from '../contract';
import {
  BEYOND,
  BLOB,
  DOOR_BASE_Y,
  FRAME_FRONT_Z,
  GRAIN_TILE,
  GROUND,
  PLINTH,
  PLINTH_FRONT_Z,
  ROUNDEL,
  SOCKET,
  SPILL,
  STEPS,
  type Arch,
} from './dims';
import { extrude } from './extrude';
import { glyphOutlines } from './glyphs';
import { INLAY_TINT } from './look';
import { mergeMeshes, toGeometry, transformMesh, translateMesh, type MeshData } from './mesh';
import { bossProfile, pinProfile, revolve } from './revolve';
import { archOutline, circleOutline, rectOutline, roundedRect } from './shapes';

const STAND_UP = new Matrix4().makeRotationX(-Math.PI / 2);
const NO_FIRE = (): readonly [number, number, number] => [0, 0, 0];
/** How far a socket boss is sunk into the plinth front, so no seam shows at its foot. */
const SOCKET_ROOT = 0.01;
/** The top of a glyph's wall, where the chamfer meets it: a little under the face, as a side face reads. */
const INLAY_WALL_TOP = [0.8, 0.8, 0.8] as const;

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
  const boss = revolve(bossProfile(SOCKET.radius, SOCKET.height + SOCKET_ROOT, SOCKET.bevel), { segments: SOCKET.segments, uvTile: GRAIN_TILE });
  const sockets = Object.values(ROUNDEL.x).map((x) => translateMesh(boss, x, ROUNDEL.y, PLINTH_FRONT_Z - SOCKET_ROOT));
  return toGeometry(mergeMeshes([body, ...sockets]));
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
    holeFrontEdge: { bevel: ROUNDEL.inlay.bevel, segments: 1 },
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
  return toGeometry(mergeMeshes([base, face, stem]), NO_FIRE);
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
  const halfWidth = BEYOND.width / 2;
  const spring = BEYOND.height * BEYOND.springShare;
  const rise = BEYOND.height - spring;
  // The arcs of a pointed arch that is `rise` tall over `halfWidth`.
  const centre = (rise ** 2 - halfWidth ** 2) / (2 * halfWidth);
  const arch: Arch = { halfWidth, spring, radius: halfWidth + centre, centre };
  const outline = archOutline(arch, BEYOND.arcSegments).map(([x, y]) => ({ x, y }));
  const positions = outline.flatMap((p) => [p.x, p.y + BEYOND.bottom, BEYOND.z]);
  const alphas = outline.map((p) => BEYOND.alphaBottom + (BEYOND.alphaTop - BEYOND.alphaBottom) * (p.y / BEYOND.height));
  return flatGeometry(positions, alphas, fanIndices(outline), [0, 0, 1]);
}

/** The spill: light on the plinth top, from the front edge of the threshold out to the front edge of the plinth. */
export function buildSpill(): BufferGeometry {
  const y = DOOR_BASE_Y + SPILL.lift;
  const near = FRAME_FRONT_Z;
  const far = PLINTH_FRONT_Z - PLINTH.topBevel;
  const positions = [
    -SPILL.nearWidth / 2, y, near,
    SPILL.nearWidth / 2, y, near,
    SPILL.farWidth / 2, y, far,
    -SPILL.farWidth / 2, y, far,
  ];
  const alphas = [SPILL.alphaNear, SPILL.alphaNear, SPILL.alphaFar, SPILL.alphaFar];
  // Seen from above, with z toward the viewer, this order is counter-clockwise.
  return flatGeometry(positions, alphas, [0, 2, 1, 0, 3, 2], [0, 1, 0]);
}

/** The ground disc: solid to `solidRadius`, then fading to nothing at its rim. */
export function buildGround(): BufferGeometry {
  const radii: number[] = [GROUND.solidRadius];
  for (let ring = 1; ring <= GROUND.falloffRings; ring += 1) {
    radii.push(GROUND.solidRadius + ((GROUND.radius - GROUND.solidRadius) * ring) / GROUND.falloffRings);
  }
  const positions: number[] = [0, GROUND.y, 0];
  const alphas: number[] = [1];
  const indices: number[] = [];
  radii.forEach((radius, ring) => {
    const t = ring / GROUND.falloffRings;
    const alpha = 1 - t * t * (3 - 2 * t);
    for (let s = 0; s < GROUND.segments; s += 1) {
      const angle = (Math.PI * 2 * s) / GROUND.segments;
      positions.push(radius * Math.cos(angle), GROUND.y, radius * Math.sin(angle));
      alphas.push(alpha);
    }
  });
  const at = (ring: number, s: number): number => 1 + ring * GROUND.segments + (s % GROUND.segments);
  for (let s = 0; s < GROUND.segments; s += 1) {
    // With z toward the viewer, a triangle that faces up runs clockwise in the x, z plane.
    indices.push(0, at(0, s + 1), at(0, s));
    for (let ring = 0; ring + 1 < radii.length; ring += 1) {
      indices.push(at(ring, s), at(ring, s + 1), at(ring + 1, s + 1));
      indices.push(at(ring, s), at(ring + 1, s + 1), at(ring + 1, s));
    }
  }
  return flatGeometry(positions, alphas, indices, [0, 1, 0]);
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
