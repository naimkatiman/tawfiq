/**
 * The materials of spec section 4.2, made once, and the one function that sets them for a
 * pose. After startup only uniform values change: no property that three keys a program on
 * (clearcoat crossing zero, a map appearing, transparency switching) is ever touched.
 */
import {
  Color,
  type DataTexture,
  FrontSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector2,
} from 'three';
import { CHECKS, type Check, type DoorPose, type FireHue } from '../contract';
import { ARM, BASE_BLOCK, BLOB, BOLT, DOORWAY, FRAME, ROUNDEL, TOKEN, archApex } from './dims';
import { FIRE_MODE, FIRE_PROGRAM_KEY, createFireUniforms, patchFragment, patchVertex, type FireUniforms } from './fire';
import {
  FINISH,
  FIRE,
  FIRE_TONE,
  GLAZE,
  GROUND_FINISH,
  HUE_HEX,
  MIN_CLEARCOAT,
  PALETTE,
  PLINTH_FINISH,
  SHADE,
  STEEL_FINISH,
  SUN,
  TIERS,
  type Finish,
  type Tier,
} from './look';
import { GRAIN_LOWEST, buildBlob, buildGrain, type Grain } from './textures';

/** A fired material together with the uniforms its patch reads. */
export interface FiredMaterial {
  readonly material: MeshPhysicalMaterial;
  readonly uniforms: FireUniforms;
}

export interface DoorMaterials {
  /** Frame, inner order, base blocks and threshold: the porcelain glaze. */
  readonly door: FiredMaterial;
  /** Both leaves and the astragal: the slate glaze. They never fire. */
  readonly leaves: FiredMaterial;
  /** The star inlays of both leaves: porcelain on the slate, fired with the door. */
  readonly stars: FiredMaterial;
  readonly token: FiredMaterial;
  readonly bolts: FiredMaterial;
  /** One each, so a pressed roundel can take its own finish. They never fire. */
  readonly roundels: Readonly<Record<Check, FiredMaterial>>;
  readonly steps: FiredMaterial;
  readonly plinth: MeshStandardMaterial;
  readonly steel: MeshStandardMaterial;
  readonly ground: MeshStandardMaterial;
  readonly backdrop: MeshBasicMaterial;
  readonly beyond: MeshBasicMaterial;
  readonly spill: MeshBasicMaterial;
  readonly blob: MeshBasicMaterial;
  readonly grain: Grain;
  readonly blobTexture: DataTexture;
}

/** Farthest point of the door from the bolt seat: its apex, or a foot of a base block. */
const STOP_SPAN = Math.max(
  archApex(FRAME.arch) - BOLT.hinge.y,
  Math.hypot(FRAME.arch.halfWidth + BASE_BLOCK.proud, BOLT.hinge.y),
);

interface FirePattern {
  readonly mode: number;
  readonly origin: readonly [number, number];
  /** The way a rising front travels through the fire coordinates. */
  readonly axis: readonly [number, number];
  readonly span: number;
  readonly edge: number;
  readonly band: number;
}

/** Where each hue's front starts and how far it has to run (sections 3.4 and 4.2), in door space. */
export const FIRE_PATTERN: Readonly<Record<FireHue, FirePattern>> = {
  proceed: { mode: FIRE_MODE.rise, origin: [0, 0], axis: [0, 1], span: archApex(FRAME.arch), ...FIRE.door },
  stop: { mode: FIRE_MODE.radial, origin: [0, BOLT.hinge.y], axis: [0, 1], span: STOP_SPAN, ...FIRE.door },
  ask: { mode: FIRE_MODE.radial, origin: [0, 0], axis: [0, 1], span: ARM.length + TOKEN.radius, ...FIRE.token },
};

type FiredPart = 'door' | 'leaves' | 'stars' | 'bolts' | 'token';
const DOOR_PARTS = ['door', 'leaves', 'stars', 'bolts', 'token'] as const satisfies readonly FiredPart[];

/**
 * Which parts each hue colors, and at what share of the hue. A proceed and a stop fire the
 * frame, the stars, the bolts and the token; the slate leaves stay slate, so every fired part
 * keeps a value step from the one behind it. `ask` fires the token alone and leaves the door
 * at rest.
 */
export const FIRED_PARTS: Readonly<Record<FireHue, Readonly<Partial<Record<FiredPart, number>>>>> = {
  proceed: { door: FIRE_TONE.door, stars: FIRE_TONE.stars, bolts: FIRE_TONE.bolts, token: FIRE_TONE.token },
  stop: { door: FIRE_TONE.door, stars: FIRE_TONE.stars, bolts: FIRE_TONE.bolts, token: FIRE_TONE.token },
  ask: { token: FIRE_TONE.askToken },
};

/**
 * The door's front, moved into the fire coordinates of a part, so it reaches the part when it
 * reaches the place the part stands. The token's coordinates are measured from the arm hinge.
 * A bolt's are where it lies once down, the stop pose; on a proceed it stands stowed, its
 * coordinate y mirrored about the hinge, so the rising front runs down those coordinates.
 */
function patternFor(hue: FireHue, part: FiredPart): FirePattern {
  const pattern = FIRE_PATTERN[hue];
  if (part === 'token' && hue !== 'ask') return { ...pattern, origin: [pattern.origin[0], pattern.origin[1] - ARM.hingeY] };
  if (part === 'bolts' && hue === 'proceed') return { ...pattern, origin: [0, 2 * BOLT.hinge.y], axis: [0, -1] };
  return pattern;
}

function firedMaterial(grain: Grain, color: number): FiredMaterial {
  const uniforms = createFireUniforms();
  const material = new MeshPhysicalMaterial({
    color,
    metalness: 0,
    // The top of the range: the grain map only scales the roughness down from here.
    roughness: FINISH.rest.roughness + FINISH.grainRoughness,
    clearcoat: FINISH.rest.clearcoat,
    clearcoatRoughness: FINISH.rest.clearcoatRoughness,
    roughnessMap: grain.roughness,
    clearcoatNormalMap: grain.normal,
    clearcoatNormalScale: new Vector2(FINISH.clearcoatNormalScale, FINISH.clearcoatNormalScale),
    specularIntensity: FINISH.bodySpecular,
    vertexColors: true,
    side: FrontSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = patchVertex(shader.vertexShader);
    shader.fragmentShader = patchFragment(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => FIRE_PROGRAM_KEY;
  uniforms.uFireBandRoughness.value = FIRE.bandRoughness;
  uniforms.uShadeArch.value.set(DOORWAY.halfWidth, DOORWAY.spring, DOORWAY.radius, DOORWAY.centre);
  uniforms.uShadeSize.value.set(SHADE.jambWidth, SHADE.headDepth, SHADE.core, 0);
  uniforms.uShadeSide.value = Math.sign(SUN.position[0]) || 1;
  uniforms.uBoltShade.value.set(0, BOLT.hinge.y - BOLT.width / 2, SHADE.bolt.full, SHADE.bolt.fade);
  uniforms.uGlazeMottle.value.set(GLAZE.mottle, GRAIN_LOWEST);
  uniforms.uCut.value.set(GLAZE.cut.from, GLAZE.cut.full, GLAZE.cut.roomLight);
  return { material, uniforms };
}

/** A part of the door itself, frame, leaf or star: it carries the ramp from foot to crown. */
function doorPart(grain: Grain, color: number): FiredMaterial {
  const part = firedMaterial(grain, color);
  part.uniforms.uGlazeRamp.value.set(GLAZE.ramp.foot, GLAZE.ramp.crown, GLAZE.ramp.height, GLAZE.ramp.across);
  return part;
}

/** Builds every material and both textures. Nothing here needs a renderer. */
export function createMaterials(): DoorMaterials {
  const grain = buildGrain();
  const blobTexture = buildBlob();
  const unlit = (): MeshBasicMaterial =>
    new MeshBasicMaterial({ color: PALETTE.porcelain, vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const bisque = (): FiredMaterial => firedMaterial(grain, PALETTE.bisque);
  return {
    door: doorPart(grain, PALETTE.glaze),
    leaves: doorPart(grain, PALETTE.leaf),
    stars: doorPart(grain, PALETTE.star),
    token: firedMaterial(grain, PALETTE.glaze),
    bolts: firedMaterial(grain, PALETTE.glaze),
    roundels: { food: bisque(), prayer: bisque(), qibla: bisque() },
    steps: bisque(),
    plinth: new MeshStandardMaterial({ color: PALETTE.plinth, ...PLINTH_FINISH }),
    steel: new MeshStandardMaterial({ color: PALETTE.steel, ...STEEL_FINISH }),
    ground: new MeshStandardMaterial({ color: PALETTE.ground, ...GROUND_FINISH, vertexColors: true, transparent: true, depthWrite: false }),
    // Unlit and untoned, so it renders exactly Ink and meets the DOM stage at the canvas edge without a seam.
    backdrop: new MeshBasicMaterial({ color: PALETTE.ink, toneMapped: false, depthWrite: false }),
    beyond: unlit(),
    spill: unlit(),
    blob: new MeshBasicMaterial({ map: blobTexture, transparent: true, opacity: BLOB.opacity, toneMapped: false, depthWrite: false }),
    grain,
    blobTexture,
  };
}

export function disposeMaterials(materials: DoorMaterials): void {
  const fired = [...DOOR_PARTS.map((part) => materials[part]), materials.steps, ...Object.values(materials.roundels)];
  for (const { material } of fired) material.dispose();
  for (const material of [materials.plinth, materials.steel, materials.ground, materials.backdrop, materials.beyond, materials.spill, materials.blob]) {
    material.dispose();
  }
  materials.grain.roughness.dispose();
  materials.grain.normal.dispose();
  materials.blobTexture.dispose();
}

const clearcoatOf = (finish: Finish): number => Math.max(finish.clearcoat, MIN_CLEARCOAT);

/** Sets the unfired surface of a material. */
function setBase(target: FiredMaterial, finish: Finish): void {
  target.material.roughness = finish.roughness + FINISH.grainRoughness;
  target.material.clearcoat = clearcoatOf(finish);
  target.material.clearcoatRoughness = finish.clearcoatRoughness;
}

function setFire(target: FiredMaterial, part: FiredPart, hue: FireHue | null, fire: number, finish: Finish): void {
  const { uniforms } = target;
  const tone = hue === null ? undefined : FIRED_PARTS[hue][part];
  if (hue === null || tone === undefined) {
    uniforms.uFire.value = 0;
    return;
  }
  const pattern = patternFor(hue, part);
  uniforms.uFire.value = Math.min(1, Math.max(0, fire));
  uniforms.uFireMode.value = pattern.mode;
  uniforms.uFireOrigin.value.set(pattern.origin[0], pattern.origin[1]);
  uniforms.uFireAxis.value.set(pattern.axis[0], pattern.axis[1]);
  uniforms.uFireSpan.value = pattern.span;
  uniforms.uFireEdge.value = pattern.edge;
  uniforms.uFireBand.value = pattern.band;
  const color = uniforms.uFireColor.value.setHex(HUE_HEX[hue]).multiplyScalar(tone);
  color.setRGB(Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b));
  uniforms.uFireRoughness.value = finish.roughness + FINISH.grainRoughness;
  uniforms.uFireClearcoat.value = clearcoatOf(finish);
  uniforms.uFireClearcoatRoughness.value = finish.clearcoatRoughness;
}

export interface FinishOptions {
  readonly tier: Tier;
  /** A roundel under the thumb right now, before the state says so. */
  readonly pressed: Check | null;
}

const BISQUE = new Color(PALETTE.bisque);
const PRESSED = new Color(PALETTE.pressed);
const BOLT_SHADE_FROM_DEG = 60;
const BOLT_DOWN_DEG = 90;

/** How much of the room light the leaves receive at this swing: occluded shut, all of it open. */
export function leafOcclusionOf(leafDeg: number): number {
  const { shut, open, fromDeg, toDeg } = GLAZE.leafOcclusion;
  const t = Math.min(1, Math.max(0, (Math.abs(leafDeg) - fromDeg) / (toDeg - fromDeg)));
  return shut + (open - shut) * t * t * (3 - 2 * t);
}

/**
 * Sets every material for one pose: which parts carry the hue and how far their front has
 * run, the matte sealed finish, the pressed roundel, the baked shade of the tier and the
 * opacity of the light through the doorway.
 */
export function applyFinish(materials: DoorMaterials, pose: DoorPose, options: FinishOptions): void {
  const base = pose.sealed ? FINISH.sealed : FINISH.rest;
  const fired = pose.sealed ? FINISH.sealed : FINISH.fired;
  for (const part of DOOR_PARTS) {
    setBase(materials[part], part === 'leaves' && !pose.sealed ? FINISH.leafRest : base);
    setFire(materials[part], part, pose.hue, pose.fire, fired);
  }
  setBase(materials.steps, base);

  // The shadow map of the High tier shades the leaves itself. The band under the bolts is on every tier.
  // Only the leaves and their stars carry the leaf mark the shade reads; the frame ignores it.
  const bolted = Math.min(1, Math.max(0, (pose.boltDeg - BOLT_SHADE_FROM_DEG) / (BOLT_DOWN_DEG - BOLT_SHADE_FROM_DEG)));
  for (const part of ['door', 'leaves', 'stars'] as const) {
    const { uniforms } = materials[part];
    uniforms.uShade.value = TIERS[options.tier].shadowMap ? 0 : SHADE.strength;
    uniforms.uBoltShade.value.x = SHADE.bolt.strength * bolted;
    uniforms.uLeafOcclusion.value = leafOcclusionOf(pose.leafDeg);
  }

  for (const check of CHECKS) {
    const roundel = materials.roundels[check];
    const travelled = Math.min(1, Math.max(0, -pose.roundels[check] / ROUNDEL.travel));
    const press = options.pressed === check ? 1 : travelled;
    roundel.material.color.copy(BISQUE).lerp(PRESSED, press);
    roundel.material.roughness = base.roughness + (FINISH.pressed.roughness - base.roughness) * press + FINISH.grainRoughness;
    roundel.material.clearcoat = clearcoatOf(base) + (FINISH.pressed.clearcoat - clearcoatOf(base)) * press;
    roundel.material.clearcoatRoughness = base.clearcoatRoughness + (FINISH.pressed.clearcoatRoughness - base.clearcoatRoughness) * press;
  }

  materials.beyond.opacity = pose.beyond;
  materials.spill.opacity = pose.spill;
}
