/**
 * From world units to canvas pixels, with three's own camera math (spec section 4.3). Each
 * pixel target is found by projecting the part at its own depth, never by one scale factor:
 * the plinth front is 0.6 nearer the camera than the door plane, and a single scale would
 * miss it by more than the gate allows (G16).
 */
import { type BufferGeometry, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import type { Vec3 } from '../contract';
import { CANVAS, height, width, type Box, type Point } from '../contract/stage';
import { CAMERA, VIEW_DROP, VIEWS, type View } from './dims';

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
 * How far a view stands back from the standard view toward the source view, by its distance from what it looks at:
 * 0 at the standard view and 1 at the source view. The camera's distance runs evenly with its travel (poses.ts
 * `arcView`), so this is the travel itself, in step with it on every frame, turned round with it when it is turned
 * round, and a little past either end where its spring carries it past.
 */
export function sourceTravel(view: View): number {
  const standard = radiusOf(VIEWS.standard);
  return (radiusOf(view) - standard) / (radiusOf(VIEWS.source) - standard);
}

/**
 * How far a view has travelled back from the standard view toward the source view, 0 to 1,
 * eased: by its distance from what it looks at, the one thing that tells the source view apart
 * (the dial view stands at nearly the standard distance).
 */
export function sourceShare(view: View): number {
  const t = Math.min(1, Math.max(0, sourceTravel(view)));
  return t * t * (3 - 2 * t);
}

/** The weight of the dial view's aim point and of the source view's in a view's own, among the three resting views' (y and z). */
function aimShares(view: View): { readonly toDial: number; readonly toSource: number } {
  const [s, d, o] = [VIEWS.standard.lookAt, VIEWS.dial.lookAt, VIEWS.source.lookAt];
  const [y, z] = [view.lookAt[1], view.lookAt[2]];
  const area = (d[1] - s[1]) * (o[2] - s[2]) - (o[1] - s[1]) * (d[2] - s[2]);
  return {
    toDial: ((y - s[1]) * (o[2] - s[2]) - (o[1] - s[1]) * (z - s[2])) / area,
    toSource: ((d[1] - s[1]) * (z - s[2]) - (y - s[1]) * (d[2] - s[2])) / area,
  };
}

/**
 * How far a view has left the line the camera travels between the standard view and the source view, toward the dial
 * view: 0 on every frame of a travel to the source view and back, 1 at the dial view.
 */
export const dialShare = (view: View): number => aimShares(view).toDial;

/**
 * Cook round 28: how far a view's picture stands lower on the reference canvas, in px (dims `VIEW_DROP`). A camera
 * between two resting views has its aim point on the straight line between theirs (poses.ts `arcView`), so the share
 * of each resting view is the aim point's barycentric weight among the three aim points (y and z), and the drop moves
 * in step with the camera on every arc.
 */
export function lensDropOf(view: View): number {
  const { toDial, toSource } = aimShares(view);
  const drop = (1 - toDial - toSource) * VIEW_DROP.standard + toDial * VIEW_DROP.dial + toSource * VIEW_DROP.source;
  const drops = Object.values(VIEW_DROP);
  // Rounded, so a resting view gets its own drop exactly and not a rounding error of it.
  return Math.round(Math.min(Math.max(...drops), Math.max(Math.min(...drops), drop)) * 1e6) / 1e6;
}

/** What a camera's projection is built from: the canvas it draws, where the stage zone sits in it, and the drop. */
interface Lens {
  readonly framing: { readonly viewport: Viewport; readonly stage: Box | null } | null;
  readonly drop: number;
}
const lenses = new WeakMap<PerspectiveCamera, Lens>();

/**
 * The stage zone is the full view: the canvas, or the part of a larger canvas `stage` names. The drop moves the window
 * on that view up, so the picture comes down by `drop` reference px, the same share of the zone on any phone.
 */
function applyLens(camera: PerspectiveCamera, lens: Lens): void {
  lenses.set(camera, lens);
  if (lens.framing === null) return;
  const { viewport, stage } = lens.framing;
  const zone = stage ?? { left: 0, top: 0, right: viewport.width, bottom: viewport.height };
  const zoneSize = { width: width(zone), height: height(zone) };
  camera.aspect = zoneSize.width / zoneSize.height;
  camera.fov = fitFov(zoneSize);
  const shift = (lens.drop / REFERENCE_VIEWPORT.height) * zoneSize.height;
  if (stage === null && shift === 0) camera.clearViewOffset();
  else camera.setViewOffset(zoneSize.width, zoneSize.height, -zone.left, -zone.top - shift, viewport.width, viewport.height);
  camera.updateProjectionMatrix();
}

/** Moves a camera to a view and makes its matrices current, the lens's drop with them. */
export function placeCamera(camera: PerspectiveCamera, view: View): void {
  camera.position.set(...view.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.lookAt);
  camera.updateMatrixWorld(true);
  const lens = lenses.get(camera) ?? { framing: null, drop: 0 };
  const drop = lensDropOf(view);
  if (drop !== lens.drop) applyLens(camera, { ...lens, drop });
}

/** A camera of the door's lens standing at a view, for a canvas of the given size. */
export function makeCamera(view: View, viewport: Viewport = REFERENCE_VIEWPORT): PerspectiveCamera {
  const camera = new PerspectiveCamera(fitFov(viewport), viewport.width / viewport.height, CAMERA.near, CAMERA.far);
  frameCamera(camera, viewport, null);
  placeCamera(camera, view);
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
  applyLens(camera, { framing: { viewport, stage }, drop: lenses.get(camera)?.drop ?? 0 });
}
