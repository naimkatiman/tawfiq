/**
 * `AppState`: what `step(state, event, ctx)` in `src/app/machine.ts` moves between, what
 * `describeScreen` reads and what `stateForSlug` in `src/shot/fixtures.ts` builds.
 *
 * It holds what a screen needs and nothing a guard owns: seals, counters and the facts cache
 * stay in the guard store, which reaches the machine through `ctx`. So a state can be written
 * down by hand for a shot, with no storage behind it.
 */
import type { VerdictDecision } from './decision';
import type { CameraFault, FramingCount, FramingHint } from './device';
import type { CameraOpening, DigitsVia, Doubt, Opening, SealableDoubt, WallTime } from './doubt';
import type { Check, CompanionOutcome, CompanionTab, QuestionId, RulesetEntryId } from './ids';
import type { Lang } from './lang';
import type { SourceFocus } from './model';
import { assertNever } from './never';
import { UNFILMED_PRAYER, type PrayerObservation, type RakaatCount } from './observation';
import { QUESTION_SCREEN, VERDICT_SCREEN, type ScreenId } from './screen';
import type { SealRecord } from './stored';

/**
 * How a verdict is shown. `sealed` is the quiet form of section 8: no travel, no firing, no
 * vibration. It is used inside a qibla window, for 7 days after a handover, past the quiet
 * cap, and whenever storage is unavailable.
 */
export type VerdictForm = 'first' | 'sealed';

/** What the source view is showing. */
export type SourceTopic =
  | { readonly kind: 'entry'; readonly id: RulesetEntryId; readonly focus: SourceFocus }
  /** Opened from the home pill. */
  | { readonly kind: 'about' }
  /** "Read the ruleset": every entry and notice, each opening as a still preview. */
  | { readonly kind: 'ruleset' };

export type Phase =
  /** S01. */
  | { readonly at: 'home' }
  /** S18: the one sentence before the first use of a camera or a sensor. Nothing is requested yet. */
  | { readonly at: 'consent'; readonly opening: Opening }
  /** S25: a browser prompt is pending, or was ignored. */
  | { readonly at: 'waiting'; readonly opening: Opening }
  /** S17. */
  | { readonly at: 'denied'; readonly opening: CameraOpening; readonly fault: CameraFault }
  /** S02. `fresh` is true while the privacy words still show. */
  | { readonly at: 'foodLook'; readonly read: 'none' | 'first'; readonly fresh: boolean }
  /** S26. The digits live in the field, not here: only a failed check digit is state. */
  | { readonly at: 'foodType'; readonly invalid: boolean }
  /** S24, at most 1500 ms. */
  | { readonly at: 'foodLookup'; readonly gtin14: string; readonly via: DigitsVia }
  /** S09, filmed build. `intended` is the stack that was tapped, shown as hollow steps. */
  | { readonly at: 'prayerStart'; readonly intended: RakaatCount | null }
  /** S23. `progress` is the share of the pose runtime and model that has arrived, 0 to 1. */
  | { readonly at: 'prayerLoading'; readonly intended: RakaatCount; readonly progress: number }
  /** S10. */
  | {
      readonly at: 'prayerFraming';
      readonly intended: RakaatCount;
      readonly met: FramingCount;
      readonly hint: FramingHint | null;
      readonly fresh: boolean;
    }
  /** S11. `fresh` is true while "Tap when done" still shows. */
  | { readonly at: 'prayerWatch'; readonly intended: RakaatCount; readonly fresh: boolean }
  /**
   * S14. `deltaDeg` is the last reading, null before the first. `trusted` false shows the
   * figure-of-eight hint. `windowed` is true inside a qibla window, where one settle is
   * allowed and its result is shown in the sealed form.
   */
  | {
      readonly at: 'qiblaFind';
      readonly deltaDeg: number | null;
      readonly trusted: boolean;
      readonly windowed: boolean;
      readonly fresh: boolean;
    }
  /**
   * S03, S12, S19. The answers so far are in the doubt. A failed lookup is never asked a
   * question (row F2), so the doubt is one that has a key. `resumed` marks a question that was
   * left open and is met again on a rescan: it returns with no leaf motion (L13).
   */
  | { readonly at: 'question'; readonly doubt: SealableDoubt; readonly questionId: QuestionId; readonly resumed: boolean }
  /** S04 to S06, S13, S15, S20 to S22. */
  | {
      readonly at: 'verdict';
      readonly doubt: Doubt;
      readonly decision: VerdictDecision;
      readonly form: VerdictForm;
      /** The first verdict under this entry's maxim, so the dock line shows its short form. */
      readonly firstMaxim: boolean;
      /** Set by an idle tick after 8 s. */
      readonly dimmed: boolean;
    }
  /**
   * S07: the pair a seal holds, shown again. `decision` is null only for a prayer window that
   * a filmed session started, which gave no verdict. `time` is when the doubt was first answered.
   */
  | ({ readonly at: 'sealed'; readonly time: WallTime } & SealRecord)
  /** S16. */
  | { readonly at: 'handover'; readonly check: Check }
  /** S08, over the screen it was opened from. Closing it returns there. */
  | { readonly at: 'source'; readonly topic: SourceTopic; readonly under: SourceHost }
  /** S27: Daily Muslim companion slab opened from the fourth plinth roundel. */
  | { readonly at: 'companion'; readonly tab: CompanionTab; readonly outcome: CompanionOutcome | null };

export type PhaseOf<A extends Phase['at']> = Extract<Phase, { readonly at: A }>;

/** The phases a source view can be opened from. */
export type SourceHost = PhaseOf<'home' | 'verdict' | 'sealed' | 'handover' | 'companion'>;

export interface AppState {
  readonly lang: Lang;
  /** Reviewer mode (D3). Only the review build and dev can set it (L19). */
  readonly review: boolean;
  /** The sound toggle of the source view footer. Off by default. */
  readonly sound: boolean;
  /** Whether the phone has a local voice for each language. It gates the speak control. */
  readonly voice: Readonly<Record<Lang, boolean>>;
  /**
   * What the app observed of the last prayer, which a later prayer doubt carries as its
   * observation. In the default build it never changes.
   */
  readonly lastPrayer: PrayerObservation;
  readonly phase: Phase;
}

export function initialState(lang: Lang): AppState {
  return {
    lang,
    review: false,
    sound: false,
    voice: { en: false, ms: false },
    lastPrayer: UNFILMED_PRAYER,
    phase: { at: 'home' },
  };
}

/** The screen state a phase shows. Total, so a budget, a slug and a shot exist for every phase. */
export function screenOf(phase: Phase): ScreenId {
  switch (phase.at) {
    case 'home':
      return 'S01';
    case 'foodLook':
      return 'S02';
    case 'question':
      return QUESTION_SCREEN[phase.questionId];
    case 'verdict':
      return VERDICT_SCREEN[phase.decision.entryId];
    case 'sealed':
      return 'S07';
    case 'source':
      return 'S08';
    case 'prayerStart':
      return 'S09';
    case 'prayerFraming':
      return 'S10';
    case 'prayerWatch':
      return 'S11';
    case 'qiblaFind':
      return 'S14';
    case 'handover':
      return 'S16';
    case 'denied':
      return 'S17';
    case 'consent':
      return 'S18';
    case 'prayerLoading':
      return 'S23';
    case 'foodLookup':
      return 'S24';
    case 'waiting':
      return 'S25';
    case 'foodType':
      return 'S26';
    case 'companion':
      return 'S27';
    default:
      return assertNever(phase);
  }
}
