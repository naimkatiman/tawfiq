/**
 * The clock time of the sealed screen (spec S07: "4:41 pm", "4:41 petang"). The expected
 * strings are written out by hand from the 12 hour clock and from the Malay parts of the day,
 * not read from `time.ts`.
 */
import { describe, expect, it } from 'vitest';
import { clockTime, fillTime } from './time';

describe('clockTime in English', () => {
  it('prints the spec example', () => {
    expect(clockTime({ hour: 16, minute: 41 }, 'en')).toBe('4:41 pm');
  });

  it('uses the 12 hour clock, with 12 at midnight and at noon', () => {
    expect(clockTime({ hour: 0, minute: 0 }, 'en')).toBe('12:00 am');
    expect(clockTime({ hour: 0, minute: 5 }, 'en')).toBe('12:05 am');
    expect(clockTime({ hour: 11, minute: 59 }, 'en')).toBe('11:59 am');
    expect(clockTime({ hour: 12, minute: 0 }, 'en')).toBe('12:00 pm');
    expect(clockTime({ hour: 13, minute: 7 }, 'en')).toBe('1:07 pm');
    expect(clockTime({ hour: 23, minute: 59 }, 'en')).toBe('11:59 pm');
  });
});

describe('clockTime in Malay', () => {
  it('prints the spec example', () => {
    expect(clockTime({ hour: 16, minute: 41 }, 'ms')).toBe('4:41 petang');
  });

  it('names the part of the day at each of its edges', () => {
    expect(clockTime({ hour: 0, minute: 0 }, 'ms')).toBe('12:00 pagi');
    expect(clockTime({ hour: 5, minute: 50 }, 'ms')).toBe('5:50 pagi');
    expect(clockTime({ hour: 11, minute: 59 }, 'ms')).toBe('11:59 pagi');
    expect(clockTime({ hour: 12, minute: 0 }, 'ms')).toBe('12:00 tengah hari');
    expect(clockTime({ hour: 13, minute: 59 }, 'ms')).toBe('1:59 tengah hari');
    expect(clockTime({ hour: 14, minute: 0 }, 'ms')).toBe('2:00 petang');
    expect(clockTime({ hour: 18, minute: 59 }, 'ms')).toBe('6:59 petang');
    expect(clockTime({ hour: 19, minute: 0 }, 'ms')).toBe('7:00 malam');
    expect(clockTime({ hour: 23, minute: 59 }, 'ms')).toBe('11:59 malam');
  });
});

describe('clockTime, every minute of the day', () => {
  it('gives 1440 strings, each a clock time followed by words with no digit', () => {
    for (const lang of ['en', 'ms'] as const) {
      const seen = new Set<string>();
      for (let hour = 0; hour < 24; hour += 1) {
        for (let minute = 0; minute < 60; minute += 1) {
          const text = clockTime({ hour, minute }, lang);
          expect(text).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d \p{L}+(?: \p{L}+)?$/u);
          seen.add(`${text}`);
        }
      }
      // The 12 hour clock repeats, so the part of the day is what keeps the minutes apart.
      expect(seen.size).toBe(24 * 60);
    }
  });

  it('refuses a time that is not on the clock', () => {
    for (const bad of [
      { hour: 24, minute: 0 },
      { hour: -1, minute: 0 },
      { hour: 4, minute: 60 },
      { hour: 4, minute: -1 },
      { hour: 4.5, minute: 0 },
      { hour: Number.NaN, minute: 0 },
    ]) {
      expect(() => clockTime(bad, 'en')).toThrow(RangeError);
    }
  });
});

describe('fillTime', () => {
  it('puts the clock time where the slot is', () => {
    expect(fillTime('{time}. Nothing has changed.', { hour: 16, minute: 41 }, 'en')).toBe('4:41 pm. Nothing has changed.');
    expect(fillTime('Dijawab pada {time}.', { hour: 16, minute: 41 }, 'ms')).toBe('Dijawab pada 4:41 petang.');
  });

  it('refuses a line with no slot or with two, which could not be a time line', () => {
    expect(() => fillTime('Nothing has changed.', { hour: 1, minute: 1 }, 'en')).toThrow(/slot/);
    expect(() => fillTime('{time} and {time}', { hour: 1, minute: 1 }, 'en')).toThrow(/slot/);
  });
});
