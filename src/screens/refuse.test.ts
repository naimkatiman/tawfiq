/**
 * What `describeScreen` refuses. A ruleset that `validateRuleset` would reject must not be
 * drawn with a gap where a line should be: a verdict with no key, a chip with no source or a
 * sealed screen with no time line is worse than an error that names what is missing.
 */
import { describe, expect, it } from 'vitest';
import type { Phase, Ruleset } from '../contract';
import { PHASES, PRAYER_DOUBT } from '../contract/samples';
import { RULESET } from '../ruleset/ruleset';
import { describeScreen } from './model';
import { stateAt, withEntry } from './support';

const draw = (phase: Phase, ruleset: Ruleset): unknown => describeScreen(stateAt(phase), 'en', ruleset);

const withNotice = (id: string, edit: (notice: Ruleset['notices'][number]) => Ruleset['notices'][number]): Ruleset => ({
  ...RULESET,
  notices: RULESET.notices.map((notice) => (notice.id === id ? edit(notice) : notice)),
});

describe('describeScreen on a ruleset that is not whole', () => {
  it('refuses a redo entry, which no v1 screen can show (L7)', () => {
    const redo = withEntry(RULESET, 'food.listed-prohibited', (entry) => ({ ...entry, kind: 'redo' }));
    expect(() => draw(PHASES.verdict, redo)).toThrow(/redo/);
  });

  it('refuses an entry with no key in either language', () => {
    const mute = withEntry(RULESET, 'food.listed-prohibited', (entry) => ({ ...entry, key: { en: null, ms: null } }));
    expect(() => draw(PHASES.verdict, mute)).toThrow(/food\.listed-prohibited\.key/);
  });

  it('refuses a verdict whose entry cites no source, because it would have no chip (L10)', () => {
    const bare = withEntry(RULESET, 'food.listed-prohibited', (entry) => ({ ...entry, evidence: [] }));
    expect(() => draw(PHASES.verdict, bare)).toThrow(/cites no source/);
  });

  it('refuses a question the ruleset does not hold', () => {
    const fewer: Ruleset = { ...RULESET, questions: RULESET.questions.filter((question) => question.id !== 'food.q.listed') };
    expect(() => draw(PHASES.question, fewer)).toThrow(/food\.q\.listed/);
  });

  it('refuses the sealed screen and the handover without their notice', () => {
    const none: Ruleset = { ...RULESET, notices: [] };
    expect(() => draw(PHASES.sealed, none)).toThrow(/notice\.sealed/);
    expect(() => draw(PHASES.handover, none)).toThrow(/notice\.handover/);
  });

  it('refuses a sealed notice with no time line for the kind of key in hand', () => {
    const noFoodLine = withNotice('notice.sealed', (notice) => ({ ...notice, rest: null }));
    expect(() => draw(PHASES.sealed, noFoodLine)).toThrow(/time line/);
    const noWindowLine = withNotice('notice.sealed', (notice) => ({ ...notice, closing: null }));
    const window: Phase = { at: 'sealed', doubt: PRAYER_DOUBT, decision: null, time: { hour: 9, minute: 5 } };
    expect(() => draw(window, noWindowLine)).toThrow(/time line/);
    // The other kind of key still has its line.
    expect(() => draw(PHASES.sealed, noWindowLine)).not.toThrow();
  });

  it('refuses a sealed time that is not on the clock', () => {
    expect(() => draw({ ...PHASES.sealed, time: { hour: 25, minute: 0 } }, RULESET)).toThrow(RangeError);
  });

  it('refuses a handover notice with no body', () => {
    expect(() => draw(PHASES.handover, withNotice('notice.handover', (notice) => ({ ...notice, rest: null })))).toThrow(/body/);
  });

  it('falls back to the English line where the ruleset has no Malay, and never to nothing', () => {
    const englishOnly = withEntry(RULESET, 'food.listed-prohibited', (entry) => ({ ...entry, key: { en: entry.key.en, ms: null } }));
    const model = describeScreen(stateAt(PHASES.verdict), 'ms', englishOnly);
    expect(model.layout === 'verdict' && model.key).toBe('Leave it.');
  });
});
