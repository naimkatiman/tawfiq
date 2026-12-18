import { describe, expect, it } from 'vitest';
import { LANGS } from '../contract';
import { countWordsIn } from './budget';
import { ENGLISH_ONLY, STRING_KEYS, STRINGS, appString, appText, howLabel, type StringKey } from './strings';

/**
 * Written by hand from spec section 5: key, English, Malay, and the word counts the spec
 * prints beside each string. Nothing here is read back from the implementation.
 */
type Row = readonly [key: StringKey, en: string, ms: string, enWords: number, msWords: number];

const SPEC: readonly Row[] = [
  ['home.food', 'Food', 'Makanan', 1, 1],
  ['home.prayer', 'Prayer', 'Solat', 1, 1],
  ['home.qibla', 'Qibla', 'Kiblat', 1, 1],
  ['home.sources', 'Draft · sources', 'Draf · rujukan', 2, 2],
  ['food.look.instruction', 'Barcode through the door', 'Kod bar melalui pintu', 4, 4],
  ['food.look.type', 'Type the number', 'Taip nombor', 3, 2],
  ['food.look.note', 'Camera stays on this phone', 'Kamera kekal di telefon', 5, 4],
  ['draft.line', 'Draft. No scholar has reviewed this.', 'Draf. Belum disemak ulama.', 6, 4],
  ['status.notFatwa', 'Draft. Not a fatwa. No scholar has reviewed it.', 'Draf. Bukan fatwa. Belum disemak ulama.', 9, 6],
  ['status.aiWording', 'Wording drafted by AI. Not yet approved.', 'Ayat didraf oleh AI. Belum diluluskan.', 7, 6],
  ['action.done', 'Done', 'Selesai', 1, 1],
  ['action.leave', 'Walk away', 'Tinggalkan', 2, 1],
  ['action.close', 'Close', 'Tutup', 1, 1],
  ['action.back', 'Back', 'Kembali', 1, 1],
  ['reviewer.line', 'Reviewer preview. Not shown to users.', 'Pratonton penyemak. Tidak dipaparkan kepada pengguna.', 6, 6],
  ['source.school', "Shafi'i school", "Mazhab Syafi'i", 2, 2],
  ['source.ruleset', 'Read the ruleset', 'Baca set rujukan', 3, 3],
  [
    'source.seenFood',
    "Open Food Facts record. Not checked against JAKIM's register.",
    'Rekod Open Food Facts. Tidak disemak dengan daftar JAKIM.',
    9,
    9,
  ],
  [
    'source.about',
    "Prayer entry: Shafi'i school. Other entries cite hadith and Mufti WP articles.",
    "Entri solat: mazhab Syafi'i. Entri lain memetik hadis dan artikel Mufti WP.",
    12,
    12,
  ],
  ['how.raw', 'Read in full', 'Dibaca penuh', 3, 2],
  ['how.summary', 'Read in summary', 'Dibaca ringkasan', 3, 2],
  ['how.file', 'Carried over', 'Dibawa dari nota', 2, 3],
  ['prayer.start.film', 'Film this prayer', 'Rakam solat ini', 3, 3],
  ['prayer.start.prayed', 'Already prayed', 'Sudah solat', 2, 2],
  ['prayer.frame.instruction', 'Stand side-on. Step back.', 'Berdiri mengiring. Undur sedikit.', 4, 4],
  ['prayer.frame.sideways', 'Turn sideways', 'Pusing mengiring', 2, 2],
  ['prayer.frame.light', 'More light', 'Lebih cahaya', 2, 2],
  ['prayer.frame.note', 'Video stays on this phone', 'Video kekal di telefon', 5, 4],
  ['prayer.watch.note', 'Tap when done', 'Sentuh bila selesai', 3, 3],
  ['qibla.find.instruction', 'Hold flat. Turn slowly.', 'Pegang rata. Pusing perlahan.', 4, 4],
  ['qibla.find.hint', 'Move like this', 'Gerak begini', 3, 2],
  ['qibla.find.note', 'Stays on this phone', 'Kekal di telefon', 4, 3],
  ['denied.blocked.title', 'Camera is blocked.', 'Kamera disekat.', 3, 2],
  ['denied.blocked.detail', 'Allow it in browser settings.', 'Benarkan dalam tetapan pelayar.', 5, 4],
  ['denied.cannot.title', 'Camera cannot start.', 'Kamera tidak dapat dimulakan.', 3, 4],
  ['denied.cannot.detail', 'Another app may be using it.', 'Mungkin digunakan aplikasi lain.', 6, 4],
  [
    'consent.food',
    'Only the barcode number is sent, to Open Food Facts.',
    'Hanya nombor kod bar dihantar, kepada Open Food Facts.',
    10,
    9,
  ],
  ['consent.prayer', 'Video stays on this phone.', 'Video kekal di telefon ini.', 5, 5],
  ['consent.qibla', 'Location and compass stay on this phone.', 'Lokasi dan kompas kekal di telefon ini.', 7, 7],
  ['consent.startCamera', 'Start camera', 'Mula kamera', 2, 2],
  ['consent.findQibla', 'Find qibla', 'Cari kiblat', 2, 2],
  ['prayer.loading', 'Getting ready', 'Sedang bersedia', 2, 2],
  ['food.lookup', 'Looking it up', 'Sedang menyemak', 3, 2],
  ['waiting.title', 'Answer the browser prompt', 'Jawab gesaan pelayar', 4, 3],
  ['type.label', 'Type the barcode number', 'Taip nombor kod bar', 4, 4],
  ['type.error', 'That number is not valid.', 'Nombor itu tidak sah.', 5, 4],
  ['type.submit', 'Look up', 'Semak', 2, 1],
  ['toggle.toEn', 'English', 'English', 1, 1],
  ['toggle.toMs', 'Melayu', 'Melayu', 1, 1],
];

/** Strings the spec gives in English only, or gives no words for. */
const ENGLISH_ONLY_EXPECTED: readonly StringKey[] = ['source.seenListed', 'source.seenQibla', 'source.witness'];
const NOT_IN_SECTION_5: readonly StringKey[] = ['home.daily', 'companion.title', 'aria.speak', 'aria.sound'];

describe('strings: copied from the spec', () => {
  it.each(SPEC)('%s is character for character what section 5 prints, in both languages', (key, en, ms) => {
    expect(STRINGS[key].en?.text).toBe(en);
    expect(STRINGS[key].ms?.text).toBe(ms);
  });

  it.each(SPEC)('%s has the word count section 5 prints', (_key, en, ms, enWords, msWords) => {
    expect(countWordsIn(en)).toBe(enWords);
    expect(countWordsIn(ms)).toBe(msWords);
  });

  it('has no string that is neither in the table above nor accounted for', () => {
    const accounted = new Set<string>([...SPEC.map((row) => row[0]), ...ENGLISH_ONLY_EXPECTED, ...NOT_IN_SECTION_5]);
    expect([...STRING_KEYS].filter((key) => !accounted.has(key))).toEqual([]);
    expect([...accounted].filter((key) => !(key in STRINGS))).toEqual([]);
  });
});

describe('strings: authorship and the words the app may not use', () => {
  const all = STRING_KEYS.flatMap((key) =>
    LANGS.flatMap((lang) => {
      const entry = STRINGS[key][lang];
      return entry === null ? [] : [{ key, lang, entry }];
    }),
  );

  it('gives every string a non-empty author (L11)', () => {
    for (const { key, lang, entry } of all) expect(entry.author.trim(), `${key}.${lang}`).not.toBe('');
  });

  it('marks every string a draft: no approvedBy, and none that starts with ai: (L11)', () => {
    for (const { key, lang, entry } of all) {
      expect(entry.approvedBy, `${key}.${lang}`).toBeNull();
    }
  });

  it('holds no em dash and no empty or padded text (L17)', () => {
    for (const { key, lang, entry } of all) {
      expect(entry.text, `${key}.${lang}`).not.toContain('—');
      expect(entry.text, `${key}.${lang}`).toBe(entry.text.trim());
      expect(entry.text.length, `${key}.${lang}`).toBeGreaterThan(0);
    }
  });

  it('holds no digit, no percent sign and no degree sign (L15)', () => {
    for (const { key, lang, entry } of all) expect(entry.text, `${key}.${lang}`).not.toMatch(/[0-9%°]/);
  });

  it('never says eat, makan, halal or haram as a whole word (L9)', () => {
    for (const { key, lang, entry } of all) expect(entry.text, `${key}.${lang}`).not.toMatch(/\b(eat|makan|halal|haram)\b/i);
  });

  it('names the author of the strings section 5 attributes', () => {
    expect(STRINGS['source.seenQibla'].en?.author).toBe('ai:concept-designer-C');
    expect(STRINGS['home.food'].en?.author).toBe('ai:spec-writer');
  });
});

describe('strings: the language that is missing', () => {
  it('lists exactly the strings the spec gives in English only', () => {
    expect([...ENGLISH_ONLY].sort()).toEqual([...ENGLISH_ONLY_EXPECTED].sort());
  });

  it('answers the English line in Malay for those, and null from appString', () => {
    for (const key of ENGLISH_ONLY_EXPECTED) {
      expect(appString(key, 'ms')).toBeNull();
      expect(appText(key, 'ms')).toBe(appText(key, 'en'));
    }
  });

  it('keeps the record slot of the listed-item sentence', () => {
    expect(appText('source.seenListed', 'en')).toBe('Record lists {item}. Source not stated.');
  });
});

describe('appText', () => {
  it('returns each language its own line', () => {
    expect(appText('action.done', 'en')).toBe('Done');
    expect(appText('action.done', 'ms')).toBe('Selesai');
  });
});

describe('howLabel', () => {
  it('shows the display words for the three readable labels', () => {
    expect(howLabel('RAW', 'en')).toBe('Read in full');
    expect(howLabel('SUMMARY', 'en')).toBe('Read in summary');
    expect(howLabel('FILE', 'en')).toBe('Carried over');
    expect(howLabel('RAW', 'ms')).toBe('Dibaca penuh');
    expect(howLabel('SUMMARY', 'ms')).toBe('Dibaca ringkasan');
    expect(howLabel('FILE', 'ms')).toBe('Dibawa dari nota');
  });

  it('has no word for UNVERIFIED, which fails the build before it is ever shown (L10)', () => {
    expect(howLabel('UNVERIFIED', 'en')).toBeNull();
    expect(howLabel('UNVERIFIED', 'ms')).toBeNull();
  });
});
