import { describe, expect, it } from 'vitest';
import { KAABA, angularDifference, qiblaBearing } from './bearing';

// Independent cross-check: solve the same problem with 3D unit vectors instead of the
// spherical trigonometry formula used by the implementation.
function bearingByVectors(lat: number, lon: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const toVec = (la: number, lo: number): [number, number, number] => [
    Math.cos(rad(la)) * Math.cos(rad(lo)),
    Math.cos(rad(la)) * Math.sin(rad(lo)),
    Math.sin(rad(la)),
  ];
  const k = toVec(KAABA.latitude, KAABA.longitude);
  const north: [number, number, number] = [
    -Math.sin(rad(lat)) * Math.cos(rad(lon)),
    -Math.sin(rad(lat)) * Math.sin(rad(lon)),
    Math.cos(rad(lat)),
  ];
  const east: [number, number, number] = [-Math.sin(rad(lon)), Math.cos(rad(lon)), 0];
  const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const deg = (Math.atan2(dot(k, east), dot(k, north)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

describe('qiblaBearing', () => {
  const places = [
    { name: 'Sunway University', lat: 3.0661, lon: 101.602, about: 292.5 },
    { name: 'London', lat: 51.5074, lon: -0.1278, about: 119 },
    { name: 'New York', lat: 40.7128, lon: -74.006, about: 58.5 },
    { name: 'Jakarta', lat: -6.2088, lon: 106.8456, about: 295.1 },
    { name: 'Cape Town', lat: -33.9249, lon: 18.4241, about: 23.3 },
  ];

  for (const place of places) {
    it(`matches the vector method and the published value for ${place.name}`, () => {
      const bearing = qiblaBearing({ latitude: place.lat, longitude: place.lon });
      expect(Math.abs(angularDifference(bearing, bearingByVectors(place.lat, place.lon)))).toBeLessThan(1e-6);
      expect(Math.abs(angularDifference(bearing, place.about))).toBeLessThan(1);
    });
  }

  it('returns a bearing in the range 0 to 360', () => {
    for (let lat = -80; lat <= 80; lat += 20) {
      for (let lon = -180; lon < 180; lon += 30) {
        const bearing = qiblaBearing({ latitude: lat, longitude: lon });
        expect(bearing).toBeGreaterThanOrEqual(0);
        expect(bearing).toBeLessThan(360);
      }
    }
  });

  it('rejects coordinates outside the globe', () => {
    expect(() => qiblaBearing({ latitude: 91, longitude: 0 })).toThrow(RangeError);
    expect(() => qiblaBearing({ latitude: 0, longitude: 181 })).toThrow(RangeError);
    expect(() => qiblaBearing({ latitude: Number.NaN, longitude: 0 })).toThrow(RangeError);
  });
});

describe('angularDifference', () => {
  it('takes the short way round the circle, signed', () => {
    expect(angularDifference(10, 350)).toBe(20);
    expect(angularDifference(350, 10)).toBe(-20);
    expect(angularDifference(180, 0)).toBe(-180);
    expect(angularDifference(90, 90)).toBe(0);
  });
});
