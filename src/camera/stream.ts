/**
 * The one camera stream. Everything the browser owns arrives through small interfaces, so the
 * logic (who wins a race, what a failure is called, when the tracks are released) runs under
 * test with fakes. `startCamera` and `stopCamera` at the bottom bind it to the real page.
 *
 * It never throws: a failure comes back as a `CameraErrorName`, the only thing S17 needs.
 */
import { cameraErrorNameOf, type CameraErrorName, type CameraFacing } from '../contract';

export interface TrackLike {
  readonly readyState?: string;
  stop(): void;
  addEventListener(type: 'ended', listener: () => void): void;
  removeEventListener(type: 'ended', listener: () => void): void;
}

export interface StreamLike {
  getTracks(): TrackLike[];
  getVideoTracks(): TrackLike[];
}

export interface VideoLike {
  srcObject: unknown;
  muted: boolean;
  playsInline: boolean;
  autoplay: boolean;
  setAttribute(name: string, value: string): void;
  play(): Promise<void>;
}

export interface CameraConstraints {
  readonly audio: false;
  readonly video: {
    readonly facingMode: { readonly ideal: 'environment' | 'user' };
    readonly width: { readonly ideal: number };
    readonly height: { readonly ideal: number };
  };
}

export interface MediaDevicesLike {
  getUserMedia(constraints: CameraConstraints): Promise<StreamLike>;
}

export type CameraStart = { readonly ok: true } | { readonly ok: false; readonly name: CameraErrorName };

/**
 * Rear reads 13-digit barcodes, so it asks for 720p, enough to resolve the bars without
 * the decode cost of full HD. Front only feeds a pose model that runs at 256 px, so VGA.
 */
const SIZE: Readonly<Record<CameraFacing, { readonly width: number; readonly height: number }>> = {
  rear: { width: 1280, height: 720 },
  front: { width: 640, height: 480 },
};

/**
 * `ideal`, never `exact`: an exact facing mode rejects with OverconstrainedError on a laptop,
 * and a phone with one lens, which would show S17 to a person who did nothing wrong.
 */
export function constraintsFor(facing: CameraFacing): CameraConstraints {
  return {
    audio: false,
    video: {
      facingMode: { ideal: facing === 'rear' ? 'environment' : 'user' },
      width: { ideal: SIZE[facing].width },
      height: { ideal: SIZE[facing].height },
    },
  };
}

function nameOfFailure(caught: unknown): CameraErrorName {
  const name = typeof caught === 'object' && caught !== null ? (caught as { name?: unknown }).name : undefined;
  return cameraErrorNameOf(name);
}

interface Session {
  readonly stream: StreamLike;
  readonly video: VideoLike;
  readonly tracks: readonly TrackLike[];
  readonly onTrackEnded: () => void;
}

export interface Camera {
  start(facing: CameraFacing, video: VideoLike, onEnded?: () => void): Promise<CameraStart>;
  stop(): void;
  readonly active: boolean;
}

function releaseTracks(stream: StreamLike): void {
  for (const track of stream.getTracks()) track.stop();
}

export function createCamera(getDevices: () => MediaDevicesLike | undefined): Camera {
  let session: Session | null = null;
  // Bumped by every start and every stop. A start that wakes up to a different value lost.
  let generation = 0;

  function teardown(): void {
    const current = session;
    session = null;
    if (current === null) return;
    for (const track of current.tracks) track.removeEventListener('ended', current.onTrackEnded);
    releaseTracks(current.stream);
    current.video.srcObject = null;
  }

  function stop(): void {
    generation += 1;
    teardown();
  }

  async function start(facing: CameraFacing, video: VideoLike, onEnded?: () => void): Promise<CameraStart> {
    stop();
    const mine = generation;
    const devices = getDevices();
    if (devices === undefined) return { ok: false, name: 'NotFoundError' };

    let stream: StreamLike;
    try {
      stream = await devices.getUserMedia(constraintsFor(facing));
    } catch (caught) {
      return { ok: false, name: nameOfFailure(caught) };
    }

    // The prompt can be answered long after the person left: that stream must not go live.
    if (mine !== generation) {
      releaseTracks(stream);
      return { ok: false, name: 'AbortError' };
    }

    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) {
      releaseTracks(stream);
      return { ok: false, name: 'NotFoundError' };
    }

    // Until start resolves, the caller hears about an ended track through the result, not here.
    let reported = false;
    const onTrackEnded = (): void => {
      if (mine !== generation) return;
      stop();
      if (reported) onEnded?.();
    };
    for (const track of tracks) track.addEventListener('ended', onTrackEnded);
    session = { stream, video, tracks, onTrackEnded };

    // iOS Safari plays inline only with the attribute, and autoplays only a muted element.
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.srcObject = stream;

    try {
      await video.play();
    } catch {
      // An autoplay block rejects play() with NotAllowedError, which S17 would show as a
      // refused permission. The person allowed the camera, so it is filed as a failed start.
      if (mine === generation) stop();
      return { ok: false, name: 'AbortError' };
    }

    if (mine !== generation) return { ok: false, name: 'AbortError' };
    if (tracks.some((track) => track.readyState === 'ended')) {
      stop();
      return { ok: false, name: 'AbortError' };
    }
    reported = true;
    return { ok: true };
  }

  return {
    start,
    stop,
    get active(): boolean {
      return session !== null;
    },
  };
}

const browserCamera = createCamera(() =>
  typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
);

/** The `<video>` that shows the feed is passed in by the screen that owns it. */
export function startCamera(facing: CameraFacing, video: HTMLVideoElement, onEnded?: () => void): Promise<CameraStart> {
  return browserCamera.start(facing, video, onEnded);
}

export function stopCamera(): void {
  browserCamera.stop();
}
