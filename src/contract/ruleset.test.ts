/**
 * The ruleset schema against spec section 7.1. The field lists below are transcribed from
 * the spec's code block, not read from `ruleset.ts`: a sample that type-checks has every
 * required field, and comparing its keys with the spec's list shows that the schema has no
 * field the spec lacks and names each one as the spec does.
 */
import { describe, expect, it } from 'vitest';
import { CANNOT_ENTRY, ENTRY_CHECK, ENTRY_IDS, NOTICE_IDS, QUESTION_CHECK, REASONS, isCannotEntry } from './ids';
import { LANGS } from './lang';
import {
  BASES,
  DEPENDENCIES,
  MAXIM_BASES,
  QUOTE_LANGS,
  SCHOOLS,
  SOURCE_LABELS,
  isBasis,
  isSourceLabel,
  type CheckEntry,
  type Entry,
  type Question,
  type Review,
  type Ruleset,
} from './ruleset';
import {
  ENTRY_LISTED,
  ENTRY_REAL_DOUBT,
  EVIDENCE_FROM_ANOTHER_SCHOOL,
  EVIDENCE_WITH_MALAY_SHORT,
  NOTICE_HANDOVER,
  QUESTION_DOUBT,
  ROUTE_LINK,
  ROUTE_SENTENCE,
  RULESET_SHAPE,
} from './samples.ruleset';

const keys = (value: object): readonly string[] => Object.keys(value).sort();
const sorted = (values: readonly string[]): readonly string[] => [...values].sort();

/** Section 7.1, `interface Entry`. */
const ENTRY_FIELDS = [
  'id', 'check', 'kind', 'school', 'key', 'rest', 'closing', 'maxim', 'evidence', 'doNotAnswerWhen',
  'routes', 'basis', 'basisNote', 'dependsOn', 'review',
];
/** Section 7.1, `interface Evidence`: the fields with no question mark, then the ones with. */
const EVIDENCE_REQUIRED = ['short', 'label', 'url', 'how', 'readIn', 'checked'];
const EVIDENCE_OPTIONAL = ['shortMs', 'grade', 'quote', 'quoteLang', 'scope', 'sourceSchool'];

describe('the entry of section 7.1', () => {
  const entries: readonly Entry[] = [ENTRY_LISTED, ENTRY_REAL_DOUBT, NOTICE_HANDOVER];

  it('has the fifteen fields the spec lists, under the spec names, and no other', () => {
    expect(ENTRY_FIELDS).toHaveLength(15);
    for (const entry of entries) expect(keys(entry), entry.id).toEqual(sorted(ENTRY_FIELDS));
  });

  it('holds a review with the three fields of the spec, signed or not', () => {
    const signed: Review = { status: 'signed', reviewer: 'A named scholar', date: '2026-12-12' };
    expect(keys(ENTRY_LISTED.review)).toEqual(['date', 'reviewer', 'status']);
    expect(keys(signed)).toEqual(keys(ENTRY_LISTED.review));
  });

  it('takes a string in each interface language, or null where a language has no line yet', () => {
    for (const lang of LANGS) expect(ENTRY_LISTED.key[lang]).not.toBeNull();
    expect(keys(ENTRY_LISTED.key)).toEqual(sorted(LANGS));
    const authored = ENTRY_LISTED.key.en;
    expect(authored === null ? [] : keys(authored)).toEqual(['approvedBy', 'author', 'text']);
    expect(ENTRY_LISTED.doNotAnswerWhen[0]?.ms).toBeNull();
    const copied = ENTRY_REAL_DOUBT.maxim?.full.en;
    expect(copied === null || copied === undefined ? [] : keys(copied)).toEqual(['approvedBy', 'author', 'text', 'translationSource']);
    expect(keys(copied?.translationSource ?? {})).toEqual(['how', 'url']);
  });

  it('holds a maxim with the five fields of the spec, pointing at one of its own evidence items', () => {
    const maxim = ENTRY_REAL_DOUBT.maxim;
    if (maxim === null) throw new Error('E2 has a maxim');
    expect(keys(maxim)).toEqual(['ar', 'evidence', 'full', 'maximBasis', 'short']);
    expect(ENTRY_REAL_DOUBT.evidence[maxim.evidence]).toBeDefined();
    expect(MAXIM_BASES).toContain(maxim.maximBasis);
    expect(ENTRY_LISTED.maxim).toBeNull();
  });
});

describe('evidence and routes', () => {
  const evidence = [...ENTRY_LISTED.evidence, ...ENTRY_REAL_DOUBT.evidence, EVIDENCE_WITH_MALAY_SHORT, EVIDENCE_FROM_ANOTHER_SCHOOL];

  it('always carries the six required fields and nothing beyond the six optional ones', () => {
    const allowed = new Set([...EVIDENCE_REQUIRED, ...EVIDENCE_OPTIONAL]);
    for (const item of evidence) {
      for (const field of EVIDENCE_REQUIRED) expect(keys(item), item.short).toContain(field);
      for (const field of keys(item)) expect(allowed.has(field), `${item.short} ${field}`).toBe(true);
    }
  });

  it('can state every optional field somewhere in the samples', () => {
    const used = new Set(evidence.flatMap(keys));
    for (const field of EVIDENCE_OPTIONAL) expect(used.has(field), field).toBe(true);
  });

  it('gives every item an https page and a way it was read (L10)', () => {
    for (const item of evidence) {
      expect(item.url.startsWith('https://'), item.short).toBe(true);
      expect(isSourceLabel(item.how), item.short).toBe(true);
    }
  });

  it('holds a route as a link or as a plain sentence', () => {
    expect(keys(ROUTE_LINK)).toEqual(['checked', 'how', 'label', 'url']);
    expect(keys(ROUTE_SENTENCE)).toEqual(keys(ROUTE_LINK));
    expect(ROUTE_SENTENCE.url).toBeNull();
    expect(ROUTE_LINK.url?.startsWith('https://')).toBe(true);
  });
});

describe('questions and the ruleset', () => {
  it('give a question the six fields of the spec and only result entries to require', () => {
    expect(keys(QUESTION_DOUBT)).toEqual(['check', 'hollow', 'id', 'requires', 'solid', 'text']);
    expect(QUESTION_DOUBT.check).toBe(QUESTION_CHECK[QUESTION_DOUBT.id]);
    for (const id of QUESTION_DOUBT.requires) {
      expect(isCannotEntry(id)).toBe(false);
      expect(ENTRY_CHECK[id]).toBe(QUESTION_DOUBT.check);
    }
  });

  it('give the ruleset the six fields of the spec', () => {
    expect(keys(RULESET_SHAPE)).toEqual(['cannot', 'entries', 'notices', 'questions', 'reasons', 'version']);
    expect(keys(RULESET_SHAPE.reasons)).toEqual(sorted(REASONS));
    expect(RULESET_SHAPE.cannot).toEqual(CANNOT_ENTRY);
  });

  it('file entries and notices apart, each under an id of its own list', () => {
    for (const entry of RULESET_SHAPE.entries) {
      expect(ENTRY_IDS).toContain(entry.id);
      expect(entry.check).toBe(ENTRY_CHECK[entry.id]);
    }
    for (const notice of RULESET_SHAPE.notices) {
      expect(NOTICE_IDS).toContain(notice.id);
      expect(notice.check).toBe('notice');
    }
  });
});

describe('the closed value lists of the schema', () => {
  it('are the ones section 7.1 writes out', () => {
    expect(sorted(SOURCE_LABELS)).toEqual(['FILE', 'RAW', 'SUMMARY', 'UNVERIFIED']);
    expect(sorted(BASES)).toEqual(['app', 'inference', 'published-ruling']);
    expect(sorted(SCHOOLS)).toEqual(['hanafi', 'hanbali', 'maliki', 'shafii']);
    expect(sorted(MAXIM_BASES)).toEqual(['inference', 'source-states-it']);
    expect(sorted(DEPENDENCIES)).toEqual(['PROPOSAL', 'UNVERIFIED']);
    expect(sorted(QUOTE_LANGS)).toEqual(['ar', 'en', 'ms']);
  });

  it('guard a label and a basis read from outside', () => {
    for (const label of SOURCE_LABELS) expect(isSourceLabel(label)).toBe(true);
    for (const basis of BASES) expect(isBasis(basis)).toBe(true);
    for (const junk of ['raw', 'GUESS', '', null, 1, 'toString']) {
      expect(isSourceLabel(junk)).toBe(false);
      expect(isBasis(junk)).toBe(false);
    }
  });
});

describe('what the schema refuses', () => {
  it('refuses an id outside the closed lists, and a notice among the entries', () => {
    // @ts-expect-error no such entry
    const unknown: Entry = { ...ENTRY_LISTED, id: 'food.rescan' };
    // @ts-expect-error a notice is not an entry decide can return
    const misfiled: CheckEntry = { ...ENTRY_LISTED, id: 'notice.sealed' };
    // @ts-expect-error nor may it be filed under entries
    const mixed: Ruleset = { ...RULESET_SHAPE, entries: [NOTICE_HANDOVER] };
    // @ts-expect-error each check names its own cannot entry
    const crossed: Ruleset = { ...RULESET_SHAPE, cannot: { ...CANNOT_ENTRY, food: 'prayer.cannot' } };
    expect([unknown.check, misfiled.check, mixed.version, crossed.version]).toEqual(['food', 'food', RULESET_SHAPE.version, RULESET_SHAPE.version]);
  });

  it('refuses a signed review with no reviewer, and an unreviewed one that names one', () => {
    // @ts-expect-error signed by nobody
    const unsigned: Review = { status: 'signed', reviewer: null, date: null };
    // @ts-expect-error a reviewer on an entry nobody reviewed
    const early: Review = { status: 'unreviewed', reviewer: 'A named scholar', date: null };
    expect([unsigned.status, early.status]).toEqual(['signed', 'unreviewed']);
  });

  it('refuses a kind, a school, a label or a requirement the spec does not have', () => {
    // @ts-expect-error there is no fifth kind
    const kind: Entry = { ...ENTRY_LISTED, kind: 'maybe' };
    // @ts-expect-error only Shafi'i entries were researched (D7)
    const school: Entry = { ...ENTRY_LISTED, school: 'hanafi' };
    // @ts-expect-error a source is read in full, in summary, carried over, or not verified
    const how: Entry = { ...ENTRY_LISTED, evidence: [{ ...EVIDENCE_WITH_MALAY_SHORT, how: 'GUESS' }] };
    // @ts-expect-error a question never leads to a cannot entry
    const requires: Question = { ...QUESTION_DOUBT, requires: ['food.cannot'] };
    // @ts-expect-error a question id is not an entry id
    const question: Question = { ...QUESTION_DOUBT, id: 'food.real-doubt' };
    expect([kind.id, school.id, how.id, requires.id, question.check]).toEqual([
      ENTRY_LISTED.id, ENTRY_LISTED.id, ENTRY_LISTED.id, QUESTION_DOUBT.id, 'food',
    ]);
  });
});
