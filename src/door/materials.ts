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
import { buildBlob, buildGrain, type Grain } from './textures';

/** A fired material together with the uniforms its patch reads. */
export interface FiredMaterial {
  readonly material: MeshPhysicalMaterial;
  readonly uniforms: FireUniforms;
}

export interface DoorMaterials {
  /** Frame, inner order, base blocks, threshold and both leaves. */
  readonly door: FiredMaterial;
  readonly token: FiredMaterial;
  readonly bolts: FiredMaterial;
  /** One each, so a pressed roundel can take its own finish. They never fire. */
  readonly roundels: Readonly<Record<Check, FiredMaterial>>;
  readonly steps: FiredMaterial;
  readonly plinth: MeshStandardMaterial;
  readonly steel: MeshStandardMaterial;
  readonly ground: MeshStandardMaterial;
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
  readonly span: number;
  readonly edge: number;
  readonly band: number;
}

/** Where each hue's front starts and how far it has to run (sections 3.4 and 4.2). */
export const FIRE_PATTERN: Readonly<Record<FireHue, FirePattern>> = {
  proceed: { mode: FIRE_MODE.rise, origin: [0, 0], span: archApex(FRAME.arch), ...FIRE.door },
  stop: { mode: FIRE_MODE.radial, origin: [0, BOLT.hinge.y], span: STOP_SPAN, ...FIRE.door },
  ask: { mode: FIRE_MODE.radial, origin: [0, 0], span: ARM.length + TOKEN.radius, ...FIRE.token },
};

/** Which fired parts each hue colors: `ask` fires the token alone and leaves the door at rest. */
const FIRED_PARTS: Readonly<Record<FireHue, readonly ('door' | 'bolts' | 'token')[]>> = {
  proceed: ['door'],
  stop: ['door', 'bolts'],
  ask: ['token'],
};

function firedMaterial(grain: Grain): FiredMaterial {
  const uniforms = createFireUniforms();
  const material = new MeshPhysicalMaterial({
    color: PALETTE.bisque,
    metalness: 0,
    // The top of the range: the grain map only scales the roughness down from here.
    roughness: FINISH.rest.roughness + FINISH.grainRoughness,
    clearcoat: FINISH.rest.clearcoat,
    clearcoatRoughness: FINISH.rest.clearcoatRoughness,
    roughnessMap: grain.roughness,
    clearcoatNormalMap: grain.normal,
    clearcoatNormalScale: new Vector2(FINISH.clearcoatNormalScale, FINISH.clearcoatNormalScale),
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
  return { material, uniforms };
}

/** Builds every material and both textures. Nothing here needs a renderer. */
export function createMaterials(): DoorMaterials {
  const grain = buildGrain();
  const blobTexture = buildBlob();
  const unlit = (): MeshBasicMaterial =>
    new MeshBasicMaterial({ color: PALETTE.porcelain, vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  return {
    door: firedMaterial(grain),
    token: firedMaterial(grain),
    bolts: firedMaterial(grain),
    roundels: { food: firedMaterial(grain), prayer: firedMaterial(grain), qibla: firedMaterial(grain) },
    steps: firedMaterial(grain),
    plinth: new MeshStandardMaterial({ color: PALETTE.plinth, ...PLINTH_FINISH }),
    steel: new MeshStandardMaterial({ color: PALETTE.steel, ...STEEL_FINISH }),
    ground: new MeshStandardMaterial({ color: PALETTE.ground, ...GROUND_FINISH, vertexColors: true, transparent: true, depthWrite: false }),
    beyond: unlit(),
    spill: unlit(),
    blob: new MeshBasicMaterial({ map: blobTexture, transparent: true, opacity: BLOB.opacity, toneMapped: false, depthWrite: false }),
    grain,
    blobTexture,
  };
}

export function disposeMaterials(materials: DoorMaterials): void {
  const fired = [materials.door, materials.token, materials.bolts, materials.steps, ...Object.values(materials.roundels)];
  for (const { material } of fired) material.dispose();
  for (const material of [materials.plinth, materials.steel, materials.ground, materials.beyond, materials.spill, materials.blob]) {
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

function setFire(target: FiredMaterial, hue: FireHue | null, fire: number, finish: Finish): void {
  const { uniforms } = target;
  if (hue === null) {
    uniforms.uFire.value = 0;
    return;
  }
  const pattern = FIRE_PATTERN[hue];
  uniforms.uFire.value = Math.min(1, Math.max(0, fire));
  uniforms.uFireMode.value = pattern.mode;
  uniforms.uFireOrigin.value.set(pattern.origin[0], pattern.origin[1]);
  uniforms.uFireSpan.value = pattern.span;
  uniforms.uFireEdge.value = pattern.edge;
  uniforms.uFireBand.value = pattern.band;
  uniforms.uFireColor.value.setHex(HUE_HEX[hue]);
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

/**
 * Sets every material for one pose: which parts carry the hue and how far their front has
 * run, the matte sealed finish, the pressed roundel, the baked shade of the tier and the
 * opacity of the light through the doorway.
 */
export function applyFinish(materials: DoorMaterials, pose: DoorPose, options: FinishOptions): void {
  const base = pose.sealed ? FINISH.sealed : FINISH.rest;
  const fired = pose.sealed ? FINISH.sealed : FINISH.fired;
  const parts = pose.hue === null ? [] : FIRED_PARTS[pose.hue];
  for (const part of ['door', 'bolts', 'token'] as const) {
    setBase(materials[part], base);
    setFire(materials[part], parts.includes(part) ? pose.hue : null, pose.fire, fired);
  }
  setBase(materials.steps, base);

  // The shadow map of the High tier shades the leaves itself. The band under the bolts is on every tier.
  const bolted = Math.min(1, Math.max(0, (pose.boltDeg - BOLT_SHADE_FROM_DEG) / (BOLT_DOWN_DEG - BOLT_SHADE_FROM_DEG)));
  materials.door.uniforms.uShade.value = TIERS[options.tier].shadowMap ? 0 : SHADE.strength;
  materials.door.uniforms.uBoltShade.value.x = SHADE.bolt.strength * bolted;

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
