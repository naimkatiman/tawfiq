import { describe, expect, it } from 'vitest';
import { hueOf, initialState } from '../contract';
import { step } from '../app/machine';
import { emptyStore } from '../guard/types';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from '../screens/model';
import { ADHKAR_GROUPS, ADHKAR_ITEMS } from './adhkar';
import { fastingHighlight, formatHijri, toHijri } from './hijri';
import { CITIES, computePrayerTimes, findNextPrayer, formatCountdown, formatMinutes } from './prayerTimes';
import { DAILY_RULINGS, rulingsByDomain } from './rulings';
import { defaultProgress, defaultSettings, todayDateKey } from './storage';
import { CURRENCY_PRESETS, NISAB_GOLD_GRAMS, ZAKAT_SOURCES, calculateFitrah, calculateIncomeZakat, calculateWealthZakat, nisabValue } from './zakat';

describe('offline solar prayer times', () => {
  it('computes strictly ordered daily times for Kuala Lumpur under JAKIM', () => {
    const kl = CITIES[0];
    if (!kl) throw new Error('missing KL preset');
    const times = computePrayerTimes(new Date(2026, 2, 15), kl, 'jakim', 'shafii');
    expect(times.imsak).toBeLessThan(times.fajr);
    expect(times.fajr).toBeLessThan(times.sunrise);
    expect(times.sunrise).toBeLessThan(times.dhuhr);
    expect(times.dhuhr).toBeLessThan(times.asr);
    expect(times.asr).toBeLessThan(times.maghrib);
    expect(times.maghrib).toBeLessThan(times.isha);
    // KL Fajr ~5:50-6:15 am, Dhuhr ~1:15-1:35 pm, Maghrib ~7:15-7:35 pm
    expect(times.fajr).toBeGreaterThan(5 * 60 + 20);
    expect(times.fajr).toBeLessThan(6 * 60 + 30);
    expect(times.dhuhr).toBeGreaterThan(12 * 60 + 50);
    expect(times.dhuhr).toBeLessThan(13 * 60 + 45);
    expect(times.maghrib).toBeGreaterThan(18 * 60 + 55);
    expect(times.maghrib).toBeLessThan(19 * 60 + 45);
  });

  it('places Hanafi Asr later than Shafi-i Asr and supports Umm al-Qura 90m Isha', () => {
    const makkah = CITIES.find((c) => c.id === 'makkah');
    if (!makkah) throw new Error('missing Makkah preset');
    const date = new Date(2026, 5, 21);
    const shafii = computePrayerTimes(date, makkah, 'makkah', 'shafii');
    const hanafi = computePrayerTimes(date, makkah, 'makkah', 'hanafi');
    expect(hanafi.asr).toBeGreaterThan(shafii.asr);
    expect((shafii.isha - shafii.maghrib + 1440) % 1440).toBe(90);
  });

  it('stays finite at high northern latitudes without NaN', () => {
    const times = computePrayerTimes(new Date(2026, 5, 21), { lat: 64.1466, lon: -21.9426, tzHours: 0 }, 'mwl', 'shafii');
    for (const value of Object.values(times)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1440);
    }
  });

  it('rolls next prayer over to tomorrow Fajr after Isha and formats bilingual clocks', () => {
    const kl = CITIES[0];
    if (!kl) throw new Error('missing KL preset');
    const times = computePrayerTimes(new Date(2026, 2, 15), kl, 'jakim', 'shafii');
    const afterIsha = findNextPrayer(times, times.isha + 10);
    expect(afterIsha.slot).toBe('fajr');
    expect(afterIsha.tomorrow).toBe(true);
    expect(formatMinutes(5 * 60 + 54, 'en')).toBe('5:54 am');
    expect(formatMinutes(5 * 60 + 54, 'ms')).toBe('5:54 pagi');
    expect(formatCountdown(78, 'en')).toBe('1h 18m');
    expect(formatCountdown(78, 'ms')).toBe('1j 18m');
  });
});

describe('offline Hijri calendar and Sunnah fasting highlights', () => {
  it('converts Gregorian dates cleanly and honors +/- sighting adjustments', () => {
    const base = toHijri(new Date(2026, 2, 1), 0);
    const plusOne = toHijri(new Date(2026, 2, 1), 1);
    expect(base.year).toBe(1447);
    expect(base.month).toBe(9); // Ramadan 1447 H
    expect(formatHijri(base, 'en')).toContain('Ramadan 1447 H');
    expect(formatHijri(base, 'ms')).toContain('Ramadan 1447 H');
    expect(plusOne.day === base.day + 1 || plusOne.day === 1).toBe(true);
  });

  it('identifies Ramadan, Ayyamul Bidh (13-15), and Monday/Thursday Sunnah days', () => {
    expect(fastingHighlight(new Date(2026, 2, 1), { year: 1447, month: 9, day: 12 })).toBe('ramadan');
    expect(fastingHighlight(new Date(2026, 4, 2), { year: 1447, month: 11, day: 14 })).toBe('ayyamulBidh');
    // 2026-05-04 is a Monday
    expect(fastingHighlight(new Date(2026, 4, 4), { year: 1447, month: 11, day: 16 })).toBe('mondayThursday');
    // 2026-05-05 is a Tuesday outside Ramadan and Ayyamul Bidh
    expect(fastingHighlight(new Date(2026, 4, 5), { year: 1447, month: 11, day: 17 })).toBeNull();
  });
});

describe('offline Zakat calculator', () => {
  it('uses 85g gold nisab matching PPZ-MAIWP 2026 default rate', () => {
    const myr = CURRENCY_PRESETS.MYR;
    expect(NISAB_GOLD_GRAMS).toBe(85);
    expect(nisabValue(myr.defaultGoldPerGram)).toBeCloseTo(33995.75, 2);
  });

  it('calculates wealth zakat eligibility, 2.5% due, shortfall, and sanitizes invalid values', () => {
    const below = calculateWealthZakat({ cash: 20000, gold: 0, investments: 0, debts: 5000, goldPricePerGram: 400 });
    expect(below.nisab).toBe(34000);
    expect(below.netWealth).toBe(15000);
    expect(below.eligible).toBe(false);
    expect(below.due).toBe(0);
    expect(below.shortfall).toBe(19000);

    const above = calculateWealthZakat({ cash: 50000, gold: 10000, investments: 0, debts: 10000, goldPricePerGram: 400 });
    expect(above.netWealth).toBe(50000);
    expect(above.eligible).toBe(true);
    expect(above.due).toBe(1250);
    expect(above.shortfall).toBe(0);

    const dirty = calculateWealthZakat({ cash: Number.NaN, gold: -500, investments: 0, debts: -10, goldPricePerGram: 400 });
    expect(dirty.netWealth).toBe(0);
    expect(dirty.due).toBe(0);
  });

  it('calculates monthly/annual income zakat and household fitrah', () => {
    const inc = calculateIncomeZakat({ amount: 5000, period: 'monthly', annualDeductions: 12000, goldPricePerGram: 400 });
    expect(inc.annualGross).toBe(60000);
    expect(inc.annualNet).toBe(48000);
    expect(inc.eligible).toBe(true);
    expect(inc.annualDue).toBe(1200);
    expect(inc.monthlyDue).toBe(100);

    const fitrah = calculateFitrah(4, 7);
    expect(fitrah.totalDue).toBe(28);
    expect(ZAKAT_SOURCES.every((src) => src.url.startsWith('https://'))).toBe(true);
  });
});

describe('RAW-verified daily rulings and authentic adhkar', () => {
  it('ships 11 cited daily rulings across purity (6), prayer (3), and fasting (2), all marked draft', () => {
    expect(rulingsByDomain('purity')).toHaveLength(6);
    expect(rulingsByDomain('prayer')).toHaveLength(3);
    expect(rulingsByDomain('fasting')).toHaveLength(2);
    expect(DAILY_RULINGS).toHaveLength(11);
    for (const ruling of DAILY_RULINGS) {
      expect(ruling.approvedBy).toBeNull();
      expect(ruling.evidence.length).toBeGreaterThan(0);
      for (const ev of ruling.evidence) expect(ev.url).toMatch(/^https:\/\//);
      expect(ruling.title.en).not.toContain('—');
      expect(ruling.title.ms).not.toContain('—');
      expect(ruling.hollow.key.en.length).toBeGreaterThan(0);
      expect(ruling.solid.key.ms.length).toBeGreaterThan(0);
    }
  });

  it('covers all 5 adhkar moments with verified Arabic text and sunnah.com references', () => {
    for (const group of ADHKAR_GROUPS) {
      expect(ADHKAR_ITEMS.some((item) => item.group === group)).toBe(true);
    }
    for (const item of ADHKAR_ITEMS) {
      expect(item.arabic.length).toBeGreaterThan(0);
      expect(item.target).toBeGreaterThan(0);
      expect(item.url).toMatch(/^https:\/\/sunnah\.com\//);
      expect(item.arabic).not.toContain('—');
      expect(item.translation.en).not.toContain('—');
      expect(item.translation.ms).not.toContain('—');
    }
  });

  it('initializes local-only defaults cleanly', () => {
    const s = defaultSettings();
    const p = defaultProgress(todayDateKey(new Date(2026, 2, 15)), 3);
    expect(s.cityId).toBe('kl');
    expect(p.dateKey).toBe('2026-03-15');
    expect(p.qadaRemaining).toBe(3);
    expect(Object.values(p.prayers).every((v) => v === false)).toBe(true);
  });
});

describe('S27 Daily Companion machine & screen integration', () => {
  const ctx = {
    now: 1_700_000_000_000,
    phaseMs: 0,
    store: emptyStore(),
    ruleset: RULESET,
    filmed: false,
    wallTime: () => ({ hour: 10, minute: 30 }),
  };

  it('opens S27 from the 4th plinth roundel, switches tabs, poses the door without firing color (L21), and returns home', () => {
    const start = initialState('en');
    const opened = step(start, { type: 'openCheck', check: 'daily' }, ctx);
    expect(opened.state.phase).toEqual({ at: 'companion', tab: 'times', outcome: null });

    const purity = step(opened.state, { type: 'companionTab', tab: 'purity' }, ctx);
    expect(purity.state.phase).toEqual({ at: 'companion', tab: 'purity', outcome: null });

    const proceed = step(purity.state, { type: 'companionOutcome', outcome: 'proceed' }, ctx);
    const model = describeScreen(proceed.state, 'en', RULESET);
    expect(model.screen).toBe('S27');
    expect(model.layout).toBe('companion');
    expect(model.door.stance).toEqual({ pose: 'proceed', fired: false, light: false });
    expect(hueOf(model.door.stance)).toBeNull();

    const closed = step(proceed.state, { type: 'leave' }, ctx);
    expect(closed.state.phase).toEqual({ at: 'home' });
  });
});
