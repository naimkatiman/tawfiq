/**
 * Pure offline Zakat calculator for Savings/Wealth, Income and Zakat Fitrah (L18).
 *
 * Primary references verified from official Malaysian and Islamic bodies:
 * - Nisab of 85g gold and 2.5% (1/40) rate: PPZ-MAIWP 2026 Nisab Emas = RM33,996.00 (RM399.95/g)
 *   https://www.zakat.com.my/info-zakat/arkib-nisab-tahunan/
 * - Zakat on savings (Zakat Wang Simpanan):
 *   https://www.zakat.com.my/info-zakat/jenis-jenis-zakat/zakat-wang-simpanan/
 *   https://muftiwp.gov.my/en/artikel/al-kafi-li-al-fatawi/4549-al-kafi-1736-zakat-simpanan-
 */

export const NISAB_GOLD_GRAMS = 85;
export const ZAKAT_RATE = 0.025;

export const CURRENCIES = ['MYR', 'SGD', 'USD', 'GBP'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export interface CurrencyPreset {
  readonly code: CurrencyCode;
  readonly symbol: string;
  /** Default editable 24K gold price per gram. MYR uses official PPZ-MAIWP 2026 rate (RM399.95/g). */
  readonly defaultGoldPerGram: number;
  readonly defaultFitrah: number;
  readonly fitrahTiers: readonly number[];
}

export const CURRENCY_PRESETS: Readonly<Record<CurrencyCode, CurrencyPreset>> = {
  MYR: { code: 'MYR', symbol: 'RM', defaultGoldPerGram: 399.95, defaultFitrah: 7, fitrahTiers: [7, 15, 22] },
  SGD: { code: 'SGD', symbol: 'S$', defaultGoldPerGram: 120, defaultFitrah: 5, fitrahTiers: [5, 7, 10] },
  USD: { code: 'USD', symbol: '$', defaultGoldPerGram: 90, defaultFitrah: 15, fitrahTiers: [12, 15, 20] },
  GBP: { code: 'GBP', symbol: '£', defaultGoldPerGram: 72, defaultFitrah: 10, fitrahTiers: [7, 10, 15] },
};

export interface WealthInput {
  readonly cash: number;
  readonly gold: number;
  readonly investments: number;
  readonly debts: number;
  readonly goldPricePerGram: number;
}

export interface WealthResult {
  readonly netWealth: number;
  readonly nisab: number;
  readonly eligible: boolean;
  readonly due: number;
  readonly shortfall: number;
}

export interface IncomeInput {
  readonly amount: number;
  readonly period: 'monthly' | 'annual';
  readonly annualDeductions: number;
  readonly goldPricePerGram: number;
}

export interface IncomeResult {
  readonly annualGross: number;
  readonly annualNet: number;
  readonly nisab: number;
  readonly eligible: boolean;
  readonly annualDue: number;
  readonly monthlyDue: number;
}

export interface FitrahResult {
  readonly people: number;
  readonly ratePerPerson: number;
  readonly totalDue: number;
}

const clean = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0);
const round2 = (value: number): number => Math.round(value * 100) / 100;

export function nisabValue(goldPricePerGram: number): number {
  return round2(clean(goldPricePerGram) * NISAB_GOLD_GRAMS);
}

export function calculateWealthZakat(input: WealthInput): WealthResult {
  const gross = clean(input.cash) + clean(input.gold) + clean(input.investments);
  const netWealth = round2(Math.max(0, gross - clean(input.debts)));
  const nisab = nisabValue(input.goldPricePerGram);
  const eligible = nisab > 0 && netWealth >= nisab;
  return {
    netWealth,
    nisab,
    eligible,
    due: eligible ? round2(netWealth * ZAKAT_RATE) : 0,
    shortfall: eligible ? 0 : round2(Math.max(0, nisab - netWealth)),
  };
}

export function calculateIncomeZakat(input: IncomeInput): IncomeResult {
  const raw = clean(input.amount);
  const annualGross = round2(input.period === 'monthly' ? raw * 12 : raw);
  const annualNet = round2(Math.max(0, annualGross - clean(input.annualDeductions)));
  const nisab = nisabValue(input.goldPricePerGram);
  const eligible = nisab > 0 && annualNet >= nisab;
  const annualDue = eligible ? round2(annualNet * ZAKAT_RATE) : 0;
  return {
    annualGross,
    annualNet,
    nisab,
    eligible,
    annualDue,
    monthlyDue: round2(annualDue / 12),
  };
}

export function calculateFitrah(people: number, ratePerPerson: number): FitrahResult {
  const count = Math.max(1, Math.floor(clean(people)));
  const rate = clean(ratePerPerson);
  return { people: count, ratePerPerson: rate, totalDue: round2(count * rate) };
}

export const ZAKAT_SOURCES = [
  {
    short: 'PPZ-MAIWP 2026',
    label: { en: '2026 Gold Nisab (85g = RM33,996 at RM399.95/g)', ms: 'Nisab Emas 2026 (85g = RM33,996 pada RM399.95/g)' },
    url: 'https://www.zakat.com.my/info-zakat/arkib-nisab-tahunan/',
  },
  {
    short: 'PPZ-MAIWP',
    label: { en: 'Zakat on savings (2.5% after nisab and haul)', ms: 'Zakat wang simpanan (2.5% cukup nisab dan haul)' },
    url: 'https://www.zakat.com.my/info-zakat/jenis-jenis-zakat/zakat-wang-simpanan/',
  },
  {
    short: 'Mufti WP Al-Kafi #1736',
    label: { en: 'Ruling on savings zakat and haul', ms: 'Hukum zakat simpanan dan haul' },
    url: 'https://muftiwp.gov.my/en/artikel/al-kafi-li-al-fatawi/4549-al-kafi-1736-zakat-simpanan-',
  },
] as const;
