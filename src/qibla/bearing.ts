export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

/** Centre of the Kaaba, Masjid al-Haram, Makkah. */
export const KAABA: Coordinates = { latitude: 21.4225, longitude: 39.8262 };

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

function assertOnGlobe({ latitude, longitude }: Coordinates): void {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError(`Latitude must be between -90 and 90, received ${latitude}`);
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError(`Longitude must be between -180 and 180, received ${longitude}`);
  }
}

/**
 * Initial great-circle bearing from `from` to the Kaaba, in degrees clockwise from true north,
 * in the range [0, 360).
 */
export function qiblaBearing(from: Coordinates): number {
  assertOnGlobe(from);
  const phi1 = toRadians(from.latitude);
  const phi2 = toRadians(KAABA.latitude);
  const deltaLambda = toRadians(KAABA.longitude - from.longitude);
  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Signed shortest way round the circle from `to` to `from`, in degrees, in the range [-180, 180).
 * `angularDifference(10, 350)` is 20: heading 10 is 20 degrees clockwise of heading 350.
 */
export function angularDifference(from: number, to: number): number {
  const wrapped = (((from - to) % 360) + 540) % 360 - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}
