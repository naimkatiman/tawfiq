/**
 * `validateRuleset` one law at a time: the shipped ruleset has nothing to report, and each
 * edit below breaks exactly one thing and has to be reported under the law it breaks.
 * The block rule (L5) is in `block.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Authored, CheckEntry, Evidence, L10n, Question, Route, Ruleset } from '../contract';
import { RULESET } from './ruleset';
import { stringsOf, unapprovedStrings } from './strings';
import { SIGNED, authoredIn, entryOf, frozen, noticeOf, signOff, withEntry, withNotice, withQuestion, withoutEntry } from './support';
import { validateRuleset } from './validate';

/** Built from its code point, so that this file holds no em dash. */
const EM_DASH = String.fromCharCode(0x2014);

const say = (text: string): Authored => ({ text, author: 'ai:test', approvedBy: null });
const line = (en: string, ms: string = en): L10n => ({ en: say(en), ms: say(ms) });

/** The problems an edited ruleset reports under one law, for one owner. */
const problems = (ruleset: Ruleset, prefix: string): readonly string[] => validateRuleset(ruleset).filter((problem) => problem.startsWith(prefix));

const edited = (id: CheckEntry['id'], patch: Partial<CheckEntry>): Ruleset => withEntry(RULESET, id, (entry) => ({ ...entry, ...patch }));

const evidenceOf = (id: CheckEntry['id']): Evidence => {
  const first = entryOf(RULESET, id).evidence[0];
  if (first === undefined) throw new Error(`${id} cites nothing`);
  return first;
};

describe('the shipped ruleset', () => {
  it('has nothing to report, and validating it changes nothing', () => {
    const copy = frozen(structuredClone(RULESET));
    expect(validateRuleset(copy)).toEqual([]);
    expect(copy).toEqual(RULESET);
  });

  it('reports each problem once, as a sentence that starts with the law and the place', () => {
    const broken = edited('food.cannot', { evidence: [] });
    const found = validateRuleset(broken);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^L10 food\.cannot: /);
  });
});

describe('shape: the file holds what section 7 lists, once each', () => {
  it('reports a missing entry, a doubled entry and a missing question', () => {
    expect(problems(withoutEntry(RULESET, 'qibla.estimate'), 'shape entries')).not.toEqual([]);
    expect(problems({ ...RULESET, entries: [...RULESET.entries, entryOf(RULESET, 'food.cannot')] }, 'shape entries')).not.toEqual([]);
    expect(problems({ ...RULESET, questions: RULESET.questions.slice(1) }, 'shape questions')).not.toEqual([]);
    expect(problems({ ...RULESET, notices: [] }, 'shape notices')).not.toEqual([]);
  });

  it('reports an entry or a question filed under a check its id does not name', () => {
    const misfiled = { ...entryOf(RULESET, 'food.cannot'), check: 'prayer' } as unknown as CheckEntry;
    expect(problems(withEntry(RULESET, 'food.cannot', () => misfiled), 'shape food.cannot')).not.toEqual([]);
    const crossed = withQuestion(RULESET, 'qibla.q.tried', (question) => ({ ...question, check: 'food' }) as Question);
    expect(problems(crossed, 'shape qibla.q.tried')).not.toEqual([]);
  });

  it('reports an empty version', () => {
    expect(problems({ ...RULESET, version: ' ' }, 'shape version')).toHaveLength(1);
  });

  it('reports a line that is missing in one interface language', () => {
    const key = entryOf(RULESET, 'food.cannot').key;
    expect(problems(edited('food.cannot', { key: { ...key, ms: null } }), 'shape food.cannot')).toHaveLength(1);
    const asked = withQuestion(RULESET, 'prayer.q.sure', (question) => ({ ...question, hollow: { ...question.hollow, en: null } }));
    expect(problems(asked, 'shape prayer.q.sure')).toHaveLength(1);
    const reasons = { ...RULESET.reasons, pending: { ...RULESET.reasons.pending, ms: null } };
    expect(problems({ ...RULESET, reasons }, 'shape reasons')).toHaveLength(1);
  });

  it('reports a slot where no record data or clock time belongs, and a sealed line that lost its slot', () => {
    expect(problems(edited('food.cannot', { key: line('Not answered for {item}.') }), 'shape food.cannot')).not.toEqual([]);
    expect(problems(edited('qibla.cannot', { closing: line('Asked at {time}.') }), 'shape qibla.cannot')).not.toEqual([]);
    const lost = withNotice(RULESET, 'notice.sealed', (notice) => ({ ...notice, closing: line('Answered earlier.') }));
    expect(problems(lost, 'shape notice.sealed')).not.toEqual([]);
    const twice = withQuestion(RULESET, 'food.q.listed', (question) => ({ ...question, text: line('Record lists {item} and {item}?') }));
    expect(problems(twice, 'shape food.q.listed')).not.toEqual([]);
    const none = withQuestion(RULESET, 'food.q.listed', (question) => ({ ...question, text: line('Record lists it?') }));
    expect(problems(none, 'shape food.q.listed')).not.toEqual([]);
  });

  it('reports a maxim that points at no evidence item', () => {
    const doubt = entryOf(RULESET, 'food.real-doubt');
    if (doubt.maxim === null) throw new Error('E2 has a maxim');
    expect(problems(edited('food.real-doubt', { maxim: { ...doubt.maxim, evidence: 3 } }), 'shape food.real-doubt')).toHaveLength(1);
    expect(problems(edited('food.real-doubt', { maxim: { ...doubt.maxim, evidence: 2 } }), 'shape food.real-doubt')).toEqual([]);
  });
});

describe('L6 and L7', () => {
  it('reports a second ask entry in one check, and a check with none', () => {
    expect(problems(edited('qibla.estimate', { kind: 'ask' }), 'L6 qibla')).toHaveLength(1);
    expect(problems(edited('prayer.cannot', { kind: 'proceed' }), 'L6 prayer')).not.toEqual([]);
  });

  it('reports a cannot entry that is an inference, and a cannot table that names another entry', () => {
    expect(problems(edited('prayer.cannot', { basis: 'inference' }), 'L6 prayer')).not.toEqual([]);
    const crossed = { ...RULESET, cannot: { ...RULESET.cannot, food: 'food.logo-seen' } } as unknown as Ruleset;
    expect(problems(crossed, 'L6 food')).not.toEqual([]);
  });

  it('reports the retired line "Check the pack. Or ask JAKIM." on food.cannot, in either language', () => {
    expect(problems(edited('food.cannot', { closing: line('Check the pack.', 'Status produk ditentukan badan pensijilan.') }), 'L6 food.cannot')).toHaveLength(1);
    expect(problems(edited('food.cannot', { closing: line('Product status is a certifier\'s call.', 'Semak bungkusan.') }), 'L6 food.cannot')).toHaveLength(1);
    expect(problems(edited('food.cannot', { key: line('Or ask JAKIM.', 'Belum dijawab.') }), 'L6 food.cannot')).toHaveLength(1);
    const reasons = { ...RULESET.reasons, norecord: line('Not on record. Ask JAIN.', 'Tiada dalam rekod.') };
    expect(problems({ ...RULESET, reasons }, 'L6 food.cannot')).toHaveLength(1);
  });

  it('does not take "disemak" or "semakan" for an instruction to check', () => {
    expect(RULESET.reasons.nolookup.ms?.text).toBe('Tidak dapat disemak.');
    expect(RULESET.reasons.pending.ms?.text).toBe('Jawapan ini menunggu semakan.');
    expect(problems(RULESET, 'L6')).toEqual([]);
  });

  it('reports a redo entry', () => {
    expect(problems(edited('qibla.best-estimate', { kind: 'redo' }), 'L7 qibla.best-estimate')).toHaveLength(1);
  });
});

describe('L9: words the app may not say', () => {
  it.each(['Eat it.', 'Ini HALAL.', 'It is haram.', 'Boleh makan.'])('reports %j in a key, a rest or a closing', (text) => {
    expect(problems(edited('qibla.cannot', { key: line(text) }), 'L9 qibla.cannot')).not.toEqual([]);
    expect(problems(edited('qibla.cannot', { rest: line('here first.', text) }), 'L9 qibla.cannot')).toHaveLength(1);
    expect(problems(withNotice(RULESET, 'notice.sealed', (notice) => ({ ...notice, key: line(text) })), 'L9 notice.sealed')).not.toEqual([]);
  });

  it('reads whole words only: "Makanan", "great" and "neat" pass', () => {
    expect(problems(edited('qibla.cannot', { key: line('A great, neat answer.', 'Makanan.') }), 'L9')).toEqual([]);
  });

  it('reports "halal" in any question but the logo question, and in a reason or a limit', () => {
    const asked = withQuestion(RULESET, 'food.q.doubt', (question) => ({ ...question, solid: line('Not halal') }));
    expect(problems(asked, 'L9 food.q.doubt')).toHaveLength(2);
    expect(problems({ ...RULESET, reasons: { ...RULESET.reasons, pending: line('Halal status awaits review.') } }, 'L9 reasons')).not.toEqual([]);
    expect(problems(edited('food.listed-prohibited', { doNotAnswerWhen: [line('The pack is halal.')] }), 'L9 food.listed-prohibited')).not.toEqual([]);
    expect(problems(RULESET, 'L9')).toEqual([]);
  });
});

describe('L10: evidence', () => {
  it('reports an entry that cites nothing, a page that is not https and a source nobody opened', () => {
    const first = evidenceOf('qibla.cannot');
    expect(problems(edited('qibla.cannot', { evidence: [] }), 'L10 qibla.cannot')).toHaveLength(1);
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, url: 'http://www.muftiwp.gov.my/' }] }), 'L10 qibla.cannot')).not.toEqual([]);
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, how: 'UNVERIFIED' }] }), 'L10 qibla.cannot')).not.toEqual([]);
    expect(problems(edited('qibla.cannot', { evidence: [first, { ...first, how: 'UNVERIFIED' }] }), 'L10 qibla.cannot')).toHaveLength(1);
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, short: '' }] }), 'L10 qibla.cannot')).toHaveLength(1);
    expect(problems(withNotice(RULESET, 'notice.sealed', (notice) => ({ ...notice, evidence: [] })), 'L10 notice.sealed')).toHaveLength(1);
  });

  it('accepts a source read in summary or carried from a file', () => {
    const first = evidenceOf('qibla.cannot');
    for (const how of ['SUMMARY', 'FILE'] as const) expect(problems(edited('qibla.cannot', { evidence: [{ ...first, how }] }), 'L10')).toEqual([]);
  });

  it('reports a source or a route with no date, and a quotation that does not state its language', () => {
    const first = evidenceOf('qibla.cannot');
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, checked: 'last week' }] }), 'L10 qibla.cannot')).toHaveLength(1);
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, quote: 'Lihat' }] }), 'shape qibla.cannot')).toHaveLength(1);
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, quoteLang: 'ms' }] }), 'shape qibla.cannot')).toHaveLength(1);
    expect(problems(edited('qibla.cannot', { evidence: [{ ...first, quote: 'Lihat', quoteLang: 'ms' }] }), 'shape')).toEqual([]);
    const route = entryOf(RULESET, 'qibla.cannot').routes[0];
    if (route === undefined) throw new Error('E10 has a route');
    expect(problems(edited('qibla.cannot', { routes: [{ ...route, checked: '' }] }), 'L23 qibla.cannot')).toHaveLength(1);
  });
});

describe('L11 and L17: authorship and the em dash', () => {
  it('reports a string with no author, an empty string and an approval by an agent', () => {
    expect(problems(edited('food.cannot', { key: { en: { text: 'Not answered yet.', author: ' ', approvedBy: null }, ms: say('Belum dijawab.') } }), 'L11 food.cannot')).toHaveLength(1);
    expect(problems(edited('food.cannot', { key: line(' ', 'Belum dijawab.') }), 'L11 food.cannot')).toHaveLength(1);
    const selfApproved: Authored = { text: 'Not answered yet.', author: 'ai:spec-writer', approvedBy: 'ai:spec-reviser' };
    expect(problems(edited('food.cannot', { key: { en: selfApproved, ms: say('Belum dijawab.') } }), 'L11 food.cannot')).toHaveLength(1);
    const approved: Authored = { ...selfApproved, approvedBy: 'A named reviewer' };
    expect(problems(edited('food.cannot', { key: { en: approved, ms: say('Belum dijawab.') } }), 'L11')).toEqual([]);
  });

  it('reports a review signed by an agent or by nobody', () => {
    expect(problems(edited('food.real-doubt', { review: { ...SIGNED, reviewer: 'ai:trust-reviewer' } }), 'L11 food.real-doubt')).toHaveLength(1);
    expect(problems(edited('food.real-doubt', { review: { ...SIGNED, reviewer: '' } }), 'L11 food.real-doubt')).toHaveLength(1);
    expect(problems(signOff(RULESET, ['food.real-doubt']), 'L11')).toEqual([]);
  });

  it('reports an em dash in any string', () => {
    expect(problems(edited('food.cannot', { key: line(`Not answered ${EM_DASH} yet.`) }), 'L17 food.cannot')).toHaveLength(2);
    expect(problems(withQuestion(RULESET, 'qibla.q.tried', (question) => ({ ...question, hollow: line(`Not${EM_DASH}yet`) })), 'L17 qibla.q.tried')).toHaveLength(2);
  });
});

describe('L20: no question that leads nowhere', () => {
  it('reports a question that does not require an entry one of its answers gives', () => {
    const halfSigned = signOff(RULESET, ['food.real-doubt']);
    expect(problems(halfSigned, 'L20')).toEqual([]);
    const loose = withQuestion(halfSigned, 'food.q.doubt', (question) => ({ ...question, requires: ['food.real-doubt'] }));
    expect(problems(loose, 'L20 food.q.doubt')).not.toEqual([]);
  });

  it('reports it while the entries are still blocked, before any signature could expose it', () => {
    const loose = withQuestion(RULESET, 'qibla.q.tried', (question) => ({ ...question, requires: [] }));
    expect(problems(loose, 'L20 qibla.q.tried')).toHaveLength(1);
    const looseDoubt = withQuestion(RULESET, 'food.q.doubt', (question) => ({ ...question, requires: ['food.only-a-thought'] }));
    expect(problems(looseDoubt, 'L20 food.q.doubt')).toHaveLength(1);
  });

  it('accepts a question that requires more than its answers give: that only holds the question back', () => {
    const cautious = withQuestion(RULESET, 'prayer.q.finished', (question) => ({ ...question, requires: ['prayer.doubt-after-salam'] }));
    expect(problems(cautious, 'L20')).toEqual([]);
  });

  it('reports a requirement on an entry of another check or on an entry the file does not hold', () => {
    const crossed = withQuestion(RULESET, 'qibla.q.tried', (question) => ({ ...question, requires: ['qibla.best-estimate', 'food.logo-seen'] }));
    expect(problems(crossed, 'L20 qibla.q.tried')).not.toEqual([]);
    expect(problems(withoutEntry(RULESET, 'qibla.best-estimate'), 'L20 qibla.q.tried')).not.toEqual([]);
  });
});

describe('L22 and L23: scripture and routes', () => {
  const doubt = entryOf(RULESET, 'food.real-doubt');
  const maxim = doubt.maxim;
  const copied = maxim?.short.en;
  if (maxim === null || copied === null || copied === undefined) throw new Error('E2 has an English maxim line');
  const withShort = (en: Authored): Ruleset => edited('food.real-doubt', { maxim: { ...maxim, short: { ...maxim.short, en } } });

  it('reports a maxim line an agent wrote, one with no named page, and one that was not read in full', () => {
    expect(problems(withShort({ ...copied, author: 'ai:spec-writer' }), 'L22 food.real-doubt')).toHaveLength(1);
    expect(problems(withShort({ text: copied.text, author: copied.author, approvedBy: null }), 'L22 food.real-doubt')).toHaveLength(1);
    expect(problems(withShort({ ...copied, translationSource: { url: 'https://sunnah.com/tirmidhi:2518', how: 'SUMMARY' } }), 'L22 food.real-doubt')).toHaveLength(1);
    expect(problems(withShort({ ...copied, translationSource: { url: 'http://sunnah.com/tirmidhi:2518', how: 'RAW' } }), 'L22 food.real-doubt')).toHaveLength(1);
    expect(problems(withShort(copied), 'L22')).toEqual([]);
  });

  it('accepts a language with no maxim line at all', () => {
    expect(problems(edited('food.real-doubt', { maxim: { ...maxim, short: { ...maxim.short, ms: null }, full: { ...maxim.full, ms: null } } }), 'L22')).toEqual([]);
  });

  it('reports an ask entry or a handover notice with no route that somebody opened', () => {
    const route = entryOf(RULESET, 'prayer.cannot').routes[0];
    if (route === undefined) throw new Error('E7 has a route');
    const carried: Route = { ...route, how: 'FILE' };
    expect(problems(edited('prayer.cannot', { routes: [] }), 'L23 prayer.cannot')).toHaveLength(1);
    expect(problems(edited('prayer.cannot', { routes: [carried] }), 'L23 prayer.cannot')).toHaveLength(1);
    expect(problems(edited('prayer.cannot', { routes: [carried, route] }), 'L23')).toEqual([]);
    expect(problems(withNotice(RULESET, 'notice.handover', (notice) => ({ ...notice, routes: [] })), 'L23 notice.handover')).toHaveLength(1);
  });

  it('reports a route address that is not https, and a route nobody opened', () => {
    const route = entryOf(RULESET, 'prayer.cannot').routes[0];
    if (route === undefined) throw new Error('E7 has a route');
    expect(problems(edited('prayer.cannot', { routes: [route, { ...route, url: 'http://efatwa.muftiwp.gov.my/' }] }), 'L23 prayer.cannot')).toHaveLength(1);
    expect(problems(edited('prayer.cannot', { routes: [route, { ...route, how: 'UNVERIFIED' }] }), 'L23 prayer.cannot')).toHaveLength(1);
    expect(problems(edited('qibla.estimate', { routes: [{ ...route, how: 'UNVERIFIED' }] }), 'L23 qibla.estimate')).toHaveLength(1);
  });
});

describe('stringsOf: every authored string of the file, with whether a user can reach it', () => {
  // `authoredIn` finds strings by shape, with no list of fields, so a field the walker forgot shows up as a difference.
  it('lists each one exactly once, under a path of its own', () => {
    const listed = stringsOf(RULESET);
    expect(listed.map((item) => item.authored.text).sort()).toEqual(authoredIn(RULESET).map((item) => item.text).sort());
    expect(new Set(listed.map((item) => item.path)).size).toBe(listed.length);
  });

  it('marks as reached the strings of unblocked entries, notices, askable questions and reasons', () => {
    const reached = new Set(stringsOf(RULESET).filter((item) => item.reaches).map((item) => item.owner));
    expect([...reached].sort()).toEqual(
      [
        'food.listed-prohibited', 'food.cannot', 'prayer.doubt-after-salam', 'prayer.cannot', 'qibla.estimate', 'qibla.best-estimate', 'qibla.cannot',
        'notice.sealed', 'notice.handover', 'food.q.listed', 'prayer.q.finished', 'prayer.q.sure', 'qibla.q.tried', 'reasons',
      ].sort(),
    );
  });

  it('reaches the strings of an entry once it is signed, its copied maxim lines included', () => {
    const signed = signOff(RULESET, ['food.real-doubt', 'food.only-a-thought']);
    const reached = stringsOf(signed).filter((item) => item.reaches).map((item) => item.path);
    expect(reached).toContain('food.real-doubt.key.en');
    expect(reached).toContain('food.real-doubt.maxim.short.ms');
    expect(reached).toContain('food.q.doubt.text.en');
    // E4's maxim is the project's own pairing, so its line is never shown and never reached (L5).
    expect(reached).toContain('food.only-a-thought.key.en');
    expect(reached.filter((path) => path.startsWith('food.only-a-thought.maxim'))).toEqual([]);
    expect(reached.filter((path) => path.startsWith('food.logo-seen'))).toEqual([]);
  });
});

describe('unapprovedStrings: what gate G21 counts', () => {
  const approve = (authored: Authored): Authored => ({ ...authored, approvedBy: 'A named reviewer' });
  const approveLine = (value: L10n): L10n => ({ en: value.en === null ? null : approve(value.en), ms: value.ms === null ? null : approve(value.ms) });

  it('counts every reached string today, since no human has approved any', () => {
    const reached = stringsOf(RULESET).filter((item) => item.reaches);
    expect(unapprovedStrings(RULESET)).toEqual(reached);
    expect(reached.length).toBeGreaterThan(0);
  });

  it('stops counting a string once a named human approves it', () => {
    const before = unapprovedStrings(RULESET).map((item) => item.path);
    const after = unapprovedStrings(edited('food.cannot', { key: approveLine(entryOf(RULESET, 'food.cannot').key) })).map((item) => item.path);
    expect(before.filter((path) => !after.includes(path))).toEqual(['food.cannot.key.en', 'food.cannot.key.ms']);
  });

  it('counts the strings of a notice and of a reason', () => {
    const paths = unapprovedStrings(RULESET).map((item) => item.path);
    expect(paths).toContain('notice.handover.rest.ms');
    expect(paths).toContain('reasons.pending.en');
    expect(paths).toContain(`notice.sealed.route.0.en`);
    expect(noticeOf(RULESET, 'notice.sealed').routes.length).toBeGreaterThan(0);
  });
});
