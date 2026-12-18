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
import { PLINTH_DOORS, type DoorPose, type FireHue, type PlinthDoor } from '../contract';
import { BLOB, BOLT, DOORWAY, FRAME, FRAME_FRONT_Z, INNER_FRONT_Z, LEAF, REVEAL, ROUNDEL, TOKEN_LANDED, TOKEN_SEAT } from './dims';
import { FIRE_PROGRAM_KEY, createFireUniforms, patchFragment, patchVertex, type FireUniforms } from './fire';
import { finishAt, glazeAt, withChroma, withLightness, type Rgb } from './glaze';
import {
  ENV_LIGHTS,
  FINISH,
  FIRE_TONE,
  GLAZE,
  GLAZE_CHANGE,
  GROUND_FINISH,
  FLOOR_TONE,
  MODEL,
  HUE_HEX,
  LEAF_RELIEF,
  MIN_CLEARCOAT,
  PALETTE,
  PLINTH_FINISH,
  ROUNDEL_LIGHT,
  ROUNDEL_RIM,
  SEALED_GLAZE,
  SHADE,
  PULSE,
  STEEL_FINISH,
  SUN,
  TIERS,
  SEAL_PIN_LOOK,
  STOP_CAST_SHADE,
  TOKEN_BEVEL,
  TOKEN_OFFERED_SHADE,
  TOKEN_PROUD_SHADE,
  type Finish,
  type Tier,
} from './look';
import { GRAIN_LOWEST, THRESHOLD_FLAGS, buildBlob, buildFlags, buildGrain, type Grain } from './textures';

/** A fired material together with the uniforms its patch reads. */
export interface FiredMaterial {
  readonly material: MeshPhysicalMaterial;
  readonly uniforms: FireUniforms;
}

export interface DoorMaterials {
  /** Frame, inner order and base blocks: the porcelain glaze. Round 13: the threshold is slate, in `plinth`. */
  readonly door: FiredMaterial;
  /** Both leaves and the astragal: the slate glaze. They never fire. */
  readonly leaves: FiredMaterial;
  /** The star inlays of both leaves: porcelain on the slate, fired with the door. */
  readonly stars: FiredMaterial;
  readonly token: FiredMaterial;
  readonly bolts: FiredMaterial;
  /** One each, so a pressed roundel can take its own finish. They never fire. */
  readonly roundels: Readonly<Record<PlinthDoor, FiredMaterial>>;
  readonly steps: FiredMaterial;
  /** Round 26: the porcelain pin of a sealed stop (dims `SEAL_PIN`): a neutral porcelain, the fired program of the roundels. */
  readonly pin: FiredMaterial;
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
  /** Round 21: the shade round the opening over a camera image (dims `FEED_SHADE`). Black, the spill's parameters, so the same program. */
  readonly feedShade: MeshBasicMaterial;
  readonly grain: Grain;
  readonly blobTexture: DataTexture;
  /** Round 11: the flagstones of the floor beyond, the map of the three light surfaces. */
  readonly flags: DataTexture;
  /** Round 22: the same flagstones with faint joints, the map of the spill on the threshold (textures.ts `THRESHOLD_FLAGS`). */
  readonly thresholdFlags: DataTexture;
}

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
  uniforms.uShadeArch.value.set(DOORWAY.halfWidth, DOORWAY.spring, DOORWAY.radius, DOORWAY.centre);
  uniforms.uShadeSize.value.set(SHADE.jambWidth, SHADE.headDepth, SHADE.core, 0);
  uniforms.uShadeSide.value = Math.sign(SUN.position[0]) || 1;
  setBoltCastShape(uniforms);
  uniforms.uGlazeMottle.value.set(GLAZE.mottle, GRAIN_LOWEST);
  uniforms.uReveal.value.set(FRAME_FRONT_Z, INNER_FRONT_Z, REVEAL);
  uniforms.uCut.value.set(GLAZE.cut.from, GLAZE.cut.full, GLAZE.cut.roomLight);
  return { material, uniforms };
}

const DEG_TO_RAD = Math.PI / 180;

/** Cook round 58 (stop): where each bar's cast lies and how soft it is (look.ts `STOP_CAST_SHADE`), the same on every fired part. */
function setBoltCastShape(uniforms: FireUniforms): void {
  const { frame, leaf, form } = STOP_CAST_SHADE;
  uniforms.uBoltCastShift.value.set(frame.aside, frame.drop, leaf.aside, leaf.drop);
  uniforms.uBoltCastSoft.value.set(frame.soft, leaf.soft, frame.strength, leaf.strength);
  uniforms.uBoltBar.value.set(BOLT.hinge.x, BOLT.hinge.y, BOLT.length, BOLT.width / 2);
  uniforms.uBoltForm.value.set(0, 0, form.from, form.to);
}

/** How far a bar's cast and relief have come in at this drop, 0 upright and 1 from `STOP_CAST_SHADE.ramp.toDeg` on. */
export function boltCastOf(boltDeg: number): number {
  const { fromDeg, toDeg } = STOP_CAST_SHADE.ramp;
  const t = Math.min(1, Math.max(0, (boltDeg - fromDeg) / (toDeg - fromDeg)));
  return t * t * (3 - 2 * t);
}

/**
 * Cook round 58 (stop): each bar's cast on the frame, the leaves and the stars, turned with the bar,
 * and the bars' own relief, at this instant. `leadDeg` is the right bar's drop and `trailDeg` the left's (assembly.ts).
 * Upright bars cast nothing and keep their glaze as it is, so every pose but a stop is untouched.
 */
export function applyBoltCast(materials: DoorMaterials, leadDeg: number, trailDeg: number): void {
  const lead = boltCastOf(leadDeg);
  const trail = boltCastOf(trailDeg);
  for (const part of ['door', 'leaves', 'stars'] as const) {
    materials[part].uniforms.uBoltCast.value.set(trailDeg * DEG_TO_RAD, leadDeg * DEG_TO_RAD, trail, lead);
  }
  const relief = Math.max(lead, trail);
  materials.bolts.uniforms.uBoltForm.value.x = STOP_CAST_SHADE.form.lift * relief;
  materials.bolts.uniforms.uBoltForm.value.y = STOP_CAST_SHADE.form.under * relief;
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
  const flags = buildFlags();
  const thresholdFlags = buildFlags(THRESHOLD_FLAGS);
  // Round 11: all three carry the flagstone map, so they still share one program. The spill and
  // the far light read it at uv (0, 0), the middle of a white stone, and are as they were.
  // Round 22: the spill reads the faint grid at the corridor's own coordinates (geometry.stage.ts `buildSpill`).
  const unlit = (map: DataTexture = flags): MeshBasicMaterial =>
    new MeshBasicMaterial({ color: PALETTE.light, map, vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const bisque = (): FiredMaterial => firedMaterial(grain, PALETTE.bisque);
  const floor = (): MeshStandardMaterial =>
    new MeshStandardMaterial({ color: PALETTE.ground, ...GROUND_FINISH, vertexColors: true, transparent: true, depthWrite: false });
  return {
    door: doorPart(grain, PALETTE.glaze, true),
    leaves: (() => {
      const leaves = doorPart(grain, PALETTE.leaf, false);
      // Round 37: the border rail whose top rolls over toward its edges (fire.ts `uLeafRail`), from part way up its height.
      leaves.uniforms.uLeafRail.value.set(LEAF.inset, LEAF.border.width, LEAF.border.proud * 0.6);
      return leaves;
    })(),
    stars: doorPart(grain, PALETTE.star, false),
    token: firedMaterial(grain, PALETTE.glaze),
    bolts: firedMaterial(grain, PALETTE.glaze),
    roundels: { food: bisque(), prayer: bisque(), qibla: bisque(), daily: bisque() },
    steps: bisque(),
    pin: firedMaterial(grain, PALETTE.pin),
    // Round 9: vertex tints, for the dark inner wall of each roundel's bezel.
    plinth: new MeshStandardMaterial({ color: PALETTE.plinth, ...PLINTH_FINISH, vertexColors: true }),
    steel: new MeshStandardMaterial({ color: PALETTE.steel, ...STEEL_FINISH }),
    // Round 21: matte, so the plane carries no sheen of the side lights (look.ts `FLOOR_TONE`); a uniform, the same program.
    ground: Object.assign(floor(), { roughness: FLOOR_TONE.roughness }),
    // Cook round 53: the raised housing hides the floor and the floor's light behind its walls (dims `DIAL_INSTRUMENT`).
    dialRing: Object.assign(floor(), { depthWrite: true }),
    // Unlit and untoned, so it renders exactly Ink and meets the DOM stage at the canvas edge without a seam.
    backdrop: new MeshBasicMaterial({ color: PALETTE.ink, toneMapped: false, depthWrite: false }),
    beyond: unlit(),
    spill: unlit(thresholdFlags),
    floorSpill: unlit(),
    feedShade: (() => {
      const shade = unlit(thresholdFlags);
      shade.color.setRGB(0, 0, 0);
      shade.opacity = 1;
      return shade;
    })(),
    blob: new MeshBasicMaterial({ map: blobTexture, transparent: true, opacity: BLOB.opacity, toneMapped: false, depthWrite: false }),
    grain,
    blobTexture,
    flags,
    thresholdFlags,
  };
}

export function disposeMaterials(materials: DoorMaterials): void {
  const fired = [...DOOR_PARTS.map((part) => materials[part]), materials.steps, materials.pin, ...Object.values(materials.roundels)];
  for (const { material } of fired) material.dispose();
  for (const material of [materials.plinth, materials.steel, materials.ground, materials.dialRing, materials.backdrop, materials.beyond, materials.spill, materials.floorSpill, materials.blob, materials.feedShade]) {
    material.dispose();
  }
  materials.grain.roughness.dispose();
  materials.grain.normal.dispose();
  materials.blobTexture.dispose();
  materials.flags.dispose();
  materials.thresholdFlags.dispose();
}

const clearcoatOf = (finish: Finish): number => Math.max(finish.clearcoat, MIN_CLEARCOAT);

/** Sets the unfired surface of a material. */
function setBase(target: FiredMaterial, finish: Finish): void {
  target.material.roughness = finish.roughness + FINISH.grainRoughness;
  target.material.clearcoat = clearcoatOf(finish);
  target.material.clearcoatRoughness = finish.clearcoatRoughness;
}

/**
 * The fired albedo of a part for a hue: the hue at the part's tone, at `chroma` of its chroma,
 * turned by `turn` radians (round 14: a sealed door, look.ts `SEALED_GLAZE.turn`).
 */
export function firedColorOf(hue: FireHue, tone: number, chroma: number, turn = 0): Rgb {
  const color = new Color(HUE_HEX[hue]).multiplyScalar(tone);
  const toned: Rgb = [Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b)];
  return chroma < 1 || turn !== 0 ? withChroma(toned, chroma, turn) : toned;
}

/**
 * Round 11: the part takes the colour of the glaze change `fire` of the way from its own rest
 * albedo to its fired one (glaze.ts), all over at once, and its finish follows.
 */
function setFire(target: FiredMaterial, part: FiredPart, hue: FireHue | null, fire: number, finish: Finish, chroma: number, sealed: boolean): void {
  const { uniforms } = target;
  const firstTone = hue === null ? undefined : FIRED_PARTS[hue][part];
  // Round 12: on a sealed door the inlays stand off the slate by less and the bars carry less hue.
  const tone = firstTone !== undefined && sealed && part === 'stars' ? firstTone * SEALED_GLAZE.stars : firstTone;
  // Round 18: the stars of a fired door carry less of the hue than the frame (look.ts `FIRE_TONE.starsChroma`).
  const starChroma = part === 'stars' ? FIRE_TONE.starsChroma : 1;
  const partChroma = (sealed && part === 'bolts' ? chroma * SEALED_GLAZE.bolts : chroma) * starChroma;
  const t = Math.min(1, Math.max(0, fire));
  if (hue === null || tone === undefined || t <= 0) {
    uniforms.uFire.value = 0;
    uniforms.uFireGloss.value = 0;
    return;
  }
  const rest = target.material.color;
  const [r, g, b] = glazeAt([rest.r, rest.g, rest.b], firedColorOf(hue, tone, partChroma, sealed ? SEALED_GLAZE.turn : 0), t, GLAZE_CHANGE[hue]);
  uniforms.uFire.value = 1;
  uniforms.uFireGloss.value = finishAt(t);
  uniforms.uFireColor.value.setRGB(r, g, b);
  uniforms.uFireRoughness.value = finish.roughness + FINISH.grainRoughness;
  uniforms.uFireClearcoat.value = clearcoatOf(finish);
  uniforms.uFireClearcoatRoughness.value = finish.clearcoatRoughness;
}

export interface FinishOptions {
  readonly tier: Tier;
  /** A roundel under the thumb right now, before the state says so. */
  readonly pressed: PlinthDoor | null;
  /**
   * The light the door takes as a share of the scene's: the room and the Sun. Below 1 on a
   * sealed door and through a dissolve. The plinth, the roundels and the steps never take it.
   */
  readonly doorLight?: { readonly env: number; readonly sun: number } | undefined;
  /** How much of its hue the fired glaze shows: below 1 only while a sealed door tints (dissolve.ts). */
  readonly chroma?: number | undefined;
  /** Round 9: the light share of the qibla roundel on the dial (look.ts `QIBLA_CUE`); 1 everywhere else. */
  readonly qiblaCue?: number | undefined;
  /** Round 12: the light share of every roundel, below 1 toward the dial view (look.ts `DIAL_ROUNDELS`). Round 15: and on a verdict (look.ts `ROUNDEL_LIGHT`). */
  readonly roundelLight?: number | undefined;
  /** Round 16: how much more room light the roundels take than the stage, so a darkened stop stage does not dim their glyphs below 7:1. */
  readonly roundelRoom?: number | undefined;
  /** Round 15: the active mode, whose roundel leads by value (look.ts `ROUNDEL_LIGHT`); null when the stage does not know it. */
  readonly mode?: PlinthDoor | null | undefined;
  /** Round 17: the in-place pulse of the bars of a sealed repeat (dissolve.ts `pulseAt`); none when absent. */
  readonly pulse?: Pulse | undefined;
  /** Round 20: the offered token's centre height in door space (assembly.ts), so its contact shade stays under it; its landed height when absent. */
  readonly tokenY?: number | undefined;
  /** Round 26: the token's stand while a question is open, 0 to 1 (dims `TOKEN_PROUD`); 0 when absent. */
  readonly tokenProud?: number | undefined;
  /** Round 26: the sealed pin is in (dims `SEAL_PIN`), and shades the bars round it. */
  readonly sealPin?: boolean | undefined;
}

/** Round 17: the pulse on the bars at one instant: its strength, 0 to 1 of `PULSE.strength`. */
export interface Pulse {
  readonly strength: number;
}

const FULL_LIGHT = { env: 1, sun: 1 } as const;
const NO_PARTS = { inner: 0, bevel: 0, key: 0, away: 0 } as const;

const BISQUE = new Color(PALETTE.bisque);
const STEEL = new Color(PALETTE.steel);
const PRESSED = new Color(PALETTE.pressed);

/** How far the offered token has landed, 0 until the last of the arm's swing and 1 on its stop. */
export function tokenLandedOf(arm: number): number {
  const t = Math.min(1, Math.max(0, (arm - (1 - TOKEN_OFFERED_SHADE.landing)) / TOKEN_OFFERED_SHADE.landing));
  return t * t * (3 - 2 * t);
}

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
  // Round 17: a proceed fires to a satin glaze (look.ts `FINISH.glazed`), its coat moved by the grain.
  // Round 18, lead decision: every fired verdict does, the stop and the ask too.
  const glazed = pose.hue !== null && !pose.sealed;
  const fired = pose.sealed ? FINISH.sealed : glazed ? FINISH.glazed : FINISH.fired;
  const doorLight = options.doorLight ?? FULL_LIGHT;
  const chroma = options.chroma ?? (pose.sealed ? SEALED_GLAZE.chroma : 1);
  for (const part of DOOR_PARTS) {
    setBase(materials[part], part === 'leaves' && !pose.sealed ? FINISH.leafRest : base);
    setFire(materials[part], part, pose.hue, pose.fire, fired, chroma, pose.sealed);
    materials[part].uniforms.uDoorLight.value.set(doorLight.env, doorLight.sun);
    materials[part].uniforms.uCoatGrain.value = glazed ? FINISH.coatGrain : 0;
  }
  // Only the frame carries the fired fall of value; it is gentler on a sealed door. Round 11: it
  // comes in with the glaze change, so the first tint lies on the frame as evenly as the rest glaze.
  const fall = pose.sealed ? GLAZE.firedSealed : pose.hue === 'proceed' ? GLAZE.firedProceed : GLAZE.fired;
  const k = finishAt(pose.fire);
  materials.door.uniforms.uFiredShade.value.set(1 + (fall.foot - 1) * k, fall.edges * k, fall.returns * k, fall.saturate);
  // Round 22: a proceed's returns mirror less of the room too, so the frame reads as a lit solid (r21 S13).
  materials.door.uniforms.uReturnSheen.value = pose.hue === 'proceed' && !pose.sealed ? GLAZE.firedProceed.returnSheen * k : 0;
  // Round 10: on a stop the parts of the frame part by value; a proceed keeps its round 9 glaze.
  // Round 17: and a proceed's inner order and the side away from the key fall a shade deeper (look.ts `GLAZE.proceedParts`).
  const parts = pose.hue === 'proceed' ? GLAZE.proceedParts : pose.hue !== 'stop' ? NO_PARTS : pose.sealed ? GLAZE.sealedParts : GLAZE.stopParts;
  materials.door.uniforms.uFiredParts.value.set(parts.inner * k, parts.bevel * k, parts.key * k, parts.away * k);
  // Round 17: the bars of a sealed repeat brighten in place. Round 19, lead decision: in value only, their
  // chroma and hue held in Oklab (look.ts `PULSE`), so the peak is a lighter stop orange and never a coral.
  // The sealed glaze's lean toward red (`SEALED_GLAZE.turn`) goes as the pulse peaks, so the peak is the stop's own hue.
  const pulse = options.pulse?.strength ?? 0;
  const pulseTone = pose.hue === null ? undefined : FIRED_PARTS[pose.hue].bolts;
  if (pulse > 0 && pose.hue !== null && pulseTone !== undefined && materials.bolts.uniforms.uFire.value > 0) {
    const base = firedColorOf(pose.hue, pulseTone, chroma * SEALED_GLAZE.bolts, SEALED_GLAZE.turn * (1 - pulse));
    const [r, g, b] = withLightness(base, PULSE.lift * pulse);
    materials.bolts.uniforms.uFireColor.value.setRGB(r, g, b);
  }
  // Steel is a metal: its colour is what it mirrors, so the room's share scales it.
  materials.steel.color.copy(STEEL).multiplyScalar(Math.min(1, doorLight.env));
  // The steps and the roundels stand on the plinth, not in the door: a sealed door leaves them as they were.
  setBase(materials.steps, FINISH.rest);

  // The shadow map of the High tier shades the leaves itself. The bars' own casts (`applyBoltCast`) are on every tier.
  // Only the leaves and their stars carry the leaf mark the shade reads; the frame ignores it.
  // Round 20, lead decision: past its stop the token rides on down its arm, and the shade goes with it, softer
  // (r19 strip food-ask: "a large dark shadow blob at the landing overshoot"), whole again as it settles.
  const runOn = Math.min(1, Math.max(0, (pose.arm - 1) / TOKEN_OFFERED_SHADE.overshoot.arm));
  // Cook round 53 (from round 52): the offered token's shade falls down and right of it, away from the key (look.ts `TOKEN_OFFERED_SHADE`).
  const offered = TOKEN_OFFERED_SHADE.strength * tokenLandedOf(pose.arm) * (1 - TOKEN_OFFERED_SHADE.overshoot.soften * runOn);
  const shadeY = (options.tokenY ?? TOKEN_LANDED.y) - TOKEN_OFFERED_SHADE.drop;
  // Round 26, lead decision: the token standing proud on a question lays a lighter ring on the crown round its seat.
  // The two never meet: a token stands proud only while it is seated (poses.ts `proudOf`), and offered only once it has left.
  const proud = Math.min(1, Math.max(0, options.tokenProud ?? 0));
  for (const part of ['door', 'leaves', 'stars'] as const) {
    const { uniforms } = materials[part];
    uniforms.uShade.value = TIERS[options.tier].shadowMap ? 0 : SHADE.strength;
    uniforms.uLeafOcclusion.value = leafOcclusionOf(pose.leafDeg);
    if (proud > 0 && offered === 0) {
      uniforms.uTokenShade.value.set(TOKEN_PROUD_SHADE.strength * proud, TOKEN_SEAT.x + TOKEN_PROUD_SHADE.aside, TOKEN_SEAT.y - TOKEN_PROUD_SHADE.drop, TOKEN_PROUD_SHADE.radius);
    } else {
      uniforms.uTokenShade.value.set(offered, TOKEN_LANDED.x + TOKEN_OFFERED_SHADE.aside, shadeY, TOKEN_OFFERED_SHADE.radius);
    }
    uniforms.uTokenCore.value = proud > 0 && offered === 0 ? TOKEN_PROUD_SHADE.core : TOKEN_OFFERED_SHADE.core;
    uniforms.uTokenDirect.value = offered > 0 ? TOKEN_OFFERED_SHADE.direct : 0;
  }
  // Round 37: the relief of the leaves and their stars (look.ts `LEAF_RELIEF`), in value only. The fired share of the
  // lower lift comes in with the glaze change, so an unfired porcelain star and the held doorway keep their value.
  const relief = pose.sealed ? LEAF_RELIEF.sealed : 1;
  const { lower } = LEAF_RELIEF;
  const starFired = pose.hue === 'proceed' || pose.hue === 'stop' ? k : 0;
  materials.leaves.uniforms.uEdgeKey.value.set(LEAF_RELIEF.leaf.catch * relief, LEAF_RELIEF.leaf.away, LEAF_RELIEF.leaf.roll, LEAF_RELIEF.leaf.rollCatch * relief);
  materials.leaves.uniforms.uLowerLift.value.set((lower.leaf + lower.firedLeaf * starFired) * relief, lower.full, lower.none);
  materials.stars.uniforms.uEdgeKey.value.set(LEAF_RELIEF.star.catch * relief, LEAF_RELIEF.star.away, LEAF_RELIEF.star.roll, LEAF_RELIEF.star.rollCatch * relief);
  // Cook round 53 (from round 52): the token's fillets catch the key once it leaves its seat (look.ts `TOKEN_BEVEL`).
  const lifted = Math.min(1, Math.max(0, pose.arm / TOKEN_BEVEL.lift));
  const bevel = lifted * lifted * (3 - 2 * lifted);
  materials.token.uniforms.uEdgeKey.value.set(TOKEN_BEVEL.catch * bevel, TOKEN_BEVEL.away * bevel, 0, 0);
  materials.stars.uniforms.uLowerLift.value.set((lower.star + lower.firedStar * starFired) * relief, lower.full, lower.none);
  // Round 26, lead decision: the sealed pin's contact shade on the bars round it, by the same ring. Both bars carry the
  // left bar's coordinates turned about the centre line, so the ring falls alike on each and leaves their hue alone.
  // Cook round 66: the ring round the boss's rim (look.ts `SEAL_PIN_LOOK.shade`).
  const pinShade = SEAL_PIN_LOOK.shade;
  materials.bolts.uniforms.uTokenShade.value.set(options.sealPin === true ? pinShade.strength : 0, 0, BOLT.hinge.y - pinShade.drop, pinShade.radius);
  materials.bolts.uniforms.uTokenCore.value = pinShade.core;
  // The pin stands in the door and takes the door's light, so on the dimmed sealed rig it is lit porcelain, not a lamp.
  setBase(materials.pin, FINISH.rest);
  materials.pin.uniforms.uDoorLight.value.set(doorLight.env, doorLight.sun);
  // Cook round 66: the boss's rim catches the key in light, and more of it on the bars' pulse, on the pulse's own curve.
  materials.pin.uniforms.uEdgeKey.value.set(SEAL_PIN_LOOK.catch * (1 + SEAL_PIN_LOOK.pulse * pulse), SEAL_PIN_LOOK.away, 0, 0);

  for (const check of PLINTH_DOORS) {
    const roundel = materials.roundels[check];
    const travelled = Math.min(1, Math.max(0, -pose.roundels[check] / ROUNDEL.travel));
    const press = options.pressed === check ? 1 : travelled;
    const rest = FINISH.rest;
    roundel.material.color.copy(BISQUE).lerp(PRESSED, press);
    roundel.material.roughness = rest.roughness + (FINISH.pressed.roughness - rest.roughness) * press + FINISH.grainRoughness;
    roundel.material.clearcoat = clearcoatOf(rest) + (FINISH.pressed.clearcoat - clearcoatOf(rest)) * press;
    roundel.material.clearcoatRoughness = rest.clearcoatRoughness + (FINISH.pressed.clearcoatRoughness - rest.clearcoatRoughness) * press;
    const mode = options.mode ?? null;
    const lead = mode === null ? 1 : mode === check ? ROUNDEL_LIGHT.active : ROUNDEL_LIGHT.other;
    const cue = (check === 'qibla' ? (options.qiblaCue ?? 1) : 1) * (options.roundelLight ?? 1) * lead;
    roundel.uniforms.uDoorLight.value.set(cue * (options.roundelRoom ?? 1), cue);
    // Round 22: the active roundel, standing raised, carries its lit lip and its contact line; a held one does not.
    const rim = mode === check && press === 0 ? 1 : 0;
    roundel.uniforms.uRim.value.set(ROUNDEL_RIM.lip * rim, ROUNDEL.radius * ROUNDEL_RIM.from, ROUNDEL.radius, ROUNDEL_RIM.contact * rim);
  }

  materials.beyond.opacity = pose.beyond;
  materials.spill.opacity = pose.spill;
}
