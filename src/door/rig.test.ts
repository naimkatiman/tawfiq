/**
 * The light rig and the tier rules against spec sections 3.3 and 4.3. The table of lights is
 * written out here as round 3 tuned it from the stills (round 9 added the two far lights behind
 * the door and narrowed the top strip): nine softboxes in a dark studio, none
 * of them in the window the faces turned to the viewer mirror. Baking the environment needs a
 * GPU and is checked in the stills, not here.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type WebGLRenderer } from 'three';
import { TIER_RULES } from './look';
import { buildEnvScene, buildSun, chooseTier, shotDpr, startDpr, steppedDpr, timeStartFrames, timeWarmFrame } from './rig';

const WARM = [1, 0.965, 0.92] as const;
const COOL = [0.9, 0.95, 1] as const;

/** Section 3.3, the environment softboxes, as tuned in rounds 3 and 9. */
const SPEC_LIGHTS = {
  key: { position: [-4.7, 6.5, 5.24], size: [9, 8], intensity: 19, tint: WARM },
  wall: { position: [-7.2, 0.4, 3.5], size: [2.2, 4.4], intensity: 5, tint: WARM },
  side: { position: [7.2, 0.4, 3.5], size: [2.2, 4.4], intensity: 3.5, tint: COOL },
  strip: { position: [-4.2, 1.8, 0.8], size: [0.5, 6], intensity: 5, tint: COOL },
  top: { position: [0.5, 8.4, 0.6], size: [5, 1.4], intensity: 6, tint: [1, 1, 1] },
  rim: { position: [3.4, 2.6, -4], size: [3, 3.4], intensity: 2.4, tint: COOL },
  bounce: { position: [0, -3, 1.5], size: [6, 4], intensity: 0.35, tint: WARM },
  // Round 9: the far light behind the door, which a leaf open at 72 degrees mirrors. Round 11: 0.8, from 1.3.
  throughLeft: { position: [-3.6, 0.1, -4.5], size: [2.4, 3.6], intensity: 0.8, tint: [1, 1, 1] },
  throughRight: { position: [3.6, 0.1, -4.5], size: [2.4, 3.6], intensity: 0.8, tint: [1, 1, 1] },
} as const;

/** The middle of the door, where the environment is captured. */
const DOOR_CENTRE = new Vector3(0, 1.75, 0);

describe('environment scene', () => {
  const scene = buildEnvScene();
  const planes = scene.children.filter((child): child is Mesh<PlaneGeometry, MeshBasicMaterial> => child instanceof Mesh);

  it('holds the softboxes of the table and nothing else: no light, no ambient, no image', () => {
    expect(scene.children.length).toBe(Object.keys(SPEC_LIGHTS).length);
    expect(planes.map((plane) => plane.name).sort()).toEqual(Object.keys(SPEC_LIGHTS).sort());
  });

  it.each(Object.entries(SPEC_LIGHTS))('places the %s softbox, sizes it and gives it its radiance and tint', (name, spec) => {
    const plane = planes.find((candidate) => candidate.name === name);
    expect(plane).toBeDefined();
    if (plane === undefined) return;
    expect(plane.position.toArray()).toEqual([...spec.position]);
    expect([plane.geometry.parameters.width, plane.geometry.parameters.height]).toEqual([...spec.size]);
    // A basic material is unlit: its color is the radiance, kept above 1 and out of tone mapping.
    expect(plane.material).toBeInstanceOf(MeshBasicMaterial);
    const radiance = new Color(...spec.tint).multiplyScalar(spec.intensity);
    expect(plane.material.color.r).toBeCloseTo(radiance.r, 6);
    expect(plane.material.color.b).toBeCloseTo(radiance.b, 6);
    expect(plane.material.toneMapped).toBe(false);
    expect(plane.material.map).toBeNull();
  });

  it('is full in the middle of each softbox and falls to nothing at its rim', () => {
    for (const plane of planes) {
      const position = plane.geometry.getAttribute('position');
      const color = plane.geometry.getAttribute('color');
      const levels = Array.from({ length: position.count }, (_, i) => color.getX(i));
      expect(Math.max(...levels)).toBeGreaterThan(0.2);
      expect(Math.max(...levels)).toBeLessThanOrEqual(1);
      for (let i = 0; i < position.count; i += 1) {
        const atRim = Math.abs(Math.abs(position.getX(i)) - plane.geometry.parameters.width / 2) < 1e-6;
        if (atRim) expect(color.getX(i)).toBe(0);
      }
    }
  });

  it('turns every softbox to face the door, and leaves the surround nearly dark', () => {
    for (const plane of planes) {
      plane.updateMatrixWorld(true);
      const facing = new Vector3(0, 0, 1).transformDirection(plane.matrixWorld);
      const toDoor = DOOR_CENTRE.clone().sub(plane.position).normalize();
      expect(facing.dot(toDoor)).toBeGreaterThan(0.999);
    }
    // Round 4: a faint grey surround for the coat's Fresnel rim, far under any softbox.
    expect((scene.background as { r: number }).r).toBeLessThanOrEqual(0.05);
  });

  it('keeps out of the window a face turned to the viewer mirrors, so a fired face keeps its colour', () => {
    // The window: up to 8 degrees either side of straight ahead and 0 to 20 degrees below it,
    // seen from the middle of the door. No softbox may reach into it.
    for (const plane of planes) {
      plane.updateMatrixWorld(true);
      const position = plane.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i += 1) {
        const point = new Vector3(position.getX(i), position.getY(i), 0).applyMatrix4(plane.matrixWorld).sub(DOOR_CENTRE);
        const azimuth = Math.atan2(point.x, point.z) * (180 / Math.PI);
        const elevation = Math.atan2(point.y, Math.hypot(point.x, point.z)) * (180 / Math.PI);
        const inWindow = Math.abs(azimuth) < 8 && elevation < 1 && elevation > -20;
        expect(inWindow).toBe(false);
      }
    }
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

  it('carries the shadow camera of round 3: a 2048 map at 0.85, x within 3.4, y from -1.6 to 4.6, near 1, far 18', () => {
    const { shadow } = buildSun('high');
    expect([shadow.mapSize.x, shadow.mapSize.y]).toEqual([2048, 2048]);
    // A shadow takes 0.85 of the Sun: a shade on the glaze, not a hole in it.
    expect(shadow.intensity).toBe(0.85);
    // Wide enough to take in the floor behind and left of the plinth, where the door's shadow falls.
    expect([shadow.camera.left, shadow.camera.right, shadow.camera.bottom, shadow.camera.top]).toEqual([-3.4, 3.4, -1.6, 4.6]);
    expect([shadow.camera.near, shadow.camera.far]).toEqual([1, 18]);
  });

  it('stands high, in front of the door and to its right, steeper than it is deep so it models the top faces', () => {
    const sun = buildSun('high');
    expect([sun.position.y, sun.position.z]).toEqual([7, 3.2]);
    expect(sun.position.y).toBeGreaterThan(2 * sun.position.z);
    // To the right: the G16 jamb shade falls on the right leaf.
    expect(sun.position.x).toBeGreaterThanOrEqual(2);
  });
});

/** A renderer that draws nothing, on a clock that gives each frame the time it is told to take. */
function timedFrames(framesMs: readonly number[]): { readonly renderer: WebGLRenderer; readonly render: () => void; readonly drawn: () => number } {
  let now = 0;
  let drawn = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const context = { RGBA: 0, UNSIGNED_BYTE: 0, readPixels: () => undefined };
  return {
    renderer: { getContext: () => context } as unknown as WebGLRenderer,
    render: () => {
      now += framesMs[drawn] ?? Number.NaN;
      drawn += 1;
    },
    drawn: () => drawn,
  };
}

describe('the frame the tier is read from', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('draws one frame when that frame is fast enough for High', () => {
    const frames = timedFrames([2, 2, 2]);
    expect(timeWarmFrame(frames.renderer, frames.render)).toBe(2);
    expect(frames.drawn()).toBe(1);
  });

  it('draws again when a frame was held up, and takes the fastest', () => {
    const frames = timedFrames([40, 3, 3]);
    expect(timeWarmFrame(frames.renderer, frames.render)).toBe(3);
    expect(frames.drawn()).toBe(2);
    expect(chooseTier(3)).toBe('high');
  });

  it('stops at its limit on a device that is slow every time, with a time that gets Mid', () => {
    const frames = timedFrames([28, 24, 26, 25, 27]);
    const fastest = timeWarmFrame(frames.renderer, frames.render);
    expect(frames.drawn()).toBe(TIER_RULES.warmFrames);
    expect(fastest).toBe(Math.min(...[28, 24, 26, 25, 27].slice(0, TIER_RULES.warmFrames)));
    expect(chooseTier(fastest)).toBe('mid');
  });
});

describe('the hidden frames of startup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A first frame as long as linking the programs makes it, far over the High limit on any device. */
  const LINKING_MS = 400;

  it('keeps the first frame for the report and reads the tier off the frame after it', () => {
    const frames = timedFrames([LINKING_MS, 3, 3]);
    expect(LINKING_MS).toBeGreaterThan(TIER_RULES.highFrameMs);
    expect(timeStartFrames(frames.renderer, frames.render, true)).toEqual({ firstFrameMs: LINKING_MS, tier: 'high' });
    expect(frames.drawn()).toBe(2);
  });

  it('leaves a device whose warm frames are slow on Mid, however long its first frame took', () => {
    for (const firstMs of [LINKING_MS, 2]) {
      const frames = timedFrames([firstMs, 28, 24, 26]);
      expect(timeStartFrames(frames.renderer, frames.render, true)).toEqual({ firstFrameMs: firstMs, tier: 'mid' });
      expect(frames.drawn()).toBe(1 + TIER_RULES.warmFrames);
      vi.restoreAllMocks();
    }
  });

  it('draws the first frame alone and names no tier where none is to be probed', () => {
    const frames = timedFrames([LINKING_MS, 3]);
    expect(timeStartFrames(frames.renderer, frames.render, false)).toEqual({ firstFrameMs: LINKING_MS, tier: null });
    expect(frames.drawn()).toBe(1);
  });

  it('is how the scene starts: it times its frames here and chooses no tier itself', () => {
    // The scene cannot be drawn without a GPU, so it is held to the rule by what it is written to do.
    const scene = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Scene.tsx'), 'utf8');
    expect(scene).toMatch(/const \{ firstFrameMs, tier: probed \} = timeStartFrames\(gl, draw, latest\.current\.probeTier\);/);
    expect(scene).toMatch(/const chosen = probed \?\? tier\.current;/);
    expect(scene).not.toContain('chooseTier');
  });
});

describe('tiers (section 4.3)', () => {
  it('chooses High when a hidden frame took under 10 ms, otherwise Mid', () => {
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
