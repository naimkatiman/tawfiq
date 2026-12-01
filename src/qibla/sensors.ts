/**
 * Starts and stops the compass and the location for the qibla check (spec section 9.2, law L24).
 *
 * `startSensors` must be called inside the DOM click handler of the tap. Its first statement
 * asks for the orientation permission when the browser has that function (iOS), before any
 * `await`, because that call is refused outside a user gesture and a refusal would read as a
 * denial. Geolocation is requested only after the orientation answer arrives, so two prompts
 * never stack. Nothing here sees the ruleset and nothing leaves the phone.
 *
 * Location comes back in the outcome, not through `onReading`, so that it can never arrive
 * before the machine knows the sensors started. Orientation readings and ticks come through
 * `onReading` for as long as the session lives, and the caller feeds both to `reduceQibla`.
 */
import type { Coordinates } from './bearing';
import type { QiblaInput } from './gate';

/** Spec 6.3: coarse location is enough, and a person who waits longer than this has refused. */
const LOCATION_TIMEOUT_MS = 10_000;
/** How often the gate hears from the sensors when no reading arrives, so it can give up and see a stall. */
const TICK_MS = 250;

export type SensorsOutcome =
  | { readonly started: true; readonly position: Coordinates }
  /** `stopped` means `stopSensors` or a newer `startSensors` ended this session first. */
  | { readonly started: false; readonly reason: 'orientation' | 'location' | 'stopped' };

/** The fields of a `deviceorientation` event the module reads. The webkit pair exists on iOS only. */
export interface OrientationFields {
  readonly alpha: number | null;
  readonly beta: number | null;
  readonly gamma: number | null;
  readonly absolute?: boolean;
  readonly webkitCompassHeading?: number;
  readonly webkitCompassAccuracy?: number;
}

export type OrientationEventName = 'deviceorientation' | 'deviceorientationabsolute';

export interface PositionRequest {
  readonly enableHighAccuracy: boolean;
  readonly timeout: number;
}

/** Everything the module needs from the browser, so a test can stand in for it. */
export interface SensorEnv {
  /** Null where the browser has no orientation permission to ask for (Android, desktop). */
  readonly requestOrientationPermission: (() => Promise<string>) | null;
  readonly getPosition: (onSuccess: (position: Coordinates) => void, onFailure: () => void, request: PositionRequest) => void;
  readonly listen: (name: OrientationEventName, handler: (fields: OrientationFields) => void) => void;
  readonly unlisten: (name: OrientationEventName, handler: (fields: OrientationFields) => void) => void;
  /** Whether the browser fires `deviceorientationabsolute`, whose alpha is earth-referenced. */
  readonly hasAbsoluteEvent: boolean;
  readonly screenAngle: () => number;
  /** Runs `fn` every `ms` and returns the function that stops it. */
  readonly every: (fn: () => void, ms: number) => () => void;
}

interface Session {
  live: boolean;
  readonly undo: (() => void)[];
}

let current: Session | null = null;

const finiteOrNull = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Browser-backed environment. Outside a browser every request fails, so nothing throws. */
export function browserEnv(): SensorEnv {
  const hasWindow = typeof window !== 'undefined';
  const orientation =
    typeof DeviceOrientationEvent === 'undefined'
      ? null
      : (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> });
  const ask = orientation?.requestPermission;
  return {
    requestOrientationPermission: typeof ask === 'function' ? () => ask.call(orientation) : null,
    getPosition: (onSuccess, onFailure, request) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        onFailure();
        return;
      }
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => onSuccess({ latitude: coords.latitude, longitude: coords.longitude }),
        () => onFailure(),
        request,
      );
    },
    listen: (name, handler) => {
      if (hasWindow) window.addEventListener(name, handler as unknown as EventListener);
    },
    unlisten: (name, handler) => {
      if (hasWindow) window.removeEventListener(name, handler as unknown as EventListener);
    },
    hasAbsoluteEvent: hasWindow && 'ondeviceorientationabsolute' in window,
    screenAngle: () => (typeof screen === 'undefined' ? 0 : (screen.orientation?.angle ?? 0)),
    every: (fn, ms) => {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
  };
}

/**
 * One orientation event as a gate input. A plain `deviceorientation` alpha on Android is
 * relative to wherever the phone happened to be pointing when listening began, so it is read
 * as no heading unless the event says it is absolute.
 */
export function inputFromOrientation(fields: OrientationFields, env: Pick<SensorEnv, 'hasAbsoluteEvent' | 'screenAngle'>): QiblaInput {
  const compassHeading = finiteOrNull(fields.webkitCompassHeading);
  const earthReferenced = compassHeading !== null || env.hasAbsoluteEvent || fields.absolute === true;
  return {
    kind: 'orientation',
    reading: {
      alpha: earthReferenced ? finiteOrNull(fields.alpha) : null,
      beta: finiteOrNull(fields.beta),
      gamma: finiteOrNull(fields.gamma),
      webkitCompassHeading: compassHeading,
      screenAngle: env.screenAngle(),
    },
    compassAccuracy: compassHeading === null ? null : finiteOrNull(fields.webkitCompassAccuracy),
  };
}

/** Called synchronously by `startSensors`, so the prompt runs inside the tap. Any failure is a refusal. */
function askOrientation(env: SensorEnv): Promise<boolean> {
  const request = env.requestOrientationPermission;
  if (request === null) return Promise.resolve(true);
  try {
    return request().then(
      (answer) => answer === 'granted',
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

function locate(env: SensorEnv): Promise<Coordinates | null> {
  return new Promise((resolve) => {
    try {
      env.getPosition(resolve, () => resolve(null), { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS });
    } catch {
      resolve(null);
    }
  });
}

function end(session: Session): void {
  session.live = false;
  for (const undo of session.undo.splice(0)) undo();
  if (current === session) current = null;
}

function listen(session: Session, env: SensorEnv, onReading: (input: QiblaInput) => void): void {
  // The absolute event whenever it exists: Chrome also exposes requestPermission, and its plain
  // deviceorientation alpha is relative. iOS Safari has no absolute event and gives webkitCompassHeading.
  const name: OrientationEventName = env.hasAbsoluteEvent ? 'deviceorientationabsolute' : 'deviceorientation';
  const handler = (fields: OrientationFields): void => {
    if (session.live) onReading(inputFromOrientation(fields, env));
  };
  env.listen(name, handler);
  session.undo.push(() => env.unlisten(name, handler));
  session.undo.push(env.every(() => session.live && onReading({ kind: 'tick' }), TICK_MS));
}

export function startSensors(onReading: (input: QiblaInput) => void, env: SensorEnv = browserEnv()): Promise<SensorsOutcome> {
  const permission = askOrientation(env);
  if (current !== null) end(current);
  const session: Session = { live: true, undo: [] };
  current = session;

  return permission.then(async (granted): Promise<SensorsOutcome> => {
    if (!session.live) return { started: false, reason: 'stopped' };
    if (!granted) {
      end(session);
      return { started: false, reason: 'orientation' };
    }
    const position = await locate(env);
    if (!session.live) return { started: false, reason: 'stopped' };
    if (position === null) {
      end(session);
      return { started: false, reason: 'location' };
    }
    listen(session, env, onReading);
    return { started: true, position };
  });
}

/** Safe to call at any time, including twice and while a prompt is still open. */
export function stopSensors(): void {
  if (current !== null) end(current);
}
