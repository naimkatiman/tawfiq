/**
 * Materials and the fire patch against spec sections 3.4 and 4.2, and the part of gate G15 a
 * laptop without a GPU can check: nothing a pose sets may make three build a new program.
 */
import { describe, expect, it } from 'vitest';
import { Color, type Material, ShaderLib } from 'three';
import type { DoorPose } from '../contract';
import { POSES, POSES_IN_MOTION } from '../contract/samples.poses';
import { FRAGMENT_ANCHORS, VERTEX_ANCHORS, patchFragment, patchVertex } from './fire';
import { BLOB, BOLT, PLINTH, ROUNDEL, TOKEN } from './dims';
import { chromaOf, finishAt, withChroma } from './glaze';
import { ENV_INTENSITY, FIRED_FINISH, FIRE_TONE, FLOOR_TONE, GLAZE, PULSE, ROUNDEL_LIGHT, ROUNDEL_RIM, SEALED_GLAZE, environmentOf } from './look';
import { applyFinish, createMaterials, firedColorOf, leafOcclusionOf, type DoorMaterials, type FiredMaterial } from './materials';

/** Oklab lightness of a linear colour (round 7, the sealed tint). */
function oklabL(c: Color): number {
  const l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b);
  const m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b);
  const s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
}

const firedOf = (materials: DoorMaterials): readonly FiredMaterial[] => [
  materials.door,
  materials.leaves,
  materials.stars,
  materials.token,
  materials.bolts,
  materials.steps,
  ...Object.values(materials.roundels),
];
const allOf = (materials: DoorMaterials): readonly Material[] => [
  ...firedOf(materials).map((fired) => fired.material),
  materials.plinth,
  materials.steel,
  materials.ground,
  materials.backdrop,
  materials.beyond,
  materials.spill,
  materials.blob,
];
const everyPose: readonly DoorPose[] = [...Object.values(POSES), ...Object.values(POSES_IN_MOTION)];
const mid = { tier: 'mid', pressed: null } as const;
const hex = (color: Color): string => color.getHexString();
/** A hue at a share of its value, in linear albedo, the way a fired part carries it. */
const toned = (hue: number, tone: number): string => hex(new Color(hue).multiplyScalar(tone));

describe('the fire patch on the r187 physical shader', () => {
  const { vertexShader, fragmentShader } = ShaderLib.physical;

  it('finds every line it attaches to exactly once', () => {
    for (const anchor of VERTEX_ANCHORS) expect(vertexShader.split(anchor).length - 1).toBe(1);
    for (const anchor of FRAGMENT_ANCHORS) expect(fragmentShader.split(anchor).length - 1).toBe(1);
  });

  it('adds the glaze change and leaves the rest of the shader as it was', () => {
    const vertex = patchVertex(vertexShader);
    const fragment = patchFragment(fragmentShader);
    expect(vertex).toContain('attribute vec3 firePos;');
    expect(vertex).toContain('vFirePos = firePos;');
    for (const name of ['uFire', 'uFireColor', 'uFireGloss', 'uFireRoughness', 'uFireClearcoat', 'uShade', 'uBoltShade', 'uLeafOcclusion', 'uGlazeRamp', 'uGlazeMottle', 'uCut']) {
      expect(fragment).toContain(`uniform`);
      expect(fragment).toContain(name);
    }
    // Every original line is still there, in order: the patch only inserts.
    const kept = (patched: string, original: string): boolean => {
      let from = 0;
      return original.split('\n').every((line) => {
        const at = patched.indexOf(line, from);
        if (at === -1) return false;
        from = at + line.length;
        return true;
      });
    };
    expect(kept(vertex, vertexShader)).toBe(true);
    expect(kept(fragment, fragmentShader)).toBe(true);
  });

  it('writes the glaze change after the vertex color, the roughness after its map and the clearcoat after the material is set up', () => {
    const fragment = patchFragment(fragmentShader);
    const order = [
      '#include <color_fragment>',
      'float fireMix',
      '#include <roughnessmap_fragment>',
      'fireGrain',
      '#include <lights_physical_fragment>',
      'material.clearcoat = saturate',
      '#include <aomap_fragment>',
      'reflectedLight.indirectDiffuse *= leafOcclusion',
    ];
    const places = order.map((text) => fragment.indexOf(text));
    expect(places.every((place) => place >= 0)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
  });

  it('refuses a shader that has lost one of its lines, or has it twice', () => {
    expect(() => patchFragment(fragmentShader.replace('#include <color_fragment>', ''))).toThrow(/color_fragment/);
    expect(() => patchVertex(vertexShader.replace('#include <begin_vertex>', ''))).toThrow(/begin_vertex/);
    expect(() => patchVertex(`${vertexShader}\n#include <common>`)).toThrow(/more than one/);
  });

  it('is applied by the material when three compiles it, with the uniforms the poses drive', () => {
    const { door } = createMaterials();
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader, fragmentShader };
    door.material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.vertexShader).toContain('vFirePos');
    expect(shader.fragmentShader).toContain('fireMix');
    expect(shader.uniforms.uFire).toBe(door.uniforms.uFire);
    expect(shader.uniforms.uFireColor).toBe(door.uniforms.uFireColor);
  });
});

describe('materials at rest (section 4.2)', () => {
  const materials = createMaterials();

  it('makes the frame a porcelain glaze under a full coat, no metal and the glaze grain from the first frame', () => {
    const { material } = materials.door;
    // Round 4: a porcelain glaze held well under Porcelain #F3F5F4, so its highlights sit above the body.
    expect(hex(material.color)).toBe('cfd5d6');
    expect(material.metalness).toBe(0);
    // A real glaze at rest: a full, smooth coat over a satin body whose own reflection is turned down.
    expect(material.clearcoat).toBe(1);
    expect(material.clearcoatRoughness).toBe(0.1);
    expect(material.specularIntensity).toBe(0.3);
    // The grain scales the roughness down from the top of its range: 0.62 plus 0.06.
    expect(material.roughness).toBeCloseTo(0.68, 12);
    expect(material.roughnessMap).toBe(materials.grain.roughness);
    expect(material.clearcoatNormalMap).toBe(materials.grain.normal);
    expect(material.clearcoatNormalScale.x).toBe(0.012);
    expect(material.vertexColors).toBe(true);
  });

  it('keeps the roundels and the steps Bisque, behind their inlays, and the unfired bolts and token in the porcelain glaze', () => {
    for (const fired of [...Object.values(materials.roundels), materials.steps]) expect(hex(fired.material.color)).toBe('d8dddf');
    for (const fired of [materials.bolts, materials.token]) expect(hex(fired.material.color)).toBe('cfd5d6');
  });

  it('makes the door two-tone: slate leaves with light star inlays inside the porcelain frame', () => {
    // Round 3, lead decision: the leaves are the Slate #283239 of the palette, glossy; the stars a light inlay on them.
    expect(hex(materials.leaves.material.color)).toBe('283239');
    expect(hex(materials.stars.material.color)).toBe('b4bbbe');
    const value = (color: Color): number => 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
    expect(value(materials.stars.material.color) / value(materials.leaves.material.color)).toBeGreaterThan(10);
    expect(value(materials.door.material.color)).toBeGreaterThan(value(materials.stars.material.color));
  });

  it('ramps the door, its leaves and its stars from foot to crown and from left to right, and mottles every glaze', () => {
    for (const part of [materials.door, materials.leaves, materials.stars]) {
      const { uGlazeRamp, uGlazeMottle } = part.uniforms;
      expect(uGlazeRamp.value.toArray()).toEqual([GLAZE.ramp.foot, GLAZE.ramp.crown, GLAZE.ramp.height, GLAZE.ramp.across]);
      expect(uGlazeRamp.value.x).toBeLessThan(uGlazeRamp.value.y);
      expect(uGlazeMottle.value.x).toBe(GLAZE.mottle);
    }
    // Everything else is left as it is: no ramp up or across.
    for (const fired of [materials.bolts, materials.token, materials.steps, ...Object.values(materials.roundels)]) {
      expect(fired.uniforms.uGlazeRamp.value.toArray()).toEqual([1, 1, 1, 0]);
    }
  });

  it('gives the token, the bolts, the steps and each roundel an instance of their own on one shared program', () => {
    const fired = firedOf(materials);
    expect(new Set(fired.map((entry) => entry.material)).size).toBe(fired.length);
    expect(new Set(fired.map((entry) => entry.uniforms)).size).toBe(fired.length);
    expect(new Set(fired.map((entry) => entry.material.customProgramCacheKey())).size).toBe(1);
    expect(new Set(fired.map((entry) => entry.material.onBeforeCompile.toString())).size).toBe(1);
  });

  it('uses the plinth, steel and ground values of the table', () => {
    // Round 2: the plinth is smoother than the table's 0.72, so its rounded edges catch the strip.
    expect([hex(materials.plinth.color), materials.plinth.roughness, materials.plinth.metalness]).toEqual(['3a454c', 0.48, 0]);
    // Round 3: a darker, satin steel (the spec's #C9CED3 at 0.32 read as white bars under the key),
    // and a floor a step above the spec's Ground so it reads as a place.
    expect([hex(materials.steel.color), materials.steel.roughness, materials.steel.metalness]).toEqual(['8f989e', 0.42, 1]);
    // Round 21, lead decision: the floor plane matte, with no sheen of the side lights (look.ts `FLOOR_TONE`); the dial ring keeps 0.78.
    expect([hex(materials.ground.color), materials.ground.roughness]).toEqual(['2f3a42', FLOOR_TONE.roughness]);
    expect(materials.dialRing.roughness).toBe(0.78);
    // Round 21: the shade round the opening over a camera image is black and shares the spill's program parameters.
    expect([hex(materials.feedShade.color), materials.feedShade.toneMapped, materials.feedShade.transparent, materials.feedShade.map]).toEqual(['000000', false, true, materials.spill.map]);
    // The backdrop is Ink exactly: unlit and untoned, so it meets the page with no seam.
    expect([hex(materials.backdrop.color), materials.backdrop.toneMapped]).toEqual(['0b0f12', false]);
  });

  it('keeps the light through the doorway unlit, untoned and dark until a pose turns it on', () => {
    for (const unlit of [materials.beyond, materials.spill]) {
      // Round 5: a step warmer than Porcelain (look.ts `light`), near white so no share of it over Ink comes near beige.
      expect([hex(unlit.color), unlit.toneMapped, unlit.opacity, unlit.transparent]).toEqual(['f7f6f2', false, 0, true]);
    }
    expect(materials.blob.opacity).toBe(BLOB.opacity);
    expect(BLOB.opacity).toBe(0.8);
    expect(materials.blobTexture.colorSpace).toBe('srgb');
  });

  // Round 15, lead decision: a tight occlusion line at the plinth's foot over a soft ellipse (r14 S01: "the door hovers").
  it('holds the contact shadow full at the plinth foot, a tight dark line over a soft ellipse, and nothing at the edge of its quad', () => {
    const { data, width, height } = materials.blobTexture.image as { data: Uint8Array; width: number; height: number };
    // x and z in world units about the plinth's centre; the quad stands BLOB.z in front of it.
    const alphaAt = (x: number, z: number): number => {
      const u = x / BLOB.width + 0.5;
      const v = (z - BLOB.z) / BLOB.depth + 0.5;
      return data[(Math.min(height - 1, Math.floor(v * height)) * width + Math.min(width - 1, Math.floor(u * width))) * 4 + 3] ?? -1;
    };
    const front = PLINTH.depth / 2;
    expect(alphaAt(0, 0)).toBe(255);
    // The line: full at the foot of the plinth front, a clear step down a short way out.
    expect(alphaAt(0, front + 0.005)).toBeGreaterThan(220);
    expect(alphaAt(0, front + 0.005) - alphaAt(0, front + 0.09)).toBeGreaterThan(50);
    // The ellipse: still a soft shade past the line, falling toward the quad's edge.
    expect(alphaAt(0, front + 0.09)).toBeGreaterThan(100);
    expect(alphaAt(0, front + 0.4)).toBeLessThan(alphaAt(0, front + 0.09));
    expect(alphaAt(BLOB.width / 2 - 0.01, 0)).toBeLessThan(5);
    expect(alphaAt(0, BLOB.z + BLOB.depth / 2 - 0.01)).toBeLessThan(5);
    expect(alphaAt(0, BLOB.z - BLOB.depth / 2 + 0.01)).toBeLessThan(5);
  });
});

describe('applyFinish', () => {
  it('never lets a clearcoat touch zero, and never bumps a material version, across every pose and tier (G15)', () => {
    const materials = createMaterials();
    const versions = allOf(materials).map((material) => material.version);
    for (const tier of ['high', 'mid', 'low'] as const) {
      for (const pose of everyPose) {
        for (const pressed of [null, 'food', 'qibla'] as const) {
          applyFinish(materials, pose, { tier, pressed });
          for (const { material, uniforms } of firedOf(materials)) {
            expect(material.clearcoat).toBeGreaterThanOrEqual(0.06);
            expect(material.clearcoat).toBeLessThanOrEqual(1);
            expect(uniforms.uFireClearcoat.value).toBeGreaterThanOrEqual(0.06);
          }
        }
      }
    }
    expect(allOf(materials).map((material) => material.version)).toEqual(versions);
  });

  it('fires the whole door on a proceed, bolts and token too, each part as a whole', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.proceed, mid);
    const { uniforms } = materials.door;
    expect([uniforms.uFire.value, uniforms.uFireGloss.value]).toEqual([1, 1]);
    expect(hex(uniforms.uFireColor.value)).toBe('009e73');
    expect([materials.bolts.uniforms.uFire.value, materials.token.uniforms.uFire.value, materials.stars.uniforms.uFire.value]).toEqual([1, 1, 1]);
    // The slate leaves stay slate.
    expect(materials.leaves.uniforms.uFire.value).toBe(0);
    // Round 18: the stars lower in chroma than the frame (look.ts `FIRE_TONE.starsChroma`). Round 19: and lighter again.
    expect(hex(materials.stars.uniforms.uFireColor.value)).toBe(hex(new Color(...firedColorOf('proceed', FIRE_TONE.stars, FIRE_TONE.starsChroma))));
    // Round 20, lead decision: between round 18 (0.62) and round 19 (1.5), a clear step under the bars on the slate.
    expect(FIRE_TONE.stars).toBeGreaterThan(0.62);
    expect(FIRE_TONE.stars).toBeLessThan(1.5);
    expect(FIRE_TONE.starsChroma).toBeLessThan(1);
    // A step off the door either way, so each part still parts from the face behind it.
    expect(hex(materials.bolts.uniforms.uFireColor.value)).toBe(toned(0x009e73, FIRE_TONE.bolts));
    expect(hex(materials.token.uniforms.uFireColor.value)).toBe(toned(0x009e73, FIRE_TONE.token));
  });

  it('fires the frame, the stars, both bolts and the token on a stop, all at once and part way along the glaze change', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES_IN_MOTION.stopFiring, mid);
    expect(materials.leaves.uniforms.uFire.value).toBe(0);
    for (const part of [materials.door, materials.stars, materials.bolts, materials.token]) {
      // Round 11: no front. The part is one colour of the change all over, and its finish is part way.
      expect(part.uniforms.uFire.value).toBe(1);
      // Round 14: along the stop's own path (look.ts GLAZE_CHANGE.stop); round 16, restored.
      expect(part.uniforms.uFireGloss.value).toBeCloseTo(finishAt(0.5), 9);
    }
    // Half way the frame is a light orange: lighter than the fired glaze and red well ahead of blue.
    const half = materials.door.uniforms.uFireColor.value;
    expect(oklabL(half)).toBeGreaterThan(oklabL(new Color(0xd55e00)));
    expect(half.r > half.g && half.g > half.b).toBe(true);
    applyFinish(materials, POSES.stop, mid);
    expect(hex(materials.door.uniforms.uFireColor.value)).toBe('d55e00');
    // Round 10: the stop's bars a touch deeper than a proceed's, so they part from the frame.
    expect(hex(materials.bolts.uniforms.uFireColor.value)).toBe(toned(0xd55e00, FIRE_TONE.stopBolts));
    expect(FIRE_TONE.stopBolts).toBeLessThan(FIRE_TONE.bolts);
    expect(hex(materials.token.uniforms.uFireColor.value)).toBe(toned(0xd55e00, FIRE_TONE.token));
    // The parts of the frame part by value on a stop.
    expect(materials.door.uniforms.uFiredParts.value.toArray()).toEqual([GLAZE.stopParts.inner, GLAZE.stopParts.bevel, GLAZE.stopParts.key, GLAZE.stopParts.away]);
    // Round 16: the crown lit from the upper left on a stop, and the frame takes the bars' contact shade where they lie over it.
    expect(GLAZE.stopParts.key).toBeGreaterThan(GLAZE.stopParts.away);
    expect(materials.door.uniforms.uBoltReach.value).toBeCloseTo(BOLT.hinge.x + BOLT.cornerRadius, 9);
    expect(materials.door.uniforms.uBoltShade.value.x).toBeGreaterThan(0);
  });

  it('starts the glaze change from the rest albedo of each part, so the first fired frame has the lightness of the last unfired one', () => {
    const materials = createMaterials();
    // Round 13: chroma leads the change (glaze.ts), so the first sliver already carries a little of
    // the verdict's hue; its lightness is the rest glaze's and it is never lighter.
    applyFinish(materials, { ...POSES_IN_MOTION.stopFiring, fire: 0.0002 }, mid);
    for (const part of [materials.door, materials.stars, materials.bolts, materials.token]) {
      const color = part.uniforms.uFireColor.value;
      const rest = part.material.color;
      expect(Math.abs(oklabL(color) - oklabL(rest))).toBeLessThan(0.005);
      expect(oklabL(color)).toBeLessThanOrEqual(oklabL(rest) + 1e-9);
    }
    // The fired fall of value comes in with the change: none of it on the first frame.
    expect(materials.door.uniforms.uFiredShade.value.x).toBeGreaterThan(0.999);
    expect(materials.door.uniforms.uFiredParts.value.x).toBeLessThan(0.001);
  });

  it('keeps the hue angle of every fired part: a tone moves the value and no channel clips', () => {
    for (const hue of [0x009e73, 0xd55e00, 0x0072b2]) {
      for (const tone of Object.values(FIRE_TONE)) {
        const color = new Color(hue).multiplyScalar(tone);
        expect(Math.max(color.r, color.g, color.b)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('fires the token alone on an ask and leaves the door at rest', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.ask, mid);
    const { uniforms } = materials.token;
    expect(uniforms.uFire.value).toBe(1);
    // The offered token faces up into more light than a face turned to the viewer, so it carries
    // the hue at a lower albedo and renders at #0072B2 (round 3, measured on S06).
    expect(hex(uniforms.uFireColor.value)).toBe(toned(0x0072b2, FIRE_TONE.askToken));
    expect(hex(uniforms.uFireColor.value)).toBe(hex(new Color(...firedColorOf('ask', FIRE_TONE.askToken, 1))));
    for (const part of [materials.door, materials.leaves, materials.stars, materials.bolts]) expect(part.uniforms.uFire.value).toBe(0);
  });

  // Round 18, lead decision: the stop and the ask take the satin glaze and its coat grain too (r17 S05, S07: "uniform saturated plastic").
  it('gives a fired stop and a fired ask the satin glaze: roughness 0.54, clearcoat 0.7, clearcoat roughness 0.15, the coat grained', () => {
    for (const pose of [POSES.stop, POSES.ask]) {
      const materials = createMaterials();
      applyFinish(materials, pose, mid);
      const { uniforms } = pose === POSES.stop ? materials.door : materials.token;
      expect(uniforms.uFireRoughness.value).toBeCloseTo(0.54 + 0.06, 12);
      expect([uniforms.uFireClearcoat.value, uniforms.uFireClearcoatRoughness.value]).toEqual([0.7, 0.15]);
      expect(uniforms.uCoatGrain.value).toBe(0.14);
    }
    // The stop's sides fall a step deeper (look.ts `GLAZE.fired`).
    const materials = createMaterials();
    applyFinish(materials, POSES.stop, mid);
    expect(materials.door.uniforms.uFiredShade.value.toArray().map((v) => v.toFixed(2))).toEqual(['0.50', '0.52', '0.62', '0.60']);
  });

  // Round 17, lead decision: a proceed fires to a satin glaze, its coat moved by the grain, its sides and inner order deeper (r16 S13: "toy plastic").
  it('gives a proceed a satin glaze with a grained coat and shaded sides, its lit face untouched', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.proceed, mid);
    const { uniforms } = materials.door;
    expect(uniforms.uFireRoughness.value).toBeCloseTo(0.54 + 0.06, 12);
    expect([uniforms.uFireClearcoat.value, uniforms.uFireClearcoatRoughness.value]).toEqual([0.7, 0.15]);
    expect(uniforms.uCoatGrain.value).toBe(0.14);
    // No lift of the crown or the edge: the lit face keeps #009E73 exactly.
    // Round 22, lead decision: the returns and the inner order a step deeper (r21 S13).
    expect(uniforms.uFiredParts.value.toArray()).toEqual([0.4, 0, 0, 0.16]);
    expect(uniforms.uFiredShade.value.z).toBeCloseTo(0.82, 12);
    expect(hex(uniforms.uFireColor.value)).toBe(hex(new Color(0x009e73)));
    // Back to rest, the grain leaves the coat.
    applyFinish(materials, POSES.rest, mid);
    expect(uniforms.uCoatGrain.value).toBe(0);
  });

  it('sets a sealed door to a matte-satin glaze, its hue at less chroma and turned back onto the stop: roughness 0.72, clearcoat 0.5, clearcoat roughness 0.3 (rounds 12, 14, 15)', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.sealed, mid);
    const { material, uniforms } = materials.door;
    expect(uniforms.uFire.value).toBe(1);
    // At rest a sealed door keeps its set, calmer chroma (look.ts SEALED_GLAZE): the same orange, less of it.
    const full = new Color(0xd55e00);
    const calm = uniforms.uFireColor.value;
    expect(hex(calm)).toBe(hex(new Color(...withChroma([full.r, full.g, full.b], SEALED_GLAZE.chroma, SEALED_GLAZE.turn))));
    // Round 14: turned toward red, never toward the yellow of a brown (r13 S07).
    expect(SEALED_GLAZE.turn).toBeLessThan(0);
    expect(oklabL(calm)).toBeCloseTo(oklabL(full), 2);
    expect(calm.r > calm.g && calm.g > calm.b).toBe(true);
    expect(uniforms.uFireRoughness.value).toBeCloseTo(0.72 + 0.06, 12);
    // Round 15: a coat of 0.5 at 0.3, from 0.3 at 0.44, so the crown keeps a soft key highlight (r14 S07).
    expect([uniforms.uFireClearcoat.value, uniforms.uFireClearcoatRoughness.value]).toEqual([0.5, 0.3]);
    expect(material.roughness).toBeCloseTo(0.72 + 0.06, 12);
    expect(uniforms.uFiredParts.value.toArray()).toEqual([GLAZE.sealedParts.inner, GLAZE.sealedParts.bevel, GLAZE.sealedParts.key, GLAZE.sealedParts.away]);
    // Round 12: the bars carry less of the hue and the inlays stand off the slate by less than on the first stop.
    const first = createMaterials();
    applyFinish(first, POSES.stop, mid);
    const chromaOf = (color: Color): number => Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b);
    const share = (part: 'bolts' | 'stars'): number => chromaOf(materials[part].uniforms.uFireColor.value) / chromaOf(first[part].uniforms.uFireColor.value);
    expect(share('bolts')).toBeLessThan(SEALED_GLAZE.chroma);
    expect(share('stars')).toBeLessThan(SEALED_GLAZE.chroma);
    // And back to the rest finish when a live pose follows.
    applyFinish(materials, POSES.rest, mid);
    expect(material.roughness).toBeCloseTo(0.62 + 0.06, 12);
    expect(material.clearcoat).toBe(1);
    expect(uniforms.uFire.value).toBe(0);
  });

  // Round 17, lead decision: the round 15 in-place pulse over the round 16 sheen. Round 19, lead decision: the peak in the
  // stop hue, brighter in value with its chroma held, never toward pink (r18 strip sealed: "the peak reads coral").
  // Round 25, lead decision: round 22's in-place pulse again over round 23's sheen (r24 strip sealed lost to round 22).
  it('lays the sealed pulse on the bars alone, lighter in value in the stop hue, its chroma held, and takes it off again', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.sealed, mid);
    const rest = materials.bolts.uniforms.uFireColor.value.clone();
    const others = [materials.door, materials.leaves, materials.stars, materials.token].map((part) => part.uniforms.uFireColor.value.getHexString());
    applyFinish(materials, POSES.sealed, { ...mid, pulse: { strength: 1 } });
    const peak = materials.bolts.uniforms.uFireColor.value.clone();
    expect([materials.door, materials.leaves, materials.stars, materials.token].map((part) => part.uniforms.uFireColor.value.getHexString())).toEqual(others);
    expect(oklabL(peak)).toBeGreaterThan(oklabL(rest) + 0.2);
    expect(chromaOf([peak.r, peak.g, peak.b])).toBeGreaterThanOrEqual(chromaOf([rest.r, rest.g, rest.b]) - 1e-6);
    // The stop's own hue at the peak: no turn toward red or pink.
    const hueOf = (c: Color): number => {
      const l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b);
      const m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b);
      const t = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
      return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * t, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * t);
    };
    expect(Math.abs(hueOf(peak) - hueOf(new Color(0xd55e00)))).toBeLessThan(0.02);
    expect(PULSE.lift).toBe(0.25);
    applyFinish(materials, POSES.sealed, mid);
    expect(materials.bolts.uniforms.uFireColor.value.getHexString()).toBe(rest.getHexString());
  });

  it('tints a sealed glaze up from a grey of its own lightness, the hue kept, never paler (round 7)', () => {
    const materials = createMaterials();
    const full = new Color(0xd55e00);
    for (const chroma of [0, 0.25, 0.5, 0.75]) {
      applyFinish(materials, POSES.sealed, { ...mid, chroma });
      const color = materials.door.uniforms.uFireColor.value;
      expect(oklabL(color)).toBeCloseTo(oklabL(full), 2);
      // Red leads, then green, then blue at every step: the same orange, less of it, and never a pale tan.
      if (chroma > 0) expect(color.r > color.g && color.g > color.b).toBe(true);
    }
    applyFinish(materials, POSES.sealed, { ...mid, chroma: 0 });
    const grey = materials.door.uniforms.uFireColor.value;
    expect(Math.abs(grey.r - grey.g)).toBeLessThan(0.01);
    expect(Math.abs(grey.g - grey.b)).toBeLessThan(0.01);
    expect(withChroma([full.r, full.g, full.b], 1).map((v) => v.toFixed(4))).toEqual([full.r, full.g, full.b].map((v) => v.toFixed(4)));
  });

  it('paints the doorway shade on the tiers with no shadow map and leaves it off on High', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.held, { tier: 'high', pressed: null });
    expect(materials.door.uniforms.uShade.value).toBe(0);
    for (const tier of ['mid', 'low'] as const) {
      applyFinish(materials, POSES.held, { tier, pressed: null });
      expect(materials.door.uniforms.uShade.value).toBeGreaterThan(0.25);
    }
    // The doorway arch the shade is measured from: half width 0.7, spring line 1.55.
    expect([materials.door.uniforms.uShadeArch.value.x, materials.door.uniforms.uShadeArch.value.y]).toEqual([0.7, 1.55]);
  });

  it('shades the band under the bolts only when they are down, by at least a quarter, on every tier (G18)', () => {
    const materials = createMaterials();
    for (const tier of ['high', 'mid', 'low'] as const) {
      applyFinish(materials, POSES.stop, { tier, pressed: null });
      expect(materials.door.uniforms.uBoltShade.value.x).toBeGreaterThanOrEqual(0.25);
      // The band starts at the underside of the bolts: 1.155 less half their 0.23 (round 23, from 0.20). The leaves and stars carry it.
      for (const part of [materials.door, materials.leaves, materials.stars]) {
        expect(part.uniforms.uBoltShade.value.x).toBeGreaterThanOrEqual(0.25);
        expect(part.uniforms.uBoltShade.value.y).toBeCloseTo(1.04, 9);
      }
      applyFinish(materials, POSES.held, { tier, pressed: null });
      expect(materials.door.uniforms.uBoltShade.value.x).toBe(0);
    }
    applyFinish(materials, { ...POSES.stop, boltDeg: 45 }, mid);
    expect(materials.door.uniforms.uBoltShade.value.x).toBe(0);
  });

  it('lights the Beyond plane and the spill by the pose', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES_IN_MOTION.estimateArc, mid);
    expect([materials.beyond.opacity, materials.spill.opacity]).toEqual([0.5, 0.5]);
    applyFinish(materials, POSES.rest, mid);
    expect([materials.beyond.opacity, materials.spill.opacity]).toEqual([0, 0]);
  });

  it('gives a pressed roundel its bright glaze, and only that roundel', () => {
    const materials = createMaterials();
    applyFinish(materials, { ...POSES.rest, roundels: { food: -0.03, prayer: 0, qibla: 0 } }, mid);
    const { food, prayer } = materials.roundels;
    expect(hex(food.material.color)).toBe('eef1f1');
    expect(food.material.clearcoat).toBe(1);
    expect(food.material.roughness).toBeCloseTo(0.38 + 0.06, 12);
    expect(hex(prayer.material.color)).toBe('d8dddf');
    expect(prayer.material.clearcoat).toBe(1);
    // Under the thumb it is bright at once, before the state has moved it.
    applyFinish(materials, POSES.rest, { tier: 'mid', pressed: 'prayer' });
    expect(hex(prayer.material.color)).toBe('eef1f1');
    expect(hex(food.material.color)).toBe('d8dddf');
    expect(food.uniforms.uFire.value).toBe(0);
  });
});

describe('the leaves in the reveal and the stage exposure', () => {
  it('cuts the room light on a shut or held leaf and gives it all back once the leaf stands open', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.held, mid);
    expect(materials.door.uniforms.uLeafOcclusion.value).toBeCloseTo(GLAZE.leafOcclusion.shut, 12);
    applyFinish(materials, POSES.proceed, mid);
    expect(materials.door.uniforms.uLeafOcclusion.value).toBeCloseTo(GLAZE.leafOcclusion.open, 12);
    expect(leafOcclusionOf(0)).toBeCloseTo(GLAZE.leafOcclusion.shut, 12);
    expect(leafOcclusionOf(-90)).toBe(GLAZE.leafOcclusion.open);
    const values = [0, 30, 45, 60, 75, 85, 90].map(leafOcclusionOf);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
  });

  it('renders the environment levels of the state table in their order, rest at 1, the stop well under it', () => {
    const { rest, proceed, stop, sealed } = ENV_INTENSITY;
    expect(environmentOf(rest)).toBe(1);
    // Round 3: the stop lit enough for a vivid vermilion, still under two thirds of rest (G17 keeps its stage the darkest).
    expect(environmentOf(stop)).toBeLessThan(0.65);
    expect(environmentOf(sealed)).toBeLessThan(environmentOf(stop));
    expect(environmentOf(proceed)).toBeGreaterThan(1.3);
    expect(environmentOf(0)).toBe(0);
    const rendered = Array.from({ length: 31 }, (_, i) => environmentOf(i * 0.05));
    for (let i = 1; i < rendered.length; i += 1) expect(rendered[i]).toBeGreaterThanOrEqual(rendered[i - 1] ?? 0);
  });
});

// Round 22, lead decision: the active roundel read by relief and a lit rim, the other two left at their light (r21 S02, S09, S14).
describe('the active roundel', () => {
  it('gives the active roundel alone a lit lip and a contact line, and none to the other two or to a held one', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.rest, { ...mid, mode: 'food' });
    const rim = (check: 'food' | 'prayer' | 'qibla'): readonly number[] => materials.roundels[check].uniforms.uRim.value.toArray();
    expect(rim('food')).toEqual([ROUNDEL_RIM.lip, ROUNDEL.radius * ROUNDEL_RIM.from, ROUNDEL.radius, ROUNDEL_RIM.contact]);
    expect([rim('prayer')[0], rim('prayer')[3], rim('qibla')[0], rim('qibla')[3]]).toEqual([0, 0, 0, 0]);
    // The other two keep the light they had (G18: their inlays stay at 3.4:1).
    expect(materials.roundels.prayer.uniforms.uDoorLight.value.y).toBeCloseTo(ROUNDEL_LIGHT.other, 12);
    applyFinish(materials, POSES.rest, { ...mid, mode: 'food', pressed: 'food' });
    expect([rim('food')[0], rim('food')[3]]).toEqual([0, 0]);
    applyFinish(materials, POSES.rest, { ...mid, mode: null });
    expect([rim('food')[0], rim('food')[3]]).toEqual([0, 0]);
  });

  it('turns down the sheen of a proceed frame on its returns only, and nowhere on a stop', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.proceed, mid);
    expect(materials.door.uniforms.uReturnSheen.value).toBeCloseTo(GLAZE.firedProceed.returnSheen, 12);
    expect(materials.leaves.uniforms.uReturnSheen.value).toBe(0);
    applyFinish(materials, POSES.stop, mid);
    expect(materials.door.uniforms.uReturnSheen.value).toBe(0);
  });
});

// Round 29, lead decision: the fired glaze reads as glazed ceramic, not a moulded part (both critics, many rounds:
// "uniform saturated plastic, a toy"). Roughness mottle, a narrow specular edge, quieter returns and soffits, a lit
// bar top and a lap line round the bars; the lit front keeps the verdict's Okabe-Ito colour exactly.
describe('the finish of a fired glaze', () => {
  const finishOf = (part: FiredMaterial): readonly number[] => part.uniforms.uFiredFinish.value.toArray();
  const topOf = (part: FiredMaterial): readonly number[] => part.uniforms.uFiredTop.value.toArray();
  const { roughMottle, coatMottle, edge, sideChroma, soffit, barTop, lap, token } = FIRED_FINISH;

  it('keeps the lit front of a fired stop and proceed at the exact Okabe-Ito colour', () => {
    for (const [pose, hue] of [[POSES.stop, 0xd55e00], [POSES.proceed, 0x009e73]] as const) {
      const materials = createMaterials();
      applyFinish(materials, pose, mid);
      expect(hex(materials.door.uniforms.uFireColor.value)).toBe(hex(new Color(hue)));
      // Mottle, edge and the quieter sides are on; the frame's lift of a face turned up is not, so its front and top keep the hue.
      expect(finishOf(materials.door)).toEqual([roughMottle, coatMottle, edge, sideChroma]);
      expect(topOf(materials.door)[0]).toBe(0);
    }
  });

  it('mottles the roughness by a few percent, not the colour', () => {
    expect(roughMottle).toBeGreaterThan(0);
    expect(roughMottle).toBeLessThanOrEqual(0.1);
    expect(coatMottle).toBeLessThanOrEqual(0.05);
    const fragment = patchFragment(ShaderLib.physical.fragmentShader);
    // The mottle reaches roughness and the coat, and nothing that writes the albedo reads it.
    expect(fragment).toContain('roughnessFactor *= 1.0 + uFiredFinish.x * fireGloss * fireMottle;');
    expect(fragment).toContain('fireCoatRoughness += uFiredFinish.y * fireGloss * fireMottle;');
    expect(fragment.split('\n').filter((line) => line.includes('diffuseColor') && line.includes('fireMottle'))).toEqual([]);
  });

  it("lifts the bars' top face a step and quiets the sides and soffits of the frame and the bars, on a sealed door too", () => {
    for (const pose of [POSES.stop, POSES.proceed, POSES.sealed]) {
      const materials = createMaterials();
      applyFinish(materials, pose, mid);
      expect(topOf(materials.bolts)).toEqual([barTop, soffit, 0, 1]);
      expect(topOf(materials.door)).toEqual([0, soffit, 0, 1]);
      expect(finishOf(materials.bolts)[3]).toBe(sideChroma);
      // The stars and the slate leaves keep their glaze as it was.
      expect(finishOf(materials.stars)).toEqual([0, 0, 0, 0]);
      expect(finishOf(materials.leaves)).toEqual([0, 0, 0, 0]);
    }
    expect(barTop).toBeGreaterThan(0);
    expect(sideChroma).toBeGreaterThan(0);
    expect(sideChroma).toBeLessThan(0.5);
  });

  it('lays the lap line round each bar at its own angle, on the frame and the leaves of a fired stop or proceed only', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.stop, { ...mid, trailBoltDeg: 80 });
    for (const part of [materials.door, materials.leaves, materials.stars]) {
      const [strength, width, left, right] = part.uniforms.uLap.value.toArray();
      expect([strength, width]).toEqual([lap.strength, lap.width]);
      expect(left).toBeCloseTo((80 * Math.PI) / 180, 12);
      expect(right).toBeCloseTo((POSES.stop.boltDeg * Math.PI) / 180, 12);
    }
    expect(materials.door.uniforms.uLapBar.value.toArray()).toEqual([-BOLT.hinge.x, BOLT.hinge.y, BOLT.length, BOLT.width / 2]);
    expect(materials.bolts.uniforms.uLap.value.x).toBe(0);
    for (const pose of [POSES.rest, POSES.ask, POSES.held]) {
      applyFinish(materials, pose, mid);
      expect(materials.door.uniforms.uLap.value.x).toBe(0);
    }
  });

  it('gives the ask token a narrow rim and a darker lower half, and nothing else on an ask', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.ask, mid);
    expect(finishOf(materials.token)).toEqual([roughMottle, coatMottle, token.edge, 0]);
    expect(topOf(materials.token)).toEqual([0, 0, token.lower, TOKEN.radius]);
    // No new hue: the token keeps its blue albedo.
    expect(hex(materials.token.uniforms.uFireColor.value)).toBe(toned(0x0072b2, FIRE_TONE.askToken));
    for (const part of [materials.door, materials.bolts]) expect(finishOf(part)).toEqual([0, 0, 0, 0]);
    // On a stop the token keeps its round 28 glaze.
    applyFinish(materials, POSES.stop, mid);
    expect(finishOf(materials.token)).toEqual([0, 0, 0, 0]);
    expect(topOf(materials.token)[2]).toBe(0);
  });

  it('leaves every unfired part unfired: at rest no finish of a fired glaze is on', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.stop, mid);
    applyFinish(materials, POSES.rest, mid);
    for (const part of firedOf(materials)) {
      expect(finishOf(part)).toEqual([0, 0, 0, 0]);
      expect(topOf(part).slice(0, 3)).toEqual([0, 0, 0]);
      expect(part.uniforms.uLap.value.x).toBe(0);
    }
  });

  it('brings the finish in with the glaze change, none of it before the fire starts', () => {
    const materials = createMaterials();
    applyFinish(materials, { ...POSES.stop, fire: 0 }, mid);
    expect(finishOf(materials.door)).toEqual([0, 0, 0, 0]);
    applyFinish(materials, { ...POSES.stop, fire: 0.5 }, mid);
    const half = finishOf(materials.door)[2] ?? 0;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(edge);
  });
});
