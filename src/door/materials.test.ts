/**
 * Materials and the fire patch against spec sections 3.4 and 4.2, and the part of gate G15 a
 * laptop without a GPU can check: nothing a pose sets may make three build a new program.
 */
import { describe, expect, it } from 'vitest';
import { Color, type Material, ShaderLib } from 'three';
import type { DoorPose } from '../contract';
import { POSES, POSES_IN_MOTION } from '../contract/samples.poses';
import { FRAGMENT_ANCHORS, VERTEX_ANCHORS, patchFragment, patchVertex } from './fire';
import { BLOB, BOLT, LEAF, PLINTH, ROUNDEL, VIEWS } from './dims';
import { chromaOf, finishAt, withChroma } from './glaze';
import { ENV_INTENSITY, FINISH, FIRE_TONE, FLOOR_TONE, GLAZE, LEAF_RELIEF, PULSE, ROUNDEL_LIGHT, ROUNDEL_RIM, SEALED_GLAZE, STAR_EDGE_ON, environmentOf } from './look';
import { applyFinish, createMaterials, firedColorOf, leafOcclusionOf, starEdgeOnOf, type DoorMaterials, type FiredMaterial } from './materials';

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
    // Round 35: whole, from 0.8, so the occlusion line reaches black (textures.ts `CONTACT`).
    expect(BLOB.opacity).toBe(1);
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
    // Between two roundels, where no bezel stands over the floor.
    const between = (ROUNDEL.x.prayer + ROUNDEL.x.qibla) / 2;
    expect(alphaAt(0, 0)).toBe(255);
    // The line: full at the foot of the plinth front, a clear step down a short way out.
    expect(alphaAt(between, front + 0.005)).toBeGreaterThan(220);
    expect(alphaAt(between, front + 0.005) - alphaAt(between, front + 0.09)).toBeGreaterThan(50);
    // The ellipse: still a soft shade past the line, falling toward the quad's edge.
    expect(alphaAt(between, front + 0.09)).toBeGreaterThan(100);
    expect(alphaAt(between, front + 0.4)).toBeLessThan(alphaAt(between, front + 0.09));
    expect(alphaAt(BLOB.width / 2 - 0.01, 0)).toBeLessThan(5);
    expect(alphaAt(0, BLOB.z + BLOB.depth / 2 - 0.01)).toBeLessThan(5);
    expect(alphaAt(0, BLOB.z - BLOB.depth / 2 + 0.01)).toBeLessThan(5);
  });

  // Round 35, lead decision: the ground contact reads at a glance (r21 to r34: "a faint smudge on flat black"). From the
  // standard view a world unit of floor is about 53 px deep in front of the plinth and 115 px across beside it.
  it('lays a black line about 2.5 px wide all round the plinth foot, under the bezels too, and a band of about 10 px past it', () => {
    const { data, width, height } = materials.blobTexture.image as { data: Uint8Array; width: number; height: number };
    const alphaAt = (x: number, z: number): number => {
      const u = x / BLOB.width + 0.5;
      const v = (z - BLOB.z) / BLOB.depth + 0.5;
      return data[(Math.min(height - 1, Math.floor(v * height)) * width + Math.min(width - 1, Math.floor(u * width))) * 4 + 3] ?? -1;
    };
    const [front, side] = [PLINTH.depth / 2, PLINTH.width / 2];
    const between = (ROUNDEL.x.prayer + ROUNDEL.x.qibla) / 2;
    // In front: black for about 1.5 px (0.03), stepped down by 3 px (0.06), the band gone by about 13 px (0.25).
    expect(alphaAt(between, front + 0.02)).toBeGreaterThanOrEqual(250);
    expect(alphaAt(between, front + 0.06)).toBeLessThan(190);
    expect(alphaAt(between, front + 0.06)).toBeGreaterThan(100);
    expect(alphaAt(between, front + 0.15)).toBeGreaterThan(30);
    expect(alphaAt(between, front + 0.25)).toBeLessThan(15);
    // Under each bezel the line stands out past the floor the bezel hides, and only there.
    for (const at of Object.values(ROUNDEL.x)) expect(alphaAt(at, front + 0.08)).toBeGreaterThanOrEqual(250);
    expect(alphaAt(between, front + 0.08)).toBeLessThan(190);
    // Beside the plinth, on the side away from the cast shadow: black for about 1.5 px, the band gone by about 13 px.
    expect(alphaAt(-(side + 0.012), 0)).toBeGreaterThanOrEqual(250);
    expect(alphaAt(-(side + 0.03), 0)).toBeLessThan(200);
    expect(alphaAt(-(side + 0.03), 0) - alphaAt(-(side + 0.115), 0)).toBeGreaterThan(80);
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

describe('the relief of the leaves and their stars (round 37)', () => {
  const { fragmentShader } = ShaderLib.physical;

  it('rolls the top of the border rail and lights the bevels that turn toward the key, in value only, after the lights are summed', () => {
    const fragment = patchFragment(fragmentShader);
    expect(fragment).toContain('uniform vec4 uEdgeKey;');
    expect(fragment).toContain('uniform vec3 uLowerLift;');
    // The rail's roll goes into the normal and the clearcoat's normal both, before the lights are summed.
    expect(fragment.indexOf('vec3 leafRoll')).toBeLessThan(fragment.indexOf('#include <lights_physical_fragment>'));
    // The catch is one neutral light in every channel: no hue enters it.
    expect(fragment).toContain('reflectedLight.indirectSpecular += vec3( edgeCatch ) * uDoorLight.x;');
  });

  it('sets the relief on the leaves and the stars alone; every other fired part is left as it is', () => {
    const materials = createMaterials();
    for (const pose of everyPose) {
      applyFinish(materials, pose, mid);
      for (const part of [materials.door, materials.token, materials.bolts, materials.steps, materials.pin, ...Object.values(materials.roundels)]) {
        expect(part.uniforms.uEdgeKey.value.toArray()).toEqual([0, 0, 0, 0]);
        expect(part.uniforms.uLowerLift.value.x).toBe(0);
      }
    }
    expect(materials.leaves.uniforms.uLeafRail.value.toArray()).toEqual([LEAF.inset, LEAF.border.width, LEAF.border.proud * 0.6]);
    applyFinish(materials, POSES.rest, mid);
    expect(materials.leaves.uniforms.uEdgeKey.value.toArray()).toEqual([LEAF_RELIEF.leaf.catch, LEAF_RELIEF.leaf.away, LEAF_RELIEF.leaf.roll, LEAF_RELIEF.leaf.rollCatch]);
    expect(materials.stars.uniforms.uEdgeKey.value.x).toBe(LEAF_RELIEF.star.catch);
    // Only the leaves' rail rolls.
    expect(materials.stars.uniforms.uEdgeKey.value.z).toBe(0);
  });

  it('lifts the lower field a step below the bars and none under them, more once the door fires, and a sealed door less', () => {
    const materials = createMaterials();
    const { lower } = LEAF_RELIEF;
    // The lift is gone before the band under the bolts, so G18's band keeps its shade.
    expect(lower.none).toBeLessThanOrEqual(LEAF.lockRail.from + LEAF.lockRail.stepInset);
    expect(lower.full).toBeLessThan(lower.none);
    applyFinish(materials, POSES.rest, mid);
    const restLeaf = materials.leaves.uniforms.uLowerLift.value.x;
    const restStar = materials.stars.uniforms.uLowerLift.value.x;
    expect([restLeaf, restStar]).toEqual([lower.leaf, lower.star]);
    applyFinish(materials, POSES_IN_MOTION.stopFiring, mid);
    expect(materials.stars.uniforms.uLowerLift.value.x).toBeGreaterThan(restStar);
    expect(materials.stars.uniforms.uLowerLift.value.x).toBeLessThan(lower.star + lower.firedStar);
    applyFinish(materials, POSES.stop, mid);
    const stopLeaf = materials.leaves.uniforms.uLowerLift.value.x;
    expect(stopLeaf).toBeCloseTo(lower.leaf + lower.firedLeaf, 12);
    expect(materials.stars.uniforms.uLowerLift.value.x).toBeCloseTo(lower.star + lower.firedStar, 12);
    // An ask fires the token alone: the field stays at rest.
    applyFinish(materials, POSES.ask, mid);
    expect(materials.leaves.uniforms.uLowerLift.value.x).toBe(restLeaf);
    applyFinish(materials, POSES.sealed, mid);
    expect(materials.leaves.uniforms.uLowerLift.value.x).toBeCloseTo(stopLeaf * LEAF_RELIEF.sealed, 12);
    expect(materials.leaves.uniforms.uEdgeKey.value.x).toBeCloseTo(LEAF_RELIEF.leaf.catch * LEAF_RELIEF.sealed, 12);
  });
});

describe('the stars on a leaf turned toward edge-on (round 39)', () => {
  const { fragmentShader } = ShaderLib.physical;
  /** How squarely a leaf at `leafDeg` faces the standard camera: its normal's z in view space. */
  const standardFacing = (leafDeg: number): number => {
    const [px, py, pz] = VIEWS.standard.position;
    const [lx, ly, lz] = VIEWS.standard.lookAt;
    const forward = [lx - px, ly - py, lz - pz];
    const length = Math.hypot(forward[0] ?? 0, forward[1] ?? 0, forward[2] ?? 0);
    // The leaf turns about its upright hinge, so its normal is (sin, 0, cos); the camera stands on the centre line.
    return Math.cos((leafDeg * Math.PI) / 180) * (-(forward[2] ?? 0) / length);
  };

  it("fades a star by the leaf's angle to the view: none face-on, shut or held, whole within 25 degrees of edge-on", () => {
    expect(STAR_EDGE_ON.toDeg).toBe(65);
    expect(starEdgeOnOf(1)).toBe(0);
    expect(starEdgeOnOf(standardFacing(0))).toBe(0);
    expect(starEdgeOnOf(standardFacing(24))).toBe(0);
    expect(starEdgeOnOf(Math.cos((STAR_EDGE_ON.fromDeg * Math.PI) / 180))).toBe(0);
    expect(starEdgeOnOf(Math.cos((STAR_EDGE_ON.toDeg * Math.PI) / 180))).toBeCloseTo(1, 12);
    // A proceed's and an estimate's leaves, open at 72, are faded whole.
    expect(starEdgeOnOf(standardFacing(72))).toBe(1);
    // Smooth and one way between, and blind to which side the leaf faces.
    let last = 0;
    for (let deg = 0; deg <= 90; deg += 1) {
      const fade = starEdgeOnOf(Math.cos((deg * Math.PI) / 180));
      expect(fade).toBeGreaterThanOrEqual(last);
      last = fade;
    }
    expect(starEdgeOnOf(-0.5)).toBe(starEdgeOnOf(0.5));
  });

  it('reads the leaf normal in view space and leaves every step untouched while the fade is zero', () => {
    const vertex = patchVertex(ShaderLib.physical.vertexShader);
    expect(vertex).toContain('vLeafFace = normalMatrix * vec3( 0.0, 0.0, 1.0 );');
    const fragment = patchFragment(fragmentShader);
    for (const uniform of ['uniform vec4 uEdgeOn;', 'uniform vec3 uEdgeOnColor;', 'uniform vec4 uEdgeOnFinish;']) expect(fragment).toContain(uniform);
    // Every line that changes the shading for the fade is behind the guard, so a shut door renders as it did.
    const steps = fragment.split('\n').filter((line) => /\bedgeOn/.test(line) && /=/.test(line) && !line.includes('float edgeOn ='));
    for (const line of steps) {
      const guarded = line.includes('if ( edgeOn > 0.0 )') || /^\s+(vec3 edgeOnFace|normal|nonPerturbedNormal|clearcoatNormal|material\.clearcoat)/.test(line);
      expect(guarded, line).toBe(true);
    }
    // The coat's normal follows the leaf face too, before the lights are summed.
    expect(fragment.indexOf('clearcoatNormal = normalize( mix( clearcoatNormal')).toBeLessThan(fragment.indexOf('#include <lights_fragment_begin>'));
  });

  it("turns the fade on for the stars alone and gives them the leaf's albedo, finish and lift, in every pose", () => {
    const materials = createMaterials();
    for (const pose of everyPose) {
      applyFinish(materials, pose, mid);
      for (const part of [materials.door, materials.leaves, materials.token, materials.bolts, materials.steps, materials.pin, ...Object.values(materials.roundels)]) {
        expect(part.uniforms.uEdgeOn.value.x).toBe(0);
      }
      const { uEdgeOn, uEdgeOnColor, uEdgeOnFinish } = materials.stars.uniforms;
      expect(uEdgeOn.value.x).toBe(1);
      expect(uEdgeOn.value.y).toBeGreaterThan(uEdgeOn.value.z);
      expect(uEdgeOn.value.w).toBe(materials.leaves.uniforms.uLowerLift.value.x);
      expect(hex(uEdgeOnColor.value)).toBe(hex(materials.leaves.material.color));
      const finish = pose.sealed ? FINISH.sealed : FINISH.leafRest;
      expect(uEdgeOnFinish.value.x).toBeCloseTo(finish.roughness + FINISH.grainRoughness, 12);
      expect(uEdgeOnFinish.value.y).toBeCloseTo(Math.max(finish.clearcoat, 0.0001), 1);
      expect(uEdgeOnFinish.value.z).toBe(finish.clearcoatRoughness);
      expect(uEdgeOnFinish.value.w).toBe(STAR_EDGE_ON.tone);
    }
    // The leaf's material keeps the finish the fade copies: its own roughness is the same number.
    applyFinish(materials, POSES.rest, mid);
    expect(materials.leaves.material.roughness).toBeCloseTo(materials.stars.uniforms.uEdgeOnFinish.value.x, 12);
  });
});
