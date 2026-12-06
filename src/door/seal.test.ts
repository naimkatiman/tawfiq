/**
 * Cook round 66 (dims `SEAL_PIN`; look.ts `SEAL_PIN_LOOK`): the sealed repeat's pin as a boss with a lit rim and a
 * recessed keyhole, so the sealed stop (S07) reads apart from the first stop (S05) without its headline.
 */
import { describe, expect, it } from 'vitest';
import { Color, type BufferGeometry } from 'three';
import { POSES } from '../contract/samples.poses';
import { applyPose, buildDoorRig } from './assembly';
import { BOLT, FRAME_FRONT_Z, SEAL_PIN } from './dims';
import { dissolveFrame, pulseAt } from './dissolve';
import { SEALED_STOP, STOP, dissolve } from './fixture';
import { buildSealPin } from './geometry';
import { GLAZE, PALETTE, SEAL_PIN_LOOK } from './look';
import { applyFinish, createMaterials } from './materials';
import { FIRE_ATTRIBUTE } from './mesh';
import { poseAt } from './poses';
import { extentOf } from './probe';

const mid = { tier: 'mid', cameraBehind: false, pressed: null } as const;
const floorZ = SEAL_PIN.field - SEAL_PIN.keyhole.depth;
/** Round 33's pin head, `SEAL_PIN.radius` until cook round 66: the size the boss is held against. */
const ROUND_33_HEAD_RADIUS = 0.081;

interface Vertex {
  readonly at: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly tint: readonly [number, number, number];
  readonly fire: readonly [number, number, number];
}

function verticesOf(geometry: BufferGeometry): readonly Vertex[] {
  const [position, normal, color, fire] = ['position', 'normal', 'color', FIRE_ATTRIBUTE].map((name) => geometry.getAttribute(name));
  if (position === undefined || normal === undefined || color === undefined || fire === undefined) throw new Error('The boss lacks an attribute');
  return Array.from({ length: position.count }, (_, i) => ({
    at: [position.getX(i), position.getY(i), position.getZ(i)],
    normal: [normal.getX(i), normal.getY(i), normal.getZ(i)],
    tint: [color.getX(i), color.getY(i), color.getZ(i)],
    fire: [fire.getX(i), fire.getY(i), fire.getZ(i)],
  }));
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const radial = (v: Vertex): number => Math.hypot(v.at[0], v.at[1]);

describe('the sealed boss (cook round 66)', () => {
  const geometry = buildSealPin();
  const vertices = verticesOf(geometry);
  const face = vertices.filter((v) => near(v.at[2], SEAL_PIN.field) && near(v.normal[2], 1));
  const floor = vertices.filter((v) => near(v.at[2], floorZ) && near(v.normal[2], 1));
  const walls = vertices.filter((v) => v.at[2] > floorZ - 1e-6 && v.at[2] < SEAL_PIN.field + 1e-6 && near(v.normal[2], 0) && radial(v) < SEAL_PIN.inner - 1e-6);

  it("stands at least 1.6 times as wide as round 33's head, centred where the bars meet, the rim above the field", () => {
    const { min, max } = extentOf(geometry);
    expect(max[0] - min[0]).toBeCloseTo(2 * SEAL_PIN.radius, 3);
    // Round in y to within its polygon: the revolve sets a vertex at 0 and 180 degrees, not at 90.
    expect(max[1] - min[1]).toBeGreaterThanOrEqual(2 * SEAL_PIN.radius * Math.cos(Math.PI / SEAL_PIN.segments) - 1e-6);
    expect(2 * SEAL_PIN.radius).toBeGreaterThanOrEqual(1.6 * 2 * ROUND_33_HEAD_RADIUS);
    expect(Math.abs(max[0] + min[0])).toBeLessThan(1e-3);
    expect(Math.abs(max[1] + min[1])).toBeLessThan(1e-3);
    // The rim's top is the front; the field lies a step under it and the keyhole's floor stays proud of the bars.
    expect(max[2]).toBeCloseTo(SEAL_PIN.proud, 6);
    expect(SEAL_PIN.field).toBeLessThan(SEAL_PIN.proud);
    expect(floorZ).toBeGreaterThan(0);
    expect(min[2]).toBeCloseTo(-SEAL_PIN.root, 6);
  });

  it("is porcelain with no hue, and its field keeps round 33's face albedo", () => {
    for (const v of vertices) {
      expect(v.tint[0]).toBe(v.tint[1]);
      expect(v.tint[1]).toBe(v.tint[2]);
    }
    expect(face.length).toBeGreaterThan(SEAL_PIN.segments);
    for (const v of face) expect(v.tint[0]).toBe(1);
    // The pin's own porcelain (look.ts `PALETTE.pin`): never a darker marker.
    expect(createMaterials().pin.material.color.getHex()).toBe(new Color(PALETTE.pin).getHex());
  });

  it('cuts a keyhole into the field as a recess in shade: a dark matte floor, walls falling into it, inside the rim', () => {
    expect(floor.length).toBeGreaterThan(SEAL_PIN.keyhole.headSegments);
    for (const v of floor) expect(v.tint[0]).toBeCloseTo(SEAL_PIN.keyhole.floor, 6);
    // A tint this dark is a cut to the glaze (fire.ts `cutMatte`): no coat, little of the room.
    expect(SEAL_PIN.keyhole.floor).toBeLessThan(GLAZE.cut.full);
    for (const v of walls) {
      const depth = (SEAL_PIN.field - v.at[2]) / SEAL_PIN.keyhole.depth;
      expect(v.tint[0]).toBeCloseTo(SEAL_PIN.keyhole.wall + (SEAL_PIN.keyhole.deep - SEAL_PIN.keyhole.wall) * depth, 6);
    }
    expect(walls.some((v) => near(v.at[2], floorZ))).toBe(true);
    // A round head over a slot: taller than wide, the head above the centre and the slot's foot below it.
    const xs = floor.map((v) => v.at[0]);
    const ys = floor.map((v) => v.at[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(Math.max(...xs) - Math.min(...xs));
    expect(Math.max(...ys)).toBeCloseTo(SEAL_PIN.keyhole.headY + SEAL_PIN.keyhole.head, 6);
    expect(Math.min(...ys)).toBeCloseTo(SEAL_PIN.keyhole.footY, 6);
    // The whole keyhole lies inside the field, clear of the rim's foot.
    for (const v of floor) expect(radial(v)).toBeLessThan(SEAL_PIN.inner * 0.85);
  });

  it("shares the rim's foot with the field vertex for vertex, so no seam opens between them", () => {
    const foot = face.filter((v) => near(radial(v), SEAL_PIN.inner));
    expect(foot).toHaveLength(SEAL_PIN.segments);
    for (const v of foot) {
      expect(vertices.some((rim) => near(rim.at[0], v.at[0]) && near(rim.at[1], v.at[1]) && near(rim.at[2], v.at[2]) && rim.normal[2] < 0.5)).toBe(true);
    }
  });

  it("lights its rim toward the key on the upper left as round 32's edge was, and shades its root where it enters the bars", () => {
    const brightest = vertices.reduce((best, v) => (v.tint[0] > best.tint[0] ? v : best));
    expect(brightest.at[0]).toBeLessThan(0);
    expect(brightest.at[1]).toBeGreaterThan(0);
    expect(brightest.tint[0]).toBeGreaterThan(1 + SEAL_PIN.keyLift * 0.95);
    const root = vertices.filter((v) => near(v.at[2], -SEAL_PIN.root));
    expect(root.length).toBeGreaterThan(0);
    for (const v of root) expect(v.tint[0]).toBeCloseTo(SEAL_PIN.rootTint, 6);
  });

  it('carries door space in its fire coordinate, never a leaf mark', () => {
    for (const v of vertices) {
      expect(v.fire[0]).toBeCloseTo(v.at[0], 6);
      expect(v.fire[1]).toBeCloseTo(v.at[1] + BOLT.hinge.y, 6);
      expect(v.fire[2]).toBe(0);
    }
  });
});

describe('the sealed boss as lit (cook round 66)', () => {
  it("rings the bars with its contact collar from the rim's edge to a tenth past it, never a smudge across them", () => {
    const { shade } = SEAL_PIN_LOOK;
    expect(shade.radius * shade.core).toBeGreaterThanOrEqual(SEAL_PIN.radius - 0.002);
    expect(shade.radius).toBeLessThanOrEqual(SEAL_PIN.radius * 1.12);
    const materials = createMaterials();
    applyFinish(materials, POSES.sealed, { ...mid, sealPin: true });
    const ring = materials.bolts.uniforms.uTokenShade.value;
    expect(ring.toArray()).toEqual([shade.strength, 0, BOLT.hinge.y - shade.drop, shade.radius]);
    expect(materials.bolts.uniforms.uTokenCore.value).toBe(shade.core);
  });

  it('throws no mapped shadow, so no leaf under it darkens, and still takes one on the High tier', () => {
    const high = buildDoorRig('high');
    expect(high.sealPin.castShadow).toBe(false);
    expect(high.sealPin.receiveShadow).toBe(true);
    // The bars it stands on cast as before; Mid and Low have no map at all.
    expect(high.bolts.left.children.every((mesh) => mesh.castShadow)).toBe(true);
    for (const tier of ['mid', 'low'] as const) expect(buildDoorRig(tier).sealPin.castShadow).toBe(false);
  });

  it("catches the key on its rim in light, and the pulse on the pulse's own curve, with its albedo and hue untouched", () => {
    const materials = createMaterials();
    const colour = materials.pin.material.color.getHexString();
    for (const strength of [0, 0.165, 0.5, 0.661, 1]) {
      applyFinish(materials, POSES.sealed, { ...mid, sealPin: true, pulse: { strength } });
      expect(materials.pin.uniforms.uEdgeKey.value.toArray()).toEqual([SEAL_PIN_LOOK.catch * (1 + SEAL_PIN_LOOK.pulse * strength), SEAL_PIN_LOOK.away, 0, 0]);
      expect(materials.pin.material.color.getHexString()).toBe(colour);
      expect(materials.pin.uniforms.uFire.value).toBe(0);
    }
    // At rest the rim keeps its own catch, the still the strip starts and ends on.
    applyFinish(materials, POSES.sealed, { ...mid, sealPin: true });
    expect(materials.pin.uniforms.uEdgeKey.value.x).toBe(SEAL_PIN_LOOK.catch);
  });

  it("stands still in every frame of the sealed strip, its rim's catch rising and falling with the bars' pulse", () => {
    const state = dissolve(STOP, SEALED_STOP);
    const rig = buildDoorRig('mid');
    const at = (t: number) => {
      const pose = poseAt(state, t);
      const frame = dissolveFrame(pose, null);
      applyPose(rig, frame.pose, { ...mid, lighting: frame.lighting, chroma: frame.chroma, pulse: frame.pulse });
      return { pose, pin: rig.sealPin, geometry: rig.sealPin.geometry, place: [...rig.sealPin.position.toArray(), ...rig.sealPin.rotation.toArray(), ...rig.sealPin.scale.toArray()] };
    };
    const first = at(0);
    expect(first.place.slice(0, 3)).toEqual([0, BOLT.hinge.y, FRAME_FRONT_Z + BOLT.depth]);
    const catches: number[] = [];
    for (const t of [0, 25, 34, 50, 59, 67, 75, 84, 92, 100, 117, 150, 1200]) {
      const frame = at(t);
      expect(frame.pin.visible).toBe(true);
      expect(frame.geometry).toBe(first.geometry);
      expect(frame.place).toEqual(first.place);
      const strength = pulseAt(frame.pose.dissolve).strength;
      const x = rig.materials.pin.uniforms.uEdgeKey.value.x;
      expect(x).toBeCloseTo(SEAL_PIN_LOOK.catch * (1 + SEAL_PIN_LOOK.pulse * strength), 12);
      catches.push(x);
    }
    // The first frame, the last and the settled still are one picture; the peak is the pulse's.
    expect(catches[0]).toBe(catches[11]);
    expect(catches[11]).toBe(catches[12]);
    expect(Math.max(...catches)).toBeGreaterThan((catches[0] ?? 0) * 2);
  });
});
