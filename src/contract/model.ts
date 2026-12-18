/**
 * `ScreenModel`: everything one screen shows, as data. `describeScreen(appState, lang,
 * ruleset)` in `src/screens/model.ts` builds it, the DOM and the door render it, and the
 * laws that are about what a user can read (L8, L11, L12, L15, L17, L21) are tests over it.
 *
 * Every string a user can read is a field here. Positions are not: those are `stage.ts`.
 * `textsOf` in `texts.ts` lists the strings of a model with the role of each.
 */
import type { DoorState } from './door';
import type { CompanionOutcome, CompanionTab, EntryId, PlinthDoor, QuestionId, RulesetEntryId } from './ids';
import type { Lang } from './lang';
import type { ScreenIn } from './screen';
import type { ScrimName } from './stage';

/** Top left on S01. It is part of the frame, so it is no model field and is never counted. */
export const WORDMARK = 'tawfiq';

/** The placeholder a ruleset string may hold once, where record data goes. */
export const ITEM_SLOT = '{item}';

/**
 * The placeholder the two time lines of `notice.sealed` hold once, where the clock time goes:
 * "{time}. Nothing has changed." and "Answered at {time}." (S07). They are ruleset strings
 * like any other, so the ruleset file writes them with this slot and `describeScreen` fills
 * it with the time in the words of the interface language ("4:41 pm", "4:41 petang").
 *
 * An entry has no field named for either line, so the two leaves share this convention:
 * `notice.sealed.rest` is the line for a food key and `notice.sealed.closing` the line for a
 * time-window key.
 */
export const TIME_SLOT = '{time}';

/**
 * A fixed string with at most one slot for record data. The two stay apart so the fixed part
 * can be compared with the ruleset and counted, and the record part can be set on one line
 * with an ellipsis and left out of the count.
 */
export interface Filled {
  readonly text: string;
  readonly item: string | null;
}

/**
 * What sits top left. The close control is a glyph with no words, so it carries the name a
 * screen reader says for it.
 */
export type TopLead = { readonly kind: 'wordmark' } | { readonly kind: 'close'; readonly label: string };

export interface TopBar {
  /** The wordmark on S01, the close control everywhere else. */
  readonly lead: TopLead;
  /** Solid dot while a camera or a sensor is live, hollow ring when off. No words. */
  readonly privacy: 'live' | 'off';
  /** Names the language it switches to. */
  readonly toggle: { readonly to: Lang; readonly label: string };
}

/** What is behind the door. */
export type Backdrop =
  /** The Ink stage: its radial falloff, the green centre of a fired proceed, or flat for stop. */
  | { readonly kind: 'ink'; readonly glow: 'falloff' | 'proceed' | 'flat' }
  /** The camera, live or as the still it stopped on, under a scrim row of `stage.ts`. */
  | { readonly kind: 'camera'; readonly feed: 'live' | 'still'; readonly scrim: ScrimName }
  /** S11: solid black while a prayer is filmed. */
  | { readonly kind: 'black' };

/** Where the source view opens: at its top, or at the route rows (S06). */
export type SourceFocus = 'top' | 'routes';

/** The citation chip. Its text is `evidence[0].short + ' · ' + status` (L12). */
export interface Chip {
  readonly text: string;
  readonly opens: SourceFocus;
}

/**
 * The dock line of a verdict or sealed screen. A maxim's short form shows the first time
 * that maxim is met, otherwise the entry's closing. A preview shows the reviewer line, which
 * is the only kind that is not a ruleset string.
 */
export const DOCK_LINE_KINDS = ['maxim', 'closing', 'reviewer'] as const;
export interface DockLine {
  readonly kind: (typeof DOCK_LINE_KINDS)[number];
  readonly text: string;
}

/** One evidence item of an entry, as a row that opens the primary page (S08). */
export interface EvidenceRow {
  /** The short name, as on the chip. */
  readonly short: string;
  /**
   * The entry's full label for the source, where the row shows it: it says what kind of text
   * the source is ("a modern abridged commentary" is named as such on its row, E6). Null on a
   * row that shows the short name alone.
   */
  readonly label: string | null;
  readonly grade: string | null;
  readonly scope: string | null;
  /** Shown when the source belongs to a school other than the entry's own (E10). */
  readonly sourceSchool: string | null;
  /** The display word for RAW, SUMMARY or FILE: "Read in full" and its siblings. */
  readonly how: string;
  readonly url: string;
}

/** A way to reach a person or a page. `url` null is a plain sentence, not a link. */
export interface RouteRow {
  readonly label: string;
  readonly url: string | null;
}

export interface RulesetRow {
  readonly id: RulesetEntryId;
  readonly label: string;
}

export interface GoverningText {
  readonly text: string;
  /** Arabic is set in the Naskh face, right to left. */
  readonly script: 'ar' | 'ms' | 'en';
}

export const GATE_ACTS = ['consent', 'typeNumber', 'alreadyPrayed'] as const;
export interface GateAction {
  readonly act: (typeof GATE_ACTS)[number];
  readonly label: string;
}

interface ModelBase {
  readonly lang: Lang;
  /** Null only on S11, which shows nothing but its own note. */
  readonly top: TopBar | null;
  readonly backdrop: Backdrop;
  readonly door: DoorState;
  /** The visually hidden live line that mirrors a verdict for a screen reader. */
  readonly announce: string | null;
}

export interface HomeModel extends ModelBase {
  readonly layout: 'home';
  readonly screen: ScreenIn<'home'>;
  readonly labels: Readonly<Record<PlinthDoor, string>>;
  /** The pill that opens the source view in its about form. */
  readonly sources: string;
}

/** S02, S10, S14, S23, S24. */
export interface SenseModel extends ModelBase {
  readonly layout: 'sense';
  readonly screen: ScreenIn<'sense'>;
  readonly instruction: string;
  readonly hint: string | null;
  /** The privacy words, present only for the first seconds of the screen. */
  readonly note: string | null;
  /** "Type the number" on S02. */
  readonly link: string | null;
}

/** Frame Q. No fact sentence sits above the question: a record's claim there creates the doubt. */
export interface QuestionModel extends ModelBase {
  readonly layout: 'question';
  readonly screen: ScreenIn<'question'>;
  readonly questionId: QuestionId;
  /** The product name. Record data. */
  readonly subject: string | null;
  readonly question: Filled;
  readonly hollow: string;
  readonly solid: string;
  readonly draft: string | null;
  /**
   * The ear control, as the name a screen reader says for it: the glyph has no words. Null
   * hides the control, which is the case whenever the phone has no local voice for this
   * language.
   */
  readonly speak: string | null;
}

/** Frame V. */
export interface VerdictModel extends ModelBase {
  readonly layout: 'verdict';
  readonly screen: ScreenIn<'verdict'>;
  readonly entryId: EntryId;
  /** A blocked entry shown to a reviewer. Its dock line is then the reviewer line. */
  readonly preview: boolean;
  readonly key: string;
  /** The entry's rest line, or the reason line when the entry has none (S06). */
  readonly rest: string | null;
  readonly draft: string | null;
  readonly dock: DockLine | null;
  readonly chip: Chip;
  readonly done: string;
  /** After 8 s the rest and dock lines go to 80%. The key, the chip and the draft line never dim. */
  readonly dimmed: boolean;
}

export interface SealedModel extends ModelBase {
  readonly layout: 'sealed';
  readonly screen: ScreenIn<'sealed'>;
  readonly title: string;
  /**
   * "4:41 pm. Nothing has changed." for a food key, "Answered at 4:41 pm." for a time window:
   * a time line of `notice.sealed` with its `TIME_SLOT` filled.
   */
  readonly time: string;
  readonly draft: string | null;
  readonly dock: DockLine | null;
  /** Null when the window was started by a filmed session, which gave no verdict to cite. */
  readonly chip: Chip | null;
  readonly leave: string;
}

/** S08. Rows on a slab, no paragraphs. An empty list or a null is a row that is not shown. */
export interface SourceModel extends ModelBase {
  readonly layout: 'source';
  readonly screen: ScreenIn<'source'>;
  readonly topic: 'entry' | 'about' | 'ruleset';
  readonly focus: SourceFocus;
  /** The fixed draft and authorship sentences. */
  readonly status: readonly string[];
  readonly governing: GoverningText | null;
  readonly translation: string | null;
  /** At most three. */
  readonly evidence: readonly EvidenceRow[];
  /** What the app saw. A sentence may name the item the record lists. */
  readonly seen: readonly Filled[];
  /** What the entry does not cover, from its `doNotAnswerWhen`. */
  readonly limits: readonly string[];
  readonly school: string | null;
  readonly routes: readonly RouteRow[];
  /** The scoped sentence of the about form. */
  readonly about: string | null;
  /** "Read the ruleset" and, on the ruleset topic, the entries and notices it lists. */
  readonly ruleset: { readonly label: string; readonly entries: readonly RulesetRow[] } | null;
  /** The sound toggle in the footer: its state, and the name a screen reader says for it. */
  readonly sound: { readonly on: boolean; readonly label: string };
}

/** S09, filmed build. The chosen count is `door.steps`, the only count a model carries (L15). */
export interface StartModel extends ModelBase {
  readonly layout: 'start';
  readonly screen: ScreenIn<'start'>;
  readonly film: string;
  readonly prayed: string;
}

export interface WatchModel extends ModelBase {
  readonly layout: 'watch';
  readonly screen: ScreenIn<'watch'>;
  /** "Tap when done", for the first seconds only. */
  readonly note: string | null;
}

export interface HandoverModel extends ModelBase {
  readonly layout: 'handover';
  readonly screen: ScreenIn<'handover'>;
  readonly title: string;
  readonly body: string;
  readonly draft: string | null;
  /** One link row, then one plain sentence. */
  readonly routes: readonly RouteRow[];
  readonly chip: Chip;
  readonly close: string;
}

/** S17, S18, S25. */
export interface GateModel extends ModelBase {
  readonly layout: 'gate';
  readonly screen: ScreenIn<'gate'>;
  readonly title: string;
  readonly detail: string | null;
  readonly action: GateAction | null;
  readonly back: string | null;
}

export interface TypeModel extends ModelBase {
  readonly layout: 'type';
  readonly screen: ScreenIn<'type'>;
  readonly label: string;
  /** Shown after a failed check digit. The field keeps what was typed. */
  readonly error: string | null;
  readonly submit: string;
  readonly back: string;
}

export interface CompanionModel extends ModelBase {
  readonly layout: 'companion';
  readonly screen: ScreenIn<'companion'>;
  readonly tab: CompanionTab;
  readonly outcome: CompanionOutcome | null;
  readonly title: string;
  readonly draft: string | null;
  readonly close: string;
}

export type ScreenModel =
  | HomeModel
  | SenseModel
  | QuestionModel
  | VerdictModel
  | SealedModel
  | SourceModel
  | StartModel
  | WatchModel
  | HandoverModel
  | GateModel
  | TypeModel
  | CompanionModel;

export type ModelOf<L extends ScreenModel['layout']> = Extract<ScreenModel, { readonly layout: L }>;
