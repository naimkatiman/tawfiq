/**
 * Gate G05. The 27 rows of spec section 6, each run twice: `review: false` against the column
 * "Today" and `review: true` against the column "Result with every entry signed".
 *
 * The Result column is `DECISION_ROWS` of the contract. The Today column is transcribed below
 * from the spec table, not derived from the ruleset, so a change to an entry's standing or to
 * a row of `decide` shows up here as a difference from the written spec.
 */
import { describe, expect, it } from 'vitest';
import {
  CANNOT_ENTRY,
  ENTRY_CHECK,
  PRAYER_OBSERVATIONS,
  QUESTION_CHECK,
  WITNESSES,
  type Answer,
  type Decision,
  type Observation,
} from '../contract';
import { DECISION_ROWS, INCOMPLETE_RECORD, type DecisionRow } from '../contract/samples.rows';
import { canAsk, cannotEntry, decide, isBlocked } from './decide';
import { RULESET } from './ruleset';
import {
  MODES,
  OBSERVATIONS,
  REVIEW,
  SEQUENCES,
  TODAY,
  entryOf,
  frozen,
  mark,
  questionOf,
  replay,
  signOff,
  withEntry,
  withQuestion,
  withoutEntry,
} from './support';

/** Column "Today": "not asked: `food.cannot`, reason `pending`". */
const NOT_ASKED_TODAY = ['F5', 'F8', 'F13', 'F16'];
/** Column "Today": "not reachable". The question before them is not asked, so their answers are never read. */
const NOT_REACHABLE_TODAY = ['F6', 'F7', 'F9', 'F10', 'F11', 'F12', 'F14', 'F15', 'F17', 'F18'];
/** Column "Today", the rows in bold: their Result is an entry the block rule withholds (E2, E3, E4). */
const BLOCKED_RESULT = ['F6', 'F7', 'F9', 'F11', 'F12', 'F14', 'F15', 'F17', 'F18'];

const PENDING: Decision = { type: 'verdict', entryId: 'food.cannot', preview: false, reason: 'pending' };

const today = (row: DecisionRow): Decision =>
  NOT_ASKED_TODAY.includes(row.row) || NOT_REACHABLE_TODAY.includes(row.row) ? PENDING : row.result;

const underReview = (row: DecisionRow): Decision =>
  BLOCKED_RESULT.includes(row.row) && row.result.type === 'verdict' ? { ...row.result, preview: true } : row.result;

const COLUMNS = [
  { name: 'Today (review: false)', opts: TODAY, expected: today },
  { name: 'Result (review: true)', opts: REVIEW, expected: underReview },
] as const;

const rowNamed = (name: string): DecisionRow => {
  const row = DECISION_ROWS.find((candidate) => candidate.row === name);
  if (row === undefined) throw new Error(`Spec section 6 has no row ${name}`);
  return row;
};

describe('the 27 rows of section 6', () => {
  it('are 18 food rows, 5 prayer rows and 4 qibla rows', () => {
    const count = (check: Observation['check']): number => DECISION_ROWS.filter((row) => row.observation.check === check).length;
    expect([count('food'), count('prayer'), count('qibla')]).toEqual([18, 5, 4]);
  });

  for (const column of COLUMNS) {
    it.each(DECISION_ROWS.map((row) => [row.row, row] as const))(`%s matches the column ${column.name}`, (_name, row) => {
      expect(decide(row.observation, row.answers, RULESET, column.opts)).toStrictEqual(column.expected(row));
    });
  }

  it('F1 gives the reason the record was missing for, in both columns', () => {
    for (const opts of MODES) {
      expect(decide(INCOMPLETE_RECORD, [], RULESET, opts)).toStrictEqual({
        type: 'verdict',
        entryId: 'food.cannot',
        preview: false,
        reason: 'incomplete',
      });
    }
  });

  it('all match in both columns, which is what gate G05 reads', () => {
    for (const column of COLUMNS) {
      for (const row of DECISION_ROWS) {
        expect(decide(row.observation, row.answers, RULESET, column.opts), `${row.row} ${column.name}`).toStrictEqual(column.expected(row));
      }
    }
    // The success marker of gate G05, printed only when every row above matched.
    mark(`decide rows ok: ${DECISION_ROWS.length} x ${COLUMNS.length}`);
  });
});

describe('the prayer rows over all 24 observation variants', () => {
  const prayerRows = DECISION_ROWS.filter((row) => row.observation.check === 'prayer');

  it('hold whatever was filmed, intended or witnessed', () => {
    expect(PRAYER_OBSERVATIONS).toHaveLength(24);
    for (const observation of PRAYER_OBSERVATIONS) {
      for (const row of prayerRows) {
        for (const opts of MODES) {
          expect(decide(observation, row.answers, RULESET, opts), `${row.row} ${JSON.stringify(observation)}`).toStrictEqual(row.result);
        }
      }
    }
  });

  it('give the same decision for every witness value, on every sequence (L15)', () => {
    for (const observation of PRAYER_OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        for (const opts of MODES) {
          const decisions = WITNESSES.map((witness) => decide({ ...observation, witness }, answers, RULESET, opts));
          for (const decision of decisions) expect(decision).toStrictEqual(decisions[0]);
        }
      }
    }
  });
});

describe('every sequence up to length 3', () => {
  it('is the 15 sequences of 0 to 3 answers over 33 observations', () => {
    expect(SEQUENCES).toHaveLength(1 + 2 + 4 + 8);
    expect(OBSERVATIONS).toHaveLength(7 + 24 + 2);
  });

  it('returns a decision of the same check as the observation', () => {
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        for (const opts of MODES) {
          const decision = decide(observation, answers, RULESET, opts);
          const check = decision.type === 'question' ? QUESTION_CHECK[decision.questionId] : ENTRY_CHECK[decision.entryId];
          expect(check, `${JSON.stringify(observation)} ${answers.join(',')}`).toBe(observation.check);
          if (decision.type === 'verdict') expect(typeof decision.preview).toBe('boolean');
        }
      }
    }
  });

  it('ignores any answer after the row that produced a verdict', () => {
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        for (const opts of MODES) {
          const played = replay(observation, answers, RULESET, opts);
          expect(decide(observation, answers, RULESET, opts)).toStrictEqual(played.decision);
          if (played.used < answers.length) expect(played.decision.type).toBe('verdict');
        }
      }
    }
  });

  it('asks again while the question is unanswered, and never asks one question twice', () => {
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        const played = replay(observation, answers, RULESET, REVIEW);
        const ids = played.asked.map((step) => step.questionId);
        expect(new Set(ids).size).toBe(ids.length);
        // The longest row of section 6 takes two answers.
        expect(played.used).toBeLessThanOrEqual(2);
      }
    }
  });

  it('is pure: frozen inputs are accepted and the same call gives the same decision', () => {
    const ruleset = frozen(structuredClone(RULESET));
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        const fixedAnswers = frozen([...answers]);
        const fixedObservation = frozen({ ...observation });
        const first = decide(fixedObservation, fixedAnswers, ruleset, TODAY);
        expect(decide(fixedObservation, fixedAnswers, ruleset, TODAY)).toStrictEqual(first);
        expect(first).toStrictEqual(decide(observation, answers, RULESET, TODAY));
      }
    }
  });
});

describe('rows that open when a scholar signs', () => {
  const unstated = rowNamed('F13').observation;
  const marked = rowNamed('F8').observation;

  it('asks the doubt question only when both of its entries are signed', () => {
    for (const half of ['food.real-doubt', 'food.only-a-thought'] as const) {
      expect(decide(unstated, [], signOff(RULESET, [half]), TODAY)).toStrictEqual(PENDING);
    }
    const both = signOff(RULESET, ['food.real-doubt', 'food.only-a-thought']);
    for (const name of ['F13', 'F14', 'F15', 'F16', 'F17', 'F18', 'F5', 'F6', 'F7']) {
      const row = rowNamed(name);
      expect(decide(row.observation, row.answers, both, TODAY), name).toStrictEqual(row.result);
    }
  });

  it('asks the logo question once E3 is signed, and still holds the doubt branch back', () => {
    const logo = signOff(RULESET, ['food.logo-seen']);
    expect(decide(marked, [], logo, TODAY)).toStrictEqual(rowNamed('F8').result);
    expect(decide(marked, ['solid'], logo, TODAY)).toStrictEqual(rowNamed('F9').result);
    expect(decide(marked, ['hollow'], logo, TODAY)).toStrictEqual(PENDING);
    expect(decide(marked, ['hollow', 'solid'], logo, TODAY)).toStrictEqual(PENDING);
  });

  it('gives every Result with no preview once all three are signed', () => {
    const all = signOff(RULESET, ['food.real-doubt', 'food.logo-seen', 'food.only-a-thought']);
    for (const row of DECISION_ROWS) {
      for (const opts of MODES) expect(decide(row.observation, row.answers, all, opts), row.row).toStrictEqual(row.result);
    }
  });
});

describe('isBlocked, canAsk and cannotEntry', () => {
  it('canAsk follows the requires list, and review asks everything', () => {
    const askedToday = ['food.q.listed', 'prayer.q.finished', 'prayer.q.sure', 'qibla.q.tried'];
    for (const question of RULESET.questions) {
      expect(canAsk(question, RULESET, TODAY), question.id).toBe(askedToday.includes(question.id));
      expect(canAsk(question, RULESET, REVIEW), question.id).toBe(true);
    }
  });

  it('canAsk refuses a question that requires an entry the ruleset does not hold', () => {
    const question = questionOf(RULESET, 'food.q.listed');
    const without = withoutEntry(RULESET, 'food.listed-prohibited');
    expect(canAsk(question, without, TODAY)).toBe(false);
    expect(decide(rowNamed('F3').observation, [], without, TODAY)).toStrictEqual(PENDING);
  });

  it('cannotEntry returns the entry each check names, and says so when it is missing', () => {
    for (const check of ['food', 'prayer', 'qibla'] as const) {
      const entry = cannotEntry(RULESET, check);
      expect(entry.id).toBe(CANNOT_ENTRY[check]);
      expect(entry).toBe(entryOf(RULESET, CANNOT_ENTRY[check]));
    }
    expect(() => cannotEntry(withoutEntry(RULESET, 'qibla.cannot'), 'qibla')).toThrowError(/qibla\.cannot/);
  });

  it('isBlocked reads the entry alone', () => {
    expect(RULESET.entries.filter(isBlocked).map((entry) => entry.id)).toEqual(['food.real-doubt', 'food.logo-seen', 'food.only-a-thought']);
  });
});

describe('a ruleset that is not the shipped one', () => {
  it('reports the entry a row would have given when that entry is blocked', () => {
    const blockedEstimate = withEntry(RULESET, 'qibla.estimate', (entry) => ({ ...entry, basis: 'inference' }));
    const aligned = rowNamed('Q1').observation;
    expect(decide(aligned, [], blockedEstimate, TODAY)).toStrictEqual({
      type: 'verdict',
      entryId: 'qibla.cannot',
      preview: false,
      reason: 'pending',
      blockedEntryId: 'qibla.estimate',
    });
    expect(decide(aligned, [], blockedEstimate, REVIEW)).toStrictEqual({ type: 'verdict', entryId: 'qibla.estimate', preview: true });
  });

  it('reports it after an answer too, when a question fails to require the entry it leads to', () => {
    const loose = withQuestion(
      withEntry(RULESET, 'food.listed-prohibited', (entry) => ({ ...entry, dependsOn: ['PROPOSAL'] })),
      'food.q.listed',
      (question) => ({ ...question, requires: [] }),
    );
    const listed = rowNamed('F4');
    expect(decide(listed.observation, [], loose, TODAY)).toStrictEqual(rowNamed('F3').result);
    expect(decide(listed.observation, listed.answers, loose, TODAY)).toStrictEqual({ ...PENDING, blockedEntryId: 'food.listed-prohibited' });
  });

  it('does not ask a question whose entry is blocked, and names no entry for it', () => {
    const blockedPrayer = withEntry(RULESET, 'prayer.doubt-after-salam', (entry) => ({ ...entry, basis: 'inference' }));
    const afterSalam = rowNamed('P3');
    const pending: Decision = { type: 'verdict', entryId: 'prayer.cannot', preview: false, reason: 'pending' };
    expect(decide(afterSalam.observation, afterSalam.answers, blockedPrayer, TODAY)).toStrictEqual(pending);
    expect(decide(afterSalam.observation, ['solid', 'hollow'], blockedPrayer, TODAY)).toStrictEqual(pending);
    expect(decide(afterSalam.observation, ['hollow'], blockedPrayer, TODAY)).toStrictEqual(rowNamed('P2').result);
  });

  it('withholds an entry or a question the ruleset does not hold, in review as well', () => {
    const noEstimate = withoutEntry(RULESET, 'qibla.best-estimate');
    const tried = rowNamed('Q3');
    for (const opts of MODES) {
      const decision = decide(tried.observation, tried.answers, noEstimate, opts);
      if (opts.review) {
        expect(decision).toStrictEqual({ type: 'verdict', entryId: 'qibla.cannot', preview: false, reason: 'pending', blockedEntryId: 'qibla.best-estimate' });
      } else {
        expect(decision).toStrictEqual({ type: 'verdict', entryId: 'qibla.cannot', preview: false, reason: 'pending' });
      }
    }
    const noQuestion = { ...RULESET, questions: RULESET.questions.filter((question) => question.id !== 'prayer.q.finished') };
    for (const opts of MODES) {
      expect(decide(rowNamed('P1').observation, [], noQuestion, opts)).toStrictEqual({ type: 'verdict', entryId: 'prayer.cannot', preview: false, reason: 'pending' });
    }
  });

  it('refuses an answer that is neither hollow nor solid', () => {
    const junk = ['maybe'] as unknown as readonly Answer[];
    expect(() => decide(rowNamed('P1').observation, junk, RULESET, TODAY)).toThrowError(TypeError);
  });

  it('refuses an observation of no known check', () => {
    const junk = { check: 'wudu' } as unknown as Observation;
    expect(() => decide(junk, [], RULESET, TODAY)).toThrowError(TypeError);
  });
});
