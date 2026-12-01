import { describe, expect, it } from 'vitest';
import { ANSWERS } from './decision';
import {
  CHECKS,
  ENTRY_CHECK,
  ENTRY_IDS,
  NOTICE_IDS,
  QUESTION_CHECK,
  QUESTION_IDS,
  REASONS,
  VERDICT_KINDS,
  isCheck,
  isEntryId,
  isNoticeId,
  isQuestionId,
  isReason,
} from './ids';
import { LANGS, isLang } from './lang';
import {
  FILMED_VALUES,
  FOOD_KINDS,
  INTENDED_COUNTS,
  NO_RECORD_REASONS,
  PRAYER_OBSERVATIONS,
  QIBLA_KINDS,
  RAKAAT_COUNTS,
  WITNESSES,
} from './observation';

const hasDuplicates = (values: readonly unknown[]): boolean => new Set(values).size !== values.length;

describe('ruleset-facing ids', () => {
  it('holds the counts sections 2, 7.2 and 7.3 state: 10 entries, 2 notices, 6 questions', () => {
    expect(ENTRY_IDS).toHaveLength(10);
    expect(NOTICE_IDS).toHaveLength(2);
    expect(QUESTION_IDS).toHaveLength(6);
  });

  it('has no id used twice, within a list or across lists', () => {
    expect(hasDuplicates([...ENTRY_IDS, ...NOTICE_IDS, ...QUESTION_IDS])).toBe(false);
  });

  it('files every entry and question under the check its id starts with', () => {
    for (const id of ENTRY_IDS) expect(id.startsWith(`${ENTRY_CHECK[id]}.`)).toBe(true);
    for (const id of QUESTION_IDS) expect(id.startsWith(`${QUESTION_CHECK[id]}.q.`)).toBe(true);
    expect(Object.keys(ENTRY_CHECK).sort()).toEqual([...ENTRY_IDS].sort());
    expect(Object.keys(QUESTION_CHECK).sort()).toEqual([...QUESTION_IDS].sort());
  });

  it('names one cannot entry for each check (L6)', () => {
    for (const check of CHECKS) {
      const cannot = ENTRY_IDS.filter((id) => ENTRY_CHECK[id] === check && id.endsWith('.cannot'));
      expect(cannot).toEqual([`${check}.cannot`]);
    }
  });

  it('keeps notices out of the entry list, so decide cannot return one', () => {
    for (const id of NOTICE_IDS) {
      expect(id.startsWith('notice.')).toBe(true);
      expect(isEntryId(id)).toBe(false);
      expect(isNoticeId(id)).toBe(true);
    }
  });

  it('keeps redo in the kinds as the reserved fourth (L7 forbids its use, not its name)', () => {
    expect([...VERDICT_KINDS].sort()).toEqual(['ask', 'proceed', 'redo', 'stop']);
  });

  it('lists the four reasons of section 6', () => {
    expect([...REASONS].sort()).toEqual(['incomplete', 'nolookup', 'norecord', 'pending']);
  });
});

describe('guards for values read back from storage or a query string', () => {
  it('accept every listed value', () => {
    for (const check of CHECKS) expect(isCheck(check)).toBe(true);
    for (const id of ENTRY_IDS) expect(isEntryId(id)).toBe(true);
    for (const id of QUESTION_IDS) expect(isQuestionId(id)).toBe(true);
    for (const reason of REASONS) expect(isReason(reason)).toBe(true);
    for (const lang of LANGS) expect(isLang(lang)).toBe(true);
  });

  it('reject anything else, including near misses and non-strings', () => {
    const junk: readonly unknown[] = ['', 'Food', 'food ', 'food.cannot.', 'toString', 'constructor', null, undefined, 0, {}, []];
    for (const value of junk) {
      expect(isCheck(value)).toBe(false);
      expect(isEntryId(value)).toBe(false);
      expect(isNoticeId(value)).toBe(false);
      expect(isQuestionId(value)).toBe(false);
      expect(isReason(value)).toBe(false);
      expect(isLang(value)).toBe(false);
    }
    expect(isEntryId('food.q.listed')).toBe(false);
    expect(isQuestionId('food.cannot')).toBe(false);
    expect(isCheck('notice')).toBe(false);
  });
});

describe('enumerable value spaces', () => {
  it('have no repeated member', () => {
    const lists: readonly (readonly unknown[])[] = [
      CHECKS, VERDICT_KINDS, REASONS, LANGS, ANSWERS, FOOD_KINDS, NO_RECORD_REASONS,
      RAKAAT_COUNTS, INTENDED_COUNTS, WITNESSES, QIBLA_KINDS, FILMED_VALUES,
    ];
    for (const list of lists) expect(hasDuplicates(list)).toBe(false);
  });

  it('lets a no_record reason always be shown as a reason', () => {
    for (const reason of NO_RECORD_REASONS) expect(isReason(reason)).toBe(true);
  });

  it('offers the three counts and "not stated" as what a prayer was intended to be', () => {
    expect(INTENDED_COUNTS).toEqual([...RAKAAT_COUNTS, null]);
  });

  it('enumerates the whole prayer observation space once each (section 6.2: 2 x 4 x 3)', () => {
    expect(PRAYER_OBSERVATIONS).toHaveLength(FILMED_VALUES.length * INTENDED_COUNTS.length * WITNESSES.length);
    expect(PRAYER_OBSERVATIONS).toHaveLength(24);
    expect(hasDuplicates(PRAYER_OBSERVATIONS.map((o) => JSON.stringify(o)))).toBe(false);
    for (const o of PRAYER_OBSERVATIONS) expect(o.check).toBe('prayer');
  });
});
