import { describe, expect, it } from 'vitest';
import { STANDIN_MEAN_LUMINANCE, STANDIN_SIZE, buildStandin, luminanceOf, meanLuminance } from './standin';

/** WCAG relative luminance, written out here and not shared with the module. */
function wcag(r: number, g: number, b: number): number {
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function mean(image: { width: number; height: number; data: Uint8ClampedArray }): number {
  let sum = 0;
  for (let i = 0; i < image.data.length; i += 4) sum += wcag(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
  return sum / (image.width * image.height);
}

describe('luminanceOf', () => {
  it('knows black, white and the WCAG primaries', () => {
    expect(luminanceOf(0, 0, 0)).toBe(0);
    expect(luminanceOf(255, 255, 255)).toBeCloseTo(1, 10);
    expect(luminanceOf(255, 0, 0)).toBeCloseTo(0.2126, 10);
    expect(luminanceOf(0, 255, 0)).toBeCloseTo(0.7152, 10);
    expect(luminanceOf(0, 0, 255)).toBeCloseTo(0.0722, 10);
  });

  it('puts mid grey (sRGB 119) at 18 percent, the number the stand-in is fixed at', () => {
    expect(luminanceOf(119, 119, 119)).toBeCloseTo(0.184, 2);
  });
});

describe('buildStandin', () => {
  const image = buildStandin();

  it('is the 390 x 844 frame by default, opaque RGBA', () => {
    expect(STANDIN_SIZE).toEqual({ width: 390, height: 844 });
    expect(image.width).toBe(390);
    expect(image.height).toBe(844);
    expect(image.data).toHaveLength(390 * 844 * 4);
    for (let i = 3; i < image.data.length; i += 4 * 997) expect(image.data[i]).toBe(255);
  });

  it('is fixed at a mean luminance of 0.18, measured on the pixels it draws', () => {
    expect(STANDIN_MEAN_LUMINANCE).toBe(0.18);
    expect(mean(image)).toBeCloseTo(0.18, 3);
    expect(Math.abs(mean(image) - 0.18)).toBeLessThan(0.0005);
    expect(meanLuminance(image)).toBeCloseTo(mean(image), 6);
  });

  it('holds the mean at any size, not only the default', () => {
    for (const [width, height] of [[64, 128], [195, 422], [100, 37]] as const) {
      const small = buildStandin(width, height);
      expect(Math.abs(mean(small) - 0.18)).toBeLessThan(0.002);
    }
  });

  it('is the same picture on every call', () => {
    const again = buildStandin(64, 128);
    const first = buildStandin(64, 128);
    expect(again.data).toEqual(first.data);
  });

  it('has structure for the scrim, the blur and the doorway window to act on', () => {
    // A flat grey would make every one of those invisible in a still.
    let min = 1;
    let max = 0;
    for (let i = 0; i < image.data.length; i += 4 * 53) {
      const l = wcag(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
      min = Math.min(min, l);
      max = Math.max(max, l);
    }
    expect(max / (min + 0.05)).toBeGreaterThan(4);
  });

  it('puts the pack in the middle of the frame and the wall at the edge', () => {
    const at = (x: number, y: number): readonly number[] => {
      const i = (y * image.width + x) * 4;
      return [image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0];
    };
    const [pr = 0, pg = 0] = at(Math.floor(image.width / 2), Math.floor(image.height * 0.3));
    const [wr = 0, wg = 0, wb = 0] = at(10, Math.floor(image.height * 0.3));
    // The pack is red: red leads green. The wall is cool: blue leads red.
    expect(pr).toBeGreaterThan(pg * 1.5);
    expect(wb).toBeGreaterThan(wr);
    expect(wg).toBeGreaterThan(0);
  });

  it('keeps clear of clipping, so a blur or a scrim has detail to work on', () => {
    let clipped = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i] === 255 || image.data[i + 1] === 255 || image.data[i + 2] === 255) clipped += 1;
    }
    expect(clipped / (image.width * image.height)).toBeLessThan(0.01);
  });

  it('rejects a size that is not whole pixels', () => {
    for (const [width, height] of [[0, 10], [10, 0], [-3, 10], [1.5, 10], [10, Number.NaN], [Number.POSITIVE_INFINITY, 4]] as const) {
      expect(() => buildStandin(width, height)).toThrow(RangeError);
    }
  });
});
