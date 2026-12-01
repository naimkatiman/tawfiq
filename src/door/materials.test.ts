/**
 * Materials and the fire patch against spec sections 3.4 and 4.2, and the part of gate G15 a
 * laptop without a GPU can check: nothing a pose sets may make three build a new program.
 */
import { describe, expect, it } from 'vitest';
import { Color, type Material, ShaderLib } from 'three';
import type { DoorPose } from '../contract';
import { POSES, POSES_IN_MOTION } from '../contract/samples.poses';
import { FIRE_MODE, FRAGMENT_ANCHORS, VERTEX_ANCHORS, patchFragment, patchVertex } from './fire';
import { applyFinish, createMaterials, type DoorMaterials, type FiredMaterial } from './materials';

const firedOf = (materials: DoorMaterials): readonly FiredMaterial[] => [
  materials.door,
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
  materials.beyond,
  materials.spill,
  materials.blob,
];
const everyPose: readonly DoorPose[] = [...Object.values(POSES), ...Object.values(POSES_IN_MOTION)];
const mid = { tier: 'mid', pressed: null } as const;
const hex = (color: Color): string => color.getHexString();

describe('the fire patch on the r187 physical shader', () => {
  const { vertexShader, fragmentShader } = ShaderLib.physical;

  it('finds every line it attaches to exactly once', () => {
    for (const anchor of VERTEX_ANCHORS) expect(vertexShader.split(anchor).length - 1).toBe(1);
    for (const anchor of FRAGMENT_ANCHORS) expect(fragmentShader.split(anchor).length - 1).toBe(1);
  });

  it('adds the travelling front and leaves the rest of the shader as it was', () => {
    const vertex = patchVertex(vertexShader);
    const fragment = patchFragment(fragmentShader);
    expect(vertex).toContain('attribute vec3 firePos;');
    expect(vertex).toContain('vFirePos = firePos;');
    for (const name of ['uFire', 'uFireColor', 'uFireRoughness', 'uFireClearcoat', 'uShade', 'uBoltShade']) {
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

  it('writes the front after the vertex color, the roughness after its map and the clearcoat after the material is set up', () => {
    const fragment = patchFragment(fragmentShader);
    const order = ['#include <color_fragment>', 'float fireMix', '#include <roughnessmap_fragment>', 'fireGrain', '#include <lights_physical_fragment>', 'material.clearcoat = saturate'];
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

  it('makes the door Bisque with a faint clearcoat, no metal and the glaze grain from the first frame', () => {
    const { material } = materials.door;
    expect(hex(material.color)).toBe('d8dddf');
    expect(material.metalness).toBe(0);
    expect(material.clearcoat).toBe(0.06);
    expect(material.clearcoatRoughness).toBe(0.5);
    // The grain scales the roughness down from the top of its range: 0.62 plus 0.06.
    expect(material.roughness).toBeCloseTo(0.68, 12);
    expect(material.roughnessMap).toBe(materials.grain.roughness);
    expect(material.clearcoatNormalMap).toBe(materials.grain.normal);
    expect(material.clearcoatNormalScale.x).toBe(0.04);
    expect(material.vertexColors).toBe(true);
  });

  it('gives the token, the bolts, the steps and each roundel an instance of their own on one shared program', () => {
    const fired = firedOf(materials);
    expect(new Set(fired.map((entry) => entry.material)).size).toBe(fired.length);
    expect(new Set(fired.map((entry) => entry.uniforms)).size).toBe(fired.length);
    expect(new Set(fired.map((entry) => entry.material.customProgramCacheKey())).size).toBe(1);
    expect(new Set(fired.map((entry) => entry.material.onBeforeCompile.toString())).size).toBe(1);
  });

  it('uses the plinth, steel and ground values of the table', () => {
    expect([hex(materials.plinth.color), materials.plinth.roughness, materials.plinth.metalness]).toEqual(['3a454c', 0.72, 0]);
    expect([hex(materials.steel.color), materials.steel.roughness, materials.steel.metalness]).toEqual(['c9ced3', 0.32, 1]);
    expect([hex(materials.ground.color), materials.ground.roughness]).toEqual(['232c33', 0.9]);
  });

  it('keeps the light through the doorway unlit, untoned and dark until a pose turns it on', () => {
    for (const unlit of [materials.beyond, materials.spill]) {
      expect([hex(unlit.color), unlit.toneMapped, unlit.opacity, unlit.transparent]).toEqual(['f3f5f4', false, 0, true]);
    }
    expect(materials.blob.opacity).toBe(0.55);
    expect(materials.blobTexture.colorSpace).toBe('srgb');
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

  it('fires the door alone on a proceed, upward from the threshold to the apex', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.proceed, mid);
    const { uniforms } = materials.door;
    expect(uniforms.uFire.value).toBe(1);
    expect(uniforms.uFireMode.value).toBe(FIRE_MODE.rise);
    expect([uniforms.uFireOrigin.value.x, uniforms.uFireOrigin.value.y]).toEqual([0, 0]);
    expect(uniforms.uFireSpan.value).toBeCloseTo(3.2, 3);
    expect(hex(uniforms.uFireColor.value)).toBe('009e73');
    expect([materials.bolts.uniforms.uFire.value, materials.token.uniforms.uFire.value]).toEqual([0, 0]);
  });

  it('fires the door and both bolts on a stop, outward from where the bolts meet', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES_IN_MOTION.stopFiring, mid);
    for (const part of [materials.door, materials.bolts]) {
      expect(part.uniforms.uFire.value).toBe(0.5);
      expect(part.uniforms.uFireMode.value).toBe(FIRE_MODE.radial);
      expect([part.uniforms.uFireOrigin.value.x, part.uniforms.uFireOrigin.value.y]).toEqual([0, 1.12]);
      expect(hex(part.uniforms.uFireColor.value)).toBe('d55e00');
    }
    // One span for both, so the front leaves the bolts and crosses the door as one ring.
    expect(materials.bolts.uniforms.uFireSpan.value).toBe(materials.door.uniforms.uFireSpan.value);
    // The farthest point of the door from the seat is its apex, 3.2 up, with the seat at 1.12.
    expect(materials.door.uniforms.uFireSpan.value).toBeCloseTo(3.2 - 1.12, 3);
    expect(materials.token.uniforms.uFire.value).toBe(0);
  });

  it('fires the token alone on an ask, from its hinge, and leaves the door at rest', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.ask, mid);
    const { uniforms } = materials.token;
    expect(uniforms.uFire.value).toBe(1);
    expect(hex(uniforms.uFireColor.value)).toBe('0072b2');
    // From the hinge to the far rim: the 0.27 arm and the 0.25 radius.
    expect(uniforms.uFireSpan.value).toBeCloseTo(0.52, 9);
    expect([materials.door.uniforms.uFire.value, materials.bolts.uniforms.uFire.value]).toEqual([0, 0]);
  });

  it('uses a soft edge of 0.25 with a 0.08 band at roughness 0.15 on the door', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.stop, mid);
    const { uniforms } = materials.door;
    expect([uniforms.uFireEdge.value, uniforms.uFireBand.value, uniforms.uFireBandRoughness.value]).toEqual([0.25, 0.08, 0.15]);
  });

  it('glazes what the front has passed: roughness 0.38, clearcoat 1.0, clearcoat roughness 0.08', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.proceed, mid);
    const { uniforms } = materials.door;
    expect(uniforms.uFireRoughness.value).toBeCloseTo(0.38 + 0.06, 12);
    expect([uniforms.uFireClearcoat.value, uniforms.uFireClearcoatRoughness.value]).toEqual([1, 0.08]);
  });

  it('sets a sealed door matte, hue kept: roughness 0.70, clearcoat 0.06, clearcoat roughness 0.5', () => {
    const materials = createMaterials();
    applyFinish(materials, POSES.sealed, mid);
    const { material, uniforms } = materials.door;
    expect(uniforms.uFire.value).toBe(1);
    expect(hex(uniforms.uFireColor.value)).toBe('d55e00');
    expect(uniforms.uFireRoughness.value).toBeCloseTo(0.7 + 0.06, 12);
    expect([uniforms.uFireClearcoat.value, uniforms.uFireClearcoatRoughness.value]).toEqual([0.06, 0.5]);
    expect(material.roughness).toBeCloseTo(0.7 + 0.06, 12);
    // And back to the rest finish when a live pose follows.
    applyFinish(materials, POSES.rest, mid);
    expect(material.roughness).toBeCloseTo(0.62 + 0.06, 12);
    expect(uniforms.uFire.value).toBe(0);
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
      // The band starts at the underside of the bolts: 1.12 less half their 0.20.
      expect(materials.door.uniforms.uBoltShade.value.y).toBeCloseTo(1.02, 9);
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
    expect(prayer.material.clearcoat).toBe(0.06);
    // Under the thumb it is bright at once, before the state has moved it.
    applyFinish(materials, POSES.rest, { tier: 'mid', pressed: 'prayer' });
    expect(hex(prayer.material.color)).toBe('eef1f1');
    expect(hex(food.material.color)).toBe('d8dddf');
    expect(food.uniforms.uFire.value).toBe(0);
  });
});
