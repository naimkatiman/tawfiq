/**
 * The ruleset file against the written spec, character for character.
 *
 * Nobody on this project may write, improve or translate a religious string: each one is
 * copied from section 5 or section 7 of the build spec. This test reads the spec itself and
 * looks for every string of the ruleset in it, inside the quotation marks the spec puts
 * around it. A typo, a "small improvement" or a string that came from somewhere else fails
 * here. It also fails when the spec is not in the checkout: then nothing vouches for the text.
 */
import { describe, expect, it } from 'vitest';
import { LANGS, REASONS, TIME_SLOT, type Entry, type L10n, type Lang } from '../contract';
import { RULESET, RULESET_FOR_USERS } from './ruleset';

const SPEC_PATH = '../../docs/plans/2026-11-30-tawfiq-v1-spec.md';
const found = import.meta.glob<string>('../../docs/plans/2026-11-30-tawfiq-v1-spec.md', { query: '?raw', import: 'default', eager: true });
const SPEC = Object.values(found)[0] ?? '';

/** The clock time the spec prints in its two sealed lines (S07). */
const SPEC_TIME: Readonly<Record<Lang, string>> = { en: '4:41 pm', ms: '4:41 petang' };

const EVERY_ENTRY: readonly Entry[] = [...RULESET.entries, ...RULESET.notices];

const quoted = (text: string): string => `"${text}"`;

/** Each language of a line as the spec would print it, with the place it came from. */
const lines = (where: string, line: L10n | null): readonly (readonly [string, string])[] =>
  line === null
    ? []
    : LANGS.flatMap((lang) => {
        const authored = line[lang];
        return authored === null ? [] : [[`${where}.${lang}`, authored.text.replace(TIME_SLOT, SPEC_TIME[lang])] as const];
      });

/** The spec writes a limit as a clause in a list, and annotates some with a source in brackets. */
const withoutBrackets = (text: string): string => text.replace(/\s*\([^)]*\)/g, '');
const asClause = (sentence: string): string => {
  const bare = withoutBrackets(sentence).replace(/\.$/, '');
  return bare.charAt(0).toLowerCase() + bare.slice(1);
};

describe('the build spec', () => {
  it('is in the checkout, where this test can read it', () => {
    expect(SPEC.length, `Expected the spec at ${SPEC_PATH}`).toBeGreaterThan(0);
    expect(SPEC).toContain('### 7.2 Entries');
  });
});

describe('fixed text (L8)', () => {
  const everyObject = (value: unknown): readonly object[] =>
    typeof value !== 'object' || value === null ? [] : [value, ...Object.values(value).flatMap(everyObject)];

  it('is frozen all the way down, in both exports', () => {
    for (const ruleset of [RULESET, RULESET_FOR_USERS]) {
      const objects = everyObject(ruleset);
      expect(objects.length).toBeGreaterThan(0);
      expect(objects.filter((value) => !Object.isFrozen(value))).toEqual([]);
    }
  });

  it('refuses a write to a verdict line at run time', () => {
    const key = RULESET.entries[0]?.key.en as { text: string } | null | undefined;
    expect(() => {
      if (key) key.text = 'Carry on.';
    }).toThrowError(TypeError);
    expect(RULESET.entries[0]?.key.en?.text).toBe('Leave it.');
  });
});

/**
 * The same strings a second time, typed from the screen list of section 5 and the table of
 * section 7.3. The search above proves a string is in the spec. This proves it sits in the
 * right field: a key swapped with its rest, or a hollow label swapped with a solid one, would
 * still be found in the spec and would invert what a person is told.
 */
describe('each line sits in the field the spec gives it', () => {
  type Pair = readonly [en: string, ms: string];
  const pair = (line: L10n | null): Pair | null => (line === null ? null : [line.en?.text ?? '', line.ms?.text ?? '']);

  /** Key, rest, closing. Null where the spec gives the entry no such line. */
  const SPEC_LINES: readonly (readonly [string, Pair, Pair | null, Pair | null])[] = [
    ['food.listed-prohibited', ['Leave it.', 'Tinggalkan.'], ['Choose another.', 'Pilih yang lain.'], ['It is listed on your pack.', 'Ia tertulis pada bungkusan anda.']],
    ['food.real-doubt', ['Leave it.', 'Tinggalkan.'], ['Choose another.', 'Pilih yang lain.'], null],
    ['food.logo-seen', ['Logo seen.', 'Logo ada.'], ['The certifier vouches.', 'Pensijil yang menjamin.'], ['This app has not checked the logo.', 'Aplikasi ini tidak menyemak logo itu.']],
    ['food.only-a-thought', ['Carry on.', 'Teruskan.'], ['A whisper is not a doubt.', 'Was-was bukan syak.'], null],
    ['food.cannot', ['Not answered yet.', 'Belum dijawab.'], null, ["Product status is a certifier's call.", 'Status produk ditentukan badan pensijilan.']],
    ['prayer.doubt-after-salam', ['Prayer is done.', 'Solat sudah selesai.'], ['Do not repeat.', 'Jangan ulang.'], null],
    ['prayer.cannot', ['Ask in person.', 'Tanya secara bersemuka.'], ['Your local imam or ustaz.', 'Imam atau ustaz setempat.'], ['The app does not answer this.', 'Aplikasi ini tidak menjawab hal ini.']],
    ['qibla.estimate', ['About this way.', 'Lebih kurang ke sini.'], ['A phone estimate.', 'Anggaran telefon.'], ['A phone compass can be off.', 'Kompas telefon boleh tersasar.']],
    ['qibla.best-estimate', ['Pray', 'Solatlah'], ['toward your best estimate.', 'ke arah anggaran terbaik anda.'], null],
    ['qibla.cannot', ['Ask someone', 'Tanya orang'], ['here first.', 'di sini dahulu.'], ['A sure informant outranks an estimate.', 'Pemberitahu yang yakin mengatasi anggaran.']],
    // S07. The clock time is a slot: the food key line, then the time-window line.
    ['notice.sealed', ['Already answered.', 'Sudah dijawab.'], ['{time}. Nothing has changed.', '{time}. Tiada yang berubah.'], ['Answered at {time}.', 'Dijawab pada {time}.']],
    [
      'notice.handover',
      ['The app has answered this several times today.', 'Aplikasi sudah menjawab hal ini beberapa kali hari ini.'],
      [
        'Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help.',
        'Ulama menasihatkan supaya lintasan itu diabaikan. Jika was-was mengambil lebih sejam sehari, pakar klinikal yang merawat OCD boleh membantu.',
      ],
      null,
    ],
  ];

  /** Question, hollow ring, solid disc. */
  const SPEC_QUESTIONS: readonly (readonly [string, Pair, Pair, Pair])[] = [
    ['food.q.listed', ['Record lists {item}. On your pack?', 'Rekod menyenaraikan {item}. Ada pada bungkusan anda?'], ['Not there', 'Tiada'], ['I see it', 'Saya nampak']],
    ['food.q.logo', ['Halal logo on your pack?', 'Ada logo halal pada bungkusan?'], ['Not there', 'Tiada'], ['I see it', 'Saya nampak']],
    ['food.q.doubt', ['A real reason to doubt?', 'Ada sebab sebenar untuk ragu?'], ['Only a thought', 'Hanya lintasan'], ['A real reason', 'Ada sebab']],
    ['prayer.q.finished', ['Salam said, then the doubt came?', 'Sudah salam, kemudian datang syak?'], ['Still praying', 'Masih solat'], ['After salam', 'Selepas salam']],
    ['prayer.q.sure', ['Sure you missed something?', 'Yakin ada yang tertinggal?'], ['Not sure', 'Tidak pasti'], ['Sure, or other', 'Yakin, atau hal lain']],
    ['qibla.q.tried', ['Did you try to find it?', 'Sudah cuba mencarinya?'], ['Not yet', 'Belum'], ['I tried', 'Sudah cuba']],
  ];

  /** S06, the rest line of `food.cannot`. */
  const SPEC_REASONS: readonly (readonly [string, Pair])[] = [
    ['norecord', ['Not on record.', 'Tiada dalam rekod.']],
    ['nolookup', ['Could not look it up.', 'Tidak dapat disemak.']],
    ['incomplete', ['Record is incomplete.', 'Rekod tidak lengkap.']],
    ['pending', ['This answer awaits review.', 'Jawapan ini menunggu semakan.']],
  ];

  it('key, rest and closing of the ten entries and the two notices', () => {
    expect(EVERY_ENTRY.map((entry) => [entry.id, pair(entry.key), pair(entry.rest), pair(entry.closing)])).toEqual(SPEC_LINES);
  });

  it('text, hollow and solid of the six questions', () => {
    expect(RULESET.questions.map((question) => [question.id, pair(question.text), pair(question.hollow), pair(question.solid)])).toEqual(SPEC_QUESTIONS);
  });

  it('the four reason lines', () => {
    expect(REASONS.map((reason) => [reason, pair(RULESET.reasons[reason])])).toEqual(SPEC_REASONS);
  });

  it('the routes of each entry, in order (sections 7.2 and 7.3, S16)', () => {
    const routed = EVERY_ENTRY.filter((entry) => entry.routes.length > 0).map((entry) => [entry.id, entry.routes.map((route) => [route.label.en?.text, route.label.ms?.text, route.url])]);
    const clinician = ['Islam and OCD (IOCDF)', 'Islam dan OCD (IOCDF)', 'https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/'];
    const imam = ['Ask your local imam or ustaz.', 'Tanya imam atau ustaz setempat.', null];
    expect(routed).toEqual([
      ['food.cannot', [['Halal Malaysia Portal', 'Halal Malaysia Portal', 'https://www.halal.gov.my/']]],
      ['prayer.cannot', [['Published fatwas (Mufti WP)', 'Fatwa diterbitkan (Mufti WP)', 'https://efatwa.muftiwp.gov.my/']]],
      // Section 7.2 lists no route for E10. Law L23 needs one, and the plain sentence is the one that fits.
      ['qibla.cannot', [imam]],
      ['notice.sealed', [clinician, imam]],
      ['notice.handover', [clinician, imam]],
    ]);
  });
});

describe('every string of the ruleset is in the spec as written', () => {
  it('each key, rest and closing line', () => {
    const all = EVERY_ENTRY.flatMap((entry) => [
      ...lines(`${entry.id}.key`, entry.key),
      ...lines(`${entry.id}.rest`, entry.rest),
      ...lines(`${entry.id}.closing`, entry.closing),
    ]);
    // Ten entries and two notices, each with a key in two languages.
    expect(all.length).toBeGreaterThanOrEqual(12 * 2);
    for (const [where, text] of all) expect(SPEC, where).toContain(quoted(text));
  });

  it('each question with its two answers', () => {
    const all = RULESET.questions.flatMap((question) => [
      ...lines(`${question.id}.text`, question.text),
      ...lines(`${question.id}.hollow`, question.hollow),
      ...lines(`${question.id}.solid`, question.solid),
    ]);
    expect(all).toHaveLength(6 * 3 * 2);
    for (const [where, text] of all) expect(SPEC, where).toContain(quoted(text));
  });

  it('each reason line', () => {
    const all = REASONS.flatMap((reason) => lines(`reasons.${reason}`, RULESET.reasons[reason]));
    expect(all).toHaveLength(4 * 2);
    for (const [where, text] of all) expect(SPEC, where).toContain(quoted(text));
  });

  it('each route label and each route address', () => {
    const routes = EVERY_ENTRY.flatMap((entry) => entry.routes.map((route) => [entry.id, route] as const));
    expect(routes.length).toBeGreaterThanOrEqual(4);
    for (const [id, route] of routes) {
      for (const [where, text] of lines(`${id}.route`, route.label)) expect(SPEC, where).toContain(quoted(text));
      if (route.url !== null) expect(SPEC, id).toContain(` ${route.url} `);
    }
  });

  it('each maxim, in Arabic and in each language that has a copied line', () => {
    for (const entry of RULESET.entries) {
      if (entry.maxim === null) continue;
      expect(SPEC, `${entry.id}.maxim.ar`).toContain(quoted(entry.maxim.ar ?? 'no Arabic'));
      const all = [...lines(`${entry.id}.maxim.full`, entry.maxim.full), ...lines(`${entry.id}.maxim.short`, entry.maxim.short)];
      expect(all.length).toBeGreaterThanOrEqual(2);
      for (const [where, text] of all) expect(SPEC, where).toContain(quoted(text));
      for (const lang of LANGS) {
        const url = entry.maxim.short[lang]?.translationSource?.url;
        if (url !== undefined) expect(SPEC, entry.id).toContain(url);
      }
    }
  });

  it('each evidence address, quotation, grade, scope and Malay chip label', () => {
    let quotes = 0;
    for (const entry of EVERY_ENTRY) {
      for (const item of entry.evidence) {
        expect(SPEC, `${entry.id} ${item.short}`).toContain(` ${item.url} `);
        if (item.quote !== undefined) {
          quotes += 1;
          expect(SPEC, `${entry.id} ${item.short}`).toContain(quoted(item.quote));
        }
        if (item.grade !== undefined) expect(SPEC, item.short).toContain(quoted(item.grade));
        if (item.shortMs !== undefined) expect(SPEC, item.short).toContain(quoted(item.shortMs));
        // The spec states a scope as a clause: "Scope: a restaurant with no halal logo."
        if (item.scope !== undefined) expect(SPEC, item.short).toContain(asClause(item.scope));
      }
    }
    expect(quotes).toBeGreaterThan(0);
  });

  it('each limit, as the clause the spec lists under doNotAnswerWhen', () => {
    const flat = withoutBrackets(SPEC);
    const limits = EVERY_ENTRY.flatMap((entry) => entry.doNotAnswerWhen.map((limit) => [entry.id, limit] as const));
    // E1 and E2 list two, E6 six and E9 three (section 7.2).
    expect(limits).toHaveLength(2 + 2 + 6 + 3);
    for (const [id, limit] of limits) {
      expect(limit.en, id).not.toBeNull();
      // The spec gives no Malay for any limit, so none may exist.
      expect(limit.ms, id).toBeNull();
      expect(flat, `${id}: ${limit.en?.text}`).toContain(asClause(limit.en?.text ?? ''));
    }
  });
});
