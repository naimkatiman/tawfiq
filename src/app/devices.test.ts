/**
 * The warm-up (`warmUp`): it makes the barcode reader and nothing else, and a reader that cannot be made is not an
 * error anyone has to handle, since the food check makes its own.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const made = vi.hoisted(() => ({ createDetector: vi.fn<() => Promise<unknown>>() }));
vi.mock('../food/detector', () => made);

const devices = await import('./devices');

describe('the warm-up', () => {
  afterEach(() => {
    made.createDetector.mockReset();
  });

  it('makes the reader of the page, the one the food check is given', async () => {
    made.createDetector.mockResolvedValue({ path: 'ponyfill' });
    devices.warmUp();
    expect(made.createDetector).toHaveBeenCalledTimes(1);
    expect(devices.browserDevices.createDetector).toBe(made.createDetector);
    await Promise.resolve();
  });

  it('lets a reader that will not load go by', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    made.createDetector.mockRejectedValue(new Error('no WASM'));
    expect(() => devices.warmUp()).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
