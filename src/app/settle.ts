/**
 * Where a doubt ends: the verdict, the sealed repeat and the handover notice, with every guard
 * write that goes with them (spec sections 8 and 9.3), and the source view over them.
 *
 * `decide` is called here and in no other place of the app. A sensing module hands over an
 * observation, the person adds answers, and this file asks the ruleset what they come to.
 */
import {
  WINDOW_KEY,
  hasKey,
  type AppEvent,
  type AppState,
  type Check,
  type Doubt,
  type Effect,
  type Phase,
  type PhaseOf,
  type SealRecord,
  type SourceHost,
  type Transition,
  type VerdictDecision,
  type VerdictForm,
} from '../contract';
import { quiet } from '../guard/pattern';
import { maximShown } from '../guard/prefs';
import { checkSeal } from '../guard/seal';
import { decide, maximLine } from '../ruleset/decide';
import { shownVerdict } from '../screens/verdict';
import { END_SESSION, HOME, exitEffects, go, stay, type StepCtx } from './ctx';
import { applyEffects, handoverDue } from './guardEffects';
import { DIM_MS, HOME_MS } from './timing';

/** The context as it will be once the guard writes in `effects` have landed. */
export const after = (ctx: StepCtx, effects: readonly Effect[]): StepCtx => ({ ...ctx, store: applyEffects(ctx.store, effects) });

/**
 * How a verdict is shown (section 8). Quiet when storage cannot be used, for 7 days after a
 * handover and past the scan cap, which the guard answers. Quiet too inside a qibla window:
 * a direction cannot be shown from memory, so the one settle the window allows gives its
 * result in the sealed form.
 */
function formOf(doubt: Doubt, ctx: StepCtx): VerdictForm {
  if (quiet(ctx.store, doubt.check, ctx.now)) return 'sealed';
  return doubt.check === 'qibla' && checkSeal(ctx.store, WINDOW_KEY.qibla, ctx.now) !== null ? 'sealed' : 'first';
}

/**
 * The transition into a verdict. `before` are guard writes the caller already owes for this
 * doubt (the scan, the fact for the cache). They come first, and the guards are asked as if
 * they had landed.
 */
export function conclude(state: AppState, doubt: Doubt, decision: VerdictDecision, ctx: StepCtx, before: readonly Effect[] = []): Transition {
  const judged = after(ctx, before);
  const { entry, preview } = shownVerdict(decision, ctx.ruleset);
  // A maxim's short form shows on the first verdict under it, once (section 8, "No pull-backs").
  const firstMaxim = !preview && maximLine(entry, state.lang, 'short') !== null && !maximShown(judged.store, entry.id);
  const effects: readonly Effect[] = [
    ...before,
    ...END_SESSION,
    ...exitEffects(state.phase).filter((effect) => !END_SESSION.includes(effect)),
    // A failed lookup has no key: it is never sealed, so the same pack is looked up again.
    ...(hasKey(doubt) ? [{ type: 'seal', doubt, decision, at: ctx.now } as const] : []),
    ...(doubt.check === 'food' && doubt.key !== null && entry.kind === 'stop' ? [{ type: 'recordStop', key: doubt.key, at: ctx.now } as const] : []),
    ...(firstMaxim ? [{ type: 'markMaxim', entryId: entry.id } as const] : []),
  ];
  return go(state, { at: 'verdict', doubt, decision, form: formOf(doubt, judged), firstMaxim, dimmed: false }, effects);
}

/**
 * Asks the ruleset what an observation and the answers so far come to: the next question, or
 * the verdict. A failed lookup always gets a verdict (row F2), so only a doubt with a key is
 * ever asked a question.
 */
export function resolve(state: AppState, doubt: Doubt, ctx: StepCtx, before: readonly Effect[] = []): Transition {
  const decision = decide(doubt.observation, doubt.answers, ctx.ruleset, { review: state.review });
  if (decision.type === 'verdict') return conclude(state, doubt, decision, ctx, before);
  if (!hasKey(doubt)) return stay(state);
  return go(state, { at: 'question', doubt, questionId: decision.questionId, resumed: false }, [...before, ...exitEffects(state.phase)]);
}

/**
 * A doubt that already has its answer is opened again: the sealed screen, or the handover
 * notice in its place when one is due. `counted` are the guard writes this opening owes.
 * No travel, no vibration, no sound (L13): the door only dissolves.
 */
export function showSealed(state: AppState, hit: { readonly at: number; readonly record: SealRecord }, ctx: StepCtx, counted: readonly Effect[] = []): Transition {
  const { check } = hit.record.doubt;
  const ended = [...counted, ...END_SESSION, ...exitEffects(state.phase).filter((effect) => !END_SESSION.includes(effect))];
  if (handoverDue(after(ctx, counted).store, check, ctx.now)) {
    return go(state, { at: 'handover', check }, [...ended, { type: 'markHandover', check, at: ctx.now }]);
  }
  return go(state, { at: 'sealed', ...hit.record, time: ctx.wallTime(hit.at) }, ended);
}

/** "Done": Home, or the handover notice first when the answer just given made one due. */
function done(state: AppState, check: Check, ctx: StepCtx): Transition {
  if (!handoverDue(ctx.store, check, ctx.now)) return go(state, HOME);
  return go(state, { at: 'handover', check }, [{ type: 'markHandover', check, at: ctx.now }]);
}

export function openSourceOver(state: AppState, under: SourceHost, event: Extract<AppEvent, { type: 'openSource' }>, ctx: StepCtx): Transition {
  const over = (topic: PhaseOf<'source'>['topic']): Transition => go(state, { at: 'source', topic, under });
  switch (under.at) {
    case 'home':
    case 'companion':
      return over({ kind: 'about' });
    case 'handover':
      return over({ kind: 'entry', id: 'notice.handover', focus: event.focus });
    case 'verdict':
    case 'sealed':
      // A window a filmed session started holds no verdict, and so nothing to cite.
      if (under.decision === null) return stay(state);
      // The entry the screen is showing, which is the cannot entry when the one decided on is withheld.
      return over({ kind: 'entry', id: shownVerdict(under.decision, ctx.ruleset).entry.id, focus: event.focus });
  }
}

/** A verdict or a sealed screen. It takes four events and nothing else (L14). */
export function settled(state: AppState, phase: PhaseOf<'verdict' | 'sealed'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'openSource':
      return openSourceOver(state, phase, event, ctx);
    case 'leave':
      return phase.at === 'verdict' ? done(state, phase.doubt.check, ctx) : go(state, HOME);
    case 'idleTick':
      // An unattended phone goes home without the notice: it would be spent on nobody.
      if (ctx.phaseMs >= HOME_MS) return go(state, HOME);
      if (phase.at === 'verdict' && !phase.dimmed && ctx.phaseMs >= DIM_MS) return go(state, { ...phase, dimmed: true });
      return stay(state);
    default:
      return stay(state);
  }
}

export function atHandover(state: AppState, phase: PhaseOf<'handover'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'openSource':
      return openSourceOver(state, phase, event, ctx);
    case 'leave':
    case 'back':
      return go(state, HOME);
    default:
      return stay(state);
  }
}

/** Back on the screen the view was opened from. A verdict that had dimmed is bright again: the person just touched it. */
const under = (phase: PhaseOf<'source'>): Phase => (phase.under.at === 'verdict' ? { ...phase.under, dimmed: false } : phase.under);

export function atSource(state: AppState, phase: PhaseOf<'source'>, event: AppEvent, ctx: StepCtx): Transition {
  switch (event.type) {
    case 'closeSource':
    case 'back':
      return go(state, under(phase));
    case 'showTopic':
      return go(state, { ...phase, topic: event.topic });
    case 'leave':
      // Leaving from the view is leaving the screen under it.
      return phase.under.at === 'verdict' ? done(state, phase.under.doubt.check, ctx) : go(state, HOME);
    default:
      return stay(state);
  }
}
