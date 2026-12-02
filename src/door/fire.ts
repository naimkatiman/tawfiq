/**
 * The firing of the glaze (spec section 3.4): a front that travels across a part, added to
 * three's physical shader through `onBeforeCompile`.
 *
 * The patch is on the material from its first frame. Firing, sealing and the baked shade
 * only ever change uniform values, so no program is compiled after startup (G15). Every
 * fired material carries the same patch and the same cache key, so they share one program.
 *
 * The patch replaces `#include` lines of the r187 shader and nothing else. If three renames
 * one of them, `patchFragment` throws at startup, and `materials.test.ts` fails before that.
 */
import { Color, Vector2, Vector3, Vector4 } from 'three';
import { FIRE_ATTRIBUTE } from './mesh';

/** How the distance behind the front is measured. */
export const FIRE_MODE = {
  /** Up from a base line: the door on a proceed, from the threshold to the apex. */
  rise: 0,
  /** Outward from a point: the token on an ask. */
  radial: 1,
  /**
   * Along the glaze (round 4): up each jamb by height and over the arch by the length of arc,
   * so the front stays square to the band it travels in and meets itself at the apex. With a
   * lateral share it first runs out along the bolts from where they meet: the stop.
   */
  path: 2,
} as const;

export interface FireUniforms {
  /** The front, from 0 unfired to 1 across the whole part. */
  readonly uFire: { value: number };
  readonly uFireMode: { value: number };
  readonly uFireOrigin: { value: Vector2 };
  /** The direction a rising front travels, in fire coordinates: up the door, or down a stowed bolt's coordinates. */
  readonly uFireAxis: { value: Vector2 };
  /** Added to the fire coordinates first: the token's are measured from the arm hinge, this puts them in door space. */
  readonly uFireShift: { value: Vector2 };
  /** The arch a path front follows: spring line, radius of the band's middle, centre offset, and how far out the bolts reach. */
  readonly uFireArch: { value: Vector4 };
  /** Share of the distance out along the bolts in a path front: 1 on a stop, 0 on a proceed. */
  readonly uFireLateral: { value: number };
  /** How far the grain pushes the front either way, so its edge is the glaze's and not a ruled line. */
  readonly uFireRagged: { value: number };
  /** The farthest distance on the part, so that 1 always means "all of it". */
  readonly uFireSpan: { value: number };
  readonly uFireEdge: { value: number };
  readonly uFireBand: { value: number };
  readonly uFireColor: { value: Color };
  readonly uFireRoughness: { value: number };
  readonly uFireClearcoat: { value: number };
  readonly uFireClearcoatRoughness: { value: number };
  readonly uFireBandRoughness: { value: number };
  /** Strength of the baked doorway shade: 0 where a shadow map does the work. */
  readonly uShade: { value: number };
  /** +1 when the Sun stands to the right, so the right jamb shades the right leaf. */
  readonly uShadeSide: { value: number };
  /** The doorway arch: half width, spring line, radius, centre offset. */
  readonly uShadeArch: { value: Vector4 };
  /** Width of the jamb shade, depth of the head shade, and the share of each that is full. */
  readonly uShadeSize: { value: Vector4 };
  /** The band under the dropped bolts: strength, its top edge, full depth, fade depth. */
  readonly uBoltShade: { value: Vector4 };
  /** Share of the room light (diffuse and reflected) a leaf receives. The Sun is left to its shadow. */
  readonly uLeafOcclusion: { value: number };
  /** Cuts and inlays, told by a dark vertex tint: the tint at which they start and are full, and how much room light they lose. */
  readonly uCut: { value: Vector3 };
  /**
   * The glaze ramp of the door, in door space: value at the foot, value at the crown, its
   * height, and how much lighter the left edge is than the right, the side the key comes from.
   * (1, 1, 1, 0) leaves a part as it is.
   */
  readonly uGlazeRamp: { value: Vector4 };
  /** Mottling of the albedo by the grain field: strength, and the lowest value of the grain map. */
  readonly uGlazeMottle: { value: Vector2 };
  /**
   * Modelling of the porcelain (round 4): strength of the contact shade where a jamb meets the
   * plinth and its height, and the strength of the shade in the corner of the stepped reveal.
   * Zero on every part but the frame and its leaves.
   */
  readonly uModel: { value: Vector3 };
  /** The stepped reveal: frame front z, inner order front z, width of the inner order. */
  readonly uReveal: { value: Vector3 };
  /**
   * The cushion of the outer order's face (round 4): how far its normal rolls over toward
   * each edge, so the flat face carries long soft highlights down the pilasters and round the
   * arch. Zero on every part but the frame.
   */
  readonly uCushion: { value: number };
  /** The outer edge of the frame: half width, spring line, radius, centre offset. */
  readonly uOuterArch: { value: Vector4 };
  /**
   * Round 5: the light this part takes as a share of the scene's, the room (x) and the Sun (y).
   * A sealed door is dimmed here and not by the scene, so its plinth and roundels keep their
   * light; the dissolve darkens the door alone through the same pair. (1, 1) on the stage parts.
   */
  readonly uDoorLight: { value: Vector2 };
  /**
   * Round 8: the side returns that face away from the key. xy: the way to the soft key across
   * the screen, in view space (it stands on the viewer's left); w: how much of the albedo a face
   * turned straight away from it loses. The door turns under a key that does not, so on a turned
   * dial the return it shows the viewer read as bright as the front (r07 S14). In view space
   * the rule holds for every camera. Zero on every part but the frame.
   */
  readonly uKeyAway: { value: Vector4 };
  /**
   * Round 9: the fired glaze's own fall of value, on the frame only. x: its value at the foot,
   * where the crown keeps the hue in full; y: how much the outer edges lose; z: how much a side
   * return (either side, in view space) loses; w: how much faster the weaker channels of the
   * hue fall than its strongest, so a deeper glaze keeps its saturation and never goes brown.
   * (1, 0, 0, 0) leaves a part as it is.
   */
  readonly uFiredShade: { value: Vector4 };
  /**
   * Round 10: the parts of a fired frame told apart by value, on the frame only. x: the share
   * the inner order of the stepped reveal loses; y: how much the rounded edge that turns toward
   * the key is lifted, each channel held at 1 so the hue stays. (0, 0, 0, 0) leaves a part as it is.
   */
  readonly uFiredParts: { value: Vector4 };
}

export function createFireUniforms(): FireUniforms {
  return {
    uFire: { value: 0 },
    uFireMode: { value: FIRE_MODE.rise },
    uFireOrigin: { value: new Vector2(0, 0) },
    uFireAxis: { value: new Vector2(0, 1) },
    uFireShift: { value: new Vector2(0, 0) },
    uFireArch: { value: new Vector4(1, 1, 0, 0) },
    uFireLateral: { value: 0 },
    uFireRagged: { value: 0 },
    uFireSpan: { value: 1 },
    uFireEdge: { value: 0.25 },
    uFireBand: { value: 0.08 },
    uFireColor: { value: new Color(1, 1, 1) },
    uFireRoughness: { value: 0.5 },
    uFireClearcoat: { value: 0.5 },
    uFireClearcoatRoughness: { value: 0.5 },
    uFireBandRoughness: { value: 0.15 },
    uShade: { value: 0 },
    uShadeSide: { value: 1 },
    uShadeArch: { value: new Vector4(1, 1, 1, 0) },
    uShadeSize: { value: new Vector4(0.1, 0.1, 0.6, 0) },
    uBoltShade: { value: new Vector4(0, 0, 0.1, 0.2) },
    uLeafOcclusion: { value: 1 },
    uCut: { value: new Vector3(0.5, 0.15, 0) },
    uGlazeRamp: { value: new Vector4(1, 1, 1, 0) },
    uGlazeMottle: { value: new Vector2(0, 0) },
    uModel: { value: new Vector3(0, 0.1, 0) },
    uReveal: { value: new Vector3(0, 0, 0.1) },
    uCushion: { value: 0 },
    uOuterArch: { value: new Vector4(1, 1, 1, 0) },
    uDoorLight: { value: new Vector2(1, 1) },
    uKeyAway: { value: new Vector4(0, 0, 1, 0) },
    uFiredShade: { value: new Vector4(1, 0, 0, 0) },
    uFiredParts: { value: new Vector4(0, 0, 0, 0) },
  };
}

/** One key for every fired material: with equal keys and equal settings three reuses one program. */
export const FIRE_PROGRAM_KEY = 'tawfiq-fire-8';

const VERTEX_PARS = /* glsl */ `
attribute vec3 ${FIRE_ATTRIBUTE};
varying vec3 vFirePos;
varying vec4 vModel;
varying vec3 vCushionX;
varying vec3 vCushionY;
varying vec3 vKeyFacing;
`;

/** Besides the fire coordinates, the part's own depth and how far its surface faces up, for the modelling. */
const VERTEX_MAIN = /* glsl */ `
vFirePos = ${FIRE_ATTRIBUTE};
vModel = vec4( transformed.z, objectNormal.y, objectNormal.z, objectNormal.x );
vCushionX = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );
vCushionY = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );
vKeyFacing = normalMatrix * objectNormal;
`;

const FRAGMENT_PARS = /* glsl */ `
uniform float uFire;
uniform float uFireMode;
uniform vec2 uFireOrigin;
uniform vec2 uFireAxis;
uniform vec2 uFireShift;
uniform vec4 uFireArch;
uniform float uFireLateral;
uniform float uFireRagged;
uniform float uFireSpan;
uniform float uFireEdge;
uniform float uFireBand;
uniform vec3 uFireColor;
uniform float uFireRoughness;
uniform float uFireClearcoat;
uniform float uFireClearcoatRoughness;
uniform float uFireBandRoughness;
uniform float uShade;
uniform float uShadeSide;
uniform vec4 uShadeArch;
uniform vec4 uShadeSize;
uniform vec4 uBoltShade;
uniform float uLeafOcclusion;
uniform vec3 uCut;
uniform vec4 uGlazeRamp;
uniform vec2 uGlazeMottle;
uniform vec3 uModel;
uniform vec3 uReveal;
uniform float uCushion;
uniform vec4 uOuterArch;
uniform vec2 uDoorLight;
uniform vec4 uKeyAway;
uniform vec4 uFiredShade;
uniform vec4 uFiredParts;
varying vec3 vFirePos;
varying vec4 vModel;
varying vec3 vCushionX;
varying vec3 vCushionY;
varying vec3 vKeyFacing;
`;

/**
 * After the vertex color: where the front has passed the albedo is the verdict hue, and on a
 * leaf the baked shade darkens it. `fireMix` and `fireBand` are read again further down.
 */
const FRAGMENT_COLOR = /* glsl */ `
#ifdef USE_ROUGHNESSMAP
	float glazeHeight = ( texture2D( roughnessMap, vRoughnessMapUv ).g - uGlazeMottle.y ) / max( 1.0 - uGlazeMottle.y, 0.0001 );
	// The same field read at a third of the scale: broad pools for the front to wander by, not speckle.
	float firePool = ( texture2D( roughnessMap, vRoughnessMapUv * 0.3 ).g - uGlazeMottle.y ) / max( 1.0 - uGlazeMottle.y, 0.0001 );
#else
	float glazeHeight = 0.5;
	float firePool = 0.5;
#endif
vec2 firePos = vFirePos.xy + uFireShift;
// Along the glaze: height up a jamb, then the length of arc over the head at the band's middle.
float fireAngle = atan( max( firePos.y - uFireArch.x, 0.0 ), abs( firePos.x ) + uFireArch.z );
float fireAlong = firePos.y < uFireArch.x ? firePos.y : uFireArch.x + uFireArch.y * fireAngle;
float firePath = uFireLateral * min( abs( firePos.x ), uFireArch.w ) + abs( fireAlong - uFireOrigin.y );
float fireLine = uFireMode < 0.5 ? dot( firePos - uFireOrigin, uFireAxis ) : ( uFireMode < 1.5 ? distance( firePos, uFireOrigin ) : firePath );
// Distance of this pixel from where the front starts, pushed either way by the grain. Never
// negative, so nothing is fired at uFire 0; the span takes in the push, so all of it is at 1.
float fireDistance = max( fireLine + uFireRagged * ( 2.0 * firePool - 1.0 ), 0.0 );
float fireFront = uFire * ( uFireSpan + uFireRagged + uFireEdge );
float fireMix = 1.0 - smoothstep( fireFront - uFireEdge, fireFront, fireDistance );
float fireBand = 1.0 - smoothstep( 0.0, uFireBand * 0.5, abs( fireDistance - ( fireFront - uFireEdge * 0.5 ) ) );
#ifdef USE_COLOR
	vec3 fireTint = uFireColor * vColor.rgb;
#else
	vec3 fireTint = uFireColor;
#endif
// The fired glaze is lit at the crown and deeper toward the foot, the outer edges and the side
// returns. Its weaker channels fall faster than its strongest, so the deep glaze is the same hue
// more saturated, never a brown; where it is lit the shade is 1 and the hue is exact.
float firedRise = clamp( vFirePos.y / max( uGlazeRamp.z, 0.0001 ), 0.0, 1.0 );
float firedShade = mix( uFiredShade.x, 1.0, firedRise * ( 2.0 - firedRise ) );
firedShade *= 1.0 - uFiredShade.y * smoothstep( 0.45, 1.0, abs( vFirePos.x ) / 1.1 );
firedShade *= 1.0 - uFiredShade.z * smoothstep( 0.25, 0.85, abs( normalize( vKeyFacing ).x ) );
// The inner order of the stepped reveal, set back behind the frame face, is a shade deeper.
firedShade *= 1.0 - uFiredParts.x * ( 1.0 - smoothstep( uReveal.y - 0.004, uReveal.x - 0.012, vModel.x ) );
vec3 fireWeak = 1.0 + uFiredShade.w * ( 1.0 - fireTint / max( max( max( fireTint.r, fireTint.g ), fireTint.b ), 0.0001 ) );
fireTint *= pow( vec3( max( firedShade, 0.0001 ) ), fireWeak );
// The rounded edge of the frame, where it turns from the face toward the key on the upper
// left, is lifted: a highlight in the glaze, the same hue lighter, each channel held at 1.
vec3 firedNormal = normalize( vec3( vModel.w, vModel.y, vModel.z ) + vec3( 0.0, 0.0, 0.0001 ) );
float firedBevel = smoothstep( 0.3, 0.55, firedNormal.z ) * ( 1.0 - smoothstep( 0.86, 0.97, firedNormal.z ) );
float firedToKey = clamp( dot( normalize( firedNormal.xy + vec2( 0.0, 0.0001 ) ), vec2( -0.57, 0.82 ) ), 0.0, 1.0 );
fireTint = min( fireTint * ( 1.0 + uFiredParts.y * firedBevel * ( 0.3 + 0.7 * firedToKey ) ), vec3( 1.0 ) );
diffuseColor.rgb = mix( diffuseColor.rgb, fireTint, fireMix );

// The glaze is never one value: darker at the foot and mottled by the grain.
// Image-based light is the same all across a flat face, so the falloff of the soft key from the
// upper left is laid into the glaze: lighter toward the crown and toward the left.
float glazeRamp = mix( uGlazeRamp.x, uGlazeRamp.y, smoothstep( 0.0, uGlazeRamp.z, vFirePos.y ) );
diffuseColor.rgb *= glazeRamp * ( 1.0 - uGlazeRamp.w * clamp( vFirePos.x / 1.1, -1.0, 1.0 ) );
// A dark vertex tint is an inlay or the deep end of a cut: a matte fill that sees little of the
// room. Without this the glaze reflected the front light off the Inlay web of the washer and
// the floors of the stars, and a hole read as a grey disc.
#ifdef USE_COLOR
	float cutMatte = 1.0 - smoothstep( uCut.y, uCut.x, max( max( vColor.r, vColor.g ), vColor.b ) );
#else
	float cutMatte = 0.0;
#endif
diffuseColor.rgb *= 1.0 + uGlazeMottle.x * ( 2.0 * glazeHeight - 1.0 );
// A face turned away from the key, as the viewer sees it, is in its own shade: the front and the
// tops keep their light and a return falls off the further it turns.
float keyAway = -dot( normalize( vKeyFacing ).xy, uKeyAway.xy );
diffuseColor.rgb *= 1.0 - uKeyAway.w * smoothstep( 0.3, 0.9, keyAway );

// Porcelain modelling. Where a jamb stands on the plinth its foot sees less of the room: a
// short contact shade on the faces that stand up, not on the tops. In the stepped reveal the
// face of the inner order darkens into the corner the outer order's wall makes with it, and
// that wall darkens with depth: the arch orders read as cut into the body.
float modelUp = abs( vModel.y );
float contactShade = uModel.x * ( 1.0 - smoothstep( 0.0, uModel.y, vFirePos.y ) ) * ( 1.0 - modelUp );
float revealAcross = abs( vFirePos.x ) + uShadeArch.w;
float revealArch = vFirePos.y < uShadeArch.y ? abs( vFirePos.x ) - uShadeArch.x : length( vec2( revealAcross, vFirePos.y - uShadeArch.y ) ) - uShadeArch.z;
float revealDepth = 1.0 - smoothstep( uReveal.y - 0.004, uReveal.x - 0.012, vModel.x );
float revealCorner = smoothstep( 0.015, uReveal.z + 0.004, revealArch ) * ( 1.0 - smoothstep( uReveal.z + 0.006, uReveal.z + 0.03, revealArch ) );
float modelShade = max( contactShade, uModel.z * revealDepth * revealCorner );
diffuseColor.rgb *= 1.0 - modelShade;

// The doorway arch above this pixel, for the shade its head throws on a leaf.
float shadeAcross = abs( vFirePos.x ) + uShadeArch.w;
float shadeArchY = uShadeArch.y + sqrt( max( uShadeArch.z * uShadeArch.z - shadeAcross * shadeAcross, 0.0 ) );
float jambShade = 1.0 - smoothstep( uShadeSize.x * uShadeSize.z, uShadeSize.x, uShadeArch.x - vFirePos.x * uShadeSide );
float headShade = 1.0 - smoothstep( uShadeSize.y * uShadeSize.z, uShadeSize.y, shadeArchY - vFirePos.y );
float boltDrop = uBoltShade.y - vFirePos.y;
float boltShade = uBoltShade.x * step( 0.0, boltDrop ) * ( 1.0 - smoothstep( uBoltShade.z, uBoltShade.w, boltDrop ) );
diffuseColor.rgb *= 1.0 - vFirePos.z * max( uShade * max( jambShade, headShade ), boltShade );
`;

/**
 * After the normal is set: the outer order's face is thrown with a cushion, not cut flat. Its
 * normal rolls toward the opening near the opening and toward the outside near the outer edge,
 * a little in the middle and more at the edges, so each pilaster and the arch carry a long
 * soft highlight on one side and fall away on the other. The clearcoat takes the same shape.
 */
const FRAGMENT_NORMAL = /* glsl */ `
float cushionFace = uCushion * smoothstep( 0.85, 0.98, vModel.z ) * step( uReveal.x - 0.004, vModel.x ) * step( uReveal.z, revealArch );
float outerAcross = abs( vFirePos.x ) + uOuterArch.w;
float cushionOuter = vFirePos.y < uOuterArch.y ? uOuterArch.x - abs( vFirePos.x ) : uOuterArch.z - length( vec2( outerAcross, vFirePos.y - uOuterArch.y ) );
float cushionOpen = revealArch - uReveal.z;
float cushionU = 2.0 * clamp( cushionOpen / max( cushionOpen + cushionOuter, 0.001 ), 0.0, 1.0 ) - 1.0;
vec2 cushionDir = vFirePos.y < uShadeArch.y ? vec2( sign( vFirePos.x ), 0.0 ) : normalize( vec2( sign( vFirePos.x ) * revealAcross, vFirePos.y - uShadeArch.y ) );
vec3 cushionTilt = cushionFace * cushionU * abs( cushionU ) * ( cushionDir.x * vCushionX + cushionDir.y * vCushionY );
normal = normalize( normal + cushionTilt );
nonPerturbedNormal = normalize( nonPerturbedNormal + cushionTilt );
`;

/** After the roughness map: the fired glaze keeps the grain, and the band at the front is wet. */
const FRAGMENT_ROUGHNESS = /* glsl */ `
float fireGrain = roughnessFactor / max( roughness, 0.0001 );
roughnessFactor = mix( roughnessFactor, uFireRoughness * fireGrain, fireMix );
roughnessFactor = mix( roughnessFactor, uFireBandRoughness, fireBand );
roughnessFactor = mix( roughnessFactor, 1.0, cutMatte );
`;

/** After the material is set up: the clearcoat follows the front. It never reaches zero. */
const FRAGMENT_CLEARCOAT = /* glsl */ `
#ifdef USE_CLEARCOAT
	material.clearcoat = saturate( mix( clearcoat, uFireClearcoat, fireMix ) );
	float fireCoatRoughness = mix( mix( clearcoatRoughness, uFireClearcoatRoughness, fireMix ), uFireBandRoughness, fireBand );
	material.clearcoatRoughness = min( max( fireCoatRoughness, 0.045 ) + geometryRoughness, 1.0 );
	material.clearcoat *= 1.0 - cutMatte;
#endif
`;

/**
 * After the lights are summed: the part's share of the room and the Sun (`uDoorLight`). A
 * leaf stands inside the reveal and sees little of the room, and a cut or an inlay sees less,
 * so their share of the environment, diffuse and reflected, is cut. Under the dropped bolts the leaf sees less again: on a glossy slate leaf most of the
 * value is what it mirrors, so a shade on the albedo alone left the band under the bolts as
 * bright as the leaf above it (G18). The Sun is not touched: its occlusion is the shadow map
 * or the baked shade.
 */
const FRAGMENT_OCCLUSION = /* glsl */ `
float leafOcclusion = mix( 1.0, uLeafOcclusion, vFirePos.z ) * ( 1.0 - uCut.z * cutMatte ) * ( 1.0 - vFirePos.z * boltShade ) * ( 1.0 - modelShade );
reflectedLight.indirectDiffuse *= leafOcclusion * uDoorLight.x;
reflectedLight.indirectSpecular *= leafOcclusion * uDoorLight.x;
reflectedLight.directDiffuse *= uDoorLight.y;
reflectedLight.directSpecular *= uDoorLight.y;
#ifdef USE_CLEARCOAT
	clearcoatSpecularIndirect *= leafOcclusion * uDoorLight.x;
	clearcoatSpecularDirect *= uDoorLight.y;
#endif
`;

export const VERTEX_ANCHORS = ['#include <common>', '#include <begin_vertex>'] as const;
export const FRAGMENT_ANCHORS = [
  '#include <common>',
  '#include <color_fragment>',
  '#include <roughnessmap_fragment>',
  '#include <normal_fragment_maps>',
  '#include <lights_physical_fragment>',
  '#include <aomap_fragment>',
] as const;

function insertAfter(source: string, anchor: string, addition: string): string {
  const at = source.indexOf(anchor);
  if (at === -1) throw new Error(`Fire patch: the shader has no "${anchor}" line to attach to`);
  if (source.indexOf(anchor, at + anchor.length) !== -1) {
    throw new Error(`Fire patch: the shader has more than one "${anchor}" line`);
  }
  const end = at + anchor.length;
  return `${source.slice(0, end)}\n${addition}${source.slice(end)}`;
}

export function patchVertex(source: string): string {
  return insertAfter(insertAfter(source, VERTEX_ANCHORS[0], VERTEX_PARS), VERTEX_ANCHORS[1], VERTEX_MAIN);
}

export function patchFragment(source: string): string {
  const additions = [FRAGMENT_PARS, FRAGMENT_COLOR, FRAGMENT_ROUGHNESS, FRAGMENT_NORMAL, FRAGMENT_CLEARCOAT, FRAGMENT_OCCLUSION];
  return FRAGMENT_ANCHORS.reduce((patched, anchor, i) => insertAfter(patched, anchor, additions[i] ?? ''), source);
}
