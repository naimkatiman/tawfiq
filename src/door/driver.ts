/**
 * What the stage is asked to show, and what that means frame by frame. No React and no
 * three: the canvas component calls `drive` when its props change and `tick` on every frame
 * it draws, and stops asking for frames when `tick` says the door is at rest.
 */
import { assertNever, type DoorPose, type DoorSetting, type DoorState } from '../contract';
import { advanceLive, frameAt, liveFrame, poseOf, retarget, startLive, type Live } from './poses';
import { firstFrameS } from './spring';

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
  /** When a door at rest was asked to move: its first frame draws the time since then. Null once that frame is drawn. */
  readonly askedMs: number | null;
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
  return { source, key: keyOf(source), live, lastMs: null, askedMs: null };
}

/**
 * Takes a new request, made at `nowMs` on the clock `tick` is given. The driver it returns is the one it was given
 * when nothing changed.
 */
export function drive(driver: Driver, source: StageSource, options: DriverOptions, nowMs: number): Driver {
  const key = keyOf(source);
  if (key === driver.key) return driver;
  if (source.kind !== 'live' || driver.live === null) return startDriver(source, options);
  const moving = !poseOf(driver.live.sim).settled;
  const live = retarget(driver.live, arriving(source.state, options), askingOf(source));
  // A door in motion carries on from where it is, on the same clock. A door at rest starts its move from this request.
  return moving ? { ...driver, source, key, live } : { source, key, live, lastMs: null, askedMs: nowMs };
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
}

/**
 * The time a frame at `nowMs` pays for. A frame of a running motion pays for the time since the frame before it. The
 * first frame after rest pays for the time since the move was asked for, within the bounds of `firstFrameS`: however
 * long the canvas stood idle before the request, none of that time is in it. A door nobody asked to move pays nothing.
 */
function elapsedS(driver: Driver, nowMs: number): number {
  if (driver.lastMs !== null) return (nowMs - driver.lastMs) / 1000;
  return driver.askedMs === null ? 0 : firstFrameS(driver.askedMs, nowMs);
}

/** The pose to draw now. `nowMs` is any clock that counts milliseconds: the canvas hands it the display's frame time. */
export function tick(driver: Driver, nowMs: number): Ticked {
  const { source } = driver;
  if (source.kind === 'pose') return { driver, pose: source.pose, trailDeg: source.pose.boltDeg, proud: 0, again: false };
  if (source.kind === 'frozen') return { driver, ...frameAt(source.state, source.timeMs, askingOf(source)), again: false };
  const before = driver.live ?? startLive(source.state, askingOf(source));
  const live = advanceLive(before, elapsedS(driver, nowMs));
  const { pose, trailDeg, proud } = liveFrame(live);
  const again = !pose.settled;
  return { driver: { ...driver, live, lastMs: again ? nowMs : null, askedMs: null }, pose, trailDeg, proud, again };
}
