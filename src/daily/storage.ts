/**
 * Local-only persistence for the Daily Muslim Companion (never leaves the phone, L18).
 * Storage failures fall back quietly to in-memory defaults without crashing.
 */
import { CITIES, type AsrSchool, type Coords, type MethodId, type PrayerSlot } from './prayerTimes';
import type { CurrencyCode } from './zakat';

export type FastKind = 'none' | 'wajib' | 'qada' | 'sunnah';

export interface DailySettings {
  readonly cityId: string;
  readonly customCoords: (Coords & { readonly label: string }) | null;
  readonly method: MethodId;
  readonly asr: AsrSchool;
  readonly hijriOffset: number;
  readonly currency: CurrencyCode;
  readonly goldPricePerGram: number;
}

export interface DailyProgress {
  readonly dateKey: string;
  readonly prayers: Readonly<Record<PrayerSlot, boolean>>;
  readonly adhkarCounts: Readonly<Record<string, number>>;
  readonly tasbihCount: number;
  readonly fastToday: FastKind;
  readonly qadaRemaining: number;
}

const SETTINGS_KEY = 'tawfiq.daily.settings.v1';
const PROGRESS_KEY = 'tawfiq.daily.progress.v1';

export function todayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultSettings(): DailySettings {
  const kl = CITIES[0];
  return {
    cityId: kl?.id ?? 'kl',
    customCoords: null,
    method: kl?.method ?? 'jakim',
    asr: 'shafii',
    hijriOffset: 0,
    currency: 'MYR',
    goldPricePerGram: 399.95,
  };
}

export function defaultProgress(dateKey: string = todayDateKey(), qadaRemaining = 0): DailyProgress {
  return {
    dateKey,
    prayers: { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false },
    adhkarCounts: {},
    tasbihCount: 0,
    fastToday: 'none',
    qadaRemaining,
  };
}

export function loadSettings(): DailySettings {
  const fallback = defaultSettings();
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw) as Partial<DailySettings>;
    return {
      cityId: typeof parsed.cityId === 'string' ? parsed.cityId : fallback.cityId,
      customCoords:
        parsed.customCoords &&
        typeof parsed.customCoords.lat === 'number' &&
        typeof parsed.customCoords.lon === 'number' &&
        typeof parsed.customCoords.tzHours === 'number' &&
        typeof parsed.customCoords.label === 'string'
          ? parsed.customCoords
          : null,
      method: parsed.method ?? fallback.method,
      asr: parsed.asr === 'hanafi' ? 'hanafi' : 'shafii',
      hijriOffset: typeof parsed.hijriOffset === 'number' ? Math.max(-2, Math.min(2, Math.round(parsed.hijriOffset))) : 0,
      currency: parsed.currency ?? fallback.currency,
      goldPricePerGram:
        typeof parsed.goldPricePerGram === 'number' && Number.isFinite(parsed.goldPricePerGram) && parsed.goldPricePerGram > 0
          ? parsed.goldPricePerGram
          : fallback.goldPricePerGram,
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: DailySettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable: degrade silently.
  }
}

export function loadProgress(dateKey: string = todayDateKey()): DailyProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (raw === null) return defaultProgress(dateKey);
    const parsed = JSON.parse(raw) as Partial<DailyProgress>;
    const qada = typeof parsed.qadaRemaining === 'number' && parsed.qadaRemaining >= 0 ? Math.floor(parsed.qadaRemaining) : 0;
    if (parsed.dateKey !== dateKey) {
      // New calendar day: carry over qada counter, reset today's daily checklist & counts.
      return defaultProgress(dateKey, qada);
    }
    return {
      dateKey,
      prayers: {
        fajr: Boolean(parsed.prayers?.fajr),
        dhuhr: Boolean(parsed.prayers?.dhuhr),
        asr: Boolean(parsed.prayers?.asr),
        maghrib: Boolean(parsed.prayers?.maghrib),
        isha: Boolean(parsed.prayers?.isha),
      },
      adhkarCounts: typeof parsed.adhkarCounts === 'object' && parsed.adhkarCounts !== null ? parsed.adhkarCounts : {},
      tasbihCount: typeof parsed.tasbihCount === 'number' && parsed.tasbihCount >= 0 ? Math.floor(parsed.tasbihCount) : 0,
      fastToday:
        parsed.fastToday === 'wajib' || parsed.fastToday === 'qada' || parsed.fastToday === 'sunnah'
          ? parsed.fastToday
          : 'none',
      qadaRemaining: qada,
    };
  } catch {
    return defaultProgress(dateKey);
  }
}

export function saveProgress(progress: DailyProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage unavailable: degrade silently.
  }
}
