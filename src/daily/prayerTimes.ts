/**
 * Offline astronomical prayer-time calculator (zero network calls, L18).
 *
 * Uses USNO low-precision solar ephemeris (declination and equation of time accurate to within
 * about one minute across the globe). Supports JAKIM Malaysia, MUIS Singapore, Muslim World
 * League, Umm al-Qura and ISNA angles, plus Shafi'i (1x) and Hanafi (2x) Asr shadow lengths.
 */
import type { Lang } from '../contract';

export const PRAYER_SLOTS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerSlot = (typeof PRAYER_SLOTS)[number];

export const METHOD_IDS = ['jakim', 'muis', 'mwl', 'makkah', 'isna'] as const;
export type MethodId = (typeof METHOD_IDS)[number];

export type AsrSchool = 'shafii' | 'hanafi';

export interface PrayerMethod {
  readonly id: MethodId;
  readonly label: Readonly<Record<Lang, string>>;
  readonly fajrDeg: number;
  readonly ishaDeg: number | null;
  readonly ishaAfterMaghribMin: number | null;
  /** Small safety margin (ihtiyat) in minutes applied to obligatory prayer starts. */
  readonly ihtiyatMin: number;
}

export const PRAYER_METHODS: Readonly<Record<MethodId, PrayerMethod>> = {
  jakim: {
    id: 'jakim',
    label: { en: 'JAKIM Malaysia (20 / 18)', ms: 'JAKIM Malaysia (20 / 18)' },
    fajrDeg: 20,
    ishaDeg: 18,
    ishaAfterMaghribMin: null,
    ihtiyatMin: 2,
  },
  muis: {
    id: 'muis',
    label: { en: 'MUIS Singapore (20 / 18)', ms: 'MUIS Singapura (20 / 18)' },
    fajrDeg: 20,
    ishaDeg: 18,
    ishaAfterMaghribMin: null,
    ihtiyatMin: 1,
  },
  mwl: {
    id: 'mwl',
    label: { en: 'Muslim World League (18 / 17)', ms: 'Liga Dunia Islam (18 / 17)' },
    fajrDeg: 18,
    ishaDeg: 17,
    ishaAfterMaghribMin: null,
    ihtiyatMin: 0,
  },
  makkah: {
    id: 'makkah',
    label: { en: 'Umm al-Qura (18.5 / 90m)', ms: 'Umm al-Qura (18.5 / 90m)' },
    fajrDeg: 18.5,
    ishaDeg: null,
    ishaAfterMaghribMin: 90,
    ihtiyatMin: 0,
  },
  isna: {
    id: 'isna',
    label: { en: 'ISNA North America (15 / 15)', ms: 'ISNA Amerika Utara (15 / 15)' },
    fajrDeg: 15,
    ishaDeg: 15,
    ishaAfterMaghribMin: null,
    ihtiyatMin: 0,
  },
};

export interface CityPreset {
  readonly id: string;
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  readonly tzHours: number;
  readonly method: MethodId;
}

export const CITIES: readonly CityPreset[] = [
  { id: 'kl', name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869, tzHours: 8, method: 'jakim' },
  { id: 'putrajaya', name: 'Putrajaya', lat: 2.9264, lon: 101.6964, tzHours: 8, method: 'jakim' },
  { id: 'penang', name: 'George Town', lat: 5.4141, lon: 100.3288, tzHours: 8, method: 'jakim' },
  { id: 'jb', name: 'Johor Bahru', lat: 1.4927, lon: 103.7414, tzHours: 8, method: 'jakim' },
  { id: 'kuching', name: 'Kuching', lat: 1.5533, lon: 110.3592, tzHours: 8, method: 'jakim' },
  { id: 'kk', name: 'Kota Kinabalu', lat: 5.9804, lon: 116.0735, tzHours: 8, method: 'jakim' },
  { id: 'sg', name: 'Singapore', lat: 1.3521, lon: 103.8198, tzHours: 8, method: 'muis' },
  { id: 'jakarta', name: 'Jakarta', lat: -6.2088, lon: 106.8456, tzHours: 7, method: 'jakim' },
  { id: 'makkah', name: 'Makkah', lat: 21.4225, lon: 39.8262, tzHours: 3, method: 'makkah' },
  { id: 'madinah', name: 'Madinah', lat: 24.4672, lon: 39.6112, tzHours: 3, method: 'makkah' },
  { id: 'london', name: 'London', lat: 51.5074, lon: -0.1278, tzHours: 0, method: 'mwl' },
  { id: 'nyc', name: 'New York', lat: 40.7128, lon: -74.006, tzHours: -5, method: 'isna' },
];

export interface Coords {
  readonly lat: number;
  readonly lon: number;
  readonly tzHours: number;
}

export interface DayPrayerTimes {
  readonly imsak: number;
  readonly fajr: number;
  readonly sunrise: number;
  readonly dhuhr: number;
  readonly asr: number;
  readonly maghrib: number;
  readonly isha: number;
}

export interface NextPrayer {
  readonly slot: PrayerSlot;
  readonly timeMin: number;
  readonly inMinutes: number;
  readonly tomorrow: boolean;
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));
const mod360 = (deg: number): number => ((deg % 360) + 360) % 360;

/** Julian Day at 0h UT for the local calendar date (year, month 1..12, day). */
function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

/** Solar declination (radians) and equation of time (hours) at a given Julian day. */
function solarPosition(jd: number): { readonly declRad: number; readonly eqtHours: number } {
  const d = jd - 2451545.0;
  const g = mod360(357.529 + 0.98560028 * d) * D2R;
  const q = mod360(280.459 + 0.98564736 * d);
  const l = mod360(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  const e = (23.439 - 0.00000036 * d) * D2R;
  const raHours = mod360(Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) * R2D) / 15;
  const declRad = Math.asin(Math.sin(e) * Math.sin(l));
  let eqtHours = q / 15 - raHours;
  if (eqtHours > 12) eqtHours -= 24;
  if (eqtHours < -12) eqtHours += 24;
  return { declRad, eqtHours };
}

/** Hour angle (in hours) for a solar altitude in degrees below (-)/above (+) the horizon. */
function hourAngleHours(latRad: number, declRad: number, altitudeDeg: number): number {
  const cosH = (Math.sin(altitudeDeg * D2R) - Math.sin(latRad) * Math.sin(declRad)) / (Math.cos(latRad) * Math.cos(declRad));
  return (Math.acos(clamp(cosH, -0.9999, 0.9999)) * R2D) / 15;
}

/** Wrap minutes cleanly into [0, 1440). */
function normMin(hours: number): number {
  const total = Math.round(hours * 60);
  return ((total % 1440) + 1440) % 1440;
}

/** Computes all five daily prayer times plus imsak and sunrise for a local calendar date. */
export function computePrayerTimes(
  date: Date,
  coords: Coords,
  methodId: MethodId = 'jakim',
  asrSchool: AsrSchool = 'shafii',
): DayPrayerTimes {
  const method = PRAYER_METHODS[methodId];
  const jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - coords.lon / 360;
  const { declRad, eqtHours } = solarPosition(jd + 0.5);
  const latRad = coords.lat * D2R;

  const solarNoon = 12 + coords.tzHours - coords.lon / 15 - eqtHours;
  const sunriseHa = hourAngleHours(latRad, declRad, -0.8333);
  const fajrHa = hourAngleHours(latRad, declRad, -method.fajrDeg);

  const shadowFactor = asrSchool === 'hanafi' ? 2 : 1;
  const asrAltDeg = Math.atan(1 / (shadowFactor + Math.tan(Math.abs(latRad - declRad)))) * R2D;
  const asrHa = hourAngleHours(latRad, declRad, asrAltDeg);

  const ihtiyat = method.ihtiyatMin / 60;
  const fajrHours = solarNoon - fajrHa + ihtiyat;
  const sunriseHours = solarNoon - sunriseHa;
  const dhuhrHours = solarNoon + ihtiyat;
  const asrHours = solarNoon + asrHa + ihtiyat;
  const maghribHours = solarNoon + sunriseHa + ihtiyat;
  const ishaHours =
    method.ishaAfterMaghribMin !== null
      ? maghribHours + method.ishaAfterMaghribMin / 60
      : solarNoon + hourAngleHours(latRad, declRad, -(method.ishaDeg ?? 18)) + ihtiyat;

  const fajr = normMin(fajrHours);
  return {
    imsak: ((fajr - 10) % 1440 + 1440) % 1440,
    fajr,
    sunrise: normMin(sunriseHours),
    dhuhr: normMin(dhuhrHours),
    asr: normMin(asrHours),
    maghrib: normMin(maghribHours),
    isha: normMin(ishaHours),
  };
}

/** Finds the upcoming obligatory prayer and minutes remaining from the current local minute of day. */
export function findNextPrayer(times: DayPrayerTimes, nowMinutes: number): NextPrayer {
  for (const slot of PRAYER_SLOTS) {
    const at = times[slot];
    if (at > nowMinutes) {
      return { slot, timeMin: at, inMinutes: at - nowMinutes, tomorrow: false };
    }
  }
  return { slot: 'fajr', timeMin: times.fajr, inMinutes: 1440 - nowMinutes + times.fajr, tomorrow: true };
}

/** Formats minutes-since-midnight as 12-hour clock time in English or Bahasa Melayu. */
export function formatMinutes(minutes: number, lang: Lang): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (lang === 'en') {
    return `${h12}:${mm} ${h24 < 12 ? 'am' : 'pm'}`;
  }
  const period = h24 < 12 ? 'pagi' : h24 < 15 ? 'tgh hari' : h24 < 19 ? 'petang' : 'malam';
  return `${h12}:${mm} ${period}`;
}

/** Formats a minute duration such as "1h 18m" (EN) or "1j 18m" (BM). */
export function formatCountdown(minutes: number, lang: Lang): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return lang === 'en' ? `${m}m` : `${m} min`;
  return lang === 'en' ? `${h}h ${m}m` : `${h}j ${m}m`;
}

export const PRAYER_LABELS: Readonly<Record<PrayerSlot | 'imsak' | 'sunrise', Readonly<Record<Lang, string>>>> = {
  imsak: { en: 'Imsak', ms: 'Imsak' },
  fajr: { en: 'Fajr', ms: 'Subuh' },
  sunrise: { en: 'Sunrise', ms: 'Syuruk' },
  dhuhr: { en: 'Dhuhr', ms: 'Zohor' },
  asr: { en: 'Asr', ms: 'Asar' },
  maghrib: { en: 'Maghrib', ms: 'Maghrib' },
  isha: { en: 'Isha', ms: 'Isyak' },
};
