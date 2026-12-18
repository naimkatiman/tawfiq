/**
 * Offline Hijri calendar conversion and Sunnah fasting day helper (zero network calls, L18).
 *
 * Uses the standard tabular Islamic civil calendar (Kuwaiti algorithm) from Julian Day Number,
 * with a user-adjustable +/- 2 day offset for local hilal sighting (rukyah).
 */
import type { Lang } from '../contract';

export interface HijriDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export type FastingHighlight = 'ramadan' | 'ayyamulBidh' | 'mondayThursday' | null;

const MONTHS_EN = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhul-Qa'dah",
  'Dhul-Hijjah',
] as const;

const MONTHS_MS = [
  'Muharam',
  'Safar',
  'Rabiulawal',
  'Rabiulakhir',
  'Jamadilawal',
  'Jamadilakhir',
  'Rejab',
  'Syaaban',
  'Ramadan',
  'Syawal',
  'Zulkaedah',
  'Zulhijjah',
] as const;

/** Gregorian calendar date to integer Julian Day Number (at noon). */
function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

/** Converts a local Gregorian date to a tabular Hijri date with an optional +/- day sighting offset. */
export function toHijri(date: Date, adjustDays = 0): HijriDate {
  const jdn = gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate()) + adjustDays;
  const l0 = jdn - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  const l1 = l0 - 10631 * n + 354;
  const j =
    Math.floor((10985 - l1) / 5316) * Math.floor((50 * l1) / 17719) +
    Math.floor(l1 / 5670) * Math.floor((43 * l1) / 15238);
  const l2 =
    l1 -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l2) / 709);
  const day = l2 - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { year, month: Math.min(12, Math.max(1, month)), day: Math.min(30, Math.max(1, day)) };
}

export function formatHijri(hijri: HijriDate, lang: Lang): string {
  const months = lang === 'en' ? MONTHS_EN : MONTHS_MS;
  const name = months[hijri.month - 1] ?? MONTHS_EN[0];
  return `${hijri.day} ${name} ${hijri.year} H`;
}

/** Identifies whether today is Ramadan, Ayyamul Bidh (13-15 Hijri), or Monday/Thursday Sunnah fast. */
export function fastingHighlight(date: Date, hijri: HijriDate): FastingHighlight {
  if (hijri.month === 9) return 'ramadan';
  if (hijri.day >= 13 && hijri.day <= 15) return 'ayyamulBidh';
  const dow = date.getDay();
  if (dow === 1 || dow === 4) return 'mondayThursday';
  return null;
}
