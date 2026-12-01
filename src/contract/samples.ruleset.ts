/**
 * Test data: pieces of the ruleset as spec section 7.2 and 7.3 state them, typed with the
 * schema of `ruleset.ts` and no cast. They show that every field of section 7.1 can be
 * written, the optional ones included. This is not the ruleset: the ten entries, two notices
 * and six questions are the ruleset leaf's file. See `samples.ts` for who may import this.
 *
 * Every string a screen could show is copied from the spec. Where the spec gives no Malay for
 * a line, the Malay is null here, which is also how the schema says "no approved-source line
 * yet". A `basisNote` is a note for a reviewer and is shortened.
 */
import { CANNOT_ENTRY } from './ids';
import type { Authored, CheckEntry, Evidence, L10n, Notice, Question, Route, Ruleset } from './ruleset';

const CHECKED = '2026-11-30';
const UNREVIEWED = { status: 'unreviewed', reviewer: null, date: null } as const;

const draft = (text: string, author: string): Authored => ({ text, author, approvedBy: null });
const both = (en: string, ms: string, author: string): L10n => ({ en: draft(en, author), ms: draft(ms, author) });
const enOnly = (en: string, author: string): L10n => ({ en: draft(en, author), ms: null });

const TIRMIDHI = 'https://sunnah.com/tirmidhi:2518';
const IRSYAD_441 =
  'https://muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4272-irsyad-al-fatwa-siri-ke-441-produk-muslim-yang-tiada-status-halal';
const IRSYAD_158 =
  'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/1038-irsyad-al-fatwa-ke-158-cara-mengubati-penyakit-was-was';
const IOCDF = 'https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/';

/** E1: a published ruling with a closing line and no maxim. */
export const ENTRY_LISTED: CheckEntry = {
  id: 'food.listed-prohibited',
  check: 'food',
  kind: 'stop',
  school: null,
  key: both('Leave it.', 'Tinggalkan.', 'ai:concept-designer-B'),
  rest: both('Choose another.', 'Pilih yang lain.', 'ai:concept-designer-B'),
  closing: both('It is listed on your pack.', 'Ia tertulis pada bungkusan anda.', 'ai:concept-designer-C'),
  maxim: null,
  evidence: [
    {
      short: 'Quran 2:173',
      label: 'Quran 2:173',
      url: 'https://quran.com/2/173',
      quote: 'He has only forbidden you [to eat] carrion, blood, swine, and what is slaughtered in the name of any other than Allah.',
      quoteLang: 'en',
      how: 'RAW',
      readIn: 'spec-writer',
      checked: CHECKED,
    },
  ],
  doNotAnswerWhen: [enOnly('The item is not on the pack in hand.', 'ai:spec-writer')],
  routes: [],
  basis: 'published-ruling',
  basisNote: 'The ruling is the verse. Which words count as naming swine is the hand-written PORK_TERMS list (SQ8).',
  dependsOn: [],
  review: UNREVIEWED,
};

/** The hadith line of E2 as two named pages display it: nobody on this project wrote either rendering (L22). */
const HADITH: L10n = {
  en: {
    text: 'Leave what makes you in doubt for what does not make you in doubt.',
    author: 'sunnah.com',
    approvedBy: null,
    translationSource: { url: TIRMIDHI, how: 'RAW' },
  },
  ms: {
    text: 'Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan.',
    author: 'Mufti WP, Irsyad Hukum 441',
    approvedBy: null,
    translationSource: { url: IRSYAD_441, how: 'RAW' },
  },
};

/** E2: an inference with a maxim whose line in each language is copied from a named page (L22). */
export const ENTRY_REAL_DOUBT: CheckEntry = {
  id: 'food.real-doubt',
  check: 'food',
  kind: 'stop',
  school: null,
  key: both('Leave it.', 'Tinggalkan.', 'ai:concept-designer-B'),
  rest: both('Choose another.', 'Pilih yang lain.', 'ai:concept-designer-B'),
  closing: null,
  maxim: {
    ar: 'دَعْ مَا يَرِيبُكَ إِلَى مَا لاَ يَرِيبُكَ',
    // The spec gives one rendering per language for both the full and the short form.
    full: HADITH,
    short: HADITH,
    evidence: 0,
    maximBasis: 'source-states-it',
  },
  evidence: [
    {
      short: 'Tirmidhi 2518',
      label: 'Jami` at-Tirmidhi 2518',
      url: TIRMIDHI,
      grade: 'Sahih (Darussalam)',
      how: 'RAW',
      readIn: 'concept-designer-B',
      checked: CHECKED,
    },
    {
      short: 'Irsyad Hukum 441',
      label: 'Mufti WP Irsyad Hukum 441',
      url: IRSYAD_441,
      quote: 'sekiranya ragu-ragu terhadap sebarang produk makanan Muslim yang tiada logo halal yang diiktiraf ... maka perlu ditinggalkan',
      quoteLang: 'ms',
      scope: 'Products of Muslim small producers with no JAKIM logo.',
      how: 'RAW',
      readIn: 'spec-writer',
      checked: CHECKED,
    },
  ],
  doNotAnswerWhen: [enOnly('The item is not on the pack in hand.', 'ai:spec-writer')],
  routes: [],
  basis: 'inference',
  basisNote: 'Showing the instruction to leave a doubtful product alone, for any packaged product, is this project\'s inference.',
  dependsOn: ['PROPOSAL'],
  review: UNREVIEWED,
};

/** The two optional evidence fields the entries above do not use: a Malay chip label and a source school. */
export const EVIDENCE_WITH_MALAY_SHORT: Evidence = {
  short: 'Phone compass',
  shortMs: 'Kompas telefon',
  label: 'Mufti WP Bayan Linnas 96',
  url: 'https://muftiwp.gov.my/ms/artikel/bayan-linnas/802-bayan-linnas-siri-ke-96-isu-kesalahan-penentuan-qiblat-dalam-solat',
  how: 'RAW',
  readIn: 'fiqh-research-agent',
  checked: CHECKED,
};
export const EVIDENCE_FROM_ANOTHER_SCHOOL: Evidence = {
  short: 'Irsyad Hukum 382',
  label: 'Mufti WP Irsyad Hukum 382',
  url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4070-irsyad-al-fatwa-siri-ke-382-tersalah-kiblat-ketika-solat',
  scope: 'A person already in prayer.',
  sourceSchool: 'hanbali',
  how: 'RAW',
  readIn: 'concept-designer-C',
  checked: CHECKED,
};

/** The two routes of N2: a link, and a plain sentence. */
export const ROUTE_LINK: Route = {
  label: both('Islam and OCD (IOCDF)', 'Islam dan OCD (IOCDF)', 'ai:concept-designer-C'),
  url: IOCDF,
  how: 'RAW',
  checked: CHECKED,
};
export const ROUTE_SENTENCE: Route = {
  label: both('Ask your local imam or ustaz.', 'Tanya imam atau ustaz setempat.', 'ai:spec-reviser'),
  url: null,
  how: 'RAW',
  checked: CHECKED,
};

/** N2, as far as its strings are on S16. */
export const NOTICE_HANDOVER: Notice = {
  id: 'notice.handover',
  check: 'notice',
  kind: 'ask',
  school: null,
  key: both(
    'The app has answered this several times today.',
    'Aplikasi sudah menjawab hal ini beberapa kali hari ini.',
    'ai:spec-reviser',
  ),
  rest: both(
    'Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help.',
    'Ulama menasihatkan supaya lintasan itu diabaikan. Jika was-was mengambil lebih sejam sehari, pakar klinikal yang merawat OCD boleh membantu.',
    'ai:spec-reviser',
  ),
  closing: null,
  maxim: null,
  evidence: [
    { short: 'Irsyad Hukum 158', label: 'Mufti WP Irsyad Hukum 158', url: IRSYAD_158, how: 'RAW', readIn: 'fiqh-research-agent', checked: CHECKED },
  ],
  doNotAnswerWhen: [],
  routes: [ROUTE_LINK, ROUTE_SENTENCE],
  basis: 'app',
  basisNote: 'It describes the app, not the person, and reports what scholars advise.',
  dependsOn: [],
  review: UNREVIEWED,
};

/** `food.q.doubt` needs both of its entries: they are two halves of one reading. */
export const QUESTION_DOUBT: Question = {
  id: 'food.q.doubt',
  check: 'food',
  text: both('A real reason to doubt?', 'Ada sebab sebenar untuk ragu?', 'ai:spec-writer'),
  hollow: both('Only a thought', 'Hanya lintasan', 'ai:spec-writer'),
  solid: both('A real reason', 'Ada sebab', 'ai:spec-writer'),
  requires: ['food.real-doubt', 'food.only-a-thought'],
};

/** A `Ruleset` in shape only. It holds two of the ten entries, so `validateRuleset` would refuse it. */
export const RULESET_SHAPE: Ruleset = {
  version: '2026.11.30-draft2',
  entries: [ENTRY_LISTED, ENTRY_REAL_DOUBT],
  notices: [NOTICE_HANDOVER],
  questions: [QUESTION_DOUBT],
  cannot: CANNOT_ENTRY,
  reasons: {
    norecord: both('Not on record.', 'Tiada dalam rekod.', 'ai:spec-reviser'),
    nolookup: both('Could not look it up.', 'Tidak dapat disemak.', 'ai:spec-reviser'),
    incomplete: both('Record is incomplete.', 'Rekod tidak lengkap.', 'ai:spec-reviser'),
    pending: both('This answer awaits review.', 'Jawapan ini menunggu semakan.', 'ai:spec-reviser'),
  },
};
