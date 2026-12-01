/**
 * The filmed prayer session (spec section 6.2), loaded as its own chunk and only in a build
 * made with `VITE_FILMED=1`.
 *
 * One loop reads a pose from the front camera. Until the framing check passes it feeds the
 * four framing conditions. After that it feeds the one prostration counter and the witness
 * latch, and tells nobody: the latch is read once, by the touch that ends the prayer, and it
 * never changes a verdict (L15).
 */
import type { Witness } from '../contract';
import { initialPrayerState, reducePrayer } from '../prayer/counter';
import { initialFramingState, reduceFraming } from '../prayer/framing';
import { sampleLuma } from '../prayer/luma';
import { closePose, detect, loadPose } from '../prayer/pose';
import { classifyPosture } from '../prayer/posture';
import { initialWitnessLatch, reduceWitness, witnessOf } from '../prayer/witness';
import type { PrayerSession, PrayerSessionOptions } from './ports';

export { closePose, loadPose };

export function startSession({ video, intended, dispatch, busy, probe }: PrayerSessionOptions): PrayerSession {
  let framing = initialFramingState();
  let prayer = initialPrayerState();
  let latch = initialWitnessLatch();
  let live = true;
  let frameId = 0;

  const stop = (): void => {
    if (!live) return;
    live = false;
    cancelAnimationFrame(frameId);
    // The model's memory is given back with the session, or it stays allocated for the life of the page.
    closePose();
  };

  const frame = (time: number): void => {
    if (!live) return;
    frameId = requestAnimationFrame(frame);
    // S10: pose inference pauses while a leaf is moving, so the door's frames are not competed for.
    if (!framing.ready && busy()) return;

    const started = performance.now();
    const seen = detect(video, time);
    if (seen.kind === 'skipped') return;
    if (seen.kind === 'failed') {
      // The runtime threw. Nothing it says after this can be trusted, so the session ends.
      stop();
      dispatch({ type: 'cameraFailed', name: 'AbortError' });
      return;
    }
    probe?.inferMs?.(performance.now() - started);
    const landmarks = seen.kind === 'pose' ? seen.landmarks : null;

    if (!framing.ready || framing.calibration === null) {
      const before = framing;
      framing = reduceFraming(framing, landmarks, sampleLuma(video), seen.timeMs);
      if (framing.met !== before.met || framing.hint !== before.hint || framing.ready !== before.ready) {
        dispatch({ type: 'framing', met: framing.met, hint: framing.hint, ready: framing.ready });
      }
      return;
    }
    prayer = reducePrayer(prayer, classifyPosture(landmarks, framing.calibration, seen.timeMs));
    latch = reduceWitness(latch, prayer, intended);
  };

  frameId = requestAnimationFrame(frame);

  return {
    stop,
    witness: (): Witness => witnessOf(latch, framing.ready),
  };
}
