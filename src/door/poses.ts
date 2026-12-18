/**
 * `poseAt(doorState, tMs)`: the door at one instant, for the live canvas and for a frozen
 * shot alike (spec sections 3.4 and 9.2).
 *
 * A motion starts from the end pose of the setting shown before and is integrated in fixed
 * steps of 1/120 s. `poseAt` runs those steps from zero. The live door keeps the same
 * simulation between frames and takes the same steps one frame at a time, so the two can
 * only agree. The live door can also be redirected in mid-flight, which `poseAt`, starting
 * from a settled pose, never needs.
 */
import { hueOf, type DoorPose, type DoorSetting, type DoorState, type FireHue, type PoseAt, type Vec3 } from '../contract';
import type { View } from './dims';
import { PHASES, REST, RUNS, SPRINGS } from './motion';
import { planTravel, sameView, settledPose, valuesOfPose } from './plan';
import { advanceTracks, blendTracks, delayPlan, emptyPlan, overlay, planOf, rampTo, springTo, tracksAt, tracksSettled, trackAt, valuesOf, type Plan, type Track, type Tracks } from './sim';
import { SPRING_STEP_S, msOfSteps, stepShare, stepsAt, takeSteps } from './spring';

export { PHASES };

/** What a pose holds that no channel moves. */
interface Still {
  /** The hue reported while any of the front is on the door. */
  readonly hue: FireHue | null;
  /** The hue the door ends with. When it is null a leftover front is on its way out. */
  readonly endHue: FireHue | null;
  readonly sealed: boolean;
  readonly token: DoorPose['token'];
  readonly steps: DoorPose['steps'];
  readonly ground: boolean;
  readonly visible: boolean;
  /** The camera travels from one view to the other as the `view` channel runs from 0 to 1. */
  readonly viewFrom: View;
  readonly viewTo: View;
}

export interface Sim {
  /** Steps taken since this simulation began. Plans are laid out on this clock. */
  readonly step: number;
  readonly tracks: Tracks;
  readonly plan: Plan;
  readonly still: Still;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * A point on the arc between two views. The camera keeps looking at a point that slides
 * from one target to the other, and swings round it: its distance, its height angle and its
 * bearing each move in step, so it never cuts through the door.
 */
export function arcView(from: View, to: View, t: number): View {
  if (t === 0 || sameView(from, to)) return from;
  if (t === 1) return to;
  const polar = (view: View): { readonly radius: number; readonly rise: number; readonly bearing: number } => {
    const [x, y, z] = [view.position[0] - view.lookAt[0], view.position[1] - view.lookAt[1], view.position[2] - view.lookAt[2]];
    const radius = Math.hypot(x, y, z);
    return { radius, rise: Math.asin(y / radius), bearing: Math.atan2(x, z) };
  };
  const a = polar(from);
  const b = polar(to);
  const radius = lerp(a.radius, b.radius, t);
  const rise = lerp(a.rise, b.rise, t);
  const bearing = lerp(a.bearing, b.bearing, t);
  const lookAt: Vec3 = [lerp(from.lookAt[0], to.lookAt[0], t), lerp(from.lookAt[1], to.lookAt[1], t), lerp(from.lookAt[2], to.lookAt[2], t)];
  const flat = radius * Math.cos(rise);
  return { position: [lookAt[0] + flat * Math.sin(bearing), lookAt[1] + radius * Math.sin(rise), lookAt[2] + flat * Math.cos(bearing)], lookAt };
}

function stillOf(setting: DoorSetting, end: DoorPose, hue: FireHue | null, viewFrom: View): Still {
  return {
    hue,
    endHue: end.hue,
    sealed: end.sealed,
    token: setting.token,
    steps: setting.steps,
    ground: end.ground,
    visible: end.visible,
    viewFrom,
    viewTo: end.camera,
  };
}

/**
 * Round 26, lead decision: while a question is open the token stands proud of its seat, as if ready to be held out.
 * The contract's setting cannot say so (a question holds the door as a lookup does), so the screen tells the stage
 * (Stage `mode.asking`) and the stage tells the simulation. Only an unfired door with its token seated can ask.
 */
const proudOf = (setting: DoorSetting, asking: boolean): number => (asking && hueOf(setting.stance) === null && settledPose(setting).arm === 0 ? 1 : 0);

/** A door standing in a setting, with nothing in motion. */
function standing(setting: DoorSetting, asking = false): Sim {
  const end = settledPose(setting);
  const tracks = { ...tracksAt(valuesOfPose(end)), proud: trackAt(proudOf(setting, asking)) };
  return { step: 0, tracks, plan: emptyPlan(), still: stillOf(setting, end, end.hue, end.camera) };
}

/** No part moves into a sealed door: only its camera may travel (contract `DoorSetting.form`). */
function partsDiffer(a: DoorPose, b: DoorPose): boolean {
  const { camera: _a, ...partsA } = a;
  const { camera: _b, ...partsB } = b;
  return JSON.stringify(partsA) !== JSON.stringify(partsB);
}

function dissolves(from: DoorSetting, to: DoorState): boolean {
  if (to.arrival === 'dissolve') return true;
  return to.form === 'sealed' && partsDiffer(settledPose(from), settledPose(to));
}

/** The end pose from the first step, under a cross-dissolve that runs for 150 ms. Nothing travels, the token's stand included. */
function dissolving(to: DoorState, step: number, asking: boolean): Sim {
  const end = settledPose(to);
  const tracks = { ...tracksAt(valuesOfPose(end)), dissolve: trackAt(0), proud: trackAt(proudOf(to, asking)) };
  const plan = delayPlan(planOf({ dissolve: [rampTo(0, 1, RUNS.dissolve)] }), step);
  return { step, tracks, plan, still: stillOf(to, end, end.hue, end.camera) };
}

/** The token's stand: eased out or back on its own spring, or nothing when it is already where the state puts it. */
function proudPlan(now: number, to: DoorSetting, asking: boolean): Plan {
  const target = proudOf(to, asking);
  return planOf({ proud: now === target ? [] : [springTo(0, target, SPRINGS.proud, REST.unit)] });
}

/**
 * The `view` track of a camera sent onto a new arc, from where the camera stands. A camera at rest starts the arc at
 * rest. One caught in mid-flight keeps the speed it has along the new arc, as every other part keeps its speed
 * (sim.ts `overlay`): sent back the way it came, it runs on a little and turns round, and is never braked in one step.
 */
function viewTrackOnto(sim: Sim, from: View, to: View): Track {
  const { view } = sim.tracks;
  if (view.v === 0) return trackAt(0);
  const running = arcView(sim.still.viewFrom, sim.still.viewTo, view.x + view.v * SPRING_STEP_S);
  const along = arcView(from, to, SPRING_STEP_S);
  // Both in world units for one step: where the camera was going, and where the first step's share of the new arc leads.
  const velocity = running.position.map((value, i) => (value - (from.position[i] ?? 0)) / SPRING_STEP_S);
  const tangent = along.position.map((value, i) => (value - (from.position[i] ?? 0)) / SPRING_STEP_S);
  const reach = tangent.reduce((sum, value) => sum + value * value, 0);
  const onto = tangent.reduce((sum, value, i) => sum + value * (velocity[i] ?? 0), 0);
  return reach > 0 ? { ...trackAt(0), v: onto / reach } : trackAt(0);
}

/** Redirects a simulation toward a new state, from wherever its channels are now. */
function redirect(sim: Sim, from: DoorSetting, to: DoorState, asking: boolean): Sim {
  if (dissolves(from, to)) return dissolving(to, sim.step, asking);
  const end = settledPose(to);
  const travel = planTravel(valuesOf(sim.tracks), from, to);
  const next = delayPlan({ ...travel, proud: proudPlan(sim.tracks.proud.x, to, asking).proud }, sim.step);
  const laid = overlay(sim.tracks, sim.plan, next);
  const cameraMoves = next.view.length > 0;
  const viewFrom = cameraMoves ? poseOf(sim).camera : sim.still.viewFrom;
  const tracks = cameraMoves ? { ...laid.tracks, view: viewTrackOnto(sim, viewFrom, end.camera) } : laid.tracks;
  // A front that is leaving keeps its hue until it is gone.
  const hue = end.hue ?? (sim.tracks.fire.x > 0 ? sim.still.hue : null);
  return { step: sim.step, tracks, plan: laid.plan, still: { ...stillOf(to, end, hue, viewFrom), viewTo: cameraMoves ? end.camera : sim.still.viewTo } };
}

/**
 * The simulation of a state at its first instant: standing in the setting it comes from. `asking` is true while a
 * question is open (Stage `mode.asking`); the setting a state comes from is never one, so its token starts seated.
 */
export function startSim(state: DoorState, asking = false): Sim {
  return state.from === null ? standing(state, asking) : redirect(standing(state.from), state.from, state, asking);
}

export function advance(sim: Sim): Sim {
  return { ...sim, step: sim.step + 1, tracks: advanceTracks(sim.tracks, sim.plan, sim.step) };
}

export const isSettled = (sim: Sim): boolean => tracksSettled(sim.tracks, sim.plan, sim.step);

export function poseOf(sim: Sim): DoorPose {
  const { tracks, still } = sim;
  const fire = tracks.fire.x;
  return {
    leafDeg: tracks.leaf.x,
    boltDeg: tracks.bolt.x,
    arm: tracks.arm.x,
    hue: still.endHue !== null || fire > 0 ? still.hue : null,
    fire,
    sealed: still.sealed,
    beyond: tracks.beyond.x,
    spill: tracks.spill.x,
    corridor: tracks.corridor.x,
    env: tracks.env.x,
    sun: tracks.sun.x,
    recoil: tracks.recoil.x,
    yawRad: tracks.yaw.x,
    tipRad: [tracks.tipX.x, tracks.tipZ.x],
    camera: arcView(still.viewFrom, still.viewTo, tracks.view.x),
    roundels: { food: tracks.food.x, prayer: tracks.prayer.x, qibla: tracks.qibla.x, daily: tracks.daily.x },
    steps: still.steps,
    token: still.token,
    ground: still.ground,
    visible: still.visible,
    dissolve: tracks.dissolve.x,
    settled: isSettled(sim),
  };
}

/** Runs a simulation forward by up to `steps` steps. It stops early once nothing moves any more. */
function run(sim: Sim, steps: number): Sim {
  let current = sim;
  for (let i = 0; i < steps && !isSettled(current); i += 1) current = advance(current);
  return current;
}

/** No motion of the table runs longer than this. A plan that does is a defect, and is cut here. */
const LONGEST_MOTION_MS = 20_000;

/**
 * Round 19: a pose with the angle of the trailing bar, which on a stop makes the bolt's moves a beat
 * behind the leading one (motion.ts `PHASES.stop.trail`). The contract's pose has one bolt angle.
 */
export interface DoorFrame {
  readonly pose: DoorPose;
  readonly trailDeg: number;
  /** Round 26: how far the token stands proud of its seat while a question is open, 0 seated to 1 (dims `TOKEN_PROUD`). */
  readonly proud: number;
}

export const frameOf = (sim: Sim): DoorFrame => ({ pose: poseOf(sim), trailDeg: sim.tracks.boltTrail.x, proud: sim.tracks.proud.x });

/** The door, its trailing bar and its token's stand `tMs` milliseconds after `doorState` was asked for. */
export const frameAt = (doorState: DoorState, tMs: number, asking = false): DoorFrame =>
  frameOf(run(startSim(doorState, asking), Math.min(stepsAt(tMs), stepsAt(LONGEST_MOTION_MS))));

/**
 * The door `tMs` milliseconds after `doorState` was asked for. Pure. A time that is negative
 * or not a number is read as zero.
 */
export const poseAt: PoseAt = (doorState, tMs) => frameAt(doorState, tMs).pose;

/** How long a state takes to come to rest, in milliseconds: the `ms` of its `animate` effect. */
export function settleMsOf(doorState: DoorState): number {
  return msOfSteps(run(startSim(doorState), stepsAt(LONGEST_MOTION_MS)).step);
}

/** The door between frames: a running simulation and the part of a step the last frame left over. */
export interface Live {
  readonly sim: Sim;
  readonly remainderS: number;
  /** The setting the door is heading for, or standing in. */
  readonly target: DoorState;
}

export function startLive(state: DoorState, asking = false): Live {
  return { sim: startSim(state, asking), remainderS: 0, target: state };
}

/** Sends a live door toward a new state. Its moving parts carry on from where they are, on the clock they were on. */
export function retarget(live: Live, state: DoorState, asking = false): Live {
  return { sim: redirect(live.sim, live.target, state, asking), remainderS: live.remainderS, target: state };
}

/** Advances a live door by one frame of `frameS` seconds, in whole fixed steps. A door at rest carries no time over. */
export function advanceLive(live: Live, frameS: number): Live {
  const taken = takeSteps(live.remainderS, frameS);
  const sim = run(live.sim, taken.steps);
  return { ...live, sim, remainderS: isSettled(sim) ? 0 : taken.remainderS };
}

/**
 * What a live door draws. The simulation stands on a whole step and the frame on the display usually does not, so the
 * numbers drawn are blended from that step toward the next by the part of a step left over (spring.ts `stepShare`).
 * This sits above the simulation: the steps themselves, `poseAt` and every frozen shot are untouched by it, and a
 * door at rest, with nothing left over, is drawn exactly as its step stands.
 */
export function liveFrame(live: Live): DoorFrame {
  const share = stepShare(live.remainderS);
  if (share === 0) return frameOf(live.sim);
  const between = frameOf({ ...live.sim, tracks: blendTracks(live.sim.tracks, advance(live.sim).tracks, share) });
  return { ...between, pose: { ...between.pose, settled: isSettled(live.sim) } };
}
