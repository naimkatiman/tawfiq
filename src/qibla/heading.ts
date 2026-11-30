export interface OrientationReading {
  /** Rotation about the z axis, degrees. Must be earth-referenced (absolute). */
  readonly alpha: number | null;
  /** Front-to-back tilt, degrees. */
  readonly beta: number | null;
  /** Left-to-right tilt, degrees. */
  readonly gamma: number | null;
  /** iOS Safari only: compass heading of the top of the screen, degrees clockwise from north. */
  readonly webkitCompassHeading?: number | null;
  /** The value of screen.orientation.angle, degrees. */
  readonly screenAngle?: number;
}

export interface HeadingResult {
  /** Degrees clockwise from north, [0, 360), or null when the sensor has no reading. */
  readonly heading: number | null;
  /** Which device axis the heading describes. */
  readonly reference: 'screen-top' | 'rear-camera';
  /** How the phone is held. A qibla reading is only trusted when `flat`. */
  readonly posture: 'flat' | 'held-up' | 'unknown';
}

/** Above this front-to-back tilt the phone is held up and the rear camera direction is what matters. */
const HELD_UP_BETA_DEGREES = 45;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;
const normalize = (degrees: number): number => ((degrees % 360) + 360) % 360;

/**
 * Compass heading from a device orientation reading.
 *
 * Lying flat, the heading is where the top of the screen points. Held up to look through the
 * camera, it is where the rear camera points. Both come from the device-to-earth rotation
 * R = Rz(alpha) Rx(beta) Ry(gamma), applied to the screen-top axis (0, 1, 0) or the camera
 * axis (0, 0, -1), then projected onto east and north.
 */
export function headingFromOrientation(reading: OrientationReading): HeadingResult {
  const { alpha, beta, gamma, webkitCompassHeading, screenAngle = 0 } = reading;
  const heldUp =
    beta !== null && Math.abs(beta) > HELD_UP_BETA_DEGREES && Math.abs(beta) < 180 - HELD_UP_BETA_DEGREES;
  const posture = beta === null ? 'unknown' : heldUp ? 'held-up' : 'flat';

  // The iOS value always describes the top of the screen, whatever the tilt.
  if (typeof webkitCompassHeading === 'number' && Number.isFinite(webkitCompassHeading)) {
    return { heading: normalize(webkitCompassHeading + screenAngle), reference: 'screen-top', posture };
  }
  const reference = heldUp ? 'rear-camera' : 'screen-top';
  if (alpha === null || beta === null || gamma === null) return { heading: null, reference, posture };

  const [a, b, g] = [toRadians(alpha), toRadians(beta), toRadians(gamma)];
  const [east, north] = heldUp
    ? [
        -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g),
        -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g),
      ]
    : [-Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b)];
  return { heading: normalize(toDegrees(Math.atan2(east, north)) + screenAngle), reference, posture };
}
