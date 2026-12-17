/**
 * `Effect`: what `step` asks the outside world to do. `step` stays pure. `runEffect` in
 * `src/app/effects.ts` is the only place an effect is carried out.
 *
 * Guard writes are effects too. The guard store reaches `step` through `ctx` and is never
 * changed there: each write below names one pure function of `src/guard` and carries its
 * arguments, clock included, so `runEffect` applies it to the live store and a test can apply
 * the same list to a store of its own.
 *
 *   seal          seal(store, keyOfDoubt(doubt), decision, now), and the digits index for a food doubt
 *   recordRepeat  recordRepeat(store, check, now)
 *   recordScan    recordScan(store, key, now)
 *   recordStop    recordStop(store, key, now)
 *   recordOpening recordOpening(store, check, now)
 *   holdQuestion  tawfiq.pending.v1 and the digits index
 *   cacheFact     tawfiq.food.v1
 *   markMaxim     tawfiq.maxims.v1
 *   markHandover  tawfiq.handover.v1
 *   saveConsent, saveLang, saveSound   the three preference keys
 */
import type { CameraFacing, HapticCue, SoundCue } from './device';
import type { DoorMotion, DoorPoseName, FireHue } from './door';
import type { FoodKey } from './doubt';
import type { Check, EntryId } from './ids';
import type { Lang } from './lang';
import type { AppState } from './state';
import type { CachedFact, PendingQuestion, SealRecord } from './stored';

/** Longest motion a sealed repeat may play: the one cross-dissolve (L13). */
export const QUIET_MOTION_MS = 150;

/**
 * The stances the door delivers an answer in. The travel to each has a beat: the step on which the bolts lock, the
 * token lands or the leaves stand open (`BEATS` in src/door/beat.ts). The cues and the words of a verdict wait for it.
 */
export type DoorBeat = Extract<DoorPoseName, 'proceed' | 'stop' | 'ask' | 'estimate'>;

export type Effect =
  /** Rear starts the barcode detector with it, front the pose detector. */
  | { readonly type: 'startCamera'; readonly facing: CameraFacing }
  | { readonly type: 'stopCamera' }
  /** Orientation permission first, then location, both from the one tap. */
  | { readonly type: 'startSensors' }
  | { readonly type: 'stopSensors' }
  /** Snapshot, facts cache, then the Worker. Answers with a `lookupDone` event. */
  | { readonly type: 'lookup'; readonly gtin14: string }
  | { readonly type: 'abortLookup' }
  /** Download the pose runtime and model. Answers with `poseProgress`, then `poseReady` or `poseFailed`. */
  | { readonly type: 'loadPose' }
  | { readonly type: 'holdWake' }
  | { readonly type: 'releaseWake' }
  /**
   * `beat` names the move of the door this cue belongs to. `step` still emits the cue in the transition that earned
   * it and `runEffect` still takes it in that call (L24); with a beat it is held there until the door reaches that
   * step of its motion, and put down if the door is sent elsewhere first. Without one it is given at once.
   */
  | { readonly type: 'vibrate'; readonly cue: HapticCue; readonly beat?: DoorBeat }
  | { readonly type: 'sound'; readonly cue: SoundCue; readonly beat?: DoorBeat }
  /** The question and both labels, through a local voice only. */
  | { readonly type: 'speak'; readonly lang: Lang; readonly texts: readonly string[] }
  /** Focus the numeric field of S26 inside the tap that opened it. */
  | { readonly type: 'focusInput' }
  /** The door starts a move of the motion table. `ms` is how long the move takes to settle. */
  | { readonly type: 'animate'; readonly motion: DoorMotion; readonly ms: number }
  /** The fire front starts. Sent only for a stance that `hueOf` gives this hue (L21). */
  | { readonly type: 'fire'; readonly hue: FireHue }
  /**
   * Seals a doubt with the verdict it got. `decision` is null only when a filmed session,
   * which gives no verdict, starts the prayer window.
   */
  | ({ readonly type: 'seal'; readonly at: number } & SealRecord)
  | { readonly type: 'recordRepeat'; readonly check: Check; readonly at: number }
  | { readonly type: 'recordScan'; readonly key: FoodKey; readonly at: number }
  | { readonly type: 'recordStop'; readonly key: FoodKey; readonly at: number }
  | { readonly type: 'recordOpening'; readonly check: Check; readonly at: number }
  /** S03 was closed unanswered. A rescan returns to this question with no leaf motion. */
  | ({ readonly type: 'holdQuestion'; readonly at: number } & PendingQuestion)
  | ({ readonly type: 'cacheFact'; readonly at: number } & CachedFact)
  /** The maxim of this entry has now been shown once. */
  | { readonly type: 'markMaxim'; readonly entryId: EntryId }
  | { readonly type: 'markHandover'; readonly check: Check; readonly at: number }
  | { readonly type: 'saveConsent'; readonly check: Check }
  | { readonly type: 'saveLang'; readonly lang: Lang }
  | { readonly type: 'saveSound'; readonly on: boolean };

/** The same union under a name that cannot be mistaken for a React effect. */
export type AppEffect = Effect;

export type EffectType = Effect['type'];
export type EffectOf<T extends EffectType> = Extract<Effect, { readonly type: T }>;

/**
 * How `runEffect` must treat each effect.
 *
 * `gesture`: run synchronously inside the DOM event handler that produced it, before any
 * `await` and before React renders again. A permission prompt, a speech request and a focus
 * call are refused outside a user gesture, and no laptop gate can see that (L24). A vibration
 * needs only that the page was tapped once (src/feedback/haptics.ts), so `runEffect`, which is
 * handed a `vibrate` in the tap like the other four, may hold one that carries a `beat` until
 * the door reaches it.
 * `device`: other work on the phone. `door`: read by the canvas. `store`: a guard write.
 */
export const EFFECT_CLASS = {
  startCamera: 'gesture',
  startSensors: 'gesture',
  speak: 'gesture',
  focusInput: 'gesture',
  vibrate: 'gesture',
  stopCamera: 'device',
  stopSensors: 'device',
  lookup: 'device',
  abortLookup: 'device',
  loadPose: 'device',
  holdWake: 'device',
  releaseWake: 'device',
  sound: 'device',
  animate: 'door',
  fire: 'door',
  seal: 'store',
  recordRepeat: 'store',
  recordScan: 'store',
  recordStop: 'store',
  recordOpening: 'store',
  holdQuestion: 'store',
  cacheFact: 'store',
  markMaxim: 'store',
  markHandover: 'store',
  saveConsent: 'store',
  saveLang: 'store',
  saveSound: 'store',
} as const satisfies Readonly<Record<EffectType, 'gesture' | 'device' | 'door' | 'store'>>;

type EffectTypeIn<C extends (typeof EFFECT_CLASS)[EffectType]> = {
  [T in EffectType]: (typeof EFFECT_CLASS)[T] extends C ? T : never;
}[EffectType];

export type GestureEffect = EffectOf<EffectTypeIn<'gesture'>>;
export type StoreEffect = EffectOf<EffectTypeIn<'store'>>;

export function isGestureEffect(effect: Effect): effect is GestureEffect {
  return EFFECT_CLASS[effect.type] === 'gesture';
}

export function isStoreEffect(effect: Effect): effect is StoreEffect {
  return EFFECT_CLASS[effect.type] === 'store';
}

/** What `step(state, event, ctx)` returns. */
export interface Transition {
  readonly state: AppState;
  readonly effects: readonly Effect[];
}
