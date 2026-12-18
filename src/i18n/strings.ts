/**
 * Every interface string that is not a ruleset string (spec section 5), in English and Malay.
 *
 * Ruleset strings (verdicts, questions, reasons, routes, the sealed lines) live in
 * `src/ruleset` and are never repeated here (L8). What is here is the app talking about
 * itself: labels, instructions, privacy words, the draft line, the source view's fixed
 * sentences.
 *
 * Each string is an `Authored` (L11): the English is copied from section 5 character for
 * character and so is the Malay. The Malay is an AI draft that needs a native check, so
 * nothing here is rewritten for taste and every `approvedBy` is null (L11, G21).
 *
 * A language may be null where section 5 gives no Malay (the same convention as `L10n`).
 * `appText` then falls back to the English line, which keeps the screen readable and is
 * listed in `ENGLISH_ONLY` so a test and a native reviewer can see exactly which lines.
 */
import { ITEM_SLOT, type Authored, type L10n, type Lang, type SourceLabel } from '../contract';

const SPEC_WRITER = 'ai:spec-writer';
const SPEC_REVISER = 'ai:spec-reviser';
const I18N_BUILDER = 'ai:i18n-builder';

const draft = (text: string, author: string): Authored => ({ text, author, approvedBy: null });

const both = (en: string, ms: string, author: string = SPEC_WRITER): L10n => ({
  en: draft(en, author),
  ms: draft(ms, author),
});

const enOnly = (en: string, author: string = SPEC_WRITER): L10n => ({ en: draft(en, author), ms: null });

export const STRINGS = {
  // S01 Home
  'home.food': both('Food', 'Makanan'),
  'home.prayer': both('Prayer', 'Solat'),
  'home.qibla': both('Qibla', 'Kiblat'),
  'home.daily': both('Daily', 'Harian', I18N_BUILDER),
  'home.sources': both('Draft · sources', 'Draf · rujukan'),

  // S27 Daily companion
  'companion.title': both('Daily companion', 'Pendamping harian', I18N_BUILDER),

  // S02 Food looking
  'food.look.instruction': both('Barcode through the door', 'Kod bar melalui pintu'),
  'food.look.type': both('Type the number', 'Taip nombor'),
  'food.look.note': both('Camera stays on this phone', 'Kamera kekal di telefon'),

  // The draft line of every verdict, question and handover screen, and the source view status
  'draft.line': both('Draft. No scholar has reviewed this.', 'Draf. Belum disemak ulama.'),
  'status.notFatwa': both('Draft. Not a fatwa. No scholar has reviewed it.', 'Draf. Bukan fatwa. Belum disemak ulama.'),
  'status.aiWording': both('Wording drafted by AI. Not yet approved.', 'Ayat didraf oleh AI. Belum diluluskan.'),

  // Buttons and pills shared by several screens
  'action.done': both('Done', 'Selesai'),
  'action.leave': both('Walk away', 'Tinggalkan'),
  'action.close': both('Close', 'Tutup'),
  'action.back': both('Back', 'Kembali'),

  // Dock line of a blocked entry shown to a reviewer (section 5, frame V)
  'reviewer.line': both('Reviewer preview. Not shown to users.', 'Pratonton penyemak. Tidak dipaparkan kepada pengguna.'),

  // S08 Source view
  'source.school': both("Shafi'i school", "Mazhab Syafi'i"),
  'source.ruleset': both('Read the ruleset', 'Baca set rujukan'),
  'source.seenFood': both(
    "Open Food Facts record. Not checked against JAKIM's register.",
    'Rekod Open Food Facts. Tidak disemak dengan daftar JAKIM.',
  ),
  // Sections 5 and 6.2 give the English only. Not rewritten into Malay here: a native speaker writes them.
  'source.seenListed': enOnly(`Record lists ${ITEM_SLOT}. Source not stated.`),
  'source.seenQibla': enOnly('Compass and location, read on this phone. If you know better, follow what you know.', 'ai:concept-designer-C'),
  'source.witness': enOnly("The camera saw every rak'ah. The ruling does not rest on it."),
  'source.about': both(
    "Prayer entry: Shafi'i school. Other entries cite hadith and Mufti WP articles.",
    "Entri solat: mazhab Syafi'i. Entri lain memetik hadis dan artikel Mufti WP.",
  ),
  'how.raw': both('Read in full', 'Dibaca penuh'),
  'how.summary': both('Read in summary', 'Dibaca ringkasan'),
  'how.file': both('Carried over', 'Dibawa dari nota'),

  // S09 Prayer start (filmed build)
  'prayer.start.film': both('Film this prayer', 'Rakam solat ini'),
  'prayer.start.prayed': both('Already prayed', 'Sudah solat'),

  // S10 Prayer framing. The Malay drops "ini", as S02 does, so its four words match section 5.
  'prayer.frame.instruction': both('Stand side-on. Step back.', 'Berdiri mengiring. Undur sedikit.'),
  'prayer.frame.sideways': both('Turn sideways', 'Pusing mengiring'),
  'prayer.frame.light': both('More light', 'Lebih cahaya'),
  'prayer.frame.note': both('Video stays on this phone', 'Video kekal di telefon', SPEC_REVISER),

  // S11 Prayer in progress
  'prayer.watch.note': both('Tap when done', 'Sentuh bila selesai'),

  // S14 Qibla finding
  'qibla.find.instruction': both('Hold flat. Turn slowly.', 'Pegang rata. Pusing perlahan.'),
  'qibla.find.hint': both('Move like this', 'Gerak begini'),
  'qibla.find.note': both('Stays on this phone', 'Kekal di telefon'),

  // S17 Camera unavailable: the first pair follows NotAllowedError, the second every other error
  'denied.blocked.title': both('Camera is blocked.', 'Kamera disekat.'),
  'denied.blocked.detail': both('Allow it in browser settings.', 'Benarkan dalam tetapan pelayar.'),
  'denied.cannot.title': both('Camera cannot start.', 'Kamera tidak dapat dimulakan.', SPEC_REVISER),
  'denied.cannot.detail': both('Another app may be using it.', 'Mungkin digunakan aplikasi lain.', SPEC_REVISER),

  // S18 Consent
  'consent.food': both('Only the barcode number is sent, to Open Food Facts.', 'Hanya nombor kod bar dihantar, kepada Open Food Facts.'),
  'consent.prayer': both('Video stays on this phone.', 'Video kekal di telefon ini.'),
  'consent.qibla': both('Location and compass stay on this phone.', 'Lokasi dan kompas kekal di telefon ini.'),
  'consent.startCamera': both('Start camera', 'Mula kamera'),
  'consent.findQibla': both('Find qibla', 'Cari kiblat'),

  // S23 to S26
  'prayer.loading': both('Getting ready', 'Sedang bersedia'),
  'food.lookup': both('Looking it up', 'Sedang menyemak'),
  'waiting.title': both('Answer the browser prompt', 'Jawab gesaan pelayar'),
  'type.label': both('Type the barcode number', 'Taip nombor kod bar', SPEC_REVISER),
  'type.error': both('That number is not valid.', 'Nombor itu tidak sah.', SPEC_REVISER),
  'type.submit': both('Look up', 'Semak', SPEC_REVISER),

  // Language toggle: it names the language it switches to, in that language (section 5)
  'toggle.toEn': both('English', 'English'),
  'toggle.toMs': both('Melayu', 'Melayu'),

  // Names a screen reader says for controls that are only a glyph. Section 5 gives no words for
  // them: the English is the A0 sample's, the Malay is this leaf's own draft, flagged for the native check.
  'aria.speak': both('Listen', 'Dengar', I18N_BUILDER),
  'aria.sound': both('Sound', 'Bunyi', I18N_BUILDER),
} as const satisfies Readonly<Record<string, L10n>>;

export type StringKey = keyof typeof STRINGS;

export const STRING_KEYS = Object.keys(STRINGS) as readonly StringKey[];

/** The keys whose Malay section 5 does not give. Read by a test and by whoever checks the Malay. */
export const ENGLISH_ONLY: readonly StringKey[] = STRING_KEYS.filter((key) => STRINGS[key].ms === null);

/** The `Authored` of one string in one language, or null where that language has none. */
export function appString(key: StringKey, lang: Lang): Authored | null {
  return STRINGS[key][lang];
}

/** The text of one string. A line with no Malay falls back to English, never to an empty string. */
export function appText(key: StringKey, lang: Lang): string {
  const entry = STRINGS[key];
  return (entry[lang] ?? entry.en)?.text ?? '';
}

const HOW_KEY: Readonly<Partial<Record<SourceLabel, StringKey>>> = {
  RAW: 'how.raw',
  SUMMARY: 'how.summary',
  FILE: 'how.file',
};

/**
 * The display word for how a source was read. UNVERIFIED has none: it fails the build (L10)
 * and is never shown, so it answers null.
 */
export function howLabel(how: SourceLabel, lang: Lang): string | null {
  const key = HOW_KEY[how];
  return key === undefined ? null : appText(key, lang);
}
