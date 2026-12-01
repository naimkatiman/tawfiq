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
import { Color, Vector2, Vector4 } from 'three';
import { FIRE_ATTRIBUTE } from './mesh';

/** How the distance behind the front is measured. */
export const FIRE_MODE = {
  /** Up from a base line: the door on a proceed, from the threshold to the apex. */
  rise: 0,
  /** Outward from a point: the door and bolts on a stop, the token on an ask. */
  radial: 1,
} as const;

export interface FireUniforms {
  /** The front, from 0 unfired to 1 across the whole part. */
  readonly uFire: { value: number };
  readonly uFireMode: { value: number };
  readonly uFireOrigin: { value: Vector2 };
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
}

export function createFireUniforms(): FireUniforms {
  return {
    uFire: { value: 0 },
    uFireMode: { value: FIRE_MODE.rise },
    uFireOrigin: { value: new Vector2(0, 0) },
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
  };
}

/** One key for every fired material: with equal keys and equal settings three reuses one program. */
export const FIRE_PROGRAM_KEY = 'tawfiq-fire-1';

const VERTEX_PARS = /* glsl */ `
attribute vec3 ${FIRE_ATTRIBUTE};
varying vec3 vFirePos;
`;

const VERTEX_MAIN = /* glsl */ `
vFirePos = ${FIRE_ATTRIBUTE};
`;

const FRAGMENT_PARS = /* glsl */ `
uniform float uFire;
uniform float uFireMode;
uniform vec2 uFireOrigin;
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
varying vec3 vFirePos;
`;

/**
 * After the vertex color: where the front has passed the albedo is the verdict hue, and on a
 * leaf the baked shade darkens it. `fireMix` and `fireBand` are read again further down.
 */
const FRAGMENT_COLOR = /* glsl */ `
// Distance of this pixel from where the front starts. Never negative, so nothing is fired at uFire 0.
float fireDistance = max( mix( vFirePos.y - uFireOrigin.y, distance( vFirePos.xy, uFireOrigin ), uFireMode ), 0.0 );
float fireFront = uFire * ( uFireSpan + uFireEdge );
float fireMix = 1.0 - smoothstep( fireFront - uFireEdge, fireFront, fireDistance );
float fireBand = 1.0 - smoothstep( 0.0, uFireBand * 0.5, abs( fireDistance - ( fireFront - uFireEdge * 0.5 ) ) );
#ifdef USE_COLOR
	vec3 fireTint = uFireColor * vColor.rgb;
#else
	vec3 fireTint = uFireColor;
#endif
diffuseColor.rgb = mix( diffuseColor.rgb, fireTint, fireMix );

// The doorway arch above this pixel, for the shade its head throws on a leaf.
float shadeAcross = abs( vFirePos.x ) + uShadeArch.w;
float shadeArchY = uShadeArch.y + sqrt( max( uShadeArch.z * uShadeArch.z - shadeAcross * shadeAcross, 0.0 ) );
float jambShade = 1.0 - smoothstep( uShadeSize.x * uShadeSize.z, uShadeSize.x, uShadeArch.x - vFirePos.x * uShadeSide );
float headShade = 1.0 - smoothstep( uShadeSize.y * uShadeSize.z, uShadeSize.y, shadeArchY - vFirePos.y );
float boltDrop = uBoltShade.y - vFirePos.y;
float boltShade = uBoltShade.x * step( 0.0, boltDrop ) * ( 1.0 - smoothstep( uBoltShade.z, uBoltShade.w, boltDrop ) );
diffuseColor.rgb *= 1.0 - vFirePos.z * max( uShade * max( jambShade, headShade ), boltShade );
`;

/** After the roughness map: the fired glaze keeps the grain, and the band at the front is wet. */
const FRAGMENT_ROUGHNESS = /* glsl */ `
float fireGrain = roughnessFactor / max( roughness, 0.0001 );
roughnessFactor = mix( roughnessFactor, uFireRoughness * fireGrain, fireMix );
roughnessFactor = mix( roughnessFactor, uFireBandRoughness, fireBand );
`;

/** After the material is set up: the clearcoat follows the front. It never reaches zero. */
const FRAGMENT_CLEARCOAT = /* glsl */ `
#ifdef USE_CLEARCOAT
	material.clearcoat = saturate( mix( clearcoat, uFireClearcoat, fireMix ) );
	float fireCoatRoughness = mix( mix( clearcoatRoughness, uFireClearcoatRoughness, fireMix ), uFireBandRoughness, fireBand );
	material.clearcoatRoughness = min( max( fireCoatRoughness, 0.045 ) + geometryRoughness, 1.0 );
#endif
`;

export const VERTEX_ANCHORS = ['#include <common>', '#include <begin_vertex>'] as const;
export const FRAGMENT_ANCHORS = [
  '#include <common>',
  '#include <color_fragment>',
  '#include <roughnessmap_fragment>',
  '#include <lights_physical_fragment>',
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
  const additions = [FRAGMENT_PARS, FRAGMENT_COLOR, FRAGMENT_ROUGHNESS, FRAGMENT_CLEARCOAT];
  return FRAGMENT_ANCHORS.reduce((patched, anchor, i) => insertAfter(patched, anchor, additions[i] ?? ''), source);
}
