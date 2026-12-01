/**
 * Barcode digits (spec section 6.1): the check digit, the one 14 digit form every other
 * module keys on, the form the lookup sends, and the gate that turns detector ticks into the
 * three barcode events of the machine.
 *
 * Pure. Shared with the Worker, which rejects a request on the same check digit rule.
 */
import { GTIN14_LENGTH, type EventOf } from '../contract';

/** EAN-8, UPC-A, EAN-13 and GTIN-14. UPC-E is cut from v1 (spec section 2). */
const CODE_LENGTHS: readonly number[] = [8, 12, 13, GTIN14_LENGTH];
const EAN8_LENGTH = 8;
const EAN13_LENGTH = 13;
const DIGITS_ONLY = /^[0-9]+$/;
const ALL_ZEROS = /^0+$/;
const ZERO_CODE = '0'.charCodeAt(0);
/** GS1 weights, counted from the digit next to the check digit: 3, 1, 3, 1 and so on. */
const ODD_WEIGHT = 3;
const EVEN_WEIGHT = 1;
const MODULUS = 10;

/** How far apart the detector ticks are (PROPOSAL of the spec). The caller's timer uses it. */
export const DETECTOR_TICK_MS = 100;
/** Two matching reads must fall inside this window to lock (PROPOSAL of the spec). */
export const GATE_WINDOW_MS = 400;

/**
 * True for 8, 12, 13 or 14 ASCII digits whose last digit is the GS1 check digit of the rest.
 * The weights run from the right, which is why left-padding with zeros keeps a code valid.
 * All zeros pass the arithmetic and name no product, so they are refused.
 */
export function checkDigitOk(digits: string): boolean {
  if (!CODE_LENGTHS.includes(digits.length) || !DIGITS_ONLY.test(digits) || ALL_ZEROS.test(digits)) return false;
  let sum = 0;
  for (let fromRight = 0; fromRight < digits.length; fromRight += 1) {
    const value = digits.charCodeAt(digits.length - 1 - fromRight) - ZERO_CODE;
    // fromRight 0 is the check digit itself, which counts once.
    sum += value * (fromRight % 2 === 1 ? ODD_WEIGHT : EVEN_WEIGHT);
  }
  return sum % MODULUS === 0;
}

/**
 * The one form of a barcode's digits: left-padded with zeros to fourteen. Null for anything
 * that is not a valid code, so a caller cannot build a key, a cache entry or a request from
 * digits nobody checked.
 */
export function toGtin14(digits: string): string | null {
  return checkDigitOk(digits) ? digits.padStart(GTIN14_LENGTH, '0') : null;
}

/**
 * The digits the lookup sends for a 14 digit form: the 8 digit form when the code fits in
 * it, otherwise the 13 digit form. A code whose first digit is not zero has no shorter form
 * and goes out whole. How Open Food Facts treats a 12 digit code is UNVERIFIED (U20), which
 * is why a UPC-A is sent with its leading zero.
 */
export function toQueryDigits(gtin14: string): string | null {
  if (gtin14.length !== GTIN14_LENGTH || !checkDigitOk(gtin14)) return null;
  for (const length of [EAN8_LENGTH, EAN13_LENGTH]) {
    const padding = gtin14.slice(0, GTIN14_LENGTH - length);
    if (ALL_ZEROS.test(padding)) return gtin14.slice(GTIN14_LENGTH - length);
  }
  return gtin14;
}

export type GateState =
  /** Nothing valid in view. */
  | { readonly phase: 'empty' }
  /** One valid read, waiting for the next tick to agree. `at` is when it was read. */
  | { readonly phase: 'first'; readonly gtin14: string; readonly at: number }
  /** Two matching reads. Final: the camera stops here and a new look starts a new gate. */
  | { readonly phase: 'locked'; readonly gtin14: string };

export type GateEvent = EventOf<'barcodeRead'> | EventOf<'barcodeLocked'> | EventOf<'barcodeLost'>;

export interface GateResult {
  readonly state: GateState;
  /** What the machine should hear about this tick, null when nothing changed for it. */
  readonly event: GateEvent | null;
}

export const GATE_START: GateState = { phase: 'empty' };

/**
 * One detector tick. `read` is the digits the tick decoded, null when it decoded nothing,
 * and `now` is the time of the tick on a clock that only moves forward.
 *
 * The gate locks on the same digits in two consecutive ticks no more than GATE_WINDOW_MS
 * apart. A read that fails the check digit is no read: one misread digit is the common
 * detector fault, and the check digit is what catches it.
 */
export function reduceGate(state: GateState, read: string | null, now: number): GateResult {
  if (state.phase === 'locked') return { state, event: null };

  const gtin14 = read === null ? null : toGtin14(read);
  if (gtin14 === null) {
    return state.phase === 'first' ? { state: GATE_START, event: { type: 'barcodeLost' } } : { state, event: null };
  }

  const first: GateState = { phase: 'first', gtin14, at: now };
  if (state.phase === 'empty' || state.gtin14 !== gtin14) {
    return { state: first, event: { type: 'barcodeRead', gtin14 } };
  }

  const elapsed = now - state.at;
  if (elapsed >= 0 && elapsed <= GATE_WINDOW_MS) {
    return { state: { phase: 'locked', gtin14 }, event: { type: 'barcodeLocked', gtin14 } };
  }
  // Same digits, too far apart to count as one presentation: the window starts again here.
  return { state: first, event: null };
}
