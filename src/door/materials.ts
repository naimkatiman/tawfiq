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
import { ARM, BLOB, BOLT, DOORWAY, FRAME, FRAME_FRONT_Z, INNER_FRONT_Z, REVEAL, ROUNDEL, TOKEN, archApex, offsetArch } from './dims';
import { FIRE_MODE, FIRE_PROGRAM_KEY, createFireUniforms, patchFragment, patchVertex, type FireUniforms } from './fire';
import {
  ENV_LIGHTS,
  FINISH,
  FIRE,
  FIRE_TONE,
  GLAZE,
  GROUND_FINISH,
  MODEL,
  HUE_HEX,
  MIN_CLEARCOAT,
  PALETTE,
  PLINTH_FINISH,
  SEALED_GLAZE,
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
  /** Round 10: the ring engraved in the floor on the dial. Same parameters as the ground, so the same program. */
  readonly dialRing: MeshStandardMaterial;
  readonly backdrop: MeshBasicMaterial;
  readonly beyond: MeshBasicMaterial;
  readonly spill: MeshBasicMaterial;
  /** Round 7: the light on the floor in front of the plinth, seen from the dial view. Same parameters as the spill, so the same program. */
  readonly floorSpill: MeshBasicMaterial;
  readonly blob: MeshBasicMaterial;
  readonly grain: Grain;
  readonly blobTexture: DataTexture;
}

/**
 * The arch a path front follows (fire.ts): the outer order's spring line and centre, and the
 * radius of the middle of the band between its outer edge and its opening. A stop's front
 * runs out along the bolts to `reach`, then up and down the frame.
 *
 * Round 7: `reach` is the frame's opening, where the bolts meet the jambs, from the frame's
 * outer edge. Out to the outer edge the run along the bolts went on across each jamb, so the
 * fired glaze grew as a diamond about the bolts, a shape no part of the door has, and its
 * edges crossed the jambs and the arch as hard diagonals: a mask wiped over the door (S05).
 * Now the glaze runs along the bolts to the jambs and then up and down the frame with its edge
 * square to the band it travels in, level across each jamb, as a proceed's does.
 */
export const FIRE_ARCH = {
  spring: FRAME.arch.spring,
  radius: (FRAME.arch.radius + offsetArch(DOORWAY, REVEAL).radius) / 2,
  centre: FRAME.arch.centre,
  reach: offsetArch(DOORWAY, REVEAL).halfWidth,
} as const;

/** Distance along the glaze from the foot, as the shader measures it: height, then arc over the head. */
export function alongGlaze(x: number, y: number): number {
  if (y < FIRE_ARCH.spring) return y;
  return FIRE_ARCH.spring + FIRE_ARCH.radius * Math.atan2(y - FIRE_ARCH.spring, Math.abs(x) + FIRE_ARCH.centre);
}

const APEX_ALONG = alongGlaze(0, archApex(FRAME.arch));
/** Farthest the stop front runs: out along a bolt to the jamb, then up the frame to the apex. */
const STOP_SPAN = FIRE_ARCH.reach + APEX_ALONG - BOLT.hinge.y;

interface FirePattern {
  readonly mode: number;
  readonly origin: readonly [number, number];
  /** The way a rising front travels through the fire coordinates. */
  readonly axis: readonly [number, number];
  /** Added to the part's fire coordinates to put them in door space. */
  readonly shift: readonly [number, number];
  /** Share of the run out along the bolts, in a path front. */
  readonly lateral: number;
  readonly span: number;
  readonly edge: number;
  readonly band: number;
  readonly ragged: number;
}

const PLAIN = { axis: [0, 1], shift: [0, 0], lateral: 0 } as const;

/**
 * Where each hue's front starts and how far it has to run (sections 3.4 and 4.2), in door
 * space. Round 4: a proceed runs up the jambs from the threshold and over the arch to the
 * apex; a stop runs out along both bolts from where they meet, then up and down the frame.
 * Neither is a straight line or a disc: the front follows the band it travels in.
 */
export const FIRE_PATTERN: Readonly<Record<FireHue, FirePattern>> = {
  proceed: { ...PLAIN, mode: FIRE_MODE.path, origin: [0, 0], span: APEX_ALONG, ...FIRE.proceed },
  stop: { ...PLAIN, mode: FIRE_MODE.path, origin: [0, BOLT.hinge.y], lateral: 1, span: STOP_SPAN, ...FIRE.door },
  ask: { ...PLAIN, mode: FIRE_MODE.radial, origin: [0, 0], span: ARM.length + TOKEN.radius, ...FIRE.token },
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
  stop: { door: FIRE_TONE.door, stars: FIRE_TONE.stars, bolts: FIRE_TONE.stopBolts, token: FIRE_TONE.token },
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
  if (part === 'token' && hue !== 'ask') return { ...pattern, shift: [0, ARM.hingeY] };
  // Stowed, a bolt stands up the jamb, so the rising front climbs it as a straight rise.
  if (part === 'bolts' && hue === 'proceed') return { ...pattern, mode: FIRE_MODE.rise, origin: [0, 2 * BOLT.hinge.y], axis: [0, -1] };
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
  uniforms.uFireArch.value.set(FIRE_ARCH.spring, FIRE_ARCH.radius, FIRE_ARCH.centre, FIRE_ARCH.reach);
  uniforms.uReveal.value.set(FRAME_FRONT_Z, INNER_FRONT_Z, REVEAL);
  uniforms.uCut.value.set(GLAZE.cut.from, GLAZE.cut.full, GLAZE.cut.roomLight);
  return { material, uniforms };
}

/** A part of the door itself, frame, leaf or star: it carries the ramp from foot to crown. */
function doorPart(grain: Grain, color: number, modelled: boolean): FiredMaterial {
  const part = firedMaterial(grain, color);
  part.uniforms.uGlazeRamp.value.set(GLAZE.ramp.foot, GLAZE.ramp.crown, GLAZE.ramp.height, GLAZE.ramp.across);
  if (modelled) {
    part.uniforms.uModel.value.set(MODEL.contact, MODEL.contactHeight, MODEL.reveal);
    part.uniforms.uCushion.value = MODEL.cushion;
    part.uniforms.uOuterArch.value.set(FRAME.arch.halfWidth, FRAME.arch.spring, FRAME.arch.radius, FRAME.arch.centre);
    // The key stands on the viewer's left in every view (look.ts ENV_LIGHTS.key).
    part.uniforms.uKeyAway.value.set(Math.sign(ENV_LIGHTS.key.position[0]), 0, 0, MODEL.keyAway);
    part.uniforms.uFiredShade.value.set(GLAZE.fired.foot, GLAZE.fired.edges, GLAZE.fired.returns, GLAZE.fired.saturate);
  }
  return part;
}

/** Builds every material and both textures. Nothing here needs a renderer. */
export function createMaterials(): DoorMaterials {
  const grain = buildGrain();
  const blobTexture = buildBlob();
  const unlit = (): MeshBasicMaterial =>
    new MeshBasicMaterial({ color: PALETTE.light, vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const bisque = (): FiredMaterial => firedMaterial(grain, PALETTE.bisque);
  const floor = (): MeshStandardMaterial =>
    new MeshStandardMaterial({ color: PALETTE.ground, ...GROUND_FINISH, vertexColors: true, transparent: true, depthWrite: false });
  return {
    door: doorPart(grain, PALETTE.glaze, true),
    leaves: doorPart(grain, PALETTE.leaf, false),
    stars: doorPart(grain, PALETTE.star, false),
    token: firedMaterial(grain, PALETTE.glaze),
    bolts: firedMaterial(grain, PALETTE.glaze),
    roundels: { food: bisque(), prayer: bisque(), qibla: bisque() },
    steps: bisque(),
    // Round 9: vertex tints, for the dark inner wall of each roundel's bezel.
    plinth: new MeshStandardMaterial({ color: PALETTE.plinth, ...PLINTH_FINISH, vertexColors: true }),
    steel: new MeshStandardMaterial({ color: PALETTE.steel, ...STEEL_FINISH }),
    ground: floor(),
    dialRing: floor(),
    // Unlit and untoned, so it renders exactly Ink and meets the DOM stage at the canvas edge without a seam.
    backdrop: new MeshBasicMaterial({ color: PALETTE.ink, toneMapped: false, depthWrite: false }),
    beyond: unlit(),
    spill: unlit(),
    floorSpill: unlit(),
    blob: new MeshBasicMaterial({ map: blobTexture, transparent: true, opacity: BLOB.opacity, toneMapped: false, depthWrite: false }),
    grain,
    blobTexture,
  };
}

export function disposeMaterials(materials: DoorMaterials): void {
  const fired = [...DOOR_PARTS.map((part) => materials[part]), materials.steps, ...Object.values(materials.roundels)];
  for (const { material } of fired) material.dispose();
  for (const material of [materials.plinth, materials.steel, materials.ground, materials.dialRing, materials.backdrop, materials.beyond, materials.spill, materials.floorSpill, materials.blob]) {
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

function setFire(target: FiredMaterial, part: FiredPart, hue: FireHue | null, fire: number, finish: Finish, chroma: number): void {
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
  uniforms.uFireShift.value.set(pattern.shift[0], pattern.shift[1]);
  uniforms.uFireLateral.value = pattern.lateral;
  uniforms.uFireRagged.value = pattern.ragged;
  uniforms.uFireSpan.value = pattern.span;
  uniforms.uFireEdge.value = pattern.edge;
  uniforms.uFireBand.value = pattern.band;
  const color = uniforms.uFireColor.value.setHex(HUE_HEX[hue]).multiplyScalar(tone);
  color.setRGB(Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b));
  if (chroma < 1) {
    const [r, g, b] = withChroma([color.r, color.g, color.b], chroma);
    color.setRGB(r, g, b);
  }
  uniforms.uFireRoughness.value = finish.roughness + FINISH.grainRoughness;
  uniforms.uFireClearcoat.value = clearcoatOf(finish);
  uniforms.uFireClearcoatRoughness.value = finish.clearcoatRoughness;
}

/**
 * Round 7: a linear colour with its chroma scaled in Oklab, its lightness and hue kept: at 0 a
 * grey of the colour's own lightness. Scaled in linear RGB toward a grey of the same luminance
 * the stop hue swung toward pink on the way; in Oklab every step is the same orange, less of it.
 */
const unit = (v: number): number => Math.min(1, Math.max(0, v));

export function withChroma(rgb: readonly [number, number, number], chroma: number): readonly [number, number, number] {
  const c = Math.min(1, Math.max(0, chroma));
  const [r, g, b] = rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * c;
  const B = (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s) * c;
  const l2 = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m2 = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s2 = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    unit(4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2),
    unit(-1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2),
    unit(-0.0041960863 * l2 - 0.7034186147 * m2 + 1.707614701 * s2),
  ];
}

export interface FinishOptions {
  readonly tier: Tier;
  /** A roundel under the thumb right now, before the state says so. */
  readonly pressed: Check | null;
  /**
   * The light the door takes as a share of the scene's: the room and the Sun. Below 1 on a
   * sealed door and through a dissolve. The plinth, the roundels and the steps never take it.
   */
  readonly doorLight?: { readonly env: number; readonly sun: number } | undefined;
  /** How much of its hue the fired glaze shows: below 1 only while a sealed door tints (dissolve.ts). */
  readonly chroma?: number | undefined;
  /** Round 9: the light share of the qibla roundel on the dial (look.ts `QIBLA_CUE`); 1 everywhere else. */
  readonly qiblaCue?: number | undefined;
}

const FULL_LIGHT = { env: 1, sun: 1 } as const;
const NO_PARTS = { inner: 0, bevel: 0 } as const;

const BISQUE = new Color(PALETTE.bisque);
const STEEL = new Color(PALETTE.steel);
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
  const doorLight = options.doorLight ?? FULL_LIGHT;
  const chroma = options.chroma ?? (pose.sealed ? SEALED_GLAZE.chroma : 1);
  for (const part of DOOR_PARTS) {
    setBase(materials[part], part === 'leaves' && !pose.sealed ? FINISH.leafRest : base);
    setFire(materials[part], part, pose.hue, pose.fire, fired, chroma);
    materials[part].uniforms.uDoorLight.value.set(doorLight.env, doorLight.sun);
  }
  // Only the frame carries the fired fall of value; it is gentler on a sealed door.
  const fall = pose.sealed ? GLAZE.firedSealed : GLAZE.fired;
  materials.door.uniforms.uFiredShade.value.set(fall.foot, fall.edges, fall.returns, fall.saturate);
  // Round 10: on a stop the parts of the frame part by value; a proceed keeps its round 9 glaze.
  const parts = pose.hue !== 'stop' ? NO_PARTS : pose.sealed ? GLAZE.sealedParts : GLAZE.stopParts;
  materials.door.uniforms.uFiredParts.value.set(parts.inner, parts.bevel, 0, 0);
  // Steel is a metal: its colour is what it mirrors, so the room's share scales it.
  materials.steel.color.copy(STEEL).multiplyScalar(Math.min(1, doorLight.env));
  // The steps and the roundels stand on the plinth, not in the door: a sealed door leaves them as they were.
  setBase(materials.steps, FINISH.rest);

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
    const rest = FINISH.rest;
    roundel.material.color.copy(BISQUE).lerp(PRESSED, press);
    roundel.material.roughness = rest.roughness + (FINISH.pressed.roughness - rest.roughness) * press + FINISH.grainRoughness;
    roundel.material.clearcoat = clearcoatOf(rest) + (FINISH.pressed.clearcoat - clearcoatOf(rest)) * press;
    roundel.material.clearcoatRoughness = rest.clearcoatRoughness + (FINISH.pressed.clearcoatRoughness - rest.clearcoatRoughness) * press;
    const cue = check === 'qibla' ? (options.qiblaCue ?? 1) : 1;
    roundel.uniforms.uDoorLight.value.set(cue, cue);
  }

  materials.beyond.opacity = pose.beyond;
  materials.spill.opacity = pose.spill;
}
