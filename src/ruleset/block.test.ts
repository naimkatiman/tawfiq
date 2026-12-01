/**
 * Gate G06: the block rule (L5) and what it leaves standing today.
 *
 * The expected values are the ones the spec states: the truth table is law L5 written out,
 * the three blocked ids are the entries section 7.2 marks "Blocked", and the counts are the
 * sentence "Today 10 entries ship. 7 reach a user, 3 are blocked. Two notices also reach users."
 */
import { describe, expect, it } from 'vitest';
import { BASES, LANGS, isCannotDecision, type Basis, type CheckEntry, type Dependency, type EntryId, type Review } from '../contract';
import { decide, isBlocked, maximLine } from './decide';
import { RULESET, RULESET_FOR_USERS } from './ruleset';
import { stringsOf, unapprovedStrings } from './strings';
import { MODES, OBSERVATIONS, REVIEW, SEQUENCES, SIGNED, TODAY, entryOf, mark, signOffStages, withEntry, withNotice } from './support';
import { validateRuleset } from './validate';

/** Section 7.2: E2, E3 and E4 are marked "inference. Blocked." */
const BLOCKED_TODAY: readonly EntryId[] = ['food.real-doubt', 'food.logo-seen', 'food.only-a-thought'];

const UNREVIEWED: Review = { status: 'unreviewed', reviewer: null, date: null };

const standing = (basis: Basis, dependsOn: readonly Dependency[], review: Review): CheckEntry => ({
  ...entryOf(RULESET, 'food.listed-prohibited'),
  basis,
  dependsOn,
  review,
});

describe('isBlocked, law L5 as a truth table', () => {
  /** basis, dependsOn, blocked while unreviewed. A signature unblocks every row. */
  const TABLE: readonly (readonly [Basis, readonly Dependency[], boolean])[] = [
    ['inference', [], true],
    ['inference', ['PROPOSAL'], true],
    ['inference', ['UNVERIFIED'], true],
    // A published ruling that also rests on something of the project's own counts as inference.
    ['published-ruling', [], false],
    ['published-ruling', ['PROPOSAL'], true],
    ['published-ruling', ['UNVERIFIED'], true],
    ['published-ruling', ['PROPOSAL', 'UNVERIFIED'], true],
    // The app describing itself is not a ruling: an instrument setting does not block it.
    ['app', [], false],
    ['app', ['PROPOSAL'], false],
    ['app', ['UNVERIFIED'], false],
  ];

  it('covers every basis', () => {
    expect(new Set(TABLE.map(([basis]) => basis))).toEqual(new Set(BASES));
  });

  it.each(TABLE)('%s resting on %j is blocked while unreviewed: %s', (basis, dependsOn, blocked) => {
    expect(isBlocked(standing(basis, dependsOn, UNREVIEWED))).toBe(blocked);
    expect(isBlocked(standing(basis, dependsOn, SIGNED))).toBe(false);
  });
});

describe('the ruleset today', () => {
  it('blocks exactly the three inference entries of section 7.2', () => {
    expect(RULESET.entries.filter(isBlocked).map((entry) => entry.id)).toEqual(BLOCKED_TODAY);
    for (const id of BLOCKED_TODAY) expect(entryOf(RULESET, id).basis).toBe('inference');
  });

  it('blocks no notice: nothing stands between a notice and a user', () => {
    expect(RULESET.notices.filter(isBlocked)).toEqual([]);
  });

  it('holds 10 entries, of which 7 reach users and 3 are blocked, and 2 notices', () => {
    const blocked = RULESET.entries.filter(isBlocked).length;
    const reach = RULESET.entries.length - blocked;
    expect([RULESET.entries.length, reach, blocked, RULESET.notices.length]).toEqual([10, 7, 3, 2]);
    // The success marker of gate G06, built from the counts that were just checked.
    mark(`ruleset: ${RULESET.entries.length} entries, ${reach} reach users, ${blocked} blocked, ${RULESET.notices.length} notices`);
  });

  it('counts no string of a blocked entry among the strings a user can reach', () => {
    for (const unapproved of unapprovedStrings(RULESET)) {
      expect(BLOCKED_TODAY, unapproved.path).not.toContain(unapproved.owner);
    }
  });
});

describe('RULESET_FOR_USERS, what a build with no reviewer mode carries (L19)', () => {
  it('is the ruleset without the blocked entries, and is otherwise the same objects', () => {
    const unblocked = RULESET.entries.filter((entry) => !isBlocked(entry));
    expect(RULESET_FOR_USERS.entries).toHaveLength(unblocked.length);
    RULESET_FOR_USERS.entries.forEach((entry, i) => expect(entry).toBe(unblocked[i]));
    expect(RULESET_FOR_USERS.notices).toBe(RULESET.notices);
    expect(RULESET_FOR_USERS.questions).toBe(RULESET.questions);
    expect(RULESET_FOR_USERS.reasons).toBe(RULESET.reasons);
    expect(RULESET_FOR_USERS.cannot).toBe(RULESET.cannot);
    // The version is part of every food doubt key, so a seal holds across both.
    expect(RULESET_FOR_USERS.version).toBe(RULESET.version);
  });

  it('holds no string of a blocked entry that is not also a string a user can reach', () => {
    const carried = JSON.stringify(RULESET_FOR_USERS);
    const reached = new Set(stringsOf(RULESET).filter((item) => item.reaches).map((item) => item.authored.text));
    const withheld = stringsOf(RULESET).filter((item) => !item.reaches && !reached.has(item.authored.text));
    expect(withheld.filter((item) => BLOCKED_TODAY.some((id) => id === item.owner)).length).toBeGreaterThan(0);
    for (const item of withheld.filter((candidate) => BLOCKED_TODAY.some((id) => id === candidate.owner))) {
      expect(carried, item.path).not.toContain(JSON.stringify(item.authored.text));
    }
  });

  it('gives every user the decision the full ruleset gives, on every observation and sequence', () => {
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        expect(decide(observation, answers, RULESET_FOR_USERS, TODAY)).toStrictEqual(decide(observation, answers, RULESET, TODAY));
      }
    }
  });
});

describe('decide under the block rule', () => {
  it('never returns a blocked entry, and never a preview, without review', () => {
    for (const ruleset of signOffStages(RULESET)) {
      for (const observation of OBSERVATIONS) {
        for (const answers of SEQUENCES) {
          const decision = decide(observation, answers, ruleset, TODAY);
          if (decision.type !== 'verdict') continue;
          expect(isBlocked(entryOf(ruleset, decision.entryId)), decision.entryId).toBe(false);
          expect(decision.preview).toBe(false);
        }
      }
    }
  });

  it('goes through every stage of signing: none, each alone, each pair, all three', () => {
    expect(signOffStages(RULESET)).toHaveLength(2 ** BLOCKED_TODAY.length);
  });

  it('blocks nothing in review, and marks as a preview exactly what is blocked', () => {
    const previewed = new Set<EntryId>();
    for (const observation of OBSERVATIONS) {
      for (const answers of SEQUENCES) {
        const decision = decide(observation, answers, RULESET, REVIEW);
        if (decision.type !== 'verdict') continue;
        expect(decision.preview, decision.entryId).toBe(isBlocked(entryOf(RULESET, decision.entryId)));
        expect(decision.blockedEntryId).toBeUndefined();
        if (decision.preview) previewed.add(decision.entryId);
      }
    }
    expect([...previewed].sort()).toEqual([...BLOCKED_TODAY].sort());
  });

  it('names a withheld entry only on a cannot entry with the reason pending', () => {
    const blockedEstimate = withEntry(RULESET, 'qibla.best-estimate', (entry) => ({ ...entry, dependsOn: ['PROPOSAL'] }));
    const loose = { ...blockedEstimate, questions: blockedEstimate.questions.map((question) => ({ ...question, requires: [] })) };
    let named = 0;
    for (const ruleset of [RULESET, blockedEstimate, loose]) {
      for (const observation of OBSERVATIONS) {
        for (const answers of SEQUENCES) {
          for (const opts of MODES) {
            const decision = decide(observation, answers, ruleset, opts);
            if (decision.type !== 'verdict' || decision.blockedEntryId === undefined) continue;
            named += 1;
            expect(isCannotDecision(decision)).toBe(true);
            expect(decision.reason).toBe('pending');
            expect(opts.review).toBe(false);
            expect(isBlocked(entryOf(ruleset, decision.blockedEntryId))).toBe(true);
          }
        }
      }
    }
    expect(named).toBeGreaterThan(0);
  });
});

describe('validateRuleset on the block rule', () => {
  it('passes the ruleset as it ships', () => {
    expect(validateRuleset(RULESET)).toEqual([]);
  });

  it('fails when an entry that reaches users rests on something UNVERIFIED', () => {
    const resting = withEntry(RULESET, 'qibla.estimate', (entry) => ({ ...entry, dependsOn: ['PROPOSAL', 'UNVERIFIED'] }));
    expect(isBlocked(entryOf(resting, 'qibla.estimate'))).toBe(false);
    expect(validateRuleset(resting).filter((problem) => problem.startsWith('L5 qibla.estimate'))).toHaveLength(1);
  });

  it('fails for a signed entry that rests on something UNVERIFIED, because a signature makes it reach users', () => {
    const signed = withEntry(RULESET, 'food.real-doubt', (entry) => ({ ...entry, dependsOn: ['UNVERIFIED'], review: SIGNED }));
    expect(validateRuleset(signed).some((problem) => problem.startsWith('L5 food.real-doubt'))).toBe(true);
  });

  it('does not fail for a blocked entry that rests on something UNVERIFIED: no user reaches it', () => {
    const blocked = withEntry(RULESET, 'food.real-doubt', (entry) => ({ ...entry, dependsOn: ['UNVERIFIED'] }));
    expect(validateRuleset(blocked).filter((problem) => problem.startsWith('L5'))).toEqual([]);
  });

  it('fails for a notice the block rule would withhold, since decide never stands in front of a notice', () => {
    const inferred = withNotice(RULESET, 'notice.handover', (notice) => ({ ...notice, basis: 'inference' }));
    expect(validateRuleset(inferred).some((problem) => problem.startsWith('L5 notice.handover'))).toBe(true);
  });
});

describe('maximLine: what a screen may show of a maxim', () => {
  it('never shows a maxim whose pairing with the entry is the inference of this project', () => {
    const thought = entryOf(RULESET, 'food.only-a-thought');
    expect(thought.maxim?.maximBasis).toBe('inference');
    expect(thought.maxim?.short.en).not.toBeNull();
    for (const lang of LANGS) {
      for (const form of ['short', 'full'] as const) expect(maximLine(thought, lang, form)).toBeNull();
    }
    const stated = { ...thought, maxim: thought.maxim === null ? null : { ...thought.maxim, maximBasis: 'source-states-it' as const } };
    expect(maximLine(stated, 'en', 'short')?.text).toBe(thought.maxim?.short.en?.text);
    // No Malay rendering was copied from a named page, so that language has no line.
    expect(maximLine(stated, 'ms', 'short')).toBeNull();
  });

  it('shows a maxim the source states, in each language that has a copied line', () => {
    const doubt = entryOf(RULESET, 'food.real-doubt');
    for (const lang of LANGS) {
      for (const form of ['short', 'full'] as const) {
        expect(maximLine(doubt, lang, form)).toBe(doubt.maxim?.[form][lang]);
        expect(maximLine(doubt, lang, form)).not.toBeNull();
      }
    }
  });

  it('shows nothing for an entry with no maxim', () => {
    for (const entry of RULESET.entries.filter((candidate) => candidate.maxim === null)) {
      for (const lang of LANGS) expect(maximLine(entry, lang, 'short')).toBeNull();
    }
  });

  it('shows no line that the project wrote itself or that was not read in full (L22)', () => {
    const doubt = entryOf(RULESET, 'food.real-doubt');
    const line = doubt.maxim?.short.en;
    if (doubt.maxim === null || line === null || line === undefined) throw new Error('E2 has an English maxim line');
    const variants = [
      { ...line, author: 'ai:spec-writer' },
      { ...line, translationSource: undefined },
      { ...line, translationSource: { url: 'https://sunnah.com/tirmidhi:2518', how: 'SUMMARY' as const } },
    ];
    for (const variant of variants) {
      const edited = { ...doubt, maxim: { ...doubt.maxim, short: { ...doubt.maxim.short, en: variant } } };
      expect(maximLine(edited, 'en', 'short')).toBeNull();
      expect(maximLine(edited, 'ms', 'short')).not.toBeNull();
    }
  });
});
