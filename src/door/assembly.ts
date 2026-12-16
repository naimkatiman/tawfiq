/**
 * The door as a graph of three objects, built once and then only posed: every mesh is mounted
 * from the first frame and switched with `visible`, so nothing is compiled or uploaded when a
 * verdict arrives (spec section 4.2). No React in this file: the same graph is posed by the
 * canvas and measured by the pixel gate.
 */
import { type BufferGeometry, type Camera, Color, type DirectionalLight, Group, type Material, Matrix4, Mesh, type Object3D, Raycaster, Vector2 } from 'three';
import { CHECKS, RAKAAT_COUNTS, type Check, type DoorPose, type RakaatCount } from '../contract';
import { ARM, ARM_REACH, ARM_SWING_DEG, BLOB, BOLT, DIAL_RING, DOOR_BASE_Y, DOORWAY, FEED_SHADE, FLOOR_SPILL, FRAME_BACK_Z, FRAME_FRONT_Z, GROUND, LEAF, LEAF_PIVOT, PLINTH_FRONT_Z, ROUNDEL, TOKEN, TOKEN_PROUD, type Arch, type View } from './dims';
import {
  buildArm,
  buildAstragal,
  buildBacking,
  buildBeyond,
  buildBlobQuad,
  buildBolt,
  buildSealPin,
  buildFeedShade,
  buildDialRing,
  turnDialPointer,
  buildFloorSpill,
  buildFrame,
  buildGround,
  buildLeaf,
  buildPlinth,
  buildRoundel,
  buildSpill,
  buildSteel,
  buildStars,
  buildSteps,
  stretchArm,
  buildToken,
  mirrorLeaf,
} from './geometry';
import { setBeyondRise, setFeedShade, setGroundRise } from './geometry.stage';
import { sourceShare } from './layout';
import { lightingOf, type Lighting } from './dissolve';
import { finishAt } from './glaze';
import { DIAL_GROUND, DIAL_LIGHT, FLOOR_TONE, DIAL_ROUNDELS, ENV_INTENSITY, ESTIMATE_BEYOND, PALETTE, ROUNDEL_LIGHT, SUN, TIERS, dialFacingOf, environmentOf, qiblaCueOf, type Tier } from './look';

const FLOOR_COLOR = new Color(FLOOR_TONE.color);
const DIAL_FLOOR_COLOR = new Color(PALETTE.ground).multiplyScalar(DIAL_GROUND.ground);
import type { HandOffsets, LeafSide } from './hand';
import { BOLT_DOWN_DEG, LEAF_MAX_DEG, MOVES } from './motion';

/** Round 26: the sealed pin stands only through bars that are down on their pins, to within this. */
const SEAL_PIN_SEATED_DEG = 0.5;
import { applyBoltCast, applyFinish, createMaterials, disposeMaterials, type DoorMaterials, type Pulse } from './materials';
import { buildSun, configureSun } from './rig';

const DEG_TO_RAD = Math.PI / 180;

/** Draw order of the see-through surfaces, back to front: they do not write depth. */
const ORDER = { backdrop: -5, ground: -4, dialRing: -3, blob: -2, floorSpill: -1, feedShade: 0, beyond: 1, spill: 2 } as const;

export interface DoorRig {
  readonly root: Group;
  /** Plinth and door: what turns with the qibla reading and tips for the hint. */
  readonly turn: Group;
  /** The contact shadow turns with the plinth but stays flat on the ground. */
  readonly shadowTurn: Group;
  /** Everything that stands on the plinth top. It is what dips on a stop's lock (round 23; a knock back in z until round 22). */
  readonly door: Group;
  readonly leaves: { readonly left: Group; readonly right: Group };
  readonly bolts: { readonly left: Group; readonly right: Group };
  readonly armPivot: Group;
  /** Cook round 57: the steel arm itself, whose bar runs out with the token (dims `ARM_REACH`). */
  readonly arm: Mesh;
  readonly tokens: { readonly hollow: Mesh; readonly solid: Mesh };
  /** Round 26: the porcelain pin through the meeting bars of a sealed stop (dims `SEAL_PIN`). */
  readonly sealPin: Mesh;
  readonly roundels: Readonly<Record<Check, Mesh>>;
  readonly steps: Readonly<Record<RakaatCount, Mesh>>;
  /** Round 14: Ink behind the doorway while a stop opens over a camera image (dims `BACKING`). Round 16: restored. */
  readonly backing: Mesh;
  /** Round 21: the shade round the opening over a camera image (dims `FEED_SHADE`), in door space. */
  readonly feedShade: Mesh;
  readonly ground: Mesh;
  /** Round 10: the ring on the floor on the dial, fixed to the world with its qibla mark toward the viewer. Cook round 53: a raised housing with a scale and a pointer on the door's heading (geometry.stage.ts `buildDialRing`). */
  readonly dialRing: Mesh;
  readonly blob: Mesh;
  readonly beyond: Mesh;
  readonly spill: Mesh;
  /** The light carried on past the plinth's front edge onto the floor: it turns with the plinth. */
  readonly floorSpill: Mesh;
  readonly sun: DirectionalLight;
  readonly materials: DoorMaterials;
  /** Every mesh, for shadow flags, counting and disposal. */
  readonly meshes: readonly Mesh[];
  /** How long the geometry took to build, logged at startup (G14). */
  readonly geometryMs: number;
}

/** The part of a mesh a pointer can hit. Only these take part in raycasting. */
export type HitPart = { readonly kind: 'roundel'; readonly check: Check } | { readonly kind: 'token' };

export function hitPartOf(object: Object3D): HitPart | null {
  const tagged: unknown = object.userData.hitPart;
  return isHitPart(tagged) ? tagged : null;
}

function isHitPart(value: unknown): value is HitPart {
  if (typeof value !== 'object' || value === null || !('kind' in value)) return false;
  return value.kind === 'token' || (value.kind === 'roundel' && 'check' in value && CHECKS.some((check) => check === value.check));
}

const ignoreRays = (): void => undefined;

/** What of the door a finger is on, for the hand (hand.ts): a control of its own, a leaf and how far along it, or anything else. */
export type Touched =
  /** A roundel or the token: the parts a pointer can hit (`HitPart`). */
  | { readonly kind: 'control' }
  /** `lever` runs from 0 at the leaf's hinge to 1 at its meeting edge. */
  | { readonly kind: 'leaf'; readonly side: LeafSide; readonly lever: number }
  | { readonly kind: 'door' };

/** Whether a point of the door plane, in door space, lies in the opening of an arch that stands on the plinth top. */
function insideArch(arch: Arch, x: number, y: number): boolean {
  if (y < 0 || Math.abs(x) > arch.halfWidth) return false;
  return y <= arch.spring || Math.hypot(Math.abs(x) + arch.centre, y - arch.spring) <= arch.radius;
}

/**
 * What stands under a point of the canvas, given in the camera's own -1 to 1 square. A roundel or a token that is
 * shown is found by its mesh, as a press finds it: no other mesh takes a ray (`part`). A leaf is found on the plane the leaves hinge in, inside the doorway, wherever the door has
 * been turned to: no ray is cast at the leaves' own triangles.
 */
export function touchedAt(rig: DoorRig, camera: Camera, x: number, y: number): Touched {
  const caster = new Raycaster();
  caster.setFromCamera(new Vector2(x, y), camera);
  if (caster.intersectObject(rig.root, true).some((hit) => hit.object.visible)) return { kind: 'control' };
  const ray = caster.ray.applyMatrix4(new Matrix4().copy(rig.door.matrixWorld).invert());
  const reach = (LEAF_PIVOT.z - ray.origin.z) / ray.direction.z;
  if (!Number.isFinite(reach) || reach <= 0) return { kind: 'door' };
  const [atX, atY] = [ray.origin.x + ray.direction.x * reach, ray.origin.y + ray.direction.y * reach];
  if (!insideArch(DOORWAY, atX, atY)) return { kind: 'door' };
  return { kind: 'leaf', side: atX < 0 ? 'left' : 'right', lever: 1 - Math.abs(atX) / DOORWAY.halfWidth };
}

function part(geometry: BufferGeometry, material: Material, name: string, hit: HitPart | null = null): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  if (hit === null) mesh.raycast = ignoreRays;
  else mesh.userData.hitPart = hit;
  return mesh;
}

function group(name: string, x: number, y: number, z: number, ...children: readonly Object3D[]): Group {
  const made = new Group();
  made.name = name;
  made.position.set(x, y, z);
  if (children.length > 0) made.add(...children);
  return made;
}

/** Builds the whole graph for a tier. Pure three objects: no renderer and no canvas is needed. */
export function buildDoorRig(tier: Tier): DoorRig {
  const materials = createMaterials();
  const door = materials.door.material;
  // Timed from here: the figure is for the geometry alone, which is what the 50 ms budget of the spec is about.
  const started = performance.now();

  const frame = part(buildFrame(), door, 'frame');
  const steel = part(buildSteel(), materials.steel, 'steel');
  const beyond = part(buildBeyond(), materials.beyond, 'beyond');

  const leafGeometry = buildLeaf();
  const starGeometry = buildStars();
  const { leaves: slate, stars: inlay } = materials;
  const left = group(
    'leaf-left',
    -LEAF_PIVOT.x,
    0,
    LEAF_PIVOT.z,
    part(leafGeometry, slate.material, 'leaf-left-mesh'),
    part(starGeometry, inlay.material, 'stars-left'),
    // Only the left leaf carries the astragal: it reaches under the right one when they shut.
    part(buildAstragal(), slate.material, 'astragal'),
  );
  const right = group(
    'leaf-right',
    LEAF_PIVOT.x,
    0,
    LEAF_PIVOT.z,
    part(mirrorLeaf(leafGeometry), slate.material, 'leaf-right-mesh'),
    part(mirrorLeaf(starGeometry), inlay.material, 'stars-right'),
  );
  // The second leaf is the first seen in a mirror. three turns the winding over for a mirrored mesh.
  right.scale.x = -1;

  const boltGeometry = buildBolt();
  const boltLeft = group('bolt-left', -BOLT.hinge.x, BOLT.hinge.y, FRAME_FRONT_Z, part(boltGeometry, materials.bolts.material, 'bolt-left-mesh'));
  // The right bolt is turned about its long axis, so its tongue is the back half and laps under the left one.
  const flipped = part(boltGeometry, materials.bolts.material, 'bolt-right-mesh');
  flipped.rotation.y = Math.PI;
  flipped.position.z = BOLT.depth;
  const boltRight = group('bolt-right', BOLT.hinge.x, BOLT.hinge.y, FRAME_FRONT_Z, flipped);

  const hollow = part(buildToken(true), materials.token.material, 'token-hollow', { kind: 'token' });
  const solid = part(buildToken(false), materials.token.material, 'token-solid', { kind: 'token' });
  hollow.position.y = ARM.length;
  solid.position.y = ARM.length;
  const arm = part(buildArm(), materials.steel, 'arm-mesh');
  const armPivot = group('arm', 0, ARM.hingeY, FRAME_FRONT_Z + TOKEN.proud, arm, hollow, solid);

  // Round 26: in door space, on the bars' front face where they meet; shown only on a sealed stop.
  const sealPin = part(buildSealPin(), materials.pin.material, 'seal-pin');
  sealPin.position.set(0, BOLT.hinge.y, FRAME_FRONT_Z + BOLT.depth);
  sealPin.visible = false;

  // Round 14: drawn with the backdrop's own material, so it compiles nothing.
  const backing = part(buildBacking(), materials.backdrop, 'backing');
  backing.visible = false;
  const feedShade = part(buildFeedShade(), materials.feedShade, 'feed-shade');
  feedShade.visible = false;
  feedShade.renderOrder = ORDER.feedShade;
  const doorGroup = group('door', 0, DOOR_BASE_Y, 0, frame, steel, beyond, backing, feedShade, left, right, boltLeft, boltRight, sealPin, armPivot);

  const plinth = part(buildPlinth(), materials.plinth, 'plinth');
  const spill = part(buildSpill(), materials.spill, 'spill');
  const floorSpill = part(buildFloorSpill(), materials.floorSpill, 'floor-spill');
  floorSpill.position.z = PLINTH_FRONT_Z + FLOOR_SPILL.gap;
  const roundels = Object.fromEntries(
    CHECKS.map((check) => {
      const roundel = part(buildRoundel(check), materials.roundels[check].material, `roundel-${check}`, { kind: 'roundel', check });
      roundel.position.set(ROUNDEL.x[check], ROUNDEL.y, PLINTH_FRONT_Z + ROUNDEL.proud);
      return [check, roundel];
    }),
  ) as Record<Check, Mesh>;
  const steps = Object.fromEntries(
    RAKAAT_COUNTS.map((count) => {
      const stair = part(buildSteps(count), materials.steps.material, `steps-${count}`);
      stair.visible = false;
      return [count, stair];
    }),
  ) as Record<RakaatCount, Mesh>;
  const turn = group('turn', 0, 0, 0, plinth, spill, floorSpill, ...Object.values(roundels), ...Object.values(steps), doorGroup);
  // Turn first, then tip: the tip axes stay with the screen while the door turns under them.
  turn.rotation.order = 'YXZ';

  const ground = part(buildGround(), materials.ground, 'ground');
  const dialRing = part(buildDialRing(), materials.dialRing, 'dial-ring');
  const blob = part(buildBlobQuad(), materials.blob, 'blob');
  // Cook round 53: the dial's pointer is part of the ring's mesh, turned with the door in `applyPose`; the qibla mark stays fixed to the world.
  const shadowTurn = group('shadow-turn', 0, 0, 0, blob);
  backing.renderOrder = ORDER.backdrop;
  ground.renderOrder = ORDER.ground;
  dialRing.renderOrder = ORDER.dialRing;
  blob.renderOrder = ORDER.blob;
  beyond.renderOrder = ORDER.beyond;
  spill.renderOrder = ORDER.spill;
  floorSpill.renderOrder = ORDER.floorSpill;

  const sun = buildSun(tier);
  const root = group('door-root', 0, 0, 0, ground, dialRing, shadowTurn, turn, sun, sun.target);

  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  const rig: DoorRig = {
    root,
    turn,
    shadowTurn,
    door: doorGroup,
    leaves: { left, right },
    bolts: { left: boltLeft, right: boltRight },
    armPivot,
    arm,
    tokens: { hollow, solid },
    sealPin,
    roundels,
    steps,
    backing,
    feedShade,
    ground,
    dialRing,
    blob,
    beyond,
    spill,
    floorSpill,
    sun,
    materials,
    meshes,
    geometryMs: performance.now() - started,
  };
  setTier(rig, tier);
  return rig;
}

/** The flat, unlit and see-through surfaces neither cast nor take a mapped shadow. */
const isSolid = (rig: DoorRig, mesh: Mesh): boolean => ![rig.backing, rig.feedShade, rig.ground, rig.dialRing, rig.blob, rig.beyond, rig.spill, rig.floorSpill].includes(mesh);

/**
 * Sets the shadow state for a tier. It is called once, before the first visible frame, and
 * never again: a change later would compile new programs in the middle of a session.
 */
export function setTier(rig: DoorRig, tier: Tier): void {
  const mapped = TIERS[tier].shadowMap;
  configureSun(rig.sun, tier);
  for (const mesh of rig.meshes) {
    const solid = isSolid(rig, mesh);
    mesh.castShadow = mapped && solid;
    mesh.receiveShadow = mapped && (solid || mesh === rig.ground || mesh === rig.dialRing);
  }
  // Cook round 66: the sealed pin, a boss, throws no mapped shadow, as on Mid and Low, so the map lays no speckle on its
  // rim and no leaf under it is darker than round 33's pin left it; its collar on the bars is its contact.
  rig.sealPin.castShadow = false;
}

export interface PoseOptions {
  readonly tier: Tier;
  /** A camera image is behind the doorway: no ground disc and no light through the door. */
  readonly cameraBehind: boolean;
  /** A roundel held down by a pointer right now, and how far it has travelled. */
  readonly pressed: { readonly check: Check; readonly travel: number } | null;
  /** The light of the stage and of the door, when it is not the pose's own: through a dissolve. */
  readonly lighting?: Lighting | undefined;
  /** How much of its hue the fired glaze shows (dissolve.ts): below 1 only while a sealed door tints. */
  readonly chroma?: number | undefined;
  /** Round 17: the in-place pulse of the bars of a sealed repeat (dissolve.ts `pulseAt`); round 23 swept a sheen, round 25 the pulse again. */
  readonly pulse?: Pulse | undefined;
  /** Round 15: the active mode, whose roundel stands raised and leads by value; null when not known. */
  readonly mode?: Check | null | undefined;
  /** Round 19: the angle of the trailing (left) bar on a stop (poses.ts `DoorFrame`); the pose's own when absent. */
  readonly trailBoltDeg?: number | undefined;
  /** Round 26: the token's stand while a question is open (poses.ts `DoorFrame.proud`); 0 when absent. */
  readonly tokenProud?: number | undefined;
  /** The door under a hand (hand.ts): its turn on the plinth and how much further each leaf is pushed open. None when absent. */
  readonly hand?: HandOffsets | null | undefined;
}

const shareOf = (some: number, whole: number): number => (whole > 0 ? some / whole : 1);

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * Cook round 57: how far from the hinge the token's centre stands along its arm. Seated at `ARM.length`, it rides out
 * to `ARM_REACH` over the lift, the bar growing under it, and stays there through the swing, so it lands clear of the
 * arch's head in front of the shut leaves. Round 14: past its stop the arm hangs nearly straight down, so the token
 * runs on down its arm (`MOVES.armRunOn` of `ARM.rise`) and comes back up it as the arm settles: the landing overshoot.
 */
export function tokenReachOf(arm: number): number {
  const out = arm <= MOVES.armLift ? smooth(arm / MOVES.armLift) : 1;
  const runOn = arm > 1 ? (arm - 1) * MOVES.armRunOn * ARM.rise : 0;
  return ARM.length + (ARM_REACH - ARM.length) * out + runOn;
}

/**
 * Cook round 57: how far short of the token's centre the arm's bar ends, for a token rolled `rollRad` on
 * its pin against the arm. Near face on to the viewer the bar meets the rim and runs `ARM.bar.embed` into it; rolled
 * across the arm, it meets the token's back face and stops halfway to the web in its bore, so it never shows through.
 */
export function armEntryOf(rollRad: number): number {
  const along = Math.abs(Math.cos(rollRad));
  const across = Math.abs(Math.sin(rollRad));
  const rim = along > 1e-6 ? TOKEN.radius / along : Number.POSITIVE_INFINITY;
  const face = across > 1e-6 ? TOKEN.thickness / 2 / across : Number.POSITIVE_INFINITY;
  return rim <= face ? rim - ARM.bar.embed : face - TOKEN.thickness / 4 / across;
}

/**
 * Round 13, lead decision: how far the token is tilted from facing the viewer, in degrees, for an
 * arm `arm` of the way through its swing (positive tips its face down). It turned with its arm
 * through the whole 160 degree swing and showed the viewer its edge mid-drop, a thin dark ring that
 * read as a glitch (r12 strip food-ask, S06). It still tips out of its seat with the arm, then rolls
 * on its own pin back through face-on to the offered tilt, which is the round 12 offered plane seen
 * from the other face. It never turns further from the viewer than it does as it leaves the seat,
 * so through the whole drop it reads as a disc. It never scales. Round 14: past its stop it rolls
 * back as far as the arm runs on, so it keeps the offered plane and never tips into the leaves.
 */
export function tokenTiltOf(arm: number): number {
  // Round 19: it leans back face up as it lifts (`MOVES.liftTipDeg`), then rolls on to the offered tilt as it drops.
  const seatedTip = MOVES.liftTipDeg;
  const offered = ARM_SWING_DEG - 180;
  if (arm > 1) return offered + (arm - 1) * ARM_SWING_DEG;
  if (arm <= MOVES.armLift) return MOVES.liftTipDeg * smooth(arm / MOVES.armLift);
  return seatedTip + (offered - seatedTip) * smooth((arm - MOVES.armLift) / (1 - MOVES.armLift));
}

/**
 * How far the floor reaches for a camera: all of it from the standard view, drawn in about
 * the plinth as the camera rises to the dial view, so that seen from above it is a pool round
 * the plinth whose fall toward the viewer tucks under the plinth's front edge.
 */
export function groundReach(view: View): number {
  return 1 - (1 - GROUND.rise.squash) * riseShare(view);
}

/** How far a view has risen from the standard view toward the dial view, 0 to 1, eased. */
function riseShare(view: View): number {
  const [x, y, z] = view.position.map((value, i) => value - (view.lookAt[i] ?? 0));
  const riseDeg = (Math.atan2(y ?? 0, Math.hypot(x ?? 0, z ?? 0)) * 180) / Math.PI;
  const t = Math.min(1, Math.max(0, (riseDeg - GROUND.rise.from) / (GROUND.rise.to - GROUND.rise.from)));
  return t * t * (3 - 2 * t);
}

/**
 * Round 6: how far a view holds the thrown shadow to a trace: from the dial view above the
 * door, and from the source view far back (S08), where the shadow the door throws across the
 * floor lies beside a small plinth as a grey shape and reads as smoke.
 */
const groundingShare = (view: View): number => Math.max(riseShare(view), sourceShare(view));

/**
 * Round 5: the strength of the Sun's mapped shadow for a view. From the dial view, high above
 * the door, the shadow the door throws back across the floor lay beside the plinth as a grey
 * shape with no object above it, and read as smoke (S14, S14b). There the contact shadow
 * grounds the plinth and the thrown shadow is held to a trace. A uniform: it compiles nothing.
 */
export function shadowIntensityOf(view: View): number {
  return SUN.shadow.intensity * (1 - (1 - GROUND.rise.shadow) * groundingShare(view));
}

/**
 * Puts every part where a pose says, and sets the materials and the Sun to match. The scene's
 * environment level is the caller's: `lightingOf(pose).stage.env`, or the dissolve's.
 */
export function applyPose(rig: DoorRig, pose: DoorPose, options: PoseOptions): void {
  rig.root.visible = pose.visible;
  // A hand pushes a leaf further open on its hinge, never past its stop behind the jamb, and turns the door, with all
  // that stands on the plinth top, about its own axis. The plinth stays, and its roundels with it.
  const pushed = (side: LeafSide): number => Math.min(LEAF_MAX_DEG, pose.leafDeg + (options.hand?.leafDeg[side] ?? 0));
  rig.leaves.left.rotation.y = pushed('left') * DEG_TO_RAD;
  rig.leaves.right.rotation.y = -pushed('right') * DEG_TO_RAD;
  rig.door.rotation.y = options.hand?.yawRad ?? 0;
  // Round 19: the right bar, which laps under the left, lands first; the left follows it a beat behind.
  rig.bolts.left.rotation.z = -(options.trailBoltDeg ?? pose.boltDeg) * DEG_TO_RAD;
  rig.bolts.right.rotation.z = pose.boltDeg * DEG_TO_RAD;
  rig.armPivot.rotation.x = pose.arm * ARM_SWING_DEG * DEG_TO_RAD;
  const tokenY = tokenReachOf(pose.arm);
  rig.tokens.hollow.position.y = tokenY;
  rig.tokens.solid.position.y = tokenY;
  // Round 13: the token rolls on its own pin against the arm's swing, so it keeps facing the viewer.
  const tokenRoll = (tokenTiltOf(pose.arm) - pose.arm * ARM_SWING_DEG) * DEG_TO_RAD;
  rig.tokens.hollow.rotation.x = tokenRoll;
  rig.tokens.solid.rotation.x = tokenRoll;
  // Cook round 57: the bar runs on into the rim of the token wherever it rides, rolled as it is.
  stretchArm(rig.arm.geometry, tokenY - armEntryOf(tokenRoll));
  // Round 26, lead decision: on a question the token stands proud of its seat, out along the door's facing, and nothing else moves.
  const tokenProud = Math.min(1, Math.max(0, options.tokenProud ?? 0));
  rig.tokens.hollow.position.z = TOKEN_PROUD.forward * tokenProud;
  rig.tokens.solid.position.z = TOKEN_PROUD.forward * tokenProud;
  // Round 26, lead decision: a sealed stop carries its pin from the first frame; nothing about it moves.
  const sealPin = pose.sealed && pose.hue === 'stop' && pose.boltDeg >= BOLT_DOWN_DEG - SEAL_PIN_SEATED_DEG;
  rig.sealPin.visible = sealPin;
  // Round 23, lead decision: the recoil is the door dipping in y as the bars lock, weight landing; the plinth stays.
  rig.door.position.y = DOOR_BASE_Y + pose.recoil;
  rig.turn.rotation.set(pose.tipRad[0], pose.yawRad, pose.tipRad[1]);
  rig.shadowTurn.rotation.y = pose.yawRad;

  for (const check of CHECKS) {
    const held = options.pressed?.check === check ? options.pressed.travel : 0;
    const travel = Math.min(pose.roundels[check], held);
    // Round 15: the active roundel stands raised, unless it is the one held flush on its socket.
    const raised = options.mode === check && travel === 0 ? ROUNDEL.raised : 0;
    rig.roundels[check].position.z = PLINTH_FRONT_Z + ROUNDEL.proud + travel + raised;
  }
  rig.tokens.hollow.visible = pose.token === 'hollow';
  rig.tokens.solid.visible = pose.token === 'solid';
  for (const count of RAKAAT_COUNTS) rig.steps[count].visible = pose.steps?.count === count;

  const light = options.cameraBehind ? 0 : 1;
  const rise = riseShare(pose.camera);
  // Cook round 56: the corridor of a proceed over a scanned still (S04, contract `DoorSetting.corridor`) is the round 49
  // corridor at a proceed's whole light, fired or not, with no spill on the threshold in front of it, and it does not step
  // the roundels back (below), so only the doorway changes. `pose.corridor` is its share of the light beyond; it runs
  // with the light, so leaving or reaching S04 changes these over the light's run and never in one frame.
  const corridor = Math.min(Math.max(0, pose.corridor), pose.beyond);
  // Round 18: the light beyond an unfired door is a step under the proceed's from the standard view (look.ts `ESTIMATE_BEYOND`).
  const estimate = pose.hue === null ? ESTIMATE_BEYOND + (1 - ESTIMATE_BEYOND) * rise : 1;
  const shown: DoorPose = { ...pose, beyond: (corridor + (pose.beyond - corridor) * estimate) * light, spill: Math.max(0, pose.spill - corridor) * light };
  const onInk = pose.ground && !options.cameraBehind;
  // Round 30, lead decision: a stop over a camera still stands on the floor too, with its leaves shut and its doorway
  // never open on the still. The floor comes in with the glaze, so it lands with the verdict and never pops.
  const stopOverStill = options.cameraBehind && pose.hue === 'stop' && !pose.sealed && pose.fire > 0;
  rig.ground.visible = onInk || stopOverStill;
  const reach = groundReach(pose.camera);
  rig.ground.scale.set(reach, 1, reach);
  // Round 18: from the dial view the floor is a darker ground, with no light-coloured haze round the ring (look.ts `DIAL_GROUND`).
  // Round 30: from the standard view it is laid whole in its own neutral grey (look.ts `FLOOR_TONE`).
  rig.materials.ground.color.copy(FLOOR_COLOR).lerp(DIAL_FLOOR_COLOR, rise);
  rig.materials.ground.opacity = onInk ? 1 : pose.fire;
  // Round 30: the Sun's mapped shadow lies on the floor from the dial view only (its trace, `shadowIntensityOf`). From the
  // standard view the plinth's lay beside it as a hard dark wedge thrown toward the key; the floor carries the shadow cast
  // away from the key instead (look.ts `FLOOR_CAST`), on every tier. A uniform: it compiles nothing.
  rig.ground.receiveShadow = TIERS[options.tier].shadowMap && rise >= 1;
  // Round 8: how nearly the door faces the viewer. Only the dial turns it, so elsewhere it is 1.
  const facing = dialFacingOf(pose.yawRad / DEG_TO_RAD) ?? 1;
  // Only a camera on its way to or from the dial view, or the source view (cook round 43), rewrites the floor's falloff.
  const source = sourceShare(pose.camera);
  if (rig.ground.userData.rise !== rise || rig.ground.userData.source !== source) {
    setGroundRise(rig.ground.geometry, rise, source);
    rig.ground.userData.rise = rise;
    rig.ground.userData.source = source;
  }
  // And only a camera on that way, or a turning dial, the reach of the light beyond.
  if (rig.beyond.userData.rise !== rise || rig.beyond.userData.facing !== facing) {
    setBeyondRise(rig.beyond.geometry, rise, facing);
    rig.beyond.userData.rise = rise;
    rig.beyond.userData.facing = facing;
  }
  rig.materials.blob.opacity = BLOB.opacity + (BLOB.dialOpacity - BLOB.opacity) * rise;
  // Round 14: while a stop opens its leaves over a camera image, before its bars move and its glaze
  // changes, the doorway behind the parting seam is dark and never shows the camera (dims `BACKING`).
  rig.backing.visible = options.cameraBehind && pose.hue === 'stop' && !pose.sealed && pose.fire === 0 && pose.boltDeg <= 0 && pose.leafDeg > 0;
  layFeedShade(rig, pose, options.cameraBehind);
  rig.beyond.visible = shown.beyond > 0;
  rig.spill.visible = shown.spill > 0;
  // Round 7: the path on the floor in front is the dial's (S14): from the standard view it lay under the plinth as a glow.
  // Round 8: turned away, it is a short soft pool at the plinth's foot (dims FLOOR_SPILL.turned).
  const { turned } = FLOOR_SPILL;
  const toward = (share: number): number => share + (1 - share) * facing;
  rig.floorSpill.scale.set(toward(turned.width), 1, toward(turned.length));
  rig.materials.floorSpill.opacity = shown.spill * rise * toward(turned.strength);
  rig.floorSpill.visible = rig.materials.floorSpill.opacity > 0;
  // The Sun and the room light the stage; the door takes its own share of them (dissolve.ts).
  const { stage, door } = options.lighting ?? lightingOf(pose);
  rig.sun.intensity = stage.sun;
  rig.sun.shadow.intensity = shadowIntensityOf(pose.camera);
  const doorLight = { env: shareOf(door.env, stage.env), sun: shareOf(door.sun, stage.sun) };
  // Round 9: on the dial, once there is a reading, the qibla roundel brightens as the door faces the qibla.
  const reading = Math.min(1, Math.max(0, pose.spill / DIAL_LIGHT.turned));
  const qiblaCue = 1 + (qiblaCueOf(facing) - 1) * rise * reading;
  // Round 10: the dial ring shows once there is a reading, and only from the dial view.
  rig.materials.dialRing.opacity = DIAL_RING.opacity * rise * reading;
  rig.dialRing.visible = rig.ground.visible && rig.materials.dialRing.opacity > 0;
  // Cook round 53: the dial's pointer stands on the door's axis, turned with it (geometry.stage.ts `turnDialPointer`).
  if (rig.dialRing.visible) turnDialPointer(rig.dialRing.geometry, pose.yawRad);
  // Round 15: on a verdict the roundels step back as the glaze comes in, or as the light of an unfired estimate does.
  // Cook round 56: not as the corridor of a scanned proceed, so its icons keep the contrast they had over the still.
  const verdict = pose.hue === null ? Math.min(1, Math.max(0, pose.beyond - corridor)) * (1 - rise) : finishAt(pose.fire);
  const roundelLight = (1 - (1 - DIAL_ROUNDELS.light) * rise) * (1 - ROUNDEL_LIGHT.verdict * verdict);
  // Round 16, lead decision: the roundels keep the room light of rest when a stop darkens the stage, so
  // their glyphs stay at 7:1 against the disc (r15 S05: 4.1:1). The plinth and the floor still darken.
  const roundelRoom = Math.max(1, environmentOf(ENV_INTENSITY.rest) / Math.max(stage.env, 1e-6));
  // Round 20: where the token's centre stands in door space, so its contact shade follows it past its stop.
  const tokenDoorY = ARM.hingeY + tokenY * Math.cos(pose.arm * ARM_SWING_DEG * DEG_TO_RAD);
  applyFinish(rig.materials, shown, { tier: options.tier, pressed: options.pressed?.check ?? null, doorLight, chroma: options.chroma, qiblaCue, roundelLight, roundelRoom, pulse: options.pulse, mode: options.mode, tokenY: tokenDoorY, tokenProud, sealPin });
  // Cook round 58 (stop): each bar's cast follows the bar's own drop, the left trailing as it is turned above. The two
  // bars share one material, so their relief follows the further dropped of the two (materials.ts `applyBoltCast`).
  applyBoltCast(rig.materials, pose.boltDeg, options.trailBoltDeg ?? pose.boltDeg);
  rig.root.updateMatrixWorld(true);
}

/** The open leaves' edge from the hinge, along the leaf face. */
const LEAF_REACH = LEAF_PIVOT.x - LEAF.inset / 2;

/**
 * Round 21: lays the shade round the opening over a camera image (dims `FEED_SHADE`). The opening as the camera
 * sees it is the doorway at the back of the frame, cut in at each side by the open leaf's edge; both are carried
 * along the camera's rays onto the shade's plane behind the leaves, so its edge meets the opening's edge as seen.
 */
function layFeedShade(rig: DoorRig, pose: DoorPose, cameraBehind: boolean): void {
  const shade = rig.feedShade;
  shade.visible = cameraBehind && pose.leafDeg > FEED_SHADE.minLeafDeg;
  if (!shade.visible) return;
  const [, cameraY, cameraZ] = pose.camera.position;
  // The camera in door space, and how far each depth stands from it.
  const [eyeY, eyeZ] = [(cameraY ?? 0) - DOOR_BASE_Y - pose.recoil, cameraZ ?? 0];
  const angle = pose.leafDeg * DEG_TO_RAD;
  const [edgeX, edgeZ] = [LEAF_PIVOT.x - LEAF_REACH * Math.cos(angle), LEAF_PIVOT.z - LEAF_REACH * Math.sin(angle)];
  // The leaf's edge carried onto the doorway's plane at the back of the frame.
  const edge = Math.min(DOORWAY.halfWidth, (edgeX * (eyeZ - FRAME_BACK_Z)) / Math.max(eyeZ - edgeZ, 1e-6));
  const k = (eyeZ - FEED_SHADE.z) / Math.max(eyeZ - FRAME_BACK_Z, 1e-6);
  shade.scale.set(k, k, 1);
  shade.position.set(0, eyeY * (1 - k), FEED_SHADE.z);
  if (shade.userData.edge !== edge) {
    setFeedShade(shade.geometry, edge);
    shade.userData.edge = edge;
  }
}

/** Triangles drawn for the meshes that are visible now. */
export function trianglesDrawn(rig: DoorRig): number {
  return visibleMeshes(rig).reduce((sum, mesh) => sum + (mesh.geometry.getIndex()?.count ?? 0) / 3, 0);
}

/** The meshes a frame would draw: one draw call each. */
export function visibleMeshes(rig: DoorRig): readonly Mesh[] {
  const hidden = (object: Object3D | null): boolean => object !== null && (!object.visible || hidden(object.parent));
  return rig.meshes.filter((mesh) => !hidden(mesh));
}

export function disposeRig(rig: DoorRig): void {
  const geometries = new Set(rig.meshes.map((mesh) => mesh.geometry));
  for (const geometry of geometries) geometry.dispose();
  disposeMaterials(rig.materials);
  rig.sun.dispose();
}
