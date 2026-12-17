/**
 * The light rig of spec section 3.3 and the quality tiers of section 4.3.
 *
 * The environment is nine emissive softboxes in a dark studio, rendered once through
 * `PMREMGenerator.fromScene`. There is no image file, no ambient light and no emissive
 * material on the door. The Sun is the only scene light and the only shadow caster.
 */
import {
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { ENV, ENV_LIGHTS, SUN, TIERS, TIER_RULES, type EnvLight, type Tier } from './look';

/** 0 to 1 across a half width: flat to `core`, then a smooth fall to nothing at the rim. */
const falloff = (t: number, core: number): number => {
  const s = Math.min(1, Math.max(0, (Math.abs(t) - core) / (1 - core)));
  return 1 - s * s * (3 - 2 * s);
};

/**
 * A softbox: a plane cut into a grid whose vertex colors hold its shape, full in the middle,
 * soft at the rim and dimmer toward its foot. The material color holds its radiance and tint.
 */
function softbox(light: EnvLight): PlaneGeometry {
  const cells = ENV.softboxCells;
  const geometry = new PlaneGeometry(light.size[0], light.size[1], cells, cells);
  const position = geometry.getAttribute('position');
  const shape: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    const u = position.getX(i) / (light.size[0] / 2);
    const v = position.getY(i) / (light.size[1] / 2);
    const level = falloff(u, light.core[0]) * falloff(v, light.core[1]) * (light.foot + ((1 - light.foot) * (v + 1)) / 2);
    shape.push(level, level, level);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(shape, 3));
  return geometry;
}

/** The scene the environment is rendered from: one softbox per light, each turned to face the door. */
export function buildEnvScene(): Scene {
  const scene = new Scene();
  scene.background = new Color().setScalar(ENV.surround);
  for (const [name, light] of Object.entries(ENV_LIGHTS) as readonly (readonly [string, EnvLight])[]) {
    // A basic material above 1 is radiance: fromScene renders to half floats, so it is kept.
    const radiance = new Color(...light.tint).multiplyScalar(light.intensity);
    const material = new MeshBasicMaterial({ color: radiance, vertexColors: true, side: DoubleSide, toneMapped: false });
    const plane = new Mesh(softbox(light), material);
    plane.name = name;
    plane.position.set(...light.position);
    plane.lookAt(...ENV.target);
    scene.add(plane);
  }
  return scene;
}

function disposeEnvScene(scene: Scene): void {
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (object.material instanceof MeshBasicMaterial) object.material.dispose();
  });
}

export interface BakedEnvironment {
  readonly texture: Texture;
  readonly dispose: () => void;
}

/**
 * Renders the environment once. The planes are placed around the door, so the capture is
 * taken from the point they aim at.
 */
export function bakeEnvironment(renderer: WebGLRenderer): BakedEnvironment {
  const generator = new PMREMGenerator(renderer);
  const scene = buildEnvScene();
  for (const plane of scene.children) {
    plane.position.x -= ENV.target[0];
    plane.position.y -= ENV.target[1];
    plane.position.z -= ENV.target[2];
  }
  const target = generator.fromScene(scene, ENV.sigma, ENV.near, ENV.far);
  generator.dispose();
  disposeEnvScene(scene);
  return { texture: target.texture, dispose: () => target.dispose() };
}

/** The Sun, set up for the tier. Its shadow state is fixed here and never changes afterwards. */
export function buildSun(tier: Tier): DirectionalLight {
  const sun = new DirectionalLight(0xffffff, SUN.intensity);
  sun.position.set(...SUN.position);
  sun.target.position.set(...SUN.target);
  configureSun(sun, tier);
  return sun;
}

export function configureSun(sun: DirectionalLight, tier: Tier): void {
  const { shadow } = SUN;
  sun.castShadow = TIERS[tier].shadowMap;
  sun.shadow.mapSize.set(shadow.mapSize, shadow.mapSize);
  sun.shadow.camera.left = shadow.left;
  sun.shadow.camera.right = shadow.right;
  sun.shadow.camera.bottom = shadow.bottom;
  sun.shadow.camera.top = shadow.top;
  sun.shadow.camera.near = shadow.near;
  sun.shadow.camera.far = shadow.far;
  sun.shadow.bias = shadow.bias;
  sun.shadow.normalBias = shadow.normalBias;
  // A uniform in r187, not a define: setting it compiles nothing.
  sun.shadow.intensity = shadow.intensity;
  sun.shadow.camera.updateProjectionMatrix();
}

/**
 * The tier for this device, chosen once before the first visible frame: High when a hidden
 * frame with the shadow map on was fast, otherwise Mid. A time that is not a number, or not
 * positive, proves nothing and gets Mid.
 */
export function chooseTier(warmFrameMs: number): Tier {
  if (!Number.isFinite(warmFrameMs) || warmFrameMs <= 0) return 'mid';
  return warmFrameMs < TIER_RULES.highFrameMs ? 'high' : 'mid';
}

/**
 * The pixel ratio after the first resolve. It steps down one notch, once, when that resolve
 * averaged more than the slow-frame limit. It never goes up and never below the lowest step.
 */
export function steppedDpr(current: number, averageFrameMs: number, alreadyStepped: boolean): number {
  if (alreadyStepped || !Number.isFinite(averageFrameMs) || averageFrameMs <= TIER_RULES.slowFrameMs) return current;
  const lower = TIER_RULES.dprSteps.find((step) => step < current);
  return lower ?? current;
}

/** The pixel ratio a tier starts at, capped by what the screen has. */
export function startDpr(tier: Tier, devicePixelRatio: number): number {
  const device = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(TIERS[tier].dpr, Math.max(1, device));
}

/** Shot mode: the High tier at the device pixel ratio, up to 3. */
export function shotDpr(devicePixelRatio: number): number {
  const device = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(device, TIER_RULES.shotMaxDpr);
}

/** Time for one frame with everything on, drawn to a canvas nobody sees yet. */
export function timeHiddenFrame(renderer: WebGLRenderer, render: () => void): number {
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const start = performance.now();
  render();
  // Reading a pixel back makes the GPU finish the frame, so the time covers the drawing and not only the calls.
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return performance.now() - start;
}

/**
 * Time for one frame as a resolve will draw it: after the first hidden frame, which links every program and uploads
 * every texture and so times the start and not the device. The fastest of `TIER_RULES.warmFrames`, and no more are
 * drawn once one is fast enough for High.
 */
export function timeWarmFrame(renderer: WebGLRenderer, render: () => void): number {
  let fastest = Number.POSITIVE_INFINITY;
  for (let drawn = 0; drawn < TIER_RULES.warmFrames && fastest >= TIER_RULES.highFrameMs; drawn += 1) {
    fastest = Math.min(fastest, timeHiddenFrame(renderer, render));
  }
  return fastest;
}

export interface StartFrames {
  /** The first hidden frame: what the start cost, for the startup report. */
  readonly firstFrameMs: number;
  /** The tier the frames after it earn, or null where no tier was to be probed. */
  readonly tier: Tier | null;
}

/**
 * The hidden frames of startup, in their order. The first is drawn and timed whatever the stage was asked for. Its
 * time is kept for the report and never reaches the tier rule: a tier is probed from the warm frames drawn after it.
 */
export function timeStartFrames(renderer: WebGLRenderer, render: () => void, probeTier: boolean): StartFrames {
  const firstFrameMs = timeHiddenFrame(renderer, render);
  return { firstFrameMs, tier: probeTier ? chooseTier(timeWarmFrame(renderer, render)) : null };
}
