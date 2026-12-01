/**
 * Names shared between the machine and the modules that touch the phone: the camera, the
 * compass, the haptics, the sounds and the framing check. Patterns, cue synthesis and
 * thresholds stay in the leaves that own them. Only the names cross the boundary.
 */
import { memberOf } from './member';

/** Rear reads a barcode (food). Front watches the framing and the prayer (filmed build). */
export const CAMERA_FACINGS = ['rear', 'front'] as const;
export type CameraFacing = (typeof CAMERA_FACINGS)[number];

/** The `name` of the error `getUserMedia` rejects with, as far as S17 tells them apart. */
export const CAMERA_ERROR_NAMES = [
  'NotAllowedError',
  'NotFoundError',
  'NotReadableError',
  'OverconstrainedError',
  'AbortError',
] as const;
export type CameraErrorName = (typeof CAMERA_ERROR_NAMES)[number];

export const isCameraErrorName = memberOf(CAMERA_ERROR_NAMES);

/** The name reported for a failure S17 has no line of its own for. */
const UNLISTED_CAMERA_ERROR: CameraErrorName = 'AbortError';

/**
 * The name to report for whatever `startCamera` caught. A browser can also reject with a
 * name outside the list (`SecurityError`, `TypeError`), or throw something that is no error
 * at all. None of those says the person refused, so they are filed with the names that show
 * "Camera cannot start." and never with the one that shows "Camera is blocked."
 */
export function cameraErrorNameOf(name: unknown): CameraErrorName {
  return isCameraErrorName(name) ? name : UNLISTED_CAMERA_ERROR;
}

/** Which pair of lines S17 shows: "Camera is blocked." or "Camera cannot start." */
export type CameraFault = 'blocked' | 'unavailable';

export const CAMERA_FAULT: Readonly<Record<CameraErrorName, CameraFault>> = {
  NotAllowedError: 'blocked',
  NotFoundError: 'unavailable',
  NotReadableError: 'unavailable',
  OverconstrainedError: 'unavailable',
  AbortError: 'unavailable',
};

/**
 * What the trust in a compass heading rested on (section 6.3). The qibla gate is not the same
 * test on every phone, and the source view has to say so after an estimate.
 *
 * `declared`: the phone states an accuracy for its heading (iOS `webkitCompassAccuracy`) and
 * the gate held it to the alignment band.
 * `undeclared`: the phone states none (Android), so the gate could only measure how steady
 * the heading was. The source view then says that the phone gives no accuracy figure.
 * `unread`: no heading was read at all, as when a permission was refused.
 */
export const COMPASS_ACCURACIES = ['declared', 'undeclared', 'unread'] as const;
export type CompassAccuracy = (typeof COMPASS_ACCURACIES)[number];

export const isCompassAccuracy = memberOf(COMPASS_ACCURACIES);

/** One vibration pattern each (section 9.2). `lock` is the second matching barcode read. */
export const HAPTIC_CUES = ['lock', 'proceed', 'stop', 'ask'] as const;
export type HapticCue = (typeof HAPTIC_CUES)[number];

/** The three synthesized cues. Off by default and the first thing to cut. */
export const SOUND_CUES = ['proceed', 'stop', 'ask'] as const;
export type SoundCue = (typeof SOUND_CUES)[number];

/** How many of the four framing conditions hold (S10). Each closes the leaves by a quarter. */
export type FramingCount = 0 | 1 | 2 | 3 | 4;

/** The one hint S10 shows at a time. `sideways` is also acted by the door. */
export const FRAMING_HINTS = ['sideways', 'light'] as const;
export type FramingHint = (typeof FRAMING_HINTS)[number];
