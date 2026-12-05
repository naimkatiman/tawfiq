/**
 * Frame V (S04 to S06, S13, S15, S20 to S22) and the sealed repeat (S07): one entry of the
 * ruleset, shown as it is written. Nothing here words a verdict. It picks which fixed lines
 * of the entry go where, and what the door does.
 */
import {
  ENTRY_CHECK,
  VERDICT_SCREEN,
  type Backdrop,
  type CheckEntry,
  type DockLine,
  type DoorSetting,
  type DoorStance,
  type Doubt,
  type Lang,
  type ModelOf,
  type PhaseOf,
  type Ruleset,
  type VerdictDecision,
} from '../contract';
import { appText } from '../i18n/strings';
import { cannotEntry, isBlocked, maximLine } from '../ruleset/decide';
import { HELD, ON_DIAL, arrive, setting, stanceOf, type Token } from './doors';
import { INK, chipOf, draftLine, shared, tokenOf, type Frame } from './frame';
import { findEntry, isDraftEntry, lineIn, needNotice, textIn } from './lines';
import { fillTime } from './time';

export interface Shown {
  readonly entry: CheckEntry;
  readonly decision: VerdictDecision;
  /** A withheld entry in front of a reviewer. Never true for an entry a user can reach. */
  readonly preview: boolean;
}

/**
 * The entry a screen may show for a decision. The block rule is `decide`'s to apply (L5), and
 * a screen holds it a second time: an entry the ruleset in hand does not hold, or a withheld
 * entry that does not come marked as a reviewer's preview, is replaced by the check's cannot
 * entry with the reason `pending`. A stale seal or a hand-built state cannot get past it.
 */
export function shownVerdict(decision: VerdictDecision, ruleset: Ruleset): Shown {
  const entry = findEntry(ruleset, decision.entryId);
  if (entry !== null) {
    const blocked = isBlocked(entry);
    if (!blocked || decision.preview) return { entry, decision, preview: blocked };
  }
  const check = ENTRY_CHECK[decision.entryId];
  const withheld = { type: 'verdict', preview: false, reason: 'pending' } as const;
  return {
    entry: cannotEntry(ruleset, check),
    decision: check === 'food' ? { ...withheld, entryId: ruleset.cannot.food } : { ...withheld, entryId: ruleset.cannot[check] },
    preview: false,
  };
}

/** The rest line: the entry's own, or the reason line where the entry has none (S06). */
function restOf({ entry, decision }: Pick<Shown, 'entry' | 'decision'>, { ruleset, lang }: Frame): string | null {
  if (entry.rest !== null) return textIn(entry.rest, lang, `${entry.id}.rest`);
  return decision.reason === undefined ? null : textIn(ruleset.reasons[decision.reason], lang, `the reason ${decision.reason}`);
}

/** Whether what this verdict shows is a draft: the entry, or the reason line standing in for its rest. */
function isDraftShown({ entry, decision }: Pick<Shown, 'entry' | 'decision'>, { ruleset, lang }: Frame): boolean {
  const reason = entry.rest === null && decision.reason !== undefined ? lineIn(ruleset.reasons[decision.reason], lang) : null;
  return isDraftEntry(entry, lang) || (reason !== null && reason.approvedBy === null);
}

function closingOf(entry: CheckEntry, lang: Lang): DockLine | null {
  const closing = lineIn(entry.closing, lang);
  return closing === null ? null : { kind: 'closing', text: closing.text };
}

function maximOf(entry: CheckEntry, lang: Lang): DockLine | null {
  // `maximLine` holds back a maxim that is the project's own pairing (L5) or is not a copy (L22).
  const maxim = maximLine(entry, lang, 'short');
  return maxim === null ? null : { kind: 'maxim', text: maxim.text };
}

const reviewerLine = (lang: Lang): DockLine => ({ kind: 'reviewer', text: appText('reviewer.line', lang) });

/** Where a door on its way to a verdict was standing: on the dial for a reading, held for an answer. */
function originOf(doubt: Doubt, token: Token): DoorSetting {
  if (doubt.check === 'qibla' && doubt.answers.length === 0) return setting(ON_DIAL, token);
  return setting(HELD, token, { backing: doubt.check === 'food' && doubt.via === 'scan' ? 'camera' : 'ink' });
}

/** Section 4.3: the scrim follows the pose, and the ask pose leaves it as the question had it. */
function stillBehind(stance: DoorStance): Backdrop {
  const scrim = stance.pose === 'stop' ? 'stop' : 'held';
  return { kind: 'camera', feed: 'still', scrim };
}

/**
 * Section 3.3: the green centre for a fired proceed with light through it, flat Ink for a stop. The stage draws all
 * three with the one neutral lift (cook rounds 35 and 37, `liftOf` in place.ts); the names stay for the contract.
 */
function stageBehind(stance: DoorStance): Backdrop {
  if (stance.pose === 'proceed' && stance.fired && stance.light) return { kind: 'ink', glow: 'proceed' };
  return stance.pose === 'stop' ? { kind: 'ink', glow: 'flat' } : INK;
}

export function verdictModel(phase: PhaseOf<'verdict'>, frame: Frame): ModelOf<'verdict'> {
  const { lang, ruleset } = frame;
  const found = shownVerdict(phase.decision, ruleset);
  const { entry } = found;
  const draft = isDraftShown(found, frame);
  const token = tokenOf(draft);
  // The quiet form of section 8: no travel, no camera still, the matte finish on the Ink stage.
  const quiet = phase.form === 'sealed';
  const overStill = !quiet && phase.doubt.check === 'food' && phase.doubt.via === 'scan';
  // Cook round 56: a proceed over a scanned still opens on the lit corridor on the Ink stage, not on the still again
  // (`DoorSetting.corridor`); its door keeps the camera backing, so it gains no floor. Every other verdict over a scan,
  // the estimate of an `app` entry among them, keeps the still behind it and no light through it, as before. The
  // corridor follows the stance, so it is never set on a door with no light beyond.
  const stance = stanceOf(entry, { still: false });
  const corridor = overStill && stance.pose === 'proceed' && stance.light;
  const onStill = overStill && !corridor;
  const to = setting(stance, token, { form: quiet ? 'sealed' : 'live', backing: overStill ? 'camera' : 'ink', corridor });
  const key = textIn(entry.key, lang, `${entry.id}.key`);
  const rest = restOf(found, frame);
  const dock = found.preview ? reviewerLine(lang) : ((phase.firstMaxim ? maximOf(entry, lang) : null) ?? closingOf(entry, lang));
  return {
    ...shared(lang, arrive(to, originOf(phase.doubt, token), quiet ? 'dissolve' : 'travel'), {
      backdrop: quiet ? INK : onStill ? stillBehind(stance) : stageBehind(stance),
      announce: rest === null ? key : `${key} ${rest}`,
    }),
    layout: 'verdict',
    screen: VERDICT_SCREEN[entry.id],
    entryId: entry.id,
    preview: found.preview,
    key,
    rest,
    draft: draftLine(draft, lang),
    dock,
    chip: chipOf(entry, lang, draft, entry.kind === 'ask' ? 'routes' : 'top'),
    done: appText('action.done', lang),
    dimmed: phase.dimmed,
  };
}

/** Where the door of a sealed repeat was just before: looking, when the pack was scanned again. */
function sealedOrigin(doubt: Doubt, token: Token): DoorSetting {
  if (doubt.check !== 'food') return setting({ pose: 'rest' }, token);
  return doubt.via === 'scan' ? setting({ pose: 'looking', read: 'none' }, token, { backing: 'camera' }) : setting(HELD, token);
}

export function sealedModel(phase: PhaseOf<'sealed'>, frame: Frame): ModelOf<'sealed'> {
  const { lang, ruleset } = frame;
  const notice = needNotice(ruleset, 'notice.sealed');
  const found = phase.decision === null ? null : shownVerdict(phase.decision, ruleset);
  const entry = found?.entry ?? null;
  const draftEntry = found !== null && isDraftShown(found, frame);
  const draft = draftEntry || isDraftEntry(notice, lang);
  const token = tokenOf(draft);
  // A food key holds the fact and the ruleset version, so it may say nothing has changed. A time window may not.
  const line = phase.doubt.check === 'food' ? notice.rest : notice.closing;
  if (line === null) throw new Error('notice.sealed holds no time line for this kind of key');
  const title = textIn(notice.key, lang, 'notice.sealed.key');
  // The door keeps its earlier pose and the light the first answer had, with no travel (L13). Whether it is lit is
  // `stanceOf`'s alone, the one copy of that rule for a first answer and its repeat.
  const stance: DoorStance = entry === null ? { pose: 'rest' } : stanceOf(entry, { still: false });
  const dock = found === null ? null : found.preview ? reviewerLine(lang) : (maximOf(found.entry, lang) ?? closingOf(found.entry, lang));
  return {
    ...shared(lang, arrive(setting(stance, token, { form: 'sealed' }), sealedOrigin(phase.doubt, token), 'dissolve'), { announce: title }),
    layout: 'sealed',
    screen: 'S07',
    title,
    time: fillTime(textIn(line, lang, 'the sealed time line'), phase.time, lang),
    draft: draftLine(draft, lang),
    dock,
    chip: entry === null ? null : chipOf(entry, lang, draftEntry, entry.kind === 'ask' ? 'routes' : 'top'),
    leave: appText('action.leave', lang),
  };
}
