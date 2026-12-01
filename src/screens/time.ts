/**
 * The clock time of the sealed lines: "4:41 pm", "4:41 petang" (spec S07).
 *
 * The machine hands over a local wall time, so nothing here reads a clock or a time zone and
 * the sealed still is the same on every machine. Both languages use the 12 hour clock. English
 * halves the day. Malay names four parts of it, and where each part begins is this leaf's own
 * draft for the native check: only "petang" for 4:41 in the afternoon comes from the spec.
 */
import { TIME_SLOT, type Lang, type WallTime } from '../contract';
import { word, type WordKey } from './words';

const HOURS_ON_DIAL = 12;
const HOURS_IN_DAY = 24;
const MINUTES_IN_HOUR = 60;

/** The hour each part of the day begins at, latest first. */
const PARTS: readonly { readonly from: number; readonly key: WordKey }[] = [
  { from: 19, key: 'time.night' },
  { from: 14, key: 'time.pm' },
  { from: 12, key: 'time.midday' },
  { from: 0, key: 'time.am' },
];

const onClock = (value: number, limit: number): boolean => Number.isInteger(value) && value >= 0 && value < limit;

/** "4:41 pm" or "4:41 petang". Throws a `RangeError` for a time that is not on the clock. */
export function clockTime(time: WallTime, lang: Lang): string {
  if (!onClock(time.hour, HOURS_IN_DAY) || !onClock(time.minute, MINUTES_IN_HOUR)) {
    throw new RangeError(`Not a time of day: ${time.hour}:${time.minute}`);
  }
  const part = PARTS.find((candidate) => time.hour >= candidate.from);
  if (part === undefined) throw new RangeError(`No part of the day holds the hour ${time.hour}`);
  const hour = time.hour % HOURS_ON_DIAL === 0 ? HOURS_ON_DIAL : time.hour % HOURS_ON_DIAL;
  return `${hour}:${String(time.minute).padStart(2, '0')} ${word(part.key, lang)}`;
}

/** A time line of `notice.sealed` with its one slot filled by the clock time. */
export function fillTime(line: string, time: WallTime, lang: Lang): string {
  const parts = line.split(TIME_SLOT);
  const [before, after] = parts;
  if (parts.length !== 2 || before === undefined || after === undefined) {
    throw new Error(`A time line holds the time slot exactly once: "${line}"`);
  }
  return `${before}${clockTime(time, lang)}${after}`;
}
