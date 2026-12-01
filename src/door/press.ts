/**
 * A roundel under a thumb. The canvas answers the touch itself, in the same frame, with the
 * moves of the motion table: down onto the socket in 50 ms where it stops dead, back up on a
 * spring. The app state arrives a moment later and `applyPose` takes whichever of the two
 * has pushed the roundel further.
 */
import type { Check } from '../contract';
import { ROUNDEL } from './dims';
import { REST, RUNS, SPRINGS } from './motion';
import { advanceTrack, rampTo, springTo, trackAt, trackSettled, type Segment, type Track } from './sim';

export interface Press {
  readonly check: Check;
  /** True while the pointer is down on the roundel. */
  readonly held: boolean;
  readonly track: Track;
  readonly plan: readonly Segment[];
  /** Steps taken since the plan began. */
  readonly step: number;
  /** True once the roundel is seated, or back at rest. */
  readonly settled: boolean;
}

/** A pointer went down on a roundel. */
export function pressDown(_before: Press | null, check: Check): Press {
  return { check, held: true, track: trackAt(0), plan: [rampTo(0, -ROUNDEL.travel, RUNS.press)], step: 0, settled: false };
}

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

/** What `applyPose` needs: the roundel and how far it has travelled. Null once a released roundel is back. */
export function pressedNow(press: Press | null): { readonly check: Check; readonly travel: number } | null {
  if (press === null || (!press.held && press.settled)) return null;
  return { check: press.check, travel: press.track.x };
}
