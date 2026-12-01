/**
 * The 27 decision rows of spec section 6, written with the contract's types and no cast.
 * This file does not test `decide` (leaf A2 does). It proves that every row, in both its
 * signed and its blocked form, is a value of `Observation`, `Answer` and `Decision`, and that
 * the id tables agree with the rows.
 */
import { describe, expect, it } from 'vitest';
import { answerSequences, ENUMERATED_ANSWERS, isCannotDecision, LONGEST_ROW_ANSWERS, type Decision } from './decision';
import { ENTRY_CHECK, QUESTION_CHECK, REASONS, isCannotEntry, type Check } from './ids';
import { PRAYER_OBSERVATIONS } from './observation';
import { DECISION_ROWS, DECISION_VARIANTS, INCOMPLETE_RECORD, type DecisionRow } from './samples.rows';
import { LAYOUT, QUESTION_SCREEN, VERDICT_SCREEN } from './screen';

const checkOfDecision = (decision: Decision): Check =>
  decision.type === 'question' ? QUESTION_CHECK[decision.questionId] : ENTRY_CHECK[decision.entryId];

/** Section 5: which verdict and question screens belong to which check. */
const SCREENS_OF_CHECK: Readonly<Record<Check, readonly string[]>> = {
  food: ['S03', 'S04', 'S05', 'S06'],
  prayer: ['S12', 'S13', 'S20'],
  qibla: ['S15', 'S19', 'S21', 'S22'],
};

describe('the decision rows of section 6', () => {
  it('are 27: 18 food, 5 prayer, 4 qibla, each named once and in table order', () => {
    const count = (check: Check): number => DECISION_ROWS.filter((r) => r.observation.check === check).length;
    expect(DECISION_ROWS).toHaveLength(27);
    expect([count('food'), count('prayer'), count('qibla')]).toEqual([18, 5, 4]);
    const names = (prefix: string, n: number): readonly string[] => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
    expect(DECISION_ROWS.map((r) => r.row)).toEqual([...names('F', 18), ...names('P', 5), ...names('Q', 4)]);
  });

  it('never give two results to one observation and answer sequence', () => {
    const seen = new Set(DECISION_ROWS.map((r) => `${JSON.stringify(r.observation)}|${r.answers.join(',')}`));
    expect(seen.size).toBe(DECISION_ROWS.length);
  });

  it('never answer a doubt of one check with an entry or question of another', () => {
    for (const { row, observation, result } of DECISION_ROWS) {
      expect(checkOfDecision(result), row).toBe(observation.check);
    }
    for (const decision of DECISION_VARIANTS) {
      if (decision.type !== 'verdict' || decision.blockedEntryId === undefined) continue;
      expect(ENTRY_CHECK[decision.blockedEntryId]).toBe(ENTRY_CHECK[decision.entryId]);
    }
  });

  it('land on a screen that belongs to the check that was opened', () => {
    for (const { row, observation, result } of DECISION_ROWS) {
      const screen = result.type === 'question' ? QUESTION_SCREEN[result.questionId] : VERDICT_SCREEN[result.entryId];
      expect(SCREENS_OF_CHECK[observation.check], row).toContain(screen);
      expect(LAYOUT[screen], row).toBe(result.type);
    }
  });

  it('use every entry and every question at least once, so no dead id ships', () => {
    const entries = new Set<string>();
    const questions = new Set<string>();
    for (const { result } of DECISION_ROWS) {
      if (result.type === 'verdict') entries.add(result.entryId);
      else questions.add(result.questionId);
    }
    expect([...entries].sort()).toEqual(Object.keys(ENTRY_CHECK).sort());
    expect([...questions].sort()).toEqual(Object.keys(QUESTION_CHECK).sort());
  });

  it('give a food record with no answer a question or the cannot entry, never a ruling (L2)', () => {
    for (const { row, observation, answers, result } of DECISION_ROWS) {
      if (observation.check !== 'food' || answers.length > 0) continue;
      const ok = result.type === 'question' || result.entryId === 'food.cannot';
      expect(ok, row).toBe(true);
    }
  });

  it('give a verdict with no answer only as a cannot entry or as the qibla estimate (L4)', () => {
    const unanswered = DECISION_ROWS.filter((r) => r.answers.length === 0 && r.result.type === 'verdict').map((r) => r.row);
    expect(unanswered).toEqual(['F1', 'F2', 'Q1']);
  });

  it('carry a reason only on a cannot entry', () => {
    const decisions = [...DECISION_ROWS.map((r) => r.result), ...DECISION_VARIANTS];
    const withReason = decisions.filter((d) => d.type === 'verdict' && d.reason !== undefined);
    expect(withReason.length).toBeGreaterThan(0);
    for (const decision of withReason) {
      if (decision.type !== 'verdict') continue;
      expect(isCannotEntry(decision.entryId)).toBe(true);
    }
    expect(INCOMPLETE_RECORD.kind).toBe('no_record');
  });

  it('make food.cannot say why every time, and keep a record reason off the other two checks', () => {
    const verdicts = [...DECISION_ROWS.map((r) => r.result), ...DECISION_VARIANTS].flatMap((d) => (d.type === 'verdict' ? [d] : []));
    const cannot = verdicts.filter(isCannotDecision);
    expect(cannot.map((d) => d.entryId).sort()).toEqual(verdicts.map((d) => d.entryId).filter((id) => id.endsWith('.cannot')).sort());
    for (const decision of cannot) {
      if (decision.entryId === 'food.cannot') expect(REASONS).toContain(decision.reason);
      else expect([undefined, 'pending']).toContain(decision.reason);
    }
    // Rows P2, P5 and Q4 are the answer itself, so they carry no reason at all.
    const answered = DECISION_ROWS.filter((r) => ['P2', 'P5', 'Q4'].includes(r.row)).map((r) => r.result);
    expect(answered).toHaveLength(3);
    for (const decision of answered) expect(decision.type === 'verdict' && decision.reason).toBeUndefined();
    for (const decision of verdicts) {
      if (decision.blockedEntryId !== undefined) expect(isCannotDecision(decision)).toBe(true);
    }
  });

  it('stay within the longest row, and inside the sequences the laws enumerate', () => {
    const longest = Math.max(...DECISION_ROWS.map((r) => r.answers.length));
    expect(longest).toBe(LONGEST_ROW_ANSWERS);
    const enumerated = new Set(answerSequences(ENUMERATED_ANSWERS).map((s) => s.join(',')));
    for (const { row, answers } of DECISION_ROWS) expect(enumerated.has(answers.join(',')), row).toBe(true);
  });

  it('hold for each of the 24 prayer observations, since the rows read none of their fields', () => {
    const prayerRows = DECISION_ROWS.filter((r) => r.observation.check === 'prayer');
    const expanded = PRAYER_OBSERVATIONS.flatMap((observation) => prayerRows.map((r): DecisionRow => ({ ...r, observation })));
    expect(expanded).toHaveLength(24 * 5);
    for (const { observation, result } of expanded) expect(checkOfDecision(result)).toBe(observation.check);
  });
});
