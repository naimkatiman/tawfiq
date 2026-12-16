/**
 * The phone, as the effect runner sees it: every device function of the app, bound to the
 * leaf that owns it. Nothing here decides anything.
 */
import { startCamera, stopCamera } from '../camera/stream';
import { holdWake, releaseWake } from '../camera/wake';
import { vibrate } from '../feedback/haptics';
import { cue, setSoundEnabled } from '../feedback/sound';
import { createDetector } from '../food/detector';
import { lookup } from '../food/lookup';
import { speak } from '../i18n/speak';
import { startSensors, stopSensors } from '../qibla/sensors';
import type { Devices } from './ports';

export const browserDevices: Devices = {
  startCamera,
  stopCamera,
  createDetector,
  lookup,
  startSensors: (onReading) => startSensors(onReading),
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
