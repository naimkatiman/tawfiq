import { afterEach, describe, expect, it } from 'vitest';
import type { Coordinates } from './bearing';
import type { QiblaInput } from './gate';
import {
  inputFromOrientation,
  startSensors,
  stopSensors,
  type OrientationEventName,
  type OrientationFields,
  type SensorEnv,
} from './sensors';

const KUALA_LUMPUR: Coordinates = { latitude: 3.139, longitude: 101.687 };

interface Fake {
  readonly env: SensorEnv;
  readonly log: string[];
  /** Settles the open permission prompt. */
  answerPermission(answer: string): void;
  /** Settles the open location request. */
  answerPosition(position: Coordinates | null): void;
  fire(fields: OrientationFields): void;
  /** Runs the interval handlers once. */
  tick(): void;
  listeners(): number;
  timers(): number;
}

interface FakeOptions {
  readonly permission?: 'none' | 'prompt' | 'throws';
  readonly absoluteEvent?: boolean;
  readonly screenAngle?: number;
}

function fake({ permission = 'none', absoluteEvent = false, screenAngle = 0 }: FakeOptions = {}): Fake {
  const log: string[] = [];
  let settlePermission: (answer: string) => void = () => undefined;
  let rejectPermission: () => void = () => undefined;
  let settlePosition: (position: Coordinates | null) => void = () => undefined;
  const handlers = new Map<OrientationEventName, Set<(fields: OrientationFields) => void>>();
  const intervals = new Set<() => void>();

  const env: SensorEnv = {
    requestOrientationPermission:
      permission === 'none'
        ? null
        : () => {
            log.push('requestPermission');
            if (permission === 'throws') throw new Error('not allowed here');
            return new Promise<string>((resolve, reject) => {
              settlePermission = resolve;
              rejectPermission = () => reject(new Error('NotAllowedError'));
            });
          },
    getPosition: (onSuccess, onFailure, request) => {
      log.push(`getPosition ${JSON.stringify(request)}`);
      settlePosition = (position) => (position === null ? onFailure() : onSuccess(position));
    },
    listen: (name, handler) => {
      log.push(`listen ${name}`);
      handlers.set(name, (handlers.get(name) ?? new Set()).add(handler));
    },
    unlisten: (name, handler) => {
      log.push(`unlisten ${name}`);
      handlers.get(name)?.delete(handler);
    },
    hasAbsoluteEvent: absoluteEvent,
    screenAngle: () => screenAngle,
    every: (fn) => {
      intervals.add(fn);
      return () => intervals.delete(fn);
    },
  };

  return {
    env,
    log,
    answerPermission: (answer) => (answer === 'reject' ? rejectPermission() : settlePermission(answer)),
    answerPosition: (position) => settlePosition(position),
    fire: (fields) => {
      for (const set of handlers.values()) for (const handler of [...set]) handler(fields);
    },
    tick: () => {
      for (const fn of [...intervals]) fn();
    },
    listeners: () => [...handlers.values()].reduce((sum, set) => sum + set.size, 0),
    timers: () => intervals.size,
  };
}

/** Lets the promise chain inside `startSensors` run to its next wait. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

afterEach(() => stopSensors());

describe('startSensors on an iPhone', () => {
  it('asks for the orientation permission inside the call, before anything is awaited', () => {
    const phone = fake({ permission: 'prompt' });
    void startSensors(() => undefined, phone.env);
    // No await has happened: the prompt must already be open.
    expect(phone.log).toEqual(['requestPermission']);
  });

  it('asks for the location only after the orientation permission is granted', async () => {
    const phone = fake({ permission: 'prompt' });
    const outcome = startSensors(() => undefined, phone.env);
    await settle();
    expect(phone.log).toEqual(['requestPermission']);
    phone.answerPermission('granted');
    await settle();
    expect(phone.log).toEqual([
      'requestPermission',
      'getPosition {"enableHighAccuracy":false,"timeout":10000}',
    ]);
    phone.answerPosition(KUALA_LUMPUR);
    expect(await outcome).toEqual({ started: true, position: KUALA_LUMPUR });
  });

  it('listens to deviceorientation, not the absolute event, and passes the compass pair through', async () => {
    const readings: QiblaInput[] = [];
    const phone = fake({ permission: 'prompt', screenAngle: 90 });
    const outcome = startSensors((input) => readings.push(input), phone.env);
    phone.answerPermission('granted');
    await settle();
    phone.answerPosition(KUALA_LUMPUR);
    await outcome;
    expect(phone.log).toContain('listen deviceorientation');
    phone.fire({ alpha: 12, beta: 3, gamma: -2, webkitCompassHeading: 281.5, webkitCompassAccuracy: 4 });
    expect(readings).toEqual([
      {
        kind: 'orientation',
        reading: { alpha: 12, beta: 3, gamma: -2, webkitCompassHeading: 281.5, screenAngle: 90 },
        compassAccuracy: 4,
      },
    ]);
  });

  it.each(['denied', 'something-else'])('is refused, with no location request, when the answer is %s', async (answer) => {
    const phone = fake({ permission: 'prompt' });
    const outcome = startSensors(() => undefined, phone.env);
    phone.answerPermission(answer);
    expect(await outcome).toEqual({ started: false, reason: 'orientation' });
    expect(phone.log).toEqual(['requestPermission']);
    expect(phone.listeners()).toBe(0);
  });

  it('is refused when the permission prompt rejects or throws', async () => {
    const rejecting = fake({ permission: 'prompt' });
    const first = startSensors(() => undefined, rejecting.env);
    rejecting.answerPermission('reject');
    expect(await first).toEqual({ started: false, reason: 'orientation' });

    const throwing = fake({ permission: 'throws' });
    expect(await startSensors(() => undefined, throwing.env)).toEqual({ started: false, reason: 'orientation' });
    expect(throwing.log).toEqual(['requestPermission']);
  });
});

describe('startSensors on Android', () => {
  it('goes straight to the location and listens to the absolute event when the browser has it', async () => {
    const phone = fake({ absoluteEvent: true });
    const outcome = startSensors(() => undefined, phone.env);
    await settle();
    expect(phone.log).toEqual(['getPosition {"enableHighAccuracy":false,"timeout":10000}']);
    phone.answerPosition(KUALA_LUMPUR);
    expect((await outcome).started).toBe(true);
    expect(phone.log).toContain('listen deviceorientationabsolute');
    expect(phone.log).not.toContain('listen deviceorientation');
  });

  it('listens to the absolute event on a Chrome that also exposes requestPermission', async () => {
    // Chrome 158 exposes DeviceOrientationEvent.requestPermission. A plain deviceorientation
    // alpha there is relative, so choosing it would read a wrong heading as earth-referenced.
    const phone = fake({ permission: 'prompt', absoluteEvent: true });
    const outcome = startSensors(() => undefined, phone.env);
    phone.answerPermission('granted');
    await settle();
    phone.answerPosition(KUALA_LUMPUR);
    expect((await outcome).started).toBe(true);
    expect(phone.log).toContain('listen deviceorientationabsolute');
    expect(phone.log).not.toContain('listen deviceorientation');
  });

  it('reads an absolute alpha as a heading source and a relative one as none', async () => {
    const readings: QiblaInput[] = [];
    const absolute = fake({ absoluteEvent: true });
    const first = startSensors((input) => readings.push(input), absolute.env);
    await settle();
    absolute.answerPosition(KUALA_LUMPUR);
    await first;
    absolute.fire({ alpha: 90, beta: 1, gamma: 2 });
    stopSensors();

    const relative = fake({ absoluteEvent: false });
    const second = startSensors((input) => readings.push(input), relative.env);
    await settle();
    relative.answerPosition(KUALA_LUMPUR);
    await second;
    relative.fire({ alpha: 90, beta: 1, gamma: 2 });
    relative.fire({ alpha: 90, beta: 1, gamma: 2, absolute: true });

    const alphas = readings.map((r) => (r.kind === 'orientation' ? r.reading.alpha : 'tick'));
    expect(alphas).toEqual([90, null, 90]);
    expect(readings[0]).toMatchObject({ compassAccuracy: null });
  });

  it('is refused when the location fails, and listens to nothing', async () => {
    const phone = fake();
    const outcome = startSensors(() => undefined, phone.env);
    await settle();
    phone.answerPosition(null);
    expect(await outcome).toEqual({ started: false, reason: 'location' });
    expect(phone.listeners()).toBe(0);
    expect(phone.timers()).toBe(0);
  });
});

describe('the running session', () => {
  async function running(options: FakeOptions = { absoluteEvent: true }) {
    const readings: QiblaInput[] = [];
    const phone = fake(options);
    const outcome = startSensors((input) => readings.push(input), phone.env);
    await settle();
    phone.answerPosition(KUALA_LUMPUR);
    await outcome;
    return { phone, readings };
  }

  it('sends a tick on every interval so the gate can give up with no readings', async () => {
    const { phone, readings } = await running();
    phone.tick();
    phone.tick();
    expect(readings).toEqual([{ kind: 'tick' }, { kind: 'tick' }]);
  });

  it('drops non-finite numbers instead of passing them on', async () => {
    const { phone, readings } = await running();
    phone.fire({ alpha: Number.NaN, beta: Number.POSITIVE_INFINITY, gamma: 4 });
    expect(readings[0]).toMatchObject({ reading: { alpha: null, beta: null, gamma: 4 } });
  });

  it('stops everything on stopSensors, twice over without harm', async () => {
    const { phone, readings } = await running();
    stopSensors();
    stopSensors();
    expect(phone.listeners()).toBe(0);
    expect(phone.timers()).toBe(0);
    phone.fire({ alpha: 1, beta: 1, gamma: 1 });
    phone.tick();
    expect(readings).toEqual([]);
    expect(phone.log.filter((line) => line.startsWith('unlisten'))).toHaveLength(1);
  });

  it('ends the older session when a newer one starts', async () => {
    const first = await running();
    const second = await running();
    expect(first.phone.listeners()).toBe(0);
    expect(second.phone.listeners()).toBe(1);
  });
});

describe('stopping while a prompt is open', () => {
  it('never asks for the location when stopped during the orientation prompt', async () => {
    const phone = fake({ permission: 'prompt' });
    const outcome = startSensors(() => undefined, phone.env);
    stopSensors();
    phone.answerPermission('granted');
    expect(await outcome).toEqual({ started: false, reason: 'stopped' });
    expect(phone.log).toEqual(['requestPermission']);
  });

  it('attaches no listener when stopped during the location request', async () => {
    const phone = fake();
    const outcome = startSensors(() => undefined, phone.env);
    await settle();
    stopSensors();
    phone.answerPosition(KUALA_LUMPUR);
    expect(await outcome).toEqual({ started: false, reason: 'stopped' });
    expect(phone.listeners()).toBe(0);
    expect(phone.timers()).toBe(0);
  });
});

describe('inputFromOrientation', () => {
  const env = { hasAbsoluteEvent: false, screenAngle: () => 0 };

  it('reports no accuracy for a phone with no compass heading', () => {
    const input = inputFromOrientation({ alpha: 1, beta: 2, gamma: 3, webkitCompassAccuracy: 5 }, env);
    expect(input).toMatchObject({ compassAccuracy: null });
  });

  it('keeps an iOS value of -1 as it is, for the gate to refuse', () => {
    const input = inputFromOrientation({ alpha: null, beta: 0, gamma: 0, webkitCompassHeading: 10, webkitCompassAccuracy: -1 }, env);
    expect(input).toMatchObject({ compassAccuracy: -1 });
  });
});

describe('outside a browser', () => {
  it('refuses instead of throwing', async () => {
    expect(await startSensors(() => undefined)).toEqual({ started: false, reason: 'location' });
  });
});
