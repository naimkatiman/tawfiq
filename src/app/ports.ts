/**
 * What the effect runner is plugged into: the phone (`Devices`), the page (`EffectHost`) and
 * the filmed build's own chunk. `devices.ts` binds the phone to the real modules, `session.ts`
 * binds the page, and a test binds both to stand-ins.
 */
import type {
  AppEvent,
  CameraFacing,
  Effect,
  HapticCue,
  Lang,
  RakaatCount,
  SoundCue,
  Witness,
} from '../contract';
import type { CameraStart } from '../camera/stream';
import type { LookupResult } from '../food/classify';
import type { DetectorPath, FoodDetector } from '../food/detector';
import type { FactReader } from '../food/lookup';
import type { QiblaInput } from '../qibla/gate';
import type { SensorsOutcome } from '../qibla/sensors';
import type { BeatWatch } from './beatWatch';

/** What perf mode and the live network check read off a running app. Review builds only. */
export interface Probe {
  detector?(path: DetectorPath): void;
  /** The digits of a lock. */
  decoded?(gtin14: string): void;
  decodeMs?(ms: number): void;
  inferMs?(ms: number): void;
}

/** A filmed prayer being watched: the pose loop, the framing check and the witness latch. */
export interface PrayerSession {
  stop(): void;
  witness(): Witness;
}

export interface PrayerSessionOptions {
  readonly video: HTMLVideoElement;
  readonly intended: RakaatCount;
  readonly dispatch: (event: AppEvent) => void;
  /** True while a leaf is moving: pose inference pauses then (S10). */
  readonly busy: () => boolean;
  readonly probe: Probe | undefined;
}

/** The filmed build's own chunk (`filmed.ts`), reached through a dynamic import. */
export interface FilmedModule {
  loadPose(onProgress: (fraction: number) => void): Promise<void>;
  /** Frees a model that was loaded and is not wanted after all. */
  closePose(): void;
  startSession(options: PrayerSessionOptions): PrayerSession;
}

/** Every function of the phone the app calls. `browserDevices` binds them to the real modules. */
export interface Devices {
  startCamera(facing: CameraFacing, video: HTMLVideoElement, onEnded: () => void): Promise<CameraStart>;
  stopCamera(): void;
  createDetector(): Promise<FoodDetector>;
  lookup(gtin14: string, signal: AbortSignal, cached: FactReader): Promise<LookupResult>;
  startSensors(onReading: (input: QiblaInput) => void): Promise<SensorsOutcome>;
  stopSensors(): void;
  holdWake(): Promise<boolean>;
  releaseWake(): void;
  vibrate(cue: HapticCue): boolean;
  cue(kind: SoundCue): boolean;
  setSoundEnabled(on: boolean): void;
  speak(texts: readonly string[], lang: Lang): boolean;
  /** Null in a build made without `VITE_FILMED=1`: the pose code is then not in it at all. */
  readonly filmed: (() => Promise<FilmedModule>) | null;
}

/** What the runner needs from the page it runs in. */
export interface EffectHost {
  dispatch(event: AppEvent): void;
  /** The `<video>` the feed plays in, or null before it is mounted. */
  video(): HTMLVideoElement | null;
  /** Keeps the frame the camera is on as the still behind the door. Called before the stream is let go. */
  holdStill(): void;
  dropStill(): void;
  /** The facts cache of the guard store. */
  readonly cachedFact: FactReader;
  /** Focuses the numeric field of S26. */
  focusDigits(): void;
  /** The count of the filmed prayer in hand, or null. */
  intended(): RakaatCount | null;
  doorMoving(): boolean;
  /** A clock that only moves forward, in milliseconds. */
  monotonic(): number;
  readonly probe?: Probe;
}

export interface EffectRunner {
  runEffect(effect: Effect): void;
  /** The watch the cues of a verdict are held on until the door delivers its answer. The page tells it of the door, and the words wait on it. */
  readonly beats: BeatWatch;
  /** The witness latch as it stands, for the event that ends a filmed prayer. */
  readWitness(): Witness;
  /** Lets go of the camera, the sensors, the lookup and the wake lock. The runner can be used again. */
  dispose(): void;
}
