/**
 * The door graph as it is drawn (spec sections 4.1 and 4.2): how many calls and triangles,
 * which meshes show, and that a pose only ever moves and toggles what was mounted at the start.
 */
import { describe, expect, it } from 'vitest';
import type { Mesh } from 'three';
import { STANCES } from '../contract/samples';
import { HELD, STOP, travel } from './fixture';
import { applyPose, buildDoorRig, hitPartOf, trianglesDrawn, visibleMeshes, type DoorRig } from './assembly';
import { setting as settingOf, standing } from './fixture';
import { poseAt } from './poses';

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
  it('stands behind the opening leaves until they are seated, and is gone at rest', () => {
    for (const t of [20, 100, 158, 200]) expect(shown(t, true)).toBe(true);
    for (const t of [375, 500, 900, 1200]) expect(shown(t, true)).toBe(false);
    for (const t of [100, 158]) expect(shown(t, false)).toBe(false);
    expect(shown(100, true) && poseAt(stop, 100).leafDeg > 44).toBe(true);
  });

  it('is drawn with the backdrop material, so it compiles nothing, and casts no shadow', () => {
    const rig = buildDoorRig('high');
    expect(rig.backing.material).toBe(rig.backdrop.material);
    expect([rig.backing.castShadow, rig.backing.receiveShadow]).toEqual([false, false]);
  });
});

describe('the scene as drawn', () => {
  it('draws at rest in at most 18 calls and about 10,500 triangles', () => {
    const { rig } = posed(setting(STANCES.rest));
    expect(visibleMeshes(rig).length).toBeLessThanOrEqual(18);
    expect(trianglesDrawn(rig)).toBeLessThanOrEqual(10_500 * 1.15);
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

describe('what a pointer can hit', () => {
  it('lets rays reach the three roundels and the token, and nothing else', () => {
    const rig = buildDoorRig('mid');
    const hits = rig.meshes.map((mesh) => hitPartOf(mesh)).filter((hit) => hit !== null);
    expect(hits).toEqual(
      expect.arrayContaining([
        { kind: 'roundel', check: 'food' },
        { kind: 'roundel', check: 'prayer' },
        { kind: 'roundel', check: 'qibla' },
        { kind: 'token' },
      ]),
    );
    // Two token meshes, the draft and the signed one, and three roundels.
    expect(hits.length).toBe(5);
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
