/**
 * From world units to canvas pixels, with three's own camera math (spec section 4.3). Each
 * pixel target is found by projecting the part at its own depth, never by one scale factor:
 * the plinth front is 0.6 nearer the camera than the door plane, and a single scale would
 * miss it by more than the gate allows (G16).
 */
import { type BufferGeometry, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import type { Vec3 } from '../contract';
import { CANVAS, height, width, type Box, type Point } from '../contract/stage';
import { CAMERA, VIEWS, type View } from './dims';

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** The canvas of the reference frame: the stage zone, 390 by 524 CSS px. */
export const REFERENCE_VIEWPORT: Viewport = { width: width(CANVAS), height: height(CANVAS) };

const RAD_TO_DEG = 180 / Math.PI;
const HALF_FOV_TAN = Math.tan((CAMERA.fovDeg * Math.PI) / 360);

/**
 * The vertical field of view for a canvas of any shape. A canvas at least as wide as the
 * reference keeps the 30 degrees. A narrower one opens up, so that the width the reference
 * frame shows is still in view and the door is never cut at the sides.
 */
export function fitFov(viewport: Viewport): number {
  const aspect = viewport.width / viewport.height;
  const reference = REFERENCE_VIEWPORT.width / REFERENCE_VIEWPORT.height;
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= reference) return CAMERA.fovDeg;
  return 2 * Math.atan((HALF_FOV_TAN * reference) / aspect) * RAD_TO_DEG;
}

const radiusOf = (view: View): number =>
  Math.hypot(view.position[0] - view.lookAt[0], view.position[1] - view.lookAt[1], view.position[2] - view.lookAt[2]);

/**
 * How far a view has travelled back from the standard view toward the source view, 0 to 1,
 * eased: by its distance from what it looks at, the one thing that tells the source view apart
 * (the dial view stands at nearly the standard distance).
 */
export function sourceShare(view: View): number {
  const standard = radiusOf(VIEWS.standard);
  const t = Math.min(1, Math.max(0, (radiusOf(view) - standard) / (radiusOf(VIEWS.source) - standard)));
  return t * t * (3 - 2 * t);
}

/** Moves a camera to a view and makes its matrices current. */
export function placeCamera(camera: PerspectiveCamera, view: View): void {
  camera.position.set(...view.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.lookAt);
  camera.updateMatrixWorld(true);
}

/** A camera of the door's lens standing at a view, for a canvas of the given size. */
export function makeCamera(view: View, viewport: Viewport = REFERENCE_VIEWPORT): PerspectiveCamera {
  const camera = new PerspectiveCamera(fitFov(viewport), viewport.width / viewport.height, CAMERA.near, CAMERA.far);
  placeCamera(camera, view);
  camera.updateProjectionMatrix();
  return camera;
}

/** Where a world point lands on the canvas, in CSS px from its top left corner. */
export function projectPoint(camera: PerspectiveCamera, point: Vec3, viewport: Viewport = REFERENCE_VIEWPORT): Point {
  const projected = new Vector3(...point).project(camera);
  return { x: ((projected.x + 1) / 2) * viewport.width, y: ((1 - projected.y) / 2) * viewport.height };
}

/**
 * The box on the canvas that holds a set of world points: the corners of a rectangle, or
 * every vertex of a part. Each point is projected at its own depth.
 */
export function projectBounds(camera: PerspectiveCamera, rect: readonly Vec3[], viewport: Viewport = REFERENCE_VIEWPORT): Box {
  if (rect.length === 0) throw new RangeError('projectBounds needs at least one point');
  const points = rect.map((point) => projectPoint(camera, point, viewport));
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Every vertex of a mesh in world space, as it stands in its pose. `keep` filters them in the mesh's own space. */
export function worldVertices(mesh: Mesh, keep: (x: number, y: number, z: number) => boolean = () => true): readonly Vec3[] {
  mesh.updateWorldMatrix(true, false);
  const geometry: BufferGeometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const point = new Vector3();
  const points: Vec3[] = [];
  for (let i = 0; i < position.count; i += 1) {
    point.set(position.getX(i), position.getY(i), position.getZ(i));
    if (!keep(point.x, point.y, point.z)) continue;
    point.applyMatrix4(mesh.matrixWorld);
    points.push([point.x, point.y, point.z]);
  }
  return points;
}

/**
 * Shows a canvas that is larger than the stage zone the same picture in that zone: `stage`
 * is where the reference canvas sits inside the real one, in CSS px. Used by the full-bleed
 * canvas of perf mode.
 */
export function frameCamera(camera: PerspectiveCamera, viewport: Viewport, stage: Box | null): void {
  if (stage === null) {
    camera.clearViewOffset();
    camera.aspect = viewport.width / viewport.height;
    camera.fov = fitFov(viewport);
  } else {
    const stageSize = { width: width(stage), height: height(stage) };
    camera.aspect = stageSize.width / stageSize.height;
    camera.fov = fitFov(stageSize);
    // The stage zone is the full view. The canvas is a larger window onto the same projection.
    camera.setViewOffset(stageSize.width, stageSize.height, -stage.left, -stage.top, viewport.width, viewport.height);
  }
  camera.updateProjectionMatrix();
}
