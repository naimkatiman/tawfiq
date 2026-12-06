/**
 * The firing of the glaze (spec section 3.4, round 11): the whole part takes the colour of the
 * glaze change (glaze.ts) at once, added to three's physical shader through `onBeforeCompile`.
 *
 * The patch is on the material from its first frame. Firing, sealing and the baked shade
 * only ever change uniform values, so no program is compiled after startup (G15). Every
 * fired material carries the same patch and the same cache key, so they share one program.
 *
 * The patch replaces `#include` lines of the r187 shader and nothing else. If three renames
 * one of them, `patchFragment` throws at startup, and `materials.test.ts` fails before that.
 */
import { Color, Vector2, Vector3, Vector4 } from 'three';
import { BOLT } from './dims';
import { BAR_CAST_BAND } from './look';
import { FIRE_ATTRIBUTE } from './mesh';

export interface FireUniforms {
  /** 1 while the part carries a verdict's glaze, its colour `uFireColor`; 0 unfired. */
  readonly uFire: { value: number };
  /** How far the fired finish has come, 0 the rest finish and 1 the fired one. */
  readonly uFireGloss: { value: number };
  /** The colour of the glaze change at this moment (glaze.ts `glazeAt`). */
  readonly uFireColor: { value: Color };
  readonly uFireRoughness: { value: number };
  readonly uFireClearcoat: { value: number };
  readonly uFireClearcoatRoughness: { value: number };
  /** Strength of the baked doorway shade: 0 where a shadow map does the work. */
  readonly uShade: { value: number };
  /** +1 when the Sun stands to the right, so the right jamb shades the right leaf. */
  readonly uShadeSide: { value: number };
  /** The doorway arch: half width, spring line, radius, centre offset. */
  readonly uShadeArch: { value: Vector4 };
  /** Width of the jamb shade, depth of the head shade, and the share of each that is full. */
  readonly uShadeSize: { value: Vector4 };
  /**
   * Round 12: the contact shade round the offered token, on the frame and the leaves behind it:
   * strength, its centre in door space (x, y) and its outer radius. Zero but on an ask.
   */
  readonly uTokenShade: { value: Vector4 };
  /** Round 18: the share of the token shade's radius it stays full out to (look.ts `TOKEN_OFFERED_SHADE.core`, `TOKEN_PROUD_SHADE.core`). */
  readonly uTokenCore: { value: number };
  /**
   * Cook round 53 (split test variant A, from round 52): the share of the direct light (the key's diffuse, specular and
   * coat) the token shade takes too, so the glossy seam and leaves under the offered token lose the key's sheen and
   * not their albedo alone. 0 leaves every part as it was.
   */
  readonly uTokenDirect: { value: number };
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
   * the key is lifted, each channel held at 1 so the hue stays. Round 16: z, how much the crown is
   * lifted where the soft key from the upper left falls on it, each channel held at 1; w, how much
   * the side away from the key loses toward the right edge. (0, 0, 0, 0) leaves a part as it is.
   */
  readonly uFiredParts: { value: Vector4 };
  /* Round 14 to 18: `uSheen`, light added on the bars of a sealed repeat. Round 19: the pulse lifts their albedo instead (materials.ts). */
  /**
   * Round 17: how far the grain moves the fired coat's roughness either way (look.ts
   * `FINISH.coatGrain`), so a proceed's satin glaze is never one even sheen. Zero leaves the coat as it is.
   */
  readonly uCoatGrain: { value: number };
  /**
   * Round 22: the rim of the active roundel (materials.ts, look.ts `ROUNDEL_RIM`), read from the roundel's own
   * coordinates in `vFirePos.xy`. x: how much more light the lip round its face takes, from radius y out to
   * radius z, so it reads as a thin lit rim; w: how much its side wall loses, the contact line where it stands out
   * of its socket. (0, 1, 1, 0) leaves a part as it is.
   */
  readonly uRim: { value: Vector4 };
  /**
   * Round 22: how much of what a fired side return mirrors (its specular and clearcoat) it loses, on the frame of
   * a proceed only (look.ts `GLAZE.firedProceed.returnSheen`). Its albedo already falls by `uFiredShade.z`; a glazed
   * return mirrored the room as brightly as the front and read as lit as it (r21 S13). Zero leaves a part as it is.
   */
  readonly uReturnSheen: { value: number };
  /**
   * Round 37: the relief of a leaf and its stars (look.ts `LEAF_RELIEF`). Where a bevel or a chamfer turns toward the
   * soft key on the upper left, as the viewer sees it, it catches the key: x, the neutral light it gains, in value only;
   * y, how much of its light a bevel turned away from the key loses. Flat faces keep theirs. z: how far the top of a
   * leaf's border rail rolls over toward each of its edges (`uLeafRail`), so the rail reads rounded; w: the light its
   * rolled top gains where it turns toward the key, so the outer edge and the edge down into the star field carry a
   * soft band of it, not a hairline. (0, 0, 0, 0) leaves a part as it is.
   */
  readonly uEdgeKey: { value: Vector4 };
  /** Round 37: a leaf's border rail in door space: the gap round the leaf, the rail's width, and the depth its top starts at. */
  readonly uLeafRail: { value: Vector3 };
  /**
   * Round 37: the lower field of a leaf a step lighter (look.ts `LEAF_RELIEF.lower`): x, how much more light it
   * takes, in value only, full below door height y and none above z. (0, 0, 1) leaves a part as it is.
   */
  readonly uLowerLift: { value: Vector3 };
  /**
   * Cook round 58 (stop): each bar's cast (look.ts `STOP_CAST_SHADE`). x, y: the left and the right
   * bar's drop in radians (the left trails); z, w: how far each cast has come in, 0 to 1. Zero but on the frame,
   * the leaves and the stars, so the bars never shade themselves.
   */
  readonly uBoltCast: { value: Vector4 };
  /** Cook round 58: how far the cast lies right (x) and down (y) of the bar on the frame, and (z, w) on the leaves. */
  readonly uBoltCastShift: { value: Vector4 };
  /** Cook round 58: the softness of the cast's edge on the frame (x) and the leaves (y), and its strength on each (z, w). */
  readonly uBoltCastSoft: { value: Vector4 };
  /** Cook round 58: a bar in door space: its hinge's distance from the centre line, the hinge height, its length, half its width. */
  readonly uBoltBar: { value: Vector4 };
  /**
   * Cook round 58: a dropped bar's own relief, on the bars only: x, how much its bevel turned up toward the key gains;
   * y, how much the one turned down loses; z, w: the view slope over which each comes in. (0, 0, 1, 1) leaves a part as it is.
   */
  readonly uBoltForm: { value: Vector4 };
  /**
   * Cook round 64 (look.ts `BAR_CAST_BAND`): x, the half height of each bar's band on the leaves; y, the share of it a
   * light inlay takes; z, w: the strongest albedo channel over which a part becomes a light inlay. The same on every
   * fired part.
   */
  readonly uBoltLeafBand: { value: Vector4 };
}

export function createFireUniforms(): FireUniforms {
  return {
    uFire: { value: 0 },
    uFireGloss: { value: 0 },
    uFireColor: { value: new Color(1, 1, 1) },
    uFireRoughness: { value: 0.5 },
    uFireClearcoat: { value: 0.5 },
    uFireClearcoatRoughness: { value: 0.5 },
    uShade: { value: 0 },
    uShadeSide: { value: 1 },
    uShadeArch: { value: new Vector4(1, 1, 1, 0) },
    uShadeSize: { value: new Vector4(0.1, 0.1, 0.6, 0) },
    uTokenShade: { value: new Vector4(0, 0, 0, 0.4) },
    uTokenCore: { value: 0.45 },
    uTokenDirect: { value: 0 },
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
    uCoatGrain: { value: 0 },
    uRim: { value: new Vector4(0, 1, 1, 0) },
    uReturnSheen: { value: 0 },
    uEdgeKey: { value: new Vector4(0, 0, 0, 0) },
    uLeafRail: { value: new Vector3(0, 1, 1) },
    uLowerLift: { value: new Vector3(0, 0, 1) },
    uBoltCast: { value: new Vector4(0, 0, 0, 0) },
    uBoltCastShift: { value: new Vector4(0, 0, 0, 0) },
    uBoltCastSoft: { value: new Vector4(0.01, 0.01, 0, 0) },
    uBoltBar: { value: new Vector4(1, 1, 1, 0.1) },
    uBoltForm: { value: new Vector4(0, 0, 1, 1) },
    uBoltLeafBand: { value: new Vector4(BAR_CAST_BAND.half, BAR_CAST_BAND.inlay, BAR_CAST_BAND.light.from, BAR_CAST_BAND.light.to) },
  };
}

/** One key for every fired material: with equal keys and equal settings three reuses one program. */
export const FIRE_PROGRAM_KEY = 'tawfiq-fire-20';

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

/*
 * Cook round 60 (stop): where `p` lies against one bar's cast, as (run along the bar from its hinge,
 * distance across its middle line). The cast's `shift` (right and down, look.ts `STOP_CAST_SHADE`) is what it is
 * under a bar seated level at 90 degrees, and it turns with the bar as it swings, so at every drop the cast keeps
 * the place under its bar it has at rest. Round 59 moved the turned outline by the same right and down at every
 * angle: mid-swing that put the cast up to 0.35 under a steep or dipped bar, against 0.30 at rest, and slid it along
 * the bar past its end, a dark band wider than the settled one (r74 strip-food-stop frame 9, c2: "reads as a hole").
 * At 90 degrees the two agree to float rounding, so the settled pose is the same picture.
 */
const CAST_AT_PARS = /* glsl */ `
vec2 boltCastAt( vec2 p, float side, float angle, vec2 shift ) {
	vec2 along = vec2( -side * sin( angle ), cos( angle ) );
	vec2 q = p - vec2( side * uBoltBar.x, uBoltBar.y );
	return vec2( dot( q, along ) + side * shift.x, abs( dot( q, vec2( along.y, -along.x ) ) + side * shift.y ) );
}`;

/*
 * Cook round 59 (stop): one bar's cast on the frame. It falls straight down by `shift.y` and ends where
 * the bar ends: at the outer end its corners are rounded as the bar's (dims `BOLT.cornerRadius`) and it fades over
 * `2 * soft` inside that end, so none of it reaches the jamb beside the bar. Its other edges are `boltCastOf`'s.
 */
const FRAME_CAST_PARS = /* glsl */ `
float boltFrameCastOf( vec2 p, float side, float angle, vec2 shift, float soft ) {
	vec2 bar = boltCastAt( p, side, angle, shift );
	float run = bar.x;
	float across = bar.y;
	float cornerR = ${BOLT.cornerRadius.toFixed(4)};
	float corner = clamp( across - ( uBoltBar.w - cornerR ), 0.0, cornerR );
	float end = cornerR - sqrt( cornerR * cornerR - corner * corner );
	return smoothstep( end, end + 2.0 * soft, run ) * ( 1.0 - smoothstep( uBoltBar.z - soft, uBoltBar.z + soft, run ) ) * ( 1.0 - smoothstep( uBoltBar.w - soft, uBoltBar.w + soft, across ) );
}
`;

/*
 * Cook round 60 (stop): a cast as it comes in, `grow` 0 to 1 (materials.ts `boltCastOf`): the part of
 * the settled cast that the outline moved only `grow` of its shift also covers, so it spreads out from under its bar
 * to its settled reach as the bar comes down, and draws back the same way as the bar lifts. It never lies where the
 * settled cast does not lie, and at `grow` 1 it is the settled cast exactly.
 */
const GROWN_CAST_PARS = /* glsl */ `
float boltCastGrownOf( vec2 p, float side, float angle, vec2 shift, float soft, float grow ) {
	return min( boltCastOf( p, side, angle, shift, soft ), boltCastOf( p, side, angle, shift * grow, soft ) );
}
float boltFrameCastGrownOf( vec2 p, float side, float angle, vec2 shift, float soft, float grow ) {
	return min( boltFrameCastOf( p, side, angle, shift, soft ), boltFrameCastOf( p, side, angle, shift * grow, soft ) );
}`;

/*
 * Cook round 64 (stop): one bar's cast on the leaves as a band `bandHalf` either side of its moved middle line (look.ts
 * `BAR_CAST_BAND.half`), where round 60's `boltCastOf` took the bar's own half width, so seated it covers the whole
 * first row of stars under the bars and ends in the gap below it. It turns with its bar and grows out from under it as
 * `boltCastGrownOf` did, and never lies where the settled band does not.
 */
const BAND_PARS = /* glsl */ `
uniform vec4 uBoltLeafBand;
float boltBandOf( vec2 p, float side, float angle, vec2 shift, float soft, float bandHalf ) {
	vec2 bar = boltCastAt( p, side, angle, shift );
	return smoothstep( -soft, soft, bar.x ) * ( 1.0 - smoothstep( uBoltBar.z - soft, uBoltBar.z + soft, bar.x ) ) * ( 1.0 - smoothstep( bandHalf - soft, bandHalf + soft, bar.y ) );
}
float boltBandGrownOf( vec2 p, float side, float angle, vec2 shift, float soft, float bandHalf, float grow ) {
	return min( boltBandOf( p, side, angle, shift, soft, bandHalf ), boltBandOf( p, side, angle, shift * grow, soft, bandHalf ) );
}`;

/*
 * Cook round 58 (stop): the cast of one bar, `side` -1 the left and 1 the right, dropped `angle` from
 * upright about its hinge: its outline moved right and down by `shift` and softened by `soft` either side of its edge.
 * Seated, the far ends of the two casts meet `shift.x` right of the centre line, the leaf casts at x = 0.18 (look.ts
 * `STOP_CAST_SHADE.leaf.aside`), and sum to whole there, so the joint leaves no light seam.
 * Cook round 64: the leaves take each bar's band (`boltBandOf`) in its place, and nothing calls it or `boltCastGrownOf`.
 */
const CAST_PARS = /* glsl */ `
uniform vec4 uBoltCast;
uniform vec4 uBoltCastShift;
uniform vec4 uBoltCastSoft;
uniform vec4 uBoltBar;
uniform vec4 uBoltForm;
${CAST_AT_PARS}
float boltCastOf( vec2 p, float side, float angle, vec2 shift, float soft ) {
	vec2 bar = boltCastAt( p, side, angle, shift );
	float run = bar.x;
	float across = bar.y;
	return smoothstep( -soft, soft, run ) * ( 1.0 - smoothstep( uBoltBar.z - soft, uBoltBar.z + soft, run ) ) * ( 1.0 - smoothstep( uBoltBar.w - soft, uBoltBar.w + soft, across ) );
}
${FRAME_CAST_PARS}${GROWN_CAST_PARS}${BAND_PARS}`;

/*
 * Cook round 64 (stop): each bar's leaf cast as its band (`boltBandOf`), how far the bands cover this
 * point (`boltCover`, with their growth). A light inlay, told by its albedo (the stars: the slate never is one), takes
 * `uBoltLeafBand.y` of the cast and the slate takes it whole. Under the band a leaf or a star loses the direct light
 * (`boltDirect`, with the offered token's `tokenDirect`) and reads its lower lift no higher than the band's lower edge,
 * seated (`boltLiftY`), so the Sun's own shadow of the bars and the lift's ramp draw no edge across the row of stars
 * there, and no point takes less lift than its own.
 */
const LEAF_CAST_BAND = /* glsl */ `float boltCover = min( 1.0, boltBandGrownOf( vFirePos.xy, -1.0, uBoltCast.x, castShift, castSoft, uBoltLeafBand.x, uBoltCast.z ) * uBoltCast.z + boltBandGrownOf( vFirePos.xy, 1.0, uBoltCast.y, castShift, castSoft, uBoltLeafBand.x, uBoltCast.w ) * uBoltCast.w );
float boltInlay = smoothstep( uBoltLeafBand.z, uBoltLeafBand.w, max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ) );
float boltCast = boltCover * mix( uBoltCastSoft.z, uBoltCastSoft.w, leafMark ) * mix( 1.0, uBoltLeafBand.y, boltInlay );
float boltDirect = 1.0 - leafMark * boltCover;
float boltLiftY = mix( vFirePos.y, min( vFirePos.y, uBoltBar.y - uBoltCastShift.w - uBoltLeafBand.x ), leafMark * boltCover );`;

/*
 * Cook round 58 (stop): each bar's cast, on the leaves through `boltLeafCast` (albedo, room light, the key's catch)
 * and on the frame through `boltFrameCast` (albedo and room light). Then a dropped bar's own relief: lit
 * where its bevel turns up toward the key, each channel held at 1, deeper where it turns down. Zero uniforms leave
 * every part exactly as it was.
 */
const CAST_COLOR = /* glsl */ `
vec2 castShift = mix( uBoltCastShift.xy, uBoltCastShift.zw, leafMark );
float castSoft = mix( uBoltCastSoft.x, uBoltCastSoft.y, leafMark );
${LEAF_CAST_BAND}
float boltLeafCast = max( 0.0, leafMark * boltCast );
float boltFrameCast = ( 1.0 - leafMark ) * uBoltCastSoft.z * min( 1.0, boltFrameCastGrownOf( vFirePos.xy, -1.0, uBoltCast.x, uBoltCastShift.xy, uBoltCastSoft.x, uBoltCast.z ) * uBoltCast.z + boltFrameCastGrownOf( vFirePos.xy, 1.0, uBoltCast.y, uBoltCastShift.xy, uBoltCastSoft.x, uBoltCast.w ) * uBoltCast.w );
float boltUp = normalize( vKeyFacing ).y;
float boltLift = uBoltForm.x * smoothstep( uBoltForm.z, uBoltForm.w, boltUp );
float boltUnder = uBoltForm.y * smoothstep( uBoltForm.z, uBoltForm.w, -boltUp );
diffuseColor.rgb = min( diffuseColor.rgb * ( 1.0 + boltLift ), max( diffuseColor.rgb, vec3( 1.0 ) ) ) * ( 1.0 - boltUnder );`;

/** Cook round 58 (stop): the frame under a bar takes the bar's cast. */
const CAST_FRAME = /* glsl */ `diffuseColor.rgb *= 1.0 - max( 0.0, boltFrameCast );`;

const FRAGMENT_PARS = /* glsl */ `
uniform float uFire;
uniform float uFireGloss;
uniform vec3 uFireColor;
uniform float uFireRoughness;
uniform float uFireClearcoat;
uniform float uFireClearcoatRoughness;
uniform float uShade;
uniform float uShadeSide;
uniform vec4 uShadeArch;
uniform vec4 uShadeSize;
uniform vec4 uTokenShade;
uniform float uTokenCore;
uniform float uTokenDirect;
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
uniform float uCoatGrain;
uniform vec4 uRim;
uniform float uReturnSheen;
uniform vec4 uEdgeKey;
uniform vec3 uLeafRail;
uniform vec3 uLowerLift;
varying vec3 vFirePos;
varying vec4 vModel;
varying vec3 vCushionX;
varying vec3 vCushionY;
varying vec3 vKeyFacing;
${CAST_PARS}`;

/**
 * After the vertex color: a fired part is the colour of the glaze change all over, and on a
 * leaf the baked shade darkens it. `fireMix` is read again further down.
 */
const FRAGMENT_COLOR = /* glsl */ `
#ifdef USE_ROUGHNESSMAP
	float glazeHeight = ( texture2D( roughnessMap, vRoughnessMapUv ).g - uGlazeMottle.y ) / max( 1.0 - uGlazeMottle.y, 0.0001 );
#else
	float glazeHeight = 0.5;
#endif
// The shade mark: 1 on a leaf, 0 on the frame. Round 13: the threshold is slate, drawn in the plinth's material.
float leafMark = vFirePos.z;
float fireMix = uFire;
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
float firedReturn = smoothstep( 0.25, 0.85, abs( normalize( vKeyFacing ).x ) );
firedShade *= 1.0 - uFiredShade.z * firedReturn;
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
// Round 16: the soft key from the upper left falls on the crown of a fired frame: its upper-left
// shoulder is lifted, the same hue lighter, each channel held at 1, and the lift falls away round
// the arch, so the crown reads as lit from one side and not as one even moulding.
float crownRise = vFirePos.y - uOuterArch.y;
float crownAngle = atan( max( crownRise, 0.0 ), vFirePos.x + 0.0001 );
float crownKey = smoothstep( 0.1, 0.9, crownRise ) * exp( -pow( ( crownAngle - 2.0 ) / 0.55, 2.0 ) );
fireTint = min( fireTint * ( 1.0 + uFiredParts.z * crownKey ), vec3( 1.0 ) );
// and the side away from it, the right of the crown and the right jamb, falls a shade deeper.
fireTint *= 1.0 - uFiredParts.w * smoothstep( 0.0, 1.0, vFirePos.x / 1.1 );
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
float headShade = 1.0 - smoothstep( uShadeSize.y * uShadeSize.z, uShadeSize.y, shadeArchY - vFirePos.y );${CAST_COLOR}
diffuseColor.rgb *= 1.0 - leafMark * max( uShade * max( jambShade, headShade ), boltLeafCast );
${CAST_FRAME}
// Round 12: the offered token's contact shade, a soft disc a little below it on whatever stands behind.
float tokenShade = uTokenShade.x * ( 1.0 - smoothstep( uTokenShade.w * uTokenCore, uTokenShade.w, length( ( vFirePos.xy - uTokenShade.yz ) * vec2( 1.0, 1.15 ) ) ) );
diffuseColor.rgb *= 1.0 - tokenShade;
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
// Round 37: the top of a leaf's border rail rolls over toward its edges: toward the nearest outer edge of the leaf, the
// arch and hinge side, the meeting edge or the foot, and toward the star field on its inner half. In the left leaf's
// own space, which the mirrored right leaf shares; the normal matrix turns it the right way on screen.
float railOuter = -revealArch - uLeafRail.x;
float railMeet = abs( vFirePos.x ) - uLeafRail.x;
float railFoot = vFirePos.y - uLeafRail.x;
float railNear = min( railOuter, min( railMeet, railFoot ) );
vec2 railOut = vFirePos.y < uShadeArch.y ? vec2( -1.0, 0.0 ) : normalize( vec2( -revealAcross, vFirePos.y - uShadeArch.y ) );
railOut = railNear == railMeet ? vec2( 1.0, 0.0 ) : railNear == railFoot ? vec2( 0.0, -1.0 ) : railOut;
float railU = 2.0 * clamp( railNear / max( uLeafRail.y, 0.0001 ), 0.0, 1.0 ) - 1.0;
float railOn = uEdgeKey.z * step( uLeafRail.z, vModel.x ) * smoothstep( 0.9, 0.98, vModel.z ) * step( railNear, uLeafRail.y );
vec3 leafRoll = railOn * -railU * abs( railU ) * ( railOut.x * vCushionX + railOut.y * vCushionY );
normal = normalize( normal + cushionTilt + leafRoll );
nonPerturbedNormal = normalize( nonPerturbedNormal + cushionTilt + leafRoll );
`;

/** After the roughness map: the fired glaze keeps the grain. */
const FRAGMENT_ROUGHNESS = /* glsl */ `
float fireGrain = roughnessFactor / max( roughness, 0.0001 );
float fireGloss = fireMix * uFireGloss;
roughnessFactor = mix( roughnessFactor, uFireRoughness * fireGrain, fireGloss );
roughnessFactor = mix( roughnessFactor, 1.0, cutMatte );
`;

/** After the material is set up: the clearcoat follows the glaze change. It never reaches zero. */
const FRAGMENT_CLEARCOAT = /* glsl */ `
#ifdef USE_CLEARCOAT
	material.clearcoat = saturate( mix( clearcoat, uFireClearcoat, fireGloss ) );
	float fireCoatRoughness = mix( clearcoatRoughness, uFireClearcoatRoughness, fireGloss );
	// Round 17: the grain moves the fired coat's roughness either way, so the satin is never one even sheen.
	fireCoatRoughness += uCoatGrain * fireGloss * ( 2.0 * glazeHeight - 1.0 );
	material.clearcoatRoughness = min( max( fireCoatRoughness, 0.045 ) + geometryRoughness, 1.0 );
	material.clearcoat *= 1.0 - cutMatte;
#endif
`;

/**
 * After the lights are summed: the part's share of the room and the Sun (`uDoorLight`). A
 * leaf stands inside the reveal and sees little of the room, and a cut or an inlay sees less,
 * so their share of the environment, diffuse and reflected, is cut. Under the dropped bolts the leaf sees less again: on a glossy slate leaf most of the
 * value is what it mirrors, so a shade on the albedo alone left the band under the bolts as
 * bright as the leaf above it (G18). Cook round 58: the frame under a bar's cast loses the same share of the room
 * (`1 - boltFrameCast`) as of its albedo. Outside the offered token's shade (`uTokenDirect`, cook round 53) and the
 * bars' band (below) the Sun is not touched: its occlusion is the shadow map or the baked shade.
 * Cook round 64 (stop): under the bars' band a leaf also loses the direct light (`boltDirect`, taken with the offered
 * token's in `tokenDirect`) and reads its lower lift at `boltLiftY` (`LEAF_CAST_BAND`).
 */
const FRAGMENT_OCCLUSION = /* glsl */ `
float leafOcclusion = mix( 1.0, uLeafOcclusion, leafMark ) * ( 1.0 - uCut.z * cutMatte ) * ( 1.0 - leafMark * boltLeafCast ) * ( 1.0 - modelShade ) * ( 1.0 - tokenShade ) * ( 1.0 - boltFrameCast );
// Round 22: the active roundel's lit lip, and the contact line of its side wall where it stands out of its socket.
float rimAt = smoothstep( uRim.y, uRim.z, length( vFirePos.xy ) );
float rimFacing = abs( vModel.z );
float rimLight = ( 1.0 + uRim.x * rimAt * smoothstep( 0.15, 0.35, rimFacing ) ) * ( 1.0 - uRim.w * rimAt * ( 1.0 - smoothstep( 0.1, 0.3, rimFacing ) ) );
// Round 37: a bevel of a leaf or a chamfer of a star that turns toward the key catches it, the same in every
// channel; one that turns away falls a step. Read in view space, so the mirrored right leaf is lit from the left too.
vec3 edgeObject = normalize( vec3( vModel.w, vModel.y, vModel.z ) + vec3( 0.0, 0.0, 0.0001 ) );
float edgeBevel = smoothstep( 0.2, 0.45, edgeObject.z ) * ( 1.0 - smoothstep( 0.86, 0.97, edgeObject.z ) );
float edgeToKey = dot( normalize( normalize( vKeyFacing ).xy + vec2( 0.0, 0.0001 ) ), vec2( -0.57, 0.82 ) );
// The rolled top of the rail turns the way its roll does, as far as it rolls.
float rollSlope = sqrt( length( leafRoll.xy ) / max( uEdgeKey.z, 0.0001 ) );
float rollToKey = dot( leafRoll.xy / max( length( leafRoll.xy ), 0.0001 ), vec2( -0.57, 0.82 ) );
float edgeAway = max( edgeBevel * smoothstep( 0.1, 0.8, -edgeToKey ), rollSlope * smoothstep( 0.1, 0.8, -rollToKey ) );
float edgeCatch = ( uEdgeKey.x * edgeBevel * smoothstep( 0.0, 0.75, edgeToKey ) + uEdgeKey.w * rollSlope * smoothstep( 0.0, 0.75, rollToKey ) ) * ( 1.0 - leafMark * boltLeafCast ) * ( 1.0 - tokenShade );
float edgeLight = ( 1.0 - uEdgeKey.y * edgeAway ) * ( 1.0 + uLowerLift.x * ( 1.0 - smoothstep( uLowerLift.y, uLowerLift.z, boltLiftY ) ) );
rimLight *= edgeLight;
reflectedLight.indirectDiffuse *= leafOcclusion * uDoorLight.x * rimLight;
// Round 22: a fired return mirrors less of the room as well, so it reads a step under the lit front.
float returnSheen = 1.0 - uReturnSheen * fireMix * firedReturn;
reflectedLight.indirectSpecular *= leafOcclusion * uDoorLight.x * rimLight * returnSheen;
reflectedLight.indirectSpecular += vec3( edgeCatch ) * uDoorLight.x;
// Cook round 53 (from round 52): under the offered token the key's direct light goes too, by uTokenDirect of the shade.
float tokenDirect = ( 1.0 - uTokenDirect * tokenShade ) * boltDirect;
reflectedLight.directDiffuse *= uDoorLight.y * rimLight * tokenDirect;
reflectedLight.directSpecular *= uDoorLight.y * rimLight * returnSheen * tokenDirect;
#ifdef USE_CLEARCOAT
	clearcoatSpecularIndirect *= leafOcclusion * uDoorLight.x * rimLight * returnSheen;
	clearcoatSpecularDirect *= uDoorLight.y * rimLight * returnSheen * tokenDirect;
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
