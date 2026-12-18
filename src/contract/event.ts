/**
 * `Event`: everything that can happen to the machine. Taps come from the DOM `click` handler
 * that calls `step`, device events from the camera, the detector, the lookup, the pose
 * runtime and the sensors, and the tick from one timer.
 *
 * An event carries what was observed, never a ruling: a lookup result arrives already
 * classified by `classifyFood`, and the machine alone calls `decide`.
 */
import type { Answer } from './decision';
import type { CameraErrorName, CompassAccuracy, FramingCount, FramingHint } from './device';
import type { CompanionOutcome, CompanionTab, PlinthDoor, QuestionId } from './ids';
import type { Lang } from './lang';
import type { SourceFocus } from './model';
import type { FoodObservation, QiblaObservation, RakaatCount, Witness } from './observation';
import type { SourceTopic } from './state';

export type Event =
  /** A roundel on S01. */
  | { readonly type: 'openCheck'; readonly check: PlinthDoor }
  /** Switching section inside the S27 daily companion hub. */
  | { readonly type: 'companionTab'; readonly tab: CompanionTab }
  /** Setting or clearing the ceramic door ruling stance inside S27. */
  | { readonly type: 'companionOutcome'; readonly outcome: CompanionOutcome | null }
  /** The one button of S18. Its handler is the gesture the browser prompts need (L24). */
  | { readonly type: 'consent' }
  | { readonly type: 'back' }
  /** Done, Walk away, Close and the close control: leave for S01. */
  | { readonly type: 'leave' }
  /**
   * A release inside the ring or the disc. It names its question so that a second answer to
   * the same question can be told from the first answer to the next one (L16).
   */
  | { readonly type: 'answer'; readonly questionId: QuestionId; readonly answer: Answer }
  /** The chip or the token, or the pill on S01. The topic follows from the phase. */
  | { readonly type: 'openSource'; readonly focus: SourceFocus }
  /** A row inside the source view: "Read the ruleset", or an entry in that list. */
  | { readonly type: 'showTopic'; readonly topic: SourceTopic }
  | { readonly type: 'closeSource' }
  | { readonly type: 'setLang'; readonly lang: Lang }
  | { readonly type: 'setSound'; readonly on: boolean }
  /** The ear control of a question. */
  | { readonly type: 'speak' }
  /** "Type the number", on S02 and S17. */
  | { readonly type: 'typeNumber' }
  /** "Look up" on S26, with the field's content as typed. */
  | { readonly type: 'submitDigits'; readonly digits: string }
  /** A stair stack on S09. */
  | { readonly type: 'chooseCount'; readonly intended: RakaatCount }
  /** The hollow ring of S09 and S17: straight to the prayer doubt, with no camera. */
  | { readonly type: 'alreadyPrayed' }
  /**
   * Any touch on S11, and a tab hidden during S11, which ends the session as a touch would.
   * `witness` is the latch as it stood, read by whoever sends the event.
   */
  | { readonly type: 'endSession'; readonly witness: Witness }
  | { readonly type: 'cameraStarted' }
  | { readonly type: 'cameraFailed'; readonly name: CameraErrorName }
  /** First valid read. The guards are consulted here, before any leaf moves (L13). */
  | { readonly type: 'barcodeRead'; readonly gtin14: string }
  /** Second matching read inside the gate. */
  | { readonly type: 'barcodeLocked'; readonly gtin14: string }
  | { readonly type: 'barcodeLost' }
  /** `name` is the record's product name. A failed lookup is the `lookup_failed` observation. */
  | {
      readonly type: 'lookupDone';
      readonly gtin14: string;
      readonly observation: FoodObservation;
      readonly name: string | null;
    }
  /** Share of the pose runtime and model downloaded, 0 to 1. */
  | { readonly type: 'poseProgress'; readonly fraction: number }
  | { readonly type: 'poseReady' }
  /** Failed, offline, or too slow: back to S09. */
  | { readonly type: 'poseFailed' }
  /** `ready` is all four conditions held for the full second. */
  | {
      readonly type: 'framing';
      readonly met: FramingCount;
      readonly hint: FramingHint | null;
      readonly ready: boolean;
    }
  /** Both permissions were given and the sensors are listening. No reading has to have arrived yet. */
  | { readonly type: 'sensorsStarted' }
  /** Orientation or location was refused. Qibla then asks its question. It never lands on S17. */
  | { readonly type: 'sensorsRefused' }
  /**
   * One output of `reduceQibla`. `deltaDeg` is `angularDifference(bearing, heading)`, null
   * while there is no heading. `trusted` is whether the accuracy gate passes now: false shows
   * the figure-of-eight hint. `accuracy` is what that gate could test on this phone, which
   * the doubt carries to the source view. `observation` is null until the gate settles
   * either way.
   */
  | {
      readonly type: 'qiblaReading';
      readonly deltaDeg: number | null;
      readonly trusted: boolean;
      readonly accuracy: CompassAccuracy;
      readonly observation: QiblaObservation | null;
    }
  /** `speechSynthesis` reported its voices. */
  | { readonly type: 'voices'; readonly voice: Readonly<Record<Lang, boolean>> }
  /** `visibilitychange`. A hidden tab stops the camera, the sensors and the lookup. During S11 it is sent as `endSession`. */
  | { readonly type: 'visibility'; readonly hidden: boolean }
  /**
   * The one timer: the privacy words leave after 4 s, a verdict dims after 8 s and the app
   * goes home after 30 s. The event carries no time and `AppState` holds none, so how long
   * the phase has lasted reaches `step` through `ctx`, next to the clock. A tick that crosses
   * no deadline changes nothing.
   */
  | { readonly type: 'idleTick' };

/** The same union under a name that does not shadow the DOM's `Event` in a module that needs both. */
export type AppEvent = Event;

export type EventType = Event['type'];
export type EventOf<T extends EventType> = Extract<Event, { readonly type: T }>;

/**
 * Where each event comes from. A `tap` is dispatched inside a DOM click handler, so the
 * effects it produces may open a browser prompt (L24). A `device` or `clock` event never is.
 */
export const EVENT_SOURCE: Readonly<Record<EventType, 'tap' | 'device' | 'clock'>> = {
  openCheck: 'tap',
  companionTab: 'tap',
  companionOutcome: 'tap',
  consent: 'tap',
  back: 'tap',
  leave: 'tap',
  answer: 'tap',
  openSource: 'tap',
  showTopic: 'tap',
  closeSource: 'tap',
  setLang: 'tap',
  setSound: 'tap',
  speak: 'tap',
  typeNumber: 'tap',
  submitDigits: 'tap',
  chooseCount: 'tap',
  alreadyPrayed: 'tap',
  endSession: 'tap',
  cameraStarted: 'device',
  cameraFailed: 'device',
  barcodeRead: 'device',
  barcodeLocked: 'device',
  barcodeLost: 'device',
  lookupDone: 'device',
  poseProgress: 'device',
  poseReady: 'device',
  poseFailed: 'device',
  framing: 'device',
  sensorsStarted: 'device',
  sensorsRefused: 'device',
  qiblaReading: 'device',
  voices: 'device',
  visibility: 'device',
  idleTick: 'clock',
};

/** The only events a verdict or sealed phase accepts: the session ended at the verdict (L14). */
export const SETTLED_EVENTS = ['openSource', 'leave', 'idleTick', 'setLang'] as const satisfies readonly EventType[];
