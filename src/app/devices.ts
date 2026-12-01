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
