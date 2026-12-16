/**
 * What is known of the phone with nothing asked of the person. The warm-up (`warmUp`) makes the barcode reader and
 * nothing else, and a reader that cannot be made is not an error anyone has to handle, since the food check makes
 * its own. The standings (`readStandings`, `knownToStart`) say yes only where the browser has: a yes that is not
 * known is a no, so the door never sets off toward a screen the browser may refuse.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SensorsOutcome } from '../qibla/sensors';

const made = vi.hoisted(() => ({ createDetector: vi.fn<() => Promise<unknown>>() }));
vi.mock('../food/detector', () => made);
const sensors = vi.hoisted(() => ({ startSensors: vi.fn<() => Promise<SensorsOutcome>>(), stopSensors: vi.fn() }));
vi.mock('../qibla/sensors', () => sensors);

type Devices = typeof import('./devices');
/** A copy of the module that has read nothing yet: what it knows is kept for the life of a page. */
async function freshDevices(): Promise<Devices> {
  vi.resetModules();
  return import('./devices');
}

/** A browser whose `Permissions.query` answers from a table, or rejects a name that is not in it. */
function browserSaying(states: Readonly<Record<string, { state: string }>>): { readonly query: ReturnType<typeof vi.fn> } {
  const query = vi.fn(({ name }: { name: string }) => {
    const status = states[name];
    return status === undefined ? Promise.reject(new TypeError(`no ${name}`)) : Promise.resolve(status);
  });
  vi.stubGlobal('navigator', { permissions: { query } });
  return { query };
}

/** Lets the answers of the queries land. */
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const STARTED: SensorsOutcome = { started: true, position: { latitude: 3, longitude: 101 } };
const REFUSED: SensorsOutcome = { started: false, reason: 'orientation' };

afterEach(() => {
  vi.unstubAllGlobals();
  made.createDetector.mockReset();
  sensors.startSensors.mockReset();
});

describe('the warm-up', () => {
  it('makes the reader of the page, the one the food check is given', async () => {
    const devices = await freshDevices();
    made.createDetector.mockResolvedValue({ path: 'ponyfill' });
    devices.warmUp();
    expect(made.createDetector).toHaveBeenCalledTimes(1);
    expect(devices.browserDevices.createDetector).toBe(made.createDetector);
  });

  it('takes the failure of a reader that will not load, so that none goes unhandled', async () => {
    const devices = await freshDevices();
    const failing = Promise.reject(new Error('no WASM'));
    const handled = vi.spyOn(failing, 'catch');
    made.createDetector.mockReturnValue(failing);
    expect(() => devices.warmUp()).not.toThrow();
    expect(handled).toHaveBeenCalledTimes(1);
    // The handler it gave swallows the failure: what it returns settles, and does not reject.
    await expect(handled.mock.results[0]?.value).resolves.toBeUndefined();
  });
});

describe('what the browser is known to say yes to', () => {
  let devices: Devices;
  beforeEach(async () => {
    devices = await freshDevices();
  });

  it('is nothing before the browser has been read', () => {
    browserSaying({ camera: { state: 'granted' }, geolocation: { state: 'granted' } });
    for (const check of ['food', 'prayer', 'qibla'] as const) expect(devices.knownToStart(check)).toBe(false);
  });

  it('is the camera checks once the camera is granted, and only by a query: nothing is requested', async () => {
    const { query } = browserSaying({ camera: { state: 'granted' }, geolocation: { state: 'prompt' } });
    devices.readStandings();
    await settled();
    expect(query.mock.calls.map(([asked]) => asked)).toEqual([{ name: 'camera' }, { name: 'geolocation' }]);
    expect(devices.knownToStart('food')).toBe(true);
    expect(devices.knownToStart('prayer')).toBe(true);
    expect(devices.knownToStart('qibla')).toBe(false);
  });

  it.each(['prompt', 'denied'])('is not a camera the browser holds as %s', async (state) => {
    browserSaying({ camera: { state }, geolocation: { state } });
    devices.readStandings();
    await settled();
    expect(devices.knownToStart('food')).toBe(false);
  });

  it('follows the browser when a prompt is answered, with no second reading', async () => {
    const camera = { state: 'prompt' };
    const { query } = browserSaying({ camera, geolocation: { state: 'prompt' } });
    devices.readStandings();
    await settled();
    expect(devices.knownToStart('food')).toBe(false);
    camera.state = 'granted';
    expect(devices.knownToStart('food')).toBe(true);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('is the qibla only when the location is granted and the compass has started once on this page', async () => {
    browserSaying({ camera: { state: 'prompt' }, geolocation: { state: 'granted' } });
    devices.readStandings();
    await settled();
    expect(devices.knownToStart('qibla')).toBe(false);
    sensors.startSensors.mockResolvedValueOnce(REFUSED);
    await expect(devices.browserDevices.startSensors(() => undefined)).resolves.toBe(REFUSED);
    expect(devices.knownToStart('qibla')).toBe(false);
    sensors.startSensors.mockResolvedValueOnce(STARTED);
    await expect(devices.browserDevices.startSensors(() => undefined)).resolves.toBe(STARTED);
    expect(devices.knownToStart('qibla')).toBe(true);
    // A later refusal does not unsay it: the browser asked once and has its answer.
    sensors.startSensors.mockResolvedValueOnce(REFUSED);
    await devices.browserDevices.startSensors(() => undefined);
    expect(devices.knownToStart('qibla')).toBe(true);
  });

  it('is not a qibla whose location is not granted, compass or no compass', async () => {
    browserSaying({ camera: { state: 'granted' }, geolocation: { state: 'prompt' } });
    devices.readStandings();
    await settled();
    sensors.startSensors.mockResolvedValueOnce(STARTED);
    await devices.browserDevices.startSensors(() => undefined);
    expect(devices.knownToStart('qibla')).toBe(false);
  });

  it.each([
    ['has no permissions to query', (): void => void vi.stubGlobal('navigator', {})],
    ['does not know the names', (): void => void browserSaying({})],
    [
      'throws at the question',
      (): void =>
        void vi.stubGlobal('navigator', {
          permissions: {
            query: () => {
              throw new TypeError('not a permission');
            },
          },
        }),
    ],
  ])('knows nothing, and fails nothing, in a browser that %s', async (_name, browser) => {
    browser();
    expect(() => devices.readStandings()).not.toThrow();
    await settled();
    for (const check of ['food', 'prayer', 'qibla'] as const) expect(devices.knownToStart(check)).toBe(false);
  });
});
