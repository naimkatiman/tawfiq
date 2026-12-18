/**
 * Cross-check of the 3D pixel targets against the spec's own geometry. The spec states the
 * door in world units (section 4.1), the standard camera (section 4.3) and the pixel targets
 * (section 5) in three separate places. This projects the first through the second with a
 * plain pinhole and compares with the third, so a typo in `stage.ts` shows up without three.
 *
 * It covers only parts whose position the spec states outright. Gate G16, in
 * `src/door/layout.test.ts`, repeats the comparison with the real geometry and camera.
 */
import { describe, expect, it } from 'vitest';
import { CANVAS, CENTRE_X, DOOR, LIMITS, STANDARD_DROP, height, width, type Point } from './stage';

type Vec3 = readonly [x: number, y: number, z: number];

/** Standard view, section 4.3. */
const CAMERA = { position: [0, 3.55, 8.2], lookAt: [0, 1.75, 0], fovDeg: 30 } as const;

/** Section 4.1. The door stands on the plinth top. Its frame extrusion is centred on the door plane, z 0. */
const PLINTH = { top: 0.56, halfWidth: 1.3, frontZ: 0.6 } as const;
const FRAME_3D = { halfWidth: 1.1, apex: 3.2, frontZ: 0.35 / 2 } as const;
const LEAF_PLANE_Z = FRAME_3D.frontZ - 0.22;
const DOORWAY = { halfWidth: 0.7, spring: 1.55, apex: 2.5 } as const;
const TOKEN = { seatY: 2.88, radius: 0.25, proud: 0.03 } as const;
const ROUNDEL = { xs: [-0.945, -0.315, 0.315, 0.945], radius: 0.224, proud: 0.04 + 0.05 } as const;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / length, a[1] / length, a[2] / length];
};

const forward = unit(sub(CAMERA.lookAt, CAMERA.position));
// The camera has no roll and looks along the yz plane, so its up vector is forward turned a quarter.
const up: Vec3 = [0, -forward[2], forward[1]];
const focal = height(CANVAS) / 2 / Math.tan((CAMERA.fovDeg * Math.PI) / 360);

function depthOf(world: Vec3): number {
  return dot(sub(world, CAMERA.position), forward);
}

/** Cook round 28: the lens is shifted, so the whole picture stands `STANDARD_DROP` lower on the canvas. */
function project(world: Vec3): Point {
  const offset = sub(world, CAMERA.position);
  const depth = dot(offset, forward);
  return {
    x: CANVAS.left + width(CANVAS) / 2 + (focal * offset[0]) / depth,
    y: CANVAS.top + height(CANVAS) / 2 + STANDARD_DROP - (focal * dot(offset, up)) / depth,
  };
}

const onDoor = (x: number, localY: number, z: number): Vec3 => [x, PLINTH.top + localY, z];
const near = (actual: number, target: number): void => {
  expect(Math.abs(actual - target)).toBeLessThanOrEqual(LIMITS.tolerance);
};

describe('3D targets against a pinhole projection of the section 4 geometry', () => {
  it('uses a camera whose 390 x 524 canvas is centred on the frame centre line, its picture dropped by the lens shift', () => {
    expect(project([0, 1.75, 0]).x).toBe(CENTRE_X);
    expect(project(CAMERA.lookAt).y).toBeCloseTo((CANVAS.top + CANVAS.bottom) / 2 + STANDARD_DROP, 6);
  });

  it('lands the frame front face on its box', () => {
    const foot = project(onDoor(-FRAME_3D.halfWidth, 0, FRAME_3D.frontZ));
    const apex = project(onDoor(0, FRAME_3D.apex, FRAME_3D.frontZ));
    near(foot.x, DOOR.frame.left);
    near(2 * CENTRE_X - foot.x, DOOR.frame.right);
    near(foot.y, DOOR.frame.bottom);
    near(apex.y, DOOR.frame.top);
  });

  it('lands the doorway on its box at the leaf plane, spring line included', () => {
    const foot = project(onDoor(-DOORWAY.halfWidth, 0, LEAF_PLANE_Z));
    const apex = project(onDoor(0, DOORWAY.apex, LEAF_PLANE_Z));
    const spring = project(onDoor(-DOORWAY.halfWidth, DOORWAY.spring, LEAF_PLANE_Z));
    near(foot.x, DOOR.doorway.left);
    near(2 * CENTRE_X - foot.x, DOOR.doorway.right);
    near(foot.y, DOOR.doorway.bottom);
    near(apex.y, DOOR.doorway.top);
    near(spring.y, DOOR.doorwaySpring);
  });

  it('lands the seated token on its disc', () => {
    const seat = onDoor(0, TOKEN.seatY, FRAME_3D.frontZ + TOKEN.proud);
    near(project(seat).y, DOOR.tokenSeat.y);
    near((2 * TOKEN.radius * focal) / depthOf(seat), DOOR.tokenSeat.diameter);
  });

  it('lands the plinth front, which is nearer the camera than the door plane, on its box', () => {
    const topEdge = project([-PLINTH.halfWidth, PLINTH.top, PLINTH.frontZ]);
    const bottomEdge = project([-PLINTH.halfWidth, 0, PLINTH.frontZ]);
    near(topEdge.x, DOOR.plinthFront.left);
    near(2 * CENTRE_X - topEdge.x, DOOR.plinthFront.right);
    near(topEdge.y, DOOR.plinthFront.top);
    near(topEdge.y, DOOR.plinthTop.bottom);
    near(bottomEdge.y, DOOR.plinthFront.bottom);
  });

  it('spaces and sizes the roundels as their sockets on the plinth front', () => {
    ROUNDEL.xs.forEach((x, i) => {
      const face: Vec3 = [x, PLINTH.top / 2, PLINTH.frontZ + ROUNDEL.proud];
      const target = DOOR.roundels[i];
      expect(target).toBeDefined();
      if (target === undefined) return;
      near(project(face).x, target.x);
      near((2 * ROUNDEL.radius * focal) / depthOf(face), target.diameter);
    });
  });

  it('would miss the plinth if it were projected at the door plane, which is why one scale factor is not used', () => {
    const atDoorPlane = project([-PLINTH.halfWidth, PLINTH.top, 0]);
    expect(Math.abs(atDoorPlane.y - DOOR.plinthFront.top)).toBeGreaterThan(LIMITS.tolerance);
  });
});
