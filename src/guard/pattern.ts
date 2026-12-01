/**
 * The pattern guards (spec section 8): repeats, openings, scans, stops, handover and the quiet
 * form. All of it is counting. The only clock is `now`, passed in.
 *
 * Who calls what, so one opening is never counted twice:
 *   prayer or qibla opened (S12, S19, a sealed window)  recordOpening. It derives the repeat itself
 *   a sealed food key opened                              recordRepeat
 *   a food lock                                           recordScan, and on a stop recordStop
 */
import { CHECKS, WINDOW_CHECKS, type Check, type FoodKey } from '../contract';
import { localDayKey, recentDayKeys } from './day';
import {
  EVENTS_MAX,
  HANDOVER_QUIET_MS,
  HANDOVER_REPEAT_DAYS,
  HANDOVER_REPEATS_PER_DAY,
  PRAYER_OPENINGS_PER_DAY,
  REPEAT_LOOKBACK_DAYS,
  SCAN_CAP_IN_WINDOW,
  SCAN_CAP_PER_DAY,
  SCAN_CAP_WINDOW_MS,
  STOP_KEYS_PER_DAY,
} from './limits';
import { EMPTY_LOG, type CheckLog, type GuardStore, type KeyEvent } from './types';

const isWindowCheck = (check: Check): boolean => WINDOW_CHECKS.some((windowCheck) => windowCheck === check);

const newest = <T>(events: readonly T[]): readonly T[] => events.slice(-EVENTS_MAX);

function withLog(store: GuardStore, check: Check, log: CheckLog): GuardStore {
  return { ...store, repeat: { ...store.repeat, [check]: log } };
}

const logOf = (store: GuardStore, check: Check): CheckLog => store.repeat[check] ?? EMPTY_LOG;

const sameDay = (a: number, b: number): boolean => localDayKey(a) === localDayKey(b);

export function recordRepeat(store: GuardStore, check: Check, now: number): GuardStore {
  const log = logOf(store, check);
  return withLog(store, check, { ...log, repeats: newest([...log.repeats, now]) });
}

/**
 * Prayer and qibla: any opening after the first of a local day is also a repeat, whether or
 * not a window still holds a seal. Asking at minute 11 is still a repeat (TR).
 */
export function recordOpening(store: GuardStore, check: Check, now: number): GuardStore {
  const log = logOf(store, check);
  const repeated = isWindowCheck(check) && log.openings.some((at) => sameDay(at, now));
  return withLog(store, check, {
    openings: newest([...log.openings, now]),
    repeats: repeated ? newest([...log.repeats, now]) : log.repeats,
  });
}

export function recordScan(store: GuardStore, key: FoodKey, now: number): GuardStore {
  return { ...store, scans: { ...store.scans, scans: newest([...store.scans.scans, { key, at: now }]) } };
}

/** One stop per key per day is enough: the rule counts distinct keys. */
export function recordStop(store: GuardStore, key: FoodKey, now: number): GuardStore {
  if (store.scans.stops.some((stop) => stop.key === key && sameDay(stop.at, now))) return store;
  return { ...store, scans: { ...store.scans, stops: newest([...store.scans.stops, { key, at: now }]) } };
}

export function markHandover(store: GuardStore, check: Check, now: number): GuardStore {
  return { ...store, handover: { ...store.handover, [check]: now } };
}

/** Inside the 7 days after a handover: no notice again, and every verdict of the check is quiet. */
export function handoverActive(store: GuardStore, check: Check, now: number): boolean {
  const at = store.handover[check];
  return at !== undefined && Math.abs(now - at) < HANDOVER_QUIET_MS;
}

const distinctKeys = (events: readonly KeyEvent[]): number => new Set(events.map((event) => event.key)).size;

function repeatTrigger(log: CheckLog, now: number): boolean {
  const today = localDayKey(now);
  const repeatsToday = log.repeats.filter((at) => localDayKey(at) === today).length;
  if (repeatsToday >= HANDOVER_REPEATS_PER_DAY) return true;
  const recent = new Set(recentDayKeys(now, REPEAT_LOOKBACK_DAYS));
  const repeatDays = new Set(log.repeats.map(localDayKey).filter((day) => recent.has(day)));
  return repeatDays.size >= HANDOVER_REPEAT_DAYS;
}

function checkTriggers(store: GuardStore, check: Check, now: number): boolean {
  const log = logOf(store, check);
  if (repeatTrigger(log, now)) return true;
  if (check === 'prayer') {
    return log.openings.filter((at) => sameDay(at, now)).length >= PRAYER_OPENINGS_PER_DAY;
  }
  if (check === 'food') {
    const today = localDayKey(now);
    return distinctKeys(store.scans.stops.filter((stop) => localDayKey(stop.at) === today)) >= STOP_KEYS_PER_DAY;
  }
  return false;
}

/**
 * The check whose handover notice is due, or null. Storage that cannot be read counts nothing,
 * so it never fires a notice: it makes every verdict quiet instead (`quiet`).
 */
export function shouldHandover(store: GuardStore, now: number): Check | null {
  if (!store.available) return null;
  return CHECKS.find((check) => !handoverActive(store, check, now) && checkTriggers(store, check, now)) ?? null;
}

/** Past the ordinary-shop cap. The cap is the number allowed: the 11th pack in 30 minutes is the first one over it. */
function scanCapPassed(store: GuardStore, now: number): boolean {
  const today = localDayKey(now);
  const inWindow = store.scans.scans.filter((scan) => Math.abs(now - scan.at) < SCAN_CAP_WINDOW_MS);
  if (distinctKeys(inWindow) > SCAN_CAP_IN_WINDOW) return true;
  return distinctKeys(store.scans.scans.filter((scan) => localDayKey(scan.at) === today)) > SCAN_CAP_PER_DAY;
}

/**
 * Whether a verdict of this check renders in the sealed form: no travel, no firing, no
 * vibration. True when storage is unavailable, so the guards fail quiet and not open.
 */
export function quiet(store: GuardStore, check: Check, now: number): boolean {
  if (!store.available) return true;
  if (handoverActive(store, check, now)) return true;
  return check === 'food' && scanCapPassed(store, now);
}
