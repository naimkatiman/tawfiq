/**
 * Cook round 49, lead decision (dims `CORRIDOR`): the corridor beyond the open doorway is lit from the far opening, the
 * floor dark at the threshold and rising evenly up the screen to it, the walls a step under the floor, and from the dial
 * view the opening stays as a faint end shape, drawn in about the middle of its foot. Vertex values only.
 */
import { describe, expect, it } from 'vitest';
import { BEYOND, CORRIDOR, DOOR_BASE_Y, GROUND, SPILL } from './dims';
import { buildBeyond } from './geometry';
import { beyondAlphaAt, corridorLightAt, corridorScreenShare, setBeyondRise, wallAlphaAt } from './geometry.stage';

const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;

describe('the corridor beyond (round 49)', () => {
  it('rises from the threshold to the far opening evenly up the screen, with no step', () => {
    expect(corridorScreenShare(0)).toBeCloseTo(0, 12);
    expect(corridorScreenShare(1)).toBeCloseTo(1, 12);
    expect(corridorLightAt(0)).toBeCloseTo(CORRIDOR.floor.alphaNear, 12);
    expect(corridorLightAt(1)).toBeCloseTo(CORRIDOR.floor.alphaFar, 12);
    let last = corridorLightAt(0);
    for (let k = 1; k <= 200; k += 1) {
      const next = corridorLightAt(k / 200);
      expect(next).toBeGreaterThanOrEqual(last);
      expect(next - last).toBeLessThan(0.02);
      last = next;
    }
  });

  it('makes the far opening the brightest thing in the corridor, under the white of the frame', () => {
    const foot = beyondAlphaAt(0, floorY, BEYOND.far.z, false);
    const floorAtFoot = beyondAlphaAt(0, floorY, BEYOND.floor.far, true);
    expect(foot).toBe(CORRIDOR.far.alphaBottom);
    expect(foot).toBeGreaterThanOrEqual(floorAtFoot - 1e-9);
    expect(Math.max(CORRIDOR.far.alphaBottom, CORRIDOR.far.alphaTop, CORRIDOR.far.rim)).toBeLessThan(1);
    // Darker at the threshold than toward the opening, along the centre line.
    const near = beyondAlphaAt(0, floorY, BEYOND.floor.near - 1, true);
    expect(near).toBeLessThan(floorAtFoot / 4);
  });

  it('lights each wall a step under the floor at the same depth', () => {
    for (const t of [0.1, 0.4, 0.7, 1]) {
      expect(wallAlphaAt(t, BEYOND.walls.knee)).toBeCloseTo(CORRIDOR.walls.share * corridorLightAt(t), 12);
      expect(wallAlphaAt(t, BEYOND.walls.knee, 1)).toBe(0);
    }
  });

  it('keeps a faint end shape from the dial view, and an aligned dial sees the floor run on to it', () => {
    expect(beyondAlphaAt(0, floorY, BEYOND.far.z, false, 1)).toBeCloseTo(CORRIDOR.far.alphaBottom * CORRIDOR.far.dial, 12);
    // An aligned dial's floor runs on to the opening's foot; a door turned away keeps its short pool behind the plinth.
    const end = BEYOND.floor.far + 0.05;
    expect(beyondAlphaAt(0, floorY, end, true, 1, 1)).toBeGreaterThan(0.2);
    expect(beyondAlphaAt(0, floorY, end, true, 1, 0)).toBeCloseTo(0, 12);
  });

  it('draws the far opening in from the dial view, and lays it back exactly', () => {
    const geometry = buildBeyond();
    const position = geometry.getAttribute('position');
    const before = Float32Array.from(position.array as Float32Array);
    const from = Number(geometry.userData.floorVertices);
    const to = Number(geometry.userData.wallVertices);
    setBeyondRise(geometry, 1);
    for (let i = 0; i < position.count; i += 1) {
      const s = i >= from && i < to ? CORRIDOR.far.dialScale : 1;
      expect(position.getX(i)).toBeCloseTo((before[i * 3] ?? 0) * s, 5);
      expect(position.getY(i)).toBeCloseTo(floorY + ((before[i * 3 + 1] ?? 0) - floorY) * s, 5);
      expect(position.getZ(i)).toBe(before[i * 3 + 2]);
    }
    setBeyondRise(geometry, 0);
    expect(Array.from(position.array as Float32Array)).toEqual(Array.from(before));
  });
});
