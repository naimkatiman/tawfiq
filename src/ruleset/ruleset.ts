/**
 * The ruleset: every verdict, question, reason and notice the app can show, with its sources
 * (spec sections 7.2 and 7.3). This is the only file that holds these strings (L8).
 *
 * EVERY STRING HERE IS AN AI DRAFT. No scholar and no clinician has reviewed anything in this
 * file: every entry is `unreviewed` and every string has `approvedBy: null`. Each string is
 * copied character for character from the build spec, and `spec.test.ts` compares the two.
 * Do not reword, improve or translate a line here. A change starts in the spec, with a named
 * human, and a line the spec leaves out stays null.
 *
 * Authors, as the spec names them: F the fiqh research agent, B and C the concept designers,
 * S the spec writer, R the spec reviser, TR the trust reviewer whose wording R carried in.
 * The spec says only that a Malay line is "by S or R": it is filed under R where R or TR wrote
 * the English, and under S otherwise. `readIn` lists the agents that read a page in full, by
 * the same letters. `checked` is the date of the spec that carries those reading labels.
 */
import { ITEM_SLOT, TIME_SLOT, type CannotTable } from '../contract';
import type { Authored, CheckEntry, Evidence, L10n, Notice, Question, Review, Route, Ruleset } from './types';

const F = 'ai:fiqh-research-agent';
const B = 'ai:concept-designer-B';
const C = 'ai:concept-designer-C';
const S = 'ai:spec-writer';
const R = 'ai:spec-reviser';
const TR = 'ai:trust-reviewer';

const CHECKED = '2026-11-30';
const UNREVIEWED: Review = { status: 'unreviewed', reviewer: null, date: null };

// The helpers are marked free of side effects, so that a bundle which never names an
// entry does not keep the calls that would have built its strings (L19).

/** A draft line in both languages: the English by `author`, the Malay by R where R or TR wrote the English and by S otherwise. */
/* @__NO_SIDE_EFFECTS__ */
function said(author: string, en: string, ms: string): L10n {
  const draft = (text: string, by: string): Authored => ({ text, author: by, approvedBy: null });
  return { en: draft(en, author), ms: draft(ms, author === R || author === TR ? R : S) };
}
/** A limit. The spec gives no Malay for any limit, so that language has none. */
/* @__NO_SIDE_EFFECTS__ */
function limit(en: string, author: string): L10n {
  return { en: { text: en, author, approvedBy: null }, ms: null };
}
/** One page cited for the passage an entry rests on: two entries may quote different sentences of it. */
/* @__NO_SIDE_EFFECTS__ */
function quoting(source: Evidence, quote: string): Evidence {
  return { ...source, quote };
}
/** A page an agent opened and read in full. */
/* @__NO_SIDE_EFFECTS__ */
function raw(readIn: string): { readonly how: 'RAW'; readonly readIn: string; readonly checked: string } {
  return { how: 'RAW', readIn, checked: CHECKED };
}

// Sources. Where two entries cite one page for different passages, each states its own quote.

const TIRMIDHI_URL = 'https://sunnah.com/tirmidhi:2518';
const BUKHARI_2056_URL = 'https://sunnah.com/bukhari:2056';
const IRSYAD_441_URL = 'https://muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4272-irsyad-al-fatwa-siri-ke-441-produk-muslim-yang-tiada-status-halal';
const IRSYAD_382_URL = 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/4070-irsyad-al-fatwa-siri-ke-382-tersalah-kiblat-ketika-solat';
const SHAMELA_URL = 'https://shamela.ws/book/20/222';
const IOCDF_URL = 'https://iocdf.org/faith-ocd/living-with-ocd-religious-traditions/islam-and-ocd/';

const QURAN_2_173: Evidence = {
  short: 'Quran 2:173', label: 'Quran 2:173 (The Clear Quran as displayed)', url: 'https://quran.com/2/173',
  quote: 'He has only forbidden you [to eat] carrion, blood, swine, and what is slaughtered in the name of any other than Allah.',
  quoteLang: 'en', ...raw('S, F'),
};
const TIRMIDHI_2518: Evidence = { short: 'Tirmidhi 2518', label: 'Jami` at-Tirmidhi 2518', url: TIRMIDHI_URL, grade: 'Sahih (Darussalam)', ...raw('B, C, R') };
const IRSYAD_441: Evidence = {
  short: 'Irsyad Hukum 441', label: 'Mufti WP Irsyad Hukum 441', url: IRSYAD_441_URL,
  scope: 'Products of Muslim small producers with no JAKIM logo.', quoteLang: 'ms', ...raw('S, TR, R'),
};
const AL_KAFI_2048: Evidence = {
  short: 'Al-Kafi 2048', label: 'Mufti WP Al-Kafi 2048',
  url: 'https://muftiwp.gov.my/ms/artikel/al-kafi-li-al-fatawi/6432-al-kafi-2048-hukum-makan-di-restoran-tiada-logo-halal',
  scope: 'A restaurant with no halal logo.', quoteLang: 'ms', ...raw('C, S, R'),
};
const AL_KAFI_ON_LOGO = quoting(
  AL_KAFI_2048,
  'dinasihatkan agar memilih restoran yang mempunyai logo halal yang diiktiraf oleh pihak berautoriti tempatan seperti ... (JAKIM) dan ... (JAIN)',
);
const BUKHARI_2056: Evidence = { short: 'Bukhari 2056', label: 'Sahih al-Bukhari 2056, chapter heading', url: BUKHARI_2056_URL, ...raw('C, R') };
const BUKHARI_2057: Evidence = { short: 'Bukhari 2057', label: 'Sahih al-Bukhari 2057', url: 'https://sunnah.com/bukhari:2057', ...raw('B, C') };
const TINTA_MUFTI: Evidence = {
  short: 'Tinta Mufti 64/2026', label: 'Mufti WP Tinta Mufti Bil. 64/2026',
  url: 'https://www.muftiwp.gov.my/ms/arkib/tinta-mufti/6494-tinta-mufti-bil-64-2026-autoriti-fatwa-keperluan-merujuk-mufti-dalam-era-artificial-intelligence-ai',
  ...raw('F, C, TR, R'),
};
const MINHAJ: Evidence = {
  short: 'Minhaj al-Talibin', label: 'Minhaj al-Talibin, the matn as printed in Mukhtasar Tuhfat al-Muhtaj 1/235', url: SHAMELA_URL,
  quote: 'ولو شك بعد السلام في ترك فرض لم يؤثر على المشهور', quoteLang: 'ar', ...raw('F, C, TR, R'),
};
const MUKHTASAR: Evidence = {
  short: 'Mukhtasar Tuhfat al-Muhtaj', label: 'Mukhtasar Tuhfat al-Muhtaj (Mustafa Sumayt), 1/235, a modern abridged commentary', url: SHAMELA_URL,
  quote: 'غير النية وتكبيرة الإحرام فيؤثر شكه فيهما', quoteLang: 'ar', ...raw('F, C, TR, R'),
};
const BAYAN_LINNAS_96: Evidence = {
  short: 'Phone compass', shortMs: 'Kompas telefon', label: 'Mufti WP Bayan Linnas 96, quoting the JAKIM Director General',
  url: 'https://muftiwp.gov.my/ms/artikel/bayan-linnas/802-bayan-linnas-siri-ke-96-isu-kesalahan-penentuan-qiblat-dalam-solat',
  quote: 'Penggunaan aplikasi ini hanya boleh dikira sebagai arah anggaran dalam menentukan arah kiblat. Bagi penentuan arah kiblat yang lebih tepat, masyarakat Islam dinasihatkan supaya merujuk kepada pihak yang lebih berautoriti',
  quoteLang: 'ms', ...raw('F, TR, R'),
};
const QURAN_2_144: Evidence = {
  short: 'Quran 2:144', label: 'Quran 2:144 (The Clear Quran as displayed)', url: 'https://quran.com/2/144',
  quote: 'wherever you are, turn your faces towards it.', quoteLang: 'en', ...raw('F, C, R'),
};
const IRSYAD_382_ON_ESTIMATE: Evidence = {
  short: 'Irsyad Hukum 382', label: 'Mufti WP Irsyad Hukum 382, citing al-Fiqh al-Manhaji 1/128', url: IRSYAD_382_URL,
  quote: 'wajib menghadapnya dengan berpandukan petunjuk-petunjuk yang kukuh sekiranya tidak terdapat petunjuk yang pasti dan tepat',
  quoteLang: 'ms', scope: "A person far from the Ka'ba.", ...raw('F, C, TR, R'),
};
const IRSYAD_382_ON_INFORMANT: Evidence = {
  short: 'Irsyad Hukum 382', label: "Mufti WP Irsyad Hukum 382, citing Kashshaf al-Qina' 1/312", url: IRSYAD_382_URL,
  scope: 'A person already in prayer.', sourceSchool: 'hanbali', ...raw('C, TR, R'),
};
const QURAN_2_286: Evidence = { short: 'Quran 2:286', label: 'Quran 2:286', url: 'https://quran.com/2/286', ...raw('F') };
const IRSYAD_158: Evidence = {
  short: 'Irsyad Hukum 158', label: 'Mufti WP Irsyad Hukum 158, quoting Ibn Hajar al-Haytami',
  url: 'https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/1038-irsyad-al-fatwa-ke-158-cara-mengubati-penyakit-was-was',
  quote: 'له دواء نافع وهو الإعراض عنها جملة كافية', quoteLang: 'ar', ...raw('F, R'),
};
const IOCDF: Evidence = { short: 'IOCDF', label: 'IOCDF, Islam and OCD', url: IOCDF_URL, ...raw('C, TR, R') };

// Routes (section 7.3). The plain sentence is how a person reaches a scholar until a page that takes public questions is found (U16).

const ROUTE_CLINICIAN: Route = { label: said(C, 'Islam and OCD (IOCDF)', 'Islam dan OCD (IOCDF)'), url: IOCDF_URL, how: 'RAW', checked: CHECKED };
const ROUTE_IMAM: Route = { label: said(R, 'Ask your local imam or ustaz.', 'Tanya imam atau ustaz setempat.'), url: null, how: 'RAW', checked: CHECKED };
/** A searchable archive with no question form, so it is labelled as an archive and not as a way to ask. */
const ROUTE_FATWAS: Route = { label: said(R, 'Published fatwas (Mufti WP)', 'Fatwa diterbitkan (Mufti WP)'), url: 'https://efatwa.muftiwp.gov.my/', how: 'RAW', checked: CHECKED };
/** The label is the title the page itself carries, in both languages. */
const ROUTE_HALAL_PORTAL: Route = { label: said(R, 'Halal Malaysia Portal', 'Halal Malaysia Portal'), url: 'https://www.halal.gov.my/', how: 'RAW', checked: CHECKED };

// Limits (`doNotAnswerWhen`): the clauses of section 7.2, each as a sentence.

const FOOD_LIMITS: readonly L10n[] = [
  limit('The item is not on the pack in hand.', S),
  limit("The question is whether a named ingredient, E-number or brand is lawful (a certifier's fact).", S),
];

/** The hadith of E2 as two named pages display it. Nobody on this project wrote either rendering (L22). */
const LEAVE_WHAT_YOU_DOUBT: L10n = {
  en: { text: 'Leave what makes you in doubt for what does not make you in doubt.', author: 'sunnah.com', approvedBy: null, translationSource: { url: TIRMIDHI_URL, how: 'RAW' } },
  ms: {
    text: 'Tinggallah apa yang menjadi keraguan kepadamu kepada yang tidak meragukan.',
    author: 'Mufti WP, Irsyad Hukum 441', approvedBy: null, translationSource: { url: IRSYAD_441_URL, how: 'RAW' },
  },
};
/** The chapter heading of E4 as sunnah.com displays it. The earlier Malay was written by S and is gone (L22). */
const CHAPTER_HEADING: L10n = {
  en: { text: 'Whoever does not consider dark suggestions', author: 'sunnah.com', approvedBy: null, translationSource: { url: BUKHARI_2056_URL, how: 'RAW' } },
  ms: null,
};

/** E1 and E2 give the same instruction: E2 has "key and rest as E1" (section 7.2). */
const LEAVE_IT = said(B, 'Leave it.', 'Tinggalkan.');
const CHOOSE_ANOTHER = said(B, 'Choose another.', 'Pilih yang lain.');

/** E1. Reaches users. */
const LISTED_PROHIBITED: CheckEntry = {
  id: 'food.listed-prohibited', check: 'food', kind: 'stop', school: null,
  key: LEAVE_IT, rest: CHOOSE_ANOTHER,
  closing: said(C, 'It is listed on your pack.', 'Ia tertulis pada bungkusan anda.'), maxim: null,
  evidence: [QURAN_2_173], doNotAnswerWhen: FOOD_LIMITS, routes: [], basis: 'published-ruling', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'The ruling is the verse. Which words count as naming swine is the hand-written PORK_TERMS list (SQ8). ' +
    'The Malay quote is null until it is copied from a named published translation (N3).',
};

/** E2. Inference: blocked. */
const REAL_DOUBT: CheckEntry = {
  id: 'food.real-doubt', check: 'food', kind: 'stop', school: null,
  key: LEAVE_IT, rest: CHOOSE_ANOTHER, closing: null,
  maxim: { ar: 'دَعْ مَا يَرِيبُكَ إِلَى مَا لاَ يَرِيبُكَ', full: LEAVE_WHAT_YOU_DOUBT, short: LEAVE_WHAT_YOU_DOUBT, evidence: 0, maximBasis: 'source-states-it' },
  evidence: [
    TIRMIDHI_2518,
    quoting(IRSYAD_441, 'sekiranya ragu-ragu terhadap sebarang produk makanan Muslim yang tiada logo halal yang diiktiraf ... maka perlu ditinggalkan'),
    quoting(AL_KAFI_2048, 'Sekiranya terdapat keraguan berkenaan status halal makanan tersebut, maka perlu ditinggalkan'),
  ],
  doNotAnswerWhen: FOOD_LIMITS, routes: [], basis: 'inference', dependsOn: [], review: UNREVIEWED,
  basisNote:
    "Irsyad Hukum 441 states the permissive default first and only then the instruction to leave a doubtful product. " +
    "Showing the second half alone, for any packaged product, on a doubt a record raised, is this project's inference (SQ2, SQ3).",
};

/** E3. Inference: blocked. */
const LOGO_SEEN: CheckEntry = {
  id: 'food.logo-seen', check: 'food', kind: 'proceed', school: null,
  key: said(S, 'Logo seen.', 'Logo ada.'), rest: said(S, 'The certifier vouches.', 'Pensijil yang menjamin.'),
  closing: said(S, 'This app has not checked the logo.', 'Aplikasi ini tidak menyemak logo itu.'), maxim: null,
  evidence: [AL_KAFI_ON_LOGO, quoting(IRSYAD_441, 'tanpa syak dan ragu')],
  doNotAnswerWhen: [], routes: [], basis: 'inference', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'Both sources speak of a logo recognised by JAKIM or JAIN. ' +
    'The app cannot tell a recognised logo from any other mark, so treating "I see it" as enough is this project\'s inference (SQ4).',
};

/** E4. Inference: blocked. Its maxim is the project's own pairing and is never shown (L5). */
const ONLY_A_THOUGHT: CheckEntry = {
  id: 'food.only-a-thought', check: 'food', kind: 'proceed', school: null,
  key: said(S, 'Carry on.', 'Teruskan.'), rest: said(S, 'A whisper is not a doubt.', 'Was-was bukan syak.'), closing: null,
  maxim: { ar: 'باب من لم ير الوساوس ونحوها من المشبهات', full: CHAPTER_HEADING, short: CHAPTER_HEADING, evidence: 0, maximBasis: 'inference' },
  evidence: [BUKHARI_2056, BUKHARI_2057], doNotAnswerWhen: [], routes: [], basis: 'inference', dependsOn: [], review: UNREVIEWED,
  basisNote: "The two-branch reading of F entry 10 is the fiqh research agent's own (scholar question 3 there, SQ2).",
};

/** E5. Reaches users. Its rest line is the reason. It gives no instruction to check and names no agency (L6). */
const FOOD_CANNOT: CheckEntry = {
  id: 'food.cannot', check: 'food', kind: 'ask', school: null,
  key: said(TR, 'Not answered yet.', 'Belum dijawab.'), rest: null,
  closing: said(S, "Product status is a certifier's call.", 'Status produk ditentukan badan pensijilan.'), maxim: null,
  evidence: [AL_KAFI_ON_LOGO, TINTA_MUFTI], doNotAnswerWhen: [], routes: [ROUTE_HALAL_PORTAL], basis: 'app', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'The app declines. ' +
    'Al-Kafi 2048 is cited for the advice to choose JAKIM or JAIN certification, Tinta Mufti 64/2026 for why an answer waits for review.',
};

/** E6. Reaches users. The only entry that cites a school text. */
const DOUBT_AFTER_SALAM: CheckEntry = {
  id: 'prayer.doubt-after-salam', check: 'prayer', kind: 'proceed', school: 'shafii',
  key: said(F, 'Prayer is done.', 'Solat sudah selesai.'), rest: said(F, 'Do not repeat.', 'Jangan ulang.'), closing: null, maxim: null,
  evidence: [MINHAJ, MUKHTASAR],
  doNotAnswerWhen: [
    limit('The person is certain, not doubtful, that something was missed.', R),
    limit('The doubt is about the intention or the opening takbir, including whether the intention was fard or nafl.', R),
    limit('The doubt is about the salam itself.', R),
    limit('The person returned to the prayer after the salam.', R),
    limit('A second person says the prayer was short.', R),
    limit('The doubt comes in every prayer.', R),
  ],
  routes: [], basis: 'published-ruling', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'The governing text is the Minhaj sentence itself. ' +
    'No maxim: the earlier pairing was the research agent\'s own, and a scholar supplies any short form (SQ7). ' +
    'All limits but the last two are on the cited page. The last one is met by the handover notice. ' +
    'Sahih Muslim 571a and al-Suyuti p. 51 are not attached: both are about doubt during the prayer.',
};

/** E7. Reaches users. */
const PRAYER_CANNOT: CheckEntry = {
  id: 'prayer.cannot', check: 'prayer', kind: 'ask', school: null,
  key: said(R, 'Ask in person.', 'Tanya secara bersemuka.'), rest: said(R, 'Your local imam or ustaz.', 'Imam atau ustaz setempat.'),
  closing: said(TR, 'The app does not answer this.', 'Aplikasi ini tidak menjawab hal ini.'), maxim: null,
  evidence: [MUKHTASAR, TINTA_MUFTI], doNotAnswerWhen: [], routes: [ROUTE_FATWAS], basis: 'app', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'The app declines the cases the commentary excludes. ' +
    'Open: for a person certain of a miss right after the salam the source is time-sensitive, and asking in person lets the gap grow (SQ13).',
};

/** E8. Reaches users. The app describing its instrument: never fired (L21). */
const QIBLA_ESTIMATE: CheckEntry = {
  id: 'qibla.estimate', check: 'qibla', kind: 'proceed', school: null,
  key: said(TR, 'About this way.', 'Lebih kurang ke sini.'), rest: said(TR, 'A phone estimate.', 'Anggaran telefon.'),
  closing: said(S, 'A phone compass can be off.', 'Kompas telefon boleh tersasar.'), maxim: null,
  evidence: [BAYAN_LINNAS_96, QURAN_2_144], doNotAnswerWhen: [], routes: [], basis: 'app', dependsOn: ['PROPOSAL'], review: UNREVIEWED,
  basisNote:
    "The text claims only that the phone's estimate points about this way: the cited page calls an app direction an estimate. " +
    "PROPOSAL: the alignment band and the accuracy gate, which are instrument settings and ground no ruling. " +
    "The Shafi'i position on facing the Ka'ba itself was not opened and is not relied on (SQ5). " +
    "The Malay of Quran 2:144 is null: the rendering on the cited page has a typo (SQ12).",
};

/** E9. Reaches users. */
const BEST_ESTIMATE: CheckEntry = {
  id: 'qibla.best-estimate', check: 'qibla', kind: 'proceed', school: null,
  key: said(F, 'Pray', 'Solatlah'), rest: said(F, 'toward your best estimate.', 'ke arah anggaran terbaik anda.'), closing: null, maxim: null,
  evidence: [IRSYAD_382_ON_ESTIMATE, QURAN_2_286],
  doNotAnswerWhen: [
    limit('The person has not tried.', S),
    limit('The estimate rests on no sign at all.', S),
    limit('The question is about a prayer already prayed in a direction now known to be wrong (the schools differ).', S),
  ],
  routes: [], basis: 'published-ruling', dependsOn: [], review: UNREVIEWED,
  basisNote:
    "The governing text is the sentence of Irsyad Hukum 382 on a person far from the Ka'ba. " +
    "No maxim: the earlier one is used on the cited page for a different point (SQ7).",
};

/** E10. Reaches users. `ROUTE_IMAM` is attached because L23 needs a route and section 7.2 lists none for this entry. */
const QIBLA_CANNOT: CheckEntry = {
  id: 'qibla.cannot', check: 'qibla', kind: 'ask', school: null,
  key: said(C, 'Ask someone', 'Tanya orang'), rest: said(C, 'here first.', 'di sini dahulu.'),
  closing: said(C, 'A sure informant outranks an estimate.', 'Pemberitahu yang yakin mengatasi anggaran.'), maxim: null,
  evidence: [IRSYAD_382_ON_INFORMANT], doNotAnswerWhen: [], routes: [ROUTE_IMAM], basis: 'published-ruling', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'The informant point comes from a Hanbali text about a person already in prayer. ' +
    'Whether it carries to a Shafi\'i reader before the prayer starts is part of SQ6.',
};

/** N1. `rest` is the time line of a food key and `closing` that of a time-window key (see `TIME_SLOT`). */
const SEALED: Notice = {
  id: 'notice.sealed', check: 'notice', kind: 'ask', school: null,
  key: said(S, 'Already answered.', 'Sudah dijawab.'),
  rest: said(S, `${TIME_SLOT}. Nothing has changed.`, `${TIME_SLOT}. Tiada yang berubah.`),
  closing: said(R, `Answered at ${TIME_SLOT}.`, `Dijawab pada ${TIME_SLOT}.`), maxim: null,
  evidence: [IRSYAD_158], doNotAnswerWhen: [], routes: [ROUTE_CLINICIAN, ROUTE_IMAM], basis: 'app', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'For a food key the line is true because the key holds the fact and the ruleset version. ' +
    'For a time-window key it states only the time, with no claim the app cannot know.',
};

/** N2. */
const HANDOVER: Notice = {
  id: 'notice.handover', check: 'notice', kind: 'ask', school: null,
  key: said(R, 'The app has answered this several times today.', 'Aplikasi sudah menjawab hal ini beberapa kali hari ini.'),
  rest: said(
    R,
    'Scholars advise ignoring such thoughts. If doubts take over an hour a day, a clinician who treats OCD can help.',
    'Ulama menasihatkan supaya lintasan itu diabaikan. Jika was-was mengambil lebih sejam sehari, pakar klinikal yang merawat OCD boleh membantu.',
  ),
  closing: null, maxim: null,
  evidence: [IRSYAD_158, IOCDF], doNotAnswerWhen: [], routes: [ROUTE_CLINICIAN, ROUTE_IMAM], basis: 'app', dependsOn: [], review: UNREVIEWED,
  basisNote:
    'It describes the app and not the person, and reports what scholars advise and where. ' +
    'The classical book quoted in Irsyad Hukum 158 was not opened (SQ14). ' +
    'The one-hour marker is the DSM wording as quoted by Awad (C2).',
};

// Questions (section 7.3). Hollow always means not there, not yet, or only in the mind. Solid always means something real in hand.

const NOT_THERE = said(S, 'Not there', 'Tiada');
const I_SEE_IT = said(S, 'I see it', 'Saya nampak');

const QUESTIONS: readonly Question[] = [
  {
    id: 'food.q.listed', check: 'food', requires: ['food.listed-prohibited'],
    text: said(S, `Record lists ${ITEM_SLOT}. On your pack?`, `Rekod menyenaraikan ${ITEM_SLOT}. Ada pada bungkusan anda?`), hollow: NOT_THERE, solid: I_SEE_IT,
  },
  {
    id: 'food.q.logo', check: 'food', requires: ['food.logo-seen'],
    text: said(S, 'Halal logo on your pack?', 'Ada logo halal pada bungkusan?'), hollow: NOT_THERE, solid: I_SEE_IT,
  },
  {
    // Both halves of one unreviewed reading: the question waits for both (SQ2, SQ3).
    id: 'food.q.doubt', check: 'food', requires: ['food.real-doubt', 'food.only-a-thought'],
    text: said(S, 'A real reason to doubt?', 'Ada sebab sebenar untuk ragu?'), hollow: said(S, 'Only a thought', 'Hanya lintasan'), solid: said(S, 'A real reason', 'Ada sebab'),
  },
  {
    id: 'prayer.q.finished', check: 'prayer', requires: [],
    text: said(R, 'Salam said, then the doubt came?', 'Sudah salam, kemudian datang syak?'), hollow: said(R, 'Still praying', 'Masih solat'), solid: said(R, 'After salam', 'Selepas salam'),
  },
  {
    id: 'prayer.q.sure', check: 'prayer', requires: ['prayer.doubt-after-salam'],
    text: said(R, 'Sure you missed something?', 'Yakin ada yang tertinggal?'), hollow: said(R, 'Not sure', 'Tidak pasti'), solid: said(R, 'Sure, or other', 'Yakin, atau hal lain'),
  },
  {
    id: 'qibla.q.tried', check: 'qibla', requires: ['qibla.best-estimate'],
    text: said(S, 'Did you try to find it?', 'Sudah cuba mencarinya?'), hollow: said(S, 'Not yet', 'Belum'), solid: said(S, 'I tried', 'Sudah cuba'),
  },
];

const VERSION = '2026.11.30-draft2';
const NOTICES: readonly Notice[] = [SEALED, HANDOVER];
/** The entry each check answers with when the app does not answer (L6). */
const CANNOT: CannotTable = { food: 'food.cannot', prayer: 'prayer.cannot', qibla: 'qibla.cannot' };
/** The rest line of `food.cannot` on S06, by the reason `decide` gives. */
const REASON_LINES: Ruleset['reasons'] = {
  norecord: said(R, 'Not on record.', 'Tiada dalam rekod.'),
  nolookup: said(R, 'Could not look it up.', 'Tidak dapat disemak.'),
  incomplete: said(R, 'Record is incomplete.', 'Rekod tidak lengkap.'),
  pending: said(R, 'This answer awaits review.', 'Jawapan ini menunggu semakan.'),
};

/** Freezes the data all the way down, so fixed text stays fixed at run time as well (L8). */
/* @__NO_SIDE_EFFECTS__ */
function fixed<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(fixed);
  }
  return value;
}

/** The whole of section 7: ten entries E1 to E10, two notices, six questions. Tests, the review build and a reviewer read this. */
export const RULESET: Ruleset = fixed({
  version: VERSION,
  entries: [LISTED_PROHIBITED, REAL_DOUBT, LOGO_SEEN, ONLY_A_THOUGHT, FOOD_CANNOT, DOUBT_AFTER_SALAM, PRAYER_CANNOT, QIBLA_ESTIMATE, BEST_ESTIMATE, QIBLA_CANNOT],
  notices: NOTICES,
  questions: QUESTIONS,
  cannot: CANNOT,
  reasons: REASON_LINES,
});

/**
 * The same ruleset without the three entries the block rule withholds today. A build with no
 * reviewer mode imports this one and never names `RULESET`, so the bundler drops the strings
 * of E2, E3 and E4 from it (L19, `bundle.test.ts`). `decide` answers the same from either
 * (`block.test.ts`). Signing an entry moves it into this list by hand, and that test fails
 * until it is moved. `validateRuleset` is run on `RULESET`: it reports this one as incomplete.
 */
export const RULESET_FOR_USERS: Ruleset = fixed({
  version: VERSION,
  entries: [LISTED_PROHIBITED, FOOD_CANNOT, DOUBT_AFTER_SALAM, PRAYER_CANNOT, QIBLA_ESTIMATE, BEST_ESTIMATE, QIBLA_CANNOT],
  notices: NOTICES,
  questions: QUESTIONS,
  cannot: CANNOT,
  reasons: REASON_LINES,
});
