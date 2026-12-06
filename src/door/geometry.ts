/**
 * The door, built once from numbers (spec section 4.1): frame, leaf, bolt, token, arm and the
 * steel pins. The plinth and everything that lies around it are in `geometry.stage.ts` and
 * the textures in `textures.ts`. All of them are exported from here.
 *
 * Each builder is pure. It returns a new geometry every call, in the coordinates of the
 * group the part hangs from: door space for the frame and the steel, the hinge for a leaf, a
 * bolt and the arm.
 */
import { BufferGeometry, type Float32BufferAttribute, Matrix4, ShapeUtils, Vector2 } from 'three';
import {
  ARM,
  BASE_BLOCK,
  BEAD,
  BOLT,
  DOORWAY,
  FRAME,
  FRAME_BACK_Z,
  FRAME_FRONT_Z,
  GRAIN_TILE,
  INNER_FRONT_Z,
  INNER_ORDER,
  LEAF,
  LEAF_PIVOT,
  PINS,
  REVEAL,
  SEAL_PIN,
  SOCKET,
  TOKEN,
  TOKEN_SEAT,
  archHeightAt,
  offsetArch,
} from './dims';
import { extrude } from './extrude';
import { INLAY_TINT, OCCLUSION } from './look';
import { collectMesh, FIRE_ATTRIBUTE, mergeMeshes, toGeometry, transformMesh, translateMesh, type MeshCollector, type MeshData, type Rgb, type Vec2 } from './mesh';
import { discProfile, pinProfile, revolve, type ProfilePoint } from './revolve';
import { archBand, circleOutline, halfArch, rectOutline, roundedRect, starOutline, tabbedRect } from './shapes';

export { buildGrain, buildBlob, type Grain } from './textures';
export { buildBacking, buildBeyond, buildFeedShade, buildBlobQuad, buildDialRing, buildFloorSpill, buildGround, buildPlinth, buildRoundel, buildSill, buildSpill, buildSteps, turnDialPointer } from './geometry.stage';

const grey = (level: number): Rgb => [level, level, level];

/** Turns a part built lying down, extruded along z, to stand up: its z becomes world y. */
const STAND_UP = new Matrix4().makeRotationX(-Math.PI / 2);
/** Turns the axis of a revolved part from z to x. */
const AXIS_TO_X = new Matrix4().makeRotationY(Math.PI / 2);

const PIN_BEVEL = 0.005;

/**
 * How dark the far end of a cut is painted, as a multiplier on the albedo. A piercing seen
 * from above shows its lower wall; lit evenly that wall reads as a pale splinter inside the
 * star. Falling into shade with depth, it reads as the thickness of the leaf.
 */
const CUT_SHADE = { seatDeep: 0.35 } as const;

function frameMesh(): MeshData {
  const opening = offsetArch(DOORWAY, REVEAL);
  const outer = extrude({
    outline: archBand(FRAME.arch, opening, FRAME.arcSegments, FRAME.arcSegments),
    holes: [circleOutline(TOKEN_SEAT.x, TOKEN_SEAT.y, TOKEN_SEAT.radius, TOKEN_SEAT.segments)],
    back: FRAME_BACK_Z,
    front: FRAME_FRONT_Z,
    frontEdge: { bevel: FRAME.bevel, segments: FRAME.bevelSegments },
    backEdge: { bevel: FRAME.backBevel, segments: 1 },
    holeBackEdge: { bevel: TOKEN_SEAT.bevel, segments: 1 },
    tints: { wall: grey(OCCLUSION.revealWall), holeWall: grey(OCCLUSION.revealWall), holeWallDeep: grey(CUT_SHADE.seatDeep) },
    uvTile: GRAIN_TILE,
  });
  const inner = extrude({
    outline: archBand(opening, DOORWAY, INNER_ORDER.arcSegments, INNER_ORDER.arcSegments),
    back: INNER_FRONT_Z - INNER_ORDER.depth,
    front: INNER_FRONT_Z,
    frontEdge: { bevel: INNER_ORDER.bevel, segments: INNER_ORDER.bevelSegments },
    backEdge: { bevel: INNER_ORDER.bevel / 2, segments: 1 },
    tints: { front: grey(OCCLUSION.reveal), wall: grey(OCCLUSION.revealWall) },
    uvTile: GRAIN_TILE,
  });
  // The bead: a rounded moulding standing on the outer order's face, rooted a little into it.
  const bead = extrude({
    outline: archBand(offsetArch(DOORWAY, BEAD.outer), offsetArch(DOORWAY, BEAD.inner), BEAD.segments, BEAD.segments),
    back: FRAME_FRONT_Z - BEAD.sunk,
    front: FRAME_FRONT_Z + BEAD.proud,
    frontEdge: { bevel: BEAD.proud * 0.9, segments: 3 },
    capBack: false,
    uvTile: GRAIN_TILE,
  });
  const blockReach = FRAME_FRONT_Z + BASE_BLOCK.proud;
  const block = (side: 1 | -1): MeshData => {
    const near = side * (DOORWAY.halfWidth + REVEAL - BASE_BLOCK.proud);
    const far = side * (FRAME.arch.halfWidth + BASE_BLOCK.proud);
    const lying = extrude({
      outline: roundedRect(Math.min(near, far), -blockReach, Math.max(near, far), blockReach, BASE_BLOCK.cornerRadius, BASE_BLOCK.cornerSegments),
      back: 0,
      front: BASE_BLOCK.height,
      frontEdge: { bevel: BASE_BLOCK.bevel, segments: 2 },
      uvTile: GRAIN_TILE,
    });
    return transformMesh(lying, STAND_UP);
  };
  return mergeMeshes([outer, inner, bead, block(-1), block(1), openSocket()]);
}

/** A value from `away` (turned from the key) to `toward` (turned to it). */
const between = (span: { readonly away: number; readonly toward: number }) => (toKey: number): number => span.away + (span.toward - span.away) * toKey;

/**
 * Round 11: the floor of the token's seat. Rounds 12 to 21: a recess, a lid or a dish (dims `TOKEN_SEAT`). Cook round
 * 53, from the split test's variant A: the seat as a finished porcelain cup, in the 140 triangles of round 19's lid.
 * From the face (`SOCKET.lip`) a short slope falls into a crisp shaded groove (`groove`), the inner wall falls to its
 * foot (`foot`), and a fan closes it with a porcelain floor a step under the face. Every point lies inside the hole, so
 * the frame's own hole wall stands behind the cup's and the seated token, which covers the hole, hides all of it.
 * Values turn with the key on the upper left (dims `SOCKET.tint`): the groove darker where it faces the key, lighter
 * where it turns from it; the wall's foot full porcelain all round; the floor's edge a step darker under the wall turned
 * from the key. The floor ring stands where the foot does with the floor's normal and value: more vertices, no more
 * triangles.
 */
function openSocket(): MeshData {
  const mesh = collectMesh();
  const { segments, radius } = TOKEN_SEAT;
  const [keyX, keyY] = SOCKET.key;
  const ring = (
    [share, depth, tiltDeg]: readonly [number, number, number],
    level: (toKey: number) => number,
  ): readonly number[] =>
    Array.from({ length: segments }, (_, i) => {
      const angle = (Math.PI * 2 * i) / segments;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const tilt = (tiltDeg * Math.PI) / 180;
      // How square this part of the wall faces the key: its normal leans toward the axis, so -(c, s) across the face.
      const toKey = (1 - (c * keyX + s * keyY)) / 2;
      const [x, y] = [TOKEN_SEAT.x + radius * share * c, TOKEN_SEAT.y + radius * share * s];
      return mesh.add({
        position: [x, y, FRAME_FRONT_Z - depth],
        normal: [-c * Math.sin(tilt), -s * Math.sin(tilt), Math.cos(tilt)],
        uv: [x / GRAIN_TILE, y / GRAIN_TILE],
        color: grey(Math.min(1, level(toKey))),
      });
    });
  const { tint } = SOCKET;
  const lip = ring(SOCKET.lip, () => tint.lip);
  const groove = ring(SOCKET.groove, between(tint.groove));
  const foot = ring(SOCKET.foot, between(tint.foot));
  const floor = ring([SOCKET.foot[0], SOCKET.foot[1], 0], between(tint.floorEdge));
  const floorZ = FRAME_FRONT_Z - SOCKET.foot[1];
  const centre = mesh.add({ position: [TOKEN_SEAT.x, TOKEN_SEAT.y, floorZ], normal: [0, 0, 1], uv: [TOKEN_SEAT.x / GRAIN_TILE, TOKEN_SEAT.y / GRAIN_TILE], color: grey(tint.floorCentre) });
  const band = (from: readonly number[], to: readonly number[]): void =>
    to.forEach((point, i) => {
      const next = (i + 1) % to.length;
      const [a, b] = [from[i] ?? point, from[next] ?? point];
      mesh.triangle(a, point, to[next] ?? point);
      mesh.triangle(a, to[next] ?? point, b);
    });
  floor.forEach((point, i) => mesh.triangle(centre, point, floor[(i + 1) % floor.length] ?? point));
  band(foot, groove);
  band(groove, lip);
  return mesh.finish();
}

/** Outer order, inner order and base blocks as one mesh, in door space. Round 13: the threshold is the slate sill, laid in the plinth (geometry.stage.ts `buildSill`). */
export function buildFrame(): BufferGeometry {
  return toGeometry(frameMesh(), (x, y) => [x, y, 0]);
}

function leafMesh(): MeshData {
  const edge = LEAF.inset;
  const rim = LEAF.inset + LEAF.border.width;
  const outline = halfArch(offsetArch(DOORWAY, -edge), -edge, edge, LEAF.arcSegments);
  const panelArch = offsetArch(DOORWAY, -rim);
  const withinBorder = halfArch(panelArch, -rim, rim, LEAF.arcSegments);
  const lowerPanel = rectOutline(-panelArch.halfWidth, rim, -rim, LEAF.lockRail.from + LEAF.lockRail.stepInset);
  const upperPanel = halfArch(panelArch, -rim, LEAF.lockRail.to - LEAF.lockRail.stepInset, LEAF.arcSegments);

  const face = LEAF.thickness;
  const field = face - LEAF.fieldSunk;
  const top = face + LEAF.border.proud;
  // The slab: everything below the sunk field. The stars stand on it as inlays (`buildStars`).
  const slab = extrude({
    outline,
    back: 0,
    front: field,
    backEdge: { bevel: LEAF.bevel, segments: 1 },
    tints: { front: grey(OCCLUSION.field) },
    uvTile: GRAIN_TILE,
  });
  // The rails: the leaf face, open over the two star panels.
  const rails = extrude({
    outline,
    holes: [lowerPanel, upperPanel],
    back: field,
    front: face,
    holeFrontEdge: { bevel: LEAF.fieldBevel, segments: 1 },
    uvTile: GRAIN_TILE,
  });
  // The border rail, proud of the face all round. It lies on the rails, so it needs no back.
  const border = extrude({
    outline,
    holes: [withinBorder],
    back: face,
    front: top,
    frontEdge: { bevel: Math.min(LEAF.bevel, LEAF.border.proud) * 0.85, segments: LEAF.border.bevelSegments },
    holeFrontEdge: { bevel: LEAF.border.bevel, segments: LEAF.border.bevelSegments },
    capBack: false,
    uvTile: GRAIN_TILE,
  });
  // Built as the left leaf in door space with its back at z 0, then moved so the hinge
  // edge of its face is the origin.
  return translateMesh(mergeMeshes([slab, rails, border]), LEAF_PIVOT.x, 0, -LEAF.thickness);
}

/**
 * The left leaf, about its hinge: x runs from the hinge edge toward the centre line, its
 * face is z 0 and its body lies behind that. The fire coordinate puts it back in door space, shut.
 */
export function buildLeaf(): BufferGeometry {
  return toGeometry(leafMesh(), LEAF_FIRE);
}

/** Leaf space to door space, shut, and the mark that lets the baked shade fall on it. */
const LEAF_FIRE = (x: number, y: number): readonly [number, number, number] => [x - LEAF_PIVOT.x, y, 1];

/**
 * The ten star inlays of the left leaf, in the leaf's space: each set into the sunk field and
 * standing proud of it, with a chamfer that catches the key on every point. They are a mesh of
 * their own because they take their own glaze: porcelain on the slate leaf.
 */
export function buildStars(): BufferGeometry {
  const field = LEAF.thickness - LEAF.fieldSunk;
  const stars = LEAF.star.columns.flatMap((column) =>
    LEAF.star.rows.map((row) =>
      extrude({
        outline: starOutline(-column, row, LEAF.star.outer, LEAF.star.inner, LEAF.star.points),
        back: field - LEAF.star.seat,
        front: field + LEAF.star.raise,
        frontEdge: { bevel: LEAF.star.bevel, segments: LEAF.star.bevelSegments },
        tints: { wallDeep: grey(LEAF.star.wallDeep) },
        miterLimit: LEAF.star.miterLimit,
        // The back lies inside the slab and is never seen.
        capBack: false,
        uvTile: GRAIN_TILE,
      }),
    ),
  );
  return toGeometry(translateMesh(mergeMeshes(stars), LEAF_PIVOT.x, 0, -LEAF.thickness), LEAF_FIRE);
}

/**
 * The astragal of the left leaf, in the leaf's space: a thin strip on its back along the
 * meeting edge, reaching past the centre line so the shut leaves leave no gap to see through.
 * It stops under the head of the leaf, so it never shows above the arch.
 */
export function buildAstragal(): BufferGeometry {
  const { reach, under, thickness, gap, headClear, headSegments } = LEAF.astragal;
  const left = -LEAF.inset - under;
  const leafArch = offsetArch(DOORWAY, -LEAF.inset);
  // Counter-clockwise: along the foot, then back along a head that follows the arch just under the leaves.
  const head = Array.from({ length: headSegments + 1 }, (_, i): Vec2 => {
    const x = reach + ((left - reach) * i) / headSegments;
    return [x, archHeightAt(leafArch, x) - headClear];
  });
  const strip = extrude({
    outline: [[left, LEAF.inset], [reach, LEAF.inset], ...head],
    back: -gap - thickness,
    front: -gap,
    frontEdge: { bevel: thickness / 4, segments: 1 },
    backEdge: { bevel: thickness / 4, segments: 1 },
    tints: { front: grey(OCCLUSION.revealWall) },
    uvTile: GRAIN_TILE,
  });
  return toGeometry(translateMesh(strip, LEAF_PIVOT.x, 0, -LEAF.thickness), LEAF_FIRE);
}

/**
 * The right leaf: the same triangles, drawn mirrored by its group. Only the fire coordinate
 * is its own, because the baked shade falls on one side of the door and not the other.
 */
export function mirrorLeaf(left: BufferGeometry): BufferGeometry {
  const right = new BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) right.setAttribute(name, left.getAttribute(name));
  right.setIndex(left.getIndex());
  const fire = left.getAttribute(FIRE_ATTRIBUTE).clone();
  for (let i = 0; i < fire.count; i += 1) fire.setX(i, -fire.getX(i));
  right.setAttribute(FIRE_ATTRIBUTE, fire);
  right.boundingBox = left.boundingBox?.clone() ?? null;
  right.boundingSphere = left.boundingSphere?.clone() ?? null;
  return right;
}

function boltMesh(): MeshData {
  const half = BOLT.width / 2;
  const quarter = BOLT.depth / 4;
  const body = (tab: number): readonly Vec2[] =>
    tabbedRect(-half, 0, half, BOLT.length, BOLT.cornerRadius, BOLT.cornerSegments, {
      half: BOLT.tenonHalf,
      reach: tab,
      radius: BOLT.tenonRadius,
      segments: 2,
    });
  const plain = roundedRect(-half, 0, half, BOLT.length, BOLT.cornerRadius, BOLT.cornerSegments);
  const edge = { bevel: BOLT.bevel, segments: BOLT.bevelSegments };
  // Four layers, back to front. The outer two are the same plain box with the same bevel and
  // butt on the centre line. The middle two carry the lap: a mortise in the second quarter
  // and a tenon in the third. Turned about its long axis, the bolt swaps the two, so the
  // other bolt's tenon fills this one's mortise. A cap is kept only where some of it shows.
  const back = extrude({ outline: plain, back: 0, front: quarter, backEdge: edge, uvTile: GRAIN_TILE });
  const mortise = extrude({ outline: body(-BOLT.lap / 2), back: quarter, front: 2 * quarter, capFront: false, capBack: false, uvTile: GRAIN_TILE });
  const tenon = extrude({ outline: body(BOLT.lap / 2), back: 2 * quarter, front: 3 * quarter, uvTile: GRAIN_TILE });
  const front = extrude({ outline: plain, back: 3 * quarter, front: BOLT.depth, frontEdge: edge, capBack: false, uvTile: GRAIN_TILE });
  return mergeMeshes([back, mortise, tenon, front, boltPin(1), boltPin(-1)]);
}

/** Round 12: the pivot pin's head on one face of the bolt, `side` 1 the front and -1 the back. */
function boltPin(side: 1 | -1): MeshData {
  const { along, radius, proud, root, edge, rootTint, segments } = BOLT.pin;
  const head = revolve(
    [
      { r: 0, z: proud, nr: 0, nz: 1 },
      { r: radius - edge, z: proud, nr: 0, nz: 1 },
      { r: radius, z: proud - edge, nr: 1, nz: 0 },
      { r: radius, z: -root, nr: 1, nz: 0 },
    ],
    { segments, uvTile: GRAIN_TILE },
  );
  // Its root falls into shade where it meets the face.
  const colors = head.colors.map((value, i) => ((head.positions[i - (i % 3) + 2] ?? 0) < 0 ? value * rootTint : value));
  const shaded: MeshData = { ...head, colors };
  const placed = side === 1 ? shaded : transformMesh(shaded, new Matrix4().makeScale(1, 1, -1));
  return translateMesh(placed, 0, along, side === 1 ? BOLT.depth : 0);
}

/**
 * One bolt about its hinge, stowed: it stands up the y axis and its back lies on the frame
 * face. The fire coordinate is where each point lands in door space once the bolt is down,
 * for the baked shade and the glaze ramp. The bolt is the same seen
 * from the front and from the back but for its middle quarters, so the right bolt, the same
 * triangles turned about the long axis, looks like the left one at rest.
 */
export function buildBolt(): BufferGeometry {
  return toGeometry(boltMesh(), (x, y) => [y - BOLT.hinge.x, BOLT.hinge.y - x, 0]);
}

/** Round 32: the soft key as the pin's edge sees it, up and to the left (fire.ts `firedToKey`). */
const SEAL_PIN_KEY = [-0.57, 0.82] as const;

/**
 * Round 26: the porcelain pin of a sealed stop (dims `SEAL_PIN`), about the point where the two bars meet, its face
 * toward the viewer. The fire coordinate is door space. Cook round 66: a boss. A rim revolved as a bead, lit where it
 * turns to the key on the upper left and a step deeper where it turns away, as round 32's edge was, its wall shading
 * into its root all round, though the boss overhangs both long edges of the bars and its root enters them only at the
 * sides (dims `SEAL_PIN`); inside it a flat field a step lower, sharing the rim's inner foot vertex for vertex, and a
 * keyhole cut into the field, its walls falling into shade with depth onto a dark floor.
 */
export function buildSealPin(): BufferGeometry {
  const { radius, inner, proud, outerEdge, edgeSegments, field, keyhole, root, rootTint, segments, keyLift, innerLift, keyShade } = SEAL_PIN;
  const floor = field - keyhole.depth;
  // The rim runs up from the field in one band to the top of its outer edge, which rounds over to the wall.
  const rim = revolve(
    [{ r: inner, z: field, nr: -1, nz: 0 }, ...roundOver(radius - outerEdge, proud - outerEdge, outerEdge, edgeSegments), { r: radius, z: -root, nr: 1, nz: 0 }],
    { segments, uvTile: GRAIN_TILE },
  );
  const rimColors = rim.colors.map((value, i) => {
    const v = i - (i % 3);
    const x = rim.positions[v] ?? 0;
    const y = rim.positions[v + 1] ?? 0;
    if (Math.hypot(x, y) > radius - 1e-6 && (rim.positions[v + 2] ?? 0) < proud - outerEdge - 1e-6) return value * rootTint;
    const nx = rim.normals[v] ?? 0;
    const ny = rim.normals[v + 1] ?? 0;
    const facing = nx * SEAL_PIN_KEY[0] + ny * SEAL_PIN_KEY[1];
    // The side that turns in to the field takes a softer lift than the outer edge.
    const lift = nx * x + ny * y < 0 ? innerLift : keyLift;
    return value * (1 + lift * Math.max(0, facing) - keyShade * Math.max(0, -facing));
  });
  const hole = keyholeOutline();
  const face = collectMesh();
  // The field's outline is the rim's inner foot, at the angles `revolve` puts it.
  const foot = Array.from({ length: segments }, (_, i): Vec2 => [inner * Math.cos((Math.PI * 2 * i) / segments), inner * Math.sin((Math.PI * 2 * i) / segments)]);
  flatFace(face, foot, [hole.toReversed()], field, grey(1));
  // The keyhole's walls face into it, at `wall` of the albedo at the field and `deep` at the floor.
  let along = 0;
  hole.forEach(([x0, y0], i) => {
    const [x1, y1] = hole[(i + 1) % hole.length] ?? [x0, y0];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const normal = [-(y1 - y0) / length, (x1 - x0) / length, 0] as const;
    const corner = (x: number, y: number, z: number, run: number, tint: number): number =>
      face.add({ position: [x, y, z], normal, uv: [run / GRAIN_TILE, z / GRAIN_TILE], color: grey(tint) });
    face.quad(corner(x0, y0, field, along, keyhole.wall), corner(x1, y1, field, along + length, keyhole.wall), corner(x1, y1, floor, along + length, keyhole.deep), corner(x0, y0, floor, along, keyhole.deep));
    along += length;
  });
  flatFace(face, hole, [], floor, grey(keyhole.floor));
  return toGeometry(mergeMeshes([{ ...rim, colors: rimColors }, face.finish()]), (x, y) => [x, y + BOLT.hinge.y, 0]);
}

/** Cook round 66: a quarter round about (`cr`, `cz`) from its top over to its outer side, each point with its own normal. */
function roundOver(cr: number, cz: number, radius: number, segments: number): readonly ProfilePoint[] {
  return Array.from({ length: segments + 1 }, (_, k) => {
    const angle = (Math.PI / 2) * (1 - k / segments);
    return { r: cr + radius * Math.cos(angle), z: cz + radius * Math.sin(angle), nr: Math.cos(angle), nz: Math.sin(angle) };
  });
}

/** Cook round 66: the pin's keyhole (dims `SEAL_PIN.keyhole`), counter-clockwise: a round head over a slot widening to its foot. */
function keyholeOutline(): readonly Vec2[] {
  const { head, headY, slotTop, slotFoot, footY, headSegments } = SEAL_PIN.keyhole;
  // The head runs from where the slot's right side meets it, over the top, to where its left side does.
  const join = Math.asin(slotTop / head);
  const from = -Math.PI / 2 + join;
  const to = (3 * Math.PI) / 2 - join;
  const arc = Array.from({ length: headSegments + 1 }, (_, k): Vec2 => {
    const angle = from + ((to - from) * k) / headSegments;
    return [head * Math.cos(angle), headY + head * Math.sin(angle)];
  });
  return [[slotFoot, footY], ...arc, [-slotFoot, footY]];
}

/** Cook round 66: a flat face at `z` toward the viewer, the outline less its holes, every vertex tinted `tint`. */
function flatFace(mesh: MeshCollector, outline: readonly Vec2[], holes: readonly (readonly Vec2[])[], z: number, tint: Rgb): void {
  const indices = [outline, ...holes].flat().map(([x, y]) => mesh.add({ position: [x, y, z], normal: [0, 0, 1], uv: [x / GRAIN_TILE, y / GRAIN_TILE], color: tint }));
  const faces = ShapeUtils.triangulateShape(
    outline.map(([x, y]) => new Vector2(x, y)),
    holes.map((hole) => hole.map(([x, y]) => new Vector2(x, y))),
  );
  for (const [a, b, c] of faces) {
    const [i, j, k] = [indices[a ?? -1], indices[b ?? -1], indices[c ?? -1]];
    if (i !== undefined && j !== undefined && k !== undefined) mesh.triangle(i, j, k);
  }
}

/**
 * The token about its own centre, face toward the viewer. A draft is a washer, its bore
 * closed at mid-depth by a dark Inlay web, and a signed token is solid. The fire coordinate
 * is measured from the arm hinge.
 */
export function buildToken(hollow: boolean): BufferGeometry {
  const profile = discProfile({
    radius: TOKEN.radius,
    thickness: TOKEN.thickness,
    fillet: TOKEN.fillet,
    filletSegments: TOKEN.filletSegments,
    dome: TOKEN.dome,
    domeSegments: TOKEN.domeSegments,
    ...(hollow ? { hole: { radius: TOKEN.holeRadius, fillet: TOKEN.holeFillet } } : {}),
  });
  const body = revolve(profile, { segments: TOKEN.segments, uvTile: GRAIN_TILE, closed: hollow });
  const mesh = hollow ? mergeMeshes([body, webFace(WEB_FRONT_NORMAL), webFace([0, 0, -1])]) : body;
  return toGeometry(mesh, (x, y) => [x, y + ARM.length, 0]);
}

/**
 * The seated web faces the key softbox square on, and even an Inlay albedo then mirrors it
 * as a grey disc. Its front is shaded as the floor of a bore that the rim above it hides
 * from the key: the normal leans down, so the glaze mirrors the dark below the door.
 * Offered, the token shows its back, which already faces away from the key.
 */
const WEB_FRONT_NORMAL = [0, -0.8, 0.6] as const;

function webFace(normal: readonly [number, number, number]): MeshData {
  const mesh = collectMesh();
  const z = (Math.sign(normal[2]) * TOKEN.web) / 2;
  const vertex = (x: number, y: number): number =>
    mesh.add({ position: [x, y, z], normal, uv: [x / GRAIN_TILE, y / GRAIN_TILE], color: INLAY_TINT });
  const centre = vertex(0, 0);
  const rim = Array.from({ length: TOKEN.segments }, (_, i) => {
    const angle = (Math.PI * 2 * i) / TOKEN.segments;
    return vertex(TOKEN.holeRadius * Math.cos(angle), TOKEN.holeRadius * Math.sin(angle));
  });
  rim.forEach((point, i) => mesh.triangle(centre, point, rim[(i + 1) % rim.length] ?? point));
  return mesh.finish();
}

/** The steel arm about its hinge: a knuckle on the hinge line and a bar that runs into the rim of the token. */
export function buildArm(): BufferGeometry {
  const knuckle = transformMesh(
    translateMesh(
      revolve(pinProfile(ARM.knuckle.radius, ARM.knuckle.length, PIN_BEVEL), { segments: ARM.knuckle.segments, uvTile: GRAIN_TILE }),
      0,
      0,
      -ARM.knuckle.length / 2,
    ),
    AXIS_TO_X,
  );
  const reach = ARM_SEATED_REACH;
  const bar = extrude({
    outline: rectOutline(-ARM.bar.width / 2, 0, ARM.bar.width / 2, reach),
    back: -ARM.bar.thickness / 2,
    front: ARM.bar.thickness / 2,
    frontEdge: { bevel: ARM.bar.thickness / 4, segments: 1 },
    backEdge: { bevel: ARM.bar.thickness / 4, segments: 1 },
    uvTile: GRAIN_TILE,
  });
  const geometry = toGeometry(mergeMeshes([knuckle, bar]));
  // Cook round 57: the bar's far end, every vertex past the knuckle, so `stretchArm` can carry it out.
  const position = geometry.getAttribute('position');
  const end = Array.from({ length: position.count }, (_, i) => i).filter((i) => position.getY(i) > ARM_END_FROM);
  geometry.userData.armEnd = { indices: end, y: end.map((i) => position.getY(i)), reach };
  return geometry;
}

/** Where the bar runs into the seated token's rim, from the hinge: round 56's bar, and the stretched bar's seated length. */
const ARM_SEATED_REACH = ARM.length - TOKEN.radius + ARM.bar.embed;
/** Past the knuckle's top and short of the bar's end bevel: vertices above this belong to the bar's far end. */
const ARM_END_FROM = (ARM.knuckle.radius + ARM_SEATED_REACH - ARM.bar.thickness / 4) / 2;

interface ArmEnd {
  readonly indices: readonly number[];
  readonly y: readonly number[];
  reach: number;
}

/**
 * Cook round 57 (dims `ARM_REACH`): carries the far end of the arm's bar to `reach` from the hinge, never
 * shorter than it is seated, so the bar runs from the knuckle into the rim of a token riding out along it. Only the end
 * moves; the knuckle and the bar's section stay as built, so a seated token keeps every pixel.
 */
export function stretchArm(geometry: BufferGeometry, reach: number): void {
  const end = geometry.userData.armEnd as ArmEnd;
  const target = Math.max(ARM_SEATED_REACH, reach);
  if (end.reach === target) return;
  end.reach = target;
  const position = geometry.getAttribute('position') as Float32BufferAttribute;
  const by = target - ARM_SEATED_REACH;
  end.indices.forEach((index, k) => position.setY(index, (end.y[k] ?? 0) + by));
  position.needsUpdate = true;
  geometry.computeBoundingSphere();
}

/** Everything of steel that does not move, in door space: four hinge pins, two bolt stops and the ears of the arm hinge. */
export function buildSteel(): BufferGeometry {
  const pin = (radius: number, length: number, segments: number): MeshData =>
    revolve(pinProfile(radius, length, PIN_BEVEL), { segments, uvTile: GRAIN_TILE });

  const hingePin = transformMesh(pin(PINS.hinge.radius, PINS.hinge.height, PINS.hinge.segments), STAND_UP);
  const hinges = [-1, 1].flatMap((side) =>
    PINS.hinge.heights.map((height) => translateMesh(hingePin, side * LEAF_PIVOT.x, height - PINS.hinge.height / 2, LEAF_PIVOT.z)),
  );

  const stopPin = pin(PINS.stop.radius, PINS.stop.length, PINS.stop.segments);
  const stopY = BOLT.hinge.y - BOLT.width / 2 - PINS.stop.radius;
  const stops = [-1, 1].map((side) => translateMesh(stopPin, side * PINS.stop.x, stopY, INNER_FRONT_Z));

  const ear = transformMesh(translateMesh(pin(PINS.ear.radius, PINS.ear.length, PINS.ear.segments), 0, 0, -PINS.ear.length / 2), AXIS_TO_X);
  const ears = [-1, 1].map((side) => translateMesh(ear, side * PINS.ear.x, ARM.hingeY, FRAME_FRONT_Z + TOKEN.proud));

  return toGeometry(mergeMeshes([...hinges, ...stops, ...ears]));
}
