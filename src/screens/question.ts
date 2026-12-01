/**
 * Frame Q (S03, S12, S19): one question of the ruleset and its two answers, as written.
 *
 * No fact sentence sits above the question, because a record's claim there creates the doubt
 * (spec section 5). The product name is the only thing above it, and the item a record lists
 * is kept apart from the fixed words so it can be set on one line and left out of the count.
 */
import { ITEM_SLOT, QUESTION_SCREEN, type Backdrop, type DoorSetting, type ModelOf, type PhaseOf, type SealableDoubt } from '../contract';
import { appText } from '../i18n/strings';
import { AT_REST, HELD, ON_DIAL, arrive, setting, type Token } from './doors';
import { INK, draftLine, shared, tokenOf, type Frame } from './frame';
import { isDraftQuestion, needQuestion, textIn } from './lines';

/** The item a record lists, for a question that has a slot for it. */
function itemOf(doubt: SealableDoubt): string | null {
  if (doubt.check !== 'food') return null;
  const { observation } = doubt;
  return observation.kind === 'prohibited_listed' || observation.kind === 'unstated_source' ? observation.item : null;
}

const scanned = (doubt: SealableDoubt): boolean => doubt.check === 'food' && doubt.via === 'scan';

/**
 * Where the door stood before the question. A food question follows the lookup, which already
 * held the door, unless it is met again on a rescan: then the leaves were still open and
 * nothing may travel (L13). The first prayer question follows the roundel tap, the qibla
 * question the dial.
 */
function originOf(phase: PhaseOf<'question'>, token: Token): DoorSetting {
  const { doubt } = phase;
  if (doubt.check === 'food') {
    const backing = scanned(doubt) ? 'camera' : 'ink';
    return phase.resumed && scanned(doubt) ? setting({ pose: 'looking', read: 'none' }, token, { backing }) : setting(HELD, token, { backing });
  }
  if (doubt.answers.length > 0) return setting(HELD, token);
  return doubt.check === 'qibla' ? setting(ON_DIAL, token) : { ...AT_REST, token };
}

export function questionModel(phase: PhaseOf<'question'>, frame: Frame): ModelOf<'question'> {
  const { state, lang, ruleset } = frame;
  const question = needQuestion(ruleset, phase.questionId);
  const draft = isDraftQuestion(question, ruleset, lang);
  const token = tokenOf(draft);
  const overStill = scanned(phase.doubt);
  const backdrop: Backdrop = overStill ? { kind: 'camera', feed: 'still', scrim: 'held' } : INK;
  const text = textIn(question.text, lang, `${question.id}.text`);
  const door = arrive(setting(HELD, token, { backing: overStill ? 'camera' : 'ink' }), originOf(phase, token), phase.resumed ? 'dissolve' : 'travel');
  return {
    ...shared(lang, door, { backdrop }),
    layout: 'question',
    screen: QUESTION_SCREEN[question.id],
    questionId: question.id,
    subject: phase.doubt.check === 'food' ? phase.doubt.name : null,
    question: { text, item: text.includes(ITEM_SLOT) ? itemOf(phase.doubt) : null },
    hollow: textIn(question.hollow, lang, `${question.id}.hollow`),
    solid: textIn(question.solid, lang, `${question.id}.solid`),
    draft: draftLine(draft, lang),
    // The ear control exists only where the phone has a local voice for this language.
    speak: state.voice[lang] ? appText('aria.speak', lang) : null,
  };
}
