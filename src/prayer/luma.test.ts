import { describe, expect, it } from 'vitest';
import { meanLuma } from './luma';

describe('meanLuma', () => {
  const pixels = (rgba: readonly number[], count: number): Uint8ClampedArray =>
    Uint8ClampedArray.from(Array.from({ length: count }, () => rgba).flat());

  it('is 0 for black and 1 for white', () => {
    expect(meanLuma(pixels([0, 0, 0, 255], 16))).toBe(0);
    expect(meanLuma(pixels([255, 255, 255, 255], 16))).toBeCloseTo(1, 9);
  });

  it('weighs the channels as Rec. 709 does: green counts most, blue least', () => {
    expect(meanLuma(pixels([255, 0, 0, 255], 4))).toBeCloseTo(0.2126, 6);
    expect(meanLuma(pixels([0, 255, 0, 255], 4))).toBeCloseTo(0.7152, 6);
    expect(meanLuma(pixels([0, 0, 255, 255], 4))).toBeCloseTo(0.0722, 6);
  });

  it('averages over the pixels', () => {
    const half = Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255]);
    expect(meanLuma(half)).toBeCloseTo(0.5, 9);
  });

  it('has no answer for an empty frame', () => {
    expect(meanLuma(new Uint8ClampedArray(0))).toBeNull();
  });
});
