/**
 * Turns off the usage metrics of the pose runtime.
 *
 * `@mediapipe/tasks-vision` 1.2.3 posts performance and usage metrics to
 * https://odml.pa.googleapis.com/v1/log, once a minute and again when a task is closed, and
 * has no option to turn that off (its README, "Privacy Notice", and the bundle, read and run
 * by the builder of this leaf). No frame is in them, but the app's promise is that nothing
 * leaves the phone except barcode digits (spec law 5, L18). The header policy already refuses
 * the request. This removes the attempt, so the promise does not rest on a header alone and
 * no blocked request shows up as a policy violation.
 *
 * The task keeps its metrics in an object that holds a sender, and the sender is the one
 * object two levels in whose class has both a `flush` and a `close`. Those two names are not
 * minified; the names of the fields that lead to it are, which is why the sender is found by
 * its shape. The package is pinned to an exact version, and `pose.ts` refuses to run a task
 * in which no sender was found.
 */

type Walkable = Readonly<Record<string, unknown>>;

interface Sender {
  flush: (done?: () => void) => void;
  readonly close: () => void;
}

/** The plain objects held directly by `value`. Arrays and byte buffers are data, not structure. */
function childObjects(value: object): readonly Walkable[] {
  return Object.values(value).filter(
    (child): child is Walkable => typeof child === 'object' && child !== null && !Array.isArray(child) && !ArrayBuffer.isView(child),
  );
}

const isSender = (value: Walkable): value is Walkable & Sender =>
  typeof value['flush'] === 'function' && typeof value['close'] === 'function';

/**
 * Makes every metrics sender inside `task` send nothing, and returns how many it found. A
 * flush set up on a timer before this call is covered too, since it calls through the same
 * object.
 */
export function silenceMetrics(task: object): number {
  let silenced = 0;
  for (const holder of childObjects(task)) {
    for (const candidate of childObjects(holder)) {
      if (!isSender(candidate)) continue;
      try {
        // The runtime passes a callback to hear that the queue went out. It is told so at once.
        candidate.flush = (done) => done?.();
        silenced += 1;
      } catch {
        // An object that cannot be changed was not silenced, and the count says so.
      }
    }
  }
  return silenced;
}
