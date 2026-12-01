import { describe, expect, it } from 'vitest';
import { GTIN14_LENGTH } from '../contract';
import {
  DETECTOR_TICK_MS,
  GATE_START,
  GATE_WINDOW_MS,
  checkDigitOk,
  reduceGate,
  toGtin14,
  toQueryDigits,
  type GateResult,
  type GateState,
} from './barcode';

/**
 * Codes with a published check digit, none of them produced by this module:
 * the EAN-13, UPC-A and EAN-8 examples of the Wikipedia articles on each symbology, the
 * GS1 General Specifications EAN-13 example, and two GTIN-14 worked by hand in the comments.
 */
const EAN13 = '4006381333931';
const EAN13_GS1 = '5901234123457';
const UPC_A = '036000291452';
const EAN8 = '73513537';
/** 0001234560001 weighted 3,1 from the right sums to 48, so the check digit is 2. */
const GTIN14_PADDED = '00012345600012';
/** 1061414100041 weighted 3,1 from the right sums to 55, so the check digit is 5. */
const GTIN14_CASE = '10614141000415';

describe('checkDigitOk', () => {
  it('accepts a valid code of each length', () => {
    for (const code of [EAN13, EAN13_GS1, UPC_A, EAN8, GTIN14_PADDED, GTIN14_CASE]) {
      expect(checkDigitOk(code), code).toBe(true);
    }
  });

  it('rejects every wrong check digit of a valid code', () => {
    for (const code of [EAN13, UPC_A, EAN8, GTIN14_CASE]) {
      const body = code.slice(0, -1);
      const right = code.slice(-1);
      for (const digit of '0123456789') {
        expect(checkDigitOk(body + digit), body + digit).toBe(digit === right);
      }
    }
  });

  it('rejects a swap of two neighbouring digits that differ by other than five', () => {
    // 4006381333931 with the 6 and the 3 exchanged. The 3,1 weights catch it.
    expect(checkDigitOk('4003681333931')).toBe(false);
  });

  it('rejects lengths that are not 8, 12, 13 or 14', () => {
    for (const length of [0, 1, 7, 9, 10, 11, 15, 18]) {
      // All zeros would pass the arithmetic at any length, so the length rule alone is on trial.
      expect(checkDigitOk('1'.repeat(length)), `length ${length}`).toBe(false);
    }
    expect(checkDigitOk(EAN13 + '0')).toBe(false);
    expect(checkDigitOk(EAN13.slice(1))).toBe(false);
  });

  it('rejects anything that is not plain ASCII digits', () => {
    for (const text of [' 4006381333931', '4006381333931 ', '40063813 3393', '400638133393a', '4006381333931\n', '-4006381333931', '4.006381333931', '４００６３８１３３３９３１', '']) {
      expect(checkDigitOk(text), JSON.stringify(text)).toBe(false);
    }
  });

  it('rejects all zeros, which pass the arithmetic and name no product', () => {
    for (const length of [8, 12, 13, 14]) {
      expect(checkDigitOk('0'.repeat(length))).toBe(false);
    }
  });
});

describe('toGtin14', () => {
  it('left-pads every valid code to fourteen digits', () => {
    expect(toGtin14(EAN8)).toBe('00000073513537');
    expect(toGtin14(UPC_A)).toBe('00036000291452');
    expect(toGtin14(EAN13)).toBe('04006381333931');
    expect(toGtin14(GTIN14_CASE)).toBe(GTIN14_CASE);
    for (const code of [EAN8, UPC_A, EAN13, GTIN14_CASE]) {
      expect(toGtin14(code)).toHaveLength(GTIN14_LENGTH);
    }
  });

  it('gives one form for a UPC-A typed with or without its leading zero', () => {
    expect(toGtin14(UPC_A)).toBe(toGtin14('0' + UPC_A));
    expect(toGtin14(UPC_A)).toBe(toGtin14('00' + UPC_A));
  });

  it('keeps a valid check digit after padding', () => {
    for (const code of [EAN8, UPC_A, EAN13]) {
      expect(checkDigitOk(toGtin14(code) ?? '')).toBe(true);
    }
  });

  it('is idempotent', () => {
    const once = toGtin14(EAN13);
    expect(once).not.toBeNull();
    expect(toGtin14(once ?? '')).toBe(once);
  });

  it('gives null for anything that is not a valid code', () => {
    for (const text of ['', 'abc', '4006381333932', '123', '0'.repeat(14), '4006381333931 ', '40063813339311']) {
      expect(toGtin14(text), JSON.stringify(text)).toBeNull();
    }
  });
});

describe('toQueryDigits', () => {
  it('sends the 13 digit form of an EAN-13 and of a UPC-A', () => {
    expect(toQueryDigits('04006381333931')).toBe(EAN13);
    expect(toQueryDigits('00036000291452')).toBe('0' + UPC_A);
  });

  it('sends the 8 digit form of a code that fits in it', () => {
    expect(toQueryDigits('00000073513537')).toBe(EAN8);
  });

  it('sends all fourteen digits when the first is not zero, since no shorter form exists', () => {
    expect(toQueryDigits(GTIN14_CASE)).toBe(GTIN14_CASE);
  });

  it('gives digits that still pass the check digit', () => {
    for (const gtin of ['04006381333931', '00036000291452', '00000073513537', GTIN14_CASE, GTIN14_PADDED]) {
      expect(checkDigitOk(toQueryDigits(gtin) ?? '')).toBe(true);
    }
  });

  it('gives null unless handed the valid 14 digit form', () => {
    for (const text of [EAN13, EAN8, '', '0400638133393x', '04006381333932', '0'.repeat(14)]) {
      expect(toQueryDigits(text), JSON.stringify(text)).toBeNull();
    }
  });
});

/** Feeds reads in order from the start state. Each step is [time, what the tick read]. */
function run(steps: readonly (readonly [number, string | null])[], from: GateState = GATE_START): readonly GateResult[] {
  let state = from;
  return steps.map(([at, read]) => {
    const result = reduceGate(state, read, at);
    state = result.state;
    return result;
  });
}

const events = (results: readonly GateResult[]) => results.map((result) => result.event);

describe('reduceGate', () => {
  const gtin = '04006381333931';
  const other = '05901234123457';

  it('names its timing once, as the spec proposes it', () => {
    expect(DETECTOR_TICK_MS).toBe(100);
    expect(GATE_WINDOW_MS).toBe(400);
  });

  it('announces the first valid read in the 14 digit form and nothing else', () => {
    const [first] = run([[0, EAN13]]);
    expect(first?.event).toEqual({ type: 'barcodeRead', gtin14: gtin });
  });

  it('locks on the same digits in the next tick', () => {
    expect(events(run([[0, EAN13], [100, EAN13]]))).toEqual([
      { type: 'barcodeRead', gtin14: gtin },
      { type: 'barcodeLocked', gtin14: gtin },
    ]);
  });

  it('treats a UPC-A and its 13 digit form as the same digits', () => {
    expect(events(run([[0, UPC_A], [100, '0' + UPC_A]]))).toEqual([
      { type: 'barcodeRead', gtin14: '00036000291452' },
      { type: 'barcodeLocked', gtin14: '00036000291452' },
    ]);
  });

  it('locks at exactly the window and not one millisecond after it', () => {
    expect(events(run([[0, EAN13], [GATE_WINDOW_MS, EAN13]]))[1]).toEqual({ type: 'barcodeLocked', gtin14: gtin });
    expect(events(run([[0, EAN13], [GATE_WINDOW_MS + 1, EAN13]]))[1]).toBeNull();
  });

  it('starts the window again from a matching read that came too late', () => {
    const results = run([[0, EAN13], [500, EAN13], [600, EAN13]]);
    expect(events(results)).toEqual([{ type: 'barcodeRead', gtin14: gtin }, null, { type: 'barcodeLocked', gtin14: gtin }]);
  });

  it('reports the read lost when the next tick reads nothing, and needs two fresh ticks after that', () => {
    expect(events(run([[0, EAN13], [100, null], [200, EAN13], [300, EAN13]]))).toEqual([
      { type: 'barcodeRead', gtin14: gtin },
      { type: 'barcodeLost' },
      { type: 'barcodeRead', gtin14: gtin },
      { type: 'barcodeLocked', gtin14: gtin },
    ]);
  });

  it('counts a read with a bad check digit or a wrong length as no read', () => {
    for (const bad of ['4006381333932', '40063813339', 'not digits', '']) {
      expect(events(run([[0, bad]])), JSON.stringify(bad)).toEqual([null]);
      expect(events(run([[0, EAN13], [100, bad]]))[1], JSON.stringify(bad)).toEqual({ type: 'barcodeLost' });
    }
  });

  it('follows a change of digits with a new first read and never locks across two codes', () => {
    expect(events(run([[0, EAN13], [100, EAN13_GS1], [200, EAN13], [300, EAN13_GS1]]))).toEqual([
      { type: 'barcodeRead', gtin14: gtin },
      { type: 'barcodeRead', gtin14: other },
      { type: 'barcodeRead', gtin14: gtin },
      { type: 'barcodeRead', gtin14: other },
    ]);
  });

  it('says nothing while nothing is in view', () => {
    expect(events(run([[0, null], [100, null], [200, null]]))).toEqual([null, null, null]);
  });

  it('stays locked whatever the later ticks read', () => {
    const results = run([[0, EAN13], [100, EAN13], [200, null], [300, EAN13_GS1], [400, EAN13]]);
    expect(events(results).slice(2)).toEqual([null, null, null]);
    expect(results.at(-1)?.state).toEqual({ phase: 'locked', gtin14: gtin });
  });

  it('does not lock when the clock runs backwards', () => {
    expect(events(run([[1000, EAN13], [900, EAN13]]))[1]).toBeNull();
  });

  it('never changes the state it was given', () => {
    const first = reduceGate(GATE_START, EAN13, 0).state;
    const frozen = Object.freeze({ ...first });
    expect(() => reduceGate(frozen, EAN13, 100)).not.toThrow();
    expect(() => reduceGate(frozen, null, 100)).not.toThrow();
    expect(frozen).toEqual(first);
    expect(GATE_START).toEqual({ phase: 'empty' });
  });

  it('gives exactly one lock for every tick pattern of three ticks that holds two matching neighbours', () => {
    const reads = [EAN13, EAN13_GS1, null] as const;
    for (const a of reads) {
      for (const b of reads) {
        for (const c of reads) {
          const out = events(run([[0, a], [100, b], [200, c]]));
          const locks = out.filter((event) => event?.type === 'barcodeLocked').length;
          const firstPair = a !== null && a === b;
          const secondPair = !firstPair && b !== null && b === c;
          expect(locks, `${a} ${b} ${c}`).toBe(firstPair || secondPair ? 1 : 0);
        }
      }
    }
  });
});
