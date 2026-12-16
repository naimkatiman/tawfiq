/**
 * The phone, as the effect runner sees it: every device function of the app, bound to the
 * leaf that owns it. Nothing here decides anything.
 *
 * It also holds what can be known of the phone with nothing asked of the person: the reader made ready ahead of
 * the first check (`warmUp`), and whether the browser is already known to say yes to a check (`knownToStart`).
 */
import { startCamera, stopCamera } from '../camera/stream';
import { holdWake, releaseWake } from '../camera/wake';
import { vibrate } from '../feedback/haptics';
import { cue, setSoundEnabled } from '../feedback/sound';
import { createDetector } from '../food/detector';
import { lookup } from '../food/lookup';
import { speak } from '../i18n/speak';
import { startSensors, stopSensors } from '../qibla/sensors';
import type { Check } from '../contract';
import type { Devices } from './ports';

/** What the browser will tell of a permission without prompting for it (`Permissions.query`). */
type Standing = 'camera' | 'geolocation';
const STANDINGS: readonly Standing[] = ['camera', 'geolocation'];

/** The browser's word on each, which it keeps up to date itself. One it would not give is not here. */
const standings = new Map<Standing, PermissionStatus>();
/** The compass has started on this page. A browser that prompts for it does not prompt the same page twice. */
let compassStarted = false;

export const browserDevices: Devices = {
  startCamera,
  stopCamera,
  createDetector,
  lookup,
  startSensors: (onReading) =>
    startSensors(onReading).then((outcome) => {
      compassStarted ||= outcome.started;
      return outcome;
    }),
  stopSensors,
  holdWake,
  releaseWake,
  vibrate,
  cue,
  setSoundEnabled,
  speak,
  // Written out here so a build without the flag holds no trace of the pose code, not even its chunk.
  filmed: import.meta.env.VITE_FILMED === '1' ? () => import('./filmed') : null,
};

/** `VITE_FILMED=1`: the filmed prayer path is part of this build (spec section 2). Off until a clinician answers C3. */
export const FILMED_BUILD: boolean = import.meta.env.VITE_FILMED === '1';

/**
 * Makes ready what the first check needs and no one has to be asked for: the barcode reader. On a phone with no
 * reader of its own that is a chunk and the one WASM file, both from this origin and both in the offline cache
 * (spec 9.5), compiled here so the first look through the door does not wait for them. Nothing is asked of the
 * camera or the sensors, nothing leaves the phone and no lookup is made (L18, L24). The reader keeps what it loaded,
 * so the food check finds it there; a load that fails is forgotten and tried again by that check.
 */
export function warmUp(): void {
  void createDetector().catch(() => undefined);
}

/** One standing, or null from a browser that has no such question or does not know the name. */
function standingOf(name: Standing): Promise<PermissionStatus | null> {
  try {
    return navigator.permissions.query({ name: name as PermissionName }).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

/**
 * Reads how the camera and the location stand with the browser. A query is not a request: it opens no prompt,
 * starts no device and sends nothing (L18, L24). The browser changes what it gave when the person answers a prompt
 * or changes a setting, so this is read once.
 */
export function readStandings(): void {
  if (typeof navigator === 'undefined' || typeof navigator.permissions?.query !== 'function') return;
  for (const name of STANDINGS) {
    void standingOf(name).then((standing) => {
      if (standing !== null) standings.set(name, standing);
    });
  }
}

const granted = (name: Standing): boolean => standings.get(name)?.state === 'granted';

/**
 * Whether the browser is known to say yes when `check` asks it: the camera already granted, or for the qibla the
 * location granted and the compass started once on this page. Anything short of known is false, a browser that
 * tells nothing included, and the door then waits for the answer like the words do (`stageDoor`). A yes can still
 * end in a refusal, when the camera is in use elsewhere or no position comes; that is rare, and the door then
 * comes back from where it went.
 */
export function knownToStart(check: Check): boolean {
  return check === 'qibla' ? compassStarted && granted('geolocation') : granted('camera');
}
