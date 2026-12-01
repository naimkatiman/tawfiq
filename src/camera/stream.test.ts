import { describe, expect, it } from 'vitest';
import { CAMERA_ERROR_NAMES, CAMERA_FACINGS } from '../contract';
import {
  constraintsFor,
  createCamera,
  type MediaDevicesLike,
  type StreamLike,
  type TrackLike,
  type VideoLike,
} from './stream';

class FakeTrack implements TrackLike {
  readyState = 'live';
  stopped = 0;
  private listeners = new Set<() => void>();
  stop(): void {
    this.stopped += 1;
    this.readyState = 'ended';
  }
  addEventListener(_type: 'ended', listener: () => void): void {
    this.listeners.add(listener);
  }
  removeEventListener(_type: 'ended', listener: () => void): void {
    this.listeners.delete(listener);
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
  /** The browser ended the track itself: unplugged, revoked, or taken by another app. */
  endByBrowser(): void {
    this.readyState = 'ended';
    for (const listener of [...this.listeners]) listener();
  }
}

class FakeStream implements StreamLike {
  constructor(readonly tracks: readonly FakeTrack[] = [new FakeTrack()]) {}
  getTracks(): TrackLike[] {
    return [...this.tracks];
  }
  getVideoTracks(): TrackLike[] {
    return [...this.tracks];
  }
}

class FakeVideo implements VideoLike {
  srcObject: unknown = null;
  muted = false;
  playsInline = false;
  autoplay = false;
  attributes = new Map<string, string>();
  playResult: 'resolve' | { reject: string } = 'resolve';
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  play(): Promise<void> {
    if (this.playResult === 'resolve') return Promise.resolve();
    const err = Object.assign(new Error('play'), { name: this.playResult.reject });
    return Promise.reject(err);
  }
}

function devicesGiving(outcome: () => Promise<StreamLike>) {
  const calls: unknown[] = [];
  const devices: MediaDevicesLike = {
    getUserMedia(constraints) {
      calls.push(constraints);
      return outcome();
    },
  };
  return { devices, calls };
}

const rejectWith = (name: string) => () => Promise.reject(Object.assign(new Error(name), { name }));

describe('constraintsFor', () => {
  it('asks for the back camera by preference and never exactly, so a laptop still starts', () => {
    const rear = constraintsFor('rear');
    expect(rear.audio).toBe(false);
    expect(rear.video.facingMode).toEqual({ ideal: 'environment' });
    expect(JSON.stringify(rear)).not.toContain('exact');
  });

  it('asks for the selfie camera on front, and never for sound', () => {
    const front = constraintsFor('front');
    expect(front.video.facingMode).toEqual({ ideal: 'user' });
    expect(front.audio).toBe(false);
  });

  it('keeps every facing free of an exact demand', () => {
    for (const facing of CAMERA_FACINGS) {
      expect(JSON.stringify(constraintsFor(facing))).not.toContain('exact');
    }
  });
});

describe('createCamera start', () => {
  it('attaches the stream to a muted, inline, autoplaying video and plays it', async () => {
    const stream = new FakeStream();
    const { devices, calls } = devicesGiving(() => Promise.resolve(stream));
    const video = new FakeVideo();
    const camera = createCamera(() => devices);

    const result = await camera.start('rear', video);

    expect(result).toEqual({ ok: true });
    expect(video.srcObject).toBe(stream);
    // iOS Safari refuses inline playback without the attribute, whatever the property says.
    expect(video.attributes.get('playsinline')).toBe('');
    expect(video.attributes.get('muted')).toBe('');
    expect(video.playsInline).toBe(true);
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(calls).toHaveLength(1);
    expect(camera.active).toBe(true);
  });

  it('sets the muted and inline flags before the stream is attached', async () => {
    const order: string[] = [];
    const video = new FakeVideo();
    Object.defineProperty(video, 'srcObject', {
      set() {
        order.push(`src:${video.playsInline}:${video.muted}`);
      },
      get: () => null,
    });
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream()));
    await createCamera(() => devices).start('rear', video);
    expect(order).toEqual(['src:true:true']);
  });

  it('reports each listed error name as itself', async () => {
    for (const name of CAMERA_ERROR_NAMES) {
      const { devices } = devicesGiving(rejectWith(name));
      const camera = createCamera(() => devices);
      expect(await camera.start('rear', new FakeVideo())).toEqual({ ok: false, name });
      expect(camera.active).toBe(false);
    }
  });

  it('files a name outside the list under the one that shows "cannot start", never "blocked"', async () => {
    for (const name of ['SecurityError', 'TypeError', 'NotSupportedError']) {
      const { devices } = devicesGiving(rejectWith(name));
      const result = await createCamera(() => devices).start('rear', new FakeVideo());
      expect(result).toEqual({ ok: false, name: 'AbortError' });
    }
  });

  it('survives a rejection that is not an Error', async () => {
    const { devices } = devicesGiving(() => Promise.reject('nope'));
    const result = await createCamera(() => devices).start('rear', new FakeVideo());
    expect(result).toEqual({ ok: false, name: 'AbortError' });
  });

  it('survives getUserMedia throwing before it returns a promise', async () => {
    const devices: MediaDevicesLike = {
      getUserMedia() {
        throw Object.assign(new Error('x'), { name: 'NotAllowedError' });
      },
    };
    const result = await createCamera(() => devices).start('rear', new FakeVideo());
    expect(result).toEqual({ ok: false, name: 'NotAllowedError' });
  });

  it('reports NotFoundError when the browser exposes no camera API at all', async () => {
    const result = await createCamera(() => undefined).start('rear', new FakeVideo());
    expect(result).toEqual({ ok: false, name: 'NotFoundError' });
  });

  it('reports NotFoundError and releases a stream that holds no video track', async () => {
    const stream = new FakeStream([]);
    const { devices } = devicesGiving(() => Promise.resolve(stream));
    const video = new FakeVideo();
    const result = await createCamera(() => devices).start('rear', video);
    expect(result).toEqual({ ok: false, name: 'NotFoundError' });
    expect(video.srcObject).toBeNull();
  });

  it('stops the tracks and reports AbortError when the video will not play', async () => {
    const track = new FakeTrack();
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream([track])));
    const video = new FakeVideo();
    // An autoplay block rejects play() with NotAllowedError. That is not the person refusing the camera.
    video.playResult = { reject: 'NotAllowedError' };
    const camera = createCamera(() => devices);

    const result = await camera.start('rear', video);

    expect(result).toEqual({ ok: false, name: 'AbortError' });
    expect(track.stopped).toBe(1);
    expect(video.srcObject).toBeNull();
    expect(camera.active).toBe(false);
  });

  it('treats a track that ended before play finished as a failure', async () => {
    const track = new FakeTrack();
    track.readyState = 'ended';
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream([track])));
    const result = await createCamera(() => devices).start('rear', new FakeVideo());
    expect(result).toEqual({ ok: false, name: 'AbortError' });
  });
});

describe('createCamera stop and lifecycle', () => {
  it('stops every track, clears the video and drops its listener', async () => {
    const a = new FakeTrack();
    const b = new FakeTrack();
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream([a, b])));
    const video = new FakeVideo();
    const camera = createCamera(() => devices);
    await camera.start('rear', video, () => undefined);

    camera.stop();

    expect(a.stopped).toBe(1);
    expect(b.stopped).toBe(1);
    expect(a.listenerCount).toBe(0);
    expect(video.srcObject).toBeNull();
    expect(camera.active).toBe(false);
  });

  it('is safe to stop with nothing running, and twice', () => {
    const camera = createCamera(() => undefined);
    expect(() => {
      camera.stop();
      camera.stop();
    }).not.toThrow();
  });

  it('calls onEnded once when the browser ends the track, not when we stop it', async () => {
    const track = new FakeTrack();
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream([track])));
    let ended = 0;
    const camera = createCamera(() => devices);
    await camera.start('rear', new FakeVideo(), () => {
      ended += 1;
    });

    track.endByBrowser();
    track.endByBrowser();
    expect(ended).toBe(1);
    expect(camera.active).toBe(false);

    camera.stop();
    expect(ended).toBe(1);
  });

  it('does not call onEnded for a stop we made', async () => {
    const track = new FakeTrack();
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream([track])));
    let ended = 0;
    const camera = createCamera(() => devices);
    await camera.start('rear', new FakeVideo(), () => {
      ended += 1;
    });
    camera.stop();
    track.endByBrowser();
    expect(ended).toBe(0);
  });

  it('releases a stream that arrives after stop was called (prompt answered late)', async () => {
    let grant: (stream: StreamLike) => void = () => undefined;
    const pending = new Promise<StreamLike>((resolve) => {
      grant = resolve;
    });
    const track = new FakeTrack();
    const { devices } = devicesGiving(() => pending);
    const video = new FakeVideo();
    const camera = createCamera(() => devices);

    const started = camera.start('rear', video);
    camera.stop();
    grant(new FakeStream([track]));
    const result = await started;

    expect(result).toEqual({ ok: false, name: 'AbortError' });
    expect(track.stopped).toBe(1);
    expect(video.srcObject).toBeNull();
    expect(camera.active).toBe(false);
  });

  it('lets only the newest of two overlapping starts win, and releases the older stream', async () => {
    const grants: Array<(s: StreamLike) => void> = [];
    const { devices } = devicesGiving(
      () => new Promise<StreamLike>((resolve) => grants.push(resolve)),
    );
    const older = new FakeTrack();
    const newer = new FakeTrack();
    const video = new FakeVideo();
    const camera = createCamera(() => devices);

    const first = camera.start('rear', video);
    const second = camera.start('front', video);
    grants[0]?.(new FakeStream([older]));
    grants[1]?.(new FakeStream([newer]));

    expect(await first).toEqual({ ok: false, name: 'AbortError' });
    expect(await second).toEqual({ ok: true });
    expect(older.stopped).toBe(1);
    expect(newer.stopped).toBe(0);
    expect(camera.active).toBe(true);
  });

  it('stops a running stream before it starts another', async () => {
    const first = new FakeTrack();
    const second = new FakeTrack();
    const streams = [new FakeStream([first]), new FakeStream([second])];
    const { devices } = devicesGiving(() => Promise.resolve(streams.shift() as FakeStream));
    const camera = createCamera(() => devices);
    await camera.start('rear', new FakeVideo());
    await camera.start('front', new FakeVideo());
    expect(first.stopped).toBe(1);
    expect(second.stopped).toBe(0);
  });
});

describe('createCamera ended during start', () => {
  it('reports the failure through the result and not through onEnded', async () => {
    const track = new FakeTrack();
    const video = new FakeVideo();
    video.play = () => {
      track.endByBrowser();
      return Promise.resolve();
    };
    const { devices } = devicesGiving(() => Promise.resolve(new FakeStream([track])));
    let ended = 0;
    const result = await createCamera(() => devices).start('rear', video, () => {
      ended += 1;
    });
    expect(result).toEqual({ ok: false, name: 'AbortError' });
    expect(ended).toBe(0);
  });
});
