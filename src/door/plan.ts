/**
 * From two settings to a plan: which channel moves when, on which spring, to which stop.
 * This is the motion table of spec section 3.4 written as rules. `settledPose` is the other
 * half: where every channel rests in a setting, the state table of section 4.3.
 */
import { PLINTH_DOORS, hueOf, type DoorPose, type DoorSetting, type DoorStance, type FireHue, type PlinthDoor } from '../contract';
import { DIAL_CLAMP_DEG, ROUNDEL, VIEWS, type View } from './dims';
import { ENV_INTENSITY, SEALED_LIGHT, SUN, dialLeavesOf, dialLightOf } from './look';
import { ARM_LANDED, BOLT_DOWN_DEG, FALLS, HINTS, LEAF_DEG, LEAF_MAX_DEG, MOVES, PHASES, PROCEED_STOP_DEG, REST, RUNS, SPRINGS, type Spring } from './motion';
import { fallTo, planOf, rampAfter, rampTo, springTo, type Channel, type Limit, type Plan, type Segment, type Values } from './sim';
import { stepsOfMs } from './spring';

const DEG_TO_RAD = Math.PI / 180;
/** Adding zero turns a negative zero into a plain one, so a still door compares equal to the table. */
const plain = (value: number): number => value + 0;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const share = (value: number): number => (Number.isFinite(value) ? clamp(value, 0, 1) : 0);

/**
 * Round 50: the dial's leaves stand shut while the door is turned away and open toward `dialFacing` as
 * it comes round (look.ts `DIAL_LEAVES`). Before the first reading the door faces you at `dial`, as before.
 */
function clearDialLeaf(deltaDeg: number | null): number {
  const open = dialLeavesOf(deltaDeg);
  return open === null ? LEAF_DEG.dial : plain(LEAF_DEG.shut + (LEAF_DEG.dialFacing - LEAF_DEG.shut) * open);
}

function leafOf(stance: DoorStance): number {
  switch (stance.pose) {
    case 'looking':
      return stance.read === 'first' ? LEAF_DEG.firstRead : LEAF_DEG.looking;
    case 'dial':
      return clearDialLeaf(stance.deltaDeg);
    case 'closing':
      // Each condition met, or each share of the bytes, closes the leaves by that much.
      return plain(LEAF_DEG.looking * (1 - share(stance.progress)));
    default:
      return LEAF_DEG[stance.pose];
  }
}

function yawOf(stance: DoorStance): number {
  if (stance.pose !== 'dial' || stance.deltaDeg === null || !Number.isFinite(stance.deltaDeg)) return 0;
  return plain(-clamp(stance.deltaDeg, -DIAL_CLAMP_DEG, DIAL_CLAMP_DEG) * DEG_TO_RAD);
}

function envOf(stance: DoorStance): number {
  if (stance.pose === 'proceed') return ENV_INTENSITY.proceed;
  if (stance.pose === 'stop') return ENV_INTENSITY.stop;
  return ENV_INTENSITY.rest;
}

/** Light through the doorway: on a proceed that asks for it, always on the estimate, and on the dial by its reading. */
function lightOf(stance: DoorStance): number {
  if (stance.pose === 'estimate') return 1;
  if (stance.pose === 'dial') return dialLightOf(stance.deltaDeg);
  return stance.pose === 'proceed' && stance.light ? 1 : 0;
}

/**
 * Round 15: the mode a setting shows, when the setting alone says so: the roundel held flush, the
 * dial and the estimate (qibla), the hollow steps (prayer) or the open viewfinder (food). Null
 * otherwise: a held, proceed, stop or ask door is the same for food and for prayer, and only the
 * screen knows which (Stage `mode`).
 */
export function modeOf(setting: DoorSetting): PlinthDoor | null {
  if (setting.roundel !== null) return setting.roundel;
  switch (setting.stance.pose) {
    case 'dial':
    case 'estimate':
      return 'qibla';
    case 'looking':
      return 'food';
    default:
      return setting.steps === null ? null : 'prayer';
  }
}

export function viewOf(setting: DoorSetting): View {
  if (setting.view === 'source') return VIEWS.source;
  return setting.stance.pose === 'dial' ? VIEWS.dial : VIEWS.standard;
}

/** The pose a setting comes to rest in: one row of the state table. */
export function settledPose(setting: DoorSetting): DoorPose {
  const { stance } = setting;
  const sealed = setting.form === 'sealed';
  const hue = hueOf(stance);
  const light = lightOf(stance) * (sealed ? SEALED_LIGHT : 1);
  const travel = (flush: boolean): number => (flush ? -ROUNDEL.travel : 0);
  return {
    leafDeg: leafOf(stance),
    boltDeg: stance.pose === 'stop' ? BOLT_DOWN_DEG : 0,
    arm: stance.pose === 'ask' ? ARM_LANDED : 0,
    hue,
    fire: hue === null ? 0 : 1,
    sealed,
    beyond: light,
    spill: light,
    corridor: setting.corridor ? light : 0,
    env: sealed ? ENV_INTENSITY.sealed : envOf(stance),
    sun: sealed ? SUN.sealedIntensity : SUN.intensity,
    recoil: 0,
    yawRad: yawOf(stance),
    tipRad: [0, 0],
    camera: viewOf(setting),
    roundels: {
      food: travel(setting.roundel === 'food'),
      prayer: travel(setting.roundel === 'prayer'),
      qibla: travel(setting.roundel === 'qibla'),
      daily: travel(setting.roundel === 'daily'),
    },
    steps: setting.steps,
    token: setting.token,
    ground: setting.backing === 'ink',
    visible: setting.visible,
    dissolve: 1,
    settled: true,
  };
}

/** The value of every channel in a pose. `view` is 1: the camera has arrived. */
export function valuesOfPose(pose: DoorPose): Values {
  return {
    leaf: pose.leafDeg,
    bolt: pose.boltDeg,
    boltTrail: pose.boltDeg,
    arm: pose.arm,
    fire: pose.fire,
    beyond: pose.beyond,
    spill: pose.spill,
    corridor: pose.corridor,
    env: pose.env,
    sun: pose.sun,
    recoil: pose.recoil,
    yaw: pose.yawRad,
    tipX: pose.tipRad[0],
    tipZ: pose.tipRad[1],
    view: 1,
    food: pose.roundels.food,
    prayer: pose.roundels.prayer,
    qibla: pose.roundels.qibla,
    daily: pose.roundels.daily,
    dissolve: pose.dissolve,
    // Round 26: the contract's pose has no question; the token stands seated unless poses.ts says a question is open.
    proud: 0,
  };
}

export const sameView = (a: View, b: View): boolean =>
  a.position.every((value, i) => value === b.position[i]) && a.lookAt.every((value, i) => value === b.lookAt[i]);

const LEAF_STOPS: Limit = { min: 0, max: LEAF_MAX_DEG, bounce: 0 };
/** On a proceed the leaves swing onto the stop behind the jambs and come off it a little. */
const LEAF_OPEN_STOP: Limit = { min: 0, max: PROCEED_STOP_DEG, bounce: 0.35 };
const BOLT_STOPS: Limit = { min: 0, max: BOLT_DOWN_DEG, bounce: 0 };
const ARM_SEAT: Limit = { min: 0, bounce: 0 };

const FIRE_AT: Readonly<Record<FireHue, number>> = { proceed: PHASES.proceed.fire, stop: PHASES.stop.fire, ask: PHASES.ask.fire };

/** The spring that carries a plain change of leaf angle. */
function leafSpring(from: DoorStance, to: DoorStance): Spring {
  if (to.pose === 'looking' && to.read === 'first') return SPRINGS.seat;
  if (to.pose === 'held' && from.pose === 'looking' && from.read === 'first') return SPRINGS.seat;
  if (to.pose === 'estimate') return SPRINGS.estimate;
  // Round 50: the leaves keep step with the turning door, so it never stands turned away with them open.
  if (from.pose === 'dial' && to.pose === 'dial') return SPRINGS.follow;
  return SPRINGS.swing;
}

function leafPlan(now: Values, from: DoorSetting, to: DoorSetting, target: number, wait: number): readonly Segment[] {
  const leaf = (atMs: number, angle: number, spring: Spring): Segment =>
    springTo(wait + atMs, clamp(angle, 0, LEAF_MAX_DEG), spring, REST.deg, LEAF_STOPS);
  switch (to.stance.pose) {
    case 'proceed':
      return [
        leaf(PHASES.proceed.pullBack, now.leaf - MOVES.pullBackDeg, SPRINGS.anticipate),
        springTo(wait + PHASES.proceed.swing, target, SPRINGS.proceed, REST.deg, LEAF_OPEN_STOP),
        // Round 20: from the peak a loose swing back past the open angle, and from its lowest the seat onto it.
        springTo(wait + PHASES.proceed.back, target, SPRINGS.proceedBack, REST.deg, LEAF_OPEN_STOP),
        springTo(wait + PHASES.proceed.settle, target, SPRINGS.proceedSettle, REST.deg, LEAF_OPEN_STOP),
      ];
    case 'stop':
      // Brace open, then slam: the leaves fall onto the jambs and ring off them. Round 16: the round 14
      // opening arc is back (round 15 had cut it). Round 19: and they stay seated from there, before the
      // bars move or the glaze starts (the round 12 draw-in under the bars is gone).
      return [
        leaf(PHASES.stop.open, now.leaf + MOVES.openDeg, SPRINGS.anticipate),
        fallTo(wait + PHASES.stop.slam, target, FALLS.slam.accel, FALLS.slam.bounce, REST.deg),
      ];
    case 'ask':
      return [leaf(PHASES.ask.shut, target, SPRINGS.seat)];
    default:
      return [leaf(0, target, leafSpring(from.stance, to.stance))];
  }
}

const hinted = (stance: DoorStance, pose: 'closing' | 'dial'): boolean => stance.pose === pose && stance.hint;

/** The acted "turn sideways": the door turns a quarter and comes back, a few times, then stays. */
function actedHint(): readonly Segment[] {
  return Array.from({ length: HINTS.repeats }, (_, i) => i * HINTS.actedPeriodMs).flatMap((start) => [
    springTo(start + PHASES.hint.out, MOVES.hintTurnRad, SPRINGS.swing, REST.rad),
    springTo(start + PHASES.hint.back, 0, SPRINGS.swing, REST.rad),
  ]);
}

/** Intermediate beats of an oscillation never snap early onto their turning point; only the final seat settles. */
const NO_REST = { x: 0, v: 0 } as const;

/** The figure of eight: one channel rocks once per loop while the other rocks twice. */
function tipHint(beatsPerLoop: number): readonly Segment[] {
  const beat = HINTS.tipPeriodMs / beatsPerLoop;
  const rocks = Array.from({ length: HINTS.repeats * beatsPerLoop }, (_, i) =>
    springTo(i * beat, i % 2 === 0 ? HINTS.tipRad : -HINTS.tipRad, SPRINGS.tip, NO_REST),
  );
  return [...rocks, springTo(HINTS.repeats * HINTS.tipPeriodMs, 0, SPRINGS.tip, REST.rad)];
}

function yawPlan(from: DoorSetting, to: DoorSetting, before: DoorPose, after: DoorPose): readonly Segment[] {
  if (hinted(to.stance, 'closing')) return hinted(from.stance, 'closing') ? [] : actedHint();
  if (hinted(from.stance, 'closing') || before.yawRad !== after.yawRad) {
    const following = from.stance.pose === 'dial' && to.stance.pose === 'dial';
    const spring = following ? SPRINGS.follow : to.stance.pose === 'estimate' ? SPRINGS.estimate : SPRINGS.swing;
    return [springTo(0, after.yawRad, spring, REST.rad)];
  }
  return [];
}

function tipPlan(from: DoorSetting, to: DoorSetting, beatsPerLoop: number): readonly Segment[] {
  if (hinted(to.stance, 'dial')) return hinted(from.stance, 'dial') ? [] : tipHint(beatsPerLoop);
  return hinted(from.stance, 'dial') ? [springTo(0, 0, SPRINGS.tip, REST.rad)] : [];
}

function firePlan(before: DoorPose, after: DoorPose): readonly Segment[] {
  if (after.hue !== null) {
    if (before.hue === after.hue && before.fire === after.fire) return [];
    const run = rampTo(FIRE_AT[after.hue], 1, RUNS.fire[after.hue]);
    // A different hue was on the door: it goes at once, and the new front starts from nothing.
    return before.hue !== after.hue && before.fire > 0 ? [rampTo(0, 0, 0), run] : [run];
  }
  return before.fire > 0 ? [rampTo(0, 0, RUNS.fireRetreat)] : [];
}

/**
 * The plan that takes the door from one setting to another by travel. `now` is where the
 * channels are at this moment, which is `before` unless a move was interrupted.
 */
export function planTravel(now: Values, from: DoorSetting, to: DoorSetting): Plan {
  const before = settledPose(from);
  const after = settledPose(to);
  const pose = to.stance.pose;
  // Bolts that are down lift first, and the leaves wait for them.
  const unbolting = before.boltDeg > 0 && after.boltDeg === 0;
  const lightAt = pose === 'proceed' ? PHASES.proceed.light : pose === 'estimate' && !sameView(before.camera, after.camera) ? PHASES.estimate.light : 0;
  const rigAt = after.hue === null ? 0 : FIRE_AT[after.hue];
  const moved = (was: number, will: number, segments: readonly Segment[]): readonly Segment[] => (was === will ? [] : segments);
  // Round 23, lead decision: the dip is at its deepest on the step the bars first reach level, the lock.
  const knock = rampTo(PHASES.stop.recoil - RUNS.recoilOut, MOVES.recoil, RUNS.recoilOut);
  // Round 19, lead decision: on a proceed the light rises in one straight run, whole at 410, and holds:
  // no spring past its level (r18 strip prayer-result: "flicker"). Elsewhere it runs straight as before.
  const lightTo = (level: number): readonly Segment[] => [rampTo(lightAt, level, pose === 'proceed' ? RUNS.lightUp : RUNS.light)];
  // Round 18, lead decision: on a stop the room darkens with the glaze and is done on the lock: nothing darkens after it.
  // Round 19: on a proceed the room comes up with the light and is done with it.
  const rig = (level: number): readonly Segment[] =>
    pose === 'stop' ? [rampTo(rigAt, level, RUNS.fire.stop)] : pose === 'proceed' ? lightTo(level) : [rampTo(rigAt, level, RUNS.light)];
  const bolts: readonly Segment[] =
    pose === 'stop'
      ? [
          // Wound up away from the leaves, dropped past level, settled back onto the pins (round 19).
          springTo(PHASES.stop.brace, MOVES.boltBraceDeg, SPRINGS.anticipate, REST.deg),
          springTo(PHASES.stop.bolts, after.boltDeg, SPRINGS.boltDrop, REST.deg),
          springTo(PHASES.stop.bounce, after.boltDeg, SPRINGS.boltSettle, REST.deg),
        ]
      : [springTo(PHASES.unbolt.bolts, after.boltDeg, SPRINGS.swing, REST.deg, BOLT_STOPS)];

  const segments: Partial<Record<Channel, readonly Segment[]>> = {
    leaf: moved(before.leafDeg, after.leafDeg, leafPlan(now, from, to, after.leafDeg, unbolting ? PHASES.unbolt.leaves : 0)),
    bolt: moved(before.boltDeg, after.boltDeg, bolts),
    // Round 19, lead decision: the second bar makes the same moves `PHASES.stop.trail` ms behind the first on a stop.
    boltTrail: moved(before.boltDeg, after.boltDeg, pose === 'stop' ? bolts.map((segment) => ({ ...segment, at: segment.at + stepsOfMs(PHASES.stop.trail) })) : bolts),
    arm: moved(
      before.arm,
      after.arm,
      pose === 'ask'
        ? [
            // The token eases out of its seat, then the arm carries it over and down, past its stop and back onto it.
            springTo(PHASES.ask.lift, MOVES.armLift, SPRINGS.lift, REST.arm),
            springTo(PHASES.ask.arm, after.arm, SPRINGS.armDrop, REST.arm),
          ]
        : [springTo(0, after.arm, SPRINGS.swing, REST.arm, ARM_SEAT)],
    ),
    fire: firePlan(before, after),
    beyond: moved(before.beyond, after.beyond, lightTo(after.beyond)),
    spill: moved(before.spill, after.spill, lightTo(after.spill)),
    // Cook round 56: on the light's own run, so the corridor comes and goes with it and never switches in one frame.
    corridor: moved(before.corridor, after.corridor, lightTo(after.corridor)),
    env: moved(before.env, after.env, rig(after.env)),
    sun: moved(before.sun, after.sun, rig(after.sun)),
    // The door dips under the weight of the bolts as they lock, and comes back up (round 23; until round 22 a knock back in z).
    recoil: pose === 'stop' && before.boltDeg !== after.boltDeg ? [knock, rampAfter(knock, 0, RUNS.recoilBack)] : [],
    yaw: yawPlan(from, to, before, after),
    tipX: tipPlan(from, to, 2),
    tipZ: tipPlan(from, to, 4),
    view: sameView(before.camera, after.camera)
      ? []
      : [springTo(0, 1, from.view === 'source' || to.view === 'source' ? SPRINGS.source : SPRINGS.estimate, REST.unit)],
  };
  for (const check of PLINTH_DOORS) {
    const was = before.roundels[check];
    const will = after.roundels[check];
    // Down: a straight run that stops dead on the socket. Up: a spring.
    segments[check] = moved(was, will, will < was ? [rampTo(0, will, RUNS.press)] : [springTo(0, will, SPRINGS.release, REST.travel)]);
  }
  return planOf(segments);
}
