/**
 * Gate G04, the ruleset half: laws L1 to L7, L9, L10, L20, L22 and L23 of spec section 1, and
 * the parts of L11, L15 and L17 that are about the ruleset file alone.
 *
 * "For all" is enumeration: 33 observations, the 15 answer sequences of length 0 to 3, with
 * and without review, and for the laws about what `decide` may return also every stage of
 * signing the blocked entries. The tables at the end are section 7 transcribed, so an edit to
 * one row of the ruleset fails here and names the row.
 */
import { describe, expect, it } from 'vitest';
import { CHECKS, ENTRY_CHECK, ENTRY_IDS, LANGS, NOTICE_IDS, QUESTION_IDS, REASONS, isCannotDecision } from '../contract';
import type { Answer, Decision, Entry, L10n, Observation, Ruleset, VerdictDecision, VerdictKind } from '../contract';
import { DECISION_ROWS } from '../contract/samples.rows';
import { canAsk, decide, isBlocked } from './decide';
import { RULESET } from './ruleset';
import { MODES, OBSERVATIONS, REVIEW, SEQUENCES, TODAY, authoredIn, entryOf, forAllPlays, hasWord, questionOf, replay, signOff, signOffStages } from './support';
import { validateRuleset } from './validate';

const STAGES = signOffStages(RULESET);
const EVERY_ENTRY: readonly Entry[] = [...RULESET.entries, ...RULESET.notices];

const kindOf = (ruleset: Ruleset, decision: VerdictDecision): VerdictKind => entryOf(ruleset, decision.entryId).kind;
const forAll = (visit: Parameters<typeof forAllPlays>[1]): void => forAllPlays(STAGES, visit);
const texts = (line: L10n | null): readonly string[] => (line === null ? [] : LANGS.flatMap((lang) => line[lang]?.text ?? []));

describe('the whole space against the 27 rows of section 6', () => {
  const sameFact = (row: Observation, seen: Observation): boolean =>
    row.check === seen.check && (row.check === 'prayer' || seen.check === 'prayer' || row.kind === seen.kind);

  /** The one row that speaks for a sequence: the row whose answers lead it, and that either ends in a verdict or uses it all. */
  function rowFor(seen: Observation, answers: readonly Answer[]): Decision {
    const rows = DECISION_ROWS.filter(
      (row) =>
        sameFact(row.observation, seen) &&
        row.answers.every((answer, i) => answers[i] === answer) &&
        (row.result.type === 'verdict' || row.answers.length === answers.length),
    );
    const [row] = rows;
    if (row === undefined || rows.length !== 1) throw new Error(`${rows.length} rows speak for ${JSON.stringify(seen)} ${answers.join(',')}`);
    // F1 stands for both ways a record can be missing: the reason is the one observed.
    const missing = seen.check === 'food' && seen.kind === 'no_record' ? seen.reason : null;
    return missing !== null && row.result.type === 'verdict' && row.result.entryId === 'food.cannot' ? { ...row.result, reason: missing } : row.result;
  }

  it('every observation and every sequence gives the Result column once every entry is signed', () => {
    const signed = signOff(RULESET, RULESET.entries.filter(isBlocked).map((entry) => entry.id));
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        const expected = rowFor(observation, answers);
        for (const opts of MODES) expect(decide(observation, answers, signed, opts), `${JSON.stringify(observation)} ${answers.join(',')}`).toStrictEqual(expected);
        const reviewed = decide(observation, answers, RULESET, REVIEW);
        expect(reviewed.type === 'verdict' ? { ...reviewed, preview: false } : reviewed).toStrictEqual(expected);
      }
    }
  });
});

describe('L1 to L4 and L7: what decide may return', () => {
  it('L1: for prayer and qibla it is never a stop or a redo', () => {
    forAll((ruleset, { decision }, observation) => {
      if (observation.check === 'food' || decision.type !== 'verdict') return;
      expect(['proceed', 'ask']).toContain(kindOf(ruleset, decision));
    });
  });

  it('L2: a food record alone gives a question or the cannot entry', () => {
    for (const ruleset of STAGES) {
      for (const opts of MODES) {
        for (const observation of OBSERVATIONS.filter((candidate) => candidate.check === 'food')) {
          const decision = decide(observation, [], ruleset, opts);
          if (decision.type === 'verdict') expect(decision.entryId).toBe(ruleset.cannot.food);
        }
      }
    }
  });

  it('L3: no record and a failed lookup give the cannot entry for every sequence', () => {
    let seen = 0;
    forAll((ruleset, { decision, used }, observation) => {
      if (observation.check !== 'food' || (observation.kind !== 'no_record' && observation.kind !== 'lookup_failed')) return;
      seen += 1;
      const reason = observation.kind === 'no_record' ? observation.reason : 'nolookup';
      expect(decision).toStrictEqual({ type: 'verdict', entryId: ruleset.cannot.food, preview: false, reason });
      expect(used).toBe(0);
    });
    expect(seen).toBe(3 * SEQUENCES.length * MODES.length * STAGES.length);
  });

  it('L4: a proceed or a stop on food or prayer follows an answer, and every stop follows a solid one', () => {
    let stops = 0;
    forAll((ruleset, { decision, used, asked }, observation) => {
      if (decision.type !== 'verdict') return;
      const kind = kindOf(ruleset, decision);
      if (observation.check !== 'qibla' && (kind === 'proceed' || kind === 'stop')) expect(used).toBeGreaterThanOrEqual(1);
      if (kind === 'stop') {
        stops += 1;
        expect(asked[asked.length - 1]?.answer).toBe('solid');
      }
    });
    expect(stops).toBeGreaterThan(0);
  });

  it('L4: the only proceed with no answer is qibla.estimate, the app describing its instrument', () => {
    const unanswered = new Set<string>();
    forAll((ruleset, { decision, used }) => {
      if (decision.type === 'verdict' && used === 0 && kindOf(ruleset, decision) !== 'ask') unanswered.add(decision.entryId);
    });
    expect([...unanswered]).toEqual(['qibla.estimate']);
    expect(entryOf(RULESET, 'qibla.estimate').basis).toBe('app');
    expect(entryOf(RULESET, 'qibla.estimate').kind).toBe('proceed');
  });

  it('L7: no entry is a redo and decide never returns one', () => {
    expect(EVERY_ENTRY.filter((entry) => entry.kind === 'redo')).toEqual([]);
    forAll((ruleset, { decision }) => {
      if (decision.type === 'verdict') expect(kindOf(ruleset, decision)).not.toBe('redo');
    });
  });
});

describe('L5 and L20: nothing blocked is returned and no question leads nowhere', () => {
  it('L5: without review no blocked entry comes back, in any stage of signing', () => {
    forAll((ruleset, { decision }, _observation, review) => {
      if (decision.type !== 'verdict') return;
      if (!review) expect(isBlocked(entryOf(ruleset, decision.entryId))).toBe(false);
      expect(decision.preview).toBe(review && isBlocked(entryOf(ruleset, decision.entryId)));
    });
  });

  it('L20: a question is asked only when every entry it requires is unblocked', () => {
    forAll((ruleset, { decision, asked }, _observation, review) => {
      if (review) return;
      const ids = [...asked.map((step) => step.questionId), ...(decision.type === 'question' ? [decision.questionId] : [])];
      for (const id of ids) {
        for (const required of questionOf(ruleset, id).requires) expect(isBlocked(entryOf(ruleset, required)), `${id} requires ${required}`).toBe(false);
      }
    });
  });

  it('L20: where a question may not be asked, the answer is the cannot entry with the reason pending', () => {
    let held = 0;
    for (const ruleset of STAGES) {
      for (const observation of OBSERVATIONS) {
        for (const answers of SEQUENCES) {
          const open = decide(observation, answers, ruleset, REVIEW);
          if (open.type !== 'question' || canAsk(questionOf(ruleset, open.questionId), ruleset, TODAY)) continue;
          const closed = decide(observation, answers, ruleset, TODAY);
          if (replay(observation, answers, ruleset, TODAY).used < answers.length) continue;
          held += 1;
          expect(closed).toStrictEqual({ type: 'verdict', entryId: ruleset.cannot[observation.check], preview: false, reason: 'pending' });
        }
      }
    }
    expect(held).toBeGreaterThan(0);
  });

  it('L20: an answered question never ends in a withheld entry', () => {
    forAll((_ruleset, { decision, asked }, _observation, review) => {
      if (review || asked.length === 0 || decision.type !== 'verdict') return;
      expect(decision.blockedEntryId).toBeUndefined();
    });
  });

  it('L20: no cannot entry after "Only a thought" or after "I see it" on the logo question', () => {
    let protectedAnswers = 0;
    forAll((_ruleset, { decision, asked }) => {
      const last = asked[asked.length - 1];
      if (decision.type !== 'verdict' || last === undefined) return;
      const isProtected = (last.questionId === 'food.q.doubt' && last.answer === 'hollow') || (last.questionId === 'food.q.logo' && last.answer === 'solid');
      if (!isProtected) return;
      protectedAnswers += 1;
      expect(isCannotDecision(decision)).toBe(false);
    });
    expect(protectedAnswers).toBeGreaterThan(0);
  });

  it('L20: "Still praying" and "Sure, or other" never reach prayer.doubt-after-salam', () => {
    let excluded = 0;
    forAll((_ruleset, { decision, asked }) => {
      const stillPraying = asked.some((step) => step.questionId === 'prayer.q.finished' && step.answer === 'hollow');
      const sureOrOther = asked.some((step) => step.questionId === 'prayer.q.sure' && step.answer === 'solid');
      if (!stillPraying && !sureOrOther) return;
      excluded += 1;
      expect(decision).toMatchObject({ type: 'verdict', entryId: 'prayer.cannot' });
    });
    expect(excluded).toBeGreaterThan(0);
    expect(questionOf(RULESET, 'prayer.q.finished').hollow.en?.text).toBe('Still praying');
    expect(questionOf(RULESET, 'prayer.q.sure').solid.en?.text).toBe('Sure, or other');
  });
});

describe('L6: a cannot entry always exists', () => {
  it('each check has exactly one ask entry, the one named in ruleset.cannot, and it is no inference', () => {
    expect(RULESET.cannot).toEqual({ food: 'food.cannot', prayer: 'prayer.cannot', qibla: 'qibla.cannot' });
    for (const check of CHECKS) {
      const asks = RULESET.entries.filter((entry) => entry.check === check && entry.kind === 'ask');
      expect(asks.map((entry) => entry.id)).toEqual([RULESET.cannot[check]]);
      expect(asks[0]?.basis).not.toBe('inference');
      expect(asks[0] === undefined || isBlocked(asks[0])).toBe(false);
    }
  });

  it('food.cannot holds no instruction to check and names no agency, in any line it can show', () => {
    const cannot = entryOf(RULESET, 'food.cannot');
    expect(cannot.rest).toBeNull();
    const lines = [...texts(cannot.key), ...texts(cannot.closing), ...REASONS.flatMap((reason) => texts(RULESET.reasons[reason]))];
    expect(lines).toHaveLength(2 * (2 + REASONS.length));
    for (const line of lines) {
      for (const word of ['check', 'semak', 'semaklah', 'periksa', 'periksalah', 'JAKIM', 'JAIN']) expect(hasWord(line, word), `${line} / ${word}`).toBe(false);
    }
  });
});

describe('L9, L15 and L17: words the app may not say', () => {
  it('L9: no key, rest or closing holds the whole word eat, makan, halal or haram', () => {
    for (const entry of EVERY_ENTRY) {
      for (const line of [...texts(entry.key), ...texts(entry.rest), ...texts(entry.closing)]) {
        for (const word of ['eat', 'makan', 'halal', 'haram']) expect(hasWord(line, word), `${entry.id}: ${line}`).toBe(false);
      }
    }
  });

  it('L9: "halal" appears only in the logo question, in evidence and in route labels', () => {
    const elsewhere = [
      ...EVERY_ENTRY.flatMap((entry) => authoredIn([entry.key, entry.rest, entry.closing, entry.maxim, entry.doNotAnswerWhen])),
      ...RULESET.questions.filter((question) => question.id !== 'food.q.logo').flatMap(authoredIn),
      ...authoredIn(RULESET.reasons),
    ];
    for (const line of elsewhere) expect(hasWord(line.text, 'halal'), line.text).toBe(false);
    for (const line of texts(questionOf(RULESET, 'food.q.logo').text)) expect(hasWord(line, 'halal')).toBe(true);
  });

  it('L15 and L17: no string of the file holds a digit, a percent sign, a degree sign or an em dash', () => {
    const all = authoredIn(RULESET);
    // At the least: a key for 12 entries, three lines for 6 questions and 4 reasons, each in two languages.
    expect(all.length).toBeGreaterThanOrEqual((12 + 6 * 3 + 4) * 2);
    // Built from their code points, so that this file holds neither sign.
    const signs = ['%', String.fromCharCode(0xb0), String.fromCharCode(0x2014)];
    for (const line of all) {
      expect(line.text, line.text).not.toMatch(/\p{Nd}/u);
      expect(signs.filter((sign) => line.text.includes(sign)), line.text).toEqual([]);
    }
    expect(JSON.stringify(RULESET).includes(String.fromCharCode(0x2014))).toBe(false);
  });
});

describe('L10, L11, L22 and L23: evidence, authorship, scripture and a route to a person', () => {
  it('L10: every entry and notice cites an https page that somebody read, and nothing is UNVERIFIED', () => {
    for (const entry of EVERY_ENTRY) {
      expect(entry.evidence.length, entry.id).toBeGreaterThanOrEqual(1);
      for (const item of entry.evidence) {
        expect(item.url, entry.id).toMatch(/^https:\/\/[a-z0-9.-]+\//);
        expect(['RAW', 'SUMMARY', 'FILE'], `${entry.id} ${item.short}`).toContain(item.how);
        expect(item.short.trim()).not.toBe('');
        expect(item.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      for (const route of entry.routes) expect(route.how, entry.id).not.toBe('UNVERIFIED');
    }
  });

  it('L11: every string names its author, and today every one is an unapproved draft', () => {
    for (const line of authoredIn(RULESET)) {
      expect(line.author.trim(), line.text).not.toBe('');
      expect(line.text.trim(), line.author).not.toBe('');
      expect(line.approvedBy, line.text).toBeNull();
    }
    for (const entry of EVERY_ENTRY) expect(entry.review).toEqual({ status: 'unreviewed', reviewer: null, date: null });
  });

  it('L22: a maxim line exists only as a copy from a named page that was read in full', () => {
    const withMaxim = RULESET.entries.filter((entry) => entry.maxim !== null);
    expect(withMaxim.map((entry) => [entry.id, entry.maxim?.maximBasis])).toEqual([
      ['food.real-doubt', 'source-states-it'],
      ['food.only-a-thought', 'inference'],
    ]);
    for (const entry of withMaxim) {
      for (const line of authoredIn(entry.maxim)) {
        expect(line.translationSource?.how, line.text).toBe('RAW');
        expect(line.translationSource?.url, line.text).toMatch(/^https:\/\//);
        expect(line.author.startsWith('ai:'), line.text).toBe(false);
      }
      expect(entry.maxim?.ar).not.toBeNull();
      expect(entry.evidence[entry.maxim?.evidence ?? -1], entry.id).toBeDefined();
    }
    // The Malay of E4 was written by the spec writer, so the language has no line (section 7.2).
    expect(entryOf(RULESET, 'food.only-a-thought').maxim?.short.ms).toBeNull();
    expect(entryOf(RULESET, 'food.only-a-thought').maxim?.full.ms).toBeNull();
  });

  it('L23: every ask entry and the handover notice has a route that somebody opened', () => {
    const needRoute = [...EVERY_ENTRY.filter((entry) => entry.kind === 'ask' && entry.check !== 'notice'), ...RULESET.notices.filter((notice) => notice.id === 'notice.handover')];
    expect(needRoute.map((entry) => entry.id)).toEqual(['food.cannot', 'prayer.cannot', 'qibla.cannot', 'notice.handover']);
    for (const entry of needRoute) {
      expect(entry.routes.some((route) => route.how === 'RAW'), entry.id).toBe(true);
      for (const route of entry.routes) {
        if (route.url !== null) expect(route.url).toMatch(/^https:\/\//);
        for (const lang of LANGS) expect(route.label[lang]?.text.trim() ?? '', entry.id).not.toBe('');
      }
    }
  });
});

describe('section 7 row by row', () => {
  /** Section 7.2, the heading of each entry: kind, school, basis, and its standing today. */
  const SPEC_ENTRIES = [
    ['food.listed-prohibited', 'stop', null, 'published-ruling', 'reaches'],
    ['food.real-doubt', 'stop', null, 'inference', 'blocked'],
    ['food.logo-seen', 'proceed', null, 'inference', 'blocked'],
    ['food.only-a-thought', 'proceed', null, 'inference', 'blocked'],
    ['food.cannot', 'ask', null, 'app', 'reaches'],
    ['prayer.doubt-after-salam', 'proceed', 'shafii', 'published-ruling', 'reaches'],
    ['prayer.cannot', 'ask', null, 'app', 'reaches'],
    ['qibla.estimate', 'proceed', null, 'app', 'reaches'],
    ['qibla.best-estimate', 'proceed', null, 'published-ruling', 'reaches'],
    ['qibla.cannot', 'ask', null, 'published-ruling', 'reaches'],
  ] as const;

  /** Section 7.3, the column `requires`. */
  const SPEC_REQUIRES = [
    ['food.q.listed', ['food.listed-prohibited']],
    ['food.q.logo', ['food.logo-seen']],
    ['food.q.doubt', ['food.real-doubt', 'food.only-a-thought']],
    ['prayer.q.finished', []],
    ['prayer.q.sure', ['prayer.doubt-after-salam']],
    ['qibla.q.tried', ['qibla.best-estimate']],
  ] as const;

  /** Section 5, the chip each verdict screen prints before " · draft": `evidence[0].short` (L12). */
  const SPEC_CHIPS = [
    ['food.listed-prohibited', 'Quran 2:173'],
    ['food.logo-seen', 'Al-Kafi 2048'],
    ['food.cannot', 'Al-Kafi 2048'],
    ['prayer.doubt-after-salam', 'Minhaj al-Talibin'],
    ['prayer.cannot', 'Mukhtasar Tuhfat al-Muhtaj'],
    ['qibla.estimate', 'Phone compass'],
    ['qibla.best-estimate', 'Irsyad Hukum 382'],
    ['qibla.cannot', 'Irsyad Hukum 382'],
    ['notice.handover', 'Irsyad Hukum 158'],
  ] as const;

  it('holds the ten entries in the order E1 to E10, each as its heading states it', () => {
    expect(RULESET.entries.map((entry) => entry.id)).toEqual(ENTRY_IDS);
    expect(RULESET.entries.map((entry) => [entry.id, entry.kind, entry.school, entry.basis, isBlocked(entry) ? 'blocked' : 'reaches'])).toEqual(SPEC_ENTRIES);
    for (const entry of RULESET.entries) expect(entry.check).toBe(ENTRY_CHECK[entry.id]);
  });

  it('holds the two notices as full entries of kind ask and basis app', () => {
    expect(RULESET.notices.map((notice) => [notice.id, notice.check, notice.kind, notice.basis, notice.school])).toEqual(
      NOTICE_IDS.map((id) => [id, 'notice', 'ask', 'app', null]),
    );
  });

  it('holds the six questions with the entries each one requires', () => {
    expect(RULESET.questions.map((question) => question.id)).toEqual(QUESTION_IDS);
    expect(RULESET.questions.map((question) => [question.id, question.requires])).toEqual(SPEC_REQUIRES);
  });

  it('rests only E8 on a proposal, and nothing on an unverified claim', () => {
    expect(EVERY_ENTRY.filter((entry) => entry.dependsOn.length > 0).map((entry) => [entry.id, entry.dependsOn])).toEqual([['qibla.estimate', ['PROPOSAL']]]);
  });

  it('puts the cited source of section 5 first in each evidence list', () => {
    for (const [id, short] of SPEC_CHIPS) {
      const entry = EVERY_ENTRY.find((candidate) => candidate.id === id);
      expect(entry?.evidence[0]?.short, id).toBe(short);
    }
    expect(entryOf(RULESET, 'qibla.estimate').evidence[0]?.shortMs).toBe('Kompas telefon');
  });

  it('carries the version of section 7.1 and a line for each of the four reasons', () => {
    expect(RULESET.version).toBe('2026.11.30-draft2');
    expect(Object.keys(RULESET.reasons).sort()).toEqual([...REASONS].sort());
  });

  it('labels every source and every route RAW, as section 7 does: an agent read each page in full', () => {
    for (const entry of EVERY_ENTRY) {
      for (const item of entry.evidence) expect(item.how, `${entry.id} ${item.short}`).toBe('RAW');
      for (const route of entry.routes) expect(route.how, entry.id).toBe('RAW');
    }
  });

  it('passes validateRuleset with nothing to report, at every stage of signing', () => {
    for (const ruleset of STAGES) expect(validateRuleset(ruleset)).toEqual([]);
  });
});
