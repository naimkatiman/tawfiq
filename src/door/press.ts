/**
 * A roundel under a thumb. The canvas answers the touch itself, in the same frame, with the
 * moves of the motion table: down onto the socket in 50 ms where it stops dead, back up on a
 * spring. The app state arrives a moment later and `applyPose` takes whichever of the two
 * has pushed the roundel further.
 */
import type { PlinthDoor } from '../contract';
import { ROUNDEL } from './dims';
import { REST, RUNS, SPRINGS } from './motion';
import { advanceTrack, rampTo, springTo, trackAt, trackSettled, type Segment, type Track } from './sim';
import { CLOCK_AT_START, type StepClock } from './spring';

export interface Press {
  readonly check: PlinthDoor;
  /** True while the pointer is down on the roundel. */
  readonly held: boolean;
  readonly track: Track;
  readonly plan: readonly Segment[];
  /** Steps taken since the plan began. */
  readonly step: number;
  /** True once the roundel is seated, or back at rest. */
  readonly settled: boolean;
}

/**
 * Whether the roundels are buttons on the door a screen shows. A roundel opens a check from Home and from nowhere
 * else. Once the door belongs to a check (Scene `mode`), the four stand as the plinth's marks of which check that
 * is, and a mark that sank under a thumb and sprang back would promise an answer it does not give.
 */
export const roundelsLive = (mode: PlinthDoor | null): boolean => mode === null;

/**
 * A pointer went down on a roundel. One that is still on its way back up from the press before is caught where it
 * is and travels down from there; any other roundel starts from its rest.
 */
export function pressDown(before: Press | null, check: PlinthDoor): Press {
  const track = before !== null && before.check === check ? { ...before.track, active: -1 } : trackAt(0);
  return { check, held: true, track, plan: [rampTo(0, -ROUNDEL.travel, RUNS.press)], step: 0, settled: false };
}

/** A press and the clock its frames are stepped on. */
export interface HeldPress {
  readonly press: Press;
  readonly clock: StepClock;
}

/**
 * A pointer went down on a roundel on the door of `by.mode`. It seats the roundel only where the roundels are
 * buttons (`roundelsLive`), and only for the pointer whose release a browser turns into the click a check opens on:
 * the first finger, or the mouse. A second finger opens nothing, so it seats nothing. A roundel already moving keeps
 * its clock. Returns `before` itself when no press begins.
 */
export function pressStart(before: HeldPress | null, check: PlinthDoor, by: { readonly mode: PlinthDoor | null; readonly primary: boolean }): HeldPress | null {
  if (!roundelsLive(by.mode) || !by.primary) return before;
  const moving = before !== null && !before.press.settled;
  return { press: pressDown(before?.press ?? null, check), clock: moving ? before.clock : CLOCK_AT_START };
}

/**
 * A door that arrives by cross-dissolve (a sealed repeat, reduced motion) takes no spring motion with it (L13):
 * a roundel still springing back from the tap that opened it is let go at once.
 */
export const pressForPose = (held: HeldPress | null, dissolving: boolean): HeldPress | null => (dissolving ? null : held);

/** The pointer was lifted, or left the canvas. */
export function pressUp(press: Press): Press {
  if (!press.held) return press;
  return { ...press, held: false, track: { ...press.track, active: -1 }, plan: [springTo(0, 0, SPRINGS.release, REST.travel)], step: 0, settled: false };
}

export function advancePress(press: Press, steps: number): Press {
  if (!Number.isFinite(steps) || steps <= 0 || press.settled) return press;
  let { track, step } = press;
  for (let i = 0; i < steps && !trackSettled(track, press.plan, step); i += 1) {
    track = advanceTrack(track, press.plan, step);
    step += 1;
  }
  return { ...press, track, step, settled: trackSettled(track, press.plan, step) };
}

/**
 * What `applyPose` needs: the roundel and how far it has travelled. Null once a released roundel is back. `share` is
 * how far the frame stands past the press's last whole step (spring.ts `stepShare`): the travel drawn is that far on
 * toward the next step, as the door's own channels are drawn (poses.ts `liveFrame`).
 */
export function pressedNow(press: Press | null, share = 0): { readonly check: PlinthDoor; readonly travel: number } | null {
  if (press === null || (!press.held && press.settled)) return null;
  const { x } = press.track;
  const next = share > 0 && !press.settled ? advanceTrack(press.track, press.plan, press.step).x : x;
  return { check: press.check, travel: x + (next - x) * share };
}
