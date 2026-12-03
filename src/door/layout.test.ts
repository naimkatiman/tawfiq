/**
 * Gate G16: the built door, posed and seen through the cameras of spec section 4.3, lands on
 * the pixel targets of `src/contract/stage.ts` within its tolerance.
 *
 * Nothing here is projected from a dimension constant. The door graph is built, posed with
 * `poseAt` and measured vertex by vertex with three's camera math, so a change to a hinge, a
 * bevel or a camera shows up as pixels. Every expected number is a target of `stage.ts`.
 */
import { describe, expect, it } from 'vitest';
import { type MeshBasicMaterial, PerspectiveCamera, Vector3, type Mesh } from 'three';
import type { DoorPose, DoorSetting, DoorStance, DoorState, Vec3 } from '../contract';
import { STANCES } from '../contract/samples';
import { CANVAS, CENTRE_X, DOOR, HOME, HOME_CENTRE, HOME_DOOR, LIMITS, SOURCE, ZONES, boxOfDisc, height, toCanvas, width, type Box } from '../contract/stage';
import { applyPose, buildDoorRig, visibleMeshes, type DoorRig } from './assembly';
import { DIAL_RING, GROUND, PLINTH, VIEWS } from './dims';
import { groundAlphaAt } from './geometry.stage';
import { makeCamera, projectBounds, projectPoint, worldVertices } from './layout';
import { poseAt } from './poses';

const VIEWPORT = { width: width(CANVAS), height: height(CANVAS) };
const TOLERANCE = LIMITS.tolerance;

const setting = (stance: DoorStance, patch: Partial<DoorSetting> = {}): DoorState => ({
  stance,
  form: 'live',
  token: 'hollow',
  view: 'standard',
  backing: 'ink',
  steps: null,
  roundel: null,
  visible: true,
  from: null,
  arrival: 'travel',
  ...patch,
});

interface Posed {
  readonly rig: DoorRig;
  readonly pose: DoorPose;
  readonly camera: PerspectiveCamera;
}

/** A door of its own, standing in a setting, with the camera where that setting puts it. */
function posed(state: DoorState, tier: 'high' | 'mid' | 'low' = 'mid'): Posed {
  const rig = buildDoorRig(tier);
  const pose = poseAt(state, 0);
  applyPose(rig, pose, { tier, cameraBehind: state.backing === 'camera', pressed: null });
  return { rig, pose, camera: makeCamera(pose.camera, VIEWPORT) };
}

const meshOf = (group: { readonly children: readonly unknown[] }): Mesh => group.children[0] as Mesh;
/** Bounds on the canvas of a set of meshes, every vertex at its own depth. */
const boundsOf = (camera: PerspectiveCamera, meshes: readonly Mesh[], keep?: (x: number, y: number, z: number) => boolean): Box =>
  projectBounds(camera, meshes.flatMap((mesh) => worldVertices(mesh, keep)), VIEWPORT);

const near = (actual: number, target: number, tolerance = TOLERANCE): void => {
  expect(Math.abs(actual - target), `got ${actual.toFixed(1)}, target ${target}`).toBeLessThanOrEqual(tolerance);
};
const nearBox = (actual: Box, target: Box): void => {
  near(actual.left, target.left);
  near(actual.right, target.right);
  near(actual.top, target.top);
  near(actual.bottom, target.bottom);
};
/** Only what stands above the plinth top can be seen: the foot of the threshold is buried in it. */
const abovePlinth = (_x: number, y: number): boolean => y >= 0;
const isFace = (_x: number, _y: number, z: number): boolean => z >= -1e-6;

describe('G16: the standard view', () => {
  const rest = posed(setting(STANCES.rest));
  const shut = posed(setting(STANCES.shut));
  const frame = rest.rig.root.getObjectByName('frame') as Mesh;
  const plinth = rest.rig.root.getObjectByName('plinth') as Mesh;

  it('lands the frame on its box', () => {
    nearBox(boundsOf(rest.camera, [frame], abovePlinth), toCanvas(DOOR.frame));
  });

  it('lands the doorway on its box at the leaf plane, spring line included', () => {
    const leaves = [meshOf(shut.rig.leaves.left), meshOf(shut.rig.leaves.right)];
    const doorway = boundsOf(shut.camera, leaves, isFace);
    nearBox(doorway, toCanvas(DOOR.doorway));
    // The hinge edge of a leaf is straight up to the spring line, where the arch begins.
    const hingeEdge = worldVertices(meshOf(shut.rig.leaves.left), (x, _y, z) => x < 1e-6 && z >= -1e-6);
    const spring = Math.min(...hingeEdge.map((point) => projectPoint(shut.camera, point, VIEWPORT).y));
    near(spring + CANVAS.top, DOOR.doorwaySpring);
  });

  it('seats the token on its disc, 62 px across', () => {
    const token = boundsOf(rest.camera, [rest.rig.tokens.hollow]);
    const seat = toCanvas(boxOfDisc(DOOR.tokenSeat));
    near((token.left + token.right) / 2, (seat.left + seat.right) / 2);
    near((token.top + token.bottom) / 2, (seat.top + seat.bottom) / 2);
    near(token.right - token.left, DOOR.tokenSeat.diameter);
  });

  it('holds the token out, on an ask, at about its offered place and at the same size', () => {
    const ask = posed(setting(STANCES.ask));
    const token = boundsOf(ask.camera, [ask.rig.tokens.hollow]);
    const offered = toCanvas(boxOfDisc(DOOR.tokenOffered));
    near((token.left + token.right) / 2, (offered.left + offered.right) / 2);
    near((token.top + token.bottom) / 2, (offered.top + offered.bottom) / 2);
    near(token.right - token.left, DOOR.tokenOffered.diameter);
    // It hangs in front of the shut leaves and leaves its seat empty above it.
    const seat = toCanvas(boxOfDisc(DOOR.tokenSeat));
    expect(token.top).toBeGreaterThan(seat.bottom - 2 * TOLERANCE);
  });

  it('lays the dropped bolts on their box, measured where they lie on the frame face', () => {
    const stop = posed(setting(STANCES.stop));
    const bolts = [meshOf(stop.rig.bolts.left), meshOf(stop.rig.bolts.right)];
    // The target was drawn at the plane the bolts hinge on. Their backs lie in that plane.
    const points = bolts.flatMap((bolt) => worldVertices(bolt));
    const backZ = Math.min(...points.map((point) => point[2]));
    const onFrame = projectBounds(stop.camera, points.filter((point) => point[2] <= backZ + 0.02), VIEWPORT);
    nearBox(onFrame, toCanvas(DOOR.boltsDown));
    // The bolts stand 0.16 proud, so what the viewer sees reaches a few px lower than that box.
    const seen = boundsOf(stop.camera, bolts);
    expect(seen.bottom - onFrame.bottom).toBeGreaterThan(0);
    expect(seen.bottom - onFrame.bottom).toBeLessThan(2 * TOLERANCE);
    near(seen.left, toCanvas(DOOR.boltsDown).left);
    near(seen.right, toCanvas(DOOR.boltsDown).right);
  });

  it('lands the plinth front on its box and keeps at least 16 px of plinth top in front of the threshold', () => {
    const front = boundsOf(rest.camera, [plinth], (_x, y) => y <= 0.56 - 0.03 + 1e-6);
    const target = toCanvas(DOOR.plinthFront);
    near(front.left, target.left);
    near(front.right, target.right);
    near(front.bottom, target.bottom);
    const top = boundsOf(rest.camera, [plinth], (_x, y) => y >= 0.56 - 1e-6);
    near(top.bottom, target.top);
    near(top.bottom, toCanvas({ ...DOOR.plinthFront, ...DOOR.plinthTop }).bottom);
    // The band runs from the front edge of the threshold to the front edge of the plinth top.
    // Round 13: the threshold is the slate sill laid in the plinth: the only part of it above the plinth top.
    const threshold = boundsOf(rest.camera, [plinth], (_x, y, z) => y > 0.56 + 1e-4 && z > 0.1);
    near(threshold.bottom, toCanvas({ ...DOOR.plinthFront, ...DOOR.plinthTop }).top);
    expect(top.bottom - threshold.bottom).toBeGreaterThanOrEqual(LIMITS.minPlinthBand);
  });

  it('spaces the roundels on their sockets, each at least 44 px across', () => {
    (['food', 'prayer', 'qibla'] as const).forEach((check, i) => {
      const target = DOOR.roundels[i];
      expect(target).toBeDefined();
      if (target === undefined) return;
      // The face of the roundel: the disc itself, without the stem that runs back into the plinth.
      const roundel = boundsOf(rest.camera, [rest.rig.roundels[check]], (_x, _y, z) => z >= 0);
      const disc = toCanvas(boxOfDisc(target));
      near((roundel.left + roundel.right) / 2, (disc.left + disc.right) / 2);
      near((roundel.top + roundel.bottom) / 2, (disc.top + disc.bottom) / 2);
      near(roundel.right - roundel.left, target.diameter);
      expect(roundel.right - roundel.left).toBeGreaterThanOrEqual(LIMITS.minTouch);
      expect(roundel.bottom - roundel.top).toBeGreaterThanOrEqual(LIMITS.minTouch);
    });
  });

  it('lays the floor opaque under the plinth and in the ground box, and fades it out by the foot of the canvas', () => {
    // Under the plinth, where the contact shadow lies, the floor is opaque. Round 31, lead decision: the floor is an
    // ellipse round the plinth as the camera sees it (dims `GROUND.pool`), so the plinth's front corners stand at its
    // rim, and at the plinth's foot on the centre line it is a little under whole.
    for (const [x, z] of [[-1.3, -0.6], [1.3, -0.6], [0, 0], [0, 0.4]] as const) expect(groundAlphaAt(x, z)).toBe(1);
    for (const [x, z] of [[-1.3, 0.6], [1.3, 0.6]] as const) expect(groundAlphaAt(x, z)).toBeLessThan(0.1);
    // The floor on the centre line, from the plinth front toward the viewer, and where each point lands on the canvas.
    const along = Array.from({ length: 300 }, (_, i) => 0.6 + i * 0.01).map((z) => ({ z, y: projectPoint(rest.camera, [0, 0, z], VIEWPORT).y }));
    const ground = toCanvas({ left: 0, right: 0, ...DOOR.ground });
    const atBoxTop = along.find((point) => point.y >= ground.top);
    expect(atBoxTop).toBeDefined();
    expect(groundAlphaAt(0, atBoxTop?.z ?? Number.NaN)).toBeGreaterThan(0.8);
    // Round 3: the floor is lit, so it must be gone where the canvas ends, or the canvas edge shows on the page.
    const atFoot = along.find((point) => point.y >= VIEWPORT.height - 1);
    expect(atFoot).toBeDefined();
    expect(groundAlphaAt(0, atFoot?.z ?? Number.NaN)).toBe(0);
    // The geometry carries the same falloff it is measured by.
    const color = rest.rig.ground.geometry.getAttribute('color');
    const position = rest.rig.ground.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 37) expect(color.getW(i)).toBeCloseTo(groundAlphaAt(position.getX(i), position.getZ(i)), 6);
  });
});

// Cook round 34, lead decision: home's picture is the standard view's, lifted by a pure shift of the lens.
describe('G16: home', () => {
  const rig = buildDoorRig('mid');
  const pose = poseAt(setting(STANCES.rest), 0);
  applyPose(rig, pose, { tier: 'mid', cameraBehind: false, pressed: null });
  const camera = makeCamera(pose.camera, VIEWPORT, 1);
  const frame = rig.root.getObjectByName('frame') as Mesh;
  const plinth = rig.root.getObjectByName('plinth') as Mesh;

  it('lands the frame on its box, its crown inside the canvas', () => {
    const box = boundsOf(camera, [frame], abovePlinth);
    nearBox(box, toCanvas(HOME_DOOR.frame));
    expect(box.top).toBeGreaterThan(0);
  });

  it('lands the plinth front, the token seat and the roundels on their targets', () => {
    const front = boundsOf(camera, [plinth], (_x, y) => y <= 0.56 - 0.03 + 1e-6);
    const target = toCanvas(HOME_DOOR.plinthFront);
    near(front.left, target.left);
    near(front.right, target.right);
    near(front.bottom, target.bottom);
    near(boundsOf(camera, [plinth], (_x, y) => y >= 0.56 - 1e-6).bottom, toCanvas({ ...HOME_DOOR.plinthFront, ...HOME_DOOR.plinthTop }).bottom);
    const token = boundsOf(camera, [rig.tokens.hollow]);
    near((token.top + token.bottom) / 2, HOME_DOOR.tokenSeat.y - CANVAS.top);
    (['food', 'prayer', 'qibla'] as const).forEach((check, i) => {
      const roundel = boundsOf(camera, [rig.roundels[check]], (_x, _y, z) => z >= 0);
      near((roundel.top + roundel.bottom) / 2, (HOME_DOOR.roundels[i]?.y ?? 0) - CANVAS.top);
    });
  });

  it('keeps the S01 labels clear of the plinth front', () => {
    expect(boundsOf(camera, [plinth]).bottom + CANVAS.top).toBeLessThanOrEqual(HOME.labels.top);
  });

  it('starts the floor in its box and has it gone by the foot of the canvas', () => {
    const along = Array.from({ length: 300 }, (_, i) => 0.6 + i * 0.01).map((z) => ({ z, y: projectPoint(camera, [0, 0, z], VIEWPORT).y }));
    const atBoxTop = along.find((point) => point.y >= HOME_DOOR.ground.top - CANVAS.top);
    expect(groundAlphaAt(0, atBoxTop?.z ?? Number.NaN)).toBeGreaterThan(0.8);
    const atFoot = along.find((point) => point.y >= VIEWPORT.height - 1);
    expect(atFoot === undefined ? 0 : groundAlphaAt(0, atFoot.z)).toBe(0);
  });

  it('centres the block between the top bar and the safe area when the pill ends on its mark', () => {
    expect(HOME_CENTRE.above).toBe(ZONES.topBar.bottom);
    expect(HOME_DOOR.frame.top - HOME_CENTRE.above).toBe(HOME_CENTRE.below - HOME_CENTRE.pillBottom);
  });
});

describe('G16: the leaves through the standard view', () => {
  const leavesOf = (state: DoorState): { readonly left: Box; readonly right: Box } => {
    const { rig, camera } = posed(state);
    return { left: boundsOf(camera, [meshOf(rig.leaves.left)], isFace), right: boundsOf(camera, [meshOf(rig.leaves.right)], isFace) };
  };

  it('leaves about 144 px of the doorway clear while looking, half way up it', () => {
    const { rig, camera } = posed(setting({ pose: 'looking', read: 'none' }, { backing: 'camera' }));
    const midY = (toCanvas(DOOR.doorway).top + toCanvas(DOOR.doorway).bottom) / 2;
    /**
     * How far a leaf reaches toward the centre line at the height of the middle of the
     * doorway. A leaf has corners only at its foot and its head, so each upright edge near
     * its free side is followed up from its foot to that height.
     */
    const reach = (leaf: Mesh): number => {
      const position = leaf.geometry.getAttribute('position');
      const corners = Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i)] as const);
      const widest = Math.max(...corners.map(([x]) => x));
      const lowest = Math.min(...corners.map(([, y]) => y));
      const feet = corners.filter(([x, y, z]) => x >= widest - 0.02 && y <= lowest + 0.02 && z >= -1e-6);
      leaf.updateWorldMatrix(true, false);
      const xs = feet.map(([x, , z]) => {
        let best = { x: 0, off: Number.POSITIVE_INFINITY };
        for (let y = lowest; y <= 2; y += 0.01) {
          const point = new Vector3(x, y, z).applyMatrix4(leaf.matrixWorld);
          const pixel = projectPoint(camera, [point.x, point.y, point.z], VIEWPORT);
          if (Math.abs(pixel.y - midY) < best.off) best = { x: pixel.x, off: Math.abs(pixel.y - midY) };
        }
        return best.x;
      });
      return xs.reduce((nearest, x) => (Math.abs(x - CENTRE_X) < Math.abs(nearest - CENTRE_X) ? x : nearest));
    };
    const clear = reach(meshOf(rig.leaves.right)) - reach(meshOf(rig.leaves.left));
    near(clear, DOOR.lookingOpening);
    // At its narrowest, at the foot, the opening still clears nine tenths of that.
    const { left, right } = leavesOf(setting({ pose: 'looking', read: 'none' }, { backing: 'camera' }));
    expect(right.left - left.right).toBeGreaterThan(DOOR.lookingOpening * 0.9);
  });

  it('leaves a gap of about 14 px at the centre while held', () => {
    const { left, right } = leavesOf(setting(STANCES.held, { backing: 'camera' }));
    near(right.left - left.right, DOOR.heldGap);
    near((left.right + right.left) / 2, CENTRE_X);
  });

  it('keeps each fired leaf a blade of about 31 px inside the doorway on a proceed', () => {
    const { left, right } = leavesOf(setting(STANCES.proceed));
    near(left.right - left.left, DOOR.proceedBlade);
    near(right.right - right.left, DOOR.proceedBlade);
  });

  it('never swings a leaf in front of the frame face', () => {
    for (const stance of [STANCES.rest, STANCES.held, STANCES.proceed, { pose: 'looking', read: 'none' } as const]) {
      const { rig } = posed(setting(stance));
      for (const leaf of [rig.leaves.left, rig.leaves.right]) {
        const reach = Math.max(...worldVertices(meshOf(leaf)).map((point) => point[2]));
        expect(reach).toBeLessThan(0.175);
      }
    }
  });
});

describe('G16: the dial view', () => {
  /** The box round the door and plinth, seen through the dial view at one reading. */
  const dialBox = (deltaDeg: number): Box => {
    const { rig, camera } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
    // Round 7: the light through the doorway and on the floor is lit on the dial; it is light, not the door or the plinth.
    const light = [rig.backdrop, rig.ground, rig.dialRing, rig.blob, rig.beyond, rig.spill, rig.floorSpill];
    return boundsOf(camera, visibleMeshes(rig).filter((mesh) => !light.includes(mesh)));
  };
  const target = toCanvas(DOOR.dial);

  it.each([0, 40, -40])('keeps the door and plinth inside their box at a reading of %i degrees', (deltaDeg) => {
    const box = dialBox(deltaDeg);
    expect(box.left).toBeGreaterThanOrEqual(target.left - TOLERANCE);
    expect(box.right).toBeLessThanOrEqual(target.right + TOLERANCE);
    expect(box.top).toBeGreaterThanOrEqual(target.top - TOLERANCE);
    expect(box.bottom).toBeLessThanOrEqual(target.bottom + TOLERANCE);
  });

  it.each([85, -85])('keeps them inside the sides and the foot of their box at a reading of %i degrees', (deltaDeg) => {
    const box = dialBox(deltaDeg);
    expect(box.left).toBeGreaterThanOrEqual(target.left - TOLERANCE);
    expect(box.right).toBeLessThanOrEqual(target.right + TOLERANCE);
    expect(box.bottom).toBeLessThanOrEqual(target.bottom + TOLERANCE);
  });

  // Round 18: a pointer turned with the door. Round 19, lead decision: it is gone; the notch is fixed to the world and
  // the door is the needle, so the ring, its notch included, is the same whatever the reading.
  it.each([0, 40, 85, -85])('keeps the ring and its notch fixed to the world at a reading of %i degrees', (deltaDeg) => {
    const { rig } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
    expect(rig.dialRing.visible).toBe(true);
    rig.dialRing.updateWorldMatrix(true, false);
    expect(rig.dialRing.matrixWorld.toArray()).toEqual(rig.root.matrixWorld.toArray());
  });

  /** Turned 85 degrees, the far haunch of the frame arch is the highest point, so it sets the box top. */
  it.each([85, -85])('keeps them under the top of their box at a reading of %i degrees', (deltaDeg) => {
    expect(dialBox(deltaDeg).top).toBeGreaterThanOrEqual(target.top - TOLERANCE);
  });

  it('rises no more than 10 px above the top of that box at the clamp, with the canvas edge well clear', () => {
    for (const deltaDeg of [85, -85]) {
      const top = dialBox(deltaDeg).top;
      expect(target.top - top).toBeLessThanOrEqual(10);
      expect(top).toBeGreaterThan(16);
    }
  });

  it('closes the floor in an arc round the plinth, gone by the foot of the canvas (round 6)', () => {
    const { rig, camera } = posed(setting({ pose: 'dial', deltaDeg: 0, hint: false }));
    const position = rig.ground.geometry.getAttribute('position');
    const color = rig.ground.geometry.getAttribute('color');
    rig.ground.updateWorldMatrix(true, false);
    const point = new Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.set(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(rig.ground.matrixWorld);
      // Every vertex that lands at or below the foot of the canvas is clear.
      if (projectPoint(camera, [point.x, point.y, point.z], VIEWPORT).y >= VIEWPORT.height - 1) expect(color.getW(i)).toBe(0);
    }
    // The fall toward the viewer bends: beside the plinth it is further on than on the centre line, so its edge is no straight line.
    // Round 10: the floor reaches on past the dial ring before it falls, so the ring is cut in a floor.
    // Round 11: the ring and its notch lie further out (dims DIAL_RING), and the floor with them.
    const falling = (GROUND.dial.frontFrom + GROUND.dial.frontTo) / 2;
    expect(groundAlphaAt(2, falling, 1)).toBeLessThan(groundAlphaAt(0, falling, 1));
    expect(groundAlphaAt(0, falling, 1)).toBeLessThan(1);
    expect(groundAlphaAt(0, DIAL_RING.inner / GROUND.rise.squash, 1)).toBeGreaterThan(0.5);
    expect(groundAlphaAt(0, (DIAL_RING.outer + DIAL_RING.notch.depth) / GROUND.rise.squash, 1)).toBeGreaterThan(0.3);
  });

  it('keeps the ring and its notch clear of the plinth at every yaw, and the notch above the canvas foot (rounds 11, 12)', () => {
    // The notch's point and the two ends of its base, on the bezel (round 19: a porcelain wedge, dims `DIAL_RING.notchMark`).
    const base = DIAL_RING.outer - DIAL_RING.notchMark.baseInset;
    const notch: readonly (readonly [number, number])[] = [
      [0, DIAL_RING.outer + DIAL_RING.notch.depth],
      [DIAL_RING.notchMark.baseHalf, base],
      [-DIAL_RING.notchMark.baseHalf, base],
    ];
    const reach = Math.hypot(PLINTH.width / 2 - PLINTH.cornerRadius, PLINTH.depth / 2 - PLINTH.cornerRadius) + PLINTH.cornerRadius;
    // Round 12: the whole ring, its lit inner bevel included, lies outside the plinth's reach.
    expect(DIAL_RING.inner - DIAL_RING.bevel - DIAL_RING.edge).toBeGreaterThan(reach);
    for (let deltaDeg = -85; deltaDeg <= 85; deltaDeg += 1) {
      const yaw = (-deltaDeg * Math.PI) / 180;
      for (const [x, z] of notch) {
        // Into the plinth's own frame, turned with the door.
        const px = x * Math.cos(yaw) - z * Math.sin(yaw);
        const pz = x * Math.sin(yaw) + z * Math.cos(yaw);
        const outside = Math.abs(px) > PLINTH.width / 2 || Math.abs(pz) > PLINTH.depth / 2;
        expect(outside || Math.hypot(px, pz) > reach).toBe(true);
      }
    }
    // Round 23, lead decision: the dial lower and larger, its lowest mark the tick past the notch, on its target and inside the canvas.
    const { camera } = posed(setting({ pose: 'dial', deltaDeg: 0, hint: false }));
    const { qiblaTick } = DIAL_RING;
    const tickEnd = projectPoint(camera, [0, 0, DIAL_RING.outer + DIAL_RING.notch.depth + qiblaTick.reach], VIEWPORT);
    near(tickEnd.y, toCanvas(DOOR.dial).bottom + DOOR.dialFoot - DOOR.dial.bottom);
    expect(tickEnd.y).toBeLessThan(VIEWPORT.height - 8);
    const ring = boundsOf(camera, [posed(setting({ pose: 'dial', deltaDeg: 0, hint: false })).rig.dialRing]);
    expect(ring.bottom).toBeLessThan(VIEWPORT.height - 8);
  });

  // Round 23, lead decision: the notch is the one mark the door lines up with; the tick at it is longer and heavier than the rest.
  it('marks the qibla with a notch larger than any tick and one tick past it, longer and heavier than the others', () => {
    const { qiblaTick, ticks, notch, notchMark, level } = DIAL_RING;
    // What shows of it past the notch's tip alone is more than twice a tick.
    expect(qiblaTick.reach).toBeGreaterThanOrEqual(2 * ticks.length);
    expect(qiblaTick.width).toBeGreaterThanOrEqual(1.4 * ticks.width);
    expect(level.lip).toBeGreaterThan(level.tick);
    expect(notch.depth).toBeGreaterThan(0.26);
    expect(notchMark.baseHalf).toBeGreaterThan(0.14);
    expect(notchMark.height).toBeGreaterThan(0.04);
    // On the door's axis: the tick points straight at the viewer from the notch's tip.
    const { camera } = posed(setting({ pose: 'dial', deltaDeg: 0, hint: false }));
    const from = projectPoint(camera, [0, 0, DIAL_RING.outer + notch.depth], VIEWPORT);
    const to = projectPoint(camera, [0, 0, DIAL_RING.outer + notch.depth + qiblaTick.reach], VIEWPORT);
    expect(Math.abs(from.x - VIEWPORT.width / 2)).toBeLessThan(0.5);
    expect(Math.abs(to.x - VIEWPORT.width / 2)).toBeLessThan(0.5);
    expect(to.y - from.y).toBeGreaterThan(4);
  });

  // Round 14, lead decision: the camera tilted 15 degrees toward the front, so the door reads less squat, the ring still whole.
  // Round 23, lead decision: 22 degrees, from 25, with the camera nearer and the dial lower in the canvas.
  it('looks down at 22 degrees and keeps the whole ring, its ticks and its notch inside the canvas', () => {
    const [x, y, z] = VIEWS.dial.position.map((value, i) => value - (VIEWS.dial.lookAt[i] ?? 0));
    expect((Math.atan2(y ?? 0, Math.hypot(x ?? 0, z ?? 0)) * 180) / Math.PI).toBeCloseTo(22, 1);
    const { camera } = posed(setting({ pose: 'dial', deltaDeg: 0, hint: false }));
    const outerMost = DIAL_RING.outer + DIAL_RING.lip + DIAL_RING.wall + DIAL_RING.ticks.gap + DIAL_RING.ticks.length;
    for (let deg = -DIAL_RING.reachDeg; deg <= DIAL_RING.reachDeg; deg += 2.5) {
      const angle = (deg * Math.PI) / 180;
      const point = projectPoint(camera, [outerMost * Math.sin(angle), 0, outerMost * Math.cos(angle)], VIEWPORT);
      expect(point.x).toBeGreaterThan(24);
      expect(point.x).toBeLessThan(VIEWPORT.width - 24);
      expect(point.y).toBeLessThan(VIEWPORT.height - 24);
    }
  });

  it('lays the path of light on the floor and fades it out inside the canvas at every reading (round 7)', { timeout: 30_000 }, () => {
    for (let deltaDeg = -85; deltaDeg <= 85; deltaDeg += 5) {
      const { rig, camera } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
      expect([rig.floorSpill.visible, rig.beyond.visible]).toEqual([true, true]);
      for (const mesh of [rig.floorSpill, rig.beyond]) {
        const position = mesh.geometry.getAttribute('position');
        const color = mesh.geometry.getAttribute('color');
        mesh.updateWorldMatrix(true, false);
        const point = new Vector3();
        for (let i = 0; i < position.count; i += 1) {
          point.set(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(mesh.matrixWorld);
          const { y } = projectPoint(camera, [point.x, point.y, point.z], VIEWPORT);
          // A lit vertex at or past the top or the foot of the canvas would show the canvas edge as a cut.
          if (y <= 1 || y >= VIEWPORT.height - 1) expect(color.getW(i) * (mesh.material as MeshBasicMaterial).opacity).toBeLessThan(0.02);
        }
      }
    }
  });

  it('stays inside the canvas at every yaw', { timeout: 30_000 }, () => {
    for (let deltaDeg = -180; deltaDeg <= 180; deltaDeg += 5) {
      const box = dialBox(deltaDeg);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(VIEWPORT.width);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(VIEWPORT.height);
    }
  });
});

describe('G16: the source view', () => {
  it('stands the door at about half size in the top of the canvas, above the slab', () => {
    const { rig, camera } = posed(setting(STANCES.stop, { view: 'source', form: 'sealed' }));
    const plinth = rig.root.getObjectByName('plinth') as Mesh;
    const frame = rig.root.getObjectByName('frame') as Mesh;
    const box = boundsOf(camera, [frame, plinth], (_x, y) => y >= 0);
    near(box.top + CANVAS.top, SOURCE.door.top);
    near(box.bottom + CANVAS.top, SOURCE.door.bottom);
    expect(box.bottom + CANVAS.top).toBeLessThan(SOURCE.slabTop);
    // Half the size it has in the standard view, give or take a tenth.
    const standard = posed(setting(STANCES.stop));
    const full = boundsOf(standard.camera, [standard.rig.root.getObjectByName('frame') as Mesh, standard.rig.root.getObjectByName('plinth') as Mesh], (_x, y) => y >= 0);
    const ratio = (box.bottom - box.top) / (full.bottom - full.top);
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.6);
    near((box.left + box.right) / 2, CENTRE_X);
  });
});

describe('G16: shade beside the jamb in S03, on every tier', () => {
  /** A point on the face of the right leaf, `along` its width from the hinge edge, at mid height. */
  const onRightLeaf = (rig: DoorRig, along: number): Vec3 => {
    const leaf = meshOf(rig.leaves.right);
    leaf.updateWorldMatrix(true, false);
    const point = new Vector3(along, 1, 0).applyMatrix4(leaf.matrixWorld);
    return [point.x, point.y, point.z];
  };
  const held = setting(STANCES.held, { backing: 'camera' });

  it.each(['mid', 'low'] as const)('paints at least 10 px of shade on the right leaf on the %s tier', (tier) => {
    const { rig, camera } = posed(held, tier);
    const { uShade, uShadeSize, uShadeSide } = rig.materials.door.uniforms;
    expect(uShade.value).toBeGreaterThan(0.25);
    expect(uShadeSide.value).toBe(1);
    // The shade is at half strength midway between its full core and its outer edge.
    const halfStrength = (uShadeSize.value.x * (uShadeSize.value.z + 1)) / 2;
    const widthPx = Math.abs(projectPoint(camera, onRightLeaf(rig, 0), VIEWPORT).x - projectPoint(camera, onRightLeaf(rig, halfStrength), VIEWPORT).x);
    expect(widthPx).toBeGreaterThanOrEqual(LIMITS.minJambShade);
  });

  it('leaves the shade to the shadow map on the high tier, where the jamb throws at least 10 px of it', () => {
    const { rig, camera } = posed(held, 'high');
    expect(rig.materials.door.uniforms.uShade.value).toBe(0);
    expect(rig.sun.castShadow).toBe(true);
    const frame = rig.root.getObjectByName('frame') as Mesh;
    expect(frame.castShadow && meshOf(rig.leaves.right).receiveShadow).toBe(true);

    // The edge that shades the leaf is the doorway edge of the inner order, the nearest thing between it and the Sun.
    const doorwayEdge = worldVertices(frame, (x, y, z) => x > 0 && y > 0.9 && y < 1.6 && z < 0.1);
    const edgeX = Math.min(...doorwayEdge.map((point) => point[0]));
    const edgeZ = Math.max(...doorwayEdge.filter((point) => point[0] < edgeX + 0.02).map((point) => point[2]));
    const toSun = rig.sun.position.clone().sub(rig.sun.target.position).normalize();
    /** True when the jamb stands between this point of the leaf and the Sun. */
    const shaded = (along: number): boolean => {
      const [x, , z] = onRightLeaf(rig, along);
      return x + ((edgeZ - z) * toSun.x) / toSun.z > edgeX;
    };
    let reach = 0;
    while (shaded(reach + 0.001) && reach < 0.5) reach += 0.001;
    const widthPx = Math.abs(projectPoint(camera, onRightLeaf(rig, 0), VIEWPORT).x - projectPoint(camera, onRightLeaf(rig, reach), VIEWPORT).x);
    expect(widthPx).toBeGreaterThanOrEqual(LIMITS.minJambShade);
  });
});
