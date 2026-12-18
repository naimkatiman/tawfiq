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
import { CANVAS, CENTRE_X, DOOR, HOME, LIMITS, SOURCE, boxOfDisc, height, toCanvas, width, type Box } from '../contract/stage';
import { applyPose, buildDoorRig, visibleMeshes, type DoorRig } from './assembly';
import { DIAL_INSTRUMENT, DIAL_SOLID_FORM, DOOR_BASE_Y, DOORWAY, FRAME_FRONT_Z, GROUND, PLINTH, VIEWS } from './dims';
import { buildDialRing, dialTopAt, groundAlphaAt, turnDialPointer } from './geometry.stage';
import { dialLeavesOf } from './look';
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
  corridor: false,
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

  // Cook round 57: on the 0.45 arm the offered token hangs wholly in front of the shut leaves, under the doorway's
  // point, inside the doorway and the frame, and the arm shows between the hinge and the token.
  it('hangs the offered token on its arm under the point of the doorway, in front of the shut leaves', () => {
    const ask = posed(setting(STANCES.ask));
    const token = boundsOf(ask.camera, [ask.rig.tokens.hollow]);
    const doorway = toCanvas(DOOR.doorway);
    const outline = toCanvas(DOOR.frame);
    // Its top stands clear under the leaves' point, not over the inner order and the seam (round 56: 11 px over it).
    expect(token.top).toBeGreaterThan(doorway.top + TOLERANCE);
    expect(token.left).toBeGreaterThan(doorway.left);
    expect(token.right).toBeLessThan(doorway.right);
    expect(token.bottom).toBeLessThan(toCanvas(DOOR.boltsDown).top);
    expect(token.left).toBeGreaterThan(outline.left);
    expect(token.right).toBeLessThan(outline.right);
    // The arm's bar runs at least 15 px from its knuckle to the token's rim.
    const arm = boundsOf(ask.camera, [ask.rig.arm]);
    expect(token.top - arm.top).toBeGreaterThan(15);
    expect(arm.right - arm.left).toBeLessThan(token.right - token.left);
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
    (['food', 'prayer', 'qibla', 'daily'] as const).forEach((check, i) => {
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

  it('keeps the S01 labels clear of the plinth front', () => {
    const plinthBox = boundsOf(rest.camera, [plinth]);
    expect(plinthBox.bottom + CANVAS.top).toBeLessThanOrEqual(HOME.labels.top);
  });

  it('lays the floor opaque under the plinth and in the ground box, and fades it out by the foot of the canvas', () => {
    // Under the plinth, where the contact shadow lies, the floor is opaque. Round 31, lead decision: the floor is an
    // ellipse round the plinth as the camera sees it (dims `GROUND.pool`), so the plinth's front corners stand at its
    // rim, and at the plinth's foot on the centre line it is a little under whole.
    for (const [x, z] of [[-1.3, -0.6], [1.3, -0.6], [0, 0], [0, 0.4]] as const) expect(groundAlphaAt(x, z)).toBe(1);
    // Cook round 43, lead decision: lit beside the plinth's front corners (dims `GROUND.pool`), gone before the canvas side.
    for (const [x, z] of [[-1.3, 0.6], [1.3, 0.6]] as const) expect(groundAlphaAt(x, z)).toBeGreaterThan(0.4);
    for (const [x, z] of [[-1.44, 0.4], [1.44, 0.4]] as const) expect(groundAlphaAt(x, z)).toBeGreaterThan(0.4);
    for (const [x, z] of [[-1.68, 0.4], [1.68, 0.4]] as const) expect(groundAlphaAt(x, z)).toBe(0);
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
    const light = [rig.ground, rig.dialRing, rig.blob, rig.beyond, rig.spill, rig.floorSpill];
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
    // Round 11: the ring and its qibla mark lie further out (cook round 53: dims DIAL_INSTRUMENT), and the floor with them.
    const falling = (GROUND.dial.frontFrom + GROUND.dial.frontTo) / 2;
    expect(groundAlphaAt(2, falling, 1)).toBeLessThan(groundAlphaAt(0, falling, 1));
    expect(groundAlphaAt(0, falling, 1)).toBeLessThan(1);
    expect(groundAlphaAt(0, DIAL_INSTRUMENT.inner / GROUND.rise.squash, 1)).toBeGreaterThan(0.5);
    expect(groundAlphaAt(0, DIAL_INSTRUMENT.pointer.tip / GROUND.rise.squash, 1)).toBeGreaterThan(0.3);
  });

  // Round 14, lead decision: the camera tilted 15 degrees toward the front, so the door reads less squat, the ring still whole.
  // Round 23, lead decision: 22 degrees, from 25, with the camera nearer and the dial lower in the canvas.
  // Cook round 53: the whole ring inside the canvas is the instrument's own test (below).
  it('looks down at 22 degrees', () => {
    const [x, y, z] = VIEWS.dial.position.map((value, i) => value - (VIEWS.dial.lookAt[i] ?? 0));
    expect((Math.atan2(y ?? 0, Math.hypot(x ?? 0, z ?? 0)) * 180) / Math.PI).toBeCloseTo(22, 1);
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

  // Cook round 50: ajar at 30 and turned past about 60, the near leaf stood out past the frame's side
  // (round 49 at 85: a dark slab beside the jamb). Shut while turned away, no leaf shows outside the frame at any reading.
  it('keeps both leaves inside the frame on the canvas at every reading', { timeout: 30_000 }, () => {
    for (let deltaDeg = -85; deltaDeg <= 85; deltaDeg += 5) {
      const { rig, camera } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
      const outline = boundsOf(camera, [rig.root.getObjectByName('frame') as Mesh]);
      const leaf = boundsOf(camera, [...rig.leaves.left.children, ...rig.leaves.right.children] as Mesh[]);
      expect(leaf.left, `${deltaDeg} degrees`).toBeGreaterThanOrEqual(outline.left);
      expect(leaf.right, `${deltaDeg} degrees`).toBeLessThanOrEqual(outline.right);
    }
  });

  // Cook round 53, from the split test's variant B: the whole ring stands clear of the plinth at every reading, inside the
  // canvas, its majors at least 2 CSS px wide, and the pointer on the door's own axis.
  describe('the instrument (round 53)', () => {
    type Pt = { readonly x: number; readonly y: number };
    const hullOf = (points: readonly Pt[]): readonly Pt[] => {
      const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y);
      const cross = (o: Pt, a: Pt, b: Pt): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
      const chain = (list: readonly Pt[]): Pt[] =>
        list.reduce<Pt[]>((kept, q) => {
          const next = [...kept];
          while (next.length >= 2 && cross(next[next.length - 2] as Pt, next[next.length - 1] as Pt, q) <= 0) next.pop();
          return [...next, q];
        }, []);
      return [...chain(sorted).slice(0, -1), ...chain(sorted.toReversed()).slice(0, -1)];
    };
    /** How far inside a convex outline a point lies, in px; negative outside. */
    const depthInside = (outline: readonly Pt[], q: Pt): number =>
      Math.min(
        ...outline.map((a, i) => {
          const b = outline[(i + 1) % outline.length] as Pt;
          return ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
        }),
      );
    const camera = makeCamera(VIEWS.dial, VIEWPORT);
    const project = (x: number, y: number, z: number): Pt => projectPoint(camera, [x, y, z], VIEWPORT);
    const { inner, outer, lip, outerRun, ticks, pointer } = DIAL_INSTRUMENT;
    /** The width across a mark of the scale at its outer end, in CSS px. */
    const widthAt = (deg: number, wide: number): number => {
      const angle = (deg * Math.PI) / 180;
      const [s, c, r, y] = [Math.sin(angle), Math.cos(angle), outer - ticks.inset, dialTopAt(angle)];
      const a = project(r * s + (wide / 2) * c, y, r * c - (wide / 2) * s);
      const b = project(r * s - (wide / 2) * c, y, r * c + (wide / 2) * s);
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    it('stands the whole rim clear of the plinth at every reading, none of it behind it', () => {
      for (let deltaDeg = -85; deltaDeg <= 85; deltaDeg += 5) {
        const yaw = (deltaDeg * Math.PI) / 180;
        const corners = [-1, 1].flatMap((sx) =>
          [-1, 1].flatMap((sz) =>
            [0, PLINTH.height].map((y) => {
              const [x, z] = [(sx * PLINTH.width) / 2, (sz * PLINTH.depth) / 2];
              return project(x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw));
            }),
          ),
        );
        const outline = hullOf(corners);
        for (let deg = 0; deg < 360; deg += 2.5) {
          const angle = (deg * Math.PI) / 180;
          for (const radius of [inner, outer]) {
            const [x, z] = [radius * Math.sin(angle), radius * Math.cos(angle)];
            // Only the far side can fall behind the plinth; the near side passes in front of its foot or under it.
            if (z > 0) continue;
            expect(depthInside(outline, project(x, dialTopAt(angle), z)), `${deltaDeg} degrees, rim at ${deg}`).toBeLessThan(0);
          }
        }
      }
    });

    // Round 23, lead decision: the dial draws nothing under the stage's dial foot (contract/stage.ts DOOR.dialFoot), and the
    // words under the dial hang from it (screens/targets.ts DIAL_FOOT). Cook round 61: the qibla mark stops at the
    // housing's foot, and the lowest the ring draws is the outer edge of its contact shadow on the floor (dims
    // DIAL_SOLID_FORM.skirt), faded to nothing there, about 2 px over that line. No vertex of it, at any alpha, falls below.
    it.each([0, 40, -40, 85, -85])('keeps every vertex of the ring at or above the stage dial foot at a reading of %i degrees', (deltaDeg) => {
      const { rig, camera: seen } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
      expect(boundsOf(seen, [rig.dialRing]).bottom).toBeLessThanOrEqual(toCanvas(DOOR.dial).bottom + DOOR.dialFoot - DOOR.dial.bottom);
    });

    it('keeps the whole ring and the pointer inside the canvas at every reading', () => {
      const foot = outer + lip + outerRun;
      for (let deg = 0; deg < 360; deg += 2.5) {
        const angle = (deg * Math.PI) / 180;
        const point = project(foot * Math.sin(angle), 0, foot * Math.cos(angle));
        expect(point.x).toBeGreaterThan(24);
        expect(point.x).toBeLessThan(VIEWPORT.width - 24);
        expect(point.y).toBeLessThan(VIEWPORT.height - 24);
        if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > (85 * Math.PI) / 180) continue;
        const tip = project(pointer.tip * Math.sin(angle), dialTopAt(angle), pointer.tip * Math.cos(angle));
        expect(tip.x).toBeGreaterThan(8);
        expect(tip.x).toBeLessThan(VIEWPORT.width - 8);
      }
    });

    it('draws every major of the scale at least 2 CSS px wide and the minors at least 1', () => {
      for (let deg = ticks.everyDeg; deg <= ticks.uptoDeg; deg += ticks.everyDeg) {
        const major = deg % ticks.majorEveryDeg === 0;
        expect(widthAt(deg, major ? ticks.major.width : ticks.minor.width), `${deg}`).toBeGreaterThanOrEqual(major ? 2 : 1);
      }
    });

    // Cook round 60: round 59's pointer (no contact shade) measured 36.9 x 34.6 CSS px turned 40 degrees off
    // (S14) and 39.2 x 40.3 aligned (S14b); critics called it "a small grey spike, easily missed". The needle is at least 1.3
    // times that each way, and aligned its point lands on the qibla mark's run down the outer wall, which shows past it.
    it('draws the needle at least 1.3 times round 59 pointer each way, its point on the qibla mark when aligned', () => {
      const round59 = { 40: [36.9, 34.6], 0: [39.2, 40.3] } as const;
      for (const deltaDeg of [40, 0] as const) {
        const { rig } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
        const { first, count } = rig.dialRing.geometry.userData.pointer as { first: number; count: number };
        const position = rig.dialRing.geometry.getAttribute('position');
        const color = rig.dialRing.geometry.getAttribute('color');
        const points = Array.from({ length: count }, (_, k) => first + k)
          .filter((i) => color.getW(i) === 1)
          .map((i) => project(position.getX(i), position.getY(i), position.getZ(i)));
        const [w, h] = [Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y))];
        expect(w, `${deltaDeg} wide`).toBeGreaterThanOrEqual(1.3 * round59[deltaDeg][0]);
        expect(h, `${deltaDeg} tall`).toBeGreaterThanOrEqual(1.3 * round59[deltaDeg][1]);
      }
      // Cook round 61: the needle's edge falls to `tipHeight` at its point, round 60's height there, so the point lands where it did.
      const point = project(0, GROUND.y + dialTopAt(0) + DIAL_SOLID_FORM.needle.tipHeight, pointer.tip);
      const lipEnd = project(0, GROUND.y + dialTopAt(0) - DIAL_INSTRUMENT.lipDrop, outer + lip);
      const foot = project(0, GROUND.y, outer + lip + outerRun);
      expect(point.y).toBeGreaterThan(lipEnd.y);
      expect(point.y).toBeLessThan(foot.y - 1);
    });

    // Cook round 61: r76 S14 read the needle "a flat white triangle": turned 40 degrees, the facet away
    // from the camera had its back to it, so one facet filled the needle. With the lower ridge both facets either side of
    // it face the camera, each over 30 CSS px square, at every reading out to 60 degrees either way.
    it('shows both facets either side of the needle ridge at every reading to 60 degrees off', () => {
      const ring = buildDialRing();
      const { first, count } = ring.userData.pointer as { first: number; count: number };
      // The body's four facets and four walls, 28 vertices, follow its cast shade (geometry.stage.ts `addNeedle`).
      const facets = [0, 6].map((at) => first + count - 28 + at);
      for (let deltaDeg = -60; deltaDeg <= 60; deltaDeg += 5) {
        turnDialPointer(ring, (-deltaDeg * Math.PI) / 180);
        const position = ring.getAttribute('position');
        for (const start of facets) {
          const [a, b, c] = [0, 1, 2].map((k) => project(position.getX(start + k), position.getY(start + k), position.getZ(start + k)));
          if (a === undefined || b === undefined || c === undefined) throw new Error('facet');
          // Screen y runs down, so a face toward the camera, wound counter-clockwise, has a negative cross product.
          const area = -((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
          expect(area, `${deltaDeg} degrees, facet at ${start - first}`).toBeGreaterThan(30);
        }
      }
    });

    // Cook round 60 and 61 (dims DIAL_SOLID_FORM.culled): each band of the housing it leaves out turns its normal (its own
    // tilt, geometry.stage.ts `bandsAt`) away from the dial camera, which stands highest at the dial view (the travel to it
    // comes up from the standard view, lower still): the inner wall round the near side, the lip and the outer wall round
    // the far side. Each is checked at its two edges, every 2.5 degrees over the span it is left out on, either side of +z.
    it('leaves out only inner wall, lip and outer wall turned away from the dial camera', () => {
      const { innerWithinDeg, outerFromDeg, lipFromDeg, lipToDeg } = DIAL_SOLID_FORM.culled;
      const { innerRun, lipDrop, tilt } = DIAL_INSTRUMENT;
      const [cx, cy, cz] = VIEWS.dial.position;
      const left = [
        { band: 'inner wall', fromDeg: 0, toDeg: innerWithinDeg, slope: tilt.inner, edges: (top: number) => [[inner - innerRun, 0], [inner, top]] as const },
        { band: 'lip', fromDeg: lipFromDeg, toDeg: lipToDeg, slope: tilt.lip, edges: (top: number) => [[outer, top], [outer + lip, top - lipDrop]] as const },
        { band: 'outer wall', fromDeg: outerFromDeg, toDeg: 180, slope: tilt.outer, edges: (top: number) => [[outer + lip, top - lipDrop], [outer + lip + outerRun, 0]] as const },
      ];
      for (const { band, fromDeg, toDeg, slope, edges } of left) {
        for (let deg = fromDeg; deg <= toDeg; deg += 2.5) {
          for (const side of [-1, 1]) {
            const angle = (side * deg * Math.PI) / 180;
            const [s, c] = [Math.sin(angle), Math.cos(angle)];
            for (const [radius, up] of edges(dialTopAt(angle))) {
              const toward = [cx - radius * s, cy - GROUND.y - up, cz - radius * c];
              const facing = slope * s * (toward[0] ?? 0) + (toward[1] ?? 0) + slope * c * (toward[2] ?? 0);
              expect(facing, `${band} at ${side * deg}`).toBeLessThan(0);
            }
          }
        }
      }
    });

    it('stands the pointer on the door axis at every reading', () => {
      for (const deltaDeg of [0, 40, -40, 85]) {
        const { rig } = posed(setting({ pose: 'dial', deltaDeg, hint: false }));
        const yaw = rig.turn.rotation.y;
        const { first, count } = rig.dialRing.geometry.userData.pointer as { first: number; count: number };
        const position = rig.dialRing.geometry.getAttribute('position');
        const tip = Array.from({ length: count }, (_, k) => first + k).find((i) => Math.abs(Math.hypot(position.getX(i), position.getZ(i)) - pointer.tip) < 1e-4);
        expect(tip).toBeDefined();
        const at = tip ?? 0;
        expect(position.getX(at)).toBeCloseTo(pointer.tip * Math.sin(yaw), 4);
        expect(position.getZ(at)).toBeCloseTo(pointer.tip * Math.cos(yaw), 4);
      }
    });

    // The ring writes depth (materials.ts `dialRing`), so a part faded to nothing still hides what lies behind it: no
    // triangle of it, at any alpha, may stand where the open doorway looks past the plinth onto the corridor (r85 S14b).
    it('keeps every part of the ring, faded or not, out of the open doorway at every reading the leaves stand open', () => {
      const ring = buildDialRing();
      const position = ring.getAttribute('position');
      const index = ring.getIndex();
      const [cx, cy, cz] = VIEWS.dial.position;
      const opening = { half: DOORWAY.halfWidth, top: DOOR_BASE_Y + DOORWAY.spring };
      /** Whether a world point shows through the doorway at this yaw: its ray crosses the door's front in the opening and misses the plinth. */
      const seenThrough = (yaw: number, [px, py, pz]: Vec3): boolean => {
        // Into door space, where the plinth and the doorway stand square.
        const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
        const local = (x: number, y: number, z: number): Vec3 => [x * c - z * s, y, x * s + z * c];
        const from = local(cx, cy, cz);
        const to = local(px, py, pz);
        const along = (t: number): Vec3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
        if (to[2] >= FRAME_FRONT_Z) return false;
        const [x, y] = along((from[2] - FRAME_FRONT_Z) / (from[2] - to[2]));
        if (Math.abs(x) >= opening.half || y <= DOOR_BASE_Y || y >= opening.top) return false;
        // The slab test against the plinth's box, the segment from the camera to the point.
        const box: readonly (readonly [number, number])[] = [[-PLINTH.width / 2, PLINTH.width / 2], [GROUND.y, PLINTH.height], [-PLINTH.depth / 2, PLINTH.depth / 2]];
        let [enter, leave] = [0, 1];
        box.forEach(([low, high], axis) => {
          const [a, d] = [from[axis] ?? 0, (to[axis] ?? 0) - (from[axis] ?? 0)];
          if (Math.abs(d) < 1e-12) {
            if (a < low || a > high) [enter, leave] = [1, 0];
            return;
          }
          const [t0, t1] = [(low - a) / d, (high - a) / d].toSorted((p, q) => p - q);
          [enter, leave] = [Math.max(enter, t0 ?? 0), Math.min(leave, t1 ?? 1)];
        });
        return enter > leave;
      };
      const corner = (i: number): Vec3 => [position.getX(i), position.getY(i), position.getZ(i)];
      const triangles = Array.from({ length: (index?.count ?? 0) / 3 }, (_, k) => [0, 1, 2].map((j) => index?.getX(k * 3 + j) ?? 0));
      let checked = 0;
      for (let deltaDeg = -30; deltaDeg <= 30; deltaDeg += 1) {
        if ((dialLeavesOf(deltaDeg) ?? 0) <= 0) continue;
        const yaw = (-deltaDeg * Math.PI) / 180;
        turnDialPointer(ring, yaw);
        checked += 1;
        for (const [a = 0, b = 0, d = 0] of triangles) {
          const [p, q, r] = [corner(a), corner(b), corner(d)];
          // The corners, the edge midpoints and the centre of each triangle.
          for (const [u, v] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [1 / 3, 1 / 3]] as const) {
            const w = 1 - u - v;
            const point: Vec3 = [p[0] * u + q[0] * v + r[0] * w, p[1] * u + q[1] * v + r[1] * w, p[2] * u + q[2] * v + r[2] * w];
            expect(seenThrough(yaw, point), `reading ${deltaDeg}, ring at ${point.map((n) => n.toFixed(3)).join(', ')}`).toBe(false);
          }
        }
      }
      expect(checked).toBeGreaterThan(40);
    });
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
