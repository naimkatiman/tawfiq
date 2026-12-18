/**
 * The door graph as it is drawn (spec sections 4.1 and 4.2): how many calls and triangles,
 * which meshes show, and that a pose only ever moves and toggles what was mounted at the start.
 */
import { describe, expect, it } from 'vitest';
import { Color, type Mesh, type PerspectiveCamera, Vector3 } from 'three';
import type { DoorSetting, DoorState } from '../contract';
import { STANCES } from '../contract/samples';
import { MODELS } from '../contract/samples.models';
import { HELD, LOOKING, PROCEED, SEALED_STOP, STOP, dissolve, travel } from './fixture';
import { applyPose, buildDoorRig, hitPartOf, touchedAt, trianglesDrawn, visibleMeshes, type DoorRig } from './assembly';
import { setting as settingOf, standing } from './fixture';
import { dissolveFrame } from './dissolve';
import type { Touched } from './hand';
import { settledPose } from './plan';
import { poseAt } from './poses';
import { BOLT, DOORWAY, FEED_SHADE, FRAME_FRONT_Z, GROUND, LEAF_PIVOT, TOKEN_PROUD, VIEWS } from './dims';
import { feedShadeOutlines, floorCastAt, groundAlphaAt } from './geometry.stage';
import { makeCamera } from './layout';
import { DIAL_GROUND, ESTIMATE_BEYOND, FLOOR_CAST, FLOOR_KEY, FLOOR_NEAR, FLOOR_TONE, PALETTE } from './look';
import { HAND, LEAF_MAX_DEG } from './motion';

const setting = (...args: Parameters<typeof settingOf>) => standing(settingOf(...args));
const mid = { tier: 'mid', cameraBehind: false, pressed: null } as const;
const posed = (state: ReturnType<typeof setting>): { readonly rig: DoorRig; readonly pose: ReturnType<typeof poseAt> } => {
  const rig = buildDoorRig('mid');
  const pose = poseAt(state, 0);
  applyPose(rig, pose, mid);
  return { rig, pose };
};

// Round 14, lead decision: the leaves open before a stop's slam, and the seam between them never shows
// the camera behind (dims BACKING). Round 16: restored with the arc, to 48 degrees.
describe('the dark behind the doorway as a stop opens over a camera image', () => {
  const stop = travel(HELD, STOP);
  const shown = (tMs: number, cameraBehind: boolean): boolean => {
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(stop, tMs), { ...mid, cameraBehind });
    return rig.backing.visible;
  };

  // Round 19: the leaves are seated by about 320, before the bars move, and the dark goes with them.
  // Round 23: a shudder of about 10 degrees, seated by about 200. Round 25: round 22's open to about 60 again (motion.ts `MOVES.openDeg`).
  it('stands behind the opening leaves until they are seated, and is gone at rest', () => {
    for (const t of [20, 100, 158, 200]) expect(shown(t, true)).toBe(true);
    for (const t of [375, 500, 900, 1200]) expect(shown(t, true)).toBe(false);
    for (const t of [100, 158]) expect(shown(t, false)).toBe(false);
    expect(shown(100, true) && poseAt(stop, 100).leafDeg > 44).toBe(true);
  });

  it('is drawn with the backdrop material, so it compiles nothing, and casts no shadow', () => {
    const rig = buildDoorRig('high');
    expect(rig.backing.material).toBe(rig.materials.backdrop);
    expect([rig.backing.castShadow, rig.backing.receiveShadow]).toEqual([false, false]);
  });
});

// Round 21, lead decision: the camera image sits behind the frame (r20 S02, S04: "a flat pasted texture inside the arch").
describe('the shade round the opening over a camera image', () => {
  const shade = (state: ReturnType<typeof standing>, cameraBehind: boolean): DoorRig => {
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(state, 2000), { ...mid, cameraBehind });
    return rig;
  };

  it('stands only over a camera image with the leaves open, in the spill program, and casts no shadow', () => {
    expect(shade(standing(LOOKING), true).feedShade.visible).toBe(true);
    expect(shade(standing(LOOKING), false).feedShade.visible).toBe(false);
    expect(shade(setting(STANCES.shut), true).feedShade.visible).toBe(false);
    const rig = buildDoorRig('high');
    expect([rig.feedShade.castShadow, rig.feedShade.receiveShadow]).toEqual([false, false]);
    expect(rig.materials.feedShade.map).toBe(rig.materials.spill.map);
    // Over a camera image the rest pose still draws at most the 18 calls of the Ink stage.
    expect(visibleMeshes(shade(standing(LOOKING), true)).length).toBeLessThanOrEqual(18);
  });

  // Round 22, lead decision: a soft vignette, deepest at the edge and falling slowly inward (r21 S02, S04).
  it('darkens from its edge inward as a vignette, fast near the edge and slow further in, and follows the open leaves in', () => {
    const looking = shade(standing(LOOKING), true).feedShade.userData.edge as number;
    const proceed = shade(setting(STANCES.proceed), true).feedShade.userData.edge as number;
    expect(looking).toBeLessThanOrEqual(DOORWAY.halfWidth);
    expect(proceed).toBeLessThan(looking);
    // Its outlines step in from the apron to the clear middle, none past the opening's edge but the apron.
    const reach = feedShadeOutlines(proceed).map((outline) => Math.max(...outline.map((point) => point.x)));
    expect(reach.every((x, i, all) => i === 0 || x < (all[i - 1] ?? 0))).toBe(true);
    expect(reach[1]).toBeCloseTo(proceed, 9);
    const rings = FEED_SHADE.rings;
    expect(reach.at(-1)).toBeCloseTo(proceed + (rings.at(-1)?.by ?? 0), 9);
    // Alpha falls monotonically to nothing, and each band loses less per unit of depth than the one before it.
    const inner = rings.slice(1);
    const slopes = inner.slice(1).map((ring, i) => ((inner[i]?.alpha ?? 0) - ring.alpha) / ((inner[i]?.by ?? 0) - ring.by));
    expect(inner.at(-1)?.alpha).toBe(0);
    expect(slopes.every((slope, i) => slope > 0 && (i === 0 || slope <= (slopes[i - 1] ?? 0)))).toBe(true);
    // The clear middle keeps about half the opening.
    expect(-(rings.at(-1)?.by ?? 0) / DOORWAY.halfWidth).toBeLessThan(0.6);
  });
});

// Round 21, lead decision: a floor plane, not a lit pool round the plinth (r20: "a halo"). Round 30, lead decision: a
// floor that is seen, opaque and darker, gone to the Ink well inside the canvas, with a shadow cast on it away from the key.
describe('the floor plane', () => {
  it('falls to the Ink behind the plinth from the standard view and draws in to the pool on the dial', () => {
    expect(groundAlphaAt(1.6, -2)).toBeGreaterThan(0.2);
    expect(groundAlphaAt(1.6, -4)).toBe(0);
    expect(groundAlphaAt(0, -4.1, 1)).toBe(0);
    // Behind the door, seen only through the doorway, the round 21 plane's light stays (dims `GROUND.throughDoorway`).
    expect(groundAlphaAt(0, -8)).toBeGreaterThan(0);
    expect(groundAlphaAt(0, -4)).toBeGreaterThan(groundAlphaAt(0, -8));
    expect(groundAlphaAt(0, -8)).toBeLessThanOrEqual(GROUND.throughDoorway.share);
    expect(groundAlphaAt(GROUND.throughDoorway.halfX + GROUND.throughDoorway.edge, -8)).toBe(0);
    expect(groundAlphaAt(0, -8, 1)).toBe(0);
    // Gone before the grid ends, every way.
    expect(groundAlphaAt(GROUND.halfWidth, 0)).toBe(0);
    expect(groundAlphaAt(GROUND.halfWidth, 0, 1)).toBe(0);
    expect(groundAlphaAt(0, GROUND.back)).toBe(0);
    expect(groundAlphaAt(0, GROUND.back, 1)).toBe(0);
  });

  // Round 31, lead decision: an ellipse round the plinth as the camera sees it (dims `GROUND.pool`), never a band.
  it('is an ellipse from the standard view: its rim bends back toward the plinth away from the centre line', () => {
    /** Where the floor has fallen to half, walking from the plinth along z at `x`, toward (+1) or away from (-1) the viewer. */
    const half = (x: number, from: number, way: 1 | -1): number => {
      let z = from;
      while (groundAlphaAt(x, z) > 0.5) z += way * 0.005;
      return z;
    };
    // Cook round 43: a rounder square in front (dims `GROUND.pool.power`), so the bend shows further out.
    const front = [0, 0.6, 1.2].map((x) => half(x, 0.6, 1));
    for (let i = 1; i < front.length; i += 1) expect(front[i]).toBeLessThan(front[i - 1] ?? Number.NaN);
    // Behind, outside the band the doorway sees.
    const behind = [1.3, 1.45, 1.6].map((x) => half(x, -0.65, -1));
    for (let i = 1; i < behind.length; i += 1) expect(behind[i]).toBeGreaterThan(behind[i - 1] ?? Number.NaN);
    // In front of the plinth's front corners, where the canvas side is, it has gone to the Ink.
    expect(groundAlphaAt(1.68, 0.6)).toBe(0);
    expect(groundAlphaAt(0, GROUND.frontTo)).toBe(0);
  });

  it('is laid whole in a neutral grey from the standard view and is the darker dial ground there', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(setting(STANCES.rest), 0), mid);
    const { color, opacity } = rig.materials.ground;
    expect(opacity).toBe(1);
    expect(color.getHexString()).toBe(new Color(FLOOR_TONE.color).getHexString());
    // Value only: no channel more than 3 levels from another in sRGB.
    const [r, g, b] = [color.r, color.g, color.b].map((c) => Math.round(new Color(c, c, c).convertLinearToSRGB().r * 255));
    expect(Math.max(r ?? 0, g ?? 0, b ?? 0) - Math.min(r ?? 0, g ?? 0, b ?? 0)).toBeLessThanOrEqual(3);
    applyPose(rig, poseAt(setting({ pose: 'dial', deltaDeg: 0, hint: false }), 3000), mid);
    expect(rig.materials.ground.opacity).toBe(1);
    expect(rig.materials.ground.color.getHexString()).toBe(new Color(PALETTE.ground).multiplyScalar(DIAL_GROUND.ground).getHexString());
  });

  it('carries a shadow cast back and to the right, away from the key, and none on the dial', () => {
    // Behind the door, right of it, in its shadow; the mirror point on the left is lit, and so is the floor in front.
    expect(floorCastAt(1.6, -2)).toBeGreaterThan(0.5);
    expect(floorCastAt(-1.6, -2)).toBe(0);
    expect(floorCastAt(0, 1)).toBe(0);
    const rig = buildDoorRig('mid');
    const values = (): readonly number[] => {
      const color = rig.ground.geometry.getAttribute('color');
      return Array.from({ length: color.count }, (_, i) => color.getX(i));
    };
    applyPose(rig, poseAt(setting(STANCES.rest), 0), mid);
    expect(Math.min(...values())).toBeCloseTo(1 - FLOOR_CAST.strength, 1);
    // Neutral: each vertex takes value only.
    const color = rig.ground.geometry.getAttribute('color');
    for (let i = 0; i < color.count; i += 1) expect(color.getY(i)).toBe(color.getX(i));
    applyPose(rig, poseAt(setting({ pose: 'dial', deltaDeg: 0, hint: false }), 3000), mid);
    expect(Math.min(...values())).toBe(1);
    expect(Math.max(...values())).toBe(1);
  });

  // Round 35, lead decision: the contact shadow falls into a floor (r34 S01: "a faint smudge on flat black").
  it('holds the floor under the whole plinth front, a step lighter there, and nowhere else lighter', () => {
    // Whole at the foot across the front, still most of the way at the end of the shadow's band (about 13 px out).
    for (const x of [0, 0.43, 0.83]) expect(groundAlphaAt(x, 0.6)).toBeGreaterThan(0.85);
    expect(groundAlphaAt(0, 0.85)).toBeGreaterThan(0.7);
    expect(groundAlphaAt(0.83, 0.72)).toBeGreaterThan(0.5);
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(setting(STANCES.rest), 0), mid);
    const color = rig.ground.geometry.getAttribute('color');
    const position = rig.ground.geometry.getAttribute('position');
    for (let i = 0; i < color.count; i += 1) {
      const [x, z, value] = [position.getX(i), position.getZ(i), color.getX(i)];
      const cast = 1 - FLOOR_CAST.strength * floorCastAt(x, z);
      // Cook round 43: beside the plinth, out past `FLOOR_NEAR.outer`, and toward the front, the floor is lifted by `FLOOR_NEAR.lift`.
      const near = Math.abs(x) >= FLOOR_NEAR.outer && z >= FLOOR_NEAR.to ? 1 + FLOOR_NEAR.lift : Math.abs(x) <= FLOOR_NEAR.inner || z <= FLOOR_NEAR.from ? 1 : null;
      if (near === null) continue;
      // In front of the plinth's foot row the floor's value, cast shadow and all, is lifted by the whole of `FLOOR_KEY.lift`.
      if (z > FLOOR_KEY.to + 0.01) expect(value).toBeCloseTo(cast * (1 + FLOOR_KEY.lift) * near, 5);
      // Behind its front half nothing is lifted but the floor beside the plinth, so the floor the doorway sees (G17) keeps its value.
      if (z <= FLOOR_KEY.from) expect(value).toBeCloseTo(cast * near, 5);
    }
  });

  // Cook round 43: the source view (S08), far back above the sheet, keeps the round 31 floor: no lift beside the plinth.
  it('keeps the round 31 ellipse and no lift beside the plinth on the source view', () => {
    expect(groundAlphaAt(1.3, 0.6, 0, 1)).toBeLessThan(0.1);
    expect(groundAlphaAt(1.3, 0.6)).toBeGreaterThan(0.4);
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(setting(STANCES.rest, { view: 'source' }), 3000), mid);
    const color = rig.ground.geometry.getAttribute('color');
    const position = rig.ground.geometry.getAttribute('position');
    for (let i = 0; i < color.count; i += 1) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      if (z > FLOOR_KEY.from) continue;
      expect(color.getX(i)).toBeCloseTo(1 - FLOOR_CAST.strength * floorCastAt(x, z), 5);
    }
  });

  it('takes the mapped shadow of the Sun from the dial view only', () => {
    const rig = buildDoorRig('high');
    const high = { ...mid, tier: 'high' } as const;
    applyPose(rig, poseAt(setting(STANCES.rest), 0), high);
    expect(rig.ground.receiveShadow).toBe(false);
    applyPose(rig, poseAt(setting({ pose: 'dial', deltaDeg: 0, hint: false }), 3000), high);
    expect(rig.ground.receiveShadow).toBe(true);
    applyPose(rig, poseAt(setting({ pose: 'dial', deltaDeg: 0, hint: false }), 3000), mid);
    expect(rig.ground.receiveShadow).toBe(false);
  });

  it('lies under a stop over a camera still as its glaze comes in, never over a looking or proceeding door', () => {
    const overCamera = { ...mid, cameraBehind: true } as const;
    const posedOver = (state: Parameters<typeof poseAt>[0], tMs: number): DoorRig => {
      const rig = buildDoorRig('mid');
      applyPose(rig, poseAt(state, tMs), overCamera);
      return rig;
    };
    const stop = travel(HELD, STOP);
    expect(posedOver(stop, 0).ground.visible).toBe(false);
    const landed = posedOver(stop, 1200);
    expect(landed.ground.visible).toBe(true);
    expect(landed.materials.ground.opacity).toBe(1);
    const firing = posedOver(stop, 500);
    expect(firing.materials.ground.opacity).toBeGreaterThan(0);
    expect(firing.materials.ground.opacity).toBeLessThan(1);
    expect(posedOver(standing(LOOKING), 1200).ground.visible).toBe(false);
    expect(posedOver(standing(settingOf(STANCES.proceed, { backing: 'camera' })), 1200).ground.visible).toBe(false);
  });
});

describe('the scene as drawn', () => {
  it('draws at rest in at most 18 calls and about 10,500 triangles', () => {
    const { rig } = posed(setting(STANCES.rest));
    expect(visibleMeshes(rig).length).toBeLessThanOrEqual(18);
    expect(trianglesDrawn(rig)).toBeLessThanOrEqual(10_500 * 1.15);
  });

  // Round 27: the dial ring and the sealed pin are never drawn in one frame (the geometry budget counts the larger).
  it('never draws the dial ring and the sealed pin together', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(setting({ pose: 'dial', deltaDeg: 40, hint: false }), 3000), mid);
    expect(rig.dialRing.visible).toBe(true);
    expect(rig.sealPin.visible).toBe(false);
    const sealed = buildDoorRig('mid');
    applyPose(sealed, poseAt(standing(SEALED_STOP), 1200), mid);
    expect(sealed.sealPin.visible).toBe(true);
    expect(sealed.dialRing.visible).toBe(false);
  });

  it('mounts every mesh from the first frame and only ever toggles visibility', () => {
    const { rig } = posed(setting(STANCES.rest));
    const before = rig.meshes.map((mesh) => mesh.uuid);
    for (const stance of Object.values(STANCES)) {
      applyPose(rig, poseAt(setting(stance, { steps: { count: 4, hollow: true }, token: 'solid' }), 0), { tier: 'mid', cameraBehind: false, pressed: null });
    }
    const after: string[] = [];
    rig.root.traverse((object) => {
      if ((object as Mesh).isMesh) after.push(object.uuid);
    });
    expect(after.sort()).toEqual([...before].sort());
  });

  it('hides the ground and the light through the doorway when a camera image is behind', () => {
    const rig = buildDoorRig('mid');
    const proceed = poseAt(setting(STANCES.proceed), 0);
    applyPose(rig, proceed, { tier: 'mid', cameraBehind: false, pressed: null });
    expect([rig.ground.visible, rig.beyond.visible, rig.spill.visible]).toEqual([true, true, true]);
    applyPose(rig, proceed, { tier: 'mid', cameraBehind: true, pressed: null });
    expect([rig.ground.visible, rig.beyond.visible, rig.spill.visible]).toEqual([false, false, false]);
    expect(rig.blob.visible).toBe(true);
  });

  it('shows the hollow token as a draft and the solid one once signed, never both', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(setting(STANCES.rest), 0), { tier: 'mid', cameraBehind: false, pressed: null });
    expect([rig.tokens.hollow.visible, rig.tokens.solid.visible]).toEqual([true, false]);
    applyPose(rig, poseAt(setting(STANCES.rest, { token: 'solid' }), 0), { tier: 'mid', cameraBehind: false, pressed: null });
    expect([rig.tokens.hollow.visible, rig.tokens.solid.visible]).toEqual([false, true]);
  });

  it('draws nothing at all when the pose is not visible', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, poseAt(setting(STANCES.rest, { visible: false }), 0), { tier: 'mid', cameraBehind: false, pressed: null });
    expect(visibleMeshes(rig)).toEqual([]);
  });

  it('turns the door and plinth together with the reading, and the contact shadow with them', () => {
    const { rig, pose } = posed(setting({ pose: 'dial', deltaDeg: 40, hint: false }));
    expect(rig.turn.rotation.y).toBeCloseTo((-40 * Math.PI) / 180, 9);
    expect(rig.turn.rotation.y).toBe(pose.yawRad);
    expect(rig.shadowTurn.rotation.y).toBe(pose.yawRad);
  });

  it('seats a pressed roundel 0.03 nearer the plinth and no further, whichever of the state and the thumb asks', () => {
    const rig = buildDoorRig('mid');
    const rest = poseAt(setting(STANCES.rest), 0);
    applyPose(rig, rest, { tier: 'mid', cameraBehind: false, pressed: null });
    const proud = rig.roundels.food.position.z;
    applyPose(rig, rest, { tier: 'mid', cameraBehind: false, pressed: { check: 'food', travel: -0.03 } });
    expect(proud - rig.roundels.food.position.z).toBeCloseTo(0.03, 9);
    applyPose(rig, poseAt(setting(STANCES.rest, { roundel: 'food' }), 0), { tier: 'mid', cameraBehind: false, pressed: { check: 'food', travel: -0.01 } });
    expect(proud - rig.roundels.food.position.z).toBeCloseTo(0.03, 9);
    expect(rig.roundels.prayer.position.z).toBe(proud);
  });
});

// Cook round 56: the open doorway of a proceed over a scanned still (S04) shows the round 49 corridor, not the still.
const SCANNED: DoorSetting = (({ from: _from, arrival: _arrival, ...rest }: DoorState): DoorSetting => rest)(MODELS.S04.door);
const ON_FLOOR: DoorSetting = { ...SCANNED, backing: 'ink', corridor: false };
/** The same door seen from the source view over the slab, on its floor, as S08 stands it. */
const IN_SOURCE: DoorSetting = { ...ON_FLOOR, view: 'source' };
const scannedAt = (state: DoorState, tMs = 5000, cameraBehind = false): DoorRig => {
  const rig = buildDoorRig('high');
  applyPose(rig, poseAt(state, tMs), { tier: 'high', cameraBehind, pressed: null });
  return rig;
};
const roundelLightOf = (rig: DoorRig): number => rig.materials.roundels.food.uniforms.uDoorLight.value.y;
/** What the doorway and the threshold show on one frame: the spill, the light beyond and the food roundel's light. */
const lightOf = (rig: DoorRig): readonly number[] => [rig.spill.visible ? rig.materials.spill.opacity : 0, rig.beyond.visible ? rig.materials.beyond.opacity : 0, roundelLightOf(rig)];
/** The largest change of each from one 60 Hz frame to the next, the standing door it leaves included. */
function largestStep(from: DoorSetting, to: DoorSetting, arrival: 'travel' | 'dissolve'): readonly number[] {
  const state: DoorState = { ...to, from, arrival };
  const rig = buildDoorRig('high');
  let last = lightOf(scannedAt(standing(from), 0));
  let largest = [0, 0, 0];
  for (let t = 0; t <= 900; t += 1000 / 60) {
    const frame = dissolveFrame(poseAt(state, t), arrival === 'dissolve' ? settledPose(from) : null);
    applyPose(rig, frame.pose, { tier: 'high', cameraBehind: false, pressed: null, lighting: frame.lighting, chroma: frame.chroma });
    const now = lightOf(rig);
    largest = largest.map((value, i) => Math.max(value, Math.abs((now[i] ?? 0) - (last[i] ?? 0))));
    last = now;
  }
  return largest;
}

describe('a proceed over a scanned still', () => {
  it('shows the corridor at a proceed whole light though unfired, on no floor and with no shade round the opening', () => {
    expect([SCANNED.stance, SCANNED.backing, SCANNED.corridor]).toEqual([{ pose: 'proceed', fired: false, light: true }, 'camera', true]);
    const rig = scannedAt(standing(SCANNED));
    expect([rig.beyond.visible, rig.ground.visible, rig.feedShade.visible, rig.backing.visible]).toEqual([true, false, false, false]);
    expect(rig.materials.beyond.opacity).toBe(1);
    // The same unfired door with no corridor keeps the estimate's step under the proceed's light (look.ts `ESTIMATE_BEYOND`).
    expect(scannedAt(standing(ON_FLOOR)).materials.beyond.opacity).toBeCloseTo(ESTIMATE_BEYOND, 10);
  });

  it('lays no spill on the threshold, where the same door with no corridor does', () => {
    expect(scannedAt(standing(SCANNED)).spill.visible).toBe(false);
    expect(scannedAt(standing(ON_FLOOR)).spill.visible).toBe(true);
  });

  it('does not step the roundels back for its light, where an unfired door with no corridor does', () => {
    const unlit = scannedAt(standing({ ...SCANNED, stance: { pose: 'proceed', fired: false, light: false } }));
    expect(roundelLightOf(scannedAt(standing(SCANNED)))).toBe(roundelLightOf(unlit));
    expect(roundelLightOf(scannedAt(standing(ON_FLOOR)))).toBeLessThan(roundelLightOf(scannedAt(standing(SCANNED))));
  });

  it('opens on nothing while the still itself is behind it: no corridor, no spill, no floor', () => {
    const rig = scannedAt(standing(SCANNED), 5000, true);
    expect([rig.beyond.visible, rig.spill.visible, rig.ground.visible]).toEqual([false, false, false]);
  });

  it('draws at rest in at most 18 calls and about 10,500 triangles', () => {
    const rig = scannedAt(standing(SCANNED));
    expect(visibleMeshes(rig).length).toBeLessThanOrEqual(18);
    expect(trianglesDrawn(rig)).toBeLessThanOrEqual(10_500 * 1.15);
  });

  // The verify of round 56 measured a one-frame pop leaving S04 (sill 0.05 to 0.29): the end setting's floor turned the corridor off.
  it('leaves for Home with the corridor fading out as it is: no spill and no roundel step on any frame', () => {
    const home = settingOf(STANCES.rest);
    for (const arrival of ['travel', 'dissolve'] as const) {
      const [spill, beyond, roundel] = largestStep(SCANNED, home, arrival);
      expect([spill, roundel], arrival).toEqual([0, 0]);
      expect(beyond, arrival).toBeLessThan(arrival === 'travel' ? 0.06 : 0.37);
    }
  });

  it('turns into the lit source view and back over the light run, never in one frame', () => {
    for (const [from, to] of [[SCANNED, IN_SOURCE], [IN_SOURCE, SCANNED]] as const) {
      const [spill, beyond, roundel] = largestStep(from, to, 'travel');
      expect(spill).toBeGreaterThan(0);
      expect(spill).toBeLessThan(0.11);
      expect(beyond).toBeLessThan(0.025);
      expect(roundel).toBeLessThan(0.011);
    }
  });

  it('carries the corridor as a share of the light, which never outruns the light beyond', () => {
    for (const state of [travel(SCANNED, IN_SOURCE), travel(IN_SOURCE, SCANNED), travel(SCANNED, settingOf(STANCES.rest)), travel(HELD, SCANNED)]) {
      for (let t = 0; t <= 900; t += 25) {
        const pose = poseAt(state, t);
        expect(pose.corridor).toBeGreaterThanOrEqual(0);
        expect(pose.corridor).toBeLessThanOrEqual(pose.beyond + 1e-12);
      }
    }
  });
});

describe('what a pointer can hit', () => {
  it('lets rays reach the four roundels and the token, and nothing else', () => {
    const rig = buildDoorRig('mid');
    const hits = rig.meshes.map((mesh) => hitPartOf(mesh)).filter((hit) => hit !== null);
    expect(hits).toEqual(
      expect.arrayContaining([
        { kind: 'roundel', check: 'food' },
        { kind: 'roundel', check: 'prayer' },
        { kind: 'roundel', check: 'qibla' },
        { kind: 'roundel', check: 'daily' },
        { kind: 'token' },
      ]),
    );
    // Two token meshes, the draft and the signed one, and four roundels.
    expect(hits.length).toBe(6);
  });

  it('reads a part only from a tag it wrote itself', () => {
    const rig = buildDoorRig('mid');
    const frame = rig.root.getObjectByName('frame') as Mesh;
    expect(hitPartOf(frame)).toBeNull();
    frame.userData.hitPart = { kind: 'roundel', check: 'wudu' };
    expect(hitPartOf(frame)).toBeNull();
    frame.userData.hitPart = 'token';
    expect(hitPartOf(frame)).toBeNull();
  });

  it('casts and takes mapped shadows on the High tier only, and never on the flat unlit surfaces', () => {
    const high = buildDoorRig('high');
    const frame = high.root.getObjectByName('frame') as Mesh;
    expect([frame.castShadow, frame.receiveShadow, high.ground.receiveShadow, high.ground.castShadow]).toEqual([true, true, true, false]);
    expect([high.beyond.castShadow, high.spill.receiveShadow, high.blob.castShadow]).toEqual([false, false, false]);
    for (const mesh of buildDoorRig('mid').meshes) expect([mesh.castShadow, mesh.receiveShadow]).toEqual([false, false]);
  });
});

// Round 26, lead decision: the sealed repeat carries one static porcelain pin through the meeting bars.
const pinRig = (state: Parameters<typeof poseAt>[0], tMs: number): DoorRig => {
  const rig = buildDoorRig('mid');
  applyPose(rig, poseAt(state, tMs), mid);
  return rig;
};

describe('the sealed pin', () => {
  const sealed = dissolve(STOP, SEALED_STOP);

  it('stands on a sealed stop from the first frame of its dissolve to rest, and nowhere else', () => {
    for (const t of [0, 25, 75, 150, 1200]) expect(pinRig(sealed, t).sealPin.visible).toBe(true);
    for (const t of [0, 500, 1200]) expect(pinRig(travel(HELD, STOP), t).sealPin.visible).toBe(false);
    expect(pinRig(setting(STANCES.rest), 0).sealPin.visible).toBe(false);
    expect(pinRig(dissolve(PROCEED, settingOf(STANCES.proceed, { form: 'sealed' })), 1200).sealPin.visible).toBe(false);
  });

  it('sits on the bars where they meet, never moves, and is porcelain with no hue', () => {
    const rig = pinRig(sealed, 1200);
    expect(rig.sealPin.position.toArray()).toEqual([0, BOLT.hinge.y, FRAME_FRONT_Z + BOLT.depth]);
    expect(rig.sealPin.parent).toBe(rig.door);
    const material = rig.materials.pin;
    expect(material.uniforms.uFire.value).toBe(0);
    expect(material.material.color.r).toBeCloseTo(material.material.color.g, 6);
    expect(material.material.color.g).toBeCloseTo(material.material.color.b, 6);
    // Its contact shade lies on the bars; a live stop's bars carry none.
    expect(rig.materials.bolts.uniforms.uTokenShade.value.x).toBeGreaterThan(0);
    expect(pinRig(travel(HELD, STOP), 1200).materials.bolts.uniforms.uTokenShade.value.x).toBe(0);
  });

  it('costs one draw call and no program of its own', () => {
    const live = pinRig(travel(settingOf(STANCES.held), settingOf(STANCES.stop)), 1200);
    const rig = pinRig(sealed, 1200);
    expect(visibleMeshes(rig).length).toBe(visibleMeshes(live).length + 1);
    expect(trianglesDrawn(rig)).toBeLessThanOrEqual(10_500 * 1.15);
    expect(rig.materials.pin.material.customProgramCacheKey()).toBe(rig.materials.bolts.material.customProgramCacheKey());
  });

  // Round 31 (r30 strip-sealed: "the floor glow differs between frames; lock the floor light"): the floor under a sealed
  // repeat never follows its pulse, its dissolve or `pose.fire`, over the Ink or over a camera image.
  it('lays the same floor on every frame of the sealed strip', { timeout: 30_000 }, () => {
    const strip = [0, 25, 34, 50, 59, 67, 75, 84, 92, 100, 117, 150, 1200];
    for (const cameraBehind of [false, true]) {
      for (const state of [sealed, standing(SEALED_STOP), dissolve(STOP, settingOf(STANCES.stop, { form: 'sealed', backing: 'camera' }))]) {
        // One door for the whole strip, posed frame after frame as the stage poses it.
        const rig = buildDoorRig('mid');
        const floorAt = (t: number): string => {
          applyPose(rig, poseAt(state, t), { ...mid, cameraBehind });
          const { visible, scale } = rig.ground;
          const { opacity, color } = rig.materials.ground;
          const values = Array.from(rig.ground.geometry.getAttribute('color').array);
          return JSON.stringify({ visible, scale: scale.toArray(), opacity, color: color.getHexString(), values });
        };
        const first = floorAt(0);
        for (const t of strip) expect(floorAt(t)).toBe(first);
      }
    }
  });
});

// Round 26, lead decision: on a question the token stands proud along the door's facing, and nothing else of it changes.
describe('the proud token', () => {
  it('moves only along the facing, and lays its shade on the crown', () => {
    const rig = buildDoorRig('mid');
    const pose = poseAt(setting(STANCES.held), 0);
    applyPose(rig, pose, mid);
    const seated = { position: rig.tokens.hollow.position.toArray(), rotation: rig.tokens.hollow.rotation.toArray(), scale: rig.tokens.hollow.scale.toArray() };
    const crown = rig.materials.door.uniforms.uTokenShade.value.x;
    applyPose(rig, pose, { ...mid, tokenProud: 1 });
    expect(rig.tokens.hollow.position.toArray()).toEqual([seated.position[0], seated.position[1], (seated.position[2] ?? 0) + TOKEN_PROUD.forward]);
    expect(rig.tokens.hollow.rotation.toArray()).toEqual(seated.rotation);
    expect(rig.tokens.hollow.scale.toArray()).toEqual(seated.scale);
    expect(crown).toBe(0);
    expect(rig.materials.door.uniforms.uTokenShade.value.x).toBeGreaterThan(0);
    expect(rig.materials.token.uniforms.uFire.value).toBe(0);
  });
});

// The door under a hand (hand.ts): what a finger is on, and what the hand's turn and push do to the graph.
describe('the door under a hand', () => {
  const DEG = Math.PI / 180;
  const atRest = poseAt(setting(STANCES.rest), 0);
  const stand = (hand: Parameters<typeof applyPose>[2]['hand'] = null): { readonly rig: DoorRig; readonly camera: PerspectiveCamera } => {
    const rig = buildDoorRig('mid');
    applyPose(rig, atRest, { ...mid, hand });
    rig.root.updateMatrixWorld(true);
    const camera = makeCamera(VIEWS.standard);
    camera.updateMatrixWorld(true);
    return { rig, camera };
  };
  /** What a finger finds at a world point, seen from the standard view. */
  const touchedOn = (rig: DoorRig, camera: PerspectiveCamera, world: Vector3): Touched => {
    const seen = world.clone().project(camera);
    return touchedAt(rig, camera, seen.x, seen.y);
  };
  /** A point of the plane the leaves hinge in, given in the door's own space. */
  const onDoor = (rig: DoorRig, x: number, y: number): Vector3 => rig.door.localToWorld(new Vector3(x, y, LEAF_PIVOT.z));

  it('finds a roundel and the token as the controls they are, and never as a hold on the door', () => {
    const { rig, camera } = stand();
    for (const roundel of Object.values(rig.roundels)) expect(touchedOn(rig, camera, roundel.getWorldPosition(new Vector3()))).toEqual({ kind: 'control' });
    expect(rig.tokens.hollow.visible).toBe(true);
    expect(touchedOn(rig, camera, rig.tokens.hollow.getWorldPosition(new Vector3()))).toEqual({ kind: 'control' });
  });

  it('finds the leaf under a finger, and how far along it from the hinge', () => {
    const { rig, camera } = stand();
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? -1 : 1;
      const middle = touchedOn(rig, camera, onDoor(rig, sign * DOORWAY.halfWidth * 0.5, 1));
      expect(middle.kind === 'leaf' && middle.side).toBe(side);
      expect(middle.kind === 'leaf' ? middle.lever : Number.NaN).toBeCloseTo(0.5, 6);
      const byHinge = touchedOn(rig, camera, onDoor(rig, sign * DOORWAY.halfWidth * 0.95, 0.4));
      expect(byHinge.kind === 'leaf' ? byHinge.lever : Number.NaN).toBeCloseTo(0.05, 6);
    }
  });

  it('finds the same leaf at the same place when the door has been turned', () => {
    const { rig, camera } = stand({ yawRad: -HAND.turnRad, leafDeg: { left: 0, right: 0 } });
    const found = touchedOn(rig, camera, onDoor(rig, DOORWAY.halfWidth * 0.25, 1.2));
    expect(found.kind === 'leaf' && found.side).toBe('right');
    expect(found.kind === 'leaf' ? found.lever : Number.NaN).toBeCloseTo(0.75, 6);
  });

  it('takes the frame, the spandrels above the arch and the empty stage for the door itself', () => {
    const { rig, camera } = stand();
    expect(touchedOn(rig, camera, onDoor(rig, DOORWAY.halfWidth + 0.2, 1))).toEqual({ kind: 'door' });
    expect(touchedOn(rig, camera, onDoor(rig, DOORWAY.halfWidth * 0.98, DOORWAY.spring + DOORWAY.radius * 0.7))).toEqual({ kind: 'door' });
    expect(touchedOn(rig, camera, onDoor(rig, 0, -0.2))).toEqual({ kind: 'door' });
    expect(touchedAt(rig, camera, -0.97, 0.97)).toEqual({ kind: 'door' });
  });

  it('turns the door on its plinth and moves nothing that stands under it', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, atRest, mid);
    const under = (): string => JSON.stringify([rig.turn.rotation.toArray(), rig.root.rotation.toArray(), ...Object.values(rig.roundels).map((roundel) => [roundel.position.toArray(), roundel.rotation.toArray()])]);
    const before = under();
    applyPose(rig, atRest, { ...mid, hand: { yawRad: 0.25, leafDeg: { left: 0, right: 0 } } });
    expect(rig.door.rotation.y).toBe(0.25);
    expect(under()).toBe(before);
    expect(rig.leaves.left.rotation.y).toBe(atRest.leafDeg * DEG);
  });

  it('stands exactly as its pose says once the hand is gone', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, atRest, mid);
    const square = JSON.stringify([rig.door.rotation.toArray(), rig.leaves.left.rotation.toArray(), rig.leaves.right.rotation.toArray()]);
    applyPose(rig, atRest, { ...mid, hand: { yawRad: -0.2, leafDeg: { left: 4, right: 7 } } });
    applyPose(rig, atRest, { ...mid, hand: null });
    expect(JSON.stringify([rig.door.rotation.toArray(), rig.leaves.left.rotation.toArray(), rig.leaves.right.rotation.toArray()])).toBe(square);
  });

  it('pushes one leaf further open on its hinge, and never past its stop behind the jamb', () => {
    const rig = buildDoorRig('mid');
    applyPose(rig, atRest, { ...mid, hand: { yawRad: 0, leafDeg: { left: 0, right: HAND.pushDeg } } });
    expect(rig.leaves.right.rotation.y).toBeCloseTo(-(atRest.leafDeg + HAND.pushDeg) * DEG, 12);
    expect(rig.leaves.left.rotation.y).toBe(atRest.leafDeg * DEG);
    applyPose(rig, { ...atRest, leafDeg: LEAF_MAX_DEG - 1 }, { ...mid, hand: { yawRad: 0, leafDeg: { left: HAND.pushDeg, right: 0 } } });
    expect(rig.leaves.left.rotation.y).toBe(LEAF_MAX_DEG * DEG);
  });
});
