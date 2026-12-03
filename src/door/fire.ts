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
  /** The band under the dropped bolts: strength, its top edge, full depth, fade depth. */
  readonly uBoltShade: { value: Vector4 };
  /**
   * Round 12: the contact shade round the offered token, on the frame and the leaves behind it:
   * strength, its centre in door space (x, y) and its outer radius. Zero but on an ask.
   */
  readonly uTokenShade: { value: Vector4 };
  /** Round 18: the share of the token shade's radius it stays full out to (look.ts `TOKEN_SHADE.core`). */
  readonly uTokenCore: { value: number };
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
  /**
   * Round 16: how far either side of the centre line the bars reach over the frame, in door space.
   * Within it the frame takes the bars' contact shade (`uBoltShade`) in a tight band under them.
   */
  readonly uBoltReach: { value: number };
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
   * Round 39: a star on a leaf turned toward edge-on gives up its contrast against the leaf (look.ts `STAR_EDGE_ON`),
   * read from the leaf's normal in view space, so it is one value across a leaf. x: 1 on the stars, 0 elsewhere; y and z: how squarely the leaf faces the viewer (the cosine of its angle to the view) at which
   * the fade begins and at which it is full; w: the leaf's own lift of its lower field (`uLowerLift.x` of the leaves),
   * which the faded star takes. (0, 1, 0, 0) leaves a part as it is.
   */
  readonly uEdgeOn: { value: Vector4 };
  /** Round 39: the leaf's albedo, the tone a faded star takes. */
  readonly uEdgeOnColor: { value: Color };
  /**
   * Round 39: the leaf's finish, which a faded star takes in full: roughness (grain included), clearcoat, clearcoat
   * roughness; w, the share of the way to the leaf's albedo its face goes, so a faded star keeps an even trace of its tone.
   */
  readonly uEdgeOnFinish: { value: Vector4 };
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
    uBoltShade: { value: new Vector4(0, 0, 0.1, 0.2) },
    uTokenShade: { value: new Vector4(0, 0, 0, 0.4) },
    uTokenCore: { value: 0.45 },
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
    uBoltReach: { value: 0 },
    uCoatGrain: { value: 0 },
    uRim: { value: new Vector4(0, 1, 1, 0) },
    uReturnSheen: { value: 0 },
    uEdgeKey: { value: new Vector4(0, 0, 0, 0) },
    uLeafRail: { value: new Vector3(0, 1, 1) },
    uLowerLift: { value: new Vector3(0, 0, 1) },
    uEdgeOn: { value: new Vector4(0, 1, 0, 0) },
    uEdgeOnColor: { value: new Color(0, 0, 0) },
    uEdgeOnFinish: { value: new Vector4(1, 1, 0.1, 1) },
  };
}

/** One key for every fired material: with equal keys and equal settings three reuses one program. */
export const FIRE_PROGRAM_KEY = 'tawfiq-fire-21';

const VERTEX_PARS = /* glsl */ `
attribute vec3 ${FIRE_ATTRIBUTE};
varying vec3 vFirePos;
varying vec4 vModel;
varying vec3 vCushionX;
varying vec3 vCushionY;
varying vec3 vKeyFacing;
varying vec3 vLeafFace;
`;

/** Besides the fire coordinates, the part's own depth and how far its surface faces up, for the modelling. */
const VERTEX_MAIN = /* glsl */ `
vFirePos = ${FIRE_ATTRIBUTE};
vModel = vec4( transformed.z, objectNormal.y, objectNormal.z, objectNormal.x );
vCushionX = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );
vCushionY = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );
vKeyFacing = normalMatrix * objectNormal;
vLeafFace = normalMatrix * vec3( 0.0, 0.0, 1.0 );
`;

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
uniform vec4 uBoltShade;
uniform vec4 uTokenShade;
uniform float uTokenCore;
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
uniform float uBoltReach;
uniform float uCoatGrain;
uniform vec4 uRim;
uniform float uReturnSheen;
uniform vec4 uEdgeKey;
uniform vec3 uLeafRail;
uniform vec3 uLowerLift;
uniform vec4 uEdgeOn;
uniform vec3 uEdgeOnColor;
uniform vec4 uEdgeOnFinish;
varying vec3 vFirePos;
varying vec4 vModel;
varying vec3 vCushionX;
varying vec3 vCushionY;
varying vec3 vKeyFacing;
varying vec3 vLeafFace;
`;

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
// Round 39: a star on a leaf turned toward edge-on takes the leaf's own finish and relief, and its tone up to an even
// trace, as far as the leaf has turned: one value per leaf, read from its normal in view space, so the open leaf reads
// as one quiet panel and its stars never break up into specks. Face-on it is exactly as it was: every step is skipped at zero.
float edgeOn = uEdgeOn.x * ( 1.0 - smoothstep( uEdgeOn.z, uEdgeOn.y, abs( normalize( vLeafFace ).z ) ) );
if ( edgeOn > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, uEdgeOnColor, edgeOn * uEdgeOnFinish.w );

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
if ( edgeOn > 0.0 ) cutMatte *= 1.0 - edgeOn;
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
diffuseColor.rgb *= 1.0 - leafMark * max( uShade * max( jambShade, headShade ), boltShade );
// Round 16: where a bar lies over the frame, a tight contact shade on the frame under it.
float frameBolt = ( 1.0 - leafMark ) * uBoltShade.x * step( 0.0, boltDrop ) * ( 1.0 - smoothstep( 0.015, 0.09, boltDrop ) ) * step( abs( vFirePos.x ), uBoltReach );
diffuseColor.rgb *= 1.0 - frameBolt;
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
// Round 39: a fading star's chamfers and walls turn with the leaf's face, so they shade as the field round them.
if ( edgeOn > 0.0 ) {
	vec3 edgeOnFace = normalize( vLeafFace );
	normal = normalize( mix( normal, edgeOnFace, edgeOn ) );
	nonPerturbedNormal = normalize( mix( nonPerturbedNormal, edgeOnFace, edgeOn ) );
}
`;

/** After the roughness map: the fired glaze keeps the grain. */
const FRAGMENT_ROUGHNESS = /* glsl */ `
float fireGrain = roughnessFactor / max( roughness, 0.0001 );
float fireGloss = fireMix * uFireGloss;
roughnessFactor = mix( roughnessFactor, uFireRoughness * fireGrain, fireGloss );
roughnessFactor = mix( roughnessFactor, 1.0, cutMatte );
if ( edgeOn > 0.0 ) roughnessFactor = mix( roughnessFactor, uEdgeOnFinish.x * fireGrain, edgeOn );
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
	if ( edgeOn > 0.0 ) {
		// The coat's grain normal on a star's wall runs along a stretched tile and mirrors the key as a streak.
		clearcoatNormal = normalize( mix( clearcoatNormal, normalize( vLeafFace ), edgeOn ) );
		material.clearcoat = mix( material.clearcoat, uEdgeOnFinish.y, edgeOn );
		material.clearcoatRoughness = mix( material.clearcoatRoughness, min( max( uEdgeOnFinish.z, 0.045 ) + geometryRoughness, 1.0 ), edgeOn );
	}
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
float leafOcclusion = mix( 1.0, uLeafOcclusion, leafMark ) * ( 1.0 - uCut.z * cutMatte ) * ( 1.0 - leafMark * boltShade ) * ( 1.0 - modelShade ) * ( 1.0 - tokenShade );
// Round 22: the active roundel's lit lip, and the contact line of its side wall where it stands out of its socket.
float rimAt = smoothstep( uRim.y, uRim.z, length( vFirePos.xy ) );
float rimFacing = abs( vModel.z );
float rimLight = ( 1.0 + uRim.x * rimAt * smoothstep( 0.15, 0.35, rimFacing ) ) * ( 1.0 - uRim.w * rimAt * ( 1.0 - smoothstep( 0.1, 0.3, rimFacing ) ) );
// Round 37: a bevel of a leaf or a chamfer of a star that turns toward the key catches it, the same in every
// channel; one that turns away falls a step. Read in view space, so the mirrored right leaf is lit from the left too.
vec3 edgeObject = normalize( vec3( vModel.w, vModel.y, vModel.z ) + vec3( 0.0, 0.0, 0.0001 ) );
float edgeBevel = smoothstep( 0.2, 0.45, edgeObject.z ) * ( 1.0 - smoothstep( 0.86, 0.97, edgeObject.z ) );
if ( edgeOn > 0.0 ) edgeBevel *= 1.0 - edgeOn;
float lowerLift = uLowerLift.x;
if ( edgeOn > 0.0 ) lowerLift = mix( lowerLift, uEdgeOn.w, edgeOn );
float edgeToKey = dot( normalize( normalize( vKeyFacing ).xy + vec2( 0.0, 0.0001 ) ), vec2( -0.57, 0.82 ) );
// The rolled top of the rail turns the way its roll does, as far as it rolls.
float rollSlope = sqrt( length( leafRoll.xy ) / max( uEdgeKey.z, 0.0001 ) );
float rollToKey = dot( leafRoll.xy / max( length( leafRoll.xy ), 0.0001 ), vec2( -0.57, 0.82 ) );
float edgeAway = max( edgeBevel * smoothstep( 0.1, 0.8, -edgeToKey ), rollSlope * smoothstep( 0.1, 0.8, -rollToKey ) );
float edgeCatch = ( uEdgeKey.x * edgeBevel * smoothstep( 0.0, 0.75, edgeToKey ) + uEdgeKey.w * rollSlope * smoothstep( 0.0, 0.75, rollToKey ) ) * ( 1.0 - leafMark * boltShade ) * ( 1.0 - tokenShade );
float edgeLight = ( 1.0 - uEdgeKey.y * edgeAway ) * ( 1.0 + lowerLift * ( 1.0 - smoothstep( uLowerLift.y, uLowerLift.z, vFirePos.y ) ) );
rimLight *= edgeLight;
reflectedLight.indirectDiffuse *= leafOcclusion * uDoorLight.x * rimLight;
// Round 22: a fired return mirrors less of the room as well, so it reads a step under the lit front.
float returnSheen = 1.0 - uReturnSheen * fireMix * firedReturn;
reflectedLight.indirectSpecular *= leafOcclusion * uDoorLight.x * rimLight * returnSheen;
reflectedLight.indirectSpecular += vec3( edgeCatch ) * uDoorLight.x;
reflectedLight.directDiffuse *= uDoorLight.y * rimLight;
reflectedLight.directSpecular *= uDoorLight.y * rimLight * returnSheen;
#ifdef USE_CLEARCOAT
	clearcoatSpecularIndirect *= leafOcclusion * uDoorLight.x * rimLight * returnSheen;
	clearcoatSpecularDirect *= uDoorLight.y * rimLight * returnSheen;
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
