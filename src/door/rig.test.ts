/**
 * The light rig and the tier rules against spec sections 3.3 and 4.3. The table of lights is
 * written out here as round 2 tuned it from the stills: the key moved to the upper left and a
 * fifth plane lights the vertical faces from in front. Baking the environment needs a GPU and
 * is checked in the stills, not here.
 */
import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { buildEnvScene, buildSun, chooseTier, shotDpr, startDpr, steppedDpr } from './rig';

/** Section 3.3, the environment planes, as tuned in round 2. */
const SPEC_LIGHTS = {
  key: { position: [-3, 4.6, 3.2], size: [5, 3.5], intensity: 3 },
  front: { position: [-1.6, 1, 7], size: [4.4, 1.4], intensity: 12 },
  strip: { position: [-4, 1, 1], size: [0.4, 6], intensity: 6 },
  rim: { position: [3, 2, -4], size: [3, 3], intensity: 2 },
  bounce: { position: [0, -3, 1], size: [5, 5], intensity: 0.6 },
} as const;

describe('environment scene', () => {
  const scene = buildEnvScene();
  const planes = scene.children.filter((child): child is Mesh<PlaneGeometry, MeshBasicMaterial> => child instanceof Mesh);

  it('holds the five planes of the table and nothing else: no light, no ambient, no image', () => {
    expect(scene.children.length).toBe(5);
    expect(planes.map((plane) => plane.name).sort()).toEqual(Object.keys(SPEC_LIGHTS).sort());
  });

  it.each(Object.entries(SPEC_LIGHTS))('places the %s plane, sizes it and gives it its radiance', (name, spec) => {
    const plane = planes.find((candidate) => candidate.name === name);
    expect(plane).toBeDefined();
    if (plane === undefined) return;
    expect(plane.position.toArray()).toEqual([...spec.position]);
    expect([plane.geometry.parameters.width, plane.geometry.parameters.height]).toEqual([...spec.size]);
    // A basic material is unlit: its color is the radiance, kept above 1 and out of tone mapping.
    expect(plane.material).toBeInstanceOf(MeshBasicMaterial);
    expect(plane.material.color.r).toBeCloseTo(spec.intensity, 6);
    expect(plane.material.toneMapped).toBe(false);
    expect(plane.material.map).toBeNull();
  });

  it('turns every plane to face the door, and leaves the surround dark', () => {
    for (const plane of planes) {
      plane.updateMatrixWorld(true);
      const facing = new Vector3(0, 0, 1).transformDirection(plane.matrixWorld);
      const toDoor = new Vector3(0, 1.75, 0).sub(plane.position).normalize();
      expect(facing.dot(toDoor)).toBeGreaterThan(0.999);
    }
    expect((scene.background as { r: number }).r).toBe(0);
  });
});

describe('Sun', () => {
  it('is the only scene light at 1.2, a shadow caster on High only', () => {
    const high = buildSun('high');
    expect(high.intensity).toBe(1.2);
    expect(high.castShadow).toBe(true);
    expect(buildSun('mid').castShadow).toBe(false);
    expect(buildSun('low').castShadow).toBe(false);
  });

  it('carries the shadow camera of the table: a 2048 map at 0.8, x within 2.2, y from -0.4 to 4.2, near 1, far 14', () => {
    const { shadow } = buildSun('high');
    expect([shadow.mapSize.x, shadow.mapSize.y]).toEqual([2048, 2048]);
    // A shadow takes 0.8 of the Sun: a shade on the glaze, not a hole in it.
    expect(shadow.intensity).toBe(0.8);
    expect([shadow.camera.left, shadow.camera.right, shadow.camera.bottom, shadow.camera.top]).toEqual([-2.2, 2.2, -0.4, 4.2]);
    expect([shadow.camera.near, shadow.camera.far]).toEqual([1, 14]);
  });

  it('stands high, in front of the door and to its right, steeper than it is deep so it models the top faces', () => {
    const sun = buildSun('high');
    expect([sun.position.y, sun.position.z]).toEqual([7, 3.2]);
    expect(sun.position.y).toBeGreaterThan(2 * sun.position.z);
    // To the right: the G16 jamb shade falls on the right leaf.
    expect(sun.position.x).toBeGreaterThanOrEqual(2);
  });
});

describe('tiers (section 4.3)', () => {
  it('chooses High when the hidden first frame took under 10 ms, otherwise Mid', () => {
    expect(chooseTier(4)).toBe('high');
    expect(chooseTier(9.99)).toBe('high');
    expect(chooseTier(10)).toBe('mid');
    expect(chooseTier(40)).toBe('mid');
  });

  it('falls back to Mid on a time that proves nothing', () => {
    for (const time of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) expect(chooseTier(time)).toBe('mid');
  });

  it('starts High at 2, Mid at 1.5 and Low at 1, never above what the screen has', () => {
    expect([startDpr('high', 3), startDpr('mid', 3), startDpr('low', 3)]).toEqual([2, 1.5, 1]);
    expect(startDpr('high', 1)).toBe(1);
    expect(startDpr('mid', 1.25)).toBe(1.25);
    expect(startDpr('mid', Number.NaN)).toBe(1);
    expect(startDpr('high', 0.5)).toBe(1);
  });

  it('steps the pixel ratio down one notch when the first resolve averaged over 20 ms a frame', () => {
    expect(steppedDpr(2, 24, false)).toBe(1.5);
    expect(steppedDpr(1.5, 24, false)).toBe(1);
    expect(steppedDpr(1.5, 20, false)).toBe(1.5);
    expect(steppedDpr(1.5, 12, false)).toBe(1.5);
  });

  it('steps down only once, never below 1 and never on a time that is not a number', () => {
    expect(steppedDpr(1.5, 40, true)).toBe(1.5);
    expect(steppedDpr(1, 40, false)).toBe(1);
    expect(steppedDpr(2, Number.NaN, false)).toBe(2);
  });

  it('renders shots at the device pixel ratio, up to 3', () => {
    expect([shotDpr(1), shotDpr(2.625), shotDpr(4)]).toEqual([1, 2.625, 3]);
    expect(shotDpr(Number.NaN)).toBe(1);
  });
});
