/**
 * Test support for `effects.ts`: a page and a phone made of stand-ins that write down what they
 * were asked, with answers a test hands out when it chooses. Imported by tests only.
 */
import { vi } from 'vitest';
import type { AppEvent, CachedFact } from '../contract';
import type { CameraStart } from '../camera/stream';
import type { LookupResult } from '../food/classify';
import type { FoodDetector } from '../food/detector';
import type { QiblaInput } from '../qibla/gate';
import type { SensorsOutcome } from '../qibla/sensors';
import type { Devices, EffectHost } from './ports';
import { GTIN } from './testkit';

export const KUALA_LUMPUR = { latitude: 3.139, longitude: 101.6869 };

export interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(reason: unknown): void;
}

export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

export interface Kit {
  readonly events: AppEvent[];
  readonly calls: string[];
  readonly camera: Deferred<CameraStart>;
  readonly sensors: Deferred<SensorsOutcome>;
  readonly lookups: { gtin14: string; signal: AbortSignal; answer: Deferred<LookupResult>; reader: unknown }[];
  /** What the detector reads on each call, in order. Past the end it reads nothing. */
  reads: (string | null | Error)[];
  detecting: number;
  overlapped: boolean;
  video: HTMLVideoElement | null;
  clock: number;
  onReading: ((input: QiblaInput) => void) | null;
  onEnded: (() => void) | null;
  readonly host: EffectHost;
  readonly devices: Devices;
}

export const CACHED: CachedFact = { gtin14: GTIN, fact: { check: 'food', kind: 'nothing_flagged' }, name: 'Kaya spread' };

export function kit(): Kit {
  const cachedFact = (gtin14: string): CachedFact | null => (gtin14 === GTIN ? CACHED : null);
  const detector: FoodDetector = {
    path: 'ponyfill',
    async detect() {
      if (k.detecting > 0) k.overlapped = true;
      k.detecting += 1;
      await Promise.resolve();
      k.detecting -= 1;
      const next = k.reads.shift() ?? null;
      if (next instanceof Error) throw next;
      return next;
    },
  };
  const k: Kit = {
    events: [],
    calls: [],
    camera: deferred(),
    sensors: deferred(),
    lookups: [],
    reads: [],
    detecting: 0,
    overlapped: false,
    video: {} as HTMLVideoElement,
    clock: 1000,
    onReading: null,
    onEnded: null,
    host: {
      dispatch: (event) => {
        k.events.push(event);
      },
      video: () => k.video,
      holdStill: () => {
        k.calls.push('holdStill');
      },
      dropStill: () => {
        k.calls.push('dropStill');
      },
      cachedFact,
      focusDigits: () => {
        k.calls.push('focusDigits');
      },
      intended: () => null,
      doorMoving: () => false,
      monotonic: () => k.clock,
    },
    devices: {
      startCamera: (facing, _video, onEnded) => {
        k.calls.push(`startCamera:${facing}`);
        k.onEnded = onEnded;
        return k.camera.promise;
      },
      stopCamera: () => {
        k.calls.push('stopCamera');
      },
      createDetector: () => {
        k.calls.push('createDetector');
        return Promise.resolve(detector);
      },
      lookup: (gtin14, signal, reader) => {
        const answer = deferred<LookupResult>();
        k.lookups.push({ gtin14, signal, answer, reader });
        return answer.promise;
      },
      startSensors: (onReading) => {
        k.calls.push('startSensors');
        k.onReading = onReading;
        return k.sensors.promise;
      },
      stopSensors: () => {
        k.calls.push('stopSensors');
      },
      holdWake: () => {
        k.calls.push('holdWake');
        return Promise.resolve(true);
      },
      releaseWake: () => {
        k.calls.push('releaseWake');
      },
      vibrate: (cue) => {
        k.calls.push(`vibrate:${cue}`);
        return true;
      },
      cue: (kind) => {
        k.calls.push(`cue:${kind}`);
        return true;
      },
      setSoundEnabled: (on) => {
        k.calls.push(`sound:${on}`);
      },
      speak: (texts, lang) => {
        k.calls.push(`speak:${lang}:${texts.length}`);
        return true;
      },
      filmed: null,
    },
  };
  return k;
}

export const flush = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};
