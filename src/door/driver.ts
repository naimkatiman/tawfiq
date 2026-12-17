/**
 * What the stage is asked to show, and what that means frame by frame. No React and no
 * three: the canvas component calls `drive` when its props change and `tick` on every frame
 * it draws, and stops asking for frames when `tick` says the door is at rest.
 */
import { assertNever, type DoorBeat, type DoorPose, type DoorSetting, type DoorState } from '../contract';
import { dueBeat, type DueBeat } from './beat';
import { advanceLive, frameAt, isSettled, liveFrame, poseOf, retarget, startLive, type Live } from './poses';
import { FIRST_FRAME_S } from './spring';

/**
 * `pose`: one finished pose, drawn as it is. `frozen`: a state at a fixed time, which is
 * what a shot is. `live`: a state the door travels to in real time. Round 26: `asking` is
 * true while a question is open, and the token then stands proud of its seat (poses.ts).
 */
export type StageSource =
  | { readonly kind: 'pose'; readonly pose: DoorPose }
  | { readonly kind: 'frozen'; readonly state: DoorState; readonly timeMs: number; readonly asking?: boolean | undefined }
  | { readonly kind: 'live'; readonly state: DoorState; readonly asking?: boolean | undefined };

const askingOf = (source: StageSource): boolean => source.kind !== 'pose' && source.asking === true;

export interface DriverOptions {
  /** `prefers-reduced-motion`: every arrival becomes the 150 ms cross-dissolve to the end pose. */
  readonly reducedMotion: boolean;
}

export interface Driver {
  readonly source: StageSource;
  /** Names what is being shown, so the same request in a new object changes nothing. */
  readonly key: string;
  readonly live: Live | null;
  /** When the last frame of a running motion was drawn. Null while the door is at rest. */
  readonly lastMs: number | null;
  /** The beat the running move has yet to reach (beat.ts). Null when the move has none, or has reached it. */
  readonly due: DueBeat | null;
}

const settingOf = (state: DoorSetting): DoorSetting => ({
  stance: state.stance,
  form: state.form,
  token: state.token,
  view: state.view,
  backing: state.backing,
  corridor: state.corridor,
  steps: state.steps,
  roundel: state.roundel,
  visible: state.visible,
});

function keyOf(source: StageSource): string {
  switch (source.kind) {
    case 'pose':
      return `pose:${JSON.stringify(source.pose)}`;
    case 'frozen':
      return `frozen:${source.timeMs}:${askingOf(source)}:${JSON.stringify(source.state)}`;
    case 'live':
      // Where the door is going is the request. Where the screen model thinks it came from is not.
      return `live:${askingOf(source)}:${JSON.stringify(settingOf(source.state))}`;
    default:
      return assertNever(source);
  }
}

/** The live stage may turn a travel into a dissolve. It never turns a dissolve into a travel. */
const arriving = (state: DoorState, options: DriverOptions): DoorState =>
  options.reducedMotion && state.arrival === 'travel' ? { ...state, arrival: 'dissolve' } : state;

export function startDriver(source: StageSource, options: DriverOptions): Driver {
  const live = source.kind === 'live' ? startLive(arriving(source.state, options), askingOf(source)) : null;
  const due = source.kind === 'live' ? dueBeat(source.state.from, source.state, options.reducedMotion, 0) : null;
  return { source, key: keyOf(source), live, lastMs: null, due };
}

/** Takes a new request. The driver it returns is the one it was given when nothing changed. */
export function drive(driver: Driver, source: StageSource, options: DriverOptions): Driver {
  const key = keyOf(source);
  if (key === driver.key) return driver;
  if (source.kind !== 'live' || driver.live === null) return startDriver(source, options);
  const moving = !poseOf(driver.live.sim).settled;
  const live = retarget(driver.live, arriving(source.state, options), askingOf(source));
  // A change that leaves the door in the stance it is travelling to (its token, its backing) still owes that move's beat.
  const owed = driver.due?.beat === source.state.stance.pose ? driver.due : null;
  const due = dueBeat(driver.live.target, source.state, options.reducedMotion, driver.live.sim.step) ?? owed;
  // A door in motion carries on from where it is, on the same clock. A door at rest starts its move on its next frame.
  return moving ? { ...driver, source, key, live, due } : { source, key, live, lastMs: null, due };
}

export interface Ticked {
  readonly driver: Driver;
  readonly pose: DoorPose;
  /** Round 19: the angle of the trailing bar (poses.ts `DoorFrame`). */
  readonly trailDeg: number;
  /** Round 26: the token's stand while a question is open (poses.ts `DoorFrame`). */
  readonly proud: number;
  /** True when the door is still moving and another frame must be drawn. */
  readonly again: boolean;
  /** The beat this frame reached, once per move: the door has delivered its answer (beat.ts). Null on every other frame. */
  readonly beat: DoorBeat | null;
}

/**
 * The time a frame at `nowMs` pays for. A frame of a running motion pays for the time since the frame before it. The
 * first frame of a move pays for `FIRST_FRAME_S`: however long the canvas stood idle before it, none of that time is
 * in it, and it is never the pose the door already stood in. A door with nowhere to go pays nothing.
 */
function elapsedS(driver: Driver, live: Live, nowMs: number): number {
  if (driver.lastMs !== null) return (nowMs - driver.lastMs) / 1000;
  return isSettled(live.sim) ? 0 : FIRST_FRAME_S;
}

/** The pose to draw now. `nowMs` is any clock that counts milliseconds: the canvas hands it the display's frame time. */
export function tick(driver: Driver, nowMs: number): Ticked {
  const { source } = driver;
  if (source.kind === 'pose') return { driver, pose: source.pose, trailDeg: source.pose.boltDeg, proud: 0, again: false, beat: null };
  if (source.kind === 'frozen') return { driver, ...frameAt(source.state, source.timeMs, askingOf(source)), again: false, beat: null };
  const before = driver.live ?? startLive(source.state, askingOf(source));
  const live = advanceLive(before, elapsedS(driver, before, nowMs));
  const { pose, trailDeg, proud } = liveFrame(live);
  const again = !pose.settled;
  // A door that came to rest with its beat still owed has delivered it all the same: nothing that waits is left waiting.
  const reached = driver.due !== null && (live.sim.step >= driver.due.step || !again);
  return { driver: { ...driver, live, lastMs: again ? nowMs : null, due: reached ? null : driver.due }, pose, trailDeg, proud, again, beat: reached ? (driver.due?.beat ?? null) : null };
}
