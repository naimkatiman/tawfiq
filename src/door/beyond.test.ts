/**
 * Cook round 49, lead decision (dims `CORRIDOR`): the corridor beyond the open doorway is lit from the far opening, the
 * floor dark at the threshold and rising to it, the walls a step under the floor, and from the dial view the opening
 * stays as a faint end shape, drawn in about the middle of its foot. Vertex values only. Cook round 58 (dims
 * `CORRIDOR_FALL_LIGHT`): the light gathers toward the opening, which is brightest at its foot and dims up and out to its
 * edge, and from the dial view it is round 49's again. Cook round 59: a lit pointed reveal outlines it.
 */
import { describe, expect, it } from 'vitest';
import type { DoorSetting, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { MODELS } from '../contract/samples.models';
import { applyPose, buildDoorRig } from './assembly';
import { BEYOND, CORRIDOR, CORRIDOR_FALL_LIGHT, DOOR_BASE_Y, GROUND, SPILL } from './dims';
import { dissolveFrame } from './dissolve';
import { setting } from './fixture';
import { buildBeyond } from './geometry';
import { beyondAlphaAt, corridorLightAt, corridorScreenShare, setBeyondRise, wallAlphaAt } from './geometry.stage';
import { settledPose } from './plan';
import { poseAt } from './poses';

const floorY = -DOOR_BASE_Y + GROUND.y + SPILL.lift;
const LIGHT = CORRIDOR_FALL_LIGHT;

describe('the corridor beyond (round 49)', () => {
  it('rises from the threshold to the far opening up the screen, with no step', () => {
    expect(corridorScreenShare(0)).toBeCloseTo(0, 12);
    expect(corridorScreenShare(1)).toBeCloseTo(1, 12);
    expect(corridorLightAt(0)).toBeCloseTo(LIGHT.floor.alphaNear, 12);
    expect(corridorLightAt(1)).toBeCloseTo(LIGHT.floor.alphaFar, 12);
    let last = corridorLightAt(0);
    for (let k = 1; k <= 200; k += 1) {
      const next = corridorLightAt(k / 200);
      expect(next).toBeGreaterThanOrEqual(last);
      expect(next - last).toBeLessThan(0.02);
      last = next;
    }
  });

  it('makes the lit reveal of the far opening the brightest thing in the corridor, under the white of the frame', () => {
    const foot = beyondAlphaAt(0, floorY, BEYOND.far.z, false);
    const floorAtFoot = beyondAlphaAt(0, floorY, BEYOND.floor.far, true);
    expect(foot).toBe(LIGHT.far.alphaBottom);
    // Cook round 59: the foot (0.92) sits under the runner's far end (0.96) where they meet; the lit reveal outshines both.
    expect(foot).toBeLessThan(floorAtFoot);
    expect(LIGHT.far.revealEdge).toBeGreaterThan(floorAtFoot);
    expect(Math.max(CORRIDOR.far.alphaBottom, CORRIDOR.far.alphaTop, CORRIDOR.far.rim, LIGHT.far.alphaBottom, LIGHT.far.revealEdge)).toBeLessThan(1);
    // Darker at the threshold than toward the opening, along the centre line.
    const near = beyondAlphaAt(0, floorY, BEYOND.floor.near - 1, true);
    expect(near).toBeLessThan(floorAtFoot / 4);
  });

  it('lights each wall a step under the floor at the same depth', () => {
    for (const t of [0.1, 0.4, 0.7, 1]) {
      expect(wallAlphaAt(t, BEYOND.walls.knee)).toBeCloseTo(LIGHT.walls.share * corridorLightAt(t), 12);
      expect(wallAlphaAt(t, BEYOND.walls.knee)).toBeLessThan(corridorLightAt(t));
      expect(wallAlphaAt(t, BEYOND.walls.knee, 1)).toBe(0);
    }
  });

  it('keeps a faint end shape from the dial view, and an aligned dial sees the floor run on to it', () => {
    // Round 58 too: from the dial view the opening is round 49's, so S14b keeps the end shape it won with.
    expect(beyondAlphaAt(0, floorY, BEYOND.far.z, false, 1)).toBeCloseTo(CORRIDOR.far.alphaBottom * CORRIDOR.far.dial, 12);
    expect(beyondAlphaAt(0, floorY + BEYOND.far.height, BEYOND.far.z, false, 1)).toBeCloseTo(CORRIDOR.far.alphaTop * CORRIDOR.far.dial, 12);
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
    // Round 58: from the dial view the opening's band goes back to round 49's narrow rim before it is drawn in.
    const dial = geometry.userData.farRestDial as Float32Array;
    expect(dial).toHaveLength((to - from) * 3);
    setBeyondRise(geometry, 1);
    for (let i = 0; i < position.count; i += 1) {
      const far = i >= from && i < to;
      const s = far ? CORRIDOR.far.dialScale : 1;
      const x = far ? (dial[(i - from) * 3] ?? 0) : (before[i * 3] ?? 0);
      const y = far ? (dial[(i - from) * 3 + 1] ?? 0) : (before[i * 3 + 1] ?? 0);
      expect(position.getX(i)).toBeCloseTo(x * s, 5);
      expect(position.getY(i)).toBeCloseTo(floorY + (y - floorY) * s, 5);
      expect(position.getZ(i)).toBe(before[i * 3 + 2]);
    }
    setBeyondRise(geometry, 0);
    expect(Array.from(position.array as Float32Array)).toEqual(Array.from(before));
  });
});

type Laid = readonly (readonly [number, number])[];
/**
 * The far opening's laid light at the standard view: its inside, its edge, and the heights each stands at. Cook round 59:
 * and its reveal's outer edge, the feather's ring, which is lit, with the edge's ring inside it.
 */
function farOpening(): { readonly inside: Laid; readonly edge: Laid; readonly reveal: Laid } {
  const geometry = buildBeyond();
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const at = (from: number, to: number): Laid =>
    Array.from({ length: to - from }, (_, k) => [(position.getY(from + k) - floorY) / BEYOND.far.height, color.getW(from + k)] as const);
  const { floorVertices, rimVertices, featherVertices, wallVertices } = geometry.userData as Record<string, number>;
  return { inside: at(Number(floorVertices), Number(rimVertices)), edge: at(Number(rimVertices), Number(featherVertices)), reveal: at(Number(featherVertices), Number(wallVertices)) };
}

/** How much the floor's light rises between `a` and `b` of the way up the screen from the threshold to the opening. */
const riseBetween = (a: number, b: number): number => corridorLightAt(tAtScreenShare(b)) - corridorLightAt(tAtScreenShare(a));
/** The far opening's light `h` of the way up it, inside its band, at the standard view. */
const farLightAt = (h: number): number => beyondAlphaAt(0, floorY + h * BEYOND.far.height, BEYOND.far.z, false);

describe('the corridor falls from the far opening (cook round 58)', () => {
  it('is dark over the near half of the floor and gathers toward the opening, one rising ramp', () => {
    // Up the screen from the threshold: under a tenth of the light at the opening's foot over the near half (round 49's
    // even climb held over a quarter at mid-screen), and at the foot close to the opening's own.
    for (const u of [0.1, 0.25, 0.4, 0.5]) expect(corridorLightAt(tAtScreenShare(u))).toBeLessThan(corridorLightAt(1) / 10);
    expect(corridorLightAt(1)).toBeGreaterThan(0.85 * LIGHT.far.alphaBottom);
    // Steeper toward the opening than near the threshold: the light gathers, it does not climb evenly.
    expect(riseBetween(0.8, 1)).toBeGreaterThan(4 * riseBetween(0, 0.2));
  });

  it('lights the walls nearest the opening, and leaves the near walls dark', () => {
    // At the opening over half its foot's light (round 49's walls held 0.4 there), and 0.4 of the way up the screen under
    // a tenth of that.
    expect(wallAlphaAt(1, BEYOND.walls.knee)).toBeGreaterThan(LIGHT.far.alphaBottom / 2);
    expect(wallAlphaAt(tAtScreenShare(0.4), BEYOND.walls.knee)).toBeLessThan(wallAlphaAt(1, BEYOND.walls.knee) / 10);
  });

  it('makes the opening brightest at its foot, dimmer toward its point and toward its band', () => {
    const { inside, edge } = farOpening();
    const lightAt = farLightAt;
    expect(lightAt(0)).toBe(LIGHT.far.alphaBottom);
    expect(lightAt(1)).toBeCloseTo(LIGHT.far.alphaTop, 12);
    expect(lightAt(0) - lightAt(1)).toBeGreaterThan(0.5);
    // Every vertex of its inside is laid by its height alone, falling upward; its band dims to a share of that, darker.
    for (const [h, alpha] of inside) expect(alpha).toBeCloseTo(lightAt(h), 6);
    for (const [h, alpha] of edge) expect(alpha).toBeCloseTo(LIGHT.far.rimShare * lightAt(h), 6);
    expect(Math.max(...edge.map(([, alpha]) => alpha))).toBeLessThan(Math.max(...inside.map(([, alpha]) => alpha)));
  });

  // Cook round 59 (r72 S04, S13, S15, all three critics: "the far arch's glow dissolves its top edge into the dark").
  it('outlines the whole opening, sides and point, with a lit reveal that has a hard outer edge', () => {
    const { inside, edge, reveal } = farOpening();
    const { revealEdge } = LIGHT.far;
    expect(reveal).toHaveLength(edge.length);
    for (const [, alpha] of reveal) expect(alpha).toBeCloseTo(revealEdge, 6);
    // The reveal outshines everything inside it, the foot too, and the walls beside it where they meet it.
    expect(revealEdge).toBeGreaterThanOrEqual(CORRIDOR.far.rim);
    expect(revealEdge).toBeLessThanOrEqual(1);
    expect(revealEdge).toBeGreaterThan(Math.max(...inside.map(([, alpha]) => alpha), ...edge.map(([, alpha]) => alpha)));
    expect(wallAlphaAt(1, BEYOND.walls.knee)).toBeLessThan(revealEdge);
    // The foot is under round 58's 0.97, which clipped toward white, and over the floor's own far light (`floor.alphaFar`).
    expect(LIGHT.far.alphaBottom).toBeLessThan(0.97);
    expect(LIGHT.far.alphaBottom).toBeGreaterThan(LIGHT.floor.alphaFar);
    // The reveal rises from round 49's rim width inside the edge out to round 49's feather line, and nothing lies past
    // that line, so it ends hard and no light falls off outward into the dark.
    const geometry = buildBeyond();
    const position = geometry.getAttribute('position');
    const { floorVertices, rimVertices, featherVertices, wallVertices } = geometry.userData as Record<string, number>;
    expect(Number(wallVertices) - Number(featherVertices)).toBe(edge.length);
    const top = (from: number): number => Math.max(...Array.from({ length: edge.length }, (_, k) => position.getY(from + k)));
    const point = floorY + BEYOND.far.height;
    expect(top(Number(featherVertices))).toBeGreaterThan(point);
    expect(top(Number(featherVertices)) - point).toBeLessThan(2 * BEYOND.far.feather);
    expect(point - top(Number(rimVertices))).toBeGreaterThan(BEYOND.far.rim.width);
    expect(point - top(Number(rimVertices))).toBeLessThan(2 * BEYOND.far.rim.width);
    expect(top(Number(rimVertices))).toBeGreaterThan(top(Number(floorVertices)));
  });

  it('goes back to round 49 as the camera rises to the dial view, with no step on the way', () => {
    const geometry = buildBeyond();
    const color = geometry.getAttribute('color');
    let last = Array.from({ length: color.count }, (_, i) => color.getW(i));
    for (let k = 1; k <= 60; k += 1) {
      setBeyondRise(geometry, k / 60);
      const now = Array.from({ length: color.count }, (_, i) => color.getW(i));
      expect(Math.max(...now.map((value, i) => Math.abs(value - (last[i] ?? 0))))).toBeLessThan(0.05);
      last = now;
    }
  });
});

/** The share of the way along the path that stands `u` of the way up the screen from the threshold to the opening. */
function tAtScreenShare(u: number): number {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 60; k += 1) {
    const mid = (lo + hi) / 2;
    if (corridorScreenShare(mid) < u) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The largest one-frame step of the material's share of the light, and of the corridor's brightest light. */
function brightestStep(state: DoorState, from: DoorSetting | null): readonly [number, number] {
  const rig = buildDoorRig('high');
  const laid = Float32Array.from(rig.beyond.geometry.getAttribute('color').array as Float32Array);
  const peak = Math.max(...Array.from({ length: laid.length / 4 }, (_, i) => laid[i * 4 + 3] ?? 0));
  let last: readonly [number, number] | null = null;
  let largest: readonly [number, number] = [0, 0];
  for (let t = 0; t <= 1200; t += 1000 / 60) {
    const frame = dissolveFrame(poseAt(state, t), state.arrival === 'dissolve' && from !== null ? settledPose(from) : null);
    applyPose(rig, frame.pose, { tier: 'high', cameraBehind: false, pressed: null, lighting: frame.lighting, chroma: frame.chroma });
    // At the standard view the laid light never changes; only the material's share of it does.
    expect(Array.from(rig.beyond.geometry.getAttribute('color').array as Float32Array)).toEqual(Array.from(laid));
    const share = rig.beyond.visible ? rig.materials.beyond.opacity : 0;
    const now = [share, share * peak] as const;
    if (last !== null) largest = [Math.max(largest[0], Math.abs(now[0] - last[0])), Math.max(largest[1], Math.abs(now[1] - last[1]))];
    last = now;
  }
  return largest;
}

// Cook round 58: the corridor's light is laid once for a camera and moves only with the light run (round 56's corridor
// field), so arriving at S04 from the scan and leaving it for Home its brightest light steps no more in one frame than
// round 49's did. Cook round 59: its brightest value is the lit reveal, 0.975 (under round 49's peak 0.96 x 1.02), over
// a foot at 0.92. The laid light never changes in a move, so its brightest step is the share's step times that peak.
describe('the corridor through the moves into and out of S04 (cook round 58)', () => {
  const S04: DoorState = MODELS.S04.door;
  const SCANNED: DoorSetting = (({ from: _from, arrival: _arrival, ...rest }: DoorState): DoorSetting => rest)(S04);

  const round49Peak = Math.max(CORRIDOR.far.alphaBottom, CORRIDOR.far.rim);
  const noWorseThanRound49 = ([share, brightest]: readonly [number, number]): void => {
    expect(share).toBeGreaterThan(0);
    expect(LIGHT.far.revealEdge).toBeLessThanOrEqual(round49Peak * 1.02);
    expect(brightest).toBeLessThanOrEqual(share * LIGHT.far.revealEdge * (1 + 1e-6)); // the colour buffer holds float32
  };

  it('arrives from the scan with no one-frame jump in its light', () => {
    const step = brightestStep(S04, S04.from);
    noWorseThanRound49(step);
    // The light run's own step, 0.105 at round 59 (about ten frames to come in), never a cut.
    expect(step[0]).toBeLessThan(0.11);
  });

  it('leaves for Home by the light run, as round 56 lays it', () => {
    const home = setting(STANCES.rest);
    for (const arrival of ['travel', 'dissolve'] as const) {
      const step = brightestStep({ ...home, from: SCANNED, arrival }, SCANNED);
      noWorseThanRound49(step);
      // Round 56's bound on the share itself (assembly.test.ts, 'leaves for Home').
      expect(step[0]).toBeLessThan(arrival === 'travel' ? 0.06 : 0.37);
    }
  });
});
